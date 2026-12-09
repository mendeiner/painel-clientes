"""Step 3.5 (recordings → Bruno's Google Calendar), end to end, WITHOUT Google.

  python tools/test_gcal.py

PHP's built-in server + tools/write_router.php + the fake Notion of test_requests.py + a fake Google (token endpoint and
Calendar API v3, in memory). The service account's RSA key is a throwaway made with Git's openssl; the JWT the PHP signs
is checked with Node's crypto. Fake data only.
"""
import datetime
import json
import os
import shutil
import subprocess
import sys
import tempfile
import threading
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402
from fake_smtp import openssl_exe  # noqa: E402

CRON_KEY = "g" * 40
CAL = "bruno-teste@group.calendar.google.com"
TOKENS, EVENTS, CALLS = [], {}, []


class FakeGoogle(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, obj=None):
        b = json.dumps(obj or {}).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def body(self):
        return self.rfile.read(int(self.headers.get("Content-Length") or 0))

    def auth_ok(self):
        return self.headers.get("Authorization") == "Bearer token-falso-1"

    def ev_path(self):
        p = urllib.parse.unquote(self.path)
        pre = f"/calendar/v3/calendars/{CAL}/events"
        if not p.startswith(pre):
            return None, None
        rest = p[len(pre):].strip("/")
        return True, rest or None

    def do_POST(self):
        if self.path == "/token":
            form = urllib.parse.parse_qs(self.body().decode())
            TOKENS.append(form)
            return self.send(200, {"access_token": "token-falso-1", "expires_in": 3600, "token_type": "Bearer"})
        okp, eid = self.ev_path()
        if not okp or eid or not self.auth_ok():
            return self.send(403 if okp else 404)
        ev = json.loads(self.body())
        CALLS.append(("POST", ev.get("id")))
        if ev["id"] in EVENTS:
            return self.send(409, {"error": {"code": 409, "message": "The requested identifier already exists."}})
        EVENTS[ev["id"]] = ev
        return self.send(200, ev)

    def do_PATCH(self):
        okp, eid = self.ev_path()
        if not okp or not eid or not self.auth_ok():
            return self.send(404)
        CALLS.append(("PATCH", eid))
        if eid not in EVENTS:
            return self.send(404, {"error": {"code": 404, "message": "Not Found"}})
        return self._patch(eid)

    def _patch(self, eid):
        EVENTS[eid].update(json.loads(self.body()))
        return self.send(200, EVENTS[eid])

    def do_PUT(self):
        okp, eid = self.ev_path()
        CALLS.append(("PUT", eid))
        EVENTS[eid] = {**json.loads(self.body()), "id": eid}
        return self.send(200, EVENTS[eid])

    def do_DELETE(self):
        okp, eid = self.ev_path()
        if not okp or not eid or not self.auth_ok():
            return self.send(404)
        CALLS.append(("DELETE", eid))
        if eid not in EVENTS:
            return self.send(410)
        del EVENTS[eid]
        self.send_response(204)
        self.end_headers()


SP = datetime.timezone(datetime.timedelta(hours=-3))
HOJE = datetime.datetime.now(SP).date()


def dia(n):
    return (HOJE + datetime.timedelta(days=n)).isoformat()


def eid(i):
    return "painel" + i


def main():
    tmp = tempfile.mkdtemp(prefix="painel_gcal_")
    key, pub = os.path.join(tmp, "sa.pem"), os.path.join(tmp, "sa_pub.pem")
    subprocess.run([openssl_exe(), "genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", key], check=True, capture_output=True)
    subprocess.run([openssl_exe(), "pkey", "-in", key, "-pubout", "-out", pub], check=True, capture_output=True)
    fake = ThreadingHTTPServer(("127.0.0.1", 0), FakeGoogle)
    threading.Thread(target=fake.serve_forever, daemon=True).start()
    google = {"client_email": "painel@teste-projeto.iam.gserviceaccount.com", "private_key": open(key).read(), "calendar_id": CAL}
    E = H.Env({"cron_key": CRON_KEY}, env={"PAINEL_TEST_GOOGLE": f"http://127.0.0.1:{fake.server_address[1]}"})
    EVENTS["outro-evento-do-bruno"] = {"id": "outro-evento-do-bruno", "summary": "Dentista"}

    def cron():
        st, b, _ = E.req("GET", "cron.php?job=agenda", headers={"X-Cron-Key": CRON_KEY})
        return st, b.get("jobs", {}).get("agenda")

    def notion_id(i):
        v = R.PAGES[i]["properties"]["Google Event ID"]["rich_text"]
        return "".join(x["plain_text"] for x in v)

    datadas = [k for k, p in R.PAGES.items() if p["parent"]["data_source_id"].replace("-", "") == R.DS["Gravações"]
               and not p.get("in_trash") and p["properties"]["Data"]["date"]]
    sem_data = [k for k, p in R.PAGES.items() if p["parent"]["data_source_id"].replace("-", "") == R.DS["Gravações"]
                and not p["properties"]["Data"]["date"]]
    try:
        print("3.5 Desligado sem configuração")
        st, a = cron()
        ok(st == 200 and a == "desligado", "sem 'google' no secrets.json → agenda desligado", f"{st} {a}")

        E.write_secrets({"cron_key": CRON_KEY, "google": google})
        print("3.5 1ª sincronização")
        st, a = cron()
        ok(st == 200 and a == {"criados": len(datadas), "atualizados": 0, "removidos": 0, "iguais": 0},
           f"cria 1 evento por gravação com data ({len(datadas)}), de todos os clientes", f"{st} {a}")
        ok(all(eid(i) in EVENTS for i in datadas) and not any(eid(i) in EVENTS for i in sem_data),
           "pedidos sem data não viram evento")
        ok(all(notion_id(i) == eid(i) for i in datadas), "'Google Event ID' gravado de volta no Notion")
        ok("outro-evento-do-bruno" in EVENTS, "o resto da agenda do Bruno não é tocado")
        ev = EVENTS[eid(R.R_CONF)]
        ok(ev["summary"] == "Login A · Gravação da coleção", "título: '<marca> · <gravação>'", ev["summary"])
        ok(ev["start"] == {"dateTime": f"{dia(10)}T14:00:00-03:00", "timeZone": "America/Sao_Paulo"}
           and ev["end"]["dateTime"] == f"{dia(10)}T17:00:00-03:00", "hora certa (São Paulo)", json.dumps(ev["start"]))
        ok(ev["location"] == "Rua Exemplo, 1" and f"https://www.notion.so/{R.R_CONF}" in ev["description"]
           and "Status: Confirmada" in ev["description"], "local, status e link do Notion na descrição")
        ev = EVENTS[eid(R.R_ACONF)]
        ok(ev["start"] == {"date": dia(12)} and ev["end"] == {"date": dia(13)} and ev["summary"].endswith("(a confirmar)"),
           "dia inteiro: fim no dia seguinte (o Google conta o fim exclusivo) + '(a confirmar)'", json.dumps(ev))
        ok(EVENTS[eid(R.R_PEDIDO)]["summary"].endswith("(remarcação pedida)"), "'(remarcação pedida)' no título")
        ok(len(TOKENS) == 1 and TOKENS[0]["grant_type"] == ["urn:ietf:params:oauth:grant-type:jwt-bearer"], "1 token pedido (JWT bearer)")
        jwt = TOKENS[0]["assertion"][0]
        check = subprocess.run(["node", "-e", """
const c = require('crypto'); const [h, p, s] = process.argv[1].split('.');
const okSig = c.verify('RSA-SHA256', Buffer.from(h + '.' + p), require('fs').readFileSync(process.argv[2]), Buffer.from(s, 'base64url'));
console.log(JSON.stringify({ okSig, head: JSON.parse(Buffer.from(h, 'base64url')), claims: JSON.parse(Buffer.from(p, 'base64url')) }))
""", jwt, pub], capture_output=True, text=True, check=True)
        j = json.loads(check.stdout)
        ok(j["okSig"] and j["head"]["alg"] == "RS256", "JWT assinado com a chave da conta de serviço (RS256 confere)")
        ok(j["claims"]["iss"] == google["client_email"] and j["claims"]["scope"] == "https://www.googleapis.com/auth/calendar.events"
           and j["claims"]["aud"] == "https://oauth2.googleapis.com/token" and j["claims"]["exp"] - j["claims"]["iat"] == 3600,
           "JWT: iss, escopo só de eventos, aud, 1 h")

        print("3.5 Sem mudanças → nada a fazer")
        CALLS.clear()
        st, a = cron()
        ok(a == {"criados": 0, "atualizados": 0, "removidos": 0, "iguais": len(datadas)} and CALLS == [] and len(TOKENS) == 1,
           "2ª rodada: nenhuma chamada ao Google, token reaproveitado", f"{a} {CALLS}")

        print("3.5 Mudanças no Notion")
        R.PAGES[R.R_CONF]["properties"]["Data"]["date"] = {"start": R.utc(dia(11), "09:00"), "end": R.utc(dia(11), "12:00")}
        R.PAGES[R.R_B]["properties"]["Endereço"] = R.rt("Av. Nova, 99")
        st, a = cron()
        ok(a.get("atualizados") == 2 and a.get("criados") == 0, "mudou a hora de uma e o endereço de outra → 2 atualizadas", str(a))
        ok(EVENTS[eid(R.R_CONF)]["start"]["dateTime"] == f"{dia(11)}T09:00:00-03:00", "nova hora no Google")
        ok(EVENTS[eid(R.R_B)]["location"] == "Av. Nova, 99", "novo endereço no Google")
        R.PAGES[R.R_C]["in_trash"] = True
        R.PAGES[R.R_ACONF]["properties"]["Data"]["date"] = None
        st, a = cron()
        ok(a.get("removidos") == 2 and eid(R.R_C) not in EVENTS and eid(R.R_ACONF) not in EVENTS,
           "gravação na lixeira + gravação sem data → eventos apagados", str(a))
        ok(notion_id(R.R_ACONF) == "", "'Google Event ID' limpo no Notion quando a data some")
        ok("outro-evento-do-bruno" in EVENTS, "o evento do Bruno continua lá")

        print("3.5 Bruno apagou o evento no Google")
        del EVENTS[eid(R.R_B)]
        R.PAGES[R.R_B]["properties"]["Endereço"] = R.rt("Av. Nova, 100")
        CALLS.clear()
        st, a = cron()
        ok(a.get("criados") == 1 and eid(R.R_B) in EVENTS and ("PATCH", eid(R.R_B)) in CALLS and ("POST", eid(R.R_B)) in CALLS,
           "atualizar dá 404 → cria de novo com o mesmo id", f"{a} {CALLS}")

        print("3.5 Queda no meio: nunca duplica")
        state_file = E.data("gcal_state.json")
        os.remove(state_file)
        for i in datadas:
            if i in R.PAGES and R.PAGES[i]["properties"]["Google Event ID"]["rich_text"]:
                R.PAGES[i]["properties"]["Google Event ID"] = R.rt("")
        antes = set(EVENTS)
        st, a = cron()
        ok(set(EVENTS) == antes and a.get("criados") == 0, "sem o estado local e sem o id no Notion → atualiza os mesmos eventos (id fixo), nenhum duplicado", f"{a}")
        ok(all(eid(i) in EVENTS for i in datadas if not R.PAGES[i].get("in_trash") and R.PAGES[i]["properties"]["Data"]["date"]),
           "todos os eventos certos continuam lá")
    finally:
        E.close()
        fake.shutdown()
        shutil.rmtree(E.priv, ignore_errors=True)
        shutil.rmtree(tmp, ignore_errors=True)
    print(f"\n{'✓ Todos os testes da agenda passaram.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s).'}")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
