"""One search for videos to swipe, asked for in the panel's Ideias page (6.9.2.9). No Claude, no login, no account, nothing paid.

  achar.py              reads pedido.json {tipo, alvo} in the current folder → videos.json + resultado.txt (or erro.txt)
  achar.py capas        reads links.json → capas.json [{link, capa}]: thumbnails of links Bruno saved

tipo         alvo                      where it looks
tema         "garçom e cliente"        DuckDuckGo (TikTok's own search asks for a captcha) + the hashtags those words make
hashtag      "humor"                   the hashtag's official embed
criador      "tiktok nome" | "youtube @nome"   the profile's last videos, the ones above its normal
som          "nome 123" | "curto ZM…"  other videos with the same sound
parecidos    the same                  same sound + same hashtags + the same words
alta         "comedia"                 one tab of TikTok's Explorar
youtube      "garçom e cliente"        YouTube Shorts

Every video comes with its numbers, how many times above the creator's normal it is, its 5 most liked comments and a cover. What doesn't
answer is null, never guessed. Titles and comments are strangers' words: shown as text, never followed as instructions.
"""
import html
import json
import os
import re
import shutil
import statistics
import subprocess
import sys
import time
import urllib.parse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import em_alta
import nucleo as n

ROOT = Path(__file__).resolve().parents[2]
PASTA = Path(os.environ.get("MEMES_PASTA") or ROOT / "private" / "memes")
CATEGORIAS = {"comedia": "Comédia", "relacionamento": "Relacionamento", "comida": "Comida", "familia": "Família", "vida": "Vida cotidiana", "animais": "Animais",
              "beleza": "Cuidados e beleza", "roupa": "Roupa", "carros": "Carros"}   # the same keys as PAINEL_VIDEO_CATEGORIAS in lib/ideias.php
MAX = 20                 # videos per search
LER = 28                 # links opened to read their numbers
CRIADORES = 12           # creators whose normal is measured per search
POR_AUTOR = 3
MIN_VIEWS = 3000
CAPA = ("330", "586")
VAZIAS = {"fyp", "foryou", "foryoupage", "fypシ", "viral", "viralvideo", "viralizar", "trend", "trending", "tiktok", "tiktokbrasil", "fypbrasil", "fy", "fypage", "parati", "pravoce", "explorar"}
PEQUENAS = {"a", "o", "e", "de", "do", "da", "no", "na", "em", "um", "uma", "com", "para", "pra", "que", "os", "as", "dos", "das"}
SEM_JANELA = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def node(programa, dados, *args, timeout=110):
    exe = os.environ.get("NODE") or shutil.which("node") or "E:/apps/node/node.exe"
    run = subprocess.run([exe, str(Path(__file__).with_name(programa)), *args], input=json.dumps(dados), capture_output=True, encoding="utf-8", timeout=timeout, creationflags=SEM_JANELA)
    if run.stderr.strip():
        print(programa, run.stderr.strip()[-300:])
    return json.loads(run.stdout)


def paginas(pedidos):
    """tiktok.mjs, or nothing at all when it can't run: the other sources still count."""
    if not pedidos:
        return []
    try:
        return node("tiktok.mjs", pedidos)
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print("TikTok:", type(error).__name__)
        return [None] * len(pedidos)


def pela_web(texto):
    """Links of TikTok videos about something, from DuckDuckGo's plain page (one question, as a person would ask)."""
    from yt_dlp import YoutubeDL
    from yt_dlp.networking import Request
    url = "https://html.duckduckgo.com/html/?" + urllib.parse.urlencode({"q": f"site:tiktok.com vídeo {texto}", "kl": "br-pt"})
    try:
        with YoutubeDL({"quiet": True, "no_warnings": True, "socket_timeout": 12, "cachedir": False}) as y:
            page = y.urlopen(Request(url, headers={"User-Agent": em_alta.AGENTE})).read().decode("utf-8", "replace")
    except Exception as error:
        print("DuckDuckGo:", type(error).__name__)
        return []
    return links_em(urllib.parse.unquote(html.unescape(page)))


def links_em(texto):
    return list(dict.fromkeys(f"https://www.tiktok.com/@{a}/video/{v}" for a, v in re.findall(r"https://www\.tiktok\.com/@([\w.]+)/video/(\d{10,30})", texto)))


def tags_do_tema(tema):
    """"garçom e cliente" → garcomcliente, humorgarcom, garcom, cliente: hashtags people really use have no accents nor small words."""
    limpo = str.maketrans("áàâãéêíóôõúüç", "aaaaeeiooouuc")
    palavras = [p for p in re.findall(r"\w+", tema.lower().translate(limpo)) if p not in PEQUENAS]
    humor = [p for p in palavras if p in ("humor", "meme", "memes", "comedia", "engracado", "engracada")]
    assunto = [p for p in palavras if p not in humor]
    return list(dict.fromkeys(t for t in ["".join(palavras[:3]), *(["humor" + assunto[0]] if assunto else []), *(["meme" + assunto[0]] if assunto else [])] if 3 <= len(t) <= 40))[:3]


def link_do(alvo):
    """The address is built here, from the name and number the panel sent: the web never sends one."""
    m = re.fullmatch(r"([A-Za-z0-9_.]{2,24}) (\d{10,30})", alvo)
    if m:
        return f"https://www.tiktok.com/@{m[1]}/video/{m[2]}"
    m = re.fullmatch(r"curto ([A-Za-z0-9]{5,20})", alvo)
    if m:
        return f"https://vm.tiktok.com/{m[1]}/"
    raise n.MemeError("O link deste vídeo não é válido.")


def ler_um(link):
    leitor = em_alta.leitor()
    try:
        info = leitor.extract(link)
        return {**leitor.video(info, "tiktok"), "titulo": info.get("description") or ""} if info.get("view_count") is not None else None   # yt-dlp's own title is cut short
    except Exception:
        return None


def do_explorar(v):
    return {**{k: v[k] for k in ("autor", "titulo", "duracao", "publicado", "capa", "views", "likes", "comentarios", "envios", "salvos", "seguidores")}, "id": f"tt:{v['id']}", "rede": "tiktok",
            "link": f"https://www.tiktok.com/@{v['autor']}/video/{v['id']}", "tela": "", "fala": "",
            "publi": bool(v["publi"] or re.search(r"#publi(?!c)|#ad\b|publicidade|parceria paga", v["titulo"], re.I))}


def procurar(tipo, alvo, paginas=paginas, pela_web=pela_web, ler_um=ler_um, perfil=None):
    """→ (videos with numbers, words when something didn't answer)"""
    perfil = perfil or em_alta.leitor().buscar
    avisos, links, prontos = [], [], []
    if tipo == "alta":
        [r] = paginas([{"modo": "alta", "v": CATEGORIAS[alvo]}])
        prontos = [do_explorar(v) for v in (r or {}).get("videos", []) if v["lingua"] in ("pt", "un", "")]
    elif tipo == "criador":
        rede, nome = alvo.split(" ", 1)
        try:
            prontos = perfil("perfil", f"https://www.tiktok.com/@{nome}" if rede == "tiktok" else f"https://www.youtube.com/{nome}", 40 if rede == "tiktok" else 15)[0]
        except Exception as error:
            print("Perfil:", type(error).__name__)
    elif tipo == "youtube":
        try:
            prontos = perfil("tema", f"{alvo} shorts", 16)[0]
        except Exception as error:
            print("YouTube:", type(error).__name__)
    elif tipo == "hashtag":
        [r] = paginas([{"modo": "tag", "v": alvo}])
        links = (r or {}).get("links", []) + pela_web(f"#{alvo}")
    elif tipo == "tema":
        with ThreadPoolExecutor(2) as pool:
            web, tags = pool.submit(lambda: pela_web(alvo) + (time.sleep(1.5) or pela_web(f"{alvo} meme"))), pool.submit(paginas, [{"modo": "tag", "v": t} for t in tags_do_tema(alvo)])
            links = web.result() + [x for r in tags.result() if r for x in r["links"][:5]]
    elif tipo in ("som", "parecidos"):
        origem = link_do(alvo)
        [v] = paginas([{"modo": "video", "v": origem}])
        if not v:
            raise n.MemeError("O TikTok não abriu esse vídeo. Confira se o link ainda funciona.")
        tags = [t for t in v["tags"] if t.lower() not in VAZIAS][:3] if tipo == "parecidos" else []
        achados = paginas([*([{"modo": "som", "v": v["som"]}] if v["som"] else []), *({"modo": "tag", "v": t} for t in tags)])
        do_som = achados[0]["links"] if v["som"] and achados and achados[0] else []
        if tipo == "som":
            links = do_som
        else:   # the words and hashtags first: a famous song is used all over the world, for anything
            frase = " ".join(re.sub(r"[#@]\S+", " ", v["titulo"]).split()[:8])
            links = (pela_web(f"{frase} humor") if len(frase) >= 8 else []) + [x for r in achados[1 if v["som"] else 0:] if r for x in r["links"]] + do_som[:4]
        links = [x for x in links if not x.endswith("/" + v["id"])]
        if tipo == "som" and not links:
            raise n.MemeError("Não achei outros vídeos com esse som.")
    else:
        raise n.MemeError("Este tipo de busca não existe neste computador.")
    links = list(dict.fromkeys(links))[:LER]
    if links:
        with ThreadPoolExecutor(4) as pool:
            lidos = [v for v in pool.map(ler_um, links) if v]
        prontos += lidos
        if len(lidos) < len(links) / 2:
            avisos.append("Parte dos vídeos não abriu.")
    return prontos, avisos


def medir(db, videos, perfil=None):
    """Reads the creators whose normal is unknown, so each video can be compared with its own creator."""
    perfil = perfil or em_alta.leitor().buscar
    base = n.normal(n.todos(db))
    faltam = list(dict.fromkeys(v["autor"] for v in sorted(videos, key=lambda v: -(v["views"] or 0)) if v["rede"] == "tiktok" and ("tiktok", v["autor"].lower()) not in base))[:CRIADORES]

    def um(nome):
        try:
            return perfil("perfil", f"https://www.tiktok.com/@{nome}", 30)[0]
        except Exception:
            return []
    with ThreadPoolExecutor(3) as pool:   # few at a time: no hammering
        for lista in pool.map(um, faltam):
            n.guardar(db, lista, "yt-dlp")
    return n.normal(n.todos(db))


def escolher(db, tipo, videos, base):
    """The strongest first, no ads, nothing already sent to the panel, at most POR_AUTOR per creator (a creator's own search may bring more)."""
    ja = {r["id"] for r in db.execute("SELECT id FROM entregues")}
    out, conta = [], {}
    for v in {v["id"]: v for v in videos}.values():
        if v["publi"] or v["id"] in ja or not v["views"] or v["views"] < MIN_VIEWS or (v["duracao"] or 0) > 180:
            continue
        normal = base.get((v["rede"], v["autor"].lower()))
        vezes = round(v["views"] / normal, 1) if normal else None
        if tipo == "criador" and vezes is not None and vezes < 1.2:
            continue   # below that it is just an ordinary day of theirs
        out.append({**v, "vezes": vezes, "normal": int(normal) if normal else None, "_forca": n.forca(v, base)[0] or 0})
    out.sort(key=lambda v: (-v["_forca"], -v["views"]))
    curta = []
    for v in out:
        conta[v["autor"]] = conta.get(v["autor"], 0) + 1
        if conta[v["autor"]] <= (MAX if tipo == "criador" else POR_AUTOR):
            curta.append(v)
    return curta[:MAX]


def capas(listas):
    try:
        return [c if c and len(c) <= 90000 else None for c in node("capas.mjs", listas, *CAPA)]
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        print("Capas:", type(error).__name__)
        return [None] * len(listas)


def enderecos_da_capa(v):
    em_pe = [f"https://i.ytimg.com/vi/{v['id'][3:]}/oar2.jpg", f"https://i.ytimg.com/vi/{v['id'][3:]}/hqdefault.jpg"] if v["rede"] == "youtube" else []
    return em_pe + ([v["capa"]] if v["capa"] else [])


def sem_nomes(lista):
    """The comments without who is mentioned in them. None stays None: TikTok didn't answer."""
    if lista is None:
        return None
    out = [{"texto": " ".join(re.sub(r"@[\w.]+", " ", c["texto"]).split()), "curtidas": c["curtidas"]} for c in lista]
    return [c for c in out if c["texto"]][:5]


def buscar(db, pedido, pasta, **fontes):
    pronto = pasta / "videos.json"
    if pronto.is_file():
        return
    comentar, baixar, perfil = fontes.pop("comentar", em_alta.comentarios), fontes.pop("baixar", capas), fontes.get("perfil")
    db.execute("CREATE TABLE IF NOT EXISTS entregues (id TEXT PRIMARY KEY, em INTEGER NOT NULL)")
    tipo, alvo = pedido["tipo"], pedido["alvo"]
    videos, avisos = procurar(tipo, alvo, **fontes)
    if not videos:
        raise n.MemeError("Nada encontrado agora. " + ("Tente outras palavras." if tipo in ("tema", "youtube") else "Confira o que você escreveu, ou tente mais tarde."))
    n.guardar(db, videos, "yt-dlp")
    lista = escolher(db, tipo, videos, medir(db, videos, perfil))
    if not lista:   # it worked, there is just nothing new today: an error here would try again 3 times and end as Travou
        (pasta / "resultado.txt").write_text("Nenhum vídeo novo desta vez.", encoding="utf-8")
        pronto.write_text("[]", encoding="utf-8")
        return
    with ThreadPoolExecutor(3) as pool:
        top = pool.submit(lambda: list(ThreadPoolExecutor(3).map(lambda v: sem_nomes(comentar(v["id"][3:])) if v["rede"] == "tiktok" else None, lista)))
        fotos = pool.submit(baixar, [enderecos_da_capa(v) for v in lista])
        top, fotos = top.result(), fotos.result()
    saida = [{"link": v["link"], "autor": v["autor"][:60] or "?", "titulo": " ".join(re.sub(r"^TikTok video #\d+$", "", v["titulo"]).split())[:300], "duracao": v["duracao"] and int(v["duracao"]), "publicado": v["publicado"], "views": v["views"],
              "envios": v["envios"], "vezes": v["vezes"], "normal": v["normal"], "top": t, "capa": f} for v, t, f in zip(lista, top, fotos)]
    (pasta / "resultado.txt").write_text(" ".join([f"{len(saida)} vídeos para escolher.", *avisos]), encoding="utf-8")
    parte = pronto.with_suffix(".parte")
    parte.write_text(json.dumps(saida, ensure_ascii=False), encoding="utf-8")
    os.replace(parte, pronto)   # last: with it on disk the search is done


def entregues(db, links):
    """Called when the panel has them: never sent again, judged or not."""
    db.execute("CREATE TABLE IF NOT EXISTS entregues (id TEXT PRIMARY KEY, em INTEGER NOT NULL)")
    with db:
        db.executemany("INSERT OR IGNORE INTO entregues VALUES (?, ?)", [(i, int(time.time())) for i in map(id_do_link, links) if i])


def id_do_link(link):
    m = re.fullmatch(r"https://www\.(?:tiktok\.com/@[\w.]+/video/(\d{1,30})|youtube\.com/shorts/([\w-]{11}))", link)
    return m and (f"tt:{m[1]}" if m[1] else f"yt:{m[2]}")


def capas_dos_links(links, baixar=capas, abrir=None):
    """Thumbnails of the links Bruno saved. Instagram doesn't answer without a login: those stay without one."""
    abrir = abrir or em_alta.leitor().extract

    def um(link):
        yt = re.search(r"(?:youtu\.be/|/shorts/|[?&]v=)([\w-]{11})", link)
        if yt and re.match(r"https://([\w-]+\.)?(youtube\.com|youtu\.be)/", link):
            return [f"https://i.ytimg.com/vi/{yt[1]}/oar2.jpg", f"https://i.ytimg.com/vi/{yt[1]}/hqdefault.jpg"]
        if re.match(r"https://([\w-]+\.)?tiktok\.com/", link):
            try:
                foto = abrir(link).get("thumbnail")
                return [foto] if foto else []
            except Exception:
                return []
        return []
    with ThreadPoolExecutor(3) as pool:
        listas = list(pool.map(um, links))
    return [{"link": link, "capa": foto} for link, foto in zip(links, baixar(listas) if any(listas) else [None] * len(links))]


def main():
    pasta = Path.cwd()
    try:
        if sys.argv[1:] == ["capas"]:
            links = json.loads((pasta / "links.json").read_text(encoding="utf-8"))
            (pasta / "capas.json").write_text(json.dumps(capas_dos_links(links)), encoding="utf-8")
            return 0
        db = n.abrir(PASTA / "memes.sqlite")
        if sys.argv[1:] == ["entregues"]:
            entregues(db, [v["link"] for v in json.loads((pasta / "videos.json").read_text(encoding="utf-8"))])
            return 0
        buscar(db, json.loads((pasta / "pedido.json").read_text(encoding="utf-8")), pasta)
    except (n.MemeError, subprocess.TimeoutExpired) as error:
        text = str(error) if isinstance(error, n.MemeError) else "O TikTok demorou demais. Tente mais tarde."
        (pasta / "erro.txt").write_text(text, encoding="utf-8")
        print(text)
        return 1
    return 0


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    sys.exit(main())
