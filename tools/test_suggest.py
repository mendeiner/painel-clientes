"""Step 2.3: tests GET / POST /painel/api/suggestions.php end to end, WITHOUT touching the real Notion.

  python tools/test_suggest.py

Same setup as tools/test_approve.py (PHP's built-in server + tools/write_router.php + temp private folder). The fake
Notion here also answers POST /pages (creates the Sugestões page and answers with the whole page, like the real API)
and queries on Sugestões. Fake data only: login A with brands A2 (active) and A3 (inactive), login B with brand B2,
login C (used for the refused inputs, so A stays under the 30 writes per hour).
At the end the saved answers go through scripts/check-contract.mjs --dir (shape, no internals).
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

TOK_C = "C" * 32
CL_A, CL_A2, CL_A3, CL_B, CL_B2, CL_C = uid(0xA1), uid(0xA2), uid(0xA3), uid(0xB1), uid(0xB2), uid(0xC1)
P_A, P_A_SEMDATA, P_B = uid(0x200), uid(0x201), uid(0x202)
S_A_VELHA, S_A_POSTB, S_B = uid(0x400), uid(0x401), uid(0x402)


def sug(i, cli, titulo, tipo, status, criado, link=None, nota="", post_gerado=None):
    return {"id": dashed(i), "in_trash": False, "parent": {"type": "data_source_id", "data_source_id": dashed(DS["Sugestões"])},
            "properties": {
                "Título": {"type": "title", "title": [{"plain_text": titulo}]}, "Cliente": rel(cli),
                "Link": {"type": "url", "url": link}, "Tipo": sel(tipo), "Nota": rt(nota), "Status": sel(status),
                "Post gerado": rel(post_gerado) if post_gerado else rel(),
                "Criado em": {"type": "created_time", "created_time": criado}}}


PAGES = {
    CL_A: cliente(CL_A, "Login A", TOK_A, "1357"), CL_A2: cliente(CL_A2, "Marca A2", "", "", conta=CL_A),
    CL_A3: cliente(CL_A3, "Marca A3", "", "", conta=CL_A),
    CL_B: cliente(CL_B, "Login B", TOK_B, "2468"), CL_B2: cliente(CL_B2, "Marca B2", "", "", conta=CL_B),
    CL_C: cliente(CL_C, "Login C", TOK_C, "3579"),
    P_A: post(P_A, CL_A, "Reel da coleção", "Agendado"),
    P_A_SEMDATA: post(P_A_SEMDATA, CL_A, "Rascunho", "Em produção"),
    P_B: post(P_B, CL_B, "Reel de B", "Agendado"),
    S_A_VELHA: sug(S_A_VELHA, CL_A, "Bastidores em câmera lenta", "Reel", "Em análise", "2026-12-01T14:00:00.000Z",
                   nota="Bastidores em câmera lenta", post_gerado=P_A),
    S_A_POSTB: sug(S_A_POSTB, CL_A, "Áudio do momento", "Trend/Áudio", "Vai virar post", "2026-11-20T12:30:00.000Z",
                   link="https://www.tiktok.com/@exemplo/video/1", post_gerado=P_B),
    S_B: sug(S_B, CL_B, "Ideia de B", "Ideia", "Recebida", "2026-12-02T10:00:00.000Z", nota="Ideia de B"),
}
PAGES[CL_A3]["properties"]["Ativo"] = {"type": "checkbox", "checkbox": False}
PAGES[P_A_SEMDATA]["properties"]["Data"] = {"type": "date", "date": None}
OCULTAS = set()       # suggestions created while Notion's query index "lags": not returned by queries yet
ATRASAR = []          # non-empty: new pages go into OCULTAS
FALHA_CRIAR = []      # non-empty: POST /pages answers 503
DEMORAR = []          # non-empty: POST /pages takes 3 s (a first send still running, 2.6)
WRITES = []           # (method, path, body)
LOCK = threading.Lock()
NOVOS = iter(range(0x500, 0x600))


def pagina_criada(corpo):
    """POST /pages body (write shape) → the page as Notion stores and returns it (read shape)."""
    p = corpo["properties"]
    agora = datetime.datetime.now(datetime.timezone.utc).replace(second=0, microsecond=0)
    i = uid(next(NOVOS))
    return {"id": dashed(i), "in_trash": False, "parent": {"type": "data_source_id", "data_source_id": corpo["parent"]["data_source_id"]},
            "properties": {
                "Título": {"type": "title", "title": [{"plain_text": x["text"]["content"]} for x in p["Título"]["title"]]},
                "Cliente": rel(*[r["id"].replace("-", "") for r in p["Cliente"]["relation"]]),
                "Link": {"type": "url", "url": (p.get("Link") or {}).get("url")},
                "Tipo": {"type": "select", "select": p["Tipo"]["select"]},
                "Nota": {"type": "rich_text", "rich_text": [{"plain_text": x["text"]["content"]} for x in (p.get("Nota") or {}).get("rich_text", [])]},
                "Status": {"type": "select", "select": p["Status"]["select"]},
                "Post gerado": rel(),
                "Criado em": {"type": "created_time", "created_time": agora.strftime("%Y-%m-%dT%H:%M:%S.000Z")}}}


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
            ds = path.split("/")[2].replace("-", "")
            quem = ((corpo.get("filter") or {}).get("relation") or {}).get("contains", "").replace("-", "")
            with LOCK:
                res = [p for k, p in PAGES.items() if p["parent"]["data_source_id"].replace("-", "") == ds
                       and not p.get("in_trash") and k not in OCULTAS]
                if ds in (DS["Posts"], DS["Sugestões"]):
                    res = [p for p in res if any(r["id"].replace("-", "") == quem for r in p["properties"]["Cliente"]["relation"])]
                elif ds != DS["Clientes"]:
                    res = []
                return self.send(200, {"results": json.loads(json.dumps(res)), "has_more": False})
        WRITES.append(("POST", path, corpo))
        if path == "/pages":
            if DEMORAR:
                time.sleep(3)
            if FALHA_CRIAR:
                return self.send(503, {"code": "service_unavailable", "message": "fora do ar (teste)"})
            pg = pagina_criada(corpo)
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
        WRITES.append(("PATCH", self.path, self.body()))
        return self.send(500, {})


FALHAS = []


def ok(cond, nome):
    print(("  ✓ " if cond else "  ✗ ") + nome)
    if not cond:
        FALHAS.append(nome)


def main():
    priv = tempfile.mkdtemp(prefix="painel_sg_")
    respostas = tempfile.mkdtemp(prefix="painel_sg_resp_")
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
    # A 2nd PHP server on the same folder (2.6): the built-in server answers one request at a time, so this is how a repeat
    # is really handled WHILE the first send is still running (like two PHP processes on KingHost).
    porta2 = porta_livre()
    php2 = subprocess.Popen([os.path.join(RAIZ, "tools", "php", "php.exe"), "-c", os.path.join(RAIZ, "tools", "php", "php.ini"),
                             "-S", f"127.0.0.1:{porta2}", os.path.join(RAIZ, "tools", "write_router.php")],
                            cwd=RAIZ, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    def sugerir2(ck, corpo):
        h = {"Content-Type": "application/json", "Cookie": ck, "X-Painel": "1", "Origin": f"http://127.0.0.1:{porta2}"}
        r = urllib.request.Request(f"http://127.0.0.1:{porta2}/painel/api/suggestions.php", data=json.dumps(corpo).encode(),
                                   headers=h, method="POST")
        try:
            with urllib.request.urlopen(r, timeout=30) as resp:
                return resp.status, json.loads(resp.read() or b"{}")
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"{}")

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

    def sugerir(ck, corpo, headers=None):
        return req("POST", "suggestions.php", corpo, cookie=ck, headers=BOA if headers is None else headers)

    def lista(ck):
        st, b = req("GET", "suggestions.php", cookie=ck)
        return st, b, {i["id"]: i for i in b.get("items", [])}

    def guardar(nome, corpo):
        caminho = os.path.join(respostas, *nome.split("/"))
        os.makedirs(os.path.dirname(caminho), exist_ok=True)
        with open(caminho, "w", encoding="utf-8") as f:
            json.dump(corpo, f, ensure_ascii=False)

    cache = os.path.join(priv, "data", "cache")

    def envelhecer_cache(tambem_patch=False):
        """Forces every suggestions/posts read to go to Notion again (and, optionally, the 60 s of patches to end)."""
        for nome in os.listdir(cache):
            if nome.startswith(("sugestoes_", "posts_", "gravacoes_")):
                f = os.path.join(cache, nome)
                with open(f, encoding="utf-8") as fh:
                    e = json.load(fh)
                e["fetchedAt"] = 0
                if tambem_patch and "patchedAt" in e:
                    e["patchedAt"] = 0
                with open(f, "w", encoding="utf-8") as fh:
                    json.dump(e, fh)

    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(base + "health.php", timeout=1)
                break
            except Exception:
                time.sleep(0.2)
        ck_a, ck_b, ck_c = login(TOK_A, "1357"), login(TOK_B, "2468"), login(TOK_C, "3579")
        ok(all(c.startswith("painel_s=") for c in (ck_a, ck_b, ck_c)), "Login A, B e C (fake) → sessão")

        print("Minhas sugestões (leitura)")
        st, b, por_id = lista(ck_a)
        guardar("suggestions.json", b)
        ok(st == 200 and list(por_id) == [S_A_VELHA, S_A_POSTB], "A vê as 2 sugestões dele, da mais nova para a mais velha")
        v = por_id.get(S_A_VELHA, {})
        ok(v.get("type") == "reel" and v.get("status") == "em_analise" and v.get("brand") == CL_A and v.get("link") is None
           and v.get("note") == "Bastidores em câmera lenta", "códigos: Reel → reel, Em análise → em_analise; link vazio = null")
        ok(v.get("createdAt") == "2026-12-01T11:00:00-03:00", f"Criado em (UTC do Notion) → horário de São Paulo ({v.get('createdAt')})")
        ok((v.get("post") or {}).get("id") == P_A and v["post"].get("status") == "agendado", "Post gerado = post de A com data → 'post' (PostSummary)")
        ok(por_id.get(S_A_POSTB, {}).get("post") is None and por_id[S_A_POSTB]["status"] == "vai_virar_post"
           and por_id[S_A_POSTB]["type"] == "trend_audio", "Post gerado = post de OUTRO cliente → post null (nada de B aparece)")
        ok(P_B not in json.dumps(b) and S_B not in json.dumps(b), "nenhum id de B na resposta de A")
        st, bb, por_id_b = lista(ck_b)
        ok(st == 200 and list(por_id_b) == [S_B], "B vê só a sugestão dele")
        st, bc, _ = lista(ck_c)
        ok(st == 200 and bc.get("items") == [], "C sem sugestões → items []")

        print("Enviar (A)")
        n0 = len(WRITES)
        st, r = sugerir(ck_a, {"type": "reel", "link": "https://www.instagram.com/reel/EXEMPLO/"})
        guardar("suggestions/created.json", r)
        it = r.get("item") or {}
        ok(st == 200 and r.get("message") == "Sugestão enviada! O Bruno vai dar uma olhada.", "só link → 200 + mensagem")
        ok(it.get("title") == "Link do Instagram" and it.get("type") == "reel" and it.get("status") == "recebida"
           and it.get("brand") == CL_A and it.get("note") is None and it.get("post") is None
           and it.get("link") == "https://www.instagram.com/reel/EXEMPLO/", "item: título 'Link do Instagram', recebida, sem nota")
        ok(len(it.get("createdAt") or "") == 25 and it["createdAt"].endswith("-03:00"), f"item.createdAt em São Paulo ({it.get('createdAt')})")
        w = WRITES[n0:]
        corpo = w[0][2] if w else {}
        props = corpo.get("properties", {})
        ok(len(w) == 1 and w[0][0] == "POST" and w[0][1] == "/pages", "exatamente 1 escrita: POST /pages")
        ok(corpo.get("parent") == {"type": "data_source_id", "data_source_id": DS["Sugestões"]}, "no banco Sugestões")
        ok(props.get("Cliente") == {"relation": [{"id": CL_A}]} and props.get("Tipo") == {"select": {"name": "Reel"}}
           and props.get("Status") == {"select": {"name": "Recebida"}}
           and props.get("Link") == {"url": "https://www.instagram.com/reel/EXEMPLO/"}
           and props.get("Título", {}).get("title", [{}])[0].get("text", {}).get("content") == "Link do Instagram",
           "Notion: Cliente = A, Tipo = Reel, Status = Recebida, Link, Título")
        ok("Nota" not in props and "Post gerado" not in props and "Criado em" not in props, "Notion: sem Nota vazia, sem Post gerado, Criado em é automático")
        novo = it.get("id")
        st, b, por_id = lista(ck_a)
        ok(st == 200 and list(por_id)[:1] == [novo] and por_id[novo]["status"] == "recebida", "lista logo depois: a nova sugestão em 1º, sem esperar 60 s")

        n1 = len(WRITES)
        st, r = sugerir(ck_a, {"type": "ideia", "note": "\r\n   Vídeo  mostrando   a costura\r\ncom música calma.  "})
        props = WRITES[-1][2]["properties"] if len(WRITES) > n1 else {}
        ok(st == 200 and r["item"]["title"] == "Vídeo mostrando a costura" and r["item"]["link"] is None and r["item"]["type"] == "ideia",
           "só ideia → título = 1ª linha, espaços juntados")
        ok(props.get("Nota", {}).get("rich_text", [{}])[0].get("text", {}).get("content") == "Vídeo  mostrando   a costura\ncom música calma."
           and "Link" not in props, "Notion: Nota como o cliente escreveu (pontas aparadas, \\r\\n → \\n), sem Link")
        longa = "Uma ideia bem comprida " * 6
        st, r = sugerir(ck_a, {"type": "estilo", "note": longa})
        t = r.get("item", {}).get("title", "")
        ok(st == 200 and t == longa.strip()[:79].rstrip() + "…" and len(t) <= 80,
           f"1ª linha > 80 letras → título cortado em 79 (sem espaço no fim) + … ({len(t)})")
        st, r = sugerir(ck_a, {"type": "reel", "note": "😀" * 1000})
        ok(st == 200 and r["item"]["note"] == "😀" * 1000 and r["item"]["title"] == "😀" * 79 + "…",
           "1000 emoji → 200 (conta letras, não bytes); título 79 + …")
        st, r = sugerir(ck_a, {"type": "reel", "link": "http://youtu.be/abc"})
        ok(st == 200 and r["item"]["link"] == "https://youtu.be/abc" and r["item"]["title"] == "Link do YouTube", "http → https; youtu.be → 'Link do YouTube'")

        print("Marcas")
        n2 = len(WRITES)
        st, r = sugerir(ck_a, {"brand": CL_A2, "type": "trend_audio", "link": "https://vm.tiktok.com/xyz", "note": "Esse áudio!"})
        props = WRITES[-1][2]["properties"] if len(WRITES) > n2 else {}
        ok(st == 200 and r["item"]["brand"] == CL_A2 and props.get("Cliente") == {"relation": [{"id": CL_A2}]}
           and props.get("Tipo") == {"select": {"name": "Trend/Áudio"}}, "marca A2 (Conta = A) → Cliente = A2, Tipo Trend/Áudio")
        st, b, por_id = lista(ck_a)
        ok(por_id.get(r["item"]["id"], {}).get("brand") == CL_A2, "lista de A mostra a sugestão da marca A2")
        n3 = len(WRITES)
        for nome, marca in [("marca inativa (A3)", CL_A3), ("login B", CL_B), ("marca de B (B2)", CL_B2), ("id que não existe", uid(0xDEAD))]:
            st, r = sugerir(ck_a, {"brand": marca, "type": "reel", "link": "https://instagram.com/p/x"})
            ok(st == 403 and r.get("error") == "sem_permissao", f"{nome} → 403 sem_permissao")
        st, r = sugerir(ck_a, {"brand": "../pages", "type": "reel", "link": "https://instagram.com/p/x"})
        ok(st == 400 and r.get("error") == "parametro_invalido", "marca malformada → 400")
        ok(len(WRITES) == n3, "nenhuma recusa de marca escreveu no Notion")
        st, b, por_id_b = lista(ck_b)
        ok(list(por_id_b) == [S_B], "B continua vendo só a dele")

        print("Entradas recusadas (C)")
        n4 = len(WRITES)
        casos = [
            ("sem tipo", {"link": "https://instagram.com/p/x"}, 400, None),
            ("tipo = rótulo do Notion", {"type": "Reel", "link": "https://instagram.com/p/x"}, 400, None),
            ("tipo não é texto", {"type": 5, "link": "https://instagram.com/p/x"}, 400, None),
            ("sem link e sem ideia", {"type": "reel"}, 422, "text"),
            ("ideia em branco, sem link", {"type": "reel", "note": "   \n  ", "link": ""}, 422, "text"),
            ("ideia com 1001 letras", {"type": "ideia", "note": "a" * 1001}, 422, "text"),
            ("ideia não é texto", {"type": "ideia", "note": ["x"]}, 422, "text"),
            ("link evil.com", {"type": "reel", "link": "https://evil.com/x"}, 422, "link"),
            ("link instagram.com.evil.com", {"type": "reel", "link": "https://instagram.com.evil.com/x"}, 422, "link"),
            ("link javascript:", {"type": "reel", "link": "javascript:alert(1)"}, 422, "link"),
            ("link com \\", {"type": "reel", "link": "https://evil.com\\.instagram.com/x"}, 422, "link"),
            ("link bom + ideia longa demais", {"type": "reel", "link": "https://instagram.com/p/x", "note": "b" * 1001}, 422, "text"),
        ]
        for nome, corpo, st_esp, campo in casos:
            st, r = sugerir(ck_c, corpo)
            ok(st == st_esp and (campo is None or r.get("field") == campo), f"{nome} → {st_esp}{f' (field {campo})' if campo else ''}")
        ok(len(WRITES) == n4, "nenhuma entrada recusada escreveu no Notion")

        print("Pedidos recusados")
        st, r = sugerir(None, {"type": "reel", "link": "https://instagram.com/p/x"})
        ok(st == 401 and r.get("error") == "sem_sessao", "POST sem sessão → 401")
        st, r = req("GET", "suggestions.php")
        ok(st == 401, "GET sem sessão → 401")
        st, r = sugerir(ck_c, {"type": "reel", "link": "https://instagram.com/p/x"}, headers={"X-Painel": "1"})
        ok(st == 403 and r.get("error") == "origem_invalida", "sem Origin → 403 origem_invalida")
        st, r = sugerir(ck_c, {"type": "reel", "link": "https://instagram.com/p/x"}, headers={"Origin": BOA["Origin"]})
        ok(st == 403 and r.get("error") == "origem_invalida", "sem X-Painel → 403")
        st, r = req("PUT", "suggestions.php", {}, cookie=ck_c, headers=BOA)
        ok(st == 405 and r.get("error") == "metodo_invalido", "PUT → 405")
        ok(len(WRITES) == n4, "nada disso escreveu no Notion")

        print("Notion atrasado / Bruno mexe no Notion")
        ATRASAR.append(1)
        st, r = sugerir(ck_a, {"type": "estilo", "link": "https://pin.it/abc"})
        ATRASAR.clear()
        atrasada = r.get("item", {}).get("id")
        ok(st == 200 and r["item"]["title"] == "Link do Pinterest", "sugestão criada (o Notion ainda não a devolve nas consultas)")
        envelhecer_cache()
        st, b, por_id = lista(ck_a)
        ok(st == 200 and atrasada in por_id, "lista relida do Notion (que ainda não tem a nova) → a nova continua lá")
        with LOCK:
            OCULTAS.clear()
            PAGES[novo]["properties"]["Status"] = sel("Vai virar post")
            PAGES[novo]["properties"]["Post gerado"] = rel(P_A)
            PAGES[S_A_VELHA]["properties"]["Tipo"] = sel("Outro tipo")
        envelhecer_cache(tambem_patch=True)  # 60 s depois da escrita
        st, b, por_id = lista(ck_a)
        guardar("depois/suggestions.json", b)
        ok(por_id.get(novo, {}).get("status") == "vai_virar_post" and (por_id[novo].get("post") or {}).get("id") == P_A,
           "Bruno: Vai virar post + Post gerado → a lista mostra o status e o post")
        ok(st == 200 and por_id.get(S_A_VELHA, {}).get("type") is None, "tipo que o painel não conhece → type null (a lista não quebra)")
        ok(len(b.get("items", [])) == len({i["id"] for i in b.get("items", [])}), "nenhuma sugestão repetida")

        print("Notion fora na hora de criar")
        FALHA_CRIAR.append(1)
        try:
            st, r = sugerir(ck_a, {"type": "reel", "link": "https://instagram.com/p/fora"})
            ok(st == 502 and r.get("error") == "notion_indisponivel", "POST /pages falhou → 502 (nada foi criado; o cliente pode tentar de novo)")
        finally:
            FALHA_CRIAR.clear()
        st, b, por_id = lista(ck_a)
        ok(all(i.get("link") != "https://instagram.com/p/fora" for i in b.get("items", [])), "…e nada aparece na lista")

        print("Chave de envio (2.6): o mesmo envio repetido cria UMA sugestão")
        def criacoes():
            return sum(1 for m, p, _ in WRITES if m == "POST" and p == "/pages")
        k1 = secrets.token_hex(16)
        c0 = criacoes()
        st1, r1 = sugerir(ck_b, {"type": "ideia", "note": "Ideia no túnel", "key": k1})
        st2, r2 = sugerir(ck_b, {"type": "ideia", "note": "Ideia no túnel", "key": k1})
        ok(st1 == 200 and st2 == 200, "1º envio e repetição → 200")
        ok(criacoes() == c0 + 1, f"só UMA página criada no Notion ({criacoes() - c0})")
        ok(r2.get("message") == r1.get("message") and (r2.get("item") or {}).get("id") == (r1.get("item") or {}).get("id")
           and r2["item"]["title"] == "Ideia no túnel", "repetição → mesma mensagem e o mesmo item (relido do Notion)")
        st, b, por_id = lista(ck_b)
        ok(sum(1 for i in b.get("items", []) if i.get("title") == "Ideia no túnel") == 1, "a lista mostra a sugestão uma vez só")
        envios = open(os.path.join(priv, "data", "envios.json"), encoding="utf-8").read()
        ok("túnel" not in envios and "t\\u00fanel" not in envios and k1 not in envios, "envios.json não guarda o texto nem a chave (só hash + id)")
        st, r = sugerir(ck_b, {"type": "ideia", "note": "Outra ideia", "key": secrets.token_hex(16)})
        ok(st == 200 and criacoes() == c0 + 2, "chave nova → sugestão nova")
        st, r = sugerir(ck_b, {"type": "ideia", "note": "Sem chave (app antigo)"})
        ok(st == 200 and criacoes() == c0 + 3, "sem chave (app antigo) → funciona como antes")
        for ruim in ("curta", "x" * 65, "tem espaço aqui!!", 123):
            st, r = sugerir(ck_c, {"type": "ideia", "note": "x", "key": ruim})
            ok(st == 400 and criacoes() == c0 + 3, f"chave malformada ({str(ruim)[:12]}) → 400, nada criado")
        print("Chave de envio: 1º envio falhou no Notion → a repetição cria")
        k2 = secrets.token_hex(16)
        FALHA_CRIAR.append(1)
        try:
            st, r = sugerir(ck_b, {"type": "reel", "note": "Notion fora", "key": k2})
        finally:
            FALHA_CRIAR.clear()
        ok(st == 502, "1º envio: Notion fora → 502")
        st, r = sugerir(ck_b, {"type": "reel", "note": "Notion fora", "key": k2})
        ok(st == 200 and (r.get("item") or {}).get("title") == "Notion fora" and criacoes() == c0 + 5,
           "repetição com a mesma chave → cria agora (o 1º não criou nada)")
        print("Chave de envio: repetição chega enquanto o 1º ainda roda")
        k3 = secrets.token_hex(16)
        DEMORAR.append(1)
        res1 = {}
        t = threading.Thread(target=lambda: res1.update(zip(("st", "r"), sugerir(ck_b, {"type": "estilo", "note": "Devagar", "key": k3}))))
        t.start()
        time.sleep(0.8)
        t0 = time.time()
        st2, r2 = sugerir2(ck_b, {"type": "estilo", "note": "Devagar", "key": k3})   # other PHP process, while the 1st runs
        espera = time.time() - t0
        t.join(20)
        ok(espera > 1.0, f"a repetição foi atendida ENQUANTO o 1º rodava e esperou por ele ({espera:.1f} s)")
        DEMORAR.clear()
        ok(res1.get("st") == 200 and st2 == 200, "os dois → 200 (a repetição esperou o 1º terminar)")
        ok(criacoes() == c0 + 6, f"só UMA página criada ({criacoes() - c0 - 5})")
        ok((r2.get("item") or {}).get("id") == (res1.get("r", {}).get("item") or {}).get("id"), "mesmo item nos dois")

        print("Auditoria")
        audit = open(os.path.join(priv, "data", "audit.log"), encoding="utf-8").read()
        ok(f"\tsugestao\t{novo}\tok" in audit, "audit.log: sugestao + id da página criada")
        ok(audit.count(f"\t{CL_A}\tsugestao\t-\trecusada") == 4, "audit.log: as 4 marcas recusadas")
        ok("costura" not in audit and "áudio" not in audit.lower() and "instagram" not in audit, "audit.log não guarda a ideia nem o link")
    finally:
        php.terminate()
        php2.terminate()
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

    print(f"\n{'✓ Todos os testes de sugestões passaram' if not FALHAS else f'✗ {len(FALHAS)} falha(s)'}")
    sys.exit(1 if FALHAS else 0)


if __name__ == "__main__":
    main()
