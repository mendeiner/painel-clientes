"""Collect public TikTok metrics for reviewed references; save a ranked shortlist."""
import argparse
import json
import os
import tempfile
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

from baixar_tiktok_worker import VIDEO_PATH, METRICS


def save(path, data):
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as file:
        temporary = Path(file.name)
        file.write(data if isinstance(data, str) else json.dumps(data, ensure_ascii=False, indent=2))
    try:
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def canonical(url):
    parts = urlsplit(url)
    match = VIDEO_PATH.fullmatch(parts.path.rstrip('/'))
    if parts.scheme != 'https' or parts.netloc != 'www.tiktok.com' or not match:
        raise ValueError('Use links completos de vídeos públicos do TikTok.')
    return f'https://www.tiktok.com{match[0]}', match[1]


def validate(brief):
    if not isinstance(brief, dict):
        raise ValueError('O briefing precisa ser um objeto JSON.')
    for key in ('marca', 'tema'):
        if not isinstance(brief.get(key), str) or not brief[key].strip() or len(brief[key]) > 120:
            raise ValueError('Informe marca e tema, até 120 caracteres cada.')
    candidates = brief.get('candidatos')
    if not isinstance(candidates, list) or not 1 <= len(candidates) <= 30:
        raise ValueError('Informe entre 1 e 30 referências previamente pesquisadas.')
    seen = set()
    for candidate in candidates:
        if not isinstance(candidate, dict):
            raise ValueError('Referência inválida.')
        _, video_id = canonical(candidate.get('url', ''))
        if video_id in seen:
            raise ValueError('Referência repetida no briefing.')
        seen.add(video_id)
        for key, maximum in (('ideia', 80), ('adaptacao', 500), ('fonte_descoberta', 500)):
            value = candidate.get(key)
            if not isinstance(value, str) or not value.strip() or len(value) > maximum:
                raise ValueError(f'Referência sem {key} válido.')


def fetch_metadata(url):
    from yt_dlp import YoutubeDL
    # No media download, no cookies and no rapid retry loop. The worker owns the
    # overall step timeout and heartbeat; a candidate failure is recorded below.
    with YoutubeDL({'quiet': True, 'skip_download': True, 'cachedir': False,
                    'noplaylist': True, 'socket_timeout': 15, 'retries': 0,
                    'extractor_retries': 0}) as downloader:
        return downloader.extract_info(url, download=False)


def collect(brief, folder, fetch=fetch_metadata):
    validate(brief)
    folder.mkdir(parents=True, exist_ok=True)
    found, failed = [], []
    for candidate in brief['candidatos']:
        url, video_id = canonical(candidate['url'])
        cache = folder / f'metricas-{video_id}.json'
        metrics = None
        if cache.is_file():
            cached = json.loads(cache.read_text(encoding='utf-8'))
            age = datetime.now(timezone.utc) - datetime.fromisoformat(cached['coletado_em'])
            if cached.get('id') == video_id and cached.get('url') == url and 0 <= age.total_seconds() < 86400:
                metrics = cached
        if metrics is None:
            try:
                info = fetch(url)
            except Exception:
                failed.append({'url': url, 'motivo': 'Não foi possível consultar as métricas públicas.'})
                continue
            if not isinstance(info, dict) or str(info.get('id')) != video_id:
                failed.append({'url': url, 'motivo': 'A fonte retornou outro vídeo.'})
                continue
            metrics = {key: info.get(key) for key in METRICS}
            for key in METRICS:
                value = metrics[key]
                if not isinstance(value, (int, float)) or isinstance(value, bool) or value < 0:
                    metrics[key] = None
            metrics.update({'id': video_id, 'url': url, 'titulo': info.get('title'),
                            'publicado_em': info.get('upload_date'),
                            'coletado_em': datetime.now(timezone.utc).isoformat(), 'fonte': 'TikTok via yt-dlp'})
            save(cache, metrics)
        if metrics.get('view_count') is None:
            failed.append({'url': url, 'motivo': 'Visualizações indisponíveis; sem posição no ranking.'})
            continue
        found.append({**candidate, **metrics})
    found.sort(key=lambda item: item['view_count'], reverse=True)
    selected = found[:10]
    if not selected:
        save(folder / 'falhas.json', failed)
        raise ValueError('Nenhuma referência com visualizações verificáveis. Revise as fontes.')
    report = {'versao': 1, 'marca': brief['marca'], 'tema': brief['tema'], 'selecionados': selected,
              'falhas': failed, 'total_consultado': len(brief['candidatos']),
              'criterio': 'Visualizações absolutas entre as referências fornecidas; não mede crescimento ou retenção.',
              'metodo': 'Links pesquisados previamente. Métricas públicas; vídeo e áudio não analisados.',
              'pendencias': ['Bruno revisar as referências e adaptações antes de enviar ao cliente.']}
    lines = [f"{brief['marca']}: {len(selected)} referências — {brief['tema']}",
             'Ordenadas por views. Métricas TikTok; sem análise do vídeo/áudio. Revisão de Bruno pendente.']
    for index, item in enumerate(selected, 1):
        lines.append(f"{index}. {item['ideia'][:24]} | {int(item['view_count']):,} views\n{item['url']}")
    lines.append(f"{len(failed)} sem métricas válidas. Relatório completo: shortlist.json na pasta local da tarefa.")
    summary = '\n'.join(lines)
    if len(summary) > 2000:
        raise ValueError('Resumo maior que o limite de 2000 caracteres do painel.')
    save(folder / 'shortlist.json', report)
    save(folder / 'resultado.txt', summary)
    return report


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--briefing', type=Path, required=True)
    args = parser.parse_args()
    try:
        report = collect(json.loads(args.briefing.read_text(encoding='utf-8')), Path.cwd())
    except (OSError, ValueError, TypeError, KeyError) as error:
        parser.exit(1, f'Falha na shortlist: {error}\n')
    print(f"Shortlist salva: {len(report['selecionados'])} referências, {len(report['falhas'])} indisponíveis.")


if __name__ == '__main__':
    main()
