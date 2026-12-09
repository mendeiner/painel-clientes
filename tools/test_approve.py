"""Step 2.2: tests POST /painel/api/approve.php end to end, WITHOUT touching the real Notion.

  python tools/test_approve.py

Same setup as tools/test_write.py (PHP's built-in server + tools/write_router.php + temp private folder), but the
fake Notion here keeps FULL post pages and applies every PATCH to them, so "answer twice", the cache clear and
week.php / item.php after the answer are tested for real. Fake data only (login A with brand A2, login B).
"""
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

CL_A, CL_A2, CL_B = uid(0xA1), uid(0xA2), uid(0xB1)
P_OK, P_VAZIO, P_A2, P_RESP, P_PROD, P_B, P_SEMHORA = (uid(0x200 + i) for i in range(7))
P_MOV, P_LAG, P_FALHA, P_SEMCOPIA = (uid(0x210 + i) for i in range(4))  # review fixes (#4, #5, #7)


def sel(nome):
    return {"type": "select", "select": {"name": nome} if nome else None}


def post(i, cli, titulo, status, aprovacao=None, data="2026-12-11T15:00:00.000Z"):
    return {"id": dashed(i), "in_trash": False, "parent": {"type": "data_source_id", "data_source_id": dashed(DS["Posts"])},
            "properties": {
                "Título": {"type": "title", "title": [{"plain_text": titulo}]}, "Cliente": rel(cli),
                "Data": {"type": "date", "date": {"start": data}}, "Plataforma": {"type": "multi_select", "multi_select": [{"name": "IG Reel"}]},
                "Status": sel(status), "Legenda": rt(""), "Hashtags": rt(""),
                "Link Drive": {"type": "url", "url": None}, "Link publicado": {"type": "url", "url": None},
                "Gravação": rel(), "Stories": {"type": "number", "number": None}, "Stories postados": {"type": "number", "number": None},
                "Aprovação": sel(aprovacao), "Comentário do cliente": rt(""), "Respondido em": {"type": "date", "date": None}}}


PAGES = {
    CL_A: cliente(CL_A, "Login A", TOK_A, "1357"), CL_A2: cliente(CL_A2, "Marca A2", "", "", conta=CL_A),
    CL_B: cliente(CL_B, "Login B", TOK_B, "2468"),
    P_OK: post(P_OK, CL_A, "Reel pendente", "Para aprovar", "Pendente"),
    P_VAZIO: post(P_VAZIO, CL_A, "Reel sem resposta", "Para aprovar"),
    P_A2: post(P_A2, CL_A2, "Reel da marca", "Para aprovar"),
    P_RESP: post(P_RESP, CL_A, "Reel já aprovado", "Para aprovar", "Aprovado"),
    P_PROD: post(P_PROD, CL_A, "Reel em produção", "Em produção"),
    P_B: post(P_B, CL_B, "Reel de B", "Para aprovar"),
    P_SEMHORA: post(P_SEMHORA, CL_A, "Post só com dia", "Para aprovar", data="2026-12-12"),
    P_MOV: post(P_MOV, CL_A, "Reel que o Bruno vai agendar", "Para aprovar"),
    P_LAG: post(P_LAG, CL_A, "Reel com atraso do Notion", "Para aprovar"),
    P_FALHA: post(P_FALHA, CL_A, "Reel com Notion fora depois", "Para aprovar"),
    P_SEMCOPIA: post(P_SEMCOPIA, CL_A, "Reel sem cópia no cache", "Para aprovar"),
}
FALHA_CONSULTA = []   # non-empty: Posts / Gravações queries answer 503 (Notion down right after a write)
ATRASO = {}           # post id → page as it was: queries keep returning it (Notion's query index lagging)
WRITES = []  # (method, path, body)
LOCK = threading.Lock()


def ler_valor(v):
    """A PATCH value (write shape) → the page property (read shape)."""
    t = next(k for k in v if k != "type")
    if t == "rich_text":
        return {"type": t, t: [{"plain_text": x["text"]["content"]} for x in v[t]]}
    return {"type": t, t: v[t]}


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
        if path.startswith("/data_sources/") and path.endswith("/query"):
            ds = path.split("/")[2].replace("-", "")
            corpo = self.body() or {}
            quem = ((corpo.get("filter") or {}).get("relation") or {}).get("contains", "").replace("-", "")
            if FALHA_CONSULTA and ds in (DS["Posts"], DS["Gravações"]):
                return self.send(503, {"code": "service_unavailable", "message": "fora do ar (teste)"})
            with LOCK:
                res = [ATRASO.get(k, p) for k, p in PAGES.items()
                       if p["parent"]["data_source_id"].replace("-", "") == ds and not p.get("in_trash")]
                if ds == DS["Posts"]:
                    res = [p for p in res if any(r["id"].replace("-", "") == quem for r in p["properties"]["Cliente"]["relation"])]
                elif ds != DS["Clientes"]:
                    res = []
                return self.send(200, {"results": json.loads(json.dumps(res)), "has_more": False})
        WRITES.append(("POST", path, self.body()))
        return self.send(200, {"id": dashed(uid(0x999))})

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
            for k, v in corpo.get("properties", {}).items():
                PAGES[pid]["properties"][k] = ler_valor(v)
            # like the real API: the PATCH answer is the whole page
            return self.send(200, json.loads(json.dumps(PAGES[pid])))


FALHAS = []


def ok(cond, nome):
    print(("  ✓ " if cond else "  ✗ ") + nome)
    if not cond:
        FALHAS.append(nome)


def main():
    priv = tempfile.mkdtemp(prefix="painel_ap_")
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

    def req(metodo, caminho, corpo=None, cookie=None, headers=None):
        h = {"Content-Type": "application/json"}
        if cookie:
            h["Cookie"] = cookie
        h.update(headers or {})
        dados = json.dumps(corpo).encode() if corpo is not None else None
        r = urllib.request.Request(base + caminho, data=dados, headers=h, method=metodo)
        try:
            with urllib.request.urlopen(r, timeout=20) as resp:
                return resp.status, json.loads(resp.read() or b"{}")
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                return e.code, json.loads(raw)
            except ValueError:
                return e.code, {"raw": raw.decode("utf-8", "replace")}

    def login(tok, pin):
        r = urllib.request.Request(base + "session.php", data=json.dumps({"token": tok, "pin": pin}).encode(),
                                   headers={"Content-Type": "application/json", **BOA}, method="POST")
        with urllib.request.urlopen(r, timeout=20) as resp:
            return (resp.headers.get("Set-Cookie") or "").split(";")[0]

    def responder(ck, corpo, headers=None):
        return req("POST", "approve.php", corpo, cookie=ck, headers=BOA if headers is None else headers)

    def prop(pid, nome):
        p = PAGES[pid]["properties"][nome]
        return p[p["type"]]

    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(base + "health.php", timeout=1)
                break
            except Exception:
                time.sleep(0.2)
        ck_a, ck_b = login(TOK_A, "1357"), login(TOK_B, "2468")
        ok(ck_a.startswith("painel_s=") and ck_b.startswith("painel_s="), "Login A e B (fake) → sessão")

        print("Antes de responder")
        st, wk = req("GET", "week.php?start=2026-12-07", cookie=ck_a)
        st_of = {i["id"]: i["status"] for d in wk.get("days", []) for i in d["items"]}
        ok(st == 200 and st_of.get(P_OK) == "para_aprovar" and st_of.get(P_VAZIO) == "para_aprovar"
           and st_of.get(P_RESP) == "aprovado" and st_of.get(P_PROD) == "em_producao" and st_of.get(P_A2) == "para_aprovar",
           "semana: Pendente / vazio → para_aprovar · Aprovado → aprovado · Em produção → em_producao (cache preenchido)")

        print("Aprovar")
        n0 = len(WRITES)
        st, b = responder(ck_a, {"id": P_OK, "decision": "aprovar"})
        ok(st == 200 and b.get("result") == "ok" and b.get("message") == "Aprovado! O Bruno já recebeu sua resposta.",
           "aprovar sem comentário → 200 ok + mensagem")
        ok((b.get("item") or {}).get("status") == "aprovado" and b["item"]["id"] == P_OK, "a resposta traz o post já como 'aprovado'")
        w = WRITES[n0:] if len(WRITES) > n0 else [("", "", {})]
        props = w[-1][2].get("properties", {})
        ok(len(w) == 1 and w[0][0] == "PATCH" and w[0][1] == f"/pages/{P_OK}", "exatamente 1 PATCH, no post certo")
        ok(props.get("Aprovação") == {"select": {"name": "Aprovado"}}, "Notion: Aprovação = Aprovado")
        ok(props.get("Comentário do cliente") == {"rich_text": []}, "Notion: Comentário do cliente vazio (aprovar sem comentário)")
        rd = (props.get("Respondido em") or {}).get("date", {}).get("start", "")
        ok(len(rd) == 25 and rd.endswith("-03:00"), f"Notion: Respondido em = agora, horário de São Paulo ({rd})")
        ok("Status" not in props, "o Status do post NÃO muda (o Bruno é quem move o post)")
        st, wk = req("GET", "week.php?start=2026-12-07", cookie=ck_a)
        st_of = {i["id"]: i["status"] for d in wk.get("days", []) for i in d["items"]}
        ok(st_of.get(P_OK) == "aprovado", "semana logo depois: 'aprovado' (cache da conta apagado, sem esperar 60 s)")
        st, it = req("GET", f"item.php?id={P_OK}", cookie=ck_a)
        ok(st == 200 and it["item"]["answer"] == {"comment": None, "at": rd}, "item.php: answer = {comment: null, at: hora da resposta}")

        print("Responder de novo / post fora de aprovação")
        n1 = len(WRITES)
        st, b = responder(ck_a, {"id": P_OK, "decision": "ajuste", "comment": "mudei de ideia"})
        ok(st == 200 and b.get("result") == "ja_respondido" and b.get("message") == "Este post já foi respondido."
           and b["item"]["status"] == "aprovado", "responder 2ª vez → 200 'já foi respondido', continua aprovado")
        st, b = responder(ck_a, {"id": P_RESP, "decision": "aprovar"})
        ok(st == 200 and b.get("result") == "ja_respondido", "post já aprovado antes (no Notion) → 'já foi respondido'")
        st, b = responder(ck_a, {"id": P_PROD, "decision": "aprovar"})
        ok(st == 200 and b.get("result") == "fora_de_aprovacao" and b.get("message") == "Este post não está mais esperando aprovação."
           and b["item"]["status"] == "em_producao", "post Em produção → 200 'não está mais esperando aprovação'")
        ok(len(WRITES) == n1, "nenhuma dessas respostas escreveu no Notion")
        ok(prop(P_OK, "Aprovação")["name"] == "Aprovado", "…e a 1ª resposta continua lá")

        print("Pedir ajuste")
        n2 = len(WRITES)
        for nome, corpo in [("sem comentário", {}), ("comentário vazio", {"comment": "   "}), ("comentário 1001 letras", {"comment": "a" * 1001}),
                            ("comentário não é texto", {"comment": 5})]:
            st, b = responder(ck_a, dict(corpo, id=P_VAZIO, decision="ajuste"))
            ok(st == 422 and b.get("error") == "entrada_invalida" and b.get("field") == "text", f"ajuste {nome} → 422 (field text)")
        st, b = responder(ck_a, {"id": P_VAZIO, "decision": "aprovar", "comment": "a" * 1001})
        ok(st == 422, "aprovar com comentário de 1001 letras → 422")
        ok(len(WRITES) == n2, "nenhum 422 escreveu no Notion")
        st, b = responder(ck_a, {"id": P_VAZIO, "decision": "ajuste", "comment": "  Trocar a música do começo.\r\nObrigado!  "})
        ok(st == 200 and b.get("result") == "ok" and b.get("message") == "Pedido de ajuste enviado ao Bruno."
           and b["item"]["status"] == "ajuste_pedido", "ajuste com comentário → 200 ok, post vira 'ajuste_pedido'")
        props = WRITES[-1][2]["properties"]
        ok(props["Aprovação"] == {"select": {"name": "Ajuste pedido"}}
           and props["Comentário do cliente"]["rich_text"][0]["text"]["content"] == "Trocar a música do começo.\nObrigado!",
           "Notion: Ajuste pedido + comentário (sem espaços nas pontas, quebra de linha normal)")
        st, it = req("GET", f"item.php?id={P_VAZIO}", cookie=ck_a)
        ok(it["item"]["answer"]["comment"] == "Trocar a música do começo.\nObrigado!", "item.php mostra o comentário do cliente")
        st, b = responder(ck_a, {"id": P_A2, "decision": "aprovar", "comment": "Ficou ótimo"})
        ok(st == 200 and b.get("result") == "ok" and prop(P_A2, "Comentário do cliente")[0]["plain_text"] == "Ficou ótimo",
           "post da marca A2 (Conta = A) → aprova, com comentário opcional")
        st, b = responder(ck_a, {"id": P_SEMHORA, "decision": "aprovar"})
        ok(st == 200 and b["item"]["allDay"] is True and b["item"]["status"] == "aprovado", "post só com dia → aprova normalmente")

        print("Nova versão: o Bruno volta Aprovação para Pendente")
        with LOCK:
            PAGES[P_OK]["properties"]["Aprovação"] = sel("Pendente")
        # the panel's cache may still hold the old answer for up to 60 s; the write itself reads Notion live
        st, b = responder(ck_a, {"id": P_OK, "decision": "ajuste", "comment": "Agora só a cor"})
        ok(st == 200 and b.get("result") == "ok" and prop(P_OK, "Aprovação")["name"] == "Ajuste pedido",
           "Pendente de novo → o cliente pode responder outra vez (lido na hora do Notion, não do cache)")

        print("Recusas")
        n3 = len(WRITES)
        st, b = responder(ck_b, {"id": P_OK, "decision": "aprovar"})
        ok(st == 403 and b.get("error") == "sem_permissao", "B → post de A → 403 sem_permissao")
        st, b = responder(ck_b, {"id": P_A2, "decision": "aprovar"})
        ok(st == 403, "B → post da marca de A → 403")
        st, b = responder(ck_a, {"id": P_B, "decision": "aprovar"})
        ok(st == 403, "A → post de B → 403")
        for nome, corpo in [("decisão desconhecida", {"id": P_B, "decision": "talvez"}), ("sem decisão", {"id": P_B}),
                            ("id malformado", {"id": "../users/me", "decision": "aprovar"})]:
            st, b = responder(ck_b, corpo)
            ok(st == 400 and b.get("error") == "parametro_invalido", f"{nome} → 400")
        st, b = responder(None, {"id": P_B, "decision": "aprovar"})
        ok(st == 401, "sem sessão → 401")
        st, b = responder(ck_b, {"id": P_B, "decision": "aprovar"}, headers={"X-Painel": "1"})
        ok(st == 403 and b.get("error") == "origem_invalida", "sem Origin → 403 origem_invalida")
        st, b = req("GET", "approve.php", cookie=ck_b)
        ok(st == 405, "GET → 405")
        ok(len(WRITES) == n3, "nenhuma recusa escreveu no Notion")
        ok(prop(P_B, "Aprovação") is None, "o post de B continua sem resposta")

        print("Revisão: Bruno moveu o post e o cache ainda mostra 'Para aprovar' (#7)")
        st, wk = req("GET", "week.php?start=2026-12-07", cookie=ck_a)     # cache da conta com P_MOV = para_aprovar
        with LOCK:
            PAGES[P_MOV]["properties"]["Status"] = sel("Agendado")
        n4 = len(WRITES)
        st, b = responder(ck_a, {"id": P_MOV, "decision": "aprovar"})
        ok(st == 200 and b.get("result") == "fora_de_aprovacao" and (b.get("item") or {}).get("status") == "agendado"
           and len(WRITES) == n4, "aprovar → 'não está mais esperando aprovação', e a resposta já mostra 'agendado'")
        st, it = req("GET", f"item.php?id={P_MOV}", cookie=ck_a)
        ok(it.get("item", {}).get("status") == "agendado", "item.php logo depois: 'agendado' (sem esperar 60 s, sem botões de novo)")

        print("Revisão: Notion ainda devolve o post antigo logo depois da escrita (#5)")
        with LOCK:
            ATRASO[P_LAG] = json.loads(json.dumps(PAGES[P_LAG]))           # as consultas vão continuar vendo 'sem resposta'
        st, b = responder(ck_a, {"id": P_LAG, "decision": "aprovar"})
        ok(st == 200 and b["item"]["status"] == "aprovado", "aprovar → resposta 'aprovado'")
        cache = os.path.join(priv, "data", "cache")
        for nome in os.listdir(cache):                                     # força todas as leituras a irem ao Notion
            if nome.startswith(("posts_", "gravacoes_")):
                f = os.path.join(cache, nome)
                e = json.load(open(f, encoding="utf-8"))
                e["fetchedAt"] = 0
                json.dump(e, open(f, "w", encoding="utf-8"))
        st, wk = req("GET", "week.php?start=2026-12-07", cookie=ck_a)
        st_of = {i["id"]: i["status"] for d in wk.get("days", []) for i in d["items"]}
        ok(st == 200 and st_of.get(P_LAG) == "aprovado", "semana relida do Notion (que ainda tem o antigo) → continua 'aprovado'")
        with LOCK:
            ATRASO.clear()

        print("Revisão: Notion cai logo depois de gravar (#4)")
        for nome in os.listdir(cache):                                     # cópia velha, mas existe
            if nome.startswith(("posts_", "gravacoes_")):
                f = os.path.join(cache, nome)
                e = json.load(open(f, encoding="utf-8"))
                e["fetchedAt"] = 0
                json.dump(e, open(f, "w", encoding="utf-8"))
        FALHA_CONSULTA.append(1)
        try:
            st, b = responder(ck_a, {"id": P_FALHA, "decision": "ajuste", "comment": "Mais curto"})
            ok(st == 200 and b.get("result") == "ok" and (b.get("item") or {}).get("status") == "ajuste_pedido",
               "resposta gravada → 200 ok com o post 'ajuste_pedido' (da cópia velha + o que foi escrito), não 502")
            st, wk = req("GET", "week.php?start=2026-12-07", cookie=ck_a)
            st_of = {i["id"]: i["status"] for d in wk.get("days", []) for i in d["items"]}
            ok(st == 200 and wk.get("meta", {}).get("stale") is True and st_of.get(P_FALHA) == "ajuste_pedido",
               "semana com o Notion fora → 200 da cópia (stale), já com a resposta")
            st, it = req("GET", f"item.php?id={P_FALHA}", cookie=ck_a)
            ok(st == 200 and it["item"]["status"] == "ajuste_pedido", "item.php com o Notion fora → 200 da cópia")
            for nome in os.listdir(cache):                                 # agora sem cópia nenhuma
                if nome.startswith(("posts_", "gravacoes_")):
                    os.remove(os.path.join(cache, nome))
            st, b = responder(ck_a, {"id": P_SEMCOPIA, "decision": "aprovar"})
            ok(st == 200 and b.get("result") == "ok" and b.get("item") is None and prop(P_SEMCOPIA, "Aprovação")["name"] == "Aprovado",
               "sem cópia e Notion fora → 200 ok com item null (gravou; não diz 'erro' para algo que deu certo)")
            st, b = responder(ck_a, {"id": P_SEMCOPIA, "decision": "aprovar"})
            ok(st == 200 and b.get("result") == "ja_respondido", "tentar de novo → 'já foi respondido' (não grava 2 vezes)")
        finally:
            FALHA_CONSULTA.clear()

        print("Auditoria")
        audit = open(os.path.join(priv, "data", "audit.log"), encoding="utf-8").read()
        ok(f"\taprovar\t{P_OK}\tok" in audit and f"\tajuste\t{P_VAZIO}\tok" in audit, "audit.log: aprovar / ajuste com o id do post")
        ok(f"\taprovacao\t{P_OK}\tja_respondido" in audit and f"\taprovacao\t{P_PROD}\tfora_de_aprovacao" in audit,
           "audit.log: respostas repetidas / fora de aprovação também ficam registradas")
        ok("música" not in audit and "ótimo" not in audit, "audit.log não guarda o comentário do cliente")
    finally:
        php.terminate()
        fake.shutdown()
        try:
            php.wait(5)
        except Exception:
            php.kill()
        shutil.rmtree(priv, ignore_errors=True)

    print(f"\n{'✓ Todos os testes de aprovação passaram' if not FALHAS else f'✗ {len(FALHAS)} falha(s)'}")
    sys.exit(1 if FALHAS else 0)


if __name__ == "__main__":
    main()
