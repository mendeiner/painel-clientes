"""6.9.6 Pesquisa da semana: the free sources, the brain's checks, and the whole way through the panel.

Real PHP, fake Notion, temp folders. No internet and no Claude: every answer is invented here.
    python tools/test_pesquisa.py
"""
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
from contextlib import closing
from datetime import datetime
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = Path(__file__).resolve().parent
sys.path[:0] = [*([os.environ["PC_WORKER_DIR"]] if os.environ.get("PC_WORKER_DIR") else []), str(HERE), str(HERE / "pesquisa"), str(HERE / "memes")]
from pc_worker import Queue, QueueError, run_pesquisa  # noqa: E402  (first: harness3 puts tools/ back in front)
import fontes  # noqa: E402
import harness3 as H  # noqa: E402
import pesquisa  # noqa: E402
from harness3 import R, ok  # noqa: E402

TOKEN, PIN, WORKER, CRON = "AdminTesteToken0123456789abcdefghijklmnopq", "4321", "worker-key-de-teste-0123456789abcdef0123", "c" * 40
OUT = Path(tempfile.mkdtemp(prefix="painel_pesquisa_"))
YT = "https://www.youtube.com/watch?v=EXEMPLO0001"


def raises(kind, fn, *args):
    try:
        fn(*args)
    except kind:
        return True
    return False


def video(n, views, seguidores, **k):
    return {"titulo": f"Vídeo {n}", "link": f"https://www.youtube.com/shorts/EXEMPLO{n:04d}", "views": views, "seguidores": seguidores, "publi": False, "comentarios": 10,
            "fala": f"nesse vídeo número {n} eu mostro como a massa descansa durante a noite inteira", **k}


def pauta(titulo, ids, **k):
    return {"titulo": titulo, "formato": "reel", "porque": "Muita gente pergunta isso.", "gancho": "Sua massa rasga?", "roteiro": ["Mostra a massa.", "Abre com a mão."], "chamada": "Conta aqui.", "evidencias": ids, **k}


def test_sources():
    print("Fontes")
    sujo = "Oi @fulano, como faz a massa? meu zap (54) 99999-1234 fulano@teste.com https://x.com/a"
    ok(fontes.limpar(sujo) == "Oi , como faz a massa? meu zap", "comentário sem @, telefone, e-mail e link", fontes.limpar(sujo))
    certos = fontes.perguntas([{"texto": "Como faço para a massa não rasgar?", "likes": 5, "link": YT}, {"texto": "como faço pra massa nao rasgar na mão?", "likes": 9, "link": YT},
                               {"texto": "Que lindo", "likes": 900, "link": YT}, {"texto": "Vocês entregam no domingo?", "likes": 0, "link": YT}, {"texto": "?" * 30, "likes": 1, "link": YT}])
    ok([(p["vezes"], p["likes"]) for p in certos] == [(2, 14), (1, 0)] and certos[0]["texto"].startswith("como faço pra"), "perguntas iguais viram uma, a mais curtida fala pelo grupo; elogio fica fora", str(certos))
    pedidos = []

    def google(url):
        pedidos.append(url)
        if len(pedidos) == 2:
            raise OSError("caiu")
        return json.dumps(["x", ["pizza de calabresa receita", "pizza", "futebol hoje"]]).encode()
    s = fontes.sugestoes("pizza", google, 0)
    ok([x["termo"] for x in s] == ["pizza de calabresa receita"] and s[0]["vezes"] == len(pedidos) - 1, "só termos do tema, contados; uma falha não derruba", str(s))
    ok(any("ds=yt" in u for u in pedidos) and all("gl=BR" in u and "pt-BR" in u for u in pedidos), "pergunta ao Google e ao YouTube, em português do Brasil")

    def fora(_):
        raise OSError("bloqueado")
    ok(raises(OSError, fontes.sugestoes, "pizza", fora, 0), "Google fora do ar: para depois de 3 falhas")
    rss = b"""<rss xmlns:ht="https://trends.google.com/trending/rss"><channel><item><title>dia da pizza</title><ht:approx_traffic>2000+</ht:approx_traffic></item>
        <item><title>jogo do ano</title><ht:approx_traffic>9000+</ht:approx_traffic></item></channel></rss>"""
    ok(fontes.em_alta("pizzaria e pizza", lambda _: rss) == [{"fonte": "alta", "termo": "dia da pizza", "volume": "2000+"}], "em alta: só o que tem a ver com o tema")
    r = fontes.radar([video(1, 9000, 1000), video(2, 4000, 10), video(3, 90000, 80000), video(4, 9000, 1000, publi=True), video(5, 9000, None)])
    ok(not fontes.radar([video(6, 90000, 1000, likes=20)]) and fontes.radar([video(6, 90000, 1000, likes=4000)]), "radar: muita view e quase nenhuma curtida é anúncio, fica fora")
    c = lambda d, t, **k: fontes.curto({"duracao": d, "titulo": t, **k})   # noqa: E731
    ok(c(64, "A receita de macarrão") and not c(91, "A receita de macarrão") and not c(None, "Sem duração"), "só vídeo de até 90 s")
    ok(not any(c(40, t) for t in ("Mamma Julia | Pesadelo na Cozinha", "MASTERCHEF BRASIL (22/03) | PARTE 4", "[REAPRESENTAÇÃO] algo", "EPISÓDIO COMPLETO", "PANELÃO EP 09")) and c(40, "Receita que veio pra ficar"), "nem pedaço de programa de TV")
    d = lambda t, **k: fontes.do_tema({"titulo": t, "fala": ""}, "Cozinha Meme", **k)   # noqa: E731
    ok(d("Fogão, você não vale nada") and not d("Is this the best ramen? #cozinha") and not d("Best kitchen ever"), "em português")
    ok(not d("Quando ele perceber", etiqueta=True) and d("Bagunça na cozinhona", etiqueta=True), "de hashtag, só com o tema dito no vídeo")
    class Falsa:   # the search says the length; the busy video page doesn't
        paginas = {"curto000001": ("Bagunça na cozinha", None), "longo000001": ("Aula de cozinha", None), "tag00000001": ("Sua cozinha assim", None), "tag00000002": ("Funny kitchen", None)}

        def extract(self, url, **_):
            if url.startswith("ytsearch"):
                return {"entries": [{"id": "curto000001", "duration": 40, "view_count": 5, "title": "x"}, {"id": "longo000001", "duration": 4000, "view_count": 9, "title": "x"}]}
            if "/hashtag/" in url:
                return {"entries": [{"id": "tag00000001"}, {"id": "tag00000002"}]}
            if self.paginas is None:
                raise OSError("recusado")
            return {"id": url[-11:], "title": self.paginas[url[-11:]][0], "duration": None}
        speech = staticmethod(lambda info: "")
        video = staticmethod(lambda info, rede, fala: {"id": info["id"], "titulo": info["title"], "duracao": info["duration"], "fala": fala, "autor": "a"})
    antes, fontes.buscador_youtube = fontes.buscador_youtube, Falsa
    lidos = {v["id"]: v["duracao"] for v in fontes.videos("Cozinha Meme")}
    ok(lidos == {"curto000001": 40, "tag00000001": None}, "a duração vem da busca quando o YouTube esconde; longo e estrangeiro ficam fora", str(lidos))
    Falsa.paginas = None
    ok(raises(OSError, fontes.videos, "Cozinha Meme"), "YouTube recusou todos os vídeos: diz isso, não segue calado")
    fontes.buscador_youtube = antes
    ok([v["titulo"] for v in r] == ["Vídeo 1"] and r[0]["vezes"] == 9.0, "radar: 1,5x os inscritos e mais de 5 mil views; publi e canal sem número ficam fora", str(r))


def test_brain():
    print("Passos")
    marca, d = R.CL_A, OUT / "p"
    d.mkdir()

    class Falso:
        videos = staticmethod(lambda tema: [video(1, 9000, 1000)])
        comentarios = staticmethod(lambda links: [{"texto": "Como faço para a massa não rasgar?", "likes": 1200, "link": links[0]}])
        reddit = staticmethod(lambda tema: 1 / 0)
        sugestoes = staticmethod(lambda tema: [{"termo": "massa de pizza que não rasga", "vezes": 3}])
        em_alta = staticmethod(lambda tema: [])
        perguntas, radar = staticmethod(fontes.perguntas), staticmethod(fontes.radar)
    pedido = {"marca": marca, "tema": "pizza", "votos": [{"brand": marca, "titulo": "Boa", "voto": True, "motivo": "Simples"}, {"brand": "f" * 32, "titulo": "De outra marca", "voto": True, "motivo": ""}]}
    for passo in ("perguntas", "buscas", "radar"):
        pesquisa.PASSOS[passo](pedido, d, Falso)
    ok(json.loads((d / "avisos.json").read_text(encoding="utf-8")) == ["O Reddit não respondeu."], "fonte fora do ar vira aviso, as outras seguem")
    reais = pesquisa.achados(d)
    ok(reais["p0"]["numero"] == "1.200 curtidas" and reais["v0"]["numero"] == "9.000 views · 9,0x os inscritos" and reais["b0"]["link"] is None, "números feitos aqui, não pelo Claude", str(reais))
    pedidos = []

    def claude(_, instrucao, dados, modelo):
        pedidos.append(dados)
        if len(pedidos) == 1:
            return [pauta("Um", ["p0", "v0"]), pauta("Inventada", ["p9"]), pauta("Longa", ["p0"], roteiro=["x" * 200] * 4), pauta("Copiada", ["v0"], gancho="Nesse vídeo número 1 eu mostro como a massa descansa durante a noite"), "lixo", pauta("Dois", ["b0"])]
        return [pauta(f"Nova {i}", ["p0"]) for i in range(4)]
    pesquisa.passo_pautas(pedido, d, claude)
    e = json.loads((d / "entrega.json").read_text(encoding="utf-8"))
    ok([p["titulo"] for p in e["pautas"]] == ["Um", "Dois", "Nova 0", "Nova 1", "Nova 2"] and len(pedidos) == 2 and len(pedidos[1]["corrija"]) == 4, "pauta sem prova, longa ou copiada volta uma vez com o motivo; ficam 5", str([p["titulo"] for p in e["pautas"]]))
    ok(e["pautas"][0]["fontes"] == [reais["p0"], reais["v0"]], "cada pauta leva o que foi achado de verdade")
    com = OUT / "video"
    com.mkdir()
    for f, x in (("perguntas", [{"texto": "Como faz?", "vezes": 1, "likes": 1, "link": YT}]), ("buscas", []), ("alta", []), ("radar", fontes.radar([video(i, 9000, 1000) for i in (1, 2, 3)]))):
        (com / f"{f}.json").write_text(json.dumps(x), encoding="utf-8")
    voltas = []

    def sem(_, instrucao, dados, modelo):
        voltas.append(dados)
        return [pauta("Sem vídeo", ["p0"]), pauta("Feed", ["p0"], formato="feed")] if len(voltas) == 1 else [pauta("Com vídeo", ["v1"])]
    pesquisa.passo_pautas(pedido, com, sem)
    t = [p["titulo"] for p in json.loads((com / "entrega.json").read_text(encoding="utf-8"))["pautas"]]
    ok(t == ["Com vídeo", "Feed", "Sem vídeo"] and "reel sem vídeo" in voltas[1]["corrija"][0]["problema"], "reel sem vídeo volta uma vez; os que têm vídeo vêm primeiro", str(t))
    ok(pedidos[0]["bruno_gostou"] == [{"titulo": "Boa", "porque": "Simples"}], "o gosto do Bruno entra, só o desta marca", str(pedidos[0]["bruno_gostou"]))
    ok(marca not in json.dumps(pedidos), "a marca nunca é enviada")
    pesquisa.passo_pautas(pedido, d, lambda *_: 1 / 0)
    ok((d / "resultado.txt").read_text(encoding="utf-8") == "5 pautas novas em Planejamento. O Reddit não respondeu.", "passo repetido não pergunta de novo; o resultado diz o que faltou")
    vazio = OUT / "v"
    vazio.mkdir()
    for f in ("perguntas", "buscas", "alta", "radar"):
        (vazio / f"{f}.json").write_text("[]", encoding="utf-8")
    ok(raises(pesquisa.PesquisaError, pesquisa.passo_pautas, pedido, vazio, claude), "sem achados: diz isso, não inventa")
    return e


def test_casa():
    """What the brand really does decides what is searched, kept and written. The real case: a kitchen that got guacamole."""
    print("O que a marca faz")
    d = OUT / "casa"
    d.mkdir()
    G = "https://www.youtube.com/shorts/GUACAMOLE01"
    por_tema = {"risoto": [video(1, 9000, 1000, titulo="Risoto cremoso em casa"), video(2, 90000, 1000, titulo="Bolo de caneca #risoto", fala="mexe a massa do bolo")],
                "ossobuco": [video(3, 8000, 1000, titulo="Carne que desmancha", fala="hoje tem ossobuco na panela")],
                "meme chef": [video(4, 990000, 1000, titulo="Como fazer Guacamole", link=G, comentarios=900), video(5, 9000, 1000, titulo="Chef errando o risoto")]}
    lidos, buscados = [], []

    class Falso:
        videos = staticmethod(lambda tema, limite=36: buscados.append((tema, limite)) or por_tema[tema])
        comentarios = staticmethod(lambda links: lidos.extend(links) or [{"texto": "Como deixar o risoto cremoso?", "likes": 12, "link": links[0]}])
        reddit = staticmethod(lambda tema: [])
        sugestoes = staticmethod(lambda tema: [{"termo": f"{tema} {n}", "vezes": 3} for n in (1, 2)])
        em_alta = staticmethod(lambda tema: [])
        perguntas, radar = staticmethod(fontes.perguntas), staticmethod(fontes.radar)
    casa = {"hoje": "2027-01-06", "ja": ["Risoto de sempre"], "linhas": [{"estado": "publicado", "dia": "2026-12-12", "texto": "Risoto de funghi feito na hora, com queijo da serra"}, {"estado": "planejado", "dia": None, "texto": "Bastidor do ossobuco"}]}
    pedido = {"marca": R.CL_A, "tema": "meme chef", "votos": [], "casa": casa}

    def escolhe(_, instrucao, dados, modelo):
        return [{"termo": "Risoto", "casa": ["m0"]}, {"termo": "guacamole", "casa": ["m0"]}, {"termo": "ossobuco", "casa": ["m1"]}, {"termo": "risoto", "casa": ["m9"]}, {"termo": "x; calc.exe", "casa": ["m0"]}, "lixo", {"termo": None}]
    pesquisa.passo_perguntas(pedido, d, Falso, escolhe)
    ler = lambda f: json.loads((d / f).read_text(encoding="utf-8"))   # noqa: E731
    ok(ler("assuntos.json") == ["risoto", "ossobuco"], "assuntos só com palavras que estão nos posts da marca", str(ler("assuntos.json")))
    ok(buscados == [("risoto", 14), ("ossobuco", 14), ("meme chef", 14)], "procura os assuntos da marca e o tema", str(buscados))
    ok([v["titulo"] for v in ler("videos.json")] == ["Risoto cremoso em casa", "Carne que desmancha", "Chef errando o risoto"], "guacamole fica fora, mesmo com mais views; hashtag emprestada também", str([v["titulo"] for v in ler("videos.json")]))
    ok(G not in lidos and len(lidos) == 3, "nem os comentários do guacamole são lidos", str(lidos))
    pesquisa.passo_perguntas(pedido, d, Falso, lambda *_: 1 / 0)
    ok(ler("assuntos.json") == ["risoto", "ossobuco"], "passo repetido não escolhe de novo")
    semnada = OUT / "semnada"
    semnada.mkdir()
    pesquisa.passo_perguntas(pedido, semnada, Falso, lambda *_: ["resposta torta"])
    ok([v["titulo"] for v in json.loads((semnada / "videos.json").read_text(encoding="utf-8"))] == ["Chef errando o risoto"] and "dizem pouco" in (semnada / "avisos.json").read_text(encoding="utf-8"), "sem assunto nenhum: avisa, e guacamole continua fora")
    pesquisa.passo_buscas(pedido, d, Falso)
    ok([b["termo"] for b in ler("buscas.json")] == ["risoto 1", "ossobuco 1", "meme chef 1", "risoto 2", "ossobuco 2", "meme chef 2"], "buscas: um de cada assunto por vez", str(ler("buscas.json")))
    pesquisa.passo_radar(pedido, d, Falso)
    voltas = []

    def escreve(_, instrucao, dados, modelo):
        voltas.append((instrucao, dados))
        if len(voltas) == 1:
            r = {"gancho": "Seu risoto gruda?", "roteiro": ["Mexe o arroz.", "Mostra o creme."]}
            return [pauta("Risoto sem grudar", ["v0"], casa=["m0"], **r), pauta("Sem casa", ["v0"], **r), pauta("Id inventado", ["v0"], casa=["m7"], **r), pauta("Guacamole", ["v0"], casa=["m0"], gancho="Abacate escuro?", roteiro=["Amassa.", "Mistura."]), pauta("Risoto de sempre", ["v0"], casa=["m0"], **r)]
        return [pauta(f"Ossobuco {i}", ["v1"], casa=["m1"]) for i in range(4)]
    pesquisa.passo_pautas(pedido, d, escreve)
    e = ler("entrega.json")
    ok([p["titulo"] for p in e["pautas"]] == ["Risoto sem grudar", "Ossobuco 0", "Ossobuco 1", "Ossobuco 2", "Ossobuco 3"] and len(voltas[1][1]["corrija"]) == 4, "pauta sem ligação com a marca, de outro prato ou já sugerida volta", str([p["titulo"] for p in e["pautas"]]))
    ok(e["pautas"][0]["fontes"][0] == {"tipo": "casa", "texto": casa["linhas"][0]["texto"], "numero": "publicado em 12/12", "link": None} and e["pautas"][1]["fontes"][0]["numero"] == "planejado", "o cartão mostra o post da marca que deu a ideia", str(e["pautas"][0]["fontes"]))
    ok(voltas[0][1]["hoje"] == "2027-01-06" and voltas[0][1]["ja_sugeridas"] == ["Risoto de sempre"] and "ja_sugeridas" in voltas[0][0] and R.CL_A not in json.dumps([v[1] for v in voltas]), "quem escreve recebe os posts, a data e o que já foi sugerido, nunca a marca")
    return e


def main():
    test_sources()
    entrega = test_brain()
    da_marca = test_casa()
    E = H.Env({"admin": {"token": TOKEN, "pin": PIN}, "worker_key": WORKER, "cron_key": CRON})
    try:
        relogio = Path(E.priv) / "now.txt"
        agora = lambda s: relogio.write_text(s + "-03:00", encoding="utf-8")   # noqa: E731
        agora("2027-01-06T10:00:00")   # a Wednesday
        _, _, h = E.req("POST", "admin.php", {"action": "login", "token": TOKEN, "pin": PIN}, headers=E.BOA)
        ck, ck_a = (h.get("Set-Cookie") or "").split(";")[0], E.login(R.TOK_A, "1357")
        queue = Queue(E.base + "tasks.php", WORKER)

        def adm(body, cookie=ck):
            return E.post("admin.php", body, cookie)

        def view(cookie=ck, brand=R.CL_A):
            return E.req("GET", f"admin.php?view=pesquisa&brand={brand}", cookie=cookie)[:2]

        def ask(cookie=ck, **k):
            return adm({"action": "pesquisa_buscar", "brand": R.CL_A, "tema": "pizza caseira", "semanal": True, **k}, cookie)

        def keep(name, obj):
            (OUT / "c" / "admin").mkdir(parents=True, exist_ok=True)
            (OUT / "c" / "admin" / name).write_text(json.dumps(obj, ensure_ascii=False), encoding="utf-8")

        def cron():
            return E.req("GET", "cron.php?job=pesquisa", headers={"X-Cron-Key": CRON})[1]["jobs"]["pesquisa"]["criadas"]

        print("Pedido pela web")
        v = view()[1]
        ok(v["pautas"] == [] and v["busca"] is None and v["relatorio"] is None and v["semanal"] is False, "marca sem pesquisa", str(v))
        ok(view(ck_a)[0] == 401 and ask(ck_a)[0] == 401 and adm({"action": "pauta_voto", "id": "a" * 16, "voto": True}, ck_a)[0] == 401, "cliente não vê, não pede e não vota → 401")
        for extra, st in (({"tema": "ab"}, 422), ({"tema": "x" * 81}, 422), ({"semanal": "sim"}, 400), ({"brand": R.CL_A3}, 404)):
            ok(ask(**extra)[0] == st, f"{extra if len(str(extra)) < 60 else 'tema longo'} → {st}")
        ok(adm({"action": "pesquisa_semanal", "brand": R.CL_A, "semanal": True})[0] == 404, "repetir sem tema → 404")
        a, b = ask(comando="calc.exe")[1], ask()[1]
        keep("pesquisa-buscar.json", b)
        ok(a["task"]["id"] == b["task"]["id"] and b["task"]["material"] == ["pizza caseira"] and "calc" not in str(b), "toque duplo = uma pesquisa; a tarefa só leva o tema")
        ok(queue.call("claim")["task"] is None and queue.call("memes_claim")["task"] is None, "só quem pede pesquisa recebe a pesquisa")

        print("O PC faz")
        fake = OUT / "falsa.py"
        (OUT / "entrega.json").write_text(json.dumps(entrega, ensure_ascii=False), encoding="utf-8")
        fake.write_text(f"""import json, shutil, sys
p = json.load(open('pedido.json', encoding='utf-8'))
assert p['marca'] == '{R.CL_A}' and p['tema'] == 'pizza caseira' and 'buscadores' not in p and p['casa']['hoje'] == '2027-01-06', p
if sys.argv[1] == 'pautas':
    shutil.copy(r'{OUT / 'entrega.json'}', 'entrega.json'); open('resultado.txt', 'w', encoding='utf-8').write('5 pautas novas em Planejamento.')
""", encoding="utf-8")
        ok("concluída" in str(run_pesquisa(queue, {"rotina": str(fake)}, OUT / "work")), "os 4 passos e a entrega")
        v = view()[1]
        ok([p["titulo"] for p in v["pautas"]] == [p["titulo"] for p in entrega["pautas"]] and v["busca"]["estado"] == "feito" and v["pcLigado"] is True, "as pautas estão no painel", str(v)[:300])
        ok(all(p["nota"] == pesquisa.nota(p) and len(p["nota"]) <= 500 for p in v["pautas"]), "a nota é igual nos dois lados")
        ok(v["relatorio"]["avisos"] == ["O Reddit não respondeu."] and len(v["relatorio"]["achados"]) == 3, "o que foi achado e o que faltou")
        queue.call("pesquisa", **entrega)
        ok(len(view()[1]["pautas"]) == 5, "entregar duas vezes não duplica")
        boa = entrega["pautas"][0]
        for bad in ({"id": "x"}, {"formato": "story"}, {"fontes": []}, {"fontes": [{"tipo": "video", "texto": "x", "numero": None, "link": "javascript:alert(1)"}]}, {"roteiro": ["x" * 200] * 4}, {"gancho": ""}):
            ok(raises(QueueError, lambda b=bad: queue.call("pesquisa", pautas=[{**boa, "id": "b" * 16, "titulo": "Não pode"}, {**boa, **b}])) and "Não pode" not in str(view()[1]), f"entrega errada ({next(iter(bad))}): recusada inteira")

        print("O que a marca faz, pelo servidor")
        c = queue.call("pesquisa_casa", brand=R.CL_A)["casa"]
        ok(set(c) == {"hoje", "linhas", "ja"} and c["hoje"] == "2027-01-06" and c["ja"] == [p["titulo"] for p in view()[1]["pautas"]], "a data e os títulos já sugeridos", str(c)[:400])
        with closing(sqlite3.connect(E.data("metricas", "metricas.sqlite"))) as db:
            cols = [x[1] for x in db.execute("PRAGMA table_info(pecas)")]
            quando = int(datetime.fromisoformat("2026-12-20T12:00:00-03:00").timestamp())
            for n, (tipo, dia, texto) in enumerate((("reel", quando, "Risoto da MARCAS com @chefzinho (54) 99999-1234 #risoto https://x.com/a fresco"), ("story", quando, "Não entra"), ("feed", quando - 200 * 86400, "Velho demais"))):
                linha = {k: "" for k in cols} | {"id": f"1790000000000{n}", "brand": R.CL_A, "tipo": tipo, "publicado": dia, "legenda": texto}
                db.execute(f"INSERT INTO pecas ({','.join(cols)}) VALUES ({','.join('?' * len(cols))})", [linha[k] for k in cols])
            db.commit()
        c = queue.call("pesquisa_casa", brand=R.CL_A)["casa"]
        textos = [x["texto"] for x in c["linhas"]]
        ok(c["linhas"][0] == {"estado": "publicado", "dia": "2026-12-20", "texto": "Risoto da com fresco"}, "legenda do Instagram sem nome da marca, @, telefone, # e link", str(c["linhas"][:2]))
        ok("Não entra" not in textos and "Velho demais" not in textos and not {"marca", "marcas", "login"} & set(" ".join(textos).lower().split()), "sem story, sem post velho, sem o nome da marca em linha nenhuma", str(textos))
        ok(all(raises(QueueError, lambda b=b: queue.call("pesquisa_casa", brand=b)) for b in ("x", None, ["a"], "f" * 32)), "marca estranha → recusada")
        ok(E.req("POST", "tasks.php", {"action": "pesquisa_casa", "brand": R.CL_A})[0] == 404, "sem a chave do PC → 404, como as outras")
        queue.call("pesquisa", **da_marca)
        ok(any(f["tipo"] == "casa" for p in view()[1]["pautas"] for f in p["fontes"]), "o painel recebe a prova da marca")

        print("Escolher e planejar")
        pid = boa["id"]
        st, b = adm({"action": "pauta_voto", "id": pid, "voto": True, "motivo": "Simples"})
        keep("pauta-voto.json", b)
        ok(st == 200 and b["item"]["voto"] is True and b["item"]["motivo"] == "Simples", "gostei, com o motivo")
        ok(queue.call("pesquisa")["votos"] == [{"id": pid, "brand": R.CL_A, "titulo": boa["titulo"], "voto": True, "motivo": "Simples"}], "o PC recebe a resposta")
        ok(adm({"action": "pauta_voto", "id": pid, "voto": 1})[0] == 400 and adm({"action": "pauta_voto", "id": "e" * 16, "voto": True})[0] == 404, "voto estranho → 400, desconhecida → 404")
        p = E.req("GET", "admin.php?view=planejamento", cookie=ck)[1]
        oferta = [i for i in p["ideas"] if i["origem"] == f"pauta:{pid}"]
        ok(len(oferta) == 1 and oferta[0]["brand"] == R.CL_A, "a escolhida aparece na peça nova")
        st, b = adm({"action": "plano", "id": "1" * 16, "brand": R.CL_A, "formato": "reel", "ideia": oferta[0]["titulo"], "nota": oferta[0]["nota"], "link": oferta[0]["link"], "origem": oferta[0]["origem"], "semana": p["weeks"][1]})
        v = view()[1]
        keep("pesquisa.json", v)
        ok(st == 200 and [x["usada"] for x in v["pautas"] if x["id"] == pid] == [True], "vira rascunho com o roteiro e aparece como usada", f"{st} {b}")
        keep("planejamento.json", E.req("GET", "admin.php?view=planejamento", cookie=ck)[1])
        semana = json.dumps(E.req("GET", f"week.php?start={p['weeks'][1]}", cookie=ck_a)[1], ensure_ascii=False)
        ok(boa["titulo"] not in semana, "o cliente não vê nada disso")

        print("Toda segunda")
        ok(cron() == 0, "na mesma semana do pedido não repete")
        agora("2027-01-11T01:59:00")
        ok(cron() == 0, "segunda, 01:59: ainda não")
        agora("2027-01-11T02:00:00")
        ok(cron() == 1 and cron() == 0, "segunda, 02:00: uma vez só")
        ok(view()[1]["busca"]["estado"] == "fila" and view()[1]["busca"]["tema"] == "pizza caseira", "com o tema guardado")
        agora("2027-01-20T09:00:00")
        ok(cron() == 1 and len([t for t in E.req("GET", "admin.php?view=tarefas", cookie=ck)[1]["tasks"] if t["tipo"] == "pesquisa" and t["estado"] == "fila"]) == 1, "servidor parado na segunda: faz depois; a que já esperava não é duplicada")
        ok(adm({"action": "pesquisa_semanal", "brand": R.CL_A, "semanal": False})[1]["semanal"] is False, "desligar")
        agora("2027-01-25T03:00:00")
        ok(cron() == 0, "desligada não repete")

        class Antiga(Queue):   # the site before this change doesn't know the question
            def call(self, action, **k):
                return super().call("pergunta_nova" if action == "pesquisa_casa" else action, **k)
        velha = OUT / "velha.py"
        velha.write_text(fake.read_text(encoding="utf-8").replace("p['casa']['hoje'] == '2027-01-06'", "'casa' not in p"), encoding="utf-8")
        ok("concluída" in str(run_pesquisa(Antiga(E.base + "tasks.php", WORKER), {"rotina": str(velha)}, OUT / "work2")), "site ainda sem a novidade: a pesquisa funciona como antes")
        audit = Path(E.data("audit.log")).read_text(encoding="utf-8")
        ok("admin_pesquisa_buscar" in audit and "pizza" not in audit and "Simples" not in audit, "audit.log sem o texto")
    finally:
        E.close()
    r = subprocess.run(["node", os.path.join("scripts", "check-contract.mjs"), f"--dir={OUT / 'c'}"], cwd=H.RAIZ, capture_output=True, text=True, encoding="utf-8")
    ok(r.returncode == 0, "contrato com as respostas reais do PHP", (r.stdout + r.stderr)[-900:])
    shutil.rmtree(OUT, ignore_errors=True)
    print("\n✓ Pesquisa da semana: tudo passou." if not H.FALHAS else f"\n✗ {len(H.FALHAS)} falha(s).")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
