"""Acquire one public TikTok video for the local worker using yt-dlp."""
import argparse
import json
import os
import re
import tempfile
from pathlib import Path
from urllib.parse import urlsplit


VIDEO_PATH = re.compile(r"/@[A-Za-z0-9_.]+/video/([0-9]+)")
METRICS = ("view_count", "like_count", "comment_count", "repost_count", "duration")


def download(url, output):
    from yt_dlp import YoutubeDL

    parts = urlsplit(url.strip())
    match = VIDEO_PATH.fullmatch(parts.path.rstrip("/"))
    if parts.scheme != "https" or parts.netloc.lower() != "www.tiktok.com" or not match:
        raise ValueError("Informe o link completo de um vídeo público do TikTok.")
    video_id = match[1]
    canonical = f"https://www.tiktok.com{match[0]}"
    output = output.resolve()
    manifest = output / "tiktok.json"
    if output.exists():
        if manifest.is_file():
            cached = json.loads(manifest.read_text(encoding="utf-8"))
            media = cached.get("arquivo")
            if cached.get("id") == video_id and media in ("video.mp4", "video.webm"):
                file = output / media
                if file.is_file() and file.stat().st_size > 0:
                    return manifest
        raise ValueError("A pasta de saída já está em uso. Escolha outro destino.")

    output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".tiktok-", dir=output.parent) as temp:
        prepared = Path(temp) / "resultado"
        prepared.mkdir()
        options = {
            "outtmpl": str(prepared / "video.%(ext)s"),
            "noplaylist": True,
            "cachedir": False,
            "format": "b[ext=mp4][vcodec!=none][acodec!=none]/b[ext=webm][vcodec!=none][acodec!=none]",
            "socket_timeout": 15,
            "retries": 1,
            "extractor_retries": 0,
            "quiet": True,
            "noprogress": True,
        }
        with YoutubeDL(options) as downloader:
            info = downloader.extract_info(canonical, download=True)
            if not isinstance(info, dict) or info.get("id") != video_id:
                raise ValueError("O TikTok retornou um vídeo diferente do solicitado.")
            media = Path(downloader.prepare_filename(info))
        if not media.is_file() or media.stat().st_size == 0:
            raise ValueError("O download terminou sem um arquivo de vídeo válido.")
        data = {"id": video_id, "url": canonical, "arquivo": media.name, "titulo": info.get("title")}
        data.update({key: info.get(key) for key in METRICS})
        (prepared / manifest.name).write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.rename(prepared, output)
    return manifest


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("url")
    parser.add_argument("--saida", type=Path, default=Path("video-tiktok"))
    args = parser.parse_args()
    try:
        from yt_dlp.utils import DownloadError
    except ImportError:
        parser.exit(1, "Instale o yt-dlp no Python do worker.\n")
    try:
        manifest = download(args.url, args.saida)
    except DownloadError:
        parser.exit(1, "O yt-dlp não conseguiu baixar esse vídeo do TikTok. Consulte o erro de extração acima.\n")
    except (OSError, ValueError) as error:
        parser.exit(1, f"Falha ao salvar o vídeo do TikTok: {error}\n")
    print(manifest)


if __name__ == "__main__":
    main()
