"""Steps 3.1 (email alerts to Bruno) + 3.2 (cron.php) + 4.1 (the client's 1-minute "Desfazer"), end to end, WITHOUT any
real server. Since 4.1 an approval email waits 80 s in the outbox (so an undone answer never reaches Bruno): the test
makes that minute pass by clearing "notBefore" in the queued files (passar_minuto) before it runs the cron.

  python tools/test_notify.py

PHP's built-in server + tools/write_router.php + the fake Notion of test_requests.py + tools/fake_smtp.py (STARTTLS with a
throwaway certificate). Fake data only ("Login A", "Marca A2").
"""
import datetime
import json
import os
import shutil
import subprocess
import sys
import time

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402
from fake_smtp import FakeSMTP, text_of  # noqa: E402
from test_approve import post  # noqa: E402

CRON_KEY = "k" * 40
P1, P2, P3, P4, P5, P6, P7 = (R.uid(0x700 + i) for i in range(7))
for p in (P1, P2, P3, P4, P5, P6, P7):
    R.PAGES[p] = post(p, R.CL_A2 if p == P1 else R.CL_A, f"Post {p[-3:]}", "Para aprovar",
                      data=(datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=3)).strftime("%Y-%m-%dT15:00:00.000Z"))
COMENTARIO = "Trocar a trilha do começo, por favor"
NOTA = "Bastidores da vitrine de Natal"
MOTIVO = "Viagem marcada nesse dia"


def main():
    smtp_dir = __import__("tempfile").mkdtemp(prefix="painel_smtp_")
    smtp = FakeSMTP(smtp_dir)
    alert = {"to": "bruno@teste.invalid", "from": smtp.user, "from_name": "Painel brunoedita",
             "smtp_host": "127.0.0.1", "smtp_port": smtp.port, "smtp_tls_name": "localhost",
             "smtp_user": smtp.user, "smtp_pass": smtp.password}
    E = H.Env({"alert_email": alert, "cron_key": CRON_KEY}, env={"PAINEL_TEST_SMTP_CA": smtp.cert})
    outbox = E.data("outbox")

    def pendentes():
        return [f for f in os.listdir(outbox) if f.endswith(".json")] if os.path.isdir(outbox) else []

    def passar_minuto():
        """4.1: the approval email may be sent now (as if the undo minute had passed)."""
        for f in pendentes():
            caminho = os.path.join(outbox, f)
            m = json.load(open(caminho, encoding="utf-8"))
            m["notBefore"] = 0
            json.dump(m, open(caminho, "w", encoding="utf-8"), ensure_ascii=False)

    def cron(key=CRON_KEY, metodo="GET", qs=""):
        h = {"X-Cron-Key": key} if key is not None else {}
        return E.req(metodo, "cron.php" + qs, cookie=None, headers=h)

    try:
        ck = E.login(R.TOK_A, "1357")
        print("3.1 Cada ação manda um e-mail ao Bruno")
        st, b = E.post("approve.php", {"id": P1, "decision": "ajuste", "comment": COMENTARIO}, ck)
        ok(st == 200 and b.get("result") == "ok", "ajuste → 200 ok para o cliente", f"{st} {b}")
        ok(smtp.take() == [] and len(pendentes()) == 1, "4.1: o e-mail espera na fila (o cliente pode desfazer por 1 minuto)")
        passar_minuto()
        cron()
        msgs = smtp.take()
        ok(len(msgs) == 1 and pendentes() == [], "passado o minuto, o cron manda: 1 e-mail chegou", str(len(msgs)))
        if msgs:
            m = msgs[0]
            subj, body = text_of(m["msg"])
            ok(subj == f"Ajuste pedido: Post {P1[-3:]} (Marca A2)", "assunto: Ajuste pedido: <post> (<marca>)", subj)
            ok(COMENTARIO in body, "corpo tem o comentário do cliente")
            ok(f"https://www.notion.so/{P1}" in body, "corpo tem o link direto para a página no Notion")
            ok(m["to"] == ["bruno@teste.invalid"] and m["from"] == smtp.user, "de / para certos", f"{m['from']} → {m['to']}")
            ok(m["tls_at_auth"] is True and not any(smtp.auth_plain_seen), "senha só depois do STARTTLS (nunca em texto aberto)")
            ok("Painel brunoedita" in str(m["msg"]["from"]) and m["msg"]["message-id"], "From com nome e Message-ID")
        ok(pendentes() == [], "fila vazia depois de enviar")

        print("4.1 Desfazer: até 1 minuto, e o Bruno não recebe nada")
        st, b = E.post("approve.php", {"id": P6, "decision": "aprovar"}, ck)
        ok(st == 200 and b.get("result") == "ok" and len(pendentes()) == 1, "aprovar → e-mail esperando na fila", f"{st} {b}")
        st, b = E.post("approve.php", {"id": P6, "decision": "desfazer"}, ck)
        props = R.PAGES[P6]["properties"]
        ok(st == 200 and b.get("result") == "ok" and b.get("message") == "Resposta desfeita. O post continua esperando sua aprovação.",
           "desfazer → 200 ok + mensagem", f"{st} {b}")
        ok(props["Aprovação"]["select"] is None and props["Respondido em"]["date"] is None and props["Comentário do cliente"]["rich_text"] == [],
           "Notion: Aprovação, Comentário e Respondido em vazios de novo")
        ok(b.get("item", {}).get("status") == "para_aprovar", "o post volta a 'para_aprovar'", str(b.get("item")))
        ok(pendentes() == [], "o e-mail saiu da fila")
        passar_minuto()
        cron()
        ok(smtp.take() == [], "o cron não manda nada: o Bruno nunca soube")
        st, b = E.post("approve.php", {"id": P6, "decision": "desfazer"}, ck)
        ok(st == 200 and b.get("result") == "fora_de_aprovacao", "desfazer de novo → fora_de_aprovacao, nada escrito", f"{b.get('result')}")
        st, b = E.post("approve.php", {"id": P7, "decision": "aprovar"}, ck)
        velho = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(minutes=5)).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        R.PAGES[P7]["properties"]["Respondido em"]["date"] = {"start": velho}
        st, b = E.post("approve.php", {"id": P7, "decision": "desfazer"}, ck)
        ok(st == 200 and b.get("result") == "prazo_encerrado" and R.PAGES[P7]["properties"]["Aprovação"]["select"]["name"] == "Aprovado",
           "depois do minuto → prazo_encerrado, a aprovação fica", f"{b.get('result')}")
        passar_minuto()
        cron()
        msgs = smtp.take()
        ok(len(msgs) == 1 and text_of(msgs[0]["msg"])[0].startswith("Aprovado: Post "), "e o e-mail dessa aprovação chega ao Bruno")

        st, b = E.post("suggestions.php", {"type": "ideia", "note": NOTA}, ck)
        msgs = smtp.take()
        ok(st == 200 and len(msgs) == 1 and text_of(msgs[0]["msg"])[0] == f"Nova sugestão de Login A: {NOTA}",
           "sugestão → e-mail 'Nova sugestão de <marca>: <título>'", f"{st} {[text_of(x['msg'])[0] for x in msgs]}")
        if msgs:
            ok("Ideia: " + NOTA in text_of(msgs[0]["msg"])[1], "corpo da sugestão tem a ideia")

        hoje = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=-3))).date()
        d = (hoje + datetime.timedelta(days=4)).isoformat()
        st, b = E.post("requests.php", {"note": "Gravar a vitrine", "options": [{"date": d, "period": "tarde"}]}, ck)
        msgs = smtp.take()
        ok(st == 200 and len(msgs) == 1 and text_of(msgs[0]["msg"])[0] == "Pedido de gravação: Login A",
           "pedido de gravação → e-mail 'Pedido de gravação: <marca>'", f"{st}")
        if msgs:
            corpo = text_of(msgs[0]["msg"])[1]
            ok("O que gravar: Gravar a vitrine" in corpo and "tarde" in corpo and b["item"]["id"] in corpo,
               "corpo: o que gravar, as datas e o link da nova gravação")
        st, b = E.post("reschedule.php", {"id": R.R_CONF, "reason": MOTIVO, "options": [{"date": d}]}, ck)
        msgs = smtp.take()
        ok(st == 200 and b.get("result") == "ok" and len(msgs) == 1
           and text_of(msgs[0]["msg"])[0] == "Remarcação pedida: Gravação da coleção (Login A)",
           "remarcação → e-mail 'Remarcação pedida: <gravação> (<marca>)'", f"{st} {b.get('result')}")
        if msgs:
            ok("Motivo: " + MOTIVO in text_of(msgs[0]["msg"])[1], "corpo tem o motivo")

        print("3.1 Servidor de e-mail fora do ar: o cliente não percebe, o cron tenta de novo")
        smtp.mode = "recusar"
        st, b = E.post("approve.php", {"id": P2, "decision": "aprovar"}, ck)
        ok(st == 200 and b.get("result") == "ok", "aprovar → 200 ok mesmo com o e-mail falhando", f"{st}")
        passar_minuto()
        cron()
        ok(smtp.take() == [] and len(pendentes()) == 1, "nada enviado, 1 e-mail esperando na fila", str(pendentes()))

        print("3.2 cron.php")
        st, b, _ = cron(key=None)
        ok(st == 404 and b == {}, "sem a chave → 404 vazio", f"{st} {b}")
        st, b, _ = cron(key="x" * 40)
        ok(st == 404 and b == {}, "chave errada → 404 vazio", f"{st} {b}")
        st, b, _ = cron(metodo="POST")
        ok(st == 404, "POST com a chave → 404", str(st))
        trava = subprocess.Popen([H.PHP, "-r", f'$f=fopen({E.data("cron.lock")!r},"c"); flock($f, LOCK_EX); echo "ok\\n"; fflush(STDOUT); sleep(5);'],
                                 stdout=subprocess.PIPE)
        trava.stdout.readline()
        t0 = time.time()
        st, b, _ = cron()
        ok(st == 200 and b == {"ok": True, "skipped": "em_andamento"} and time.time() - t0 < 3,
           "2ª chamada enquanto outra roda → sai na hora (em_andamento)", f"{st} {b}")
        trava.kill()
        trava.wait()
        smtp.mode = "ok"
        st, b, _ = cron()
        msgs = smtp.take()
        ok(st == 200 and b.get("ok") is True and b["jobs"].get("email") == {"enviados": 1, "pendentes": 0, "desistiu": 0},
           "cron com a chave → reenvia o e-mail que ficou na fila", f"{st} {b}")
        ok(len(msgs) == 1 and text_of(msgs[0]["msg"])[0].startswith("Aprovado: Post "), "o e-mail de aprovação chegou (atrasado)")
        ok(b["jobs"].get("avisos") == "desligado" and b["jobs"].get("agenda") == "desligado", "jobs sem configuração → desligado", str(b["jobs"]))
        ok(set(b) == {"ok", "jobs", "ms"}, "resposta só tem ok / jobs / ms (nenhum dado de cliente)", str(set(b)))
        last = json.load(open(E.data("cron_last.json"), encoding="utf-8"))
        ok(last.get("ok") is True and last.get("at", "")[:10] == hoje.isoformat() and "email" in last.get("jobs", {}),
           "cron_last.json atualizado (hora + resultado)", str(last))

        print("3.1 Segurança do envio")
        smtp.mode = "sem_tls"
        st, b = E.post("approve.php", {"id": P3, "decision": "aprovar"}, ck)
        passar_minuto()
        cron()
        ok(st == 200 and smtp.take() == [] and not any(smtp.auth_plain_seen) and len(pendentes()) == 1,
           "servidor sem STARTTLS → não envia e a senha nunca vai (fica na fila)")
        smtp.mode = "ok"
        E.write_secrets({"alert_email": {**alert, "smtp_tls_name": "outro.nome.invalid"}, "cron_key": CRON_KEY})
        st, b, _ = cron()
        ok(smtp.take() == [] and len(pendentes()) == 1, "certificado com outro nome → TLS recusado, nada enviado")
        E.write_secrets({"alert_email": alert, "cron_key": CRON_KEY})
        st, b, _ = cron()
        ok(len(smtp.take()) == 1 and pendentes() == [], "certificado certo de novo → o cron envia")
        st, b, _ = cron(qs="?job=email&teste=1")
        msgs = smtp.take()
        ok(st == 200 and set(b["jobs"]) == {"email"} and len(msgs) == 1 and text_of(msgs[0]["msg"])[0] == "Teste do painel: e-mail funcionando",
           "cron ?job=email&teste=1 → só o job de e-mail, manda o e-mail de teste", f"{st} {b}")

        print("3.1 Sem configuração: desligado")
        E.write_secrets({"cron_key": CRON_KEY})
        st, b = E.post("approve.php", {"id": P4, "decision": "aprovar"}, ck)
        ok(st == 200 and smtp.take() == [] and pendentes() == [], "sem alert_email → ação normal, nada na fila")
        st, b, _ = cron()
        ok(st == 200 and b["jobs"].get("email") == "desligado", "cron: email = desligado", str(b))
        E.write_secrets({"alert_email": alert})
        st, b, _ = cron()
        ok(st == 404, "sem cron_key no secrets.json → cron.php 404 (desligado)", str(st))

        print("Logs")
        log = open(E.data("painel.log"), encoding="utf-8").read()
        audit = open(E.data("audit.log"), encoding="utf-8").read()
        ok(not any(x in log + audit for x in (smtp.password, COMENTARIO, NOTA, MOTIVO, "Gravar a vitrine")),
           "painel.log e audit.log sem a senha e sem o texto dos clientes")
        ok("alerta ajuste enviado" in log and "tentativa 1 falhou" in log, "o log diz o que foi enviado e o que falhou (sem detalhes do cliente)")
    finally:
        E.close()
        shutil.rmtree(E.priv, ignore_errors=True)
        shutil.rmtree(smtp_dir, ignore_errors=True)
    print(f"\n{'✓ Todos os testes de e-mail e cron passaram.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s).'}")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
