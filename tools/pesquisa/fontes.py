"""6.9.6: the free sources of the weekly research. No key, no login, nothing paid. One that doesn't answer never stops the others.

  comentarios(links)  what people ask or complain about under YouTube videos (yt-dlp)
  reddit(tema)        questions on Reddit (it often refuses anonymous readers: then it is "sem resposta", never forced)
  sugestoes(tema)     what people type on Google and YouTube (their own autocomplete)
  em_alta(tema)       today's rising searches in Brazil that have to do with the theme (Google Trends' public feed)
  videos(tema)        YouTube Shorts by theme (up to 90 s, no TV shows), with numbers and speech (yt-dlp, the memes' own reader)
"""
import importlib.util
import json
import re
import time
import unicodedata
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

NAVEGADOR = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Accept-Language": "pt-BR,pt;q=0.9"}
MODELOS = ("{t}", "como {t}", "por que {t}", "qual {t}", "{t} para", "erro {t}", "{t} vale a pena", "como fazer {t}", "quanto custa {t}")
PAUSA = 0.5
SINAIS = re.compile(r"\?|\b(como (fa[zç]|eu|que)|por ?qu[eê]|qual (é|o|a)|quanto (custa|é|fica)|onde (compr|fic|acho)|algu[eé]m sabe|tem como|n[aã]o (consigo|sei|entendi)|d[uú]vida|dif[ií]cil|odeio|pior|"
                    r"me ajuda|preciso|queria saber|vale a pena|problema|erro)", re.I)


def baixar(url, limite=600_000):
    with urllib.request.urlopen(urllib.request.Request(url, headers=NAVEGADOR), timeout=12) as r:
        return r.read(limite)


def limpar(texto):
    """A stranger's comment without who wrote or was named in it: no @, link, phone or e-mail."""
    texto = re.sub(r"https?://\S+|www\.\S+|\S+@\S+\.\S+|@[\w.\-]+|[+(]*\d[\d\s().\-]{7,}\d", " ", str(texto))
    return " ".join("".join(c for c in texto if unicodedata.category(c)[0] != "C" or c.isspace()).split())


def sem_acento(texto):
    return "".join(c for c in unicodedata.normalize("NFD", texto.lower()) if unicodedata.category(c) != "Mn")


VAZIAS = set("a o as os um uma de da do das dos e em no na nos nas para pra por com que se eu voce vc meu minha e ou mais muito como qual quando onde quem porque isso esse essa este esta ja so nao sim tem ter foi "
             "ser sao era vai vou faz fazer the and to is of it me te lhe seu sua ele ela ai la aqui bem tudo todo toda".split())


def palavras(texto):
    return {p for p in re.findall(r"[a-z0-9]{3,}", sem_acento(texto)) if p not in VAZIAS}


def agrupar(itens, limite):
    """Joins comments that say the same thing (half of the words in common). The most liked one speaks for the group."""
    grupos = []
    for i in sorted(itens, key=lambda x: -(x.get("likes") or 0)):
        p = palavras(i["texto"])
        if len(p) < 2:
            continue
        g = next((g for g in grupos if len(p & g["p"]) >= 2 and len(p & g["p"]) / min(len(p), len(g["p"])) >= 0.5), None)
        if g:
            g["vezes"] += 1
            g["likes"] += i.get("likes") or 0
        else:
            grupos.append({**i, "likes": i.get("likes") or 0, "vezes": 1, "p": p})
    grupos.sort(key=lambda g: -(g["vezes"] * 5 + min(g["likes"], 500) ** 0.5))
    return [{k: v for k, v in g.items() if k != "p"} for g in grupos[:limite]]


def perguntas(itens, limite=25):
    """Only what reads like a question or a pain, 12 to 220 letters."""
    certos = []
    for i in itens:
        texto = limpar(i["texto"])
        if 12 <= len(texto) <= 220 and SINAIS.search(texto):
            certos.append({**i, "texto": texto})
    return agrupar(certos, limite)


# ── front 1: questions and pains ────────────────────────────────────────────────────────────────────────────────────
def buscador_youtube():
    path = Path(__file__).resolve().parents[1] / "memes" / "buscadores" / "yt-dlp" / "buscar.py"
    spec = importlib.util.spec_from_file_location("pesquisa_yt", path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def comentarios(links, por_video=60):
    yt = buscador_youtube()

    def um(link):
        try:
            info = yt.extract(link, getcomments=True, extractor_args={"youtube": {"max_comments": [str(por_video), str(por_video), "0", "0"], "comment_sort": ["top"]}})
        except Exception:
            return None
        return [{"fonte": "youtube", "texto": c.get("text") or "", "likes": c.get("like_count") or 0, "link": link} for c in info.get("comments") or [] if not c.get("author_is_uploader")]
    with ThreadPoolExecutor(3) as pool:
        lidos = list(pool.map(um, links))
    if links and all(x is None for x in lidos):
        raise OSError("O YouTube não mostrou os comentários.")
    return [c for x in lidos if x for c in x]


def reddit(tema, pegar=baixar):
    url = "https://www.reddit.com/search.json?" + urllib.parse.urlencode({"q": tema, "sort": "top", "t": "month", "limit": 40})
    posts = json.loads(pegar(url))["data"]["children"]
    return [{"fonte": "reddit", "texto": p["data"].get("title") or "", "likes": p["data"].get("ups") or 0, "link": None} for p in posts if not p["data"].get("over_18")]


# ── front 2: what people type ───────────────────────────────────────────────────────────────────────────────────────
def sugestoes(tema, pegar=baixar, pausa=PAUSA):
    """{term: how many times it came back}, the theme itself left out. Only terms that keep a word of the theme."""
    raiz, contagem, falhas, pedidos = palavras(tema), {}, 0, 0
    for onde in ("", "yt"):
        for modelo in MODELOS:
            url = "https://suggestqueries.google.com/complete/search?" + urllib.parse.urlencode(
                {"client": "firefox", "hl": "pt-BR", "gl": "BR", "q": modelo.format(t=tema), **({"ds": onde} if onde else {})})
            pedidos += 1
            try:
                termos = json.loads(pegar(url).decode("utf-8", "replace"))[1]
            except (OSError, ValueError, IndexError, KeyError):
                falhas += 1
                if falhas >= 3 and not contagem:
                    raise OSError("O Google não respondeu.") from None
                continue
            for termo in termos if isinstance(termos, list) else []:
                termo = limpar(termo).lower()
                if len(termo) <= 100 and palavras(termo) & raiz and sem_acento(termo) != sem_acento(tema):
                    contagem[termo] = contagem.get(termo, 0) + 1
            time.sleep(pausa)
    return [{"fonte": "busca", "termo": t, "vezes": n} for t, n in sorted(contagem.items(), key=lambda x: (-x[1], -len(palavras(x[0])), x[0]))[:40]]


def em_alta(tema, pegar=baixar):
    """The feed is about the whole country: only a rising search that shares a word with the theme counts."""
    raiz, out = palavras(tema), []
    for item in ET.fromstring(pegar("https://trends.google.com/trending/rss?geo=BR")).iter("item"):
        termo = limpar(item.findtext("title") or "")
        noticias = " ".join(n.text or "" for n in item.iter() if n.tag.endswith("news_item_title"))
        volume = next((n.text for n in item.iter() if n.tag.endswith("approx_traffic")), None)
        if termo and raiz & palavras(f"{termo} {noticias}"):
            out.append({"fonte": "alta", "termo": termo[:100], "volume": volume})
    return out[:5]


# ── front 3: videos above the normal ────────────────────────────────────────────────────────────────────────────────
FRASES = ("", "dicas", "como fazer", "humor brasil")   # the last one brings any joke: its videos must name the theme, like a hashtag's
CURTO = 90   # s: what fits a Reel. A TV episode is never a reference for one (Bruno, 2026-12-24)
TV = re.compile(r"pesadelo na cozinha|master ?chef|reapresenta|epis[oó]dio|temporada|programa completo|melhores momentos|cap[ií]tulo|novela|avenida brasil|brasil urgente|\bbbb\b|\bep\.? ?\d|\breact\b|gacha|minecraft|roblox", re.I)


def curto(v):
    """A Short made as one: up to 90 s, not a piece of a TV show, a game or a cartoon."""
    return 0 < (v.get("duracao") or v.get("duration") or 0) <= CURTO and not TV.search(f"{v.get('titulo') or v.get('title') or ''} {v.get('autor') or ''}")


PORTUGUES = re.compile(r"\b(não|nao|você|voce|vc|uma|um|é|da|do|das|dos|pra|pro|com|na|no|nas|nos|em|meu|minha|seu|sua|muito|assim|esse|essa|quando|isso|faz|fazer|receita)\b", re.I)


def do_tema(v, tema, lingua=None, etiqueta=False):
    """In Portuguese, and (from a hashtag page, where anyone borrows the tag) with the theme in its title or speech."""
    dito = re.sub(r"#\S+", " ", f"{v['titulo']} {v['fala']}")
    raiz = {p[:5] for p in palavras(tema) - {"meme", "memes", "video", "videos"}} or {p[:5] for p in palavras(tema)}
    return (str(lingua or "").startswith("pt") or bool(PORTUGUES.search(dito))) and (not etiqueta or any(p.startswith(tuple(raiz)) for p in palavras(f"{v['titulo']} {v['fala']}")))


def videos(tema, limite=36):
    """YouTube Shorts of the theme, in Portuguese when known: the hashtags' own Shorts pages and two searches."""
    yt = buscador_youtube()
    termos = sorted(palavras(tema) - {"meme", "memes", "video", "videos"}, key=lambda p: -len(p))[:2]
    tags = [f"https://www.youtube.com/hashtag/{t}/shorts" for t in dict.fromkeys(["".join(re.findall("[a-z0-9]+", sem_acento(tema))), *termos])]

    def procurar(onde):
        try:
            return list(yt.extract(onde, extract_flat=True, playlistend=50).get("entries") or [])
        except Exception:
            return None

    def um(codigo):
        try:
            info = yt.extract(f"https://www.youtube.com/watch?v={codigo}")
            if (info.get("language") or "pt").split("-")[0] != "pt":
                return None
            v = yt.video(info, "youtube", yt.speech(info))
            v["duracao"] = v["duracao"] or tempo.get(codigo)   # a busy YouTube hides it on the video's page; the search had it
            certo = curto(v) or (not v["duracao"] and codigo not in tempo and not TV.search(f"{v['titulo']} {v['autor']}"))   # from a Shorts page: short by itself
            return v if certo and do_tema(v, tema, info.get("language"), codigo not in achados) else None
        except Exception as error:
            erros.append(type(error).__name__)
            return None
    erros = []
    with ThreadPoolExecutor(6) as pool:
        buscas = list(pool.map(procurar, [f"ytsearch50:{tema} {x} #shorts" for x in FRASES] + tags))
        if all(b is None for b in buscas):
            raise OSError("O YouTube não respondeu.")
        tempo = {e["id"]: e["duration"] for b in buscas for e in b or [] if e and e.get("duration")}
        achados = {e["id"] for b in buscas[:len(FRASES) - 1] for e in b or [] if e}
        # a search tells length and views, so the long ones go now; a hashtag page only tells the id
        filas = [sorted((e for e in b if e and curto(e)), key=lambda e: -(e.get("view_count") or 0)) for b in buscas[:len(FRASES)] if b] + [[e for e in b if e and not TV.search(e.get("title") or "")] for b in buscas[len(FRASES):] if b]
        ordem = list(dict.fromkeys(e["id"] for posto in range(50) for f in filas for e in f[posto:posto + 1]))[:limite]
        lidos = [v for v in pool.map(um, ordem) if v]
        if ordem and len(erros) == len(ordem):
            raise OSError("O YouTube recusou todos os vídeos.")
        return lidos


def anuncio(v):
    """Views that were paid for: a lot of them and almost nobody liked it (under 0.4%)."""
    return v.get("likes") is not None and v["likes"] < v["views"] * 0.004


def radar(lista, vezes=1.5, minimo=5000):
    """Views ÷ followers of the channel ≥ 1.5 and more than 5 000 views: the theme pulled people from outside the channel."""
    out = []
    for v in lista:
        if v["publi"] or not v["views"] or not v["seguidores"] or v["views"] <= minimo or v["views"] / v["seguidores"] < vezes or anuncio(v):
            continue
        out.append({"titulo": limpar(v["titulo"])[:160], "link": v["link"], "views": v["views"], "vezes": round(v["views"] / v["seguidores"], 1), "fala": limpar(v["fala"])[:900]})
    return sorted(out, key=lambda v: -min(v["vezes"], 50) * v["views"] ** 0.25)[:10]
