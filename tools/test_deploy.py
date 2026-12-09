#!/usr/bin/env python3
"""Testa tools/deploy_ftp.py sem servidor: um FTP falso em memória. Nada sai deste computador.

  python tools/test_deploy.py
"""
import json
import os
import shutil
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import deploy_ftp as D  # noqa: E402

ok = fail = 0


def check(name, cond, extra=""):
    global ok, fail
    if cond:
        ok += 1
        print(f"  ✓ {name}")
    else:
        fail += 1
        print(f"  ✗ {name} {extra}")


class FakeRemote:
    def __init__(self, files=None):
        self.files = dict(files or {})       # caminho absoluto -> bytes
        self.dirs = {"/", "/www", "/www/painel/api/_data", "/painel_private/data"}
        self.log = []                        # ("write"|"delete"|"mkdir", caminho)

    def is_dir(self, p):
        return p in self.dirs

    def read(self, p):
        return self.files.get(p)

    def mkdirs(self, d):
        cur = ""
        for part in [x for x in d.split("/") if x]:
            cur += "/" + part
            if cur not in self.dirs:
                self.dirs.add(cur)
                self.log.append(("mkdir", cur))

    def write(self, p, data):
        self.mkdirs(p.rsplit("/", 1)[0])
        self.files[p] = data
        self.log.append(("write", p))

    def delete(self, p):
        self.files.pop(p, None)
        self.log.append(("delete", p))

    def close(self):
        pass


def make_dist(root, files):
    if os.path.exists(root):
        shutil.rmtree(root)
    for rel, content in files.items():
        p = os.path.join(root, *rel.split("/"))
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8", newline="") as f:
            f.write(content)


def quiet(*_a, **_k):
    pass


BASE = {
    ".htaccess": "RewriteEngine On",
    "index.html": "<html>v1</html>",
    "sw.js": "sw v1",
    "manifest.webmanifest": "{}",
    "assets/index-aaa.js": "app v1",
    "assets/index-aaa.css": "css v1",
    "api/week.php": "<?php week",
    "api/lib/config.php": "<?php cfg",
    "icons/icon-192.png": "png",
}

tmp = tempfile.mkdtemp(prefix="painel_deploy_test_")
dist = os.path.join(tmp, "dist")
try:
    print("Guardas de caminho")
    check("arquivo comum → /www/painel/…", D.web_path("assets/x.js") == "/www/painel/assets/x.js")
    for bad in ["../index.html", "assets/../../x", "/www/index.html", "api/_data/cache.json", "api/_data",
                "api\\x.php", ""]:
        try:
            D.web_path(bad)
            check(f"recusa {bad!r}", False)
        except D.DeployError:
            check(f"recusa {bad!r}", True)

    print("Primeiro deploy")
    make_dist(dist, BASE)
    sim = FakeRemote()
    res = D.deploy(sim, dist=dist, simulate=True, log=quiet)
    check("simulação não grava nada", sim.log == [])
    check("simulação lista todos os arquivos", len(res["uploads"]) == len(BASE))
    check("simulação offline (sem conexão) funciona", len(D.deploy(None, dist=dist, simulate=True, log=quiet)["uploads"]) == len(BASE))

    r = FakeRemote({"/www/index.html": b"portfolio", "/www/painel/api/_data/x": b"cache",
                    "/painel_private/secrets.json": b"s"})
    before = {k: v for k, v in r.files.items()}
    res = D.deploy(r, dist=dist, log=quiet)
    writes = [p for (op, p) in r.log if op == "write"]
    touched = [p for (op, p) in r.log]
    check("tudo dentro de /www/painel/", all(p == "/www/painel" or p.startswith("/www/painel/") for p in touched), touched)
    check("nada em api/_data", not any("/_data" in p for p in touched))
    check("portfolio e /painel_private intactos",
          all(r.files.get(k) == v for k, v in before.items()))
    files_only = [p for p in writes if not p.endswith(D.MANIFEST)]
    check(".htaccess primeiro", files_only[0] == "/www/painel/.htaccess", files_only[:2])
    check("index.html por último (antes do manifesto)", files_only[-1] == "/www/painel/index.html", files_only[-3:])
    check("manifesto gravado por último", writes[-1] == "/www/painel/" + D.MANIFEST)
    man = json.loads(r.files["/www/painel/" + D.MANIFEST])
    check("manifesto lista os 9 arquivos", sorted(man) == sorted(BASE))

    print("Segundo deploy sem mudanças")
    r.log.clear()
    res = D.deploy(r, dist=dist, log=quiet)
    check("não envia nada além do manifesto", [p for (_, p) in r.log] == ["/www/painel/" + D.MANIFEST], r.log)

    print("Novo build (assets com outro nome, um PHP mudou)")
    nb = dict(BASE)
    del nb["assets/index-aaa.js"], nb["assets/index-aaa.css"]
    nb.update({"assets/index-bbb.js": "app v2", "assets/index-bbb.css": "css v2", "index.html": "<html>v2</html>",
               "api/week.php": "<?php week v2"})
    make_dist(dist, nb)
    r.files["/www/painel/extra-do-bruno.txt"] = b"manual"
    r.log.clear()
    res = D.deploy(r, dist=dist, log=quiet)
    sent = [p for (op, p) in r.log if op == "write" and not p.endswith(D.MANIFEST)]
    gone = [p for (op, p) in r.log if op == "delete"]
    check("envia só os 4 mudados", sorted(sent) == sorted("/www/painel/" + x for x in
          ["assets/index-bbb.js", "assets/index-bbb.css", "index.html", "api/week.php"]), sent)
    check("apaga os 2 assets antigos", sorted(gone) == ["/www/painel/assets/index-aaa.css", "/www/painel/assets/index-aaa.js"], gone)
    check("apaga depois de enviar", r.log.index(("delete", gone[0])) > r.log.index(("write", "/www/painel/index.html")))
    check("arquivo que o deploy não enviou fica", "/www/painel/extra-do-bruno.txt" in r.files)
    check("cache do servidor fica", "/www/painel/api/_data/x" in r.files)

    print("Falha no meio do envio")

    class Flaky(FakeRemote):
        def write(self, p, data):
            if p.endswith("sw.js"):
                raise OSError("conexão caiu")
            super().write(p, data)

    make_dist(dist, BASE)
    f = Flaky({"/www/painel/" + D.MANIFEST: json.dumps({k: "x" for k in nb}).encode()})
    res = D.deploy(f, dist=dist, log=quiet)
    man = json.loads(f.files["/www/painel/" + D.MANIFEST])
    check("informa o erro", res["errors"] == ["sw.js"])
    check("não apaga nada se faltou arquivo", not any(op == "delete" for op, _ in f.log))
    check("arquivo que falhou fica fora do manifesto (vai de novo)", "sw.js" not in man)
    check("antigos ficam no manifesto (apagados depois)", "assets/index-bbb.js" in man)

    print("dist/ com coisas proibidas")
    for name, extra in [("secrets.json", {"api/secrets.json": "{}"}), ("log", {"api/painel.log": "x"}),
                        ("_data", {"api/_data/c.json": "{}"}), ("mock", {"assets/m.js": "MockLinkTokenTeste"})]:
        make_dist(dist, {**BASE, **extra})
        try:
            D.deploy(FakeRemote(), dist=dist, simulate=True, log=quiet)
            check(f"para com {name}", False)
        except D.DeployError:
            check(f"para com {name}", True)
    make_dist(dist, {"assets/a.js": "x"})
    try:
        D.local_files(dist)
        check("para sem index.html", False)
    except D.DeployError:
        check("para sem index.html", True)
    make_dist(dist, BASE)
    try:
        D.deploy(type("NoWww", (FakeRemote,), {"is_dir": lambda s, p: False})(),
                 dist=dist, log=quiet)
        check("para se /www não existe", False)
    except D.DeployError:
        check("para se /www não existe", True)

    print("Segredos")
    sec = os.path.join(tmp, "secrets.json")
    good = {"notion_token": "ntn_" + "x" * 40, "notion_version": "2026-12-01",
            "data_sources": {"Clientes": "a", "Posts": "b", "Gravações": "c", "Sugestões": ""}, "hmac_key": "k" * 64}
    json.dump(good, open(sec, "w", encoding="utf-8"))
    s = FakeRemote()
    D.upload_secrets(s, simulate=True, log=quiet, path=sec)
    check("simulação não grava", s.log == [])
    out = []
    D.upload_secrets(s, log=out.append, path=sec)
    w = [p for op, p in s.log if op == "write"]
    check("só /painel_private/secrets.json", w == ["/painel_private/secrets.json"], w)
    check("cria /painel_private/data", "/painel_private/data" in s.dirs)
    check("nada em /www", not any(p.startswith("/www") for _, p in s.log))
    check("nunca imprime o token", not any("ntn_" in line or "kkkk" in line for line in out))
    for name, bad in [("token vazio", {**good, "notion_token": ""}), ("hmac curta", {**good, "hmac_key": "k" * 10}),
                      ("chave extra (ex.: senha do FTP)", {**good, "ftp_password": "x"}),
                      ("sem Posts", {**good, "data_sources": {"Clientes": "a", "Gravações": "c"}})]:
        json.dump(bad, open(sec, "w", encoding="utf-8"))
        try:
            D.upload_secrets(FakeRemote(), simulate=True, log=quiet, path=sec)
            check(f"recusa {name}", False)
        except D.DeployError:
            check(f"recusa {name}", True)
finally:
    shutil.rmtree(tmp, ignore_errors=True)

print(f"\n{ok} ok · {fail} falhas")
sys.exit(1 if fail else 0)
