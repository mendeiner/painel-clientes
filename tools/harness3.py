"""Shared setup for the Phase 3 tests: a temp private folder, the fake Notion of test_requests.py, PHP's built-in server
with tools/write_router.php, and small HTTP helpers. Nothing touches the real Notion, mail server, Google or push service.
"""
import json
import os
import secrets
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.join(RAIZ, "tools"))
import test_requests as R  # noqa: E402  (fake Notion: R.PAGES, R.FakeNotion, ids, page builders)
from test_write import DS, porta_livre  # noqa: E402

PHP = os.path.join(RAIZ, "tools", "php", "php.exe")
PHP_INI = os.path.join(RAIZ, "tools", "php", "php.ini")
FALHAS = []


def ok(cond, nome, extra=""):
    print(("  ✓ " if cond else "  ✗ ") + nome + (f"  [{extra}]" if extra and not cond else ""))
    if not cond:
        FALHAS.append(nome)


class Env:
    def __init__(self, extra_secrets=None, env=None):
        self.priv = tempfile.mkdtemp(prefix="painel_f3_")
        self.base_secrets = {"notion_token": "fake", "notion_version": "2026-12-01", "hmac_key": secrets.token_hex(32),
                             "data_sources": {k: v for k, v in DS.items() if k != "Outro"}}
        self.write_secrets(extra_secrets or {})
        self.fake = ThreadingHTTPServer(("127.0.0.1", 0), R.FakeNotion)
        threading.Thread(target=self.fake.serve_forever, daemon=True).start()
        self.porta = porta_livre()
        e = dict(os.environ, PAINEL_TEST_PRIVATE=self.priv, PAINEL_TEST_NOTION=f"http://127.0.0.1:{self.fake.server_address[1]}")
        e.update(env or {})
        self.php = subprocess.Popen([PHP, "-c", PHP_INI, "-S", f"127.0.0.1:{self.porta}", os.path.join(RAIZ, "tools", "write_router.php")],
                                    cwd=RAIZ, env=e, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self.base = f"http://127.0.0.1:{self.porta}/painel/api/"
        self.BOA = {"X-Painel": "1", "Origin": f"http://127.0.0.1:{self.porta}"}
        for _ in range(50):
            try:
                urllib.request.urlopen(self.base + "health.php", timeout=2)
                break
            except urllib.error.HTTPError:
                break
            except OSError:
                time.sleep(0.1)

    def write_secrets(self, extra):
        with open(os.path.join(self.priv, "secrets.json"), "w", encoding="utf-8") as f:
            json.dump({**self.base_secrets, **extra}, f)

    def data(self, *p):
        return os.path.join(self.priv, "data", *p)

    def req(self, metodo, caminho, corpo=None, cookie=None, headers=None):
        h = {"Content-Type": "application/json"}
        if cookie:
            h["Cookie"] = cookie
        h.update(headers or {})
        dados = json.dumps(corpo).encode() if corpo is not None else None
        r = urllib.request.Request(self.base + caminho, data=dados, headers=h, method=metodo)
        try:
            with urllib.request.urlopen(r, timeout=40) as resp:
                b = resp.read()
                return resp.status, (json.loads(b) if b.strip() else {}), dict(resp.headers)
        except urllib.error.HTTPError as e:
            b = e.read()
            try:
                return e.code, (json.loads(b) if b.strip() else {}), dict(e.headers)
            except ValueError:
                return e.code, {"raw": b.decode("utf-8", "replace")}, dict(e.headers)

    def login(self, tok, pin):
        r = urllib.request.Request(self.base + "session.php", data=json.dumps({"token": tok, "pin": pin}).encode(),
                                   headers={"Content-Type": "application/json", **self.BOA}, method="POST")
        with urllib.request.urlopen(r, timeout=20) as resp:
            return (resp.headers.get("Set-Cookie") or "").split(";")[0]

    def post(self, caminho, corpo, ck):
        st, b, _ = self.req("POST", caminho, corpo, cookie=ck, headers=self.BOA)
        return st, b

    def close(self):
        self.php.terminate()
        self.fake.shutdown()


def contract(folder):
    r = subprocess.run(["node", os.path.join(RAIZ, "scripts", "check-contract.mjs"), f"--dir={folder}"],
                       capture_output=True, text=True, encoding="utf-8")
    return r.returncode == 0, (r.stdout + r.stderr)[-400:]
