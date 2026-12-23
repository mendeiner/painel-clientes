"""Step 2.1: tests the safe write path (public/api/lib/write.php) end to end, WITHOUT touching the real Notion.

  python tools/test_write.py

Starts a fake Notion (in this script) and PHP's built-in server with tools/write_router.php, using a temp private
folder with fake secrets. Logs in with fake clients, then sends writes through /painel/api/_probe.php.
Fake data only: login A with brand A2, login B, a post with no Cliente, a trashed post, a recording, a page of
another database.
"""
import json
import os
import secrets
import shutil
import socket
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

DS = {"Clientes": "11111111111111111111111111111111", "Posts": "22222222222222222222222222222222",
      "Gravações": "33333333333333333333333333333333", "Sugestões": "44444444444444444444444444444444",
      "Outro": "55555555555555555555555555555555"}
TOK_A, TOK_B = "A" * 32, "B" * 32


def uid(n):
    return f"{n:032x}"


def dashed(h):
    return f"{h[:8]}-{h[8:12]}-{h[12:16]}-{h[16:20]}-{h[20:]}"


def rt(s):
    return {"type": "rich_text", "rich_text": [{"plain_text": s}] if s else []}


def rel(*ids):
    return {"type": "relation", "relation": [{"id": dashed(i)} for i in ids]}


CL_A, CL_A2, CL_B = uid(0xA1), uid(0xA2), uid(0xB1)
P_A, P_A2, P_B, P_NONE, P_TRASH, R_A, X_OTHER = (uid(0x100 + i) for i in range(7))


def cliente(i, nome, tok, pin, conta=None, codigo=""):
    return {"id": dashed(i), "parent": {"type": "data_source_id", "data_source_id": dashed(DS["Clientes"])}, "properties": {
        "Nome": {"type": "title", "title": [{"plain_text": nome}]}, "Token": rt(tok), "PIN": rt(pin), "Código": rt(codigo),
        "ICS Token": rt(tok.lower() if tok else ""),
        "Logo": {"type": "url", "url": None}, "Ativo": {"type": "checkbox", "checkbox": True},
        "Conta": rel(conta) if conta else rel(), "Cor": {"type": "select", "select": None}}}


def pagina(i, db, cliente_ids, trash=False):
    return {"id": dashed(i), "in_trash": trash, "parent": {"type": "data_source_id", "data_source_id": dashed(DS[db])},
            "properties": {"Cliente": rel(*cliente_ids), "Título": {"type": "title", "title": [{"plain_text": "x"}]}}}


PAGES = {
    CL_A: cliente(CL_A, "Login A", TOK_A, "1357"), CL_A2: cliente(CL_A2, "Marca A2", "", "", conta=CL_A),
    CL_B: cliente(CL_B, "Login B", TOK_B, "2468"),
    P_A: pagina(P_A, "Posts", [CL_A]), P_A2: pagina(P_A2, "Posts", [CL_A2]), P_B: pagina(P_B, "Posts", [CL_B]),
    P_NONE: pagina(P_NONE, "Posts", []), P_TRASH: pagina(P_TRASH, "Posts", [CL_A], trash=True),
    R_A: pagina(R_A, "Gravações", [CL_A]), X_OTHER: pagina(X_OTHER, "Outro", [CL_A]),
}
WRITES = []  # (method, path, body)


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
            self.body()
            res = [p for p in PAGES.values() if p["parent"]["data_source_id"].replace("-", "") == ds]
            # Posts / Gravações: the PHP also filters by Cliente itself; Clientes needs the full list
            if ds in (DS["Posts"], DS["Gravações"]):
                for p in res:
                    p["properties"].update({"Data": {"type": "date", "date": None}})
                res = []  # read side isn't under test here: empty lists keep it simple
            return self.send(200, {"results": res, "has_more": False})
        WRITES.append(("POST", path, self.body()))
        return self.send(200, {"id": dashed(uid(0x999))})

    def do_GET(self):
        path = self.path.split("?")[0]
        if path.startswith("/pages/"):
            p = PAGES.get(path.split("/")[2].replace("-", ""))
            return self.send(200, p) if p else self.send(404, {"code": "object_not_found", "message": "Could not find page"})
        return self.send(404, {})

    def do_PATCH(self):
        path = self.path.split("?")[0]
        WRITES.append(("PATCH", path, self.body()))
        return self.send(200, {"id": path.split("/")[2]})


def porta_livre():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


FALHAS = []


def ok(cond, nome):
    print(("  ✓ " if cond else "  ✗ ") + nome)
    if not cond:
        FALHAS.append(nome)


def main():
    priv = tempfile.mkdtemp(prefix="painel_w_")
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
    origem = f"http://127.0.0.1:{porta}"

    def req(metodo, caminho, corpo=None, cookie=None, headers=None):
        h = {"Content-Type": "application/json"}
        if cookie:
            h["Cookie"] = cookie
        h.update(headers or {})
        dados = json.dumps(corpo).encode() if corpo is not None else None
        r = urllib.request.Request(base + caminho, data=dados, headers=h, method=metodo)
        try:
            with urllib.request.urlopen(r, timeout=20) as resp:
                return resp.status, json.loads(resp.read() or b"{}"), resp.headers
        except urllib.error.HTTPError as e:
            raw = e.read()
            try:
                return e.code, json.loads(raw), e.headers
            except ValueError:
                return e.code, {"raw": raw.decode("utf-8", "replace")}, e.headers

    BOA = {"X-Painel": "1", "Origin": origem}

    def login(tok, pin):
        st, b, h = req("POST", "session.php", {"token": tok, "pin": pin}, headers=BOA)
        ck = (h.get("Set-Cookie") or "").split(";")[0]
        return st, ck

    def escrever(ck, corpo, headers=None):
        return req("POST", "_probe.php", corpo, cookie=ck, headers=BOA if headers is None else headers)

    try:
        for _ in range(50):
            try:
                urllib.request.urlopen(base + "health.php", timeout=1)
                break
            except Exception:
                time.sleep(0.2)
        print("Login (fake)")
        st, ck_a = login(TOK_A, "1357")
        ok(st == 200 and ck_a.startswith("painel_s="), "Login A → sessão")
        st, ck_b = login(TOK_B, "2468")
        ok(st == 200 and ck_b.startswith("painel_s="), "Login B → sessão")

        print("Sessão, header e origem")
        n0 = len(WRITES)
        st, b, _ = escrever(None, {"id": P_A, "text": "oi"})
        ok(st == 401 and b.get("error") == "sem_sessao", "sem cookie → 401 sem_sessao")
        st, b, _ = escrever(ck_a, {"id": P_A, "text": "oi"}, headers={"Origin": origem})
        ok(st == 403 and b.get("error") == "origem_invalida", "sem X-Painel → 403 origem_invalida")
        st, b, _ = escrever(ck_a, {"id": P_A, "text": "oi"}, headers={"X-Painel": "1"})
        ok(st == 403 and b.get("error") == "origem_invalida", "sem Origin → 403 (escrita exige Origin)")
        st, b, _ = escrever(ck_a, {"id": P_A, "text": "oi"}, headers={"X-Painel": "1", "Origin": "https://evil.example"})
        ok(st == 403 and b.get("error") == "origem_invalida", "Origin de outro site → 403")
        st, b, _ = req("GET", "_probe.php", cookie=ck_a, headers=BOA)
        ok(st == 405, "GET → 405")
        st, b, _ = req("POST", "_probe.php", None, cookie=ck_a, headers=BOA)
        ok(st == 400 and b.get("error") == "parametro_invalido", "corpo vazio → 400")
        ok(len(WRITES) == n0, "nenhuma escrita chegou ao Notion até aqui")

        print("Dono do item (lido na hora do Notion)")
        st, b, _ = escrever(ck_a, {"id": P_A, "text": "Pode trocar a música?"})
        ok(st == 200 and b.get("ok") is True, "A → post do próprio A → 200")
        w = WRITES[-1] if WRITES else ("", "", {})
        ok(w[0] == "PATCH" and w[1] == f"/pages/{P_A}"
           and w[2]["properties"]["Comentário do cliente"]["rich_text"][0]["text"]["content"] == "Pode trocar a música?",
           "Notion recebeu PATCH no post certo, com o texto em \"Comentário do cliente\"")
        st, b, _ = escrever(ck_a, {"id": P_A2, "text": "ok"})
        ok(st == 200, "A → post da marca A2 (Conta = A) → 200")
        st, b, _ = escrever(ck_a, {"id": R_A, "db": "Gravações", "text": "Pode ser às 15h?"})
        ok(st == 200 and WRITES[-1][2]["properties"].get("Pedido do cliente") is not None, "A → gravação do próprio A → 200 (Pedido do cliente)")
        n1 = len(WRITES)
        respostas = []
        for nome, corpo in [("post de B", {"id": P_B}), ("post sem Cliente", {"id": P_NONE}), ("post na lixeira", {"id": P_TRASH}),
                            ("id que não existe", {"id": uid(0xDEAD)}), ("página de outro banco", {"id": X_OTHER}),
                            ("post enviado como gravação", {"id": P_A, "db": "Gravações"})]:
            st, b, _ = escrever(ck_a, dict(corpo, text="x"))
            respostas.append(json.dumps(b, sort_keys=True))
            ok(st == 403 and b.get("error") == "sem_permissao", f"A → {nome} → 403 sem_permissao")
        ok(len(set(respostas)) == 1, "as 6 recusas são idênticas (não revelam se o item existe)")
        st, b, _ = escrever(ck_b, {"id": P_A, "text": "x"})
        ok(st == 403 and b.get("error") == "sem_permissao", "B → post de A → 403")
        st, b, _ = escrever(ck_b, {"id": P_A2, "text": "x"})
        ok(st == 403, "B → post da marca de A → 403")
        ok(len(WRITES) == n1, "nenhuma recusa escreveu no Notion")
        st, b, _ = escrever(ck_a, {"id": "../users/me", "text": "x"})
        ok(st == 400, "id malformado (../users/me) → 400, nada pedido ao Notion")

        print("Entradas (texto e links)")
        n2 = len(WRITES)
        for nome, corpo in [("texto vazio", {"text": "   "}), ("texto com 501 letras", {"text": "a" * 501}),
                            ("texto não é string", {"text": 123}),
                            ("link evil.com", {"text": "x", "link": "https://evil.com/reel"}),
                            ("link instagram.com.evil.com", {"text": "x", "link": "https://instagram.com.evil.com/p/1"}),
                            ("link javascript:", {"text": "x", "link": "javascript:alert(1)"}),
                            ("link com usuário@", {"text": "x", "link": "https://instagram.com@evil.com/p"}),
                            ("link com porta", {"text": "x", "link": "https://instagram.com:8443/p"}),
                            ("link ftp://", {"text": "x", "link": "ftp://drive.google.com/x"}),
                            ("link com espaço", {"text": "x", "link": "https://youtube.com/watch?v=1 2"})]:
            st, b, _ = escrever(ck_b, dict(corpo, id=P_B))
            ok(st == 422 and b.get("error") == "entrada_invalida", f"{nome} → 422")
        ok(len(WRITES) == n2, "nenhuma entrada inválida escreveu no Notion")
        st, b, _ = escrever(ck_b, {"id": P_B, "text": "a" * 500})
        ok(st == 200, "texto com 500 letras → 200")
        for link in ["https://www.instagram.com/reel/abc/", "https://vm.tiktok.com/xyz", "http://youtu.be/abc", "https://pin.it/1",
                     "https://br.pinterest.com/pin/1/", "https://drive.google.com/file/d/1/view", "https://m.youtube.com/shorts/x"]:
            st, b, _ = escrever(ck_b, {"id": P_B, "text": "x", "link": link})
            ok(st == 200, f"link permitido {link} → 200")
        ok("https://youtu.be/abc" in WRITES[-5][2]["properties"]["Comentário do cliente"]["rich_text"][0]["text"]["content"],
           "http:// vira https://")

        print("Auditoria e cache")
        audit = open(os.path.join(priv, "data", "audit.log"), encoding="utf-8").read()
        linhas = audit.strip().split("\n")
        ok(any(f"\tteste\t{P_A}\tok" in l for l in linhas), "audit.log: escrita ok com hora, login, ação e item")
        ok(sum(l.endswith("\trecusada") for l in linhas) >= 8, "audit.log: recusas registradas")
        ok("música" not in audit and "15h" not in audit, "audit.log não guarda o texto do cliente")
        log = open(os.path.join(priv, "data", "painel.log"), encoding="utf-8").read()
        ok("1357" not in log and TOK_A not in log and "música" not in log, "painel.log sem PIN, token ou texto do cliente")
        req("GET", "week.php?start=2026-12-07", cookie=ck_a)
        cache = os.path.join(priv, "data", "cache")
        tinha = os.path.exists(os.path.join(cache, f"posts_{CL_A}.json"))
        escrever(ck_a, {"id": P_A, "text": "de novo"})

        def entrada(nome):
            try:
                return json.load(open(os.path.join(cache, nome), encoding="utf-8"))
            except (OSError, ValueError):
                return None
        ea, ea2 = entrada(f"posts_{CL_A}.json"), entrada(f"posts_{CL_A2}.json")
        ok(tinha and ea and ea2 and ea["fetchedAt"] == 0 and ea2["fetchedAt"] == 0 and ea.get("expiredAt", 0) > 0,
           "escrita marca o cache da conta (A e A2) para ler de novo")
        ok(ea is not None and "data" in ea, "…sem apagar a cópia antiga (é o reserva se o Notion falhar, R9)")
        ok((entrada("clientes.json") or {}).get("fetchedAt", 0) > 0, "…e não mexe no cache de clientes")

        print("Revisão: marca da conta conferida na hora no Notion (não do cache de 60 s)")
        st, _, _ = req("GET", "week.php?start=2026-12-07", cookie=ck_a)  # cache de clientes quente, A2 ativa e da conta A
        PAGES[CL_A2]["properties"]["Ativo"] = {"type": "checkbox", "checkbox": False}
        n4 = len(WRITES)
        st, b, _ = escrever(ck_a, {"id": P_A2, "text": "x"})
        ok(st == 403 and b.get("error") == "sem_permissao" and len(WRITES) == n4, "marca A2 desativada agora → A não escreve mais nela (403)")
        PAGES[CL_A2]["properties"]["Ativo"] = {"type": "checkbox", "checkbox": True}
        PAGES[CL_A2]["properties"]["Conta"] = rel(CL_B)
        st, b, _ = escrever(ck_a, {"id": P_A2, "text": "x"})
        ok(st == 403 and len(WRITES) == n4, "marca A2 movida para a conta B → A recebe 403 na hora")
        st, b, _ = escrever(ck_b, {"id": P_A2, "text": "x"})
        ok(st == 200, "…e B (a nova conta) já pode escrever nela")
        PAGES[CL_A2]["properties"]["Conta"] = rel(CL_A)

        print("Revisão: links com barra invertida, id com quebra de linha, corpo grande")
        n5 = len(WRITES)
        for nome, link in [("barra invertida", "https://evil.com\\.instagram.com/reel/1"),
                           ("barra invertida no caminho", "https://www.instagram.com\\@evil.com/x"),
                           ("host com %5C", "https://evil.com%5C.instagram.com/x")]:
            st, b, _ = escrever(ck_b, {"id": P_B, "text": "x", "link": link})
            ok(st == 422 and b.get("field") == "link", f"link com {nome} → 422")
        st, b, _ = escrever(ck_b, {"id": P_B + "\n", "text": "x"})
        ok(st == 400 and b.get("error") == "parametro_invalido", "id com quebra de linha no fim → 400 (não 502)")
        ok(len(WRITES) == n5, "nenhum deles escreveu no Notion")
        st, b, _ = req("GET", f"item.php?id={P_B}%0A", cookie=ck_b)
        ok(st == 400, "item.php com id + quebra de linha → 400")
        longo = "😀" * 400 + "\u000b" * 400   # > 4 KB de JSON (\u000b = 6 bytes), 400 caracteres depois de limpar
        st, b, _ = escrever(ck_b, {"id": P_B, "text": longo})
        ok(st == 200 and WRITES[-1][2]["properties"]["Comentário do cliente"]["rich_text"][0]["text"]["content"] == "😀" * 400,
           "comentário com emoji + caracteres de controle colados (corpo > 4 KB) → 200, controles removidos")
        st, b, _ = escrever(ck_b, {"id": P_B, "text": "a" * 17000})
        ok(st == 422 and b.get("error") == "entrada_invalida" and b.get("field") == "text", "corpo > 16 KB → 422 texto (não 400 'confira a data')")

        print("Revisão: escrita que chega durante uma leitura do Notion")
        st, race, _ = req("GET", "_cache_race.php")
        ok(race.get("expire_kept") is None and race.get("expire_next") == ["depois"],
           "leitura que começou antes da escrita NÃO fica no cache; a próxima lê de novo")
        ok(race.get("patch_served") == race.get("patch_kept") == [{"id": "a", "v": "escrito"}, {"id": "b", "v": "outro"}],
           "linha escrita durante a leitura vence (na resposta e no arquivo)")
        ok(race.get("lag_served") == [{"id": "a", "v": "escrito"}, {"id": "b", "v": "novo"}],
           "Notion ainda devolve a linha antiga (atraso) → a escrita continua por cima, o resto atualiza")

        print("Limite: 30 escritas por hora por login")
        st = 200
        feitas = 0
        while st != 429 and feitas < 40:
            st, b, h = escrever(ck_a, {"id": P_A, "text": "x"})
            feitas += 1
        ok(st == 429 and b.get("error") == "limite_acoes" and int(h.get("Retry-After", 0)) > 0 and b.get("retryAfter", 0) > 0,
           "A passa de 30 → 429 limite_acoes + Retry-After")
        # A had 14 counted attempts before this loop (1 empty body, 3 ok, 6 refused, 1 bad id, 1 cache test, 2 live-brand)
        ok(feitas == 17, f"o 429 vem exatamente na 31ª tentativa (14 antes + {feitas - 1} aqui)")
        n3 = len(WRITES)
        st, b, _ = escrever(ck_a, {"id": P_A, "text": "x"})
        ok(st == 429 and len(WRITES) == n3, "bloqueado: nada chega ao Notion")
        st, b, _ = escrever(ck_b, {"id": P_B, "text": "x"})
        ok(st == 200, "B continua escrevendo (limite é por login)")
    finally:
        php.terminate()
        fake.shutdown()
        try:
            php.wait(5)
        except Exception:
            php.kill()
        shutil.rmtree(priv, ignore_errors=True)

    total = sum(1 for _ in FALHAS)
    print(f"\n{'✓ Todos os testes de escrita passaram' if not FALHAS else f'✗ {total} falha(s)'}")
    sys.exit(1 if FALHAS else 0)


if __name__ == "__main__":
    main()
