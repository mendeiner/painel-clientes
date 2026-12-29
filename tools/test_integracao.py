"""6.9.7 Fluxograma + 6.9.8 n8n's door (api/integracao.php): the key, what n8n may do, what it never sees.

Real PHP, fake Notion, temp folders. No n8n here: tools/n8n_instalar.py testar runs the real workflows.
    python tools/test_integracao.py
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

TOKEN, PIN, WORKER, CRON, KEY = "AdminTesteToken0123456789abcdefghijklmnopq", "4321", "worker-key-de-teste-0123456789abcdef0123", "c" * 40, "n" * 40
P1, P2 = R.uid(0x700), R.uid(0x701)
for p in (P1, P2):
    R.PAGES[p] = post(p, R.CL_A, f"Post {p[-3:]}", "Para aprovar", data="2027-01-20T15:00:00.000Z")
SEGREDO = "Trocar a trilha do começo"


def main():
    sec = {"admin": {"token": TOKEN, "pin": PIN}, "worker_key": WORKER, "cron_key": CRON}
    E = H.Env(sec)
    out = Path(tempfile.mkdtemp(prefix="painel_fluxos_"))
    (out / "admin").mkdir()
    try:
        relogio = Path(E.priv) / "now.txt"
        agora = lambda s: relogio.write_text(s + "-03:00", encoding="utf-8")   # noqa: E731
        agora("2027-01-06T10:00:00")

        def n8n(action, chave=KEY, metodo="POST", **k):
            return E.req(metodo, "integracao.php", {"action": action, **k} if metodo == "POST" else None, headers={"X-Integracao-Key": chave} if chave else {})[:2]
        _, _, h = E.req("POST", "admin.php", {"action": "login", "token": TOKEN, "pin": PIN}, headers=E.BOA)
        ck, ck_a = (h.get("Set-Cookie") or "").split(";")[0], E.login(R.TOK_A, "1357")

        def fluxos(cookie=ck):
            return E.req("GET", "admin.php?view=fluxos", cookie=cookie)[:2]

        print("A chave")
        ok(n8n("saude") == (404, {}), "sem integracao_key no servidor: 404 vazio, a porta não existe")
        E.write_secrets({**sec, "integracao_key": "curta"})
        ok(n8n("saude", "curta") == (404, {}), "chave curta não abre")
        st, f = fluxos()
        ok(st == 200 and f["n8n"] == {"at": None, "ok": False, "chave": False, "acoes": []} and "n8n" in [x["id"] for x in f["faltando"]], "o fluxograma diz que falta ligar o n8n", str(f))
        (out / "admin" / "fluxos-desligado.json").write_text(json.dumps(f), encoding="utf-8")
        E.write_secrets({**sec, "integracao_key": KEY})
        for nome, r in {"sem chave": n8n("saude", None), "chave errada": n8n("saude", "x" * 40), "chave do cron": n8n("saude", CRON), "chave do PC": n8n("saude", WORKER), "GET": n8n("saude", metodo="GET")}.items():
            ok(r == (404, {}), f"{nome}: 404 vazio", str(r))
        ok(n8n("publicar")[0] == 400 and n8n("aprovar")[0] == 400, "publicar ou aprovar não existem aqui → 400")
        ok(fluxos(ck_a)[0] == 401, "cliente não vê o fluxograma → 401")

        print("O que os clientes fizeram")
        ok(E.post("approve.php", {"id": P1, "decision": "ajuste", "comment": SEGREDO}, ck_a)[0] == 200, "cliente pede ajuste (sem e-mail configurado)")
        ok(n8n("eventos", depois=0)[1] == {"eventos": []}, "no minuto do Desfazer o n8n ainda não vê")
        agora("2027-01-06T10:02:00")
        st, b = n8n("eventos", depois=0)
        ok(st == 200 and [(e["tipo"], e["item"]) for e in b["eventos"]] == [("ajuste", P1.replace("-", ""))], "depois vê o tipo e o post", str(b))
        ok(SEGREDO not in str(b) and "Post" not in str(b), "nunca o texto do cliente nem o título")
        ultimo = b["eventos"][-1]["n"]
        ok(n8n("eventos", depois=ultimo)[1] == {"eventos": []}, "quem já leu não lê de novo")
        E.post("approve.php", {"id": P2, "decision": "aprovar"}, ck_a)
        st, b = E.post("approve.php", {"id": P2, "decision": "desfazer"}, ck_a)
        agora("2027-01-06T10:06:00")
        ok(b.get("result") == "ok" or b.get("result") == "desfeito", "o cliente desfaz", str(b)[:200])
        ok(n8n("eventos", depois=ultimo)[1] == {"eventos": []}, "resposta desfeita nunca chega ao n8n")
        ok(n8n("eventos", depois=-1)[0] == 400 and n8n("eventos", depois="1")[0] == 400, "número estranho → 400")

        print("Tarefas")
        nova = {"key": "evento-000000000001", "tipo": "outro", "title": "Cliente pediu ajuste", "post": P1.replace("-", ""), "passos": ["Abrir o post", "Fazer o ajuste"]}
        with ThreadPoolExecutor(4) as pool:
            rs = list(pool.map(lambda _: n8n("tarefa_criar", **nova), range(4)))
        ok({r[0] for r in rs} == {200} and len({r[1]["task"]["id"] for r in rs}) == 1, "a mesma chave 4 vezes ao mesmo tempo = uma tarefa", str(rs)[:300])
        suas = lambda: [x["id"] for x in E.req("GET", "admin.php?view=hoje", cookie=ck)[1]["tasks"]]  # noqa: E731
        aj = rs[0][1]["task"]
        ok(aj["manual"] is True and suas() == [aj["id"]], "o pedido de ajuste aparece em Suas tarefas", str(aj)[:300])
        db = sqlite3.connect(E.data("painel.sqlite"))
        with db:
            db.execute("UPDATE tarefas SET manual = 0 WHERE id = ?", (aj["id"],))
        db.close()
        ok(suas() == [aj["id"]], "os que o n8n criou antes disso também")
        ok(E.post("admin.php", {"action": "tarefa_feito", "id": aj["id"]}, ck)[0] == 200 and suas() == [], "e dá para marcar como feito")
        ok(n8n("tarefa_criar", **{**nova, "key": "curta"})[0] == 400 and n8n("tarefa_criar", **{**nova, "key": "evento-000000000002", "tipo": "invadir"})[0] in (400, 422), "chave curta ou tipo estranho: recusado")
        ok(n8n("tarefa_pegar")[1] == {"task": None}, "tarefa que não é do n8n não é entregue a ele")
        resumo = n8n("tarefa_criar", key="resumo-de-teste-0001", tipo="n8n", title="Resumo do dia", passos=["Ler", "Escrever"])[1]["task"]
        pc = E.req("POST", "tasks.php", {"action": "claim"}, headers={"X-Worker-Key": WORKER})[1]
        ok(pc.get("task") is None or pc["task"]["tipo"] != "n8n", "o computador nunca recebe tarefa do n8n", str(pc)[:200])
        t = n8n("tarefa_pegar")[1]["task"]
        ok(t["id"] == resumo["id"] and t["estado"] == "rodando" and n8n("tarefa_pegar")[1] == {"task": None}, "o n8n pega a dele, uma vez")
        ok(n8n("tarefa_relatar", op="finish", id=t["id"], tentativa=t["tentativa"] + 1, execucao=t["execucao"], resultado="x")[0] == 409, "execução antiga → 409")
        outra = E.post("admin.php", {"action": "pesquisa_buscar", "brand": R.CL_A, "tema": "pizza caseira", "semanal": True}, ck)[1]["task"]
        ok(n8n("tarefa_relatar", op="finish", id=outra["id"], tentativa=1, resultado="x")[0] == 404, "tarefa do computador não é do n8n → 404")
        st, b = n8n("tarefa_relatar", op="finish", id=t["id"], tentativa=t["tentativa"], execucao=t["execucao"], resultado="Tudo funcionando.")
        ok(st == 200 and b["task"]["estado"] == "feito" and b["task"]["resultado"] == "Tudo funcionando.", "conta o que fez", str(b)[:300])
        d = n8n("tarefa_criar", key="outra-coisa-de-teste1", tipo="n8n", title="Outra coisa", passos=["Ver"])[1]["task"]
        t = n8n("tarefa_pegar")[1]["task"]
        st, b = n8n("tarefa_relatar", op="precisa", id=d["id"], tentativa=t["tentativa"], execucao=t["execucao"], texto="Não sei fazer.")
        ok(st == 200 and b["task"]["estado"] == "precisa", "o que não sabe fazer volta para o Bruno", str(b)[:300])
        l = n8n("tarefas_listar")[1]
        ok(set(l["tasks"][0]) == {"id", "tipo", "title", "estado", "passo", "passos"} and l["count"]["precisa"] == 1, "a lista só tem o necessário", str(l)[:300])

        print("Pesquisa da semana e saúde")
        ok(n8n("pesquisa_semanal")[1] == {"criadas": 0}, "já pedida nesta semana: não repete")
        agora("2027-01-11T02:05:00")
        ok([n8n("pesquisa_semanal")[1]["criadas"] for _ in range(2)] == [1, 0], "segunda: cria uma vez, mesmo chamando duas")
        st, b = n8n("saude")
        ok(st == 200 and {c["key"] for c in b["checks"]} >= {"cron"} and set(b["esperando"]) == {"memes", "pautas"}, "saúde em números", str(b)[:300])
        txt = json.dumps([b, l])
        ok(not any(x in txt for x in (TOKEN, WORKER, KEY, CRON, SEGREDO)), "nenhum segredo nas respostas")

        print("Fluxograma")
        st, f = fluxos()
        (out / "admin" / "fluxos.json").write_text(json.dumps(f), encoding="utf-8")
        ok(f["n8n"]["ok"] is True and f["n8n"]["chave"] is True and {a["acao"] for a in f["n8n"]["acoes"]} >= {"saude", "eventos", "tarefa_pegar", "pesquisa_semanal"}, "mostra qual fluxo do n8n falou por último", str(f["n8n"]))
        ok(f["tarefas"]["pesquisa"]["title"] == "Pesquisa: pizza caseira" and f["tarefas"]["memes"] is None, "e a última tarefa de cada tipo")
        agora("2027-01-11T02:30:00")
        ok(fluxos()[1]["n8n"]["ok"] is False, "20 minutos sem falar: parado")
        good, extra = H.contract(out)
        ok(good, "contrato com as respostas reais do PHP", extra)
    finally:
        E.close()
        shutil.rmtree(out, ignore_errors=True)
    print("\n✓ Integração do n8n: tudo passou." if not H.FALHAS else f"\n✗ {len(H.FALHAS)} falha(s).")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
