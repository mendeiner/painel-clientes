"""Run the TikTok pilot from acquisition to a locally saved analysis report."""
import argparse
import json
import os
from pathlib import Path

from analisar_video_worker import analyse
from baixar_tiktok_worker import download
from preparar_video_worker import frame_sheets, prepare
from transcrever_video_worker import transcribe


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    parser.add_argument('--saida', type=Path, required=True)
    parser.add_argument('--claude', type=Path, required=True)
    parser.add_argument('--ffmpeg', default='ffmpeg')
    parser.add_argument('--ffprobe', default='ffprobe')
    parser.add_argument('--idioma')
    args = parser.parse_args()
    folder = args.saida.resolve()
    folder.mkdir(parents=True, exist_ok=True)
    os.environ.setdefault('HF_HOME', str(folder.parent / 'modelos'))
    print('Baixando a referência...', flush=True)
    manifest = download(args.url, folder / 'original')
    data = json.loads(manifest.read_text(encoding='utf-8'))
    video = manifest.parent / data['arquivo']
    print('Preparando os quadros a 25 FPS e o áudio...', flush=True)
    prepare(video, folder / 'midia', args.ffmpeg, args.ffprobe)
    frame_sheets(video, folder / 'folhas-25fps', args.ffmpeg)
    print('Transcrevendo o áudio...', flush=True)
    transcribe(video, folder / 'transcricao.json', language=args.idioma, ffmpeg=args.ffmpeg)
    print('Analisando imagens e transcrição...', flush=True)
    print(analyse(folder, args.claude), flush=True)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
