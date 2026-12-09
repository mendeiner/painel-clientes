"""Step 3.9 (Notion webhook → alerts ~1 min after Bruno stops editing), WITHOUT Notion, a push service or a phone.

  python tools/test_webhook.py

PHP's built-in server + the fake Notion of test_requests.py + a fake push service. The webhook only records "Bruno is
editing page X"; the cron sends once the page had no event for the settle time (PAINEL_TEST_SETTLE=2 here, 60 s live).
Fake data only.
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
              env={"PAINEL_TEST_PUSH_ORIGIN": origin, "PAINEL_TEST_SETTLE": str(SETTLE)})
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

    def titulos(corpo=False):
        rec = list(TP.RECEBIDOS)
        TP.RECEBIDOS.clear()
        out = [x["payload"] for x in TP.node("check", stdin=json.dumps({"vapidPublic": vapid["public"], "phones": phones, "received": rec})) if x["ok"]]
        return out if corpo else [m["title"] for m in out]

    def cron():
        st, b, _ = E.req("GET", "cron.php?job=avisos", headers=KEY)
        return b["jobs"]["avisos"]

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

        print("3.9 Gravação marcada: webhook marca 'editando', o cron manda depois de 1 min sem edição")
        agora(f"{TER.isoformat()}T10:00:00")
        ck = E.login(R.TOK_A, "1357")
        st, b = E.post("push.php", {"action": "subscribe", "subscription": {"endpoint": origin + "/sub/w1",
                                    "keys": {"p256dh": phone["public"], "auth": phone["auth"]}}}, ck)
        ok(st == 200, "celular do A inscrito", str(st))
        cron()
        titulos()   # first look (baseline) + whatever the fixtures already owe
        R_W = R.uid(0x910)
        R.PAGES[R_W] = R.grav(R_W, R.CL_A, "Gravação via webhook", "Confirmada", R.utc(SEX.isoformat(), "09:30"), R.utc(SEX.isoformat(), "11:00"))
        t0 = time.time()
        st, b = evento("page.created", R_W)
        ok(st == 200 and b == {"ok": True} and time.time() - t0 < 1.5, "evento válido → 200 na hora, sem esperar no servidor", f"{b} {time.time() - t0:.1f}s")
        av = cron()
        ok(av.get("agendada") == 0 and av.get("esperando") == 1 and titulos() == [],
           "cron logo depois: a gravação ainda está sendo editada → espera (cache relido: ela já aparece)", str(av))
        time.sleep(SETTLE + 0.3)
        av = cron()
        t = titulos()
        ok(av.get("agendada") == 1 and t == ["Gravação marcada: Gravação via webhook"], "cron depois de 1 min sem edição → 'Gravação marcada'", f"{av} {t}")
        est = get("estado")[1]
        ok(est["ultimoEvento"]["type"] == "page.created" and set(est) == {"configurado", "janelaAberta", "ultimoEvento"},
           "estado: último evento (sem dados de cliente)", str(est))
        cron()
        ok(titulos() == [], "cron de novo → não repete")

        print("3.9 Várias edições seguidas: um aviso só, com o valor final")
        R_E = R.uid(0x911)
        R.PAGES[R_E] = R.grav(R_E, R.CL_A, "Gravação editada", "Confirmada", R.utc(SEX.isoformat(), "14:00"))
        evento("page.created", R_E)
        time.sleep(SETTLE * 0.6)
        R.PAGES[R_E]["properties"]["Data"]["date"] = {"start": R.utc(SEX.isoformat(), "15:00"), "end": None}
        evento("page.properties_updated", R_E)
        time.sleep(SETTLE * 0.6)
        av = cron()
        ok(av.get("esperando") == 1 and titulos() == [], "a 2ª edição reinicia a espera (1º evento já passou do tempo, o 2º não)", str(av))
        time.sleep(SETTLE * 0.5)
        cron()
        msgs = titulos(corpo=True)
        ok([m["title"] for m in msgs] == ["Gravação marcada: Gravação editada"] and "às 15:00" in msgs[0]["body"],
           "um aviso só, com a hora final (15:00)", str(msgs))

        print("3.9 Post para aprovar")
        P_W = R.uid(0x920)
        R.PAGES[P_W] = TP.post(P_W, R.CL_A, "Post via webhook", "Para aprovar", data=R.utc(SEX.isoformat(), "10:00"))
        evento("page.properties_updated", P_W)
        av = cron()
        ok(av.get("esperando") == 1 and titulos() == [], "cron durante a edição → espera", str(av))
        time.sleep(SETTLE + 0.3)
        cron()
        ok(titulos() == ["Tem post esperando sua aprovação"], "depois → enviado uma vez")

        print("3.9 Sem webhook o cron segue normal")
        R_S = R.uid(0x930)
        R.PAGES[R_S] = R.grav(R_S, R.CL_A, "Sem evento", "Confirmada", R.utc(SEX.isoformat(), "16:00"))
        for f in os.listdir(E.data("cache")):   # without an event, the cache (60 s) expires by itself
            os.remove(os.path.join(E.data("cache"), f))
        cron()
        ok(titulos() == ["Gravação marcada: Sem evento"], "gravação sem evento do Notion → o cron manda quando o cache vence (≤ 60 s)")

        print("3.9 Arquivos")
        for nome in ("webhook.json", "webhook_pages.json"):
            txt = open(E.data(nome), encoding="utf-8").read()
            ok("Gravação" not in txt and "Post via" not in txt and "Rua Exemplo" not in txt, f"{nome}: sem texto de cliente")
        st, b = get("depois", "&id=x&evento=0")
        ok(st == 404, "?acao=depois não existe mais → 404", str(st))
    finally:
        E.close()
        fake.shutdown()
        shutil.rmtree(E.priv, ignore_errors=True)
    print(f"\n{'✓ Todos os testes do webhook passaram.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s).'}")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
