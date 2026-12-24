"""Outlyr: YouTube Shorts by theme, with the app's own score (each video against its channel's median).

The app runs only during the search, on 127.0.0.1, with Bruno's free YouTube key (private/youtube_api_key.txt, one line).
Without a key it answers with invented examples: that answer is refused here. One search spends about 100 of the 10,000 free units a day.
"""
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[4]
APP = ROOT / "private" / "buscadores" / "outlyr" / "Outlyr-af77c8f9b390b2d01101bf02412add7f393c88b8"
CHAVE = ROOT / "private" / "youtube_api_key.txt"
sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import nucleo  # noqa: E402

ERROS = {"quota": "A cota gratuita do YouTube de hoje acabou.", "accessnotconfigured": "Falta ligar a YouTube Data API v3 no Google Cloud.",
         "keyinvalid": "O YouTube recusou a chave.", "badrequest": "O YouTube recusou a chave."}


def filtros(tema):
    return {"query": tema[:140], "format": "short", "subscriberMin": 0, "subscriberMax": 1_000_000_000, "minViews": 0, "minMultiplier": 0, "minEngagementRate": 0,
            "maxAgeDays": 365, "durationMinSeconds": 0, "durationMaxSeconds": 180, "language": "pt", "region": "BR", "exactOnly": False, "scanDepth": "fast",
            "sort": "outlyrScore"}


def perguntar(tema, chave):
    node = os.environ.get("NODE") or shutil.which("node") or "E:/apps/node/node.exe"
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        porta = s.getsockname()[1]
    keep = {"SYSTEMROOT", "PATH", "TEMP", "TMP", "USERPROFILE", "APPDATA", "LOCALAPPDATA"}   # nothing else of this PC's environment
    env = {k: v for k, v in os.environ.items() if k.upper() in keep} | {"NEXT_TELEMETRY_DISABLED": "1", "NODE_ENV": "production"}
    if chave:
        env["YOUTUBE_API_KEY"] = chave
    app = subprocess.Popen([node, str(APP / "node_modules" / "next" / "dist" / "bin" / "next"), "start", "-H", "127.0.0.1", "-p", str(porta)], cwd=APP, env=env,
                           stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    try:
        url, fim = f"http://127.0.0.1:{porta}/api/", time.monotonic() + 30
        while True:
            try:
                urllib.request.urlopen(url + "health", timeout=3).read()
                break
            except OSError:
                if app.poll() is not None or time.monotonic() > fim:
                    raise RuntimeError("O Outlyr não abriu neste computador.") from None
                time.sleep(0.3)
        pedido = urllib.request.Request(url + "search", json.dumps({"filters": filtros(tema)}).encode(), {"Content-Type": "application/json"})
        try:
            return json.load(urllib.request.urlopen(pedido, timeout=90))
        except urllib.error.HTTPError as error:
            motivo = str(json.loads(error.read() or b"{}").get("reason") or "").lower()
            raise RuntimeError(next((t for k, t in ERROS.items() if k in motivo), "O YouTube não respondeu ao Outlyr.")) from None
    finally:
        if os.name == "nt":   # Next may keep a child process: everything this call started goes
            subprocess.run(["taskkill", "/PID", str(app.pid), "/T", "/F"], capture_output=True)
        app.kill()
        app.wait(10)


def linhas(resposta):
    if resposta.get("mode") != "live":
        raise RuntimeError("O Outlyr respondeu com exemplos inventados. Confira a chave do YouTube.")
    out = []
    for v in resposta["items"]:
        if not re.fullmatch(r"[\w-]{11}", str(v.get("id"))):
            continue
        out.append({"id": f"yt:{v['id']}", "rede": "youtube", "autor": v["channel"]["title"], "link": f"https://www.youtube.com/shorts/{v['id']}", "titulo": v["title"],
                    "duracao": v["durationSeconds"], "publicado": int(datetime.fromisoformat(v["publishedAt"].replace("Z", "+00:00")).timestamp()), "publi": False,
                    "tela": "", "fala": "", "capa": v.get("thumbnailUrl"), "views": v["views"], "likes": v["likes"], "comentarios": v["comments"], "envios": None,
                    "salvos": None, "seguidores": v["channel"]["subscriberCount"] or None, "nota": v["metrics"]["outlyrScore"]})
    return out


def buscar(tipo, alvo, limite, perguntar=perguntar, completar=None):
    if tipo != "tema" or not isinstance(alvo, str):
        raise ValueError("O Outlyr aceita só tema.")
    chave = CHAVE.read_text(encoding="utf-8-sig").strip() if CHAVE.is_file() else ""
    if not re.fullmatch(r"[\w-]{20,120}", chave):
        raise RuntimeError("Falta a chave gratuita do YouTube para usar o Outlyr.")
    return (completar or nucleo.completar_youtube)(linhas(perguntar(alvo, chave)), limite)
