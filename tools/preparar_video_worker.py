"""Prepare a local pilot video for analysis at 25 FPS with synchronized audio."""
import argparse
import json
import os
import subprocess
import tempfile
from pathlib import Path


def prepare(source, output, ffmpeg="ffmpeg", ffprobe="ffprobe"):
    source = source.resolve(strict=True)
    output = output.resolve()
    if not source.is_file():
        raise ValueError("Informe um arquivo de vídeo local.")
    stat = source.stat()
    identity = {"arquivo": str(source), "bytes": stat.st_size, "modificado_ns": stat.st_mtime_ns}
    manifest = output / "midia.json"
    if output.exists():
        if manifest.is_file() and json.loads(manifest.read_text(encoding="utf-8")).get("origem") == identity:
            return manifest
        raise ValueError("O destino já contém outro material. Escolha uma pasta de saída nova.")

    streams = json.loads(subprocess.run(
        [ffprobe, "-v", "error", "-show_entries", "stream=codec_type", "-of", "json", str(source)],
        capture_output=True, check=True, timeout=30,
    ).stdout)["streams"]
    kinds = {stream["codec_type"] for stream in streams}
    if "video" not in kinds:
        raise ValueError("O arquivo não tem vídeo.")
    has_audio = "audio" in kinds
    output.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix=".midia-", dir=output.parent) as temp:
        prepared = Path(temp) / "resultado"
        frames = prepared / "frames"
        frames.mkdir(parents=True)
        command = [ffmpeg, "-nostdin", "-hide_banner", "-loglevel", "error", "-copyts", "-start_at_zero",
                   "-i", str(source), "-map", "0:v:0", "-vf", "fps=25:start_time=0", "-start_number", "0",
                   "-q:v", "3", str(frames / "%08d.jpg")]
        if has_audio:
            command += ["-map", "0:a:0", "-af", "aresample=async=1:first_pts=0", "-ar", "48000",
                        "-c:a", "pcm_s16le", str(prepared / "audio.wav")]
        subprocess.run(command, check=True, timeout=5400)
        frame_count = sum(1 for _ in frames.glob("*.jpg"))
        if not frame_count or (has_audio and (prepared / "audio.wav").stat().st_size <= 44):
            raise ValueError("A extração terminou sem todos os arquivos esperados.")
        data = {"origem": identity, "fps": 25, "total_quadros": frame_count,
                "quadros": "frames/%08d.jpg", "primeiro_quadro": 0, "audio": "audio.wav" if has_audio else None}
        (prepared / manifest.name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.rename(prepared, output)
    return manifest


def frame_sheets(source, output, ffmpeg="ffmpeg"):
    """Retain every sampled frame in chronological sheets of 100 cells."""
    if output.exists():
        index = output / 'indice.json'
        if index.is_file():
            saved = json.loads(index.read_text(encoding='utf-8'))
            stat = source.resolve(strict=True).stat()
            if (saved.get('arquivo') == str(source.resolve()) and saved.get('bytes') == stat.st_size
                    and saved.get('modificado_ns') == stat.st_mtime_ns):
                if all((output / sheet['arquivo']).is_file() for sheet in saved['folhas']):
                    return index
        raise ValueError('As folhas existentes precisam ser verificadas ou um novo destino escolhido.')
    stat = source.resolve(strict=True).stat()
    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='.folhas-', dir=output.parent) as temp:
        stage = Path(temp) / 'resultado'
        stage.mkdir()
        subprocess.run([ffmpeg, '-nostdin', '-hide_banner', '-loglevel', 'error', '-i', str(source),
                        '-vf', 'fps=25:start_time=0,scale=108:192,tile=10x10:padding=2:margin=2',
                        '-fps_mode', 'vfr', '-q:v', '2', str(stage / 'folha-%02d.jpg')],
                       check=True, timeout=5400)
        sheets = sorted(stage.glob('folha-*.jpg'))
        if not sheets:
            raise ValueError('A extração terminou sem folhas de quadros.')
        data = {'arquivo': str(source.resolve()), 'bytes': stat.st_size, 'modificado_ns': stat.st_mtime_ns,
                'fps': 25, 'colunas': 10, 'linhas': 10, 'folhas': [
                    {'arquivo': sheet.name, 'primeiro_quadro': i * 100, 'inicio': i * 4}
                    for i, sheet in enumerate(sheets)]}
        (stage / 'indice.json').write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding='utf-8')
        os.rename(stage, output)
    return output / 'indice.json'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("video", type=Path)
    parser.add_argument("--saida", type=Path, default=Path("analise-video"))
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    args = parser.parse_args()
    try:
        manifest = prepare(args.video, args.saida, args.ffmpeg, args.ffprobe)
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        parser.exit(1, f"Falha ao preparar o vídeo: {error}\n")
    print(manifest)


if __name__ == "__main__":
    main()
