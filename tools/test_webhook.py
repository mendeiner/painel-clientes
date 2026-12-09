"""Step 3.9 (Notion webhook → alerts ~1 min after Bruno stops editing), WITHOUT Notion, a push service or a phone.

  python tools/test_webhook.py

PHP's built-in server + the fake Notion of test_requests.py + a fake push service. The built-in server can't answer
and keep working, so PAINEL_TEST_WEBHOOK_DEFER makes webhook.php skip the wait and the test calls the "after" step
(?acao=depois) itself; PAINEL_TEST_SETTLE=2 shortens the settle time. Fake data only.
"""
import datetime
import hashlib
import hmac
import json
import os
import shutil
import sys
import threading
import time
from http.server import ThreadingHTTPServer

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402
import test_push as TP  # noqa: E402  (FakePush, node; its module-level posts/recordings are part of the baseline)

CRON_KEY = "k" * 40
TOKEN = "secret_" + "T" * 43
SETTLE = 2
SP = datetime.timezone(datetime.timedelta(hours=-3))
HOJE = datetime.datetime.now(SP).date()
TER = HOJE + datetime.timedelta(days=(1 - HOJE.weekday()) % 7 or 7)   # next Tuesday (not Monday: no weekly summary)
SEX = TER + datetime.timedelta(days=3)


def main():
    phone = TP.node("keys")
    phones = {"/sub/w1": phone}
    vapid = TP.node("vapid")
    fake = ThreadingHTTPServer(("127.0.0.1", 0), TP.FakePush)
    threading.Thread(target=fake.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{fake.server_address[1]}"
    E = H.Env({"cron_key": CRON_KEY, "vapid": {"public": vapid["public"], "private": vapid["d"], "subject": "mailto:painel@teste.invalid"}},
              env={"PAINEL_TEST_PUSH_ORIGIN": origin, "PAINEL_TEST_WEBHOOK_DEFER": "1", "PAINEL_TEST_SETTLE": str(SETTLE)})
    KEY = {"X-Cron-Key": CRON_KEY}

    def get(acao, extra=""):
        st, b, _ = E.req("GET", f"webhook.php?acao={acao}{extra}", headers=KEY)
        return st, b

    def evento(tipo, page, token=TOKEN, sig=None):
        corpo = {"id": "e-" + page[:8], "timestamp": "2026-12-09T12:00:00.000Z", "type": tipo,
                 "entity": {"id": page, "type": "page"}, "data": {"parent": {"id": "x", "type": "database"}}, "attempt_number": 1}
        raw = json.dumps(corpo).encode()
        s = sig if sig is not None else "sha256=" + hmac.new(token.encode(), raw, hashlib.sha256).hexdigest()
        st, b, _ = E.req("POST", "webhook.php", corpo, headers={"X-Notion-Signature": s})
        return st, b

    def titulos():
        rec = list(TP.RECEBIDOS)
        TP.RECEBIDOS.clear()
        return [x["payload"]["title"] for x in TP.node("check", stdin=json.dumps({"vapidPublic": vapid["public"], "phones": phones, "received": rec})) if x["ok"]]

    def agora(dt):
        open(os.path.join(E.priv, "now.txt"), "w").write(dt)

    try:
        print("3.9 Acesso e verificação")
        st, b, _ = E.req("GET", "webhook.php?acao=estado")
        ok(st == 404 and b == {}, "GET sem a chave → 404 vazio", f"{st} {b}")
        st, b, _ = E.req("GET", "webhook.php?acao=token", headers={"X-Cron-Key": "x" * 40})
        ok(st == 404, "GET com chave errada → 404", str(st))
        st, b = get("estado")
        ok(st == 200 and b["configurado"] is False and b["janelaAberta"] is False, "estado: não configurado", str(b))
        st, b, _ = E.req("POST", "webhook.php", {"verification_token": TOKEN})
        ok(st == 404 and get("token")[1] == {"token": None}, "token de verificação sem a janela aberta → 404, nada guardado", str(st))
        st, b = get("abrir")
        ok(st == 200 and get("estado")[1]["janelaAberta"] is True, "abrir → janela aberta", str(b))
        st, b, _ = E.req("POST", "webhook.php", {"verification_token": "curto"})
        ok(st == 404, "token com formato estranho → 404", str(st))
        st, b, _ = E.req("POST", "webhook.php", {"verification_token": TOKEN})
        ok(st == 200 and get("token")[1] == {"token": TOKEN}, "Notion manda o token → guardado; ?acao=token devolve (só com a chave)", f"{st} {b}")
        est = get("estado")[1]
        ok(est["configurado"] is True and est["janelaAberta"] is False and "token" not in json.dumps(est).lower().replace("configurado", ""),
           "a janela fecha sozinha; estado nunca mostra o token", str(est))
        st, b, _ = E.req("POST", "webhook.php", {"verification_token": "secret_" + "X" * 43})
        ok(st == 404 and get("token")[1] == {"token": TOKEN}, "outro token depois (janela fechada) → 404, o certo fica", str(st))

        print("3.9 Assinatura")
        page = R.uid(0x900)
        ok(evento("page.created", page, sig="")[0] == 404, "evento sem X-Notion-Signature → 404")
        ok(evento("page.created", page, token="secret_errado_errado_errado")[0] == 404, "assinatura com outro segredo → 404")
        ok(evento("page.created", page, sig="sha256=" + "0" * 64)[0] == 404, "assinatura inventada → 404")
        st, b, _ = E.req("PUT", "webhook.php", {"x": 1})
        ok(st == 404, "PUT → 404", str(st))
        st, b = evento("comment.created", page)
        ok(st == 200 and b.get("ignorado") is True, "evento que não é de página → 200, ignorado", str(b))

        print("3.9 Gravação marcada pelo webhook")
        agora(f"{TER.isoformat()}T10:00:00")
        ck = E.login(R.TOK_A, "1357")
        st, b = E.post("push.php", {"action": "subscribe", "subscription": {"endpoint": origin + "/sub/w1",
                                    "keys": {"p256dh": phone["public"], "auth": phone["auth"]}}}, ck)
        ok(st == 200, "celular do A inscrito", str(st))
        st, b, _ = E.req("GET", "cron.php?job=avisos", headers=KEY)
        titulos()   # first look (baseline) + whatever the fixtures already owe
        R_W = R.uid(0x910)
        R.PAGES[R_W] = R.grav(R_W, R.CL_A, "Gravação via webhook", "Confirmada", R.utc(SEX.isoformat(), "09:30"), R.utc(SEX.isoformat(), "11:00"))
        st, b = evento("page.created", R_W)
        ok(st == 200 and b.get("ok") is True and isinstance(b.get("evento"), float), "evento válido → 200 na hora", str(b))
        st, b, _ = E.req("GET", "cron.php?job=avisos", headers=KEY)
        av = b["jobs"]["avisos"]
        ok(av.get("agendada") == 0 and av.get("esperando") == 1 and titulos() == [],
           "cron logo depois: a gravação ainda está sendo editada → espera (cache relido: ela já aparece)", str(av))
        time.sleep(SETTLE + 0.3)
        st, r = get("depois", f"&id={R_W}&evento={evento_t(E, R_W)}")
        t = titulos()
        ok(r == {"resultado": "rodou"} and t == ["Gravação marcada: Gravação via webhook"], "depois do tempo de espera → 'Gravação marcada'", f"{r} {t}")
        est = get("estado")[1]
        ok(est["ultimoEvento"]["type"] == "page.created" and est["ultimaRodada"]["result"]["avisos"]["agendada"] == 1,
           "estado: último evento e última rodada (só números)", str(est))
        st, r = get("depois", f"&id={R_W}&evento={evento_t(E, R_W)}")
        ok(titulos() == [], "rodar de novo → não repete")

        print("3.9 Várias edições seguidas: um aviso só, com o valor final")
        R_E = R.uid(0x911)
        R.PAGES[R_E] = R.grav(R_E, R.CL_A, "Gravação editada", "Confirmada", R.utc(SEX.isoformat(), "14:00"))
        st, b1 = evento("page.created", R_E)
        time.sleep(0.05)
        R.PAGES[R_E]["properties"]["Data"]["date"] = {"start": R.utc(SEX.isoformat(), "15:00"), "end": None}
        st, b2 = evento("page.properties_updated", R_E)
        time.sleep(SETTLE + 0.3)
        st, r1 = get("depois", f"&id={R_E}&evento={b1['evento']}")
        ok(r1 == {"resultado": "substituido"} and titulos() == [], "a espera do 1º evento vê que veio outro → não faz nada", str(r1))
        st, r2 = get("depois", f"&id={R_E}&evento={b2['evento']}")
        t = titulos()
        ok(r2 == {"resultado": "rodou"} and t == ["Gravação marcada: Gravação editada"], "a do último evento manda um aviso só", f"{r2} {t}")

        print("3.9 Post para aprovar pelo webhook")
        P_W = R.uid(0x920)
        R.PAGES[P_W] = TP.post(P_W, R.CL_A, "Post via webhook", "Para aprovar", data=R.utc(SEX.isoformat(), "10:00"))
        st, b = evento("page.properties_updated", P_W)
        st, c, _ = E.req("GET", "cron.php?job=avisos", headers=KEY)
        ok(c["jobs"]["avisos"].get("esperando") == 1 and titulos() == [], "cron durante a edição → espera", str(c["jobs"]["avisos"]))
        time.sleep(SETTLE + 0.3)
        st, c, _ = E.req("GET", "cron.php?job=avisos", headers=KEY)
        ok(titulos() == ["Tem post esperando sua aprovação"], "passou a espera: o cron (reserva) também manda, uma vez", str(c["jobs"]["avisos"]))
        st, r = get("depois", f"&id={P_W}&evento={b['evento']}")
        ok(titulos() == [], "…e a espera do webhook não repete")

        print("3.9 Arquivos")
        for nome in ("webhook.json", "webhook_pages.json"):
            txt = open(E.data(nome), encoding="utf-8").read()
            ok("Gravação" not in txt and "Post via" not in txt and "Rua Exemplo" not in txt, f"{nome}: sem texto de cliente")
        st, b, _ = E.req("GET", "webhook.php?acao=depois&id=x&evento=0", headers={"X-Cron-Key": "x" * 40})
        ok(st == 404, "?acao=depois sem a chave → 404", str(st))
    finally:
        E.close()
        fake.shutdown()
        shutil.rmtree(E.priv, ignore_errors=True)
    print(f"\n{'✓ Todos os testes do webhook passaram.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s).'}")
    return 1 if H.FALHAS else 0


def evento_t(E, page_id):
    """The time webhook.php recorded for the page's last event (what its 'after' step compares)."""
    return json.load(open(E.data("webhook_pages.json")))[page_id]


if __name__ == "__main__":
    sys.exit(main())
