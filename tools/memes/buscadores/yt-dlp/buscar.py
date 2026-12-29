"""yt-dlp: YouTube Shorts by theme or profile, with captions; TikTok profiles (numbers only, sometimes no answer)."""
import json
import re
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

OPTIONS = {"quiet": True, "no_warnings": True, "skip_download": True, "cachedir": False, "socket_timeout": 10, "retries": 1,
           "extractor_retries": 0, "ignore_no_formats_error": True, "logger": None}
MAX_SECONDS = 180   # longer videos aren't memes


class Quiet:
    def debug(self, _): pass
    info = warning = error = debug


def extract(url, **more):
    from yt_dlp import YoutubeDL
    with YoutubeDL({**OPTIONS, "logger": Quiet(), **more}) as y:
        return y.extract_info(url, download=False)


def speech(info):
    from yt_dlp import YoutubeDL
    tracks = {**(info.get("automatic_captions") or {}), **(info.get("subtitles") or {})}
    # "xx-orig" is what was really said; the plain codes are machine translations of it
    # (a dubbed video has two of them: Portuguese first)
    key = next((k for k in sorted(tracks, key=lambda k: not k.startswith("pt")) if k.endswith("-orig")), None) or next((k for k in ("pt-BR", "pt", "en") if k in tracks), None)
    url = next((t["url"] for t in tracks.get(key, []) if t.get("ext") == "json3"), None)
    if not url:
        return ""
    try:
        with YoutubeDL({**OPTIONS, "logger": Quiet()}) as y:
            events = json.loads(y.urlopen(url).read()).get("events", [])
        return " ".join("".join(s.get("utf8", "") for e in events for s in e.get("segs", [])).split())
    except Exception:
        return ""


def stamp(info):
    if info.get("timestamp"):
        return int(info["timestamp"])
    day = info.get("upload_date")
    return int(datetime.strptime(day, "%Y%m%d").replace(tzinfo=timezone.utc).timestamp()) if day else None


def video(info, rede, fala=""):
    autor = (info.get("uploader_id") if rede == "youtube" else info.get("uploader")) or info.get("channel") or info.get("uploader") or ""
    link = f"https://www.youtube.com/shorts/{info['id']}" if rede == "youtube" else f"https://www.tiktok.com/@{autor.lstrip('@')}/video/{info['id']}"
    text = info.get("description") or ""
    return {"id": f"{'yt' if rede == 'youtube' else 'tt'}:{info['id']}", "rede": rede, "autor": autor.lstrip("@"), "link": link,
            "titulo": info.get("title") or "", "duracao": info.get("duration"), "publicado": stamp(info), "tela": "", "fala": fala,
            "publi": bool(re.search(r"#publi(?!c)|#ad\b|publicidade", f"{info.get('title')} {text}", re.I)), "capa": info.get("thumbnail") or next((t["url"] for t in reversed(info.get("thumbnails") or []) if t.get("url")), None),
            "views": info.get("view_count"), "likes": info.get("like_count"), "comentarios": info.get("comment_count"),
            "envios": info.get("repost_count"), "salvos": info.get("save_count"), "seguidores": info.get("channel_follower_count")}


def full(entry):
    try:
        info = extract(f"https://www.youtube.com/watch?v={entry['id']}")
        return video(info, "youtube", speech(info))
    except Exception:
        return None


def buscar(tipo, alvo, limite):
    if tipo == "perfil" and "tiktok.com" in alvo:
        name = re.fullmatch(r"https://www\.tiktok\.com/@([\w.]+)/?", alvo)
        if not name:
            raise ValueError("Use o link do perfil: https://www.tiktok.com/@nome")
        found = extract(alvo, extract_flat=True, playlistend=limite)
        entries = [e for e in found.get("entries") or [] if e and e.get("view_count") is not None]
        return [video({**e, "uploader": name[1]}, "tiktok") for e in entries], []
    if tipo == "tema":
        found = extract(f"ytsearch{min(50, limite * 3)}:{alvo}", extract_flat=True)
    elif tipo == "perfil" and re.fullmatch(r"https://www\.youtube\.com/(@[\w.\-]+|channel/[\w\-]+)/?", alvo):
        found = extract(alvo.rstrip("/") + "/shorts", extract_flat=True, playlistend=limite)
    elif tipo == "link" and re.fullmatch(r"https://www\.youtube\.com/(shorts/|watch\?v=)[\w\-]{11}", alvo):
        found = {"entries": [{"id": alvo[-11:]}]}
    else:
        raise ValueError("O yt-dlp aceita: tema, perfil do YouTube ou TikTok, ou link do YouTube.")
    entries = [e for e in found.get("entries") or [] if e and (e.get("duration") or 0) <= MAX_SECONDS][:limite]
    with ThreadPoolExecutor(4) as pool:
        read = list(pool.map(full, entries))
    return [v for v in read if v], [f"https://www.youtube.com/watch?v={e['id']}" for e, v in zip(entries, read) if not v]
