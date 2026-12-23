"""Step 4.1 (the bell "Avisos" + the Andamento board), end to end, WITHOUT any real server.

  python tools/test_avisos.py

PHP's built-in server + tools/write_router.php + the fake Notion of test_requests.py. Fake data only ("Login A", "Marca A2").
Checks: the "waiting for approval" rule (7 days late at most, stories out, answered out), board.php columns and the
14-day recordings, the cron job "eventos" (first look silent, then booked / moved / in 2 days / published / suggestion
answered, each once), Bruno's answer on the Pedidos page ("respondido", no double "remarcada"), isolation between
logins, the 30-day news window, and that data/eventos.json holds no client text.
"""
import datetime
import json
import os
import shutil
import sys

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402
from test_approve import post  # noqa: E402
from test_suggest import sug  # noqa: E402

CRON_KEY = "k" * 40
ADMIN_TOKEN, ADMIN_PIN = "A" * 32, "4321"
SP = datetime.timezone(datetime.timedelta(hours=-3))
HOJE = datetime.datetime.now(SP).date()


def dia(n):
    return (HOJE + datetime.timedelta(days=n)).isoformat()


PA_PROX, PA_ATRASADO, PA_VELHO, PA_STORIES, PA_PROD, PA_RESP, PB = (R.uid(0x900 + i) for i in range(7))
R_NOVA = R.uid(0x920)
S_A = R.uid(0x930)
R.PAGES[PA_PROX] = post(PA_PROX, R.CL_A2, "Reel da semana", "Para aprovar", data=R.utc(dia(2), "10:00"))
R.PAGES[PA_ATRASADO] = post(PA_ATRASADO, R.CL_A, "Post atrasado", "Para aprovar", data=R.utc(dia(-3), "10:00"))
R.PAGES[PA_VELHO] = post(PA_VELHO, R.CL_A, "Post de 10 dias", "Para aprovar", data=R.utc(dia(-10), "10:00"))
R.PAGES[PA_STORIES] = post(PA_STORIES, R.CL_A, "Stories do dia", "Para aprovar", data=dia(1))
R.PAGES[PA_STORIES]["properties"]["Stories"] = {"type": "number", "number": 3}
R.PAGES[PA_PROD] = post(PA_PROD, R.CL_A, "Reel em produção", "Em produção", data=R.utc(dia(5), "18:00"))
R.PAGES[PA_RESP] = post(PA_RESP, R.CL_A, "Já aprovado", "Para aprovar", "Aprovado", data=R.utc(dia(4), "18:00"))
R.PAGES[PB] = post(PB, R.CL_B, "Post do B", "Para aprovar", data=R.utc(dia(2), "10:00"))
R.PAGES[S_A] = sug(S_A, R.CL_A, "Ideia de bastidores", "Ideia", "Em análise", "2026-12-01T12:00:00.000Z", nota="Bastidores")


def main():
    E = H.Env({"cron_key": CRON_KEY, "admin": {"token": ADMIN_TOKEN, "pin": ADMIN_PIN}})

    def limpar_cache():
        cache = E.data("cache")
        for f in os.listdir(cache) if os.path.isdir(cache) else []:
            os.remove(os.path.join(cache, f))

    def cron():
        st, b, _ = E.req("GET", "cron.php?job=eventos", headers={"X-Cron-Key": CRON_KEY})
        return st, b.get("jobs", {}).get("eventos")

    def avisos(ck):
        st, b, _ = E.req("GET", "avisos.php", cookie=ck)
        return st, b

    try:
        ck_a, ck_b = E.login(R.TOK_A, "1357"), E.login(R.TOK_B, "2468")

        print("4.1 Esperando aprovação (sino)")
        st, b = avisos(ck_a)
        pend = [p["id"] for p in b.get("pending", [])]
        ok(st == 200 and pend == [PA_ATRASADO, PA_PROX], "pendentes: o atrasado (3 dias) e o da semana, por data", str(pend))
        ok(b["pending"][0].get("late") is True and b["pending"][1].get("late") is False, "'late' só no que passou da data")
        ok(PA_VELHO not in pend and PA_STORIES not in pend and PA_RESP not in pend,
           "fora: mais de 7 dias, stories e já respondido")
        ok(b.get("news") == [] and b.get("today") == HOJE.isoformat(), "sem novidades ainda; today = hoje (São Paulo)", str(b.get("news")))
        st, b = avisos(ck_b)
        ok([p["id"] for p in b.get("pending", [])] == [PB], "Login B vê só o post dele")

        print("4.1 Quadro (board.php)")
        st, b, _ = E.req("GET", "board.php", cookie=ck_a)
        cols = {c["status"]: [x["id"] for x in c["items"]] for c in b.get("columns", [])}
        ok(st == 200 and list(cols) == ["gravacao", "em_producao", "para_aprovar", "agendado", "publicado"], "5 colunas, em ordem", str(list(cols)))
        ok(set(cols["para_aprovar"]) >= {PA_PROX, PA_ATRASADO, PA_VELHO, PA_RESP} and PA_STORIES not in sum(cols.values(), []),
           "Para aprovar inclui o já respondido e o de 10 dias; stories fora do quadro")
        ok(PB not in sum(cols.values(), []), "nada do Login B")
        recs = [r["id"] for r in b.get("recordings", [])]
        ok(R.R_CONF in recs and R.R_ACONF in recs and R.R_PASSADA not in recs and R.R_EXPIRA not in recs and R.R_SOLIC not in recs,
           "gravações: só as dos próximos 14 dias (nem passada, nem daqui a 40 dias, nem pedido sem data)", str(recs))

        print("4.1 Cron 'eventos'")
        st, ev = cron()
        ok(st == 200 and ev.get("eventos") == 0 and ev.get("marcas", 0) >= 4, "1ª vez: tudo o que já existe fica registrado em silêncio", str(ev))
        R.PAGES[R.R_CONF]["properties"]["Data"]["date"] = {"start": R.utc(dia(11), "14:00"), "end": R.utc(dia(11), "17:00")}
        R.PAGES[PA_PROD]["properties"]["Status"] = {"type": "select", "select": {"name": "Publicado"}}
        R.PAGES[S_A]["properties"]["Status"] = {"type": "select", "select": {"name": "Vai virar post"}}
        R.PAGES[R_NOVA] = R.grav(R_NOVA, R.CL_A, "Gravação nova", "Confirmada", R.utc(dia(2), "09:00"), R.utc(dia(2), "11:00"))
        limpar_cache()
        st, ev = cron()
        ok(st == 200 and ev.get("eventos") == 5, "5 novidades: remarcada, publicado, sugestão, marcada + lembrete da nova", str(ev))
        limpar_cache()
        st, ev = cron()
        ok(ev.get("eventos") == 0, "de novo: nada repetido", str(ev))

        st, b = avisos(ck_a)
        kinds = sorted((n["kind"], n["item"]["id"]) for n in b.get("news", []))
        ok(kinds == sorted([("remarcada", R.R_CONF), ("publicado", PA_PROD), ("sugestao", S_A), ("agendada", R_NOVA), ("lembrete", R_NOVA)]),
           "Login A vê as 5", str(kinds))
        sg = next((n for n in b["news"] if n["kind"] == "sugestao"), {})
        ok(sg.get("detail") == "vai_virar_post" and sg["item"].get("kind") == "suggestion" and sg["item"].get("title") == "Ideia de bastidores",
           "sugestão: status + título lidos agora", str(sg))
        ok(all(n["at"][:10] == HOJE.isoformat() for n in b["news"]), "hora de cada novidade = quando o cron viu")
        st, b = avisos(ck_b)
        ok(b.get("news") == [], "Login B não vê nada do A", str(b.get("news")))

        print("4.1 Resposta do Bruno (Pedidos)")
        st, b, h = E.req("POST", "admin.php", {"action": "login", "token": ADMIN_TOKEN, "pin": ADMIN_PIN}, headers=E.BOA)
        ck_adm = (h.get("Set-Cookie") or "").split(";")[0]
        st, b = E.post("admin.php", {"action": "confirmar", "id": R.R_PEDIDO, "date": dia(8), "time": "10:00", "minutes": 60}, ck_adm)
        ok(st == 200 and b.get("result") == "ok", "Bruno confirma a remarcação com nova data", f"{st} {b}")
        limpar_cache()
        st, ev = cron()
        ok(ev.get("eventos") == 0, "o cron não chama a mesma resposta de 'remarcada' de novo", str(ev))
        st, b = avisos(ck_a)
        resp = [n for n in b.get("news", []) if n["kind"] == "respondido"]
        ok(len(resp) == 1 and resp[0]["detail"] == "confirmar" and resp[0]["item"]["id"] == R.R_PEDIDO
           and resp[0]["item"]["start"].startswith(dia(8)), "novidade 'respondido' (confirmar) com a data nova", str(resp))

        print("4.1 Janela de 30 dias e privacidade")
        log = json.load(open(E.data("eventos.json"), encoding="utf-8"))
        texto = json.dumps(log, ensure_ascii=False)
        ok(not any(x in texto for x in ("Ideia de bastidores", "Reel em produção", "Gravação nova", "Rua Exemplo", "Bastidores")),
           "eventos.json sem texto de cliente (só ids, tipos e horas)")
        futuro = (datetime.datetime.now(SP) + datetime.timedelta(days=31)).strftime("%Y-%m-%dT%H:%M:%S")
        open(os.path.join(E.priv, "now.txt"), "w").write(futuro)
        limpar_cache()
        st, b = avisos(ck_a)
        ok(st == 200 and b.get("news") == [], "31 dias depois: novidades somem da lista", str(len(b.get("news", []))))
        os.remove(os.path.join(E.priv, "now.txt"))

        respostas = os.path.join(E.priv, "respostas")
        os.makedirs(respostas, exist_ok=True)
        for nome, ck in (("board", ck_a), ("avisos", ck_a)):
            st, b, _ = E.req("GET", f"{nome}.php", cookie=ck)
            json.dump(b, open(os.path.join(respostas, f"{nome}.json"), "w", encoding="utf-8"), ensure_ascii=False)
        ok_c, saida = H.contract(respostas)
        ok(ok_c, "board.php e avisos.php batem com o contrato", saida)
    finally:
        E.close()
        shutil.rmtree(E.priv, ignore_errors=True)
    print(f"\n{'✓ Todos os testes de avisos e quadro passaram.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s).'}")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
