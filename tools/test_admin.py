#!/usr/bin/env python3
"""Steps 3.6 + 3.7: Bruno's "Pedidos" page (admin.php) and the push to his phone when a client asks for a recording.

  python tools/test_admin.py

Fake Notion (test_requests.py), fake push service, temp private folder. Nothing real is touched.
"""
import base64
import datetime
import glob
import time
import json
import os
import pathlib
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import threading
import urllib.error
import urllib.request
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

        st, novo = E.post("requests.php", {"note": "Bastidores", "options": [{"date": R.dia(6), "period": "manha"}]}, ck_a)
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
        st, novo = E.post("requests.php", {"note": "Vídeo da loja", "options": [{"date": R.dia(7), "period": "tarde"}]}, ck_a)
        got = recebidos()
        pb = got.get("/sub/bruno", {})
        ok(st == 200 and pb.get("title") == "Pedido de gravação: Login A" and f"{R.ddmm(R.dia(7))} (tarde)" in pb.get("body", "") and "/sub/cliente" not in got,
           "pedido de gravação → aviso no celular do Bruno (marca + datas), nada no do cliente", f"{st} {got}")
        ok("Vídeo da loja" not in json.dumps(got, ensure_ascii=False), "o aviso não leva o texto do cliente (só marca e datas)")
        R.PAGES[R.R_ACONF]["properties"]["Status"] = R.sel("A confirmar")
        st, r = E.post("reschedule.php", {"id": R.R_ACONF, "reason": "Viagem", "options": [{"date": R.dia(8), "period": "noite"}]}, ck_a)
        got = recebidos()
        pb = got.get("/sub/bruno", {})
        ok(st == 200 and r.get("result") == "ok" and pb.get("title", "").startswith("Remarcação pedida:") and f"{R.ddmm(R.dia(8))} (noite)" in pb.get("body", ""),
           "remarcação → aviso no celular do Bruno", f"{st} {r.get('result')} {got}")
        st, b, _ = E.req("GET", "cron.php?job=avisos", headers={"X-Cron-Key": "c" * 40})
        E.write_secrets({**ADMIN, "cron_key": "c" * 40})
        st, b, _ = E.req("GET", "cron.php?job=avisos", headers={"X-Cron-Key": "c" * 40})
        ok(st == 200 and b.get("ok") is True, "o cron de avisos aos clientes ignora o celular do Bruno (sem erro)", f"{st} {b}")
        st, r = adm({"action": "push_unsubscribe", "endpoint": origin + "/sub/bruno"}, ck_adm)
        recebidos()
        E.post("requests.php", {"note": "x", "options": [{"date": R.dia(9)}]}, ck_a)
        ok("/sub/bruno" not in recebidos(), "desativou → nenhum aviso de pedido")

        print("6.2 Clientes e quadro (admin.php ?view=)")
        st, b, _ = E.req("GET", "admin.php?view=clientes", cookie=ck_adm)
        keep("clientes.json", b)
        cl = {c["id"]: c for c in b.get("clients", [])}
        ok(st == 200 and R.CL_A in cl and R.CL_B in cl and R.CL_A2 not in cl
           and {x["key"] for x in cl[R.CL_A]["brands"]} >= {R.CL_A, R.CL_A2}, "clientes: as contas de login, com as marcas de cada uma", f"{st} {list(cl)}")
        txt = json.dumps(b)
        ok(R.TOK_A not in txt and "1357" not in txt and "token" not in txt.lower() and "pin" not in txt.lower(), "clientes: sem token, PIN ou código na resposta")
        st, b, _ = E.req("GET", "admin.php?view=clientes", cookie=ck_a)
        ok(st == 401, "clientes com cookie de cliente → 401", str(st))
        st, b, _ = E.req("GET", "admin.php?view=quadro", cookie=ck_adm)
        keep("quadro.json", b)
        col = {c["status"]: [i["id"] for i in c["items"]] for c in b.get("columns", [])}
        ok(st == 200 and len(b.get("columns", [])) == 13 and R.P_A in col.get("Agendado", []), "quadro: 13 colunas (12 status + sem status), o post de A em Agendado", f"{st} {col}")
        st, b, _ = E.req("GET", "admin.php?view=quadro", cookie=ck_a)
        ok(st == 401, "quadro com cookie de cliente → 401", str(st))
        st, b, _ = E.req("GET", "admin.php?view=outra", cookie=ck_adm)
        ok(st == 400, "view desconhecida → 400", str(st))

        print("6.2 Mudar status (quadro)")
        n0 = len(R.WRITES)
        st, b = adm({"action": "status", "id": R.P_A, "status": "Qualquer"}, ck_adm)
        ok(st == 400 and len(R.WRITES) == n0, "status fora da lista → 400, nada escrito", f"{st} {b}")
        st, b = adm({"action": "status", "id": R.R_CONF, "status": "Publicado"}, ck_adm)
        ok(st == 404 and len(R.WRITES) == n0, "id de uma gravação (não é post) → 404, nada escrito", f"{st} {b}")
        st, b = adm({"action": "status", "id": R.P_A, "status": "Publicado"}, ck_a)
        ok(st == 401 and len(R.WRITES) == n0, "cookie de cliente → 401, nada escrito", str(st))
        st, b, _ = E.req("POST", "admin.php", {"action": "status", "id": R.P_A, "status": "Publicado"}, cookie=ck_adm, headers={"X-Painel": "1"})
        ok(st == 403 and len(R.WRITES) == n0, "sem Origin → 403, nada escrito", str(st))
        st, b = adm({"action": "status", "id": R.P_A, "status": "Publicado"}, ck_adm)
        keep("status.json", b)
        w = R.WRITES[n0:]
        ok(st == 200 and b.get("item") == {"id": R.P_A, "status": "Publicado", "approved": False} and len(w) == 1 and w[0][0] == "PATCH"
           and w[0][1].replace("-", "") == f"/pages/{R.P_A}" and w[0][2]["properties"]["Status"]["select"]["name"] == "Publicado",
           "status certo → 1 PATCH no post, Status = Publicado", f"{st} {b} {w}")
        st, b, _ = E.req("GET", "admin.php?view=quadro", cookie=ck_adm)
        col = {c["status"]: [i["id"] for i in c["items"]] for c in b.get("columns", [])}
        ok(R.P_A in col.get("Publicado", []) and R.P_A not in col.get("Agendado", []), "o quadro já mostra o post em Publicado", str(col))

        print("A página de um post / gravação (admin.php ?view=item) e os logos")
        st, b, _ = E.req("GET", f"admin.php?view=item&id={R.P_A}", cookie=ck_adm)
        ok(st == 200 and b["kind"] == "post" and b["item"]["id"] == R.P_A and b["item"]["status"] == "Publicado" and b["brand"]["key"] == b["item"]["brand"]
           and b["item"]["notionUrl"].endswith(R.P_A) and not keep("item-post.json", b), "post inteiro, com a marca e o link do Notion", f"{st} {b}")
        for q, esperado, nome in [("f" * 32, 404, "id que não existe → 404"), ("xyz", 404, "id inválido → 404")]:
            ok(E.req("GET", f"admin.php?view=item&id={q}", cookie=ck_adm)[0] == esperado, nome)
        ok(E.req("GET", f"admin.php?view=item&id={R.P_A}", cookie=ck_a)[0] == 401, "cookie de cliente → 401")
        logos = pathlib.Path(E.data("metricas", "logos"))
        logos.mkdir(parents=True, exist_ok=True)
        for c in (R.CL_A, R.CL_B):
            (logos / f"{c}.jpg").write_bytes(b"\xff\xd8\xff\xd9")
        def logo(c, cookie):
            try:
                with urllib.request.urlopen(urllib.request.Request(E.base + f"logo.php?id={c}", headers={"Cookie": cookie})) as r:
                    return r.status, r.headers["Content-Type"]
            except urllib.error.HTTPError as e:
                return e.code, None
        ok(logo(R.CL_A, ck_a) == (200, "image/jpeg"), "cliente A vê o logo da própria marca", str(logo(R.CL_A, ck_a)))
        ok(logo(R.CL_B, ck_a)[0] == 404, "cliente A não vê o logo de B → 404")

        print("6.2 Ver como cliente (ver.php)")
        n0 = len(R.WRITES)
        st, own, _ = E.req("GET", "board.php", cookie=ck_a)
        st2, seen, h = E.req("GET", f"ver.php?c={R.CL_A}&ep=board", cookie=ck_adm)
        ok(st == 200 and st2 == 200 and seen == own, "ver.php ep=board → a mesma resposta que o cliente vê", f"{st2} {str(seen)[:200]}")
        ok("no-store" in (h.get("Cache-Control") or ""), "ver.php: Cache-Control no-store")
        st, b, _ = E.req("GET", f"ver.php?c={R.CL_A}&ep=session", cookie=ck_adm)
        ok(st == 200 and b.get("client", {}).get("name") == "Login A", "ep=session → o nome do cliente", f"{st} {b}")
        st, b, _ = E.req("GET", f"ver.php?c={R.CL_A}&ep=item&id={R.P_A}", cookie=ck_adm)
        ok(st == 200, "ep=item com o id do post", f"{st} {b}")
        st, b, _ = E.req("GET", f"ver.php?c={R.CL_B}&ep=item&id={R.P_A}", cookie=ck_adm)
        ok(st == 404, "como Login B, o post de A → 404 (as regras do cliente valem)", f"{st}")
        for q, esperado, nome in [
            (f"c={R.CL_A}&ep=admin", 400, "ep fora da lista (admin) → 400"),
            (f"c={R.CL_A}&ep=../admin", 400, "ep com caminho → 400"),
            (f"c={R.CL_A}&ep=push", 400, "ep push (escreve) → 400"),
            (f"c={R.CL_A2}&ep=board", 404, "marca sem login próprio → 404"),
            (f"c={'f' * 32}&ep=board", 404, "id que não existe → 404"),
            (f"c=xyz&ep=board", 400, "id inválido → 400"),
        ]:
            st, b, _ = E.req("GET", f"ver.php?{q}", cookie=ck_adm)
            ok(st == esperado, nome, f"{st} {b}")
        st, b, _ = E.req("GET", f"ver.php?c={R.CL_A}&ep=board", cookie=ck_a)
        ok(st == 401, "ver.php com cookie de cliente → 401", str(st))
        st, b, _ = E.req("GET", f"ver.php?c={R.CL_A}&ep=board")
        ok(st == 401, "ver.php sem cookie → 401", str(st))
        for ep, corpo in [("suggestions", {"text": "x"}), ("requests", {"note": "x", "options": [{"date": R.dia(9)}]}), ("session", {"action": "logout"})]:
            st, b, _ = E.req("POST", f"ver.php?c={R.CL_A}&ep={ep}", corpo, cookie=ck_adm, headers=E.BOA)
            ok(st == 405, f"POST ver.php ep={ep} → 405", f"{st} {b}")
        ok(len(R.WRITES) == n0, "ver.php: nenhuma escrita no Notion", str(R.WRITES[n0:]))
        st, b = get(ck_adm)
        ok(st == 200, "o login do Bruno continua valendo depois do ver.php")

        print("6.3 Hoje + Precisa de você (admin.php ?view=hoje)")
        hoje = R.HOJE.isoformat()
        T1, T2, T3, T4, T5 = (R.uid(0x630 + i) for i in range(5))
        R.PAGES[T1] = R.post(T1, R.CL_A, "Post de hoje", "Agendado", data=R.utc(hoje, "12:00"))
        R.PAGES[T2] = R.post(T2, R.CL_A2, "Reel de hoje", "Em produção", data=R.utc(hoje, "18:00"))
        R.PAGES[T3] = R.post(T3, R.CL_A, "Post atrasado", "Atrasado", data=R.utc(R.dia(-2), "12:00"))
        R.PAGES[T4] = R.post(T4, R.CL_B, "Post bloqueado", "Bloqueado", data=R.utc(R.dia(3), "12:00"))
        R.PAGES[T5] = R.post(T5, R.CL_A, "Post com ajuste", "Para aprovar", "Ajuste pedido", data=R.utc(R.dia(2), "12:00"))
        G1, G2 = R.uid(0x640), R.uid(0x641)   # B's recording at the same time as A's confirmed one (R_CONF, day +10 14:00–17:00)
        R.PAGES[G1] = R.grav(G1, R.CL_B, "Gravação de B no mesmo horário", "Confirmada", R.utc(R.D_CONF, "15:00"), R.utc(R.D_CONF, "16:00"))
        R.PAGES[G2] = R.grav(G2, R.CL_A, "Gravação de hoje", "Confirmada", R.utc(hoje, "09:00"), R.utc(hoje, "10:00"))
        for f in glob.glob(E.data("cache", "*.json")):
            os.remove(f)
        CK = "k" * 40
        E.write_secrets({**ADMIN, "cron_key": CK})
        os.makedirs(E.data("saude"), exist_ok=True)

        def hoje_view():
            st, b, _ = E.req("GET", "admin.php?view=hoje", cookie=ck_adm)
            return st, b

        def saude_files(cron_min=1, cron_ok=True, pc_min=None, travou=(), ig_recusadas=None):
            agora_ = datetime.datetime.now(R.SP)
            json.dump({"at": (agora_ - datetime.timedelta(minutes=cron_min)).isoformat(), "ok": cron_ok, "ms": 1, "jobs": {}, "errors": []},
                      open(E.data("cron_last.json"), "w"))
            for nome, conteudo in (("pc", None if pc_min is None else {"at": (agora_ - datetime.timedelta(minutes=pc_min)).isoformat()}),
                                   ("tarefas", {"esperando": 2, "rodando": 1, "travou": [{"id": t, "title": f"Render {t}"} for t in travou]}),
                                   ("instagram", None if ig_recusadas is None else {"contas": 2, "recusadas": ig_recusadas})):
                f = E.data("saude", nome + ".json")
                if conteudo is None:
                    if os.path.exists(f):
                        os.remove(f)
                else:
                    json.dump(conteudo, open(f, "w"))

        saude_files()
        st, b = hoje_view()
        keep("hoje.json", b)
        kinds = {}
        for n in b.get("needs", []):
            kinds.setdefault(n["kind"], []).append(n)
        ok(st == 200 and b.get("today") == hoje, "GET ?view=hoje → 200, today = hoje", f"{st} {str(b)[:300]}")
        ok([p["id"] for p in b.get("posts", [])] == [T1, T2], "posts de hoje (todas as marcas da conta), por horário", str([p["title"] for p in b.get("posts", [])]))
        ok([r["id"] for r in b.get("recordings", [])] == [G2], "gravações de hoje", str(b.get("recordings")))
        ok(b.get("banner") == {"posts": len(b["posts"]), "todo": len(b["needs"]) + len(b["tasks"]),
                               "urgent": sum(1 for n in b["needs"] if n.get("priority") == "urgente")}, "faixa: números = tamanho das listas (urgentes incluídos)", str(b.get("banner")))
        rk = {"urgente": 0, "hoje": 1, "depois": 2}
        pr = [n.get("priority") for n in b["needs"]]
        ok(all(p in rk for p in pr) and pr == sorted(pr, key=rk.get), "cada linha tem prioridade e a lista vem em ordem (urgente → hoje → pode esperar)", str(pr))
        ok(all(n["priority"] == "urgente" for n in b["needs"] if n["kind"] in ("saude", "travou", "bloqueado")), "saúde, travou e bloqueado são sempre urgentes")
        ok([n["key"] for n in kinds.get("atrasado", [])] == [f"atrasado:{T3}"] and [n["key"] for n in kinds.get("bloqueado", [])] == [f"bloqueado:{T4}"]
           and [n["key"] for n in kinds.get("ajuste", [])] == [f"ajuste:{T5}"], "linhas: atrasado, bloqueado (outro cliente), ajuste pedido", str(kinds.keys()))
        conf = kinds.get("conflito", [])
        pares = [set(c["key"].split(":")[1:]) for c in conf]
        ok({R.R_CONF, G1} in pares and {R.R_B, R.R_C} in pares and len(pares) == 2, "conflitos: cada par de gravações no mesmo horário (clientes diferentes), uma linha por par", str(pares))
        ok(len(kinds.get("pedido", [])) == len(get(ck_adm)[1]["requests"]), "linhas de pedido = os pedidos abertos")
        ok("saude" not in kinds and "travou" not in kinds, "saúde tudo verde → nenhuma linha de saúde")
        sd = {c["key"]: c["state"] for c in b.get("saude", [])}
        ok(sd == {"cron": "ok", "pc": "desligado", "tarefas": "ok", "notion": "ok", "instagram": "desligado"}, "saúde: cron ok, PC e Instagram ainda não ligados", str(sd))
        kp = {k["status"]: k["count"] for k in b.get("kpis", [])}
        st2, q, _ = E.req("GET", "admin.php?view=quadro", cookie=ck_adm)
        qc = {c["status"]: len(c["items"]) for c in q["columns"]}
        ok(list(kp) == ["Para aprovar", "Em produção", "Agendado", "Atrasado"] and all(kp[k] == qc[k] for k in kp), "cartões = as colunas do quadro", f"{kp} {qc}")
        st, b2, _ = E.req("GET", "admin.php?view=hoje", cookie=ck_a)
        ok(st == 401, "hoje com cookie de cliente → 401", str(st))

        print("6.3 Saúde vermelha")
        saude_files(cron_min=25, pc_min=90, travou=("t1", "t2"), ig_recusadas=1)
        with open(E.data("painel.log"), "a", encoding="utf-8") as f:
            for _ in range(3):
                f.write(f"{datetime.datetime.now(R.SP).strftime('%Y-%m-%dT%H:%M:%S-03:00')} INFO notion POST /data_sources/x/query → 502 (300 ms)\n")
        st, b = hoje_view()
        keep("hoje-vermelho.json", b)
        sd = {c["key"]: c["state"] for c in b.get("saude", [])}
        ok(sd == {"cron": "vermelho", "pc": "vermelho", "tarefas": "vermelho", "notion": "vermelho", "instagram": "vermelho"}, "os 5 casos vermelhos", str(sd))
        rows = [n["key"] for n in b["needs"] if n["kind"] in ("saude", "travou")]
        ok(rows == ["cron", "pc", "notion", "instagram", "travou:t1", "travou:t2"], "uma linha por caso (cada tarefa travada é uma linha)", str(rows))
        ok(b["banner"]["todo"] == len(b["needs"]) + len(b["tasks"]), "faixa continua = tamanho da lista")

        print("6.3 Um aviso só (cron saude)")
        adm({"action": "push_subscribe", "subscription": sub("/sub/bruno")}, ck_adm)
        recebidos()

        def cron_saude():
            st, b, _ = E.req("GET", "cron.php?job=saude", headers={"X-Cron-Key": CK})
            return st, (b.get("jobs") or {}).get("saude"), recebidos()

        st, r, got = cron_saude()
        ok(st == 200 and r == {"vermelhos": 5, "novos": 5, "enviados": 1} and list(got) == ["/sub/bruno"], "5 vermelhos novos → UM aviso só", f"{st} {r} {list(got)}")
        msg = got.get("/sub/bruno", {})
        ok(msg.get("title") == "Painel: 5 coisas precisam de você" and msg.get("url") == "/painel/admin/precisa" and msg.get("tag") == "saude",
           "aviso: 'Painel: 5 coisas precisam de você' → abre Precisa de você", str(msg))
        st, r, got = cron_saude()
        ok(r == {"vermelhos": 5, "novos": 0, "enviados": 0} and not got, "próximo minuto, nada novo → nenhum aviso", f"{r} {list(got)}")
        saude_files(cron_min=1, pc_min=90, travou=("t1", "t2", "t3"), ig_recusadas=1)
        st, r, got = cron_saude()
        ok(r == {"vermelhos": 6, "novos": 1, "enviados": 1} and len(got) == 1, "uma tarefa nova travou → mais UM aviso", f"{r} {list(got)}")
        saude_files()
        open(E.data("painel.log"), "w").close()
        st, r, got = cron_saude()
        ok(r == {"vermelhos": 0, "novos": 0, "enviados": 0} and not got, "tudo verde → nenhum aviso", str(r))
        saude_files(pc_min=90)
        st, r, got = cron_saude()
        ok(r.get("novos") == 1 and len(got) == 1, "voltou a ficar vermelho → avisa de novo", str(r))
        saude_files()
        cron_saude()
        st, b, _ = E.req("GET", "cron.php?job=saude", headers={"X-Cron-Key": "x" * 40})
        ok(st == 404, "cron com a chave errada → 404", str(st))

        print("6.4 Regras de aprovação")
        agora_ = datetime.datetime.now(R.SP)
        def quando(delta_h):
            return (agora_ + datetime.timedelta(hours=delta_h)).astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
        Q1, Q2, Q3, Q4, Q5, Q6, Q7, Q8 = (R.uid(0x650 + i) for i in range(8))
        R.PAGES[Q1] = R.post(Q1, R.CL_A, "Q1 Bruno aprova", "Para aprovar", data=R.utc(R.dia(3), "10:00"))
        R.PAGES[Q2] = R.post(Q2, R.CL_A, "Q2 cliente aprova", "Para aprovar", data=quando(72))
        R.PAGES[Q3] = R.post(Q3, R.CL_A, "Q3 passou da hora", "Em produção", data=quando(-1))
        R.PAGES[Q4] = R.post(Q4, R.CL_A, "Q4 antigo", "Em produção", data=quando(-24 * 10))
        R.PAGES[Q5] = R.post(Q5, R.CL_B, "Q5 fora do piloto", "Em produção", data=quando(-1))
        R.PAGES[Q6] = R.post(Q6, R.CL_A, "Q6 agendado e aprovado", "Agendado", data=quando(-1))
        R.PAGES[Q7] = R.post(Q7, R.CL_A, "Q7 não pode seguir", "Para aprovar", data=quando(48))
        R.PAGES[Q8] = R.post(Q8, R.CL_A, "Q8 pausar", "Para aprovar", data=quando(24))
        for q in (Q1, Q2, Q7, Q8):
            R.PAGES[q]["properties"]["Link Drive"] = {"type": "url", "url": f"https://drive.google.com/file/d/{q}/view"}

        def limpa_cache():
            for f in glob.glob(E.data("cache", "*.json")):
                os.remove(f)

        def gate(pid, **q):
            qs = "&".join(f"{k}={v}" for k, v in q.items())
            st, b, _ = E.req("GET", f"_gate.php?id={pid}" + (f"&{qs}" if qs else ""))
            return b.get("why")

        def status_de(pid):
            return (R.PAGES[pid]["properties"]["Status"]["select"] or {}).get("name")

        def regras():
            limpa_cache()
            st, b, _ = E.req("GET", "cron.php?job=regras", headers={"X-Cron-Key": CK})
            return (b.get("jobs") or {}).get("regras")

        limpa_cache()
        E.write_secrets({**ADMIN, "cron_key": CK})
        n0 = len(R.WRITES)
        r = regras()
        ok(r.get("desligado") is True and len(R.WRITES) == n0, "sem pipeline_brands → regras desligadas, nada escrito no Notion", str(r))
        E.write_secrets({**ADMIN, "cron_key": CK, "pipeline_brands": [R.CL_A, R.CL_A2]})

        print("6.4 Aprovação do Bruno basta")
        ok(gate(Q1) == "sem_aprovacao", "sem aprovação → não publica")
        st, b = adm({"action": "status", "id": Q1, "status": "Aprovado"}, ck_adm)
        ok(st == 200 and status_de(Q1) == "Aprovado" and gate(Q1) == "ok", "Bruno muda para Aprovado → aprovado, pode publicar", f"{st} {gate(Q1)}")
        st, it, _ = E.req("GET", f"item.php?id={Q1}", cookie=ck_a)
        ok(st == 200 and it.get("item", {}).get("status") == "aprovado", "o cliente vê 'aprovado' (status novo mapeado)", str(it)[:200])

        print("6.4 Impressão digital (mudou depois de aprovado)")
        st, b = E.post("approve.php", {"id": Q2, "decision": "aprovar"}, ck_a)
        ok(st == 200 and gate(Q2) == "ok", "aprovação do cliente também vale", f"{st} {b}")
        R.PAGES[Q1]["properties"]["Data"] = {"type": "date", "date": {"start": R.utc(R.dia(3), "11:00")}}
        R.PAGES[Q2]["properties"]["Link Drive"] = {"type": "url", "url": "https://drive.google.com/file/d/novo/view"}
        ok(gate(Q1) == "ok" and gate(Q2) == "mudou", "vídeo mudou → o portão já não deixa publicar; só o horário → continua aprovado")
        r = regras()
        ok(status_de(Q1) == "Aprovado" and status_de(Q2) == "Para aprovar" and R.PAGES[Q2]["properties"]["Aprovação"]["select"] is None,
           "a regra devolve só o do vídeo para Para aprovar (resposta do cliente apagada)", f"{r} {status_de(Q1)} {status_de(Q2)}")
        st, h = hoje_view()
        mud = {n["key"]: n["detail"] for n in h["needs"] if n["kind"] == "mudou"}
        ok(f"mudou:{Q1}" not in mud and mud.get(f"mudou:{Q2}", "").startswith("Mudou o vídeo"),
           "Precisa de você: só 'Mudou o vídeo…'", str(mud))
        keep("hoje-mudou.json", h)
        adm({"action": "status", "id": Q2, "status": "Aprovado"}, ck_adm)
        st, h = hoje_view()
        ok(f"mudou:{Q2}" not in {n["key"] for n in h["needs"]} and gate(Q2) == "ok", "aprovado de novo → a linha some, pode publicar")
        r = regras()
        ok(status_de(Q1) == "Aprovado", "sem mudança nova → a regra não mexe", str(r))

        print("6.4 Atrasado")
        ok(status_de(Q3) == "Atrasado" and gate(Q3) == "atrasado", "passou da hora sem aprovação → Atrasado, nunca publica", status_de(Q3))
        ok(status_de(Q4) == "Em produção", "post de 10 dias atrás (histórico) → não mexe")
        ok(status_de(Q5) == "Em produção", "marca fora de pipeline_brands → não mexe")
        ok(status_de(Q6) == "Agendado", "aprovado e agendado → não vira Atrasado")

        print("6.4 Não pode seguir (Bloqueado)")
        recebidos()
        st, b = E.post("approve.php", {"id": Q7, "decision": "aprovar", "blocked": True}, ck_a)
        ok(st == 400, "blocked junto com aprovar → 400", str(st))
        st, b = E.post("approve.php", {"id": Q7, "decision": "ajuste", "comment": "Logo errado", "blocked": "sim"}, ck_a)
        ok(st == 400, "blocked que não é true/false → 400", str(st))
        st, b = E.post("approve.php", {"id": Q7, "decision": "ajuste", "comment": "Logo errado, não pode sair", "blocked": True}, ck_a)
        time.sleep(1.5)
        got = recebidos()
        ok(st == 200 and b.get("message", "").startswith("Pedido enviado. Este post não será publicado") and status_de(Q7) == "Bloqueado"
           and (R.PAGES[Q7]["properties"]["Aprovação"]["select"] or {}).get("name") == "Ajuste pedido", "ajuste + 'não pode ser publicado assim' → Bloqueado", f"{st} {b}")
        ok(list(got) == ["/sub/bruno"] and got["/sub/bruno"]["title"] == "Não pode seguir: Q7 não pode seguir"
           and got["/sub/bruno"]["url"] == "/painel/admin/precisa", "aviso no celular do Bruno na hora", str(got))
        ok(gate(Q7) == "bloqueado" and b.get("item", {}).get("status") == "ajuste_pedido", "Bloqueado nunca publica; o cliente vê 'ajuste pedido'")
        st, b = E.post("approve.php", {"id": Q7, "decision": "desfazer"}, ck_a)
        ok(st == 200 and b.get("result") == "ok" and status_de(Q7) == "Para aprovar", "desfazer (1 min) → volta para Para aprovar", f"{st} {b}")

        print("6.4 Pausar")
        adm({"action": "status", "id": Q8, "status": "Aprovado"}, ck_adm)
        ok(gate(Q8) == "ok", "aprovado → pode publicar")
        st, b = adm({"action": "pausar", "id": Q8, "on": True}, ck_adm)
        keep("pausar.json", b)
        ok(st == 200 and b.get("item") == {"id": Q8, "paused": True} and gate(Q8) == "pausado", "Pausar → não publica", f"{st} {b}")
        st, q, _ = E.req("GET", "admin.php?view=quadro", cookie=ck_adm)
        ok(any(i["id"] == Q8 and i["paused"] for c in q["columns"] for i in c["items"]), "o quadro mostra pausado")
        st, b = adm({"action": "pausar", "id": Q8, "on": False}, ck_adm)
        ok(st == 200 and gate(Q8) == "ok", "Retomar → volta a poder publicar")
        res = {}
        th = threading.Thread(target=lambda: res.update(why=gate(Q8, wait_ms=1500)))
        th.start()
        time.sleep(0.4)   # the test PHP server serves one request at a time: the tap is written straight into the store
        con = sqlite3.connect(E.data("painel.sqlite"), timeout=5)
        con.execute("INSERT INTO pauses (post, at) VALUES (?, ?)", (Q8, datetime.datetime.now(R.SP).isoformat()))
        con.commit()
        con.close()
        th.join()
        ok(res.get("why") == "pausado", "Pausar ~1 s antes da publicação → não publica (lido de novo na hora)", str(res))
        adm({"action": "pausar", "id": Q8, "on": False}, ck_adm)
        for corpo, esperado, nome in [({"action": "pausar", "id": Q8, "on": "sim"}, 400, "on que não é true/false → 400"),
                                      ({"action": "pausar", "id": "f" * 32, "on": True}, 404, "post que não existe → 404")]:
            st, b = adm(corpo, ck_adm)
            ok(st == esperado, nome, str(st))
        st, b = adm({"action": "pausar", "id": Q8, "on": True}, ck_a)
        ok(st == 401, "cookie de cliente não pausa → 401", str(st))
        E.write_secrets({**ADMIN, "cron_key": CK})

        print("6.5 Datas do ano")
        st, d, _ = E.req("GET", "admin.php?view=datas", cookie=ck_adm)
        ids = [x["id"] for x in d.get("dates", [])]
        keys = [x["key"] for x in d.get("brands", [])]
        ok(st == 200 and d.get("year") == 2027 and len(ids) >= 30 and d.get("done") == 0 and keys
           and [x["date"] for x in d["dates"]] == sorted(x["date"] for x in d["dates"])
           and all(x["decision"] is None and x["brands"] == [] for x in d["dates"]), "rascunho 2027 em ordem de data, nenhuma resposta ainda, com as marcas ativas", f"{st} {d.get('done')}")
        st, b = adm({"action": "data", "id": "natal", "decision": "manter", "brands": keys}, ck_adm)
        ok(st == 200 and b["item"]["decision"] == "manter" and b["item"]["brands"] == keys and b["done"] == 1 and b["total"] == len(ids), "Manter para todas as marcas → salvo", f"{st} {b}")
        st, b = adm({"action": "data", "id": "dia-da-pizza", "decision": "manter", "brands": [keys[0], keys[0]]}, ck_adm)
        keep("data.json", b)
        ok(st == 200 and b["item"]["brands"] == [keys[0]] and b["done"] == 2, "marca repetida conta uma vez", f"{st} {b}")
        st, b = adm({"action": "data", "id": "finados", "decision": "pular", "brands": []}, ck_adm)
        ok(st == 200 and b["done"] == 3, "Pular → salvo")
        st, b = adm({"action": "data", "id": "natal", "decision": "manter", "brands": [keys[-1]]}, ck_adm)
        ok(st == 200 and b["item"]["brands"] == [keys[-1]] and b["done"] == 3, "responder de novo troca a resposta (não duplica)")
        st, d, _ = E.req("GET", "admin.php?view=datas", cookie=ck_adm)
        keep("datas.json", d)
        got = {x["id"]: (x["decision"], x["brands"]) for x in d["dates"] if x["decision"]}
        ok(got == {"natal": ("manter", [keys[-1]]), "dia-da-pizza": ("manter", [keys[0]]), "finados": ("pular", [])} and d["done"] == 3,
           "as respostas voltam na revisão (guardadas no painel.sqlite)", str(got))
        st, b = adm({"action": "data", "id": "finados", "decision": None}, ck_adm)
        ok(st == 200 and b["item"]["decision"] is None and b["done"] == 2, "decision null → desfaz a resposta")
        for corpo, esperado, nome in [
            ({"action": "data", "id": "natal", "decision": "manter", "brands": []}, 400, "manter sem marca → 400"),
            ({"action": "data", "id": "natal", "decision": "pular", "brands": [keys[0]]}, 400, "pular com marca → 400"),
            ({"action": "data", "id": "natal", "decision": "talvez", "brands": []}, 400, "decisão desconhecida → 400"),
            ({"action": "data", "id": "natal", "decision": "manter", "brands": ["f" * 32]}, 400, "marca que não existe → 400"),
            ({"action": "data", "id": "natal", "decision": "manter", "brands": "todas"}, 400, "brands que não é lista → 400"),
            ({"action": "data", "id": "../x", "decision": "pular", "brands": []}, 400, "id com caracteres estranhos → 400"),
            ({"action": "data", "id": "dia-inventado", "decision": "pular", "brands": []}, 404, "data fora do rascunho → 404")]:
            st, b = adm(corpo, ck_adm)
            ok(st == esperado, nome, str(st))
        codes = [adm({"action": "data", "id": i, "decision": "pular", "brands": []}, ck_adm)[0] for i in ids]
        st, b = adm({"action": "pausar", "id": Q8, "on": False}, ck_adm)
        ok(all(c == 200 for c in codes) and st == 200, f"uma revisão inteira ({len(ids)} respostas) passa e não gasta o limite das escritas no Notion",
           f"{sorted(set(codes))} pausar {st}")
        st, b = adm({"action": "data", "id": "natal", "decision": "pular", "brands": []}, ck_a)
        ok(st == 401, "cookie de cliente não responde datas → 401", str(st))
        st, b, _ = E.req("GET", "admin.php?view=datas", cookie=ck_a)
        ok(st == 401, "cookie de cliente não vê a revisão → 401", str(st))
        audit = open(E.data("audit.log"), encoding="utf-8").read()
        ok("admin_data" in audit, "audit.log registra as respostas (só o id da data)")

        print("6.5 Salvar no Notion (Datas especiais)")
        DS_DATAS = "6" * 32
        for f in glob.glob(E.data("ratelimit", "w_*.json")):   # the tests above spent this hour's 30 Notion writes
            os.remove(f)
        def salvar(ck=ck_adm):
            n = len(R.WRITES)
            st, b = adm({"action": "datas_salvar"}, ck)
            return st, b, R.WRITES[n:]
        def view():
            return E.req("GET", "admin.php?view=datas", cookie=ck_adm)[1]
        adm({"action": "data", "id": "natal", "decision": "manter", "brands": [keys[0]]}, ck_adm)
        st, b = adm({"action": "data", "id": "dia-da-pizza", "decision": "manter", "brands": keys}, ck_adm)
        ok(st == 200 and b["toSave"] == 2 and view()["toSave"] == 2, "2 datas mantidas → 2 mudanças a salvar", str(b.get("toSave")))
        st, b, w = salvar()
        ok(st == 200 and b["result"] == "parcial" and b["falhas"] == 2 and b["criadas"] == 0 and not w and b["toSave"] == 2,
           "sem 'Datas especiais' no secrets.json → nada escrito, as 2 continuam a salvar", f"{st} {b} {w}")
        E.write_secrets({**ADMIN, "cron_key": CK, "data_sources": {**E.base_secrets["data_sources"], "Datas especiais": DS_DATAS}})
        st, b, w = salvar()
        keep("datas-salvar.json", b)
        posts = [x for x in w if x[0] == "POST" and x[1] == "/pages"]
        nomes = {"".join(t["text"]["content"] for t in x[2]["properties"]["Nome"]["title"]): x[2] for x in posts}
        nat = nomes.get("Natal", {}).get("properties", {})
        ok(st == 200 and b["result"] == "ok" and b["criadas"] == 2 and b["toSave"] == 0 and len(w) == 2 and len(posts) == 2
           and all(x[2]["parent"]["data_source_id"].replace("-", "") == DS_DATAS for x in posts),
           "Salvar → 2 páginas novas em Datas especiais", f"{st} {b} {[x[:2] for x in w]}")
        ok(nat.get("Data") == {"date": {"start": "2027-12-25"}} and nat.get("Tipo") == {"select": {"name": "Feriado"}}
           and [r["id"].replace("-", "") for r in nat.get("Marcas", {}).get("relation", [])] == [keys[0]]
           and len(nomes.get("Dia da Pizza", {}).get("properties", {}).get("Marcas", {}).get("relation", [])) == len(keys),
           "Nome · Data · Tipo · Marcas (página do cliente) certos", str(nat)[:300])
        pg_natal = next(k for k, v in R.PAGES.items() if v["parent"]["data_source_id"].replace("-", "") == DS_DATAS
                        and v["properties"]["Nome"]["title"][0]["plain_text"] == "Natal")
        pg_pizza = next(k for k, v in R.PAGES.items() if v["parent"]["data_source_id"].replace("-", "") == DS_DATAS
                        and v["properties"]["Nome"]["title"][0]["plain_text"] == "Dia da Pizza")
        st, b, w = salvar()
        ok(st == 200 and b["criadas"] == b["atualizadas"] == b["removidas"] == 0 and not w, "salvar de novo sem mudar nada → nada escrito", f"{b} {w}")
        st, b = adm({"action": "data", "id": "natal", "decision": "manter", "brands": keys}, ck_adm)
        ok(b["toSave"] == 1, "trocar as marcas de uma data salva → 1 mudança", str(b.get("toSave")))
        st, b, w = salvar()
        ok(b["atualizadas"] == 1 and len(w) == 1 and w[0][0] == "PATCH" and w[0][1].replace("-", "") == f"/pages/{pg_natal}"
           and len(w[0][2]["properties"]["Marcas"]["relation"]) == len(keys), "→ a MESMA página é atualizada (não duplica)", f"{b} {w}")
        adm({"action": "data", "id": "dia-da-pizza", "decision": "pular", "brands": []}, ck_adm)
        st, b, w = salvar()
        ok(b["removidas"] == 1 and len(w) == 1 and w[0][1].replace("-", "") == f"/pages/{pg_pizza}" and w[0][2] == {"in_trash": True}
           and R.PAGES[pg_pizza].get("in_trash"), "data salva e depois pulada → vai para a lixeira do Notion", f"{b} {w}")
        st, b = adm({"action": "data", "id": "natal", "decision": None}, ck_adm)
        d = view()
        ok(b["toSave"] == 1 and next(x for x in d["dates"] if x["id"] == "natal")["decision"] is None, "desfazer uma data salva → sem resposta, mas 1 mudança (tirar do Notion)", str(b))
        st, b, w = salvar()
        d = view()
        ok(b["removidas"] == 1 and w[0][1].replace("-", "") == f"/pages/{pg_natal}" and d["toSave"] == 0
           and next(x for x in d["dates"] if x["id"] == "natal")["decision"] is None, "→ tirada do Notion; a revisão volta a mostrar 'sem resposta'", f"{b} {d['toSave']}")
        st, b, w = salvar(ck_a)
        ok(st == 401 and not w, "cookie de cliente não salva no Notion → 401", str(st))
        ok("admin_datas_salvar" in open(E.data("audit.log"), encoding="utf-8").read(), "audit.log registra o salvar")
        E.write_secrets({**ADMIN, "cron_key": CK})

        print("6.5 Conflitos")
        def hoje_needs():
            limpa_cache()
            st, b, _ = E.req("GET", "admin.php?view=hoje", cookie=ck_adm)
            return st, b
        K1, K2, K3 = (R.uid(0x6A0 + i) for i in range(3))
        R.PAGES[K1] = R.post(K1, R.CL_B, "K1 post das 10h", "Planejado", data=R.utc(R.dia(5), "10:00"))
        R.PAGES[K2] = R.post(K2, R.CL_B, "K2 post das 10h40", "Planejado", data=R.utc(R.dia(5), "10:40"))
        R.PAGES[K3] = R.post(K3, R.CL_B, "K3 post das 11h50", "Planejado", data=R.utc(R.dia(5), "11:50"))
        st, b = hoje_needs()
        conf = [n for n in b["needs"] if n["kind"] == "conflito" and n["key"].startswith("conflito:") and R.CL_B == n["brand"] and "K" in n["title"]]
        ok(st == 200 and [n["key"] for n in conf] == [f"conflito:{K1}:{K2}"] and "quase no mesmo horário" in conf[0]["detail"]
           and conf[0]["when"].startswith(R.dia(5)), "dois posts da mesma marca a 40 min → conflito; a 70 min (K2 × K3) → não", str(conf))
        ok(not any(n["kind"] == "cota" for n in b["needs"]), "sem meta → nenhuma linha de meta")
        st, b = adm({"action": "meta", "brand": R.CL_B, "perWeek": 2}, ck_adm)
        keep("meta.json", b)
        ok(st == 200 and b["item"] == {"brand": R.CL_B, "perWeek": 2}, "meta: 2 posts por semana para a marca B")
        st, cl, _ = E.req("GET", "admin.php?view=clientes", cookie=ck_adm)
        pw = {x["key"]: x["perWeek"] for c in cl["clients"] for x in c["brands"]}
        ok(pw.get(R.CL_B) == 2 and pw.get(R.CL_A) == 0, "clientes mostra a meta de cada marca (0 = sem meta)", str(pw))
        # the weeks the panel should flag: count B's dated posts per Monday on the board, this week + 3
        st, q, _ = E.req("GET", "admin.php?view=quadro", cookie=ck_adm)
        hoje_d = datetime.datetime.now(R.SP).date()
        seg = hoje_d - datetime.timedelta(days=hoje_d.weekday())
        semanas = [(seg + datetime.timedelta(days=7 * w)).isoformat() for w in range(4)]
        conta = {}
        for c in q["columns"]:
            for i in c["items"]:
                if i["brand"] == R.CL_B and i["start"]:
                    d = datetime.date.fromisoformat(i["start"][:10])
                    m = (d - datetime.timedelta(days=d.weekday())).isoformat()
                    conta[m] = conta.get(m, 0) + 1
        esperado = {f"cota:{R.CL_B}:{m}": conta.get(m, 0) for m in semanas if conta.get(m, 0) != 2}
        st, b = hoje_needs()
        cotas = {n["key"]: n for n in b["needs"] if n["kind"] == "cota"}
        ok(set(cotas) == set(esperado) and all(cotas[k]["detail"].startswith(f"{v} de 2 posts") for k, v in esperado.items()),
           f"meta: as semanas fora da meta (esta + 3) viram linhas \"N de 2 posts\" ({len(esperado)})", f"{sorted(cotas)} ≠ {sorted(esperado)}")
        mais = [n for n in cotas.values() if "a mais" in n["detail"]]
        menos = [n for n in cotas.values() if "faltam" in n["detail"]]
        ok(len(mais) + len(menos) == len(cotas) and all(n["to"].startswith(f"/admin/planejamento?marca={n['brand']}&mes=") and n["to"].endswith(f"&semana={n['when']}") and len(n["fotos"]) == min(4, conta.get(n["when"], 0)) and n["vagas"] == max(0, 2 - conta.get(n["when"], 0)) and n["priority"] in ("urgente", "hoje", "depois") for n in cotas.values()),
           "cada linha diz \"faltam N\" ou \"N a mais\", com prioridade pela semana")
        adm({"action": "meta", "brand": R.CL_B, "perWeek": 0}, ck_adm)
        st, b = hoje_needs()
        ok(not any(n["kind"] == "cota" for n in b["needs"]), "meta 0 → sem linhas de meta")
        for corpo, esperado_st, nome in [
            ({"action": "meta", "brand": R.CL_B, "perWeek": 22}, 400, "meta acima de 21 → 400"),
            ({"action": "meta", "brand": R.CL_B, "perWeek": "3"}, 400, "meta que não é número → 400"),
            ({"action": "meta", "brand": "f" * 32, "perWeek": 3}, 404, "marca que não existe → 404")]:
            st, _b = adm(corpo, ck_adm)
            ok(st == esperado_st, nome, str(st))
        st, _b = adm({"action": "meta", "brand": R.CL_B, "perWeek": 3}, ck_a)
        ok(st == 401, "cookie de cliente não muda meta → 401", str(st))
        # agenda: Bruno's own events (as the agenda job leaves them) × recordings
        busy = {"at": int(time.time()), "events": [
            {"start": f"{hoje}T09:30:00-03:00", "end": f"{hoje}T11:00:00-03:00", "title": "Dentista"},
            {"start": f"{hoje}T13:00:00-03:00", "end": f"{hoje}T14:00:00-03:00", "title": "Almoço livre"},
            {"start": R.dia(40), "end": R.dia(41), "title": "Viagem longe"}]}
        with open(E.data("gcal_busy.json"), "w", encoding="utf-8") as f:
            json.dump(busy, f)
        st, b = hoje_needs()
        ag = [n for n in b["needs"] if n["key"].startswith("agenda:")]
        ok(len(ag) == 1 and ag[0]["key"].startswith(f"agenda:{G2}:") and ag[0]["title"] == "Gravação de hoje × Dentista"
           and ag[0]["detail"].startswith("Choca com a sua agenda") and ag[0]["priority"] == "urgente",
           "gravação de hoje 9–10h × \"Dentista\" 9h30 → conflito urgente; o resto da agenda não", str(ag))
        os.remove(E.data("gcal_busy.json"))
        st, b = hoje_needs()
        ok(not any(n["key"].startswith("agenda:") for n in b["needs"]), "agenda desligada (sem arquivo) → nenhuma linha")
        keep("hoje-conflitos.json", b)

        print("6.5 Calendário (Cronograma)")
        adm({"action": "data", "id": "ano-novo", "decision": "manter", "brands": [R.CL_A]}, ck_adm)
        adm({"action": "meta", "brand": R.CL_A, "perWeek": 3}, ck_adm)
        with open(E.data("gcal_busy.json"), "w", encoding="utf-8") as f:
            json.dump(busy, f)
        limpa_cache()
        st, c, _ = E.req("GET", "admin.php?view=calendario", cookie=ck_adm)
        keep("calendario.json", c)
        f0, t0 = datetime.date.fromisoformat(c["from"]), datetime.date.fromisoformat(c["to"])
        ok(st == 200 and f0.weekday() == 0 and (t0 - f0).days == 16 * 7 and f0 <= datetime.date.fromisoformat(c["today"]) < t0,
           "janela: da segunda de 4 semanas atrás a 12 semanas à frente", f"{st} {c.get('from')} {c.get('to')}")
        ids = {(i["type"], i["id"]) for i in c["items"]}
        ok(("post", T1) in ids and ("gravacao", G2) in ids and ("post", K1) in ids and ("agenda", "agenda-0") in ids,
           "publicações, gravações e a sua agenda, cada uma com o seu tipo")
        ano = datetime.date(2027, 1, 1)
        tem_data = any(i["type"] == "data" and i["id"] == "ano-novo" and i["brands"] == [R.CL_A] for i in c["items"])
        ok(tem_data == (f0 <= ano < t0), "datas mantidas na revisão aparecem (só dentro da janela)", str(tem_data))
        ok(all(c["items"][i]["start"] <= c["items"][i + 1]["start"] for i in range(len(c["items"]) - 1)), "itens em ordem de data")
        ok({R.R_CONF, G1, K1, K2, G2} <= set(c["clash"]) and K3 not in c["clash"],
           "conflitos marcados: gravações juntas, posts a < 1 h, gravação × agenda; o post a 70 min não", str(c["clash"]))
        ok(c["metas"] == {R.CL_A: 3}, "metas da semana por marca (só as que têm meta)", str(c["metas"]))
        st, _c, _ = E.req("GET", "admin.php?view=calendario", cookie=ck_a)
        ok(st == 401, "cookie de cliente não vê o calendário do Bruno → 401", str(st))
        os.remove(E.data("gcal_busy.json"))
        adm({"action": "meta", "brand": R.CL_A, "perWeek": 0}, ck_adm)
        for k in (K1, K2, K3):
            del R.PAGES[k]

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
    ok(r.returncode == 0 and len(files) == 19, f"check-contract --dir ({len(files)} respostas): " + (r.stdout.strip().splitlines() or ["?"])[-1])
    if r.returncode:
        print(r.stdout, r.stderr)
    shutil.rmtree(RESPOSTAS, ignore_errors=True)
    print(f"\n{'✓ Todos os testes do Bruno (pedidos + avisos) passaram.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s).'}")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
