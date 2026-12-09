"""Steps 3.3 (web push) + 3.4 (push rules), end to end, WITHOUT any real push service or phone.

  python tools/test_push.py

PHP's built-in server + tools/write_router.php + the fake Notion of test_requests.py + a fake push service (Python) that
records every push. The phones' side is tools/webpush_check.mjs (Node's own crypto): it decrypts each push (RFC 8291)
and checks the VAPID signature (RFC 8292), so the PHP code is checked by an independent implementation.
"Now" is set through <private>/now.txt (PHP's built-in server only). Fake data only.
"""
import base64
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402
from test_approve import post  # noqa: E402

CRON_KEY = "c" * 40
CHECK = os.path.join(H.RAIZ, "tools", "webpush_check.mjs")
RECEBIDOS = []
FALHAR = []


def node(*args, stdin=None):
    r = subprocess.run(["node", CHECK, *args], input=stdin, capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(r.stdout)


class FakePush(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        n = int(self.headers.get("Content-Length") or 0)
        RECEBIDOS.append({"path": self.path, "headers": {k.lower(): v for k, v in self.headers.items()},
                          "body": base64.b64encode(self.rfile.read(n)).decode()})
        code = 410 if self.path.startswith("/gone") else 500 if FALHAR else 201
        self.send_response(code)
        self.send_header("Content-Length", "0")
        self.end_headers()


# Monday 09:00 of next week (São Paulo): the rules depend on the day and the hour
SP = datetime.timezone(datetime.timedelta(hours=-3))
HOJE_REAL = datetime.datetime.now(SP).date()
SEG = HOJE_REAL + datetime.timedelta(days=7 - HOJE_REAL.weekday())
TER, QUA = SEG + datetime.timedelta(days=1), SEG + datetime.timedelta(days=2)
P_AP, P_AP_RESP, P_AP_PASSADO, P_B = (R.uid(0x800 + i) for i in range(4))
R_2D = R.uid(0x810)
R.PAGES[P_AP] = post(P_AP, R.CL_A, "Reel da coleção", "Para aprovar", data=R.utc(TER.isoformat(), "10:00"))
R.PAGES[P_AP_RESP] = post(P_AP_RESP, R.CL_A2, "Já respondido", "Para aprovar", "Aprovado", data=R.utc(TER.isoformat(), "11:00"))
R.PAGES[P_AP_PASSADO] = post(P_AP_PASSADO, R.CL_A, "Post da semana passada", "Para aprovar", data=R.utc((SEG - datetime.timedelta(days=3)).isoformat(), "10:00"))
R.PAGES[P_B] = post(P_B, R.CL_B, "Post do B", "Para aprovar", data=R.utc(TER.isoformat(), "10:00"))
R.PAGES[R_2D] = R.grav(R_2D, R.CL_A, "Gravação na loja", "Confirmada", R.utc(QUA.isoformat(), "14:00"), R.utc(QUA.isoformat(), "16:00"))
R.PAGES[R_2D]["properties"]["Checklist"] = R.rt("Separar os looks")


def ddmm(d):
    return d.strftime("%d/%m")


def main():
    phones = {f"/sub/{n}": node("keys") for n in ("a1", "a2", "b1")}
    phones["/gone/a3"] = node("keys")
    vapid = node("vapid")
    fake = ThreadingHTTPServer(("127.0.0.1", 0), FakePush)
    threading.Thread(target=fake.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{fake.server_address[1]}"
    respostas = tempfile.mkdtemp(prefix="painel_push_resp_")
    E = H.Env({"cron_key": CRON_KEY}, env={"PAINEL_TEST_PUSH_ORIGIN": origin})
    VAPID = {"vapid": {"public": vapid["public"], "private": vapid["d"], "subject": "mailto:painel@teste.invalid"}, "cron_key": CRON_KEY}

    def sub(path):
        return {"endpoint": origin + path, "keys": {"p256dh": phones[path]["public"], "auth": phones[path]["auth"]}}

    def guardar(nome, corpo):
        p = os.path.join(respostas, *nome.split("/"))
        os.makedirs(os.path.dirname(p), exist_ok=True)
        json.dump(corpo, open(p, "w", encoding="utf-8"), ensure_ascii=False)

    def recebidos():
        out = list(RECEBIDOS)
        RECEBIDOS.clear()
        return out

    def abrir(lst):
        return node("check", stdin=json.dumps({"vapidPublic": vapid["public"], "phones": phones, "received": lst}))

    def cron():
        st, b, _ = E.req("GET", "cron.php?job=avisos", headers={"X-Cron-Key": CRON_KEY})
        return st, b

    def agora(dt):
        open(os.path.join(E.priv, "now.txt"), "w").write(dt)
        cache = E.data("cache")
        for f in os.listdir(cache) if os.path.isdir(cache) else []:
            os.remove(os.path.join(cache, f))

    try:
        ck_a, ck_b, ck_c = E.login(R.TOK_A, "1357"), E.login(R.TOK_B, "2468"), E.login(R.TOK_C, "3579")

        print("3.3 Sem chaves VAPID: desligado")
        st, b, _ = E.req("GET", "push.php", cookie=ck_a)
        guardar("push/off.json", b)
        ok(st == 200 and b == {"enabled": False, "publicKey": None}, "GET → enabled false", f"{st} {b}")
        st, b = E.post("push.php", {"action": "subscribe", "subscription": sub("/sub/a1")}, ck_a)
        ok(st == 404, "POST subscribe → 404", str(st))
        st, b = cron()
        ok(st == 200 and b["jobs"].get("avisos") == "desligado", "cron avisos → desligado", str(b))

        print("3.3 Ativar avisos")
        E.write_secrets(VAPID)
        st, b, _ = E.req("GET", "push.php")
        ok(st == 401, "GET sem sessão → 401", str(st))
        st, b, _ = E.req("GET", "push.php", cookie=ck_a)
        guardar("push/status.json", b)
        ok(st == 200 and b == {"enabled": True, "publicKey": vapid["public"]}, "GET → enabled + a chave pública VAPID", f"{st}")
        ruins = [
            ("endpoint em outro site", {**sub("/sub/a1"), "endpoint": "https://evil.example/push/x"}),
            ("endpoint http em outra porta", {**sub("/sub/a1"), "endpoint": "http://127.0.0.1:1/sub/a1"}),
            ("p256dh que não é ponto P-256", {**sub("/sub/a1"), "keys": {"p256dh": "AAAA", "auth": phones["/sub/a1"]["auth"]}}),
            ("auth com tamanho errado", {**sub("/sub/a1"), "keys": {"p256dh": phones["/sub/a1"]["public"], "auth": "AAAA"}}),
            ("sem keys", {"endpoint": origin + "/sub/a1"}),
        ]
        for nome, s in ruins:
            st, b = E.post("push.php", {"action": "subscribe", "subscription": s}, ck_c)
            ok(st == 400, f"{nome} → 400 (nada guardado)", str(st))
        st, b, _ = E.req("POST", "push.php", {"action": "subscribe", "subscription": sub("/sub/a1")}, cookie=ck_a, headers={"X-Painel": "1"})
        ok(st == 403, "sem Origin → 403", str(st))
        for path, ck in (("/sub/a1", ck_a), ("/sub/a2", ck_a), ("/gone/a3", ck_a), ("/sub/b1", ck_b), ("/sub/a1", ck_a)):
            st, b = E.post("push.php", {"action": "subscribe", "subscription": sub(path)}, ck)
            ok(st == 200 and b == {"ok": True}, f"inscrever {path} → ok", f"{st} {b}")
        guardar("push/subscribe.json", b)
        subs_a = json.load(open(E.data("push", R.CL_A + ".json")))
        ok(len(subs_a) == 3, "o mesmo aparelho inscrito 2× conta 1 vez (A tem 3)", str(len(subs_a)))

        print("3.3 Aviso de teste (cifrado e assinado)")
        st, b = E.post("push.php", {"action": "test"}, ck_a)
        guardar("push/test.json", b)
        rec = recebidos()
        ok(st == 200 and b == {"sent": 2}, "teste → sent 2 (o 3º aparelho saiu)", f"{st} {b}")
        ok(sorted(r["path"] for r in rec) == ["/gone/a3", "/sub/a1", "/sub/a2"], "só os aparelhos do A receberam", str([r["path"] for r in rec]))
        abertos = {x["path"]: x for x in abrir([r for r in rec if r["path"].startswith("/sub/")])}
        for p in ("/sub/a1", "/sub/a2"):
            x = abertos.get(p, {})
            ok(x.get("ok") and x["payload"]["title"] == "Avisos ativados", f"{p}: decifra (RFC 8291) e o título confere", x.get("error", ""))
            ok(x.get("aud") == origin and x.get("sub") == "mailto:painel@teste.invalid"
               and 0 < x.get("exp", 0) - datetime.datetime.now().timestamp() <= 86400, f"{p}: JWT VAPID válido (aud, sub, exp ≤ 24 h)")
        h = rec[0]["headers"]
        ok(h.get("content-encoding") == "aes128gcm" and h.get("ttl") == "86400" and h.get("content-type") == "application/octet-stream",
           "cabeçalhos: aes128gcm, TTL, octet-stream")
        subs_a = json.load(open(E.data("push", R.CL_A + ".json")))
        ok(sorted(s["endpoint"] for s in subs_a) == [origin + "/sub/a1", origin + "/sub/a2"], "inscrição expirada (410) removida sozinha")
        st, b = E.post("push.php", {"action": "unsubscribe", "endpoint": origin + "/sub/a2"}, ck_a)
        guardar("push/unsubscribe.json", b)
        st, b = E.post("push.php", {"action": "test"}, ck_a)
        ok(b == {"sent": 1} and [r["path"] for r in recebidos()] == ["/sub/a1"], "desativar num aparelho → só o outro recebe", str(b))
        for i in range(12):
            E.post("push.php", {"action": "subscribe", "subscription": {**sub("/sub/b1"), "endpoint": f"{origin}/sub/c{i}"}}, ck_c)
        subs_c = json.load(open(E.data("push", R.CL_C + ".json")))
        ok(len(subs_c) == 10 and subs_c[-1]["endpoint"].endswith("/sub/c11"), "no máximo 10 aparelhos por login (sai o mais antigo)", str(len(subs_c)))
        os.remove(E.data("push", R.CL_C + ".json"))
        st, b = E.post("push.php", {"action": "nada"}, ck_a)
        ok(st == 400, "ação desconhecida → 400", str(st))
        ok_c, saida = H.contract(respostas)
        ok(ok_c, "respostas de push.php batem com o contrato", saida)

        print("3.4 Regras (cron avisos)")
        agora(f"{SEG.isoformat()}T07:30:00")
        st, b = cron()
        ok(st == 200 and b["jobs"]["avisos"].get("silencio") is True and recebidos() == [], "segunda 07:30 → silêncio (nada antes das 08:00)", str(b))
        agora(f"{SEG.isoformat()}T09:00:00")
        st, b = cron()
        av = b["jobs"].get("avisos", {})
        rec = recebidos()
        ok(st == 200 and av.get("aprovar") == 2 and av.get("lembrete") == 1 and av.get("semana") == 2,
           "segunda 09:00 → aprovação (A e B), lembrete (A), resumo da semana (A e B)", str(av))
        ok({r["path"] for r in rec} == {"/sub/a1", "/sub/b1"}, "A e B recebem só nos próprios aparelhos", str({r["path"] for r in rec}))
        msgs_a = [x["payload"] for x in abrir([r for r in rec if r["path"] == "/sub/a1"]) if x["ok"]]
        msgs_b = [x["payload"] for x in abrir([r for r in rec if r["path"] == "/sub/b1"]) if x["ok"]]
        titulos_a = {m["title"]: m for m in msgs_a}
        ap = titulos_a.get("Tem post esperando sua aprovação", {})
        ok(ap.get("body") == f"Reel da coleção · ter {ddmm(TER)} às 10:00" and ap.get("url") == f"/painel/post/{P_AP}",
           "aprovar: título, post + dia e link para o post", str(ap))
        lb = titulos_a.get("Gravação em 2 dias: Gravação na loja", {})
        ok(lb.get("body") == f"qua {ddmm(QUA)} às 14:00 · Rua Exemplo, 1 · veja o checklist" and lb.get("url") == f"/painel/gravacao/{R_2D}",
           "lembrete: hora, endereço e 'veja o checklist'", str(lb))
        sm = titulos_a.get("Sua semana", {})
        ok(re.fullmatch(r"\d+ posts? e \d+ grava(ção|ções) até domingo\.", sm.get("body", "")) is not None and sm.get("url") == "/painel/semana",
           "resumo da semana: 'N posts e M gravações até domingo.'", str(sm))
        ok(len(msgs_a) == 3, "A recebeu exatamente 3 (nada do post já respondido nem do post passado)", str([m["title"] for m in msgs_a]))
        aprov_b = [m for m in msgs_b if m["title"] == "Tem post esperando sua aprovação"]
        ok(sorted(m["title"] for m in msgs_b) == ["Sua semana", "Tem post esperando sua aprovação"]
           and len(aprov_b) == 1 and aprov_b[0]["body"].startswith("Post do B"), "B recebeu o post dele e o resumo dele (nada do A)", str(msgs_b))
        st, b = cron()
        ok(b["jobs"]["avisos"].get("enviados") == 0 and recebidos() == [], "rodar de novo → nada repetido (cada aviso uma vez só)", str(b))

        print("3.4 Mudanças que pedem aviso novo")
        props = R.PAGES[P_AP]["properties"]
        props["Aprovação"] = R.sel("Pendente")
        props["Respondido em"] = {"type": "date", "date": {"start": f"{SEG.isoformat()}T12:00:00.000Z"}}
        R.PAGES[R_2D]["properties"]["Data"]["date"] = {"start": R.utc(QUA.isoformat(), "16:00"), "end": None}
        agora(f"{SEG.isoformat()}T10:00:00")
        st, b = cron()
        av = b["jobs"]["avisos"]
        ok(av.get("aprovar") == 1 and av.get("lembrete") == 1 and av.get("semana") == 0, "Bruno pede de novo + muda a hora → avisa de novo (resumo não)", str(av))
        recebidos()

        print("3.4 Falha no envio: tenta de novo no próximo cron")
        P_NOVO = R.uid(0x820)
        R.PAGES[P_NOVO] = post(P_NOVO, R.CL_A, "Post novo", "Para aprovar", data=R.utc(TER.isoformat(), "15:00"))
        FALHAR.append(1)
        agora(f"{SEG.isoformat()}T10:15:00")
        st, b = cron()
        ok(b["jobs"]["avisos"].get("aprovar") == 0 and len(recebidos()) >= 1, "serviço de push com erro → não conta como enviado", str(b["jobs"]["avisos"]))
        FALHAR.clear()
        agora(f"{SEG.isoformat()}T10:30:00")
        st, b = cron()
        ok(b["jobs"]["avisos"].get("aprovar") == 1 and [r["path"] for r in recebidos()] == ["/sub/a1"], "no cron seguinte → enviado", str(b["jobs"]["avisos"]))
        agora(f"{SEG.isoformat()}T21:30:00")
        R.PAGES[R.uid(0x821)] = post(R.uid(0x821), R.CL_A, "Post da noite", "Para aprovar", data=R.utc(TER.isoformat(), "18:00"))
        st, b = cron()
        ok(b["jobs"]["avisos"].get("silencio") is True and recebidos() == [], "21:30 → silêncio", str(b["jobs"]["avisos"]))
        sent = open(E.data("sent.json"), encoding="utf-8").read()
        ok("Reel da coleção" not in sent and "Rua Exemplo" not in sent, "sent.json só guarda chaves (ids e datas), nenhum texto")
    finally:
        E.close()
        fake.shutdown()
        shutil.rmtree(E.priv, ignore_errors=True)
        shutil.rmtree(respostas, ignore_errors=True)
    print(f"\n{'✓ Todos os testes de push passaram.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s).'}")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
