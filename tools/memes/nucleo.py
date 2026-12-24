"""6.9.2: the meme store, the ranking and the month plan. Every Buscador brings videos in one shape; everything after that is the same.

Nothing here decides if a joke is funny: an agent reads the speech (analise), Bruno's yes / no (gosto) weighs more than the
numbers, and a video whose joke nobody understood is never suggested.
"""
import hashlib
import importlib.util
import json
import math
import re
import sqlite3
import statistics
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
TIPOS = {
    "atendimento": "Atendente x cliente, com virada na última fala", "absurdo": "Coisa impossível levada a sério ou ao pé da letra",
    "trabalho": "Vida de quem trabalha: patrão, colega, fim do turno", "virada": "Um lado educado ou triste, o outro responde o contrário",
    "discurso": "Tom épico para coisa boba", "medo": "O medo da pessoa dito em voz alta pelos outros", "pessoa": "Imitação de um tipo que todos conhecem",
    "lista": "Lista em que cada item fica mais absurdo", "casal": "Situação de casal ou amizade que todos reconhecem", "oficio": "Sem piada: o trabalho bem feito",
}
RANKINGS = ("equilibrado", "mesma-regua", "envios", "top-recentes")
DO_YOUTUBE = ("yt-dlp", "openoutlier", "outlyr")
MIN_BASE = 8          # videos of one profile needed to know its normal
MAX_POR_AUTOR = 2
MAX_POR_TIPO = 2      # per month plan


class MemeError(Exception):
    pass


def abrir(path):
    path.parent.mkdir(parents=True, exist_ok=True)
    db = sqlite3.connect(path, timeout=15)
    db.row_factory = sqlite3.Row
    db.executescript("""
        CREATE TABLE IF NOT EXISTS videos (id TEXT PRIMARY KEY, rede TEXT NOT NULL, autor TEXT NOT NULL, link TEXT NOT NULL, titulo TEXT NOT NULL,
            duracao INTEGER, publicado INTEGER, publi INTEGER NOT NULL, tela TEXT NOT NULL, fala TEXT NOT NULL, capa TEXT);
        CREATE TABLE IF NOT EXISTS achados (id TEXT NOT NULL, buscador TEXT NOT NULL, em INTEGER NOT NULL, PRIMARY KEY (id, buscador));
        CREATE TABLE IF NOT EXISTS numeros (id TEXT NOT NULL, dia TEXT NOT NULL, views INTEGER, likes INTEGER, comentarios INTEGER, envios INTEGER,
            salvos INTEGER, seguidores INTEGER, PRIMARY KEY (id, dia));
        CREATE TABLE IF NOT EXISTS buscas (em INTEGER NOT NULL, buscador TEXT NOT NULL, tipo TEXT NOT NULL, alvo TEXT NOT NULL, lidos INTEGER NOT NULL,
            falhas INTEGER NOT NULL, segundos REAL NOT NULL, erro TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS analises (id TEXT PRIMARY KEY, dados TEXT NOT NULL, em INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS gosto (id TEXT PRIMARY KEY, voto INTEGER NOT NULL, porque TEXT NOT NULL, em INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS ideias (id INTEGER PRIMARY KEY, marca TEXT NOT NULL, gancho TEXT NOT NULL, dados TEXT NOT NULL, voto INTEGER,
            em INTEGER NOT NULL, UNIQUE (marca, gancho));
    """)
    if "porque" not in {r["name"] for r in db.execute("PRAGMA table_info(ideias)")}:
        db.execute("ALTER TABLE ideias ADD COLUMN porque TEXT NOT NULL DEFAULT ''")
        db.commit()
    if "nota" not in {r["name"] for r in db.execute("PRAGMA table_info(achados)")}:   # the searcher's own score, in its own scale
        db.execute("ALTER TABLE achados ADD COLUMN nota REAL")
        db.commit()
    return db


# ── searchers ───────────────────────────────────────────────────────────────────────────────────────────────────────
def buscadores():
    return {p.parent.name: json.loads(p.read_text(encoding="utf-8")) for p in sorted((HERE / "buscadores").glob("*/buscador.json"))}


def modulo(nome):
    spec = importlib.util.spec_from_file_location("buscador_" + nome.replace("-", "_"), HERE / "buscadores" / nome / "buscar.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def carregar(nome):
    info = buscadores().get(nome)
    if info is None:
        raise MemeError("Buscador desconhecido. Veja: memes.py buscadores")
    if info["estado"] != "pronto":
        raise MemeError(f"{info['nome']} não roda sozinho: {info.get('motivo') or info['sobre']}")
    return modulo(nome).buscar


def completar_youtube(videos, limite, ler=None):
    """For searchers that only list: yt-dlp reads date, exact numbers and speech of the best `limite`. The others stay as listed."""
    ler = ler or modulo("yt-dlp").full
    melhores = sorted(videos, key=lambda v: (-(v["nota"] or 0), -(v["views"] or 0)))[:limite]
    with ThreadPoolExecutor(4) as pool:
        lidos = dict(zip([v["id"] for v in melhores], pool.map(lambda v: ler({"id": v["id"][3:]}), melhores)))
    return [{**lidos[v["id"]], "nota": v["nota"]} if lidos.get(v["id"]) else v for v in videos], [v["link"] for v in melhores if not lidos[v["id"]]]


def guardar(db, videos, buscador, now=None):
    now = int(now or time.time())
    with db:
        for v in videos:
            # an empty text never erases one read before (captions come and go)
            db.execute("""INSERT INTO videos (id, rede, autor, link, titulo, duracao, publicado, publi, tela, fala, capa) VALUES (?,?,?,?,?,?,?,?,?,?,?)
                ON CONFLICT(id) DO UPDATE SET titulo = excluded.titulo, duracao = COALESCE(excluded.duracao, duracao), publicado = COALESCE(excluded.publicado, publicado),
                    publi = MAX(publi, excluded.publi), tela = CASE excluded.tela WHEN '' THEN tela ELSE excluded.tela END,
                    fala = CASE excluded.fala WHEN '' THEN fala ELSE excluded.fala END, capa = COALESCE(excluded.capa, capa)""",
                       (v["id"], v["rede"], v["autor"], v["link"], v["titulo"], v["duracao"], v["publicado"], int(v["publi"] or bool(re.search(r"#publi(?!c)", v["titulo"], re.I))),
                        v["tela"], v["fala"], v["capa"]))
            db.execute("""INSERT INTO achados (id, buscador, em, nota) VALUES (?,?,?,?)
                ON CONFLICT(id, buscador) DO UPDATE SET nota = COALESCE(excluded.nota, nota)""", (v["id"], buscador, now, v.get("nota")))
            db.execute("""INSERT INTO numeros VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id, dia) DO UPDATE SET views = COALESCE(excluded.views, views),
                likes = COALESCE(excluded.likes, likes), comentarios = COALESCE(excluded.comentarios, comentarios), envios = COALESCE(excluded.envios, envios),
                salvos = COALESCE(excluded.salvos, salvos), seguidores = COALESCE(excluded.seguidores, seguidores)""",
                       (v["id"], time.strftime("%Y-%m-%d", time.localtime(now)), v["views"], v["likes"], v["comentarios"], v["envios"], v["salvos"], v["seguidores"]))


def buscar(db, nome, tipo, alvo, limite, funcao=None, now=None):
    run = funcao or carregar(nome)
    start, videos, falhas, erro = time.monotonic(), [], [], ""
    try:
        videos, falhas = run(tipo, alvo, limite)
    except Exception as error:   # a searcher that is down never loses what was read before
        erro = str(error)[:300] or type(error).__name__
    guardar(db, videos, nome, now)
    with db:
        db.execute("INSERT INTO buscas VALUES (?,?,?,?,?,?,?,?)", (int(now or time.time()), nome, tipo, json.dumps(alvo, ensure_ascii=False), len(videos),
                                                                 len(falhas), round(time.monotonic() - start, 1), erro))
    return videos, falhas, erro


# ── reading and taste ───────────────────────────────────────────────────────────────────────────────────────────────
def todos(db):
    rows = db.execute("""SELECT v.*, n.dia, n.views, n.likes, n.comentarios, n.envios, n.salvos, n.seguidores, a.dados analise, g.voto, g.porque
        FROM videos v JOIN numeros n ON n.id = v.id AND n.dia = (SELECT MAX(dia) FROM numeros WHERE id = v.id)
        LEFT JOIN analises a ON a.id = v.id LEFT JOIN gosto g ON g.id = v.id""").fetchall()
    out = []
    for r in rows:
        v = dict(r)
        v["analise"] = json.loads(v["analise"]) if v["analise"] else None
        out.append(v)
    return out


def fila(db, limite):
    """Videos nobody has read yet, the most watched first. Without speech or screen text somebody has to look at the video."""
    wait = [v for v in todos(db) if v["analise"] is None and not v["publi"] and v["views"] is not None]
    wait.sort(key=lambda v: -v["views"])
    keys = ("id", "link", "autor", "titulo", "tela", "fala", "duracao", "views", "comentarios", "envios", "seguidores")
    return [{**{k: v[k] for k in keys}, "precisa_ver": not (v["fala"] or v["tela"])} for v in wait[:limite]]


def sem_fala(db, limite):
    """TikTok links whose page was never opened, the most watched first: a profile search brings numbers but no speech."""
    opened = {r["id"] for r in db.execute("SELECT id FROM achados WHERE buscador = 'tiktok-pagina'")}
    wait = [v for v in todos(db) if v["rede"] == "tiktok" and v["id"] not in opened and not v["fala"] and not v["analise"] and not v["publi"] and v["views"]]
    return [v["link"] for v in sorted(wait, key=lambda v: -v["views"])[:limite]]


def texto(value, campo, maximo, minimo=1):
    if not isinstance(value, str) or not minimo <= len(value.strip()) <= maximo:
        raise MemeError(f"{campo}: escreva de {minimo} a {maximo} caracteres.")
    return " ".join(value.split())


def nota(value, campo):
    if type(value) not in (int, float) or not 0 <= value <= 5:
        raise MemeError(f"{campo}: nota de 0 a 5.")
    return value


def analisar(db, itens):
    known = {r["id"] for r in db.execute("SELECT id FROM videos")}
    clean = []
    for i in itens if isinstance(itens, list) else [itens]:
        if not isinstance(i, dict) or i.get("id") not in known:
            raise MemeError(f"Vídeo desconhecido: {i.get('id') if isinstance(i, dict) else i}")
        if i.get("entendi") is not True:
            clean.append((i["id"], {"entendi": False, "motivo": texto(i.get("motivo"), "motivo", 300)}))
            continue
        if i.get("tipo") not in TIPOS:
            raise MemeError(f"tipo: use um destes: {', '.join(TIPOS)}")
        clean.append((i["id"], {"entendi": True, "tipo": i["tipo"], "piada": texto(i.get("piada"), "piada", 300, 10), "gancho": texto(i.get("gancho"), "gancho", 160),
                                "humor": nota(i.get("humor"), "humor"), "gravavel": nota(i.get("gravavel"), "gravavel")}))
    with db:
        for vid, data in clean:
            db.execute("INSERT INTO analises VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET dados = excluded.dados, em = excluded.em",
                       (vid, json.dumps(data, ensure_ascii=False), int(time.time())))
    return len(clean)


def votar(db, vid, sim, porque=""):
    if str(vid).startswith("ideia:"):
        changed = db.execute("UPDATE ideias SET voto = ?, porque = ? WHERE id = ?", (1 if sim else -1, porque, vid[6:])).rowcount
        db.commit()
    else:
        changed = db.execute("SELECT 1 FROM videos WHERE id = ?", (vid,)).fetchone()
        if changed:
            with db:
                db.execute("INSERT INTO gosto VALUES (?,?,?,?) ON CONFLICT(id) DO UPDATE SET voto = excluded.voto, porque = excluded.porque, em = excluded.em",
                           (vid, 1 if sim else -1, porque, int(time.time())))
    if not changed:
        raise MemeError("Não achei esse vídeo ou ideia.")


def gosto_por_tipo(db):
    """-1…1 per kind of humour, from Bruno's answers on videos and on ideas. Few answers weigh little."""
    votes = {}
    for r in db.execute("SELECT a.dados, g.voto FROM gosto g JOIN analises a ON a.id = g.id UNION ALL SELECT dados, voto FROM ideias WHERE voto IS NOT NULL"):
        kind = json.loads(r[0]).get("tipo")
        if kind:
            votes.setdefault(kind, []).append(r[1])
    return {k: sum(v) / (len(v) + 2) for k, v in votes.items()}


# ── ranking ─────────────────────────────────────────────────────────────────────────────────────────────────────────
def normal(videos):
    by = {}
    for v in videos:
        if v["views"] and not v["publi"]:
            by.setdefault((v["rede"], v["autor"].lower()), []).append(v["views"])
    return {k: statistics.median(x) for k, x in by.items() if len(x) >= MIN_BASE}


def forca(v, base):
    """What the numbers say, 0…5 or None: times above the profile's normal and how many viewers sent it to somebody."""
    parts, why = [], []
    usual = base.get((v["rede"], v["autor"].lower()))
    if v["views"] and usual:
        times = v["views"] / usual
        parts.append(min(5, max(0, 1.25 * math.log2(times) + 1)))
        why.append(f"{times:.1f}x o normal do perfil".replace(".", ","))
    elif v["views"] and v["seguidores"]:
        reach = v["views"] / v["seguidores"]
        parts.append(min(5, max(0, 1.2 * math.log10(reach) + 2)))
        why.append(f"{reach:.0f} views por seguidor" if reach >= 1 else "menos views que seguidores")
    if v["views"] and v["envios"] is not None and v["views"] >= 1000:
        rate = v["envios"] / v["views"]
        parts.append(min(5, rate * 100 * 5 / 3))   # 3% or more of the viewers sent it = 5
        why.append(f"{rate:.1%} enviaram".replace(".", ","))
    return (sum(parts) / len(parts) if parts else None), why


def ordenar(db, ranking="equilibrado", limite=20, now=None):
    if ranking not in RANKINGS:
        raise MemeError(f"Ranking desconhecido. Use: {', '.join(RANKINGS)}")
    now = now or time.time()
    videos = todos(db)
    base, taste = normal(videos), gosto_por_tipo(db)
    used = {i for r in db.execute("SELECT dados FROM ideias") for i in json.loads(r[0])["inspirado_em"]}
    out = []
    for v in videos:
        a = v["analise"]
        if v["publi"] or v["voto"] == -1 or v["id"] in used or not a or not a["entendi"]:
            continue
        if ranking == "top-recentes" and (not v["publicado"] or now - v["publicado"] > 15 * 86400):
            continue
        numbers, why = forca(v, base)
        if ranking == "mesma-regua":
            usual = base.get((v["rede"], v["autor"].lower()))
            points = v["views"] / usual if usual and v["views"] else None
        elif ranking == "envios":
            points = v["envios"] / v["views"] if v["views"] and v["envios"] is not None else None
        elif ranking == "top-recentes":
            points = v["views"]
        else:
            points = 0.45 * a["humor"] + 0.2 * a["gravavel"] + 0.35 * (numbers if numbers is not None else 1.5) + 1.5 * taste.get(a["tipo"], 0) + (1.5 if v["voto"] == 1 else 0)
        if points is None:
            continue   # no data for this ruler: said by its absence, never guessed
        if v["voto"] == 1:
            why.insert(0, "Bruno gostou")
        out.append({"id": v["id"], "link": v["link"], "autor": v["autor"], "views": v["views"], "tipo": a["tipo"], "piada": a["piada"], "gancho": a["gancho"],
                    "pontos": round(points, 3), "porque": why or ["pouca base"], "_views": v["views"] or 0})
    out.sort(key=lambda x: (-x["pontos"], -x.pop("_views")))
    count, short = {}, []
    for x in out:
        count[x["autor"]] = count.get(x["autor"], 0) + 1
        if count[x["autor"]] <= MAX_POR_AUTOR:
            short.append(x)
    return short[:limite]


# ── ideas and the month ─────────────────────────────────────────────────────────────────────────────────────────────
def palavras(text):
    return re.findall(r"\w+", text.lower())


def copia(text, source, size=7):
    """True when 7 words in a row come from the source: we borrow how a joke works, never its words."""
    a, b = palavras(text), palavras(source)
    seen = {tuple(b[i:i + size]) for i in range(len(b) - size + 1)}
    return any(tuple(a[i:i + size]) in seen for i in range(len(a) - size + 1))


def ganchos():
    return json.loads((HERE / "ganchos.json").read_text(encoding="utf-8"))


def criar_ideias(db, marca, itens):
    marca = texto(marca, "marca", 60)
    videos = {v["id"]: v for v in todos(db)}
    hooks = {h["id"] for h in ganchos()}
    clean = []
    for i in itens if isinstance(itens, list) else [itens]:
        name = f"Ideia \"{str(i.get('gancho'))[:40]}\""
        try:
            if i.get("tipo") not in TIPOS:
                raise MemeError(f"tipo: use um destes: {', '.join(TIPOS)}")
            if i.get("molde") not in hooks:
                raise MemeError(f"molde: use um destes: {', '.join(sorted(hooks))}")
            falas = i.get("falas")
            if not isinstance(falas, list) or not 2 <= len(falas) <= 12:
                raise MemeError("falas: de 2 a 12 linhas (fala ou ação).")
            seconds = i.get("segundos")
            if type(seconds) is not int or not 5 <= seconds <= 60:
                raise MemeError("segundos: de 5 a 60.")
            sources = i.get("inspirado_em")
            if not isinstance(sources, list) or not sources:
                raise MemeError("inspirado_em: diga de qual vídeo veio o jeito da piada.")
            for s in sources:
                v = videos.get(s)
                if not v or not v["analise"] or not v["analise"]["entendi"]:
                    raise MemeError(f"inspirado_em: {s} ainda não foi lido e entendido.")
                if v["voto"] == -1:
                    raise MemeError(f"inspirado_em: Bruno não gostou de {s}.")
            data = {"tipo": i["tipo"], "molde": i["molde"], "gancho": texto(i.get("gancho"), "gancho", 80, 5), "falas": [texto(f, "fala", 240) for f in falas],
                    "virada": texto(i.get("virada"), "virada", 240, 5), "segundos": seconds, "precisa": texto(i.get("precisa"), "precisa", 200),
                    "humor": nota(i.get("humor"), "humor"), "gravavel": nota(i.get("gravavel"), "gravavel"), "inspirado_em": sources}
            whole = " ".join([data["gancho"], *data["falas"], data["virada"]])
            if len(nota_da_peca(data)) > 500:
                raise MemeError("roteiro comprido demais: falas + virada + precisa cabem em 500 letras.")
            for s in sources:
                if copia(whole, f"{videos[s]['fala']} {videos[s]['tela']}"):
                    raise MemeError(f"texto copiado de {s}. Use o jeito da piada, com outras palavras.")
        except MemeError as error:
            raise MemeError(f"{name}: {error}") from None
        clean.append(data)
    with db:
        for d in clean:
            db.execute("INSERT INTO ideias (marca, gancho, dados, em) VALUES (?,?,?,?) ON CONFLICT(marca, gancho) DO UPDATE SET dados = excluded.dados, em = excluded.em",
                       (marca, d["gancho"], json.dumps(d, ensure_ascii=False), int(time.time())))
    return len(clean)


def nota_da_peca(d):
    """The script as one note, as it goes into the plan (max 500 there). Same text as painel_meme_nota() in lib/memes.php."""
    return "\n".join([*d["falas"], f"Virada: {d['virada']}", f"{d['segundos']} s. Precisa: {d['precisa']}"])


def id_no_painel(marca, gancho):
    """The same idea always gets the same id, so sending it twice is one idea."""
    return hashlib.sha256(f"{marca}\0{gancho}".encode()).hexdigest()[:16]


def quem_achou(db, video, pedidos=None):
    """The searcher that found a YouTube video first, among the ones asked for. TikTok is always read by its page."""
    if video["rede"] != "youtube":
        return "tiktok-pagina"
    nomes = [r["buscador"] for r in db.execute("SELECT buscador FROM achados WHERE id = ? ORDER BY em, rowid", (video["id"],))]
    return next((b for b in nomes if b in DO_YOUTUBE and (pedidos is None or b in pedidos)), "yt-dlp")


def exportar(db, marca, nomes=None, videos=None, pedidos=None):
    """Ideas in the shape the panel accepts (lib/memes.php painel_meme_clean). `marca` is the brand's key there."""
    videos = videos or {v["id"]: v for v in todos(db)}
    base, out = normal(list(videos.values())), []
    for r in db.execute("SELECT * FROM ideias WHERE marca = ? ORDER BY id", (marca,)):
        if nomes is not None and r["gancho"] not in nomes:
            continue
        d = json.loads(r["dados"])
        sources = [videos[s] for s in d["inspirado_em"][:3]]
        out.append({"id": id_no_painel(marca, r["gancho"]), "brand": marca, **{k: d[k] for k in ("tipo", "gancho", "falas", "virada", "segundos", "precisa")},
                    "buscador": quem_achou(db, sources[0], pedidos),
                    "refs": [{"link": v["link"], "views": v["views"], "porque": forca(v, base)[1]} for v in sources]})
    return out


def aplicar_votos(db, votos):
    """Bruno's yes / no from the panel → the local store, where it weighs in the next ranking and the next prompt."""
    known = {id_no_painel(r["marca"], r["gancho"]): r["id"] for r in db.execute("SELECT id, marca, gancho FROM ideias")}
    answered = {known[v["id"]]: v for v in votos if v["id"] in known}
    with db:
        db.execute("UPDATE ideias SET voto = NULL, porque = '' WHERE length(marca) = 32")   # an answer taken back in the panel is taken back here
        for key, v in answered.items():
            db.execute("UPDATE ideias SET voto = ?, porque = ? WHERE id = ?", (1 if v["voto"] else -1, v["motivo"], key))
    return len(answered)


def semanas(mes):
    """The Mondays of a month's weeks, by the panel's rule: a week belongs to the month of its Thursday."""
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", mes):
        raise MemeError("mês: use AAAA-MM.")
    day, out = date.fromisoformat(mes + "-01"), []
    while day.isoformat()[:7] == mes:
        if day.weekday() == 3:
            out.append((day - timedelta(days=3)).isoformat())
        day += timedelta(days=1)
    return out


def planejar(db, marca, mes):
    """One meme a week, the best ideas first, at most 2 of a kind. The fields are the ones the panel's plan accepts (lib/plano.php)."""
    weeks, taste, videos = semanas(mes), gosto_por_tipo(db), {v["id"]: v for v in todos(db)}
    ideas = []
    for r in db.execute("SELECT * FROM ideias WHERE marca = ? AND COALESCE(voto, 0) >= 0", (marca,)):
        d = json.loads(r["dados"])
        if any((videos[s]["voto"] or 0) < 0 for s in d["inspirado_em"]):
            continue   # Bruno changed his mind about the video behind it
        ideas.append((0.6 * d["humor"] + 0.4 * d["gravavel"] + 1.5 * taste.get(d["tipo"], 0) + (3 if r["voto"] == 1 else 0), r["id"], d))
    ideas.sort(key=lambda x: (-x[0], x[1]))
    kinds, picked = {}, []
    for _, key, d in ideas:
        if len(picked) < len(weeks) and kinds.get(d["tipo"], 0) < MAX_POR_TIPO:
            kinds[d["tipo"]] = kinds.get(d["tipo"], 0) + 1
            picked.append((key, d))
    pieces = []
    for week, (key, d) in zip(weeks, picked):
        source = d["inspirado_em"][0]
        pieces.append({"semana": week, "formato": "meme", "ideia": d["gancho"], "nota": nota_da_peca(d), "link": videos[source]["link"],
                       "origem": f"meme:{source[3:]}" if source.startswith("tt:") else None, "ideia_id": f"ideia:{key}", "roteiro": d})
    chosen = {k for k, _ in picked}
    return {"marca": marca, "mes": mes, "pecas": pieces, "semanas_vazias": weeks[len(pieces):],
            "reservas": [{"ideia_id": f"ideia:{k}", "gancho": d["gancho"]} for _, k, d in ideas if k not in chosen]}


def placar(db):
    """How each searcher is doing: answers, time and how many of its videos Bruno liked."""
    out = []
    for name in buscadores():
        s = db.execute("SELECT COUNT(*) n, SUM(erro != '') erros, SUM(lidos) lidos, SUM(falhas) falhas, AVG(segundos) seg FROM buscas WHERE buscador = ?", (name,)).fetchone()
        g = db.execute("SELECT SUM(voto = 1) sim, COUNT(*) total FROM gosto JOIN achados USING (id) WHERE buscador = ?", (name,)).fetchone()
        out.append({"buscador": name, "buscas": s["n"], "sem_resposta": s["erros"] or 0, "videos": s["lidos"] or 0, "falhas": s["falhas"] or 0,
                    "segundos": round(s["seg"] or 0, 1), "bruno_gostou": f"{g['sim'] or 0} de {g['total']}"})
    return out
