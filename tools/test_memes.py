"""6.9.2: meme store, ranking, ideas and month plan, with invented videos (no network)."""
import subprocess
import sys
import tempfile
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE / "memes"))
import nucleo as n   # noqa: E402

NOW = time.time()


def ok(name, condition):
    print(("✓ " if condition else "✗ ") + name)
    if not condition:
        sys.exit(1)


def refuses(name, call):
    try:
        call()
    except n.MemeError:
        return ok(name, True)
    ok(name, False)


def video(num, autor="teste", views=1000, **more):
    return {"id": f"tt:{num}", "rede": "tiktok", "autor": autor, "link": f"https://www.tiktok.com/@{autor}/video/{num}", "titulo": "Teste", "duracao": 12,
            "publicado": int(NOW - 3 * 86400), "publi": False, "tela": "", "fala": "uma fala inventada só para este teste funcionar bem aqui", "capa": None,
            "views": views, "likes": 10, "comentarios": 1, "envios": 10, "salvos": 1, "seguidores": 1000, **more}


def reading(num, tipo="atendimento", humor=3):
    return {"id": f"tt:{num}", "entendi": True, "tipo": tipo, "piada": "O cliente pede uma coisa impossível.", "gancho": "Teste", "humor": humor, "gravavel": 4}


def idea(gancho, tipo="atendimento", src="tt:1", **more):
    return {"tipo": tipo, "molde": "pedido-impossivel", "gancho": gancho, "falas": ["Cliente: tem mesa?", "Atendente olha para a mesa."], "virada": "A mesa responde.",
            "segundos": 12, "precisa": "balcão", "humor": 3, "gravavel": 4, "inspirado_em": [src], **more}


with tempfile.TemporaryDirectory() as tmp:
    db = n.abrir(Path(tmp) / "a" / "memes.sqlite")

    # store
    n.guardar(db, [video(1, views=100)], "yt-dlp", NOW)
    n.guardar(db, [video(1, views=150, fala="", envios=None)], "tiktok-pagina", NOW)
    v = n.todos(db)[0]
    ok("mesmo vídeo no mesmo dia: uma linha, número novo", len(n.todos(db)) == 1 and v["views"] == 150 and db.execute("SELECT COUNT(*) FROM numeros").fetchone()[0] == 1)
    ok("resposta vazia não apaga a fala nem os envios", v["fala"] != "" and v["envios"] == 10)
    ok("achado por dois buscadores conta para os dois", db.execute("SELECT COUNT(*) FROM achados").fetchone()[0] == 2)
    n.guardar(db, [video(1, views=300)], "yt-dlp", NOW + 86400)
    ok("outro dia: nova leitura, a anterior fica", [r[0] for r in db.execute("SELECT views FROM numeros ORDER BY dia")] == [150, 300])

    def down(*_):
        raise RuntimeError("fora do ar")
    _, _, erro = n.buscar(db, "yt-dlp", "tema", "x", 5, funcao=down)
    ok("buscador fora do ar: avisa e guarda o que já tinha", erro == "fora do ar" and len(n.todos(db)) == 1 and n.placar(db)[-1]["sem_resposta"] == 1)
    refuses("buscador não instalado não roda", lambda: n.carregar("instaloader"))
    refuses("buscador inventado não roda", lambda: n.carregar("../x"))

    # OpenOutlier and Outlyr: invented answers, no app opened
    oo, ou = n.modulo("openoutlier"), n.modulo("outlyr")
    lista = [{"id": f"video{i:06d}", "titulo": "Teste", "views": 1000 * i, "nota": i} for i in range(1, 11)] + [{"id": "../../x", "views": 1}, {"id": None}]
    lido = lambda e: None if e["id"] == "video000010" else {**oo.linhas([{"id": e["id"], "views": 9001}], "teste")[0], "fala": "fala lida", "publicado": int(NOW)}
    vs, falhas = oo.buscar("perfil", "https://www.youtube.com/@teste", 3, lambda nome: lista if nome == "teste" else 1 / 0, lambda v, lim: n.completar_youtube(v, lim, lido))
    ok("OpenOutlier: todos os Shorts entram, só os 3 melhores são lidos, id estranho fica fora", len(vs) == 10 and [v["id"][3:] for v in vs if v["fala"]] == ["video000008", "video000009"])
    ok("OpenOutlier: o que não abriu fica com o número da lista", falhas == ["https://www.youtube.com/shorts/video000010"] and vs[9]["views"] == 10000 and vs[8]["nota"] == 9)
    n.guardar(db, vs, "openoutlier", NOW)
    n.guardar(db, [vs[8]], "yt-dlp", NOW + 5)
    ok("a nota do próprio app fica guardada", db.execute("SELECT nota FROM achados WHERE id = 'yt:video000009' AND buscador = 'openoutlier'").fetchone()[0] == 9)
    v9 = next(v for v in n.todos(db) if v["id"] == "yt:video000009")
    ok("o crédito é de quem achou primeiro, entre os pedidos", [n.quem_achou(db, v9, p) for p in (None, ["yt-dlp"], ["outlyr"])] == ["openoutlier", "yt-dlp", "yt-dlp"])
    for alvo in ("https://www.tiktok.com/@teste", "https://www.youtube.com/@teste/../x", "https://evil.com/@teste", "--help"):
        try:
            oo.buscar("perfil", alvo, 3, lambda _: 1 / 0)
            ok("OpenOutlier recusa " + alvo, False)
        except ValueError:
            ok("OpenOutlier recusa " + alvo, True)
    item = {"id": "video000099", "title": "Teste", "durationSeconds": 20, "publishedAt": "2026-12-01T10:00:00Z", "views": 500, "likes": 5, "comments": 1, "thumbnailUrl": None,
            "channel": {"title": "Canal Teste", "subscriberCount": 0}, "metrics": {"outlyrScore": 71}}
    v = ou.linhas({"mode": "live", "items": [item, {**item, "id": "x"}]})
    ok("Outlyr: resposta real vira vídeo com a nota do app", len(v) == 1 and v[0]["nota"] == 71 and v[0]["seguidores"] is None)
    for nome, faz in (("exemplos inventados são recusados", lambda: ou.linhas({"mode": "demo", "items": [item]})), ("sem chave nem abre o app", lambda: ou.buscar("tema", "x", 3, lambda *_: 1 / 0))):
        ou.CHAVE = Path(tmp) / "nao-existe.txt"
        try:
            faz()
            ok("Outlyr: " + nome, False)
        except RuntimeError:
            ok("Outlyr: " + nome, True)
    for tabela in ("videos", "achados", "numeros"):
        db.execute(f"DELETE FROM {tabela} WHERE id LIKE 'yt:%'")
    db.commit()

    # reading
    n.guardar(db, [video(2, autor="outro", fala="", tela=""), video(3, autor="ads", publi=True, views=9_000_000), video(4, autor="ads", titulo="Oi #publi", views=9_000_000)], "yt-dlp", NOW)
    q = {x["id"]: x for x in n.fila(db, 10)}
    ok("publicidade fica fora da fila", set(q) == {"tt:1", "tt:2"})
    ok("sem fala nem texto: precisa ver", q["tt:2"]["precisa_ver"] and not q["tt:1"]["precisa_ver"])
    ok("falas: só TikTok ainda não aberto e sem fala", n.sem_fala(db, 10) == ["https://www.tiktok.com/@outro/video/2"])
    refuses("tipo de humor inventado é recusado", lambda: n.analisar(db, [{**reading(1), "tipo": "x"}]))
    refuses("nota acima de 5 é recusada", lambda: n.analisar(db, [reading(1, humor=9)]))
    refuses("um item errado não guarda nada do lote", lambda: n.analisar(db, [reading(1), reading(999)]))
    ok("nada foi guardado do lote errado", db.execute("SELECT COUNT(*) FROM analises").fetchone()[0] == 0)
    n.analisar(db, [reading(1), {"id": "tt:2", "entendi": False, "motivo": "Sem fala"}])
    ok("piada não entendida nunca é sugerida", [x["id"] for x in n.ordenar(db)] == ["tt:1"])

    # ranking: 8 ordinary videos and one 10x above
    n.guardar(db, [video(100 + i, autor="base", views=1000) for i in range(8)] + [video(110, autor="base", views=10000, envios=300), video(120, autor="famoso", views=50000, envios=5)], "yt-dlp", NOW)
    n.analisar(db, [reading(100 + i) for i in range(8)] + [reading(110), reading(120)])
    r = n.ordenar(db, "mesma-regua")
    ok("mesma régua: 10x o normal ganha do perfil sem base", r[0]["id"] == "tt:110" and r[0]["pontos"] == 10 and all(x["id"] != "tt:120" for x in r))
    ok("no máximo 2 por perfil", sum(x["autor"] == "base" for x in r) == 2)
    ok("envios: quem mais mandou para alguém", n.ordenar(db, "envios")[0]["id"] == "tt:1" and n.ordenar(db, "envios")[1]["id"] == "tt:110")
    ok("o motivo aparece", "10,0x o normal do perfil" in r[0]["porque"] and "3,0% enviaram" in r[0]["porque"])
    n.guardar(db, [video(130, autor="velho", publicado=int(NOW - 40 * 86400), views=99999)], "yt-dlp", NOW)
    n.analisar(db, [reading(130)])
    ok("top recentes: só 15 dias", "tt:130" not in [x["id"] for x in n.ordenar(db, "top-recentes")])
    refuses("ranking inventado é recusado", lambda: n.ordenar(db, "x"))

    # taste
    n.guardar(db, [video(200, autor="a"), video(201, autor="b")], "yt-dlp", NOW)
    n.analisar(db, [reading(200, "absurdo"), reading(201, "medo")])
    pos = lambda: {x["id"]: x["pontos"] for x in n.ordenar(db, limite=50)}
    before = pos()
    n.guardar(db, [video(202, autor="c"), video(203, autor="d")], "yt-dlp", NOW)
    n.analisar(db, [reading(202, "absurdo"), reading(203, "medo")])
    n.votar(db, "tt:202", True)
    n.votar(db, "tt:203", False, "sem graça")
    after = pos()
    ok("um sim sobe o tipo, um não desce", after["tt:200"] > before["tt:200"] and after["tt:201"] < before["tt:201"])
    ok("o que Bruno recusou não volta", "tt:203" not in after)
    refuses("voto em vídeo desconhecido é recusado", lambda: n.votar(db, "tt:999999", True))

    # ideas
    refuses("ideia sem referência lida é recusada", lambda: n.criar_ideias(db, "Teste", [idea("Tem mesa livre?", src="tt:2")]))
    refuses("ideia baseada no que Bruno recusou é recusada", lambda: n.criar_ideias(db, "Teste", [idea("Tem mesa livre?", src="tt:203")]))
    refuses("texto copiado é recusado", lambda: n.criar_ideias(db, "Teste", [idea("Tem mesa livre?", falas=["Oi", "Uma fala inventada só para este teste funcionar"])]))
    refuses("gancho comprido é recusado", lambda: n.criar_ideias(db, "Teste", [idea("x" * 81)]))
    n.criar_ideias(db, "Teste", [idea(f"Pedido {i}", humor=5 - i / 10) for i in range(4)] + [idea("Medo 1", "medo", humor=1), idea("Lista 1", "lista", humor=1)])
    n.criar_ideias(db, "Teste", [idea("Pedido 0", humor=5)])
    ok("mesma ideia de novo não duplica", db.execute("SELECT COUNT(*) FROM ideias").fetchone()[0] == 6)
    n.criar_ideias(db, "Teste B", [idea("Da outra marca", humor=5)])

    # month
    ok("semanas seguem a quinta-feira", n.semanas("2027-01") == ["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"] and len(n.semanas("2026-12")) == 5)
    p = n.planejar(db, "Teste", "2027-01")
    kinds = [x["roteiro"]["tipo"] for x in p["pecas"]]
    ok("um meme por semana, no máximo 2 do mesmo tipo", len(p["pecas"]) == 4 and kinds.count("atendimento") == 2 and [x["ideia"] for x in p["pecas"]][:2] == ["Pedido 0", "Pedido 1"])
    ok("ideia de outra marca não entra", all(x["ideia"] != "Da outra marca" for x in p["pecas"]))
    ok("os campos cabem no planejamento do painel", all(len(x["ideia"]) <= 120 and len(x["nota"]) <= 500 and x["origem"] == "meme:1" for x in p["pecas"]))
    first = p["pecas"][0]["ideia_id"]
    n.votar(db, first, False)
    ok("ideia recusada sai do plano", first not in [x["ideia_id"] for x in n.planejar(db, "Teste", "2027-01")["pecas"]])
    ok("faltou ideia: a semana fica vazia", len(n.planejar(db, "Teste B", "2027-01")["semanas_vazias"]) == 3)
    ok("referência usada não é oferecida de novo", "tt:1" not in pos())
    db.close()

    cli = [sys.executable, str(HERE / "memes" / "memes.py"), "--pasta", tmp]
    run = lambda *a: subprocess.run([*cli, *a], capture_output=True, encoding="utf-8")
    ok("linha de comando: lista os buscadores", '"instaloader"' in run("buscadores").stdout)
    bad = run("plano", "Teste", "2027-13")
    ok("linha de comando: erro curto em português", bad.returncode == 1 and "AAAA-MM" in bad.stderr and "Traceback" not in bad.stderr)

# em_alta.py: what is far above each creator's normal, with the 5 most liked comments
import em_alta as alta   # noqa: E402
base = [video(i, views=1000) for i in range(10)]
ok("5x o normal entra; 4x com poucas views, não", [v["id"] for v in alta.escolher([*base, video(20, views=5000), video(21, views=4000)])] == ["tt:20"])
ok("3x entra com 50 mil views ou mais", [v["vezes"] for v in alta.escolher([video(i, views=20000) for i in range(10)] + [video(20, views=60000)])] == [3.0])
ok("propaganda e perfil com poucos vídeos ficam fora", alta.escolher([*base, video(20, views=90000, publi=True)]) == [] and alta.escolher([video(1), video(2, views=90000)]) == [])
ok("no máximo 4 por criador", len(alta.escolher([*base, *(video(30 + i, views=9000 + i) for i in range(6))])) == 4)
resposta = {"comments": [{"text": f"c{i}", "digg_count": i, "reply_comment_total": 0, "user": {"unique_id": "alguem"}} for i in range(9)] + [{"text": " ", "digg_count": 99}]}
top = alta.melhores(resposta)
ok("5 comentários, os mais curtidos primeiro, sem figurinha e sem o nome de quem escreveu", [c["texto"] for c in top] == ["c8", "c7", "c6", "c5", "c4"] and "alguem" not in str(top))
ler = lambda tipo, link, limite: ([], []) if link.endswith("fora") else ([*base, video(20, views=5000)], [])   # noqa: E731
r = alta.em_alta(["teste", "fora"], ler, lambda vid: None)
ok("criador fora do ar vira aviso; comentário que não veio fica vazio, nunca inventado", r["avisos"] == ["fora não respondeu."] and r["videos"][0]["top"] is None)
print("tudo certo")
