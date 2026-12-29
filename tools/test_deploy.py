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

    print("Falha num asset: index.html / sw.js / manifest NÃO vão (o index antigo continua valendo)")

    class FailAsset(FakeRemote):
        def write(self, p, data):
            if p.endswith("assets/index-bbb.js"):
                raise OSError("552 sem espaço")
            super().write(p, data)

    make_dist(dist, BASE)
    fa = FailAsset()
    D.deploy(fa, dist=dist, log=quiet)            # servidor no v1
    old_man = json.loads(fa.files["/www/painel/" + D.MANIFEST])
    make_dist(dist, nb)                           # novo build: index.html v2 aponta para assets/index-bbb.js
    fa.log.clear()
    out = []
    res = D.deploy(fa, dist=dist, log=out.append)
    sent = [p for (op, p) in fa.log if op == "write" and not p.endswith(D.MANIFEST)]
    check("informa o erro do asset", res["errors"] == ["assets/index-bbb.js"], res["errors"])
    check("index.html NÃO foi enviado", "/www/painel/index.html" not in sent, sent)
    check("index.html no servidor continua o v1", fa.files["/www/painel/index.html"] == b"<html>v1</html>")
    check("sw.js e manifest.webmanifest só iriam depois: pulados se mudaram",
          all(x not in res["skipped"] or "/www/painel/" + x not in sent for x in D.LAST))
    check("index.html listado como pulado", "index.html" in res["skipped"], res["skipped"])
    check("os outros arquivos foram (CSS, PHP)", "/www/painel/assets/index-bbb.css" in sent and "/www/painel/api/week.php" in sent)
    check("resultado marcado como parcial", res["partial"] is True)
    check("o log diz que é parcial e que o index antigo vale", any("PARCIAL" in line and "index.html antigo" in line for line in out))
    man = json.loads(fa.files["/www/painel/" + D.MANIFEST])
    check("manifesto mantém o hash antigo do index.html (vai de novo no próximo deploy)", man.get("index.html") == old_man["index.html"])
    check("não apaga os assets antigos", "/www/painel/assets/index-aaa.js" in fa.files)
    fa.__class__ = FakeRemote                     # o problema foi resolvido
    fa.log.clear()
    res = D.deploy(fa, dist=dist, log=quiet)
    sent = [p for (op, p) in fa.log if op == "write" and not p.endswith(D.MANIFEST)]
    check("próximo deploy envia o asset e o index.html, index por último",
          not res["errors"] and sent[-1] == "/www/painel/index.html" and "/www/painel/assets/index-bbb.js" in sent, sent)

    print("Leitura do manifesto: queda no meio e nova tentativa")

    class HalfFTP:
        def __init__(self):
            self.calls = 0

        def retrbinary(self, cmd, cb):
            self.calls += 1
            cb(b'{"index.html": ')
            if self.calls == 1:
                raise OSError("conexão caiu no meio")
            cb(b'"abc"}')

        def close(self):
            pass

    rem = object.__new__(D.Remote)
    rem.ftp = HalfFTP()
    rem._connect = lambda: rem.ftp
    raw = rem.read("/www/painel/" + D.MANIFEST)
    check("a 2ª tentativa não soma os bytes da 1ª", raw == b'{"index.html": "abc"}', raw)
    check("manifesto lido normalmente", D.read_manifest(type("R", (), {"read": lambda s, p: raw})()) == {"index.html": "abc"})

    print("TLS do FTP: certificado conferido antes da senha")
    import ssl as _ssl
    check("nome real = alvo do CNAME (*.kinghost.net)",
          D.ftp_server_name(lambda h: ("web150.kinghost.net", [h], ["1.2.3.4"])) == "web150.kinghost.net")
    for nome, canon in [("outro domínio", "evil.example.com"), ("kinghost.net.evil.com", "kinghost.net.evil.com"),
                        ("sufixo sem ponto", "evilkinghost.net"), ("subdomínio de outro nível", "a.b.kinghost.net"),
                        ("o próprio nome (sem CNAME)", "ftp.brunoedita.com.br")]:
        try:
            D.ftp_server_name(lambda h, c=canon: (c, [], ["1.2.3.4"]))
            check(f"recusa CNAME para {nome}", False)
        except D.DeployError:
            check(f"recusa CNAME para {nome}", True)
    ctx = D.tls_context()
    check("contexto verifica certificado e nome", ctx.verify_mode == _ssl.CERT_REQUIRED and ctx.check_hostname is True)
    check("cadeia parcial desligada (só raízes do sistema são âncora)",
          not ctx.verify_flags & getattr(_ssl, "VERIFY_X509_PARTIAL_CHAIN", 0))
    check("deploy_ftp.py não desliga a verificação no login",
          "CERT_NONE" not in open(D.__file__, encoding="utf-8").read().split("def fetch_intermediate")[0])

    def cert_err(code, msg):
        e = _ssl.SSLCertVerificationError(1, msg)
        e.verify_code, e.verify_message = code, msg
        return e

    class FakeTLS:
        made = []
        fail = []                       # erros a lançar no auth(), em ordem

        def __init__(self, context=None, timeout=None):
            self.context, self.logged = context, False
            FakeTLS.made.append(self)

        def connect(self, host, port):
            self.host = host

        def auth(self):
            if FakeTLS.fail:
                raise FakeTLS.fail.pop(0)

        def login(self, user, pw):
            self.logged = True

        def prot_p(self):
            pass

        def set_pasv(self, v):
            pass

        def close(self):
            pass

    saved = D.FTP_TLS, D.ftp_server_name, D.fetch_intermediate, D.read_ca_cache
    try:
        D.FTP_TLS = FakeTLS
        D.ftp_server_name = lambda: "web150.kinghost.net"
        D.read_ca_cache = lambda: None
        fetched = []
        D.fetch_intermediate = lambda host: fetched.append(host) or None
        FakeTLS.made, FakeTLS.fail = [], [cert_err(62, "Hostname mismatch")]
        try:
            D.Remote("senha-de-teste")
            check("certificado com nome errado → para", False)
        except D.DeployError as e:
            check("certificado com nome errado → para, sem enviar a senha",
                  not any(t.logged for t in FakeTLS.made) and "NÃO foi enviada" in str(e) and not fetched, str(e))
        FakeTLS.made, FakeTLS.fail = [], [cert_err(20, "unable to get local issuer certificate"),
                                          cert_err(20, "unable to get local issuer certificate")]
        try:
            D.Remote("senha-de-teste")
            check("intermediário baixado e mesmo assim não fecha → para", False)
        except D.DeployError:
            check("intermediário baixado e mesmo assim não fecha → para, sem login",
                  fetched == ["web150.kinghost.net"] and not any(t.logged for t in FakeTLS.made))
        FakeTLS.made, FakeTLS.fail = [], [cert_err(20, "unable to get local issuer certificate")]
        r_ok = D.Remote("senha-de-teste")
        check("sem intermediário em cache → baixa pelo AIA, confere e só então faz login",
              len(FakeTLS.made) == 2 and not FakeTLS.made[0].logged and FakeTLS.made[1].logged and r_ok.ftp.host == "web150.kinghost.net")
    finally:
        D.FTP_TLS, D.ftp_server_name, D.fetch_intermediate, D.read_ca_cache = saved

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
    fase3 = {**good, "cron_key": "c" * 40, "alert_email": {"to": "a@b.c", "from": "p@b.c", "smtp_host": "h", "smtp_port": 587,
             "smtp_user": "p@b.c", "smtp_pass": "x"}, "vapid": {"public": "p", "private": "q", "subject": "mailto:a@b.c"},
             "google": {"client_email": "s@x.iam.gserviceaccount.com", "private_key": "k", "calendar_id": "c"},
             "admin": {"token": "A" * 40, "pin": "4321"}, "pipeline_brands": ["a" * 32],
             "instagram": {"a" * 32: {"user_id": "17840000000000001", "token": "t" * 60}}, "cron_key_github": "g" * 40,
             "stories_ate": {"a" * 32: {"ate": "12:00", "dias": [2, 3, 4], "fechado": [["2026-12-31", "2027-01-04"]]}}}
    json.dump(fase3, open(sec, "w", encoding="utf-8"))
    try:
        D.upload_secrets(FakeRemote(), simulate=True, log=quiet, path=sec)
        check("aceita as chaves opcionais da Fase 3 (cron_key, alert_email, vapid, google, admin)", True)
    except D.DeployError as e:
        check("aceita as chaves opcionais da Fase 3 (cron_key, alert_email, vapid, google, admin)", False, str(e))
    for name, bad in [("token vazio", {**good, "notion_token": ""}), ("hmac curta", {**good, "hmac_key": "k" * 10}),
                      ("chave extra (ex.: senha do FTP)", {**good, "ftp_password": "x"}),
                      ("senha do FTP escondida no alert_email", {**good, "alert_email": {"to": "a@b.c", "ftp_password": "x"}}),
                      ("cron_key curta", {**good, "cron_key": "curta"}),
                      ("vapid que não é objeto", {**good, "vapid": "texto"}),
                      ("admin com token curto", {**good, "admin": {"token": "curto", "pin": "4321"}}),
                      ("admin com PIN de 6 dígitos", {**good, "admin": {"token": "A" * 40, "pin": "123456"}}),
                      ("admin com campo extra", {**good, "admin": {"token": "A" * 40, "pin": "4321", "senha": "x"}}),
                      ("pipeline_brands com um nome", {**good, "pipeline_brands": ["Teste"]}),
                      ("instagram sem token", {**good, "instagram": {"a" * 32: {"user_id": "17840000000000001"}}}),
                      ("instagram com campo extra", {**good, "instagram": {"a" * 32: {"user_id": "17840000000000001", "token": "t" * 60, "senha": "x"}}}),
                      ("relógio reserva com a mesma chave", {**good, "cron_key": "c" * 40, "cron_key_github": "c" * 40}),
                      ("stories sem dias", {**good, "stories_ate": {"a" * 32: {"ate": "12:00"}}}),
                      ("stories com dia 8", {**good, "stories_ate": {"a" * 32: {"ate": "12:00", "dias": [8]}}}),
                      ("stories com hora errada", {**good, "stories_ate": {"a" * 32: {"ate": "meio-dia", "dias": [1]}}}),
                      ("stories fechado ao contrário", {**good, "stories_ate": {"a" * 32: {"ate": "12:00", "dias": [1], "fechado": [["2027-01-04", "2026-12-31"]]}}}),
                      ("sem Posts", {**good, "data_sources": {"Clientes": "a", "Gravações": "c"}})]:
        json.dump(bad, open(sec, "w", encoding="utf-8"))
        try:
            D.upload_secrets(FakeRemote(), simulate=True, log=quiet, path=sec)
            check(f"recusa {name}", False)
        except D.DeployError:
            check(f"recusa {name}", True)

    print("Linha de comando (opção errada nunca vira deploy)")
    import contextlib
    import io as _io
    calls = []
    saved = (D.schema_check, D.ftp_password, D.Remote, D.deploy, D.upload_secrets)

    def _track(name):
        def f(*_a, **_k):
            calls.append(name)
            raise AssertionError(f"{name} não devia ser chamado")
        return f
    D.schema_check, D.ftp_password, D.Remote = _track("schema_check"), _track("ftp_password"), _track("Remote")
    D.deploy, D.upload_secrets = _track("deploy"), _track("upload_secrets")
    try:
        for args, code in [(["--help"], 0), (["-h"], 0), (["--simula"], 2), (["--simular", "--ofline"], 2),
                           (["--segredo"], 2), (["--offline"], 2), (["dist"], 2)]:
            calls.clear()
            buf_out, buf_err = _io.StringIO(), _io.StringIO()
            with contextlib.redirect_stdout(buf_out), contextlib.redirect_stderr(buf_err):
                try:
                    got = D.main(args)
                except AssertionError as e:                # código antigo: seguia para o deploy de verdade
                    got = str(e)
            check(f"{' '.join(args)} → sai com {code}, sem conectar nem conferir o Notion", got == code and calls == [],
                  f"{got} {calls}")
        buf_out, buf_err = _io.StringIO(), _io.StringIO()
        with contextlib.redirect_stdout(buf_out), contextlib.suppress(AssertionError):
            D.main(["--help"])
        check("--help mostra o uso", "--simular" in buf_out.getvalue())
        with contextlib.redirect_stderr(buf_err), contextlib.suppress(AssertionError):
            D.main(["--simula"])
        check("opção errada diz qual e que nada foi feito",
              "--simula" in buf_err.getvalue() and "nada foi feito" in buf_err.getvalue(), buf_err.getvalue()[:80])
    finally:
        D.schema_check, D.ftp_password, D.Remote, D.deploy, D.upload_secrets = saved

    print("Senha do FTP")
    saved_env, saved_priv = os.environ.pop("FTP_PASSWORD", None), D.PRIVATE
    saved_in, saved_out, saved_gp = sys.stdin, sys.stdout, D.getpass.getpass
    asked = []

    class _Tty:
        def __init__(self, tty):
            self.tty = tty

        def isatty(self):
            return self.tty

        def write(self, s):
            return saved_out.write(s)

        def flush(self):
            saved_out.flush()
    try:
        D.PRIVATE = tmp                                        # sem ftp_password.txt
        D.getpass.getpass = lambda *_a, **_k: asked.append(1) or "x"
        sys.stdin, sys.stdout = _Tty(True), _Tty(False)        # ex.: rodado por outro programa, entrada = NUL
        try:
            D.ftp_password()
            check("sem senha e saída redirecionada → falha na hora, sem perguntar", False)
        except D.DeployError:
            check("sem senha e saída redirecionada → falha na hora, sem perguntar", asked == [], asked)
        sys.stdin, sys.stdout = _Tty(True), _Tty(True)
        check("num terminal de verdade, pergunta", D.ftp_password() == "x" and asked == [1], asked)
    finally:
        sys.stdin, sys.stdout, D.getpass.getpass, D.PRIVATE = saved_in, saved_out, saved_gp, saved_priv
        if saved_env is not None:
            os.environ["FTP_PASSWORD"] = saved_env
finally:
    shutil.rmtree(tmp, ignore_errors=True)

print(f"\n{ok} ok · {fail} falhas")
sys.exit(1 if fail else 0)
