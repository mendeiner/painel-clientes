#!/usr/bin/env python3
"""Steps 3.6 + 3.7: Bruno's "Pedidos" page (admin.php) and the push to his phone when a client asks for a recording.

  python tools/test_admin.py

Fake Notion (test_requests.py), fake push service, temp private folder. Nothing real is touched.
"""
import base64
import json
import os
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

CHECK = os.path.join(H.RAIZ, "tools", "webpush_check.mjs")
ADMIN_TOKEN = "AdminTesteToken0123456789abcdefghijklmnopq"   # 42 letters/digits, test only
ADMIN_PIN = "4321"
RECEBIDOS = []
RESPOSTAS = tempfile.mkdtemp(prefix="painel_adm_resp_")   # real PHP answers → scripts/check-contract.mjs --dir


def keep(name, obj):
    os.makedirs(os.path.join(RESPOSTAS, "admin"), exist_ok=True)
    json.dump(obj, open(os.path.join(RESPOSTAS, "admin", name), "w", encoding="utf-8"), ensure_ascii=False)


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
        self.send_response(201)
        self.send_header("Content-Length", "0")
        self.end_headers()


def main():
    phones = {p: node("keys") for p in ("/sub/bruno", "/sub/cliente")}
    vapid = node("vapid")
    fake = ThreadingHTTPServer(("127.0.0.1", 0), FakePush)
    threading.Thread(target=fake.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{fake.server_address[1]}"
    E = H.Env({}, env={"PAINEL_TEST_PUSH_ORIGIN": origin})
    VAPID = {"public": vapid["public"], "private": vapid["d"], "subject": "mailto:painel@teste.invalid"}
    ADMIN = {"admin": {"token": ADMIN_TOKEN, "pin": ADMIN_PIN}, "vapid": VAPID}

    def sub(path):
        return {"endpoint": origin + path, "keys": {"p256dh": phones[path]["public"], "auth": phones[path]["auth"]}}

    def recebidos():
        out = list(RECEBIDOS)
        RECEBIDOS.clear()
        return {x["path"]: x["payload"] for x in node("check", stdin=json.dumps(
            {"vapidPublic": vapid["public"], "phones": phones, "received": out})) if x["ok"]}

    def admin_login(token=ADMIN_TOKEN, pin=ADMIN_PIN, headers=None):
        st, b, h = E.req("POST", "admin.php", {"action": "login", "token": token, "pin": pin}, headers=E.BOA if headers is None else headers)
        return st, b, (h.get("Set-Cookie") or "").split(";")[0]

    def adm(corpo, ck):
        return E.post("admin.php", corpo, ck)

    def get(ck):
        st, b, _ = E.req("GET", "admin.php", cookie=ck)
        return st, b

    def texto(pid, prop):
        return "".join(x["plain_text"] for x in R.PAGES[pid]["properties"][prop]["rich_text"])

    try:
        ck_a = E.login(R.TOK_A, "1357")

        print("3.6 Sem 'admin' no secrets.json: desligado")
        st, b = get("")
        ok(st == 404, "GET admin.php → 404", str(st))
        st, b, _ = admin_login()
        ok(st == 404, "login → 404 (nada revela que existe)", str(st))

        print("3.6 Entrar")
        E.write_secrets(ADMIN)
        st, b = get("")
        ok(st == 401 and b.get("error") == "sem_sessao", "GET sem login → 401", f"{st} {b}")
        st, b, ck = admin_login(pin="0000")
        ok(st == 401 and b.get("error") == "pin_invalido" and b.get("triesLeft") == 4 and not ck, "PIN errado → 401, 4 tentativas", f"{st} {b}")
        st, b, ck = admin_login(token="OutroTokenQualquer0123456789abcdefghij")
        ok(st == 401 and b.get("error") == "pin_invalido", "token errado → o mesmo 401", f"{st} {b}")
        st, b, ck = admin_login(headers={"X-Painel": "1"})
        ok(st == 403, "sem Origin → 403", str(st))
        st, b, ck_adm = admin_login()
        ok(st == 200 and ck_adm.startswith("painel_a="), "token + PIN certos → cookie painel_a", f"{st} {b}")

        print("3.6 Separação cliente × Bruno")
        st, b = get(ck_a)
        ok(st == 401, "cookie de cliente não abre a página do Bruno", str(st))
        st, b, _ = E.req("GET", "week.php", cookie=ck_adm)
        ok(st == 401, "cookie do Bruno não abre o calendário de um cliente", str(st))
        st, b, _ = E.req("GET", "admin.php", cookie="painel_a=" + ck_a.split("=", 1)[1])
        ok(st == 401, "cookie de cliente renomeado para painel_a → 401 (assinatura diferente)", str(st))

        print("3.6 Lista de pedidos")
        R.PAGES[R.R_SOLIC]["properties"]["Pedido do cliente"] = R.rt(
            "Gravação pedida pelo cliente em 02/12/2026 às 09:00.\nO que gravar: vitrine\nDatas possíveis:\n"
            "• sexta, 18/12/2026 – tarde\n• segunda, 21/12/2026 – qualquer horário")
        st, b = get(ck_adm)
        keep("admin.json", b)
        lst = {r["id"]: r for r in b.get("requests", [])}
        pend = {k for k, p in R.PAGES.items() if p["parent"]["data_source_id"].replace("-", "") == R.DS["Gravações"]
                and not p.get("in_trash") and (p["properties"]["Status"]["select"] or {}).get("name") in ("Solicitada pelo cliente", "Pedido de remarcação")}
        ok(st == 200 and set(lst) == pend and R.R_SOLIC in lst and R.R_PEDIDO in lst, "todos os pedidos abertos, de todos os clientes, e só eles", f"{st} {set(lst) ^ pend}")
        s = lst.get(R.R_SOLIC, {})
        ok(s.get("kind") == "nova" and s.get("brand") == "Login A" and s.get("start") is None
           and s.get("options") == [{"date": "2026-12-18", "period": "tarde"}, {"date": "2026-12-21", "period": None}]
           and "vitrine" in (s.get("request") or "") and s.get("notionUrl", "").endswith(R.R_SOLIC), "pedido novo: marca, texto, datas lidas, link do Notion", json.dumps(s, ensure_ascii=False)[:300])
        p = lst.get(R.R_PEDIDO, {})
        ok(p.get("kind") == "remarcacao" and p.get("start", "").startswith(R.D_PEDIDO), "remarcação: com a data atual", json.dumps(p, ensure_ascii=False)[:200])
        ok(b.get("push") == {"enabled": True, "publicKey": vapid["public"]} and "expiresAt" in b, "push ligado + validade da sessão")

        print("3.6 Responder")
        n0 = len(R.WRITES)
        st, r = adm({"action": "confirmar", "id": R.R_SOLIC, "date": "2026-12-18", "time": "14:00", "minutes": 120, "address": "Rua Nova, 5"}, ck_adm)
        keep("confirmar.json", r)
        w = R.WRITES[n0:]
        props = w[-1][2]["properties"] if w else {}
        ok(st == 200 and r.get("result") == "ok" and len(w) == 1 and props.get("Status") == {"select": {"name": "Confirmada"}}
           and props.get("Data") == {"date": {"start": "2026-12-18T14:00:00-03:00", "end": "2026-12-18T16:00:00-03:00"}}
           and texto(R.R_SOLIC, "Endereço") == "Rua Nova, 5", "confirmar → Status Confirmada, Data 14:00–16:00 (São Paulo), endereço", f"{st} {r.get('result')} {props}")
        ok(R.R_SOLIC not in {x["id"] for x in r.get("requests", [])}, "a resposta já vem sem o pedido respondido")
        st, b, _ = E.req("GET", "requests.php", cookie=ck_a)
        ok(st == 200 and R.R_SOLIC not in {x["id"] for x in b.get("items", b if isinstance(b, list) else [])} and R.R_SOLIC not in json.dumps(b),
           "o cliente já não vê o pedido como 'aguardando confirmação'", json.dumps(b)[:200])
        n0 = len(R.WRITES)
        st, r = adm({"action": "confirmar", "id": R.R_SOLIC, "date": "2026-12-19"}, ck_adm)
        keep("ja-respondido.json", r)
        ok(st == 200 and r.get("result") == "ja_respondido" and len(R.WRITES) == n0, "responder de novo → já respondido, nada gravado", f"{r.get('result')}")

        n0 = len(R.WRITES)
        st, r = adm({"action": "recusar", "id": R.R_PEDIDO}, ck_adm)
        ok(st == 200 and r.get("result") == "ja_respondido" and len(R.WRITES) == n0, "recusar uma REMARCAÇÃO → não apaga (só pedidos novos)", f"{r}")
        st, r = adm({"action": "manter", "id": R.R_PEDIDO}, ck_adm)
        keep("manter.json", r)
        props = R.WRITES[-1][2].get("properties", {})
        ok(st == 200 and r.get("result") == "ok" and set(props) == {"Status"} and props["Status"] == {"select": {"name": "Confirmada"}},
           "manter a data → só Status = Confirmada (Data igual)", f"{r.get('result')} {props}")

        st, novo = E.post("requests.php", {"note": "Bastidores", "options": [{"date": "2026-12-28", "period": "manha"}]}, ck_a)
        nid = (novo.get("item") or {}).get("id")
        n0 = len(R.WRITES)
        st, r = adm({"action": "manter", "id": nid}, ck_adm)
        ok(st == 200 and r.get("result") == "ja_respondido" and len(R.WRITES) == n0, "manter num pedido NOVO → nada (não há data a manter)")
        st, r = adm({"action": "recusar", "id": nid}, ck_adm)
        keep("recusar.json", r)
        ok(st == 200 and r.get("result") == "ok" and R.PAGES[nid].get("in_trash") is True, "recusar pedido novo → página na lixeira do Notion", f"{r}")
        st, b, _ = E.req("GET", "requests.php", cookie=ck_a)
        ok(nid not in json.dumps(b), "o cliente já não vê o pedido recusado")

        print("3.6 Entradas inválidas")
        for nome, corpo, cod in [
            ("id malformado", {"action": "confirmar", "id": "x", "date": "2026-12-18"}, 400),
            ("data inválida", {"action": "confirmar", "id": R.R_CONF, "date": "2026-02-30"}, 422),
            ("hora inválida", {"action": "confirmar", "id": R.R_CONF, "date": "2026-12-18", "time": "25:00"}, 422),
            ("duração absurda", {"action": "confirmar", "id": R.R_CONF, "date": "2026-12-18", "time": "10:00", "minutes": 5000}, 422),
            ("ação desconhecida", {"action": "apagar_tudo", "id": R.R_CONF}, 400),
        ]:
            n0 = len(R.WRITES)
            st, r = adm(corpo, ck_adm)
            ok(st == cod and len(R.WRITES) == n0, f"{nome} → {cod}, nada gravado", f"{st} {r}")
        n0 = len(R.WRITES)
        st, r = adm({"action": "confirmar", "id": R.R_CONF, "date": "2026-12-18"}, ck_adm)
        ok(r.get("result") == "ja_respondido" and len(R.WRITES) == n0, "gravação que não é pedido (Confirmada) → já respondido, nada gravado")
        st, r = adm({"action": "confirmar", "id": R.uid(0x999), "date": "2026-12-18"}, ck_adm)
        ok(r.get("result") == "ja_respondido", "id que não existe → já respondido")

        print("3.7 Aviso no celular do Bruno")
        st, r = adm({"action": "push_subscribe", "subscription": sub("/sub/bruno")}, ck_adm)
        ok(st == 200 and r == {"ok": True}, "ativar avisos no celular do Bruno", f"{st} {r}")
        st, r = E.post("push.php", {"action": "subscribe", "subscription": sub("/sub/cliente")}, ck_a)
        ok(st == 200, "o cliente ativa os avisos dele")
        recebidos()
        st, r = adm({"action": "push_test"}, ck_adm)
        got = recebidos()
        ok(st == 200 and r == {"sent": 1} and list(got) == ["/sub/bruno"] and got["/sub/bruno"]["url"] == "/painel/admin",
           "teste → só o celular do Bruno, abre /painel/admin", f"{r} {list(got)}")
        st, novo = E.post("requests.php", {"note": "Vídeo da loja", "options": [{"date": "2026-12-29", "period": "tarde"}]}, ck_a)
        got = recebidos()
        pb = got.get("/sub/bruno", {})
        ok(st == 200 and pb.get("title") == "Pedido de gravação: Login A" and "29/12 (tarde)" in pb.get("body", "") and "/sub/cliente" not in got,
           "pedido de gravação → aviso no celular do Bruno (marca + datas), nada no do cliente", f"{st} {got}")
        ok("Vídeo da loja" not in json.dumps(got, ensure_ascii=False), "o aviso não leva o texto do cliente (só marca e datas)")
        R.PAGES[R.R_ACONF]["properties"]["Status"] = R.sel("A confirmar")
        st, r = E.post("reschedule.php", {"id": R.R_ACONF, "reason": "Viagem", "options": [{"date": "2026-12-30", "period": "noite"}]}, ck_a)
        got = recebidos()
        pb = got.get("/sub/bruno", {})
        ok(st == 200 and r.get("result") == "ok" and pb.get("title", "").startswith("Remarcação pedida:") and "30/12 (noite)" in pb.get("body", ""),
           "remarcação → aviso no celular do Bruno", f"{st} {r.get('result')} {got}")
        st, b, _ = E.req("GET", "cron.php?job=avisos", headers={"X-Cron-Key": "c" * 40})
        E.write_secrets({**ADMIN, "cron_key": "c" * 40})
        st, b, _ = E.req("GET", "cron.php?job=avisos", headers={"X-Cron-Key": "c" * 40})
        ok(st == 200 and b.get("ok") is True, "o cron de avisos aos clientes ignora o celular do Bruno (sem erro)", f"{st} {b}")
        st, r = adm({"action": "push_unsubscribe", "endpoint": origin + "/sub/bruno"}, ck_adm)
        recebidos()
        E.post("requests.php", {"note": "x", "options": [{"date": "2026-12-31"}]}, ck_a)
        ok("/sub/bruno" not in recebidos(), "desativou → nenhum aviso de pedido")

        print("3.6 Sessão")
        E.write_secrets({**ADMIN, "admin": {"token": ADMIN_TOKEN, "pin": "9999"}})
        st, b = get(ck_adm)
        ok(st == 401, "PIN trocado no secrets.json → a sessão do Bruno cai", str(st))
        E.write_secrets(ADMIN)
        st, b, ck_adm = admin_login()
        st, r, h = E.req("POST", "admin.php", {"action": "logout"}, cookie=ck_adm, headers=E.BOA)
        ok(st == 200 and "painel_a=;" in (h.get("Set-Cookie") or "").replace("painel_a=deleted;", "painel_a=;"), "sair → apaga o cookie", h.get("Set-Cookie"))
        for _ in range(4):
            admin_login(pin="1111")
        st, b, _ = admin_login(pin="1111")
        ok(st == 429, "5 PINs errados → bloqueado 15 min", str(st))
        st, b, _ = admin_login()
        ok(st == 429, "bloqueado mesmo com o PIN certo", str(st))

        print("Logs")
        audit = open(E.data("audit.log"), encoding="utf-8").read()
        ok("admin_confirmar" in audit and "admin_recusar" in audit and "Rua Nova" not in audit and "vitrine" not in audit and ADMIN_TOKEN not in audit,
           "audit.log: ações do Bruno com ids, sem texto e sem o token")
        log = open(E.data("painel.log"), encoding="utf-8").read() if os.path.exists(E.data("painel.log")) else ""
        ok(ADMIN_TOKEN not in log, "painel.log sem o token do Bruno")
    finally:
        E.close()
        fake.shutdown()
    print("Contrato (respostas reais do PHP)")
    r = subprocess.run(["node", os.path.join("scripts", "check-contract.mjs"), f"--dir={RESPOSTAS}"], cwd=H.RAIZ,
                       capture_output=True, text=True, encoding="utf-8")
    files = sorted(os.listdir(os.path.join(RESPOSTAS, "admin"))) if os.path.isdir(os.path.join(RESPOSTAS, "admin")) else []
    ok(r.returncode == 0 and len(files) == 5, f"check-contract --dir ({len(files)} respostas): " + (r.stdout.strip().splitlines() or ["?"])[-1])
    if r.returncode:
        print(r.stdout, r.stderr)
    shutil.rmtree(RESPOSTAS, ignore_errors=True)
    print(f"\n{'✓ Todos os testes do Bruno (pedidos + avisos) passaram.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s).'}")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
