"""Step 2.4: tests POST reschedule.php and GET / POST requests.php end to end, WITHOUT touching the real Notion.

  python tools/test_requests.py

Same setup as tools/test_suggest.py (PHP's built-in server + tools/write_router.php + temp private folder + a fake
Notion that keeps full Gravações pages, applies every PATCH and answers POST /pages with the whole new page).
Dates are relative to today (São Paulo), because a request can only offer days from today on.
Fake data only: login A with brands A2 (active) and A3 (inactive), login B, login C (used for the refused inputs, so A
stays under the 30 writes per hour). At the end the saved answers go through scripts/check-contract.mjs --dir.
"""
import datetime
import json
import os
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, "tools"))
from test_write import DS, TOK_A, TOK_B, cliente, dashed, porta_livre, rel, rt, uid  # noqa: E402
from test_approve import post, sel  # noqa: E402

SP = datetime.timezone(datetime.timedelta(hours=-3))
HOJE = datetime.datetime.now(SP).date()
DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"]


def dia(n):
    return (HOJE + datetime.timedelta(days=n)).isoformat()


def utc(ymd, hhmm):
    """São Paulo local time → Notion's UTC string."""
    h, m = map(int, hhmm.split(":"))
    d = datetime.datetime.fromisoformat(ymd).replace(hour=h, minute=m, tzinfo=SP).astimezone(datetime.timezone.utc)
    return d.strftime("%Y-%m-%dT%H:%M:%S.000Z")


def ddmm(ymd):
    return f"{ymd[8:10]}/{ymd[5:7]}"


def longo(ymd):
    return f"{DIAS[datetime.date.fromisoformat(ymd).weekday()]}, {ddmm(ymd)}/{ymd[:4]}"


TOK_C = "C" * 32
CL_A, CL_A2, CL_A3, CL_B, CL_C = uid(0xA1), uid(0xA2), uid(0xA3), uid(0xB1), uid(0xC1)
R_CONF, R_ACONF, R_PEDIDO, R_SOLIC, R_PASSADA, R_SEMSTATUS, R_B, R_C, R_EXPIRA = (uid(0x300 + i) for i in range(9))
P_A = uid(0x200)
D_CONF, D_ACONF, D_PEDIDO = dia(10), dia(12), dia(5)


def grav(i, cli, titulo, status, inicio=None, fim=None, criado="2026-12-01T12:00:00.000Z"):
    return {"id": dashed(i), "in_trash": False, "created_time": criado,
            "parent": {"type": "data_source_id", "data_source_id": dashed(DS["Gravações"])},
            "properties": {
                "Título": {"type": "title", "title": [{"plain_text": titulo}]}, "Cliente": rel(cli),
                "Data": {"type": "date", "date": {"start": inicio, "end": fim} if inicio else None},
                "Endereço": rt("Rua Exemplo, 1"), "Checklist": rt(""), "Status": sel(status), "Pedido do cliente": rt(""),
                "Posts": rel(), "Google Event ID": rt("")}}


PAGES = {
    CL_A: cliente(CL_A, "Login A", TOK_A, "1357"), CL_A2: cliente(CL_A2, "Marca A2", "", "", conta=CL_A),
    CL_A3: cliente(CL_A3, "Marca A3", "", "", conta=CL_A),
    CL_B: cliente(CL_B, "Login B", TOK_B, "2468"), CL_C: cliente(CL_C, "Login C", TOK_C, "3579"),
    R_CONF: grav(R_CONF, CL_A, "Gravação da coleção", "Confirmada", utc(D_CONF, "14:00"), utc(D_CONF, "17:00")),
    R_ACONF: grav(R_ACONF, CL_A2, "Gravação na loja", "A confirmar", D_ACONF),
    R_PEDIDO: grav(R_PEDIDO, CL_A, "Já pedida", "Pedido de remarcação", utc(D_PEDIDO, "09:00"), utc(D_PEDIDO, "10:00")),
    R_SOLIC: grav(R_SOLIC, CL_A, "Pedido de gravação · antigo", "Solicitada pelo cliente", criado="2026-12-02T12:00:00.000Z"),
    R_PASSADA: grav(R_PASSADA, CL_A, "Gravação antiga", "Confirmada", utc("2026-01-10", "14:00")),
    R_SEMSTATUS: grav(R_SEMSTATUS, CL_A, "Sem status", None, utc(dia(20), "10:00")),
    R_B: grav(R_B, CL_B, "Gravação de B", "Confirmada", utc(dia(10), "10:00")),
    R_C: grav(R_C, CL_C, "Gravação de C", "Confirmada", utc(dia(10), "10:00")),
    R_EXPIRA: grav(R_EXPIRA, CL_A, "Gravação para a revisão", "Confirmada", utc(dia(40), "10:00")),
    P_A: post(P_A, CL_A, "Post de A", "Agendado"),
}
PAGES[CL_A3]["properties"]["Ativo"] = {"type": "checkbox", "checkbox": False}
OCULTAS = set()
ATRASAR = []
FALHA_CRIAR = []
SEM_PROPS = []        # PATCH answers a page without properties (Notion's answer can't be read → the cache is expired)
FALHA_CONSULTA = []   # every query fails (Notion down)
WRITES = []
LOCK = threading.Lock()
NOVOS = iter(range(0x500, 0x600))


def ler_valor(v):
    t = next(k for k in v if k != "type")
    if t in ("rich_text", "title"):
        return {"type": t, t: [{"plain_text": x["text"]["content"]} for x in v[t]]}
    if t == "relation":
        return rel(*[r["id"].replace("-", "") for r in v[t]])
    return {"type": t, t: v[t]}


def criada(corpo):
    agora = datetime.datetime.now(datetime.timezone.utc).replace(second=0, microsecond=0).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    i = uid(next(NOVOS))
    pg = grav(i, CL_A, "", None, criado=agora)
    pg["parent"]["data_source_id"] = corpo["parent"]["data_source_id"]
    pg["properties"]["Endereço"] = rt("")
    for k, v in corpo["properties"].items():
        pg["properties"][k] = ler_valor(v)
    return pg


class FakeNotion(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, obj):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return json.loads(self.rfile.read(n) or b"null")

    def do_POST(self):
        path = self.path.split("?")[0]
        corpo = self.body() or {}
        if path.startswith("/data_sources/") and path.endswith("/query"):
            if FALHA_CONSULTA:
                return self.send(503, {"code": "service_unavailable", "message": "fora do ar (teste)"})
            ds = path.split("/")[2].replace("-", "")
            quem = ((corpo.get("filter") or {}).get("relation") or {}).get("contains", "").replace("-", "")
            with LOCK:
                res = [p for k, p in PAGES.items() if p["parent"]["data_source_id"].replace("-", "") == ds
                       and not p.get("in_trash") and k not in OCULTAS]
                if ds != DS["Clientes"] and quem:   # no filter = every page (3.5 reads all recordings)
                    res = [p for p in res if any(r["id"].replace("-", "") == quem for r in p["properties"]["Cliente"]["relation"])]
                return self.send(200, {"results": json.loads(json.dumps(res)), "has_more": False})
        WRITES.append(("POST", path, corpo))
        if path == "/pages":
            if FALHA_CRIAR:
                return self.send(503, {"code": "service_unavailable", "message": "fora do ar (teste)"})
            pg = criada(corpo)
            with LOCK:
                k = pg["id"].replace("-", "")
                PAGES[k] = pg
                if ATRASAR:
                    OCULTAS.add(k)
            return self.send(200, json.loads(json.dumps(pg)))
        return self.send(404, {})

    def do_GET(self):
        path = self.path.split("?")[0]
        if path.startswith("/pages/"):
            with LOCK:
                p = PAGES.get(path.split("/")[2].replace("-", ""))
                return self.send(200, json.loads(json.dumps(p))) if p else self.send(404, {"code": "object_not_found"})
        return self.send(404, {})

    def do_PATCH(self):
        path = self.path.split("?")[0]
        corpo = self.body()
        WRITES.append(("PATCH", path, corpo))
        pid = path.split("/")[2].replace("-", "")
        with LOCK:
            if "in_trash" in corpo:   # 3.6: Bruno declines a new request → the page goes to the trash
                PAGES[pid]["in_trash"] = bool(corpo["in_trash"])
            for k, v in corpo.get("properties", {}).items():
                PAGES[pid]["properties"][k] = ler_valor(v)
            if SEM_PROPS:
                return self.send(200, {"object": "page", "id": PAGES[pid]["id"]})
            return self.send(200, json.loads(json.dumps(PAGES[pid])))


FALHAS = []


def ok(cond, nome):
    print(("  ✓ " if cond else "  ✗ ") + nome)
    if not cond:
        FALHAS.append(nome)


def main():
    priv = tempfile.mkdtemp(prefix="painel_rq_")
    respostas = tempfile.mkdtemp(prefix="painel_rq_resp_")
    with open(os.path.join(priv, "secrets.json"), "w", encoding="utf-8") as f:
        json.dump({"notion_token": "fake", "notion_version": "2026-12-01", "hmac_key": secrets.token_hex(32),
                   "data_sources": {k: v for k, v in DS.items() if k != "Outro"}}, f)
    fake = ThreadingHTTPServer(("127.0.0.1", 0), FakeNotion)
    threading.Thread(target=fake.serve_forever, daemon=True).start()
    porta = porta_livre()
    env = dict(os.environ, PAINEL_TEST_PRIVATE=priv, PAINEL_TEST_NOTION=f"http://127.0.0.1:{fake.server_address[1]}")
    php = subprocess.Popen([os.path.join(RAIZ, "tools", "php", "php.exe"), "-c", os.path.join(RAIZ, "tools", "php", "php.ini"),
                            "-S", f"127.0.0.1:{porta}", os.path.join(RAIZ, "tools", "write_router.php")],
                           cwd=RAIZ, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    base = f"http://127.0.0.1:{porta}/painel/api/"
    BOA = {"X-Painel": "1", "Origin": f"http://127.0.0.1:{porta}"}

    def req(metodo, caminho, corpo=None, cookie=None, headers=None, raw=False):
        h = {"Content-Type": "application/json"}
        if cookie:
            h["Cookie"] = cookie
        h.update(headers or {})
        dados = json.dumps(corpo).encode() if corpo is not None else None
        r = urllib.request.Request(base + caminho, data=dados, headers=h, method=metodo)
        try:
            with urllib.request.urlopen(r, timeout=20) as resp:
                b = resp.read()
                return resp.status, (b.decode("utf-8") if raw else json.loads(b or b"{}"))
        except urllib.error.HTTPError as e:
            b = e.read()
            try:
                return e.code, json.loads(b)
            except ValueError:
                return e.code, {"raw": b.decode("utf-8", "replace")}

    def login(tok, pin):
        r = urllib.request.Request(base + "session.php", data=json.dumps({"token": tok, "pin": pin}).encode(),
                                   headers={"Content-Type": "application/json", **BOA}, method="POST")
        with urllib.request.urlopen(r, timeout=20) as resp:
            return (resp.headers.get("Set-Cookie") or "").split(";")[0]

    def remarcar(ck, corpo, headers=None):
        return req("POST", "reschedule.php", corpo, cookie=ck, headers=BOA if headers is None else headers)

    def pedir(ck, corpo, headers=None):
        return req("POST", "requests.php", corpo, cookie=ck, headers=BOA if headers is None else headers)

    def pendentes(ck):
        st, b = req("GET", "requests.php", cookie=ck)
        return st, b, [i["id"] for i in b.get("items", [])]

    def semana(ck, ymd):
        seg = (datetime.date.fromisoformat(ymd) - datetime.timedelta(days=datetime.date.fromisoformat(ymd).weekday())).isoformat()
        st, w = req("GET", f"week.php?start={seg}", cookie=ck)
        return {i["id"]: i for d in w.get("days", []) for i in d["items"]}

    def guardar(nome, corpo):
        caminho = os.path.join(respostas, *nome.split("/"))
        os.makedirs(os.path.dirname(caminho), exist_ok=True)
        with open(caminho, "w", encoding="utf-8") as f:
            json.dump(corpo, f, ensure_ascii=False)

    cache = os.path.join(priv, "data", "cache")

    def envelhecer_cache(tambem_patch=False):
        for nome in os.listdir(cache):
            if nome.startswith(("gravacoes_", "posts_", "sugestoes_")):
                f = os.path.join(cache, nome)
                with open(f, encoding="utf-8") as fh:
                    e = json.load(fh)
                e["fetchedAt"] = 0
                if tambem_patch and "patchedAt" in e:
                    e["patchedAt"] = 0
                with open(f, "w", encoding="utf-8") as fh:
                    json.dump(e, fh)

    def prop(pid, nome):
        p = PAGES[pid]["properties"][nome]
        return p[p["type"]]

    def texto(pid, nome):
        return "".join(x["plain_text"] for x in prop(pid, nome))

    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(base + "health.php", timeout=1)
                break
            except Exception:
                time.sleep(0.2)
        ck_a, ck_b, ck_c = login(TOK_A, "1357"), login(TOK_B, "2468"), login(TOK_C, "3579")
        ok(all(c.startswith("painel_s=") for c in (ck_a, ck_b, ck_c)), "Login A, B e C (fake) → sessão")

        print("Pedidos aguardando confirmação (leitura)")
        st, b, ids = pendentes(ck_a)
        guardar("requests.json", b)
        ok(st == 200 and ids == [R_PEDIDO, R_SOLIC], "A: a remarcação pedida (com data) e o pedido novo (sem data), nessa ordem")
        it = {i["id"]: i for i in b["items"]}
        ok(it[R_PEDIDO]["status"] == "pedido_remarcacao" and it[R_PEDIDO]["start"] == f"{D_PEDIDO}T09:00:00-03:00"
           and it[R_PEDIDO]["allDay"] is False, "remarcação: status + a data atual (horário de São Paulo)")
        ok(it[R_SOLIC]["status"] == "solicitada_cliente" and it[R_SOLIC]["start"] is None and it[R_SOLIC]["allDay"] is False,
           "pedido novo: solicitada_cliente, start null")
        ok(R_CONF not in ids and R_PASSADA not in ids, "gravações Confirmada / A confirmar não estão na lista")
        st, b, ids_b = pendentes(ck_b)
        ok(st == 200 and ids_b == [], "B: lista vazia (nada de A)")
        st, b = req("GET", "requests.php")
        ok(st == 401, "GET sem sessão → 401")

        print("Pedir remarcação")
        n0 = len(WRITES)
        opcoes = [{"date": dia(15), "period": "tarde"}, {"date": dia(16)}, {"date": dia(15), "period": "tarde"}]
        st, r = remarcar(ck_a, {"id": R_CONF, "reason": "  Viagem de última hora.  ", "options": opcoes})
        guardar("reschedule/ok.json", r)
        ok(st == 200 and r.get("result") == "ok"
           and r.get("message") == "Pedido de remarcação enviado ao Bruno. A data só muda quando ele confirmar.", "200 ok + mensagem")
        item = r.get("item") or {}
        ok(item.get("status") == "pedido_remarcacao" and item.get("start") == f"{D_CONF}T14:00:00-03:00",
           "a resposta traz a gravação como 'pedido_remarcacao', com a MESMA data")
        w = WRITES[n0:]
        props = w[0][2].get("properties", {}) if w else {}
        ok(len(w) == 1 and w[0][0] == "PATCH" and w[0][1] == f"/pages/{R_CONF}", "exatamente 1 PATCH, na gravação certa")
        ok(set(props) == {"Status", "Pedido do cliente"} and props["Status"] == {"select": {"name": "Pedido de remarcação"}},
           "Notion: só Status = Pedido de remarcação + Pedido do cliente (a Data NÃO muda)")
        pedido = texto(R_CONF, "Pedido do cliente")
        esperado = (f"Data marcada: {longo(D_CONF)} às 14:00\nMotivo: Viagem de última hora.\nDatas possíveis:\n"
                    f"• {longo(dia(15))} – tarde\n• {longo(dia(16))} – qualquer horário")
        ok(pedido.startswith("Remarcação pedida pelo cliente em ") and pedido.endswith(esperado),
           "Pedido do cliente: quando, data marcada, motivo e as datas (repetida conta 1 vez)")
        ok(prop(R_CONF, "Data")["start"] == utc(D_CONF, "14:00"), "a Data no Notion continua a mesma")
        ok(semana(ck_a, D_CONF).get(R_CONF, {}).get("status") == "pedido_remarcacao", "semana logo depois: 'pedido_remarcacao' (sem esperar 60 s)")
        st, it = req("GET", f"item.php?id={R_CONF}", cookie=ck_a)
        ok(st == 200 and it["item"]["status"] == "pedido_remarcacao", "item.php logo depois: 'pedido_remarcacao'")
        ok("Pedido do cliente" not in json.dumps(it, ensure_ascii=False) and "Viagem" not in json.dumps(it, ensure_ascii=False),
           "o texto do pedido não volta para o app (campo interno)")
        st, b, ids = pendentes(ck_a)
        ok(ids[:2] == [R_PEDIDO, R_CONF], "a lista de pendentes já mostra a gravação (ordenada pela data)")

        print("Remarcação: o que não escreve")
        n1 = len(WRITES)
        st, r = remarcar(ck_a, {"id": R_CONF, "reason": "De novo", "options": [{"date": dia(20)}]})
        guardar("reschedule/ja-pedido.json", r)
        ok(st == 200 and r.get("result") == "ja_pedido" and r.get("message") == "Você já pediu a remarcação desta gravação. O Bruno vai responder.",
           "pedir de novo → 200 'já pediu'")
        st, r = remarcar(ck_a, {"id": R_PEDIDO, "reason": "x", "options": [{"date": dia(20)}]})
        ok(st == 200 and r.get("result") == "ja_pedido", "já estava 'Pedido de remarcação' no Notion → 'já pediu'")
        for nome, rid in [("pedido novo (Solicitada, sem data)", R_SOLIC), ("gravação que já passou", R_PASSADA), ("sem status", R_SEMSTATUS)]:
            st, r = remarcar(ck_a, {"id": rid, "reason": "x", "options": [{"date": dia(20)}]})
            if rid == R_PASSADA:
                guardar("reschedule/nao-remarcavel.json", r)
            ok(st == 200 and r.get("result") == "nao_remarcavel"
               and r.get("message") == "Esta gravação não pode ser remarcada pelo painel. Fale com o Bruno no WhatsApp.", f"{nome} → 'não pode ser remarcada'")
        ok(len(WRITES) == n1, "nenhuma dessas escreveu no Notion")
        st, r = remarcar(ck_a, {"id": R_SOLIC, "reason": "x", "options": [{"date": dia(20)}]})
        ok(r.get("item") is None, "pedido sem data → item null (não está no calendário)")

        print("Remarcação: marca, dia inteiro")
        n2 = len(WRITES)
        st, r = remarcar(ck_a, {"id": R_ACONF, "reason": "A loja fecha nesse dia", "options": [{"date": dia(30), "period": "manha"}]})
        ok(st == 200 and r.get("result") == "ok" and r["item"]["brand"] == CL_A2 and r["item"]["allDay"] is True,
           "gravação da marca A2, dia inteiro, A confirmar → ok")
        ok(len(WRITES) == n2 + 1 and f"Data marcada: {longo(D_ACONF)} (dia todo)" in texto(R_ACONF, "Pedido do cliente")
           and f"• {longo(dia(30))} – manhã" in texto(R_ACONF, "Pedido do cliente"), "Pedido do cliente: '(dia todo)' e '– manhã'")

        print("O Bruno confirma uma nova data")
        with LOCK:
            PAGES[R_CONF]["properties"]["Status"] = sel("Confirmada")
            PAGES[R_CONF]["properties"]["Data"] = {"type": "date", "date": {"start": utc(dia(15), "15:00"), "end": utc(dia(15), "17:00")}}
        envelhecer_cache(tambem_patch=True)
        ok(semana(ck_a, dia(15)).get(R_CONF, {}).get("status") == "confirmada", "semana da nova data: 'confirmada'")
        st, b, ids = pendentes(ck_a)
        ok(R_CONF not in ids, "sai da lista de pendentes")
        st, r = remarcar(ck_a, {"id": R_CONF, "reason": "Outra mudança", "options": [{"date": dia(25)}]})
        ok(st == 200 and r.get("result") == "ok", "Confirmada de novo → o cliente pode pedir outra remarcação")

        print("Remarcação: recusas")
        n3 = len(WRITES)
        for nome, ck, rid in [("A → gravação de B", ck_a, R_B), ("B → gravação de A", ck_b, R_ACONF),
                              ("id que não existe", ck_a, uid(0xDEAD)), ("id de um post", ck_a, P_A)]:
            st, r = remarcar(ck, {"id": rid, "reason": "x", "options": [{"date": dia(20)}]})
            ok(st == 403 and r.get("error") == "sem_permissao", f"{nome} → 403 sem_permissao")
        st, r = remarcar(ck_a, {"id": "../pages", "reason": "x", "options": [{"date": dia(20)}]})
        ok(st == 400, "id malformado → 400")
        ok(len(WRITES) == n3, "nenhuma recusa escreveu no Notion")

        print("Entradas recusadas (C)")
        n4 = len(WRITES)
        um = [{"date": dia(3)}]
        casos = [
            ("sem motivo", {"options": um}, "text"),
            ("motivo em branco", {"reason": "  \n ", "options": um}, "text"),
            ("motivo com 1001 letras", {"reason": "a" * 1001, "options": um}, "text"),
            ("sem datas", {"reason": "x"}, "date"),
            ("lista vazia", {"reason": "x", "options": []}, "date"),
            ("4 datas", {"reason": "x", "options": [{"date": dia(i)} for i in range(3, 7)]}, "date"),
            ("datas não é lista", {"reason": "x", "options": {"date": dia(3)}}, "date"),
            ("data de ontem", {"reason": "x", "options": [{"date": dia(-1)}]}, "date"),
            ("data daqui a 367 dias", {"reason": "x", "options": [{"date": dia(367)}]}, "date"),
            ("data que não existe", {"reason": "x", "options": [{"date": f"{HOJE.year + 1}-02-30"}]}, "date"),
            ("data em outro formato", {"reason": "x", "options": [{"date": ddmm(dia(3))}]}, "date"),
            ("período desconhecido", {"reason": "x", "options": [{"date": dia(3), "period": "madrugada"}]}, "date"),
            ("opção não é objeto", {"reason": "x", "options": [dia(3)]}, "date"),
        ]
        for nome, corpo, campo in casos:
            st, r = remarcar(ck_c, dict(corpo, id=R_C))
            ok(st == 422 and r.get("error") == "entrada_invalida" and r.get("field") == campo, f"remarcar, {nome} → 422 (field {campo})")
        st, r = remarcar(ck_c, {"id": R_C, "reason": "Hoje serve", "options": [{"date": dia(0), "period": ""}, {"date": dia(366)}]})
        ok(st == 200 and r.get("result") == "ok", "hoje e daqui a 366 dias são aceitos; período vazio = qualquer horário")
        ok(len(WRITES) == n4 + 1, "só o pedido válido escreveu")

        print("Sugerir gravação")
        n5 = len(WRITES)
        op = [{"date": dia(8), "period": "tarde"}, {"date": dia(9), "period": "manha"}, {"date": dia(11)}]
        st, r = pedir(ck_a, {"note": "  Lançamento da coleção de verão  ", "options": op})
        guardar("requests/created.json", r)
        it = r.get("item") or {}
        curto = lambda d: DIAS[datetime.date.fromisoformat(d).weekday()][:3]  # noqa: E731
        titulo = f"Pedido de gravação · {curto(dia(8))} {ddmm(dia(8))} (tarde), {curto(dia(9))} {ddmm(dia(9))} (manhã) ou {curto(dia(11))} {ddmm(dia(11))}"
        ok(st == 200 and r.get("message") == "Pedido enviado! O Bruno vai confirmar a data com você.", "200 + mensagem")
        ok(it.get("title") == titulo and it.get("status") == "solicitada_cliente" and it.get("start") is None
           and it.get("brand") == CL_A, f"item: '{it.get('title')}', solicitada_cliente, sem data")
        w = WRITES[n5:]
        corpo = w[0][2] if w else {}
        props = corpo.get("properties", {})
        ok(len(w) == 1 and w[0][0] == "POST" and w[0][1] == "/pages"
           and corpo.get("parent") == {"type": "data_source_id", "data_source_id": DS["Gravações"]}, "exatamente 1 POST /pages, no banco Gravações")
        ok(set(props) == {"Título", "Cliente", "Status", "Pedido do cliente"} and props["Cliente"] == {"relation": [{"id": CL_A}]}
           and props["Status"] == {"select": {"name": "Solicitada pelo cliente"}}, "Notion: Cliente = A, Status = Solicitada pelo cliente, SEM Data")
        novo = it.get("id")
        pedido = texto(novo, "Pedido do cliente") if novo in PAGES else ""
        ok(pedido.startswith("Gravação pedida pelo cliente em ") and "O que gravar: Lançamento da coleção de verão\nDatas possíveis:\n"
           f"• {longo(dia(8))} – tarde\n• {longo(dia(9))} – manhã\n• {longo(dia(11))} – qualquer horário" in pedido,
           "Pedido do cliente: o que gravar + as 3 datas")
        st, b, ids = pendentes(ck_a)
        ok(novo in ids and ids.index(novo) > ids.index(R_C if R_C in ids else R_PEDIDO), "a lista de pendentes já mostra o pedido (depois dos que têm data)")
        ok(ids[-2:] == [novo, R_SOLIC], "pedidos novos: o mais novo primeiro")
        ok(novo not in json.dumps(req("GET", f"week.php?start={(HOJE - datetime.timedelta(days=HOJE.weekday())).isoformat()}", cookie=ck_a)[1]),
           "sem data → não aparece na semana")
        st, it2 = req("GET", f"item.php?id={novo}", cookie=ck_a)
        ok(st == 404, "sem data → item.php 404 (como todo item sem Data)")
        st, ics = req("GET", f"ics.php?t={TOK_A.lower()}", raw=True)
        ok(st == 200 and novo not in ics and f"UID:{R_CONF}@" in ics, "calendário (ICS): o pedido sem data não entra; as gravações com data sim")

        st, r = pedir(ck_a, {"brand": CL_A2, "note": "Vitrine", "options": [{"date": dia(4)}]})
        ok(st == 200 and r["item"]["brand"] == CL_A2 and prop(r["item"]["id"], "Cliente")[0]["id"].replace("-", "") == CL_A2,
           "marca A2 → Cliente = A2")
        n6 = len(WRITES)
        for nome, marca in [("marca inativa (A3)", CL_A3), ("login B", CL_B), ("id que não existe", uid(0xDEAD))]:
            st, r = pedir(ck_a, {"brand": marca, "note": "x", "options": [{"date": dia(4)}]})
            ok(st == 403 and r.get("error") == "sem_permissao", f"{nome} → 403")
        st, r = pedir(ck_a, {"brand": "x", "note": "x", "options": [{"date": dia(4)}]})
        ok(st == 400, "marca malformada → 400")
        for nome, corpo, campo in [("sem o que gravar", {"options": [{"date": dia(4)}]}, "text"),
                                   ("o que gravar com 1001 letras", {"note": "a" * 1001, "options": [{"date": dia(4)}]}, "text"),
                                   ("sem datas", {"note": "x"}, "date"), ("data de ontem", {"note": "x", "options": [{"date": dia(-1)}]}, "date")]:
            st, r = pedir(ck_c, corpo)
            ok(st == 422 and r.get("field") == campo, f"pedido, {nome} → 422 (field {campo})")
        ok(len(WRITES) == n6, "nenhuma recusa escreveu no Notion")

        print("Notion atrasado / fora do ar")
        ATRASAR.append(1)
        st, r = pedir(ck_a, {"note": "Com atraso", "options": [{"date": dia(6)}]})
        ATRASAR.clear()
        atrasado = (r.get("item") or {}).get("id")
        envelhecer_cache()
        st, b, ids = pendentes(ck_a)
        ok(st == 200 and atrasado in ids, "o Notion ainda não devolve o pedido nas consultas → a lista continua com ele")
        with LOCK:
            OCULTAS.clear()
        FALHA_CRIAR.append(1)
        try:
            st, r = pedir(ck_a, {"note": "Notion fora", "options": [{"date": dia(6)}]})
            ok(st == 502 and r.get("error") == "notion_indisponivel", "POST /pages falhou → 502 (nada criado)")
        finally:
            FALHA_CRIAR.clear()

        print("Revisão: Notion cai logo depois de gravar (a cópia guarda a hora certa)")
        seg40 = (datetime.date.fromisoformat(dia(40)) - datetime.timedelta(days=datetime.date.fromisoformat(dia(40)).weekday())).isoformat()
        semana(ck_a, dia(40))                                   # cópia recente no cache
        SEM_PROPS.append(1)
        FALHA_CONSULTA.append(1)
        try:
            st, r = remarcar(ck_a, {"id": R_EXPIRA, "reason": "Revisão", "options": [{"date": dia(41)}]})
            ok(st == 200 and r.get("result") == "ok" and texto(R_EXPIRA, "Pedido do cliente").endswith("– qualquer horário"),
               "gravado no Notion, resposta sem propriedades e consultas fora → 200 ok (não 502)")
            st, w = req("GET", f"week.php?start={seg40}", cookie=ck_a)
            ok(st == 200 and w.get("meta", {}).get("stale") is True, "semana com o Notion fora → 200 da cópia (stale)")
            ok(not w.get("meta", {}).get("updatedAt", "1970").startswith("1970"),
               f"meta.updatedAt = quando a cópia foi lida de verdade, não 1970 (veio {w.get('meta', {}).get('updatedAt')})")
            st, ics = req("GET", f"ics.php?t={TOK_A.lower()}", raw=True)
            ok(st == 200 and "DTSTAMP:1970" not in ics, "calendário (ICS) da cópia: DTSTAMP com a hora certa, não 1970")
        finally:
            SEM_PROPS.clear()
            FALHA_CONSULTA.clear()
        st, w = req("GET", f"week.php?start={seg40}", cookie=ck_a)
        ok(w.get("meta", {}).get("stale") is False and semana(ck_a, dia(40)).get(R_EXPIRA, {}).get("status") == "pedido_remarcacao",
           "Notion de volta → relido: 'pedido_remarcacao'")

        print("Pedidos recusados")
        for nome, fn in [("remarcar", remarcar), ("pedir", pedir)]:
            st, r = fn(None, {"id": R_CONF, "reason": "x", "note": "x", "options": [{"date": dia(4)}]})
            ok(st == 401, f"{nome} sem sessão → 401")
            st, r = fn(ck_a, {"id": R_CONF, "reason": "x", "note": "x", "options": [{"date": dia(4)}]}, headers={"X-Painel": "1"})
            ok(st == 403 and r.get("error") == "origem_invalida", f"{nome} sem Origin → 403")
        st, r = req("GET", "reschedule.php", cookie=ck_a)
        ok(st == 405, "GET reschedule.php → 405")
        st, r = req("DELETE", "requests.php", cookie=ck_a, headers=BOA)
        ok(st == 405, "DELETE requests.php → 405")

        print("Chave de envio (2.6): o mesmo pedido repetido cria UMA gravação")
        def criacoes():
            return sum(1 for m, p, _ in WRITES if m == "POST" and p == "/pages")
        k1 = secrets.token_hex(16)
        c0 = criacoes()
        corpo = {"note": "Pedido no túnel", "options": [{"date": dia(5)}], "key": k1}
        st1, r1 = pedir(ck_b, corpo)
        st2, r2 = pedir(ck_b, corpo)
        ok(st1 == 200 and st2 == 200 and criacoes() == c0 + 1, f"1º + repetição → 200 e só UMA gravação criada ({criacoes() - c0})")
        ok(r2.get("message") == r1.get("message") and (r2.get("item") or {}).get("id") == (r1.get("item") or {}).get("id"),
           "repetição → mesma mensagem e o mesmo item (relido do Notion)")
        st, r = pedir(ck_b, {**corpo, "key": secrets.token_hex(16)})
        ok(st == 200 and criacoes() == c0 + 2, "chave nova → pedido novo")
        st, r = pedir(ck_c, {**corpo, "key": "curta"})
        ok(st == 400 and criacoes() == c0 + 2, "chave malformada → 400, nada criado")

        print("Auditoria")
        audit = open(os.path.join(priv, "data", "audit.log"), encoding="utf-8").read()
        ok(f"\tremarcacao\t{R_ACONF}\tok" in audit and f"\tpedido_gravacao\t{novo}\tok" in audit, "audit.log: remarcacao / pedido_gravacao com o id")
        ok(f"\tremarcacao\t{R_CONF}\tja_pedido" in audit and f"\tremarcacao\t{R_PASSADA}\tnao_remarcavel" in audit,
           "audit.log: pedidos repetidos / não remarcáveis também ficam registrados")
        ok("Viagem" not in audit and "coleção" not in audit and "Vitrine" not in audit, "audit.log não guarda o texto do cliente")
    finally:
        php.terminate()
        fake.shutdown()
        try:
            php.wait(5)
        except Exception:
            php.kill()
        shutil.rmtree(priv, ignore_errors=True)

    print("Contrato (respostas reais do PHP)")
    r = subprocess.run(["node", os.path.join("scripts", "check-contract.mjs"), f"--dir={respostas}"], cwd=RAIZ,
                       capture_output=True, text=True, encoding="utf-8")
    ok(r.returncode == 0, "check-contract --dir: " + (r.stdout.strip().splitlines() or ["?"])[-1])
    if r.returncode:
        print(r.stdout)
    shutil.rmtree(respostas, ignore_errors=True)

    print(f"\n{'✓ Todos os testes de pedidos de gravação passaram' if not FALHAS else f'✗ {len(FALHAS)} falha(s)'}")
    sys.exit(1 if FALHAS else 0)


if __name__ == "__main__":
    main()
