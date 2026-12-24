"""6.9.6 Pesquisa da semana: the free sources, the brain's checks, and the whole way through the panel.

Real PHP, fake Notion, temp folders. No internet and no Claude: every answer is invented here.
    python tools/test_pesquisa.py
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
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


def main():
    test_sources()
    entrega = test_brain()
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
assert p['marca'] == '{R.CL_A}' and p['tema'] == 'pizza caseira' and 'buscadores' not in p, p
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
