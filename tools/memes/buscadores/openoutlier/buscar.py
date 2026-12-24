"""OpenOutlier: the Shorts of a YouTube profile, with the app's own score (views against the channel's median). See coletar.mjs.

Every Short it lists is returned, not only the best ones: "x o normal do perfil" is a median and needs the ordinary videos too.
The app gives rounded views and no speech, so yt-dlp then reads the best `limite` ones.
"""
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))
import nucleo  # noqa: E402


def linhas(achados, autor):
    out = []
    for a in achados:
        code = str(a.get("id") or "")
        if not re.fullmatch(r"[\w-]{11}", code):
            continue
        number = lambda v: v if type(v) in (int, float) and v >= 0 else None   # noqa: E731
        out.append({"id": f"yt:{code}", "rede": "youtube", "autor": autor, "link": f"https://www.youtube.com/shorts/{code}", "titulo": str(a.get("titulo") or "")[:300],
                    "duracao": None, "publicado": None, "publi": False, "tela": "", "fala": "", "capa": f"https://i.ytimg.com/vi/{code}/hqdefault.jpg",
                    "views": number(a.get("views")), "likes": None, "comentarios": None, "envios": None, "salvos": None, "seguidores": None, "nota": number(a.get("nota"))})
    return out


def coletar(nome):
    node = os.environ.get("NODE") or shutil.which("node") or "E:/apps/node/node.exe"
    run = subprocess.run([node, str(Path(__file__).with_name("coletar.mjs")), nome], capture_output=True, encoding="utf-8", timeout=100,
                         stdin=subprocess.DEVNULL, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if run.returncode:
        raise RuntimeError("O OpenOutlier não conseguiu ler este perfil.")
    return json.loads(run.stdout.strip().splitlines()[-1])


def buscar(tipo, alvo, limite, coletar=coletar, completar=None):
    m = re.fullmatch(r"https://www\.youtube\.com/(?:@([\w.\-]{3,30})|channel/(UC[\w-]{22}))/?", alvo) if tipo == "perfil" and isinstance(alvo, str) else None
    if not m:
        raise ValueError("O OpenOutlier aceita só o link de um perfil do YouTube.")
    nome = m[1] or m[2]
    return (completar or nucleo.completar_youtube)(linhas(coletar(nome), nome), limite)
