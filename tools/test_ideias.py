"""6.9.2.9 Ideias: a search asked on the web → this PC → videos to swipe → the bank → a planned piece.

Real PHP, fake Notion, temp folders. No internet: what the pages answer is invented here.
"""
import base64
import concurrent.futures
import datetime
import json
import os
import shutil
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE / "memes")]
import achar  # noqa: E402
import harness3 as H  # noqa: E402
import nucleo as n  # noqa: E402
import pc_worker  # noqa: E402
from harness3 import R, ok  # noqa: E402
from pc_worker import Queue, QueueError, run_capas, run_once, run_videos  # noqa: E402

TOKEN, PIN, WORKER = "AdminTesteToken0123456789abcdefghijklmnopq", "4321", "worker-key-de-teste-0123456789abcdef0123"
CRON = "cron-key-de-teste-0123456789abcdef"
OUT = Path(tempfile.mkdtemp(prefix="painel_ideias_"))
JPEG = base64.b64encode(b"\xff\xd8\xff\xe0 capa de teste").decode()


def video(num, autor="teste", views=50000, **k):
    return {"id": f"tt:{num}", "rede": "tiktok", "autor": autor, "link": f"https://www.tiktok.com/@{autor}/video/{num}", "titulo": f"Teste {num} #humor @alguem", "duracao": 12, "publicado": 1798000000,
            "publi": False, "tela": "", "fala": "", "capa": "https://p16.tiktokcdn.com/x.jpg", "views": views, "likes": 1, "comentarios": 1, "envios": 900, "salvos": 1, "seguidores": 1000, **k}


def test_pc():
    print("No PC (internet de mentira)")
    ok(achar.links_em("x https://www.tiktok.com/@a.b/video/1234567890?q https://www.tiktok.com/@a.b/video/1234567890 https://www.tiktok.com.mau.com/@a/video/1234567890") == ["https://www.tiktok.com/@a.b/video/1234567890"], "links: sem repetir, só do TikTok")
    ok(achar.tags_do_tema("Garçom e cliente humor") == ["garcomclientehumor", "humorgarcom", "memegarcom"], "tema vira hashtags sem acento", str(achar.tags_do_tema("Garçom e cliente humor")))
    ok(achar.link_do("te.ste 1234567890") == "https://www.tiktok.com/@te.ste/video/1234567890" and achar.link_do("curto ZMabc12") == "https://vm.tiktok.com/ZMabc12/", "o endereço é montado aqui")
    for ruim in ("https://mau.com", "a/../b 1234567890", "curto a/b", ""):
        try:
            achar.link_do(ruim)
            ok(False, f"link estranho: {ruim}")
        except n.MemeError:
            pass
    ok(achar.sem_nomes([{"texto": "@fulano olha isso", "curtidas": 3}, {"texto": "@so.nome", "curtidas": 2}]) == [{"texto": "olha isso", "curtidas": 3}] and achar.sem_nomes(None) is None, "comentários sem o nome de quem foi marcado")
    pasta = OUT / "pc"
    pasta.mkdir()
    db = n.abrir(OUT / "pc.sqlite")
    pedidas = []

    def paginas(pedidos):
        pedidas.extend(pedidos)
        return [{"modo": 1, "id": "1000000001", "titulo": "Quando o cliente pede desconto #humor", "som": "77", "tags": ["fyp", "garcom"]} if p["modo"] == "video"
                else {"links": [f"https://www.tiktok.com/@{p['modo']}/video/20000000{i:02d}" for i in range(9)]} if p["modo"] in ("som", "tag") else None for p in pedidos]
    web = lambda t: pedidas.append({"modo": "web", "v": t}) or [f"https://www.tiktok.com/@web{i}/video/30000000{i:02d}" for i in range(6)]
    ler = lambda link: None if link.endswith("05") else video(link.rsplit("/", 1)[1], link.split("@")[1].split("/")[0], publi=link.endswith("04"), views=1000 if link.endswith("03") else 60000)
    perfil = lambda tipo, alvo, limite: ([video(f"9{abs(hash(alvo)) % 10**9:09d}{i}", alvo.split("@")[1], views=10000) for i in range(10)], [])
    fontes = {"paginas": paginas, "pela_web": web, "ler_um": ler, "perfil": perfil, "comentar": lambda i: None if i.endswith("00") else [{"texto": "kkk @x", "curtidas": 5}], "baixar": lambda listas: [JPEG] + [None] * (len(listas) - 1)}
    achar.time.sleep, dormir = lambda _s: None, achar.time.sleep
    try:
        achar.buscar(db, {"tipo": "parecidos", "alvo": "teste 1000000001"}, pasta, **dict(fontes))
        v = json.loads((pasta / "videos.json").read_text(encoding="utf-8"))
        modos = [(p["modo"], p["v"]) for p in pedidas]
        ok(("som", "77") in modos and ("tag", "garcom") in modos and ("tag", "fyp") not in modos and any(m == "web" and t.startswith("Quando o cliente") for m, t in modos), "parecidos: som, hashtags que dizem algo e as palavras", str(modos))
        ok(all(x["vezes"] == 6.0 for x in v) and len(v) >= 5, "cada vídeo comparado com o normal do criador", str([x["vezes"] for x in v]))
        autores = [x["autor"] for x in v]
        ok(max(autores.count(a) for a in autores) <= 3 and not any(x["link"].endswith(("03", "04", "05")) for x in v), "no máximo 3 por criador; propaganda, vídeo fraco e o que não abriu ficam fora")
        ok(v[0]["capa"] == JPEG and v[1]["capa"] is None and {None, "kkk"} >= {x["top"] and x["top"][0]["texto"] for x in v}, "sem capa ou sem resposta = vazio, nunca inventado")
        achar.entregues(db, [x["link"] for x in v])
        (pasta / "videos.json").unlink()
        achar.buscar(db, {"tipo": "parecidos", "alvo": "teste 1000000001"}, pasta, **{**fontes, "ler_um": lambda link: ler(link) if link in [x["link"] for x in v] else None})
        ok(json.loads((pasta / "videos.json").read_text(encoding="utf-8")) == [], "o que já foi para o painel não vai de novo; nada novo termina normal, sem erro")
        (pasta / "videos.json").unlink()
        for tipo, alvo in (("tema", "garçom e cliente"), ("hashtag", "humor"), ("som", "teste 1000000001"), ("criador", "tiktok teste"), ("youtube", "garçom")):
            achou, _ = achar.procurar(tipo, alvo, paginas, web, ler, lambda t, a, l: ([video(5000000000 + i) for i in range(4)], []))
            ok(len(achou) > 0, f"{tipo}: traz vídeos")
        achou, _ = achar.procurar("alta", "comedia", lambda p: [{"videos": [{**{k: video(7)[k] for k in ("autor", "titulo", "duracao", "publicado", "capa", "views", "likes", "comentarios", "envios", "salvos", "seguidores", "publi")}, "id": str(7000000000 + i), "lingua": lingua}
                                                                              for i, lingua in enumerate(["pt", "en", "un"])]}])
        ok([x["id"] for x in achou] == ["tt:7000000000", "tt:7000000002"], "em alta: só português ou sem idioma")
        try:
            achar.buscar(db, {"tipo": "hashtag", "alvo": "nada"}, OUT / "pc", **{**fontes, "paginas": lambda p: [None], "pela_web": lambda t: []})
            ok(False, "nada encontrado")
        except n.MemeError as error:
            ok("Nada encontrado" in str(error), "nada encontrado: diz em português")
        c = achar.capas_dos_links(["https://youtu.be/EXEMPLO0001", "https://vm.tiktok.com/ZMabc12", "https://www.instagram.com/reel/x"], lambda listas: [JPEG if x else None for x in listas], lambda link: {"thumbnail": "https://p16.tiktokcdn.com/y.jpg"})
        ok([bool(x["capa"]) for x in c] == [True, True, False], "miniaturas: YouTube e TikTok; Instagram fica sem")
    finally:
        achar.time.sleep = dormir
        db.close()


def main():
    test_pc()
    # one open suggestion for each of two sister brands, and one already turned into a post
    dono = "0" * 29 + "c0"
    for k, (cli, titulo, status) in enumerate(((R.CL_A, "Sugestão de A", "Recebida"), (R.CL_A2, "Sugestão de A2", "Em análise"), (R.CL_A, "Sugestão recusada", "Descartada"))):
        R.PAGES[f"{dono}{k}"] = {"id": R.dashed(f"{dono}{k}"), "in_trash": False, "parent": {"type": "data_source_id", "data_source_id": R.dashed(H.DS["Sugestões"])}, "properties": {
            "Título": {"type": "title", "title": [{"plain_text": titulo}]}, "Cliente": R.rel(cli), "Link": {"type": "url", "url": None}, "Tipo": R.sel("Ideia"), "Nota": R.rt(titulo), "Status": R.sel(status),
            "Post gerado": R.rel(), "Criado em": {"type": "created_time", "created_time": "2026-12-01T14:00:00.000Z"}}}
    E = H.Env({"admin": {"token": TOKEN, "pin": PIN}, "worker_key": WORKER, "cron_key": CRON})
    try:
        _, _, h = E.req("POST", "admin.php", {"action": "login", "token": TOKEN, "pin": PIN}, headers=E.BOA)
        ck = (h.get("Set-Cookie") or "").split(";")[0]
        ck_a = E.login(R.TOK_A, "1357")
        queue = Queue(E.base + "tasks.php", WORKER)
        contrato = OUT / "c" / "admin"
        contrato.mkdir(parents=True)

        def keep(name, obj):
            (contrato / name).write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")
        adm = lambda body, cookie=ck: E.post("admin.php", body, cookie)[:2]
        view = lambda nome="ideias", cookie=ck: E.req("GET", f"admin.php?view={nome}", cookie=cookie)[:2]
        pedir = lambda tipo, alvo, cookie=ck: adm({"action": "videos_buscar", "tipo": tipo, "alvo": alvo}, cookie)
        relogio = Path(E.priv) / "now.txt"
        agora = datetime.datetime.now().astimezone()

        def hora(**k):
            relogio.write_text((agora + datetime.timedelta(**k)).isoformat(timespec="seconds"), encoding="utf-8")

        print("Pedido pela web")
        st, v = view()
        ok(st == 200 and v["baralho"] == [] and v["buscas"] == [] and len(v["prontas"]) >= 6 and sum(p["auto"] for p in v["prontas"]) == 3 and len(v["tipos"]) == 7, "começa com buscas prontas", str(v)[:300])
        ok(view(cookie=ck_a)[0] == 401 and view("banco", ck_a)[0] == 401 and pedir("alta", "comedia", ck_a)[0] == 401 and adm({"action": "video_voto", "id": "a" * 16, "voto": True}, ck_a)[0] == 401, "cliente não entra em nada disso → 401")
        for tipo, alvo, espera in (("x", "y", 400), ("alta", "mau", 400), ("tema", "ab", 422), ("tema", "x" * 81, 422), ("tema", ["x"], 422), ("hashtag", "a b/../c", 422), ("criador", "https://www.instagram.com/teste/", 422), ("criador", "--help me", 422),
                                   ("parecidos", "https://www.tiktok.com/@teste", 422), ("parecidos", "https://mau.com/@teste/video/1234567890", 422), ("som", "https://www.tiktok.com.mau.com/@teste/video/1234567890", 422)):
            ok(pedir(tipo, alvo)[0] == espera, f"{tipo} {str(alvo)[:40]} → {espera}")
        certos = [("tema", " garçom   e cliente ", "garçom e cliente"), ("hashtag", "#Humor Pizzaria", "humorpizzaria"), ("criador", "https://www.tiktok.com/@Teste.x?lang=pt", "tiktok teste.x"), ("criador", "@teste", "tiktok teste"), ("criador", "youtube.com/@TesteCanal", "youtube @testecanal"),
                  ("parecidos", "https://www.tiktok.com/@teste/video/1234567890?is_from=x", "teste 1234567890"), ("som", "https://vm.tiktok.com/ZMabc123/", "curto ZMabc123")]
        ids = []
        for tipo, alvo, vai in certos:
            st, b = pedir(tipo, alvo)
            if len(ids) < 5:
                ok(st == 200 and b["task"]["material"] == [tipo, vai], f"{tipo}: o PC recebe só \"{vai}\"", f"{st} {b}")
                ids.append(b["task"]["id"])
            else:
                ok(st == 409, "sexta busca ao mesmo tempo → 409", f"{st} {b}")
        with concurrent.futures.ThreadPoolExecutor(3) as pool:
            ok({r[1]["task"]["id"] for r in pool.map(lambda _: pedir("tema", "garçom e cliente"), range(3))} == {ids[0]}, "toque repetido = uma busca só")
        keep("videos-buscar.json", pedir("tema", "garçom e cliente")[1])
        ok(queue.call("claim")["task"] is None and queue.call("memes_claim")["task"] is None and adm({"action": "tarefa", "tipo": "videos", "title": "x", "passos": ["x"]})[0] == 400, "só o programa certo pega; tarefa à mão não se passa por busca")
        ok([b["nome"] for b in view()[1]["buscas"]][:2] == ["garçom e cliente", "#humorpizzaria"] and view()[1]["pcLigado"] is True, "a tela mostra as buscas na fila, em ordem")

        print("O PC faz")
        fake = OUT / "achar_falso.py"
        entrega = [{"link": f"https://www.tiktok.com/@autor{i % 4}/video/{4000000000 + i}", "autor": f"autor{i % 4}", "titulo": f"Teste {i} #humor", "duracao": 12, "publicado": 1798000000, "views": 90000, "envios": 900, "vezes": float(i + 1), "normal": 9000,
                    "top": [{"texto": "kkkk", "curtidas": 12}], "capa": JPEG if i else None} for i in range(20)]
        (OUT / "entrega.json").write_text(json.dumps(entrega), encoding="utf-8")
        fake.write_text(f"""import json, shutil, sys
from pathlib import Path
if sys.argv[1:] == ['capas']:
    Path('capas.json').write_text(json.dumps([{{'link': x, 'capa': '{JPEG}' if 'youtu' in x else None}} for x in json.loads(Path('links.json').read_text())]))
elif sys.argv[1:] == ['entregues']:
    Path(r'{OUT / 'entregues.txt'}').write_text('sim')
else:
    p = json.loads(Path('pedido.json').read_text(encoding='utf-8'))
    if Path(r'{OUT}', 'falhar').exists():
        Path('erro.txt').write_text('O TikTok não abriu.', encoding='utf-8'); sys.exit(1)
    assert p == {{'tipo': 'tema', 'alvo': 'garçom e cliente'}} or p['tipo'] != 'tema', p
    shutil.copy(r'{OUT / 'entrega.json'}', 'videos.json')
""", encoding="utf-8")
        options, work = {"achar": str(fake)}, OUT / "work"
        (OUT / "falhar").touch()
        run_videos(queue, options, work)
        b = next(x for x in view()[1]["buscas"] if x["nome"] == "garçom e cliente")
        ok(b["estado"] == "fila" and b["erro"] == "O TikTok não abriu.", "falhou: volta para a fila e diz o motivo", str(b))
        (OUT / "falhar").unlink()
        ok("concluída" in run_videos(queue, options, work) and (OUT / "entregues.txt").is_file(), "a próxima da fila conclui e o PC marca o que entregou")
        hora(minutes=5)
        linhas = [run_videos(queue, options, work) for _ in range(5)]
        ok(linhas[-1] is None and all(linhas[:-1]), "as outras também, uma por vez", str(linhas))
        st, v = view()
        keep("ideias.json", v)
        ok(v["esperando"] == 20 and len(v["baralho"]) == 20 and v["buscas"][0]["estado"] == "feito" and v["buscas"][0]["resultado"] == "Nenhum vídeo novo desta vez.", "5 buscas com os mesmos 20 vídeos = 20 cartões", str((v["esperando"], v["buscas"])))
        ok(v["baralho"][0]["vezes"] == 20 and v["baralho"][0]["capa"] and v["baralho"][0]["top"][0]["texto"] == "kkkk" and v["baralho"][0]["veio"] == "#humorpizzaria", "os mais acima do normal primeiro, com capa e comentários", str(v["baralho"][0]))
        bons = entrega[1]
        veio = {"tipo": "tema", "alvo": "x"}
        for mudou, nome in (({"link": "javascript:alert(1)"}, "link perigoso"), ({"link": "https://www.tiktok.com/@a/video/1\n"}, "link com quebra"), ({"capa": base64.b64encode(b"<svg onload=alert(1)>").decode()}, "capa que não é JPEG"), ({"capa": "x" * 90001}, "capa enorme"),
                            ({"views": "9"}, "número em texto"), ({"vezes": -1}, "vezes negativo"), ({"top": [{"texto": 1}]}, "comentário estranho"), ({"autor": ""}, "sem autor")):
            try:
                queue.call("videos", veio=veio, videos=[{**bons, "link": "https://www.tiktok.com/@novo/video/8888888888"}, {**bons, **mudou}])
                ok(False, nome)
            except QueueError:
                ok("8888888888" not in str(view()[1]), f"entrega com {nome}: recusada inteira")
        for ruim in ({"videos": [bons] * 9, "veio": veio}, {"videos": [bons]}, {"videos": [bons], "veio": {"tipo": "x", "alvo": "y"}}):
            try:
                queue.call("videos", **ruim)
                ok(False, "entrega fora do formato")
            except QueueError:
                pass
        ok(E.req("POST", "tasks.php", {"action": "videos", "videos": []}, headers={"X-Worker-Key": "x" * 40})[0] == 404, "sem a chave do PC → 404")

        def foto(o, cookie=ck):
            try:
                with urllib.request.urlopen(urllib.request.Request(f"{E.base}admin.php?view=ideia_capa&o={o}", headers={"Cookie": cookie}), timeout=20) as r:
                    return r.status, r.read(), r.headers.get("Content-Type")
            except urllib.error.HTTPError as error:
                return error.code, b"", None
        um, dois, tres = (v["baralho"][i] for i in range(3))
        ok(foto(f"video:{um['id']}") == (200, base64.b64decode(JPEG), "image/jpeg") and foto(f"video:{um['id']}", ck_a)[0] == 401 and foto("video:../x")[0] == 400 and foto("video:" + "e" * 16)[0] == 404, "miniatura: só na sessão do Bruno")

        print("Escolher")
        st, b = adm({"action": "video_voto", "id": um["id"], "voto": True, "nota": "Fazer com o entregador"})
        keep("video-voto.json", b)
        ok(st == 200 and b["item"]["voto"] is True and b["item"]["nota"] == "Fazer com o entregador", "gostei, com uma anotação")
        adm({"action": "video_voto", "id": dois["id"], "voto": False})
        ok(foto(f"video:{dois['id']}")[0] == 200, "o último descartado guarda a miniatura (Desfazer)")
        adm({"action": "video_voto", "id": tres["id"], "voto": False})
        ok(foto(f"video:{dois['id']}")[0] == 404 and foto(f"video:{um['id']}")[0] == 200, "os outros descartados liberam espaço; os do banco ficam")
        ok(adm({"action": "video_voto", "id": tres["id"], "voto": None})[1]["item"]["voto"] is None and view()[1]["esperando"] == 18, "desfazer devolve ao baralho")
        ok(adm({"action": "video_voto", "id": um["id"], "voto": "sim"})[0] == 400 and adm({"action": "video_voto", "id": "e" * 16, "voto": True})[0] == 404 and adm({"action": "video_voto", "id": um["id"], "voto": True, "nota": "x" * 301})[0] == 422, "voto estranho 400, vídeo desconhecido 404, nota longa 422")
        queue.call("videos", veio=veio, videos=[next(x for x in entrega if x["link"] == dois["link"])])
        ok(view()[1]["esperando"] == 18 and foto(f"video:{dois['id']}")[0] == 404, "o que não gostou não volta, mesmo achado de novo")
        for x in [c for c in view()[1]["baralho"] if c["autor"] == um["autor"]][:2]:
            adm({"action": "video_voto", "id": x["id"], "voto": True})
        resto = view()[1]["baralho"]
        ok(resto[0]["autor"] == um["autor"], "quem você gosta mais vem antes", str([c["autor"] for c in resto[:5]]))

        print("Banco e plano")
        ok(adm({"action": "guardar", "brand": None, "link": "https://youtu.be/EXEMPLO0001?si=x", "nota": None})[1]["item"]["brand"] is None, "link guardado para todas as marcas")
        adm({"action": "guardar", "brand": R.CL_A, "link": "https://www.instagram.com/reel/EXEMPLO/", "nota": "O corte no espelho"})
        ok("1 de 1" in run_capas(queue, options, work) and run_capas(queue, options, work) is None, "o PC busca a miniatura do link guardado, uma vez")
        st, banco = view("banco")
        keep("banco.json", banco)
        por = {i["origem"]: i for i in banco["itens"]}
        meu = por[f"video:{um['id']}"]
        links = [i for i in banco["itens"] if i["de"] == "link"]
        ok(st == 200 and meu["nota"] == "Fazer com o entregador" and meu["brand"] is None and meu["capa"] and "#" not in meu["titulo"], "o vídeo está no banco, sem marca, com a anotação", str(meu)[:300])
        ok(sorted((i["brand"], i["capa"]) for i in links if i["brand"] is None) == [(None, True)] and any(i["brand"] == R.CL_A and not i["capa"] for i in links) and foto(next(i for i in links if i["capa"])["origem"])[0] == 200, "links guardados também, com miniatura quando dá")
        ok({(i["brand"], i["titulo"]) for i in banco["itens"] if i["de"] == "cliente"} == {(R.CL_A, "Sugestão de A"), (R.CL_A2, "Sugestão de A2")}, "e as sugestões dos clientes, cada uma com a sua marca")
        semanas = E.req("GET", "admin.php?view=planejamento", cookie=ck)[1]["weeks"]
        peca = {"action": "plano", "id": "1" * 16, "brand": R.CL_A, "formato": "meme", "ideia": "Minha ideia", "nota": meu["nota"], "link": meu["link"], "origem": meu["origem"], "semana": semanas[1]}
        st, b = adm(peca)
        ok(st == 200 and b["item"]["origem"] == meu["origem"], "vira uma peça do plano", f"{st} {b}")
        adm({**peca, "id": "2" * 16, "brand": R.CL_B})
        itens = view("banco")[1]["itens"]
        usado = next(i for i in itens if i["origem"] == meu["origem"])
        ok({u["brand"] for u in usado["usos"]} == {R.CL_A, R.CL_B} and itens.index(usado) == len(itens) - 1, "a mesma ideia serve para duas marcas; usada, vai para o fim e diz onde", str(usado["usos"]))
        semana = json.dumps(E.req("GET", f"week.php?start={semanas[1]}", cookie=ck_a)[1], ensure_ascii=False)
        ok("Minha ideia" not in semana, "o cliente não vê nada disso")

        print("Buscas prontas, todo dia")
        st, b = adm({"action": "busca_pronta", "tipo": "hashtag", "alvo": "#Teste", "auto": True})
        keep("busca-pronta.json", b)
        nova = next(p for p in b["prontas"] if p["nome"] == "#teste")
        ok(st == 200 and nova["auto"], "guarda uma busca e liga o todo dia")
        ok(next(p for p in adm({"action": "busca_pronta", "tipo": "hashtag", "alvo": "teste", "auto": False})[1]["prontas"] if p["id"] == nova["id"])["auto"] is False, "desliga sem duplicar")
        ok(nova["id"] not in str(adm({"action": "busca_pronta_apagar", "id": nova["id"]})[1]) and adm({"action": "busca_pronta", "tipo": "hashtag", "alvo": "teste"})[0] == 400, "apaga; pedido incompleto → 400")

        def cron(quando):
            relogio.write_text(quando.isoformat(timespec="seconds"), encoding="utf-8")
            return E.req("GET", "cron.php?job=videos", headers={"X-Cron-Key": CRON})[1]["jobs"]["videos"]["criadas"]
        base_dia = (agora + datetime.timedelta(days=1)).replace(hour=5, minute=30)
        ok([cron(base_dia), cron(base_dia.replace(hour=6, minute=5)), cron(base_dia.replace(hour=6, minute=6))] == [0, 3, 0], "às 6h entram as 3 de todo dia, uma vez só")
        for i in range(3):
            queue.call("videos", veio=veio, videos=[{**bons, "link": f"https://www.tiktok.com/@muitos/video/{6000000000 + i * 8 + j}"} for j in range(8)])
        ok(cron(base_dia + datetime.timedelta(days=1, hours=2)) == 0, "com muita coisa para escolher, o todo dia descansa", str(view()[1]["esperando"]))

        print("Versões diferentes")
        for ruim in (["tema", "x"], ["alta", "../x"], ["criador", "tiktok a b"], ["parecidos", "https://mau.com"], ["x", "abc"], ["tema"]):
            class Fila:
                feito = []

                def call(self, action, **k):
                    self.feito.append((action, k))
                    return {"task": {"id": "a" * 16, "tipo": "videos", "material": ruim, "tentativa": 1, "execucao": 1, "passo": 0, "passos": ["x"]}} if action == "videos_claim" else {}
            fila = Fila()
            Fila.feito = []
            run_videos(fila, options, work)
            ok([a for a, _ in fila.feito] == ["videos_claim", "fail"], f"pedido estranho {ruim}: o PC recusa")
        audit = Path(E.data("audit.log")).read_text(encoding="utf-8")
        ok("admin_videos_buscar" in audit and "garçom" not in audit and "entregador" not in audit, "audit.log sem o texto")
        ok(run_once(queue, {}, work).startswith("Nenhuma"), "tarefas normais seguem iguais")
        ok(pc_worker.LOTE_VIDEOS == 8, "lote igual ao do servidor")
    finally:
        E.close()
    r = subprocess.run(["node", os.path.join("scripts", "check-contract.mjs"), f"--dir={OUT / 'c'}"], cwd=H.RAIZ, capture_output=True, text=True, encoding="utf-8")
    ok(r.returncode == 0, "contrato com as respostas reais do PHP", (r.stdout + r.stderr)[-1200:])
    shutil.rmtree(OUT, ignore_errors=True)
    print("\n✓ Ideias: tudo passou." if not H.FALHAS else f"\n✗ {len(H.FALHAS)} falha(s).")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
