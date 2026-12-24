"""TikTok (página): numbers, on-screen text and captions of given public videos. See ler.mjs."""
import json
import os
import shutil
import subprocess
from pathlib import Path

FIELDS = ("titulo", "duracao", "publicado", "publi", "tela", "fala", "capa", "views", "likes", "comentarios", "envios", "salvos", "seguidores")


def node():
    found = os.environ.get("NODE") or shutil.which("node") or "E:/apps/node/node.exe"
    if not Path(found).is_file():
        raise RuntimeError("Node não encontrado. Defina a variável NODE.")
    return found


def buscar(tipo, alvo, limite):
    links = alvo if isinstance(alvo, list) else [alvo]
    done = subprocess.run([node(), str(Path(__file__).with_name("ler.mjs")), *links[:limite]], capture_output=True, encoding="utf-8",
                          timeout=30 + 12 * min(len(links), limite), creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    if done.returncode:
        raise RuntimeError(done.stderr.strip()[:300] or "O leitor parou.")
    videos, falhas = [], []
    for line in done.stdout.splitlines():
        v = json.loads(line)
        if v.get("erro"):
            falhas.append(v["link"])
        else:
            videos.append({"id": f"tt:{v['id']}", "rede": "tiktok", "autor": v["autor"], "link": v["link"], **{k: v[k] for k in FIELDS}})
    return videos, falhas
