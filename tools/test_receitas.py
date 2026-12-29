"""6.9.9 Meus fluxos (lib/receitas.php): what can be built, when it runs, never twice, and what it can never do.

Real PHP, fake Notion, temp folders. No push service: nothing is sent to a phone.
    python tools/test_receitas.py
"""
import json
import os
import shutil
import sqlite3
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402
from test_approve import post  # noqa: E402

TOKEN, PIN, WORKER, CRON = "AdminTesteToken0123456789abcdefghijklmnopq", "4321", "worker-key-de-teste-0123456789abcdef0123", "c" * 40
P1, P2, P3 = R.uid(0x700), R.uid(0x701), R.uid(0x702)
for p in (P1, P2, P3):
    R.PAGES[p] = post(p, R.CL_A, f"Post {p[-3:]}", "Para aprovar", data="2027-01-20T15:00:00.000Z")


def main():
    E = H.Env({"admin": {"token": TOKEN, "pin": PIN}, "worker_key": WORKER, "cron_key": CRON})
    out = Path(tempfile.mkdtemp(prefix="painel_receitas_"))
    (out / "admin").mkdir()
    try:
        relogio = Path(E.priv) / "now.txt"
        agora = lambda s: relogio.write_text(s + "-03:00", encoding="utf-8")   # noqa: E731
        agora("2027-01-04T07:00:00")   # Monday
        _, _, h = E.req("POST", "admin.php", {"action": "login", "token": TOKEN, "pin": PIN}, headers=E.BOA)
        ck, ck_a = (h.get("Set-Cookie") or "").split(";")[0], E.login(R.TOK_A, "1357")
        adm = lambda action, **k: E.post("admin.php", {"action": action, **k}, ck)   # noqa: E731
        ver = lambda v, cookie=ck: E.req("GET", f"admin.php?view={v}", cookie=cookie)[:2]   # noqa: E731
        tarefas = lambda: ver("tarefas")[1]["tasks"]   # noqa: E731

        def cron():
            st, b, _ = E.req("GET", "cron.php?job=receitas", headers={"X-Cron-Key": CRON})
            return b["jobs"]["receitas"] if st == 200 else (st, b)

        def receita(n, **k):
            return {"id": f"{n:016x}", "brand": R.CL_A, "nome": f"Fluxo {n}", "ligado": True, "quando": {"tipo": "hora", "dias": [1, 3], "hora": "08:00"},
                    "passos": [{"peca": "tarefa", "texto": f"Coisa {n}"}], **k}

        def vezes(n):
            return next(r for r in ver("receitas")[1]["receitas"] if r["id"] == f"{n:016x}")["vezes"]

        def pc(ligado):
            f = Path(E.data("saude", "pc.json"))
            f.parent.mkdir(parents=True, exist_ok=True)
            f.write_text(json.dumps({"at": (relogio.read_text() if ligado else "2027-01-01T00:00:00-03:00")}), encoding="utf-8")

        print("Montar")
        ok(ver("receitas", ck_a)[0] == 401 and E.post("admin.php", {"action": "receita", **receita(1)}, ck_a)[0] == 401, "cliente não vê nem cria → 401")
        ok(ver("receitas")[1]["receitas"] == [], "começa vazio")
        st, b = adm("receita", **receita(1))
        ok(st == 200 and b["item"]["proxima"] == "2027-01-04T08:00:00-03:00" and b["item"]["vezes"] == [], "salva e diz quando roda", str(b)[:300])
        ok(adm("receita", **receita(1, nome="Outro nome"))[1]["item"]["nome"] == "Outro nome" and len(ver("receitas")[1]["receitas"]) == 1, "salvar de novo muda o mesmo fluxo")
        ruins = {"peça que não existe": {"passos": [{"peca": "publicar", "texto": "x"}]}, "comando": {"passos": [{"peca": "comando", "texto": "dir"}]}, "sem peças": {"passos": []},
                 "só perguntas": {"passos": [{"peca": "se_pc"}]}, "9 peças": {"passos": [{"peca": "resumo"}] * 9}, "início estranho": {"quando": {"tipo": "sempre"}},
                 "ligado que não é sim/não": {"ligado": 1}, "id estranho": {"id": "../x"}}
        for nome, k in ruins.items():
            ok(adm("receita", **receita(2, **k))[0] == 400, f"{nome} → 400")
        for nome, k, campo in [("dia 8", {"quando": {"tipo": "hora", "dias": [8], "hora": "08:00"}}, "date"), ("nenhum dia", {"quando": {"tipo": "hora", "dias": [], "hora": "08:00"}}, "date"),
                               ("25:00", {"quando": {"tipo": "hora", "dias": [1], "hora": "25:00"}}, "time"), ("tarefa sem texto", {"passos": [{"peca": "tarefa"}]}, "text"),
                               ("tema longo", {"passos": [{"peca": "memes", "texto": "x" * 81}]}, "text")]:
            st, b = adm("receita", **receita(2, **k))
            ok(st == 422 and b.get("field") == campo, f"{nome} → 422 {campo}", str(b))
        ok(adm("receita", **receita(2, brand="0" * 32))[0] == 404, "marca que não existe → 404")

        print("Na hora")
        ok(cron() == {"rodaram": 0} and not tarefas(), "antes da hora não roda")
        agora("2027-01-04T08:00:20")
        with ThreadPoolExecutor(3) as pool:
            list(pool.map(lambda _: cron(), range(3)))
        cron()
        t = tarefas()
        ok(len(t) == 1 and t[0]["title"] == "Coisa 1" and t[0]["manual"] is True and t[0]["brand"] == R.CL_A, "às 08:00 cria a tarefa uma vez, mesmo com vários relógios", str(t)[:300])
        ok(vezes(1)[0]["estado"] == "feito" and vezes(1)[0]["mao"] is False and vezes(1)[0]["passos"][0]["texto"] == "Tarefa criada.", "e conta o que fez")
        adm("receita", **receita(2, quando={"tipo": "hora", "dias": [1], "hora": "07:30"}))
        ok(cron() == {"rodaram": 0}, "criado depois da hora: espera a próxima")
        agora("2027-01-05T08:00:00")
        ok(cron() == {"rodaram": 0}, "terça não foi escolhida")
        agora("2027-01-06T12:30:00")
        ok(cron() == {"rodaram": 0}, "servidor parado mais de 3 horas: não roda atrasado")
        ok(adm("receita_ligar", id=f"{1:016x}", on=False)[1]["item"]["proxima"] is None, "desligado não tem próxima vez")
        agora("2027-01-11T08:00:00")
        ok(cron() == {"rodaram": 1} and len(tarefas()) == 2, "desligado não roda; o outro (07:30) sim", str(vezes(2)))

        print("Perguntas e peças")
        pc(False)
        passos = [{"peca": "se_pc"}, {"peca": "memes", "texto": "pizza"}, {"peca": "pesquisa", "texto": "pizza caseira"}]
        adm("receita", **receita(3, quando={"tipo": "mao"}, ligado=False, passos=passos))
        st, b = adm("receita_rodar", id=f"{3:016x}", vez="a" * 16)
        ok(st == 200 and b["item"]["vezes"][0]["estado"] == "parou" and len(b["item"]["vezes"][0]["passos"]) == 1 and len(tarefas()) == 2, "computador desligado: para ali e nada é pedido", str(b)[:400])
        pc(True)
        with ThreadPoolExecutor(3) as pool:
            list(pool.map(lambda _: adm("receita_rodar", id=f"{3:016x}", vez="b" * 16), range(3)))
        tipos = sorted(x["tipo"] for x in tarefas())
        ok(tipos == ["memes", "outro", "outro", "pesquisa"], "ligado: pede memes e pesquisa, e toque triplo pede uma vez", str(tipos))
        ok(ver("pesquisa&brand=" + R.CL_A)[1]["tema"] is None, "a pesquisa do fluxo não muda o tema de toda segunda")
        ok(cron() == {"rodaram": 0}, "o que é só no toque nunca roda sozinho")
        st, b = adm("receita", **receita(4, quando={"tipo": "mao"}, passos=[{"peca": "avisar", "texto": "Oi, Bruno"}, {"peca": "tarefa", "texto": "Depois do aviso"}]))
        b = adm("receita_rodar", id=f"{4:016x}", vez="c" * 16)[1]["item"]["vezes"][0]
        ok(b["estado"] == "erro" and [p["ok"] for p in b["passos"]] == [False, True], "sem celular: diz isso e segue com o resto", str(b))
        ok(adm("receita_rodar", id=f"{4:016x}", vez="x")[0] == 400 and adm("receita_rodar", id="9" * 16, vez="c" * 16)[0] == 404, "vez estranha → 400, fluxo que não existe → 404")

        adm("receita", **receita(9, quando={"tipo": "mao"}, passos=[{"peca": "se_falta"}, {"peca": "tarefa", "texto": "Não deve nascer"}]))
        shutil.rmtree(E.data("cache"), ignore_errors=True)
        ver("receitas")   # the client list is back in the cache, the posts are not
        antes, consulta = len(tarefas()), R.FakeNotion.do_POST
        R.FakeNotion.do_POST = lambda s: s.send_error(503)
        try:
            b = adm("receita_rodar", id=f"{9:016x}", vez="9" * 16)[1]["item"]["vezes"][0]
        finally:
            R.FakeNotion.do_POST = consulta
        ok(b["estado"] == "erro" and [p["peca"] for p in b["passos"]] == ["se_falta"] and len(tarefas()) == antes, "a pergunta não teve resposta: para ali com erro, sem fazer o resto", str(b))
        adm("receita_apagar", id=f"{9:016x}")

        print("Ideias no plano")
        ver("memes&brand=" + R.CL_A)   # makes the table
        db = sqlite3.connect(E.data("painel.sqlite"))
        ideia = {"tipo": "virada", "gancho": "A massa que não cresce", "falas": ["Cadê a massa?"], "virada": "Era o forno", "segundos": 20, "precisa": "Forno", "buscador": "yt-dlp",
                 "refs": [{"link": "https://www.youtube.com/shorts/EXEMPLO0001"}]}
        db.execute("INSERT INTO meme_ideias (id, brand, dados, voto, votou, at) VALUES (?, ?, ?, 1, 'x', '2027-01-10T08:00:00-03:00')", ("e" * 16, R.CL_A, json.dumps(ideia)))
        db.execute("INSERT INTO meme_ideias (id, brand, dados, voto, votou, at) VALUES (?, ?, ?, NULL, '', '2027-01-10T08:00:00-03:00')", ("d" * 16, R.CL_A, json.dumps(ideia)))
        db.commit()
        db.close()
        writes = len(R.WRITES) if hasattr(R, "WRITES") else None
        adm("receita", **receita(5, quando={"tipo": "mao"}, passos=[{"peca": "se_falta"}, {"peca": "plano"}]))
        b = adm("receita_rodar", id=f"{5:016x}", vez="d" * 16)[1]["item"]["vezes"][0]
        plano = ver("planejamento&mes=2027-01")[1]["pieces"]
        ok(b["estado"] == "feito" and [(p["formato"], p["semana"], p["origem"]) for p in plano] == [("meme", "2027-01-18", "ideia:" + "e" * 16)], "a ideia com Gostei vira rascunho na semana que vem; a sem resposta não", str(b) + str(plano))
        b = adm("receita_rodar", id=f"{5:016x}", vez="e" * 16)[1]["item"]["vezes"][0]
        ok(b["passos"][-1]["ok"] is False and len(ver("planejamento&mes=2027-01")[1]["pieces"]) == 1, "rodar de novo não repete a ideia", str(b))
        ok(writes is None or len(R.WRITES) == writes, "nada foi escrito no Notion")
        adm("receita", **receita(6, quando={"tipo": "mao"}, passos=[{"peca": "se_livre"}, {"peca": "tarefa", "texto": "Não deve nascer"}]))
        ok(adm("receita_rodar", id=f"{6:016x}", vez="f" * 16)[1]["item"]["vezes"][0]["passos"] == [{"peca": "se_livre", "ok": False, "texto": "1 ideia espera você."}], "com ideia esperando, para")

        print("Quando o cliente responde")
        E.post("approve.php", {"id": P1, "decision": "aprovar"}, ck_a)
        agora("2027-01-11T09:00:00")
        adm("receita", **receita(7, quando={"tipo": "aprovar"}, passos=[{"peca": "tarefa", "texto": "Conferir capa"}]))
        adm("receita", **receita(8, quando={"tipo": "aprovar"}, brand=R.CL_B, passos=[{"peca": "tarefa", "texto": "Da outra marca"}]))
        ok(cron() == {"rodaram": 0}, "resposta de antes de criar o fluxo não conta")
        E.post("approve.php", {"id": P2, "decision": "aprovar"}, ck_a)
        E.post("approve.php", {"id": P3, "decision": "ajuste", "comment": "Trocar a trilha"}, ck_a)
        ok(cron() == {"rodaram": 0}, "no minuto do Desfazer ainda não")
        agora("2027-01-11T09:03:00")
        ok(cron() == {"rodaram": 1} and cron() == {"rodaram": 0}, "depois roda uma vez, só na marca certa e só para aprovação")
        t = [x for x in tarefas() if x["title"] in ("Conferir capa", "Da outra marca")]
        ok(len(t) == 1 and t[0]["post"] == P2.replace("-", ""), "a tarefa já vem com o post", str(t)[:300])

        p4 = R.uid(0x703)
        R.PAGES[p4] = post(p4, R.CL_A, "Post 703", "Para aprovar", data="2027-01-20T15:00:00.000Z")
        shutil.rmtree(E.data("cache"), ignore_errors=True)
        adm("receita", **receita(10, quando={"tipo": "ajuste"}, passos=[{"peca": "tarefa", "texto": "Ver o pedido"}]))
        st, b = E.post("approve.php", {"id": p4, "decision": "ajuste", "comment": "Preço errado", "blocked": True}, ck_a)
        agora("2027-01-11T09:08:00")
        ok(st == 200 and cron() == {"rodaram": 1} and [x["post"] for x in tarefas() if x["title"] == "Ver o pedido"] == [p4.replace("-", "")], "pedido com 'não pode seguir' também roda 'Cliente pediu ajuste'", f"{st} {b}")
        adm("receita_apagar", id=f"{10:016x}")

        print("Apagar e contrato")
        (out / "admin" / "receitas.json").write_text(json.dumps(ver("receitas")[1]), encoding="utf-8")
        (out / "admin" / "receita.json").write_text(json.dumps(adm("receita_ligar", id=f"{7:016x}", on=True)[1]), encoding="utf-8")
        ok(adm("receita_apagar", id=f"{7:016x}")[0] == 200 and adm("receita_apagar", id=f"{7:016x}")[0] == 200 and len(ver("receitas")[1]["receitas"]) == 7, "apaga; apagar de novo não quebra")
        ok(len([x for x in tarefas() if x["title"] == "Conferir capa"]) == 1, "o que ele já criou continua")
        good, extra = H.contract(out)
        ok(good, "contrato com as respostas reais do PHP", extra)
    finally:
        E.close()
        shutil.rmtree(out, ignore_errors=True)
    print("\n✓ Meus fluxos: tudo passou." if not H.FALHAS else f"\n✗ {len(H.FALHAS)} falha(s).")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
