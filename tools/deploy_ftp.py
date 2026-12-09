#!/usr/bin/env python3
"""Deploy do painel para a KingHost (FTP com TLS). Adaptado do deploy do portfolio-v3.

  python tools/deploy_ftp.py --simular            # só lista o que faria (lê o manifesto do servidor, não grava nada)
  python tools/deploy_ftp.py --simular --offline  # idem, sem conectar (como se fosse o primeiro deploy)
  python tools/deploy_ftp.py                      # envia dist/ para /www/painel/
  python tools/deploy_ftp.py --segredos [--simular]  # envia private/secrets.json para /painel_private/ (separado, raro)

Regras (ROADMAP 1.9):
- Só escreve dentro de /www/painel/ (deploy) ou /painel_private/ (só com --segredos). Nunca no portfolio.
- Nunca toca /www/painel/api/_data/ nem /painel_private/data/ (cache e log do servidor).
- Só apaga arquivos que ELE MESMO enviou antes (listados no manifesto antigo) e que sumiram do dist/.
- Antes de enviar, roda tools/notion_schema_check.py e para se houver diferenças (R5).
- Senha do FTP: variável FTP_PASSWORD, ou private/ftp_password.txt (gitignored), ou pergunta no terminal. Nunca é impressa.
"""
import getpass
import hashlib
import io
import json
import os
import posixpath
import ssl
import subprocess
import sys
from ftplib import FTP_TLS, error_perm

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
PRIVATE = os.path.join(ROOT, "private")

FTP_HOST = "ftp.brunoedita.com.br"
FTP_USER = "brunoedita"
WEB_ROOT = "/www"                       # portfolio (NUNCA escrever aqui fora de /www/painel)
REMOTE_WEB = "/www/painel"
REMOTE_PRIVATE = "/painel_private"      # acima da raiz web (0.2)
MANIFEST = "painel_deploy_manifest.json"
PROTECTED = ("api/_data",)              # dentro de /www/painel, nunca tocar
JUNK = {".DS_Store", "Thumbs.db", "desktop.ini"}
SECRET_KEYS = {"notion_token", "notion_version", "data_sources", "hmac_key"}

# Enviados por último, nesta ordem: quando index.html muda, tudo que ele referencia já está lá.
LAST = ["manifest.webmanifest", "sw.js", "index.html"]


class DeployError(Exception):
    pass


# ── Caminhos e guardas ──────────────────────────────────────────────────────

def web_path(rel):
    """Caminho remoto de um arquivo do dist/. Recusa qualquer coisa fora de /www/painel ou em api/_data."""
    if not rel or rel.startswith("/") or "\\" in rel:
        raise DeployError(f"caminho inválido: {rel!r}")
    full = posixpath.normpath(posixpath.join(REMOTE_WEB, rel))
    if not full.startswith(REMOTE_WEB + "/"):
        raise DeployError(f"fora de {REMOTE_WEB}/: {rel!r}")
    inner = full[len(REMOTE_WEB) + 1:]
    for p in PROTECTED:
        if inner == p or inner.startswith(p + "/"):
            raise DeployError(f"pasta protegida ({p}): {rel!r}")
    return full


def md5(path):
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def local_files(dist=DIST):
    """{caminho relativo: md5} de tudo em dist/. Para se achar algo que não deveria ser publicado."""
    if not os.path.isfile(os.path.join(dist, "index.html")):
        raise DeployError("dist/index.html não existe. Rode npm run build antes.")
    out = {}
    for base, dirs, files in os.walk(dist):
        dirs.sort()
        for name in sorted(files):
            if name in JUNK or name.startswith("._"):
                continue
            rel = os.path.relpath(os.path.join(base, name), dist).replace(os.sep, "/")
            low = rel.lower()
            if (low.endswith("secrets.json") or low.endswith(".log") or "/_data/" in "/" + low
                    or low.startswith("fixtures/") or "/fixtures/" in low):
                raise DeployError(f"dist/ tem um arquivo que não pode ir ao ar: {rel}")
            web_path(rel)  # guarda
            out[rel] = md5(os.path.join(base, name))
    # Build de teste (mock) nunca vai ao ar
    for rel in out:
        if rel.endswith((".js", ".html")):
            with open(os.path.join(dist, rel), "rb") as f:
                if b"MockLinkToken" in f.read():
                    raise DeployError(f"dist/{rel} contém dados de teste (mock). Rode npm run build de novo.")
    return out


def order_key(rel):
    if rel == ".htaccess":
        return (0, rel)        # primeiro: HTTPS e bloqueios valem desde o início
    if rel in LAST:
        return (2, LAST.index(rel))
    return (1, rel)


def make_plan(local, old_manifest):
    uploads = sorted([r for r, h in local.items() if old_manifest.get(r) != h], key=order_key)
    deletes = sorted(r for r in old_manifest if r not in local)
    for r in uploads + deletes:
        web_path(r)
    return uploads, deletes


# ── FTP ─────────────────────────────────────────────────────────────────────

def ftp_password():
    pw = os.environ.get("FTP_PASSWORD", "").strip()
    if not pw:
        f = os.path.join(PRIVATE, "ftp_password.txt")
        if os.path.isfile(f):
            pw = open(f, encoding="utf-8").read().strip()
    if not pw and sys.stdin.isatty():
        pw = getpass.getpass("Senha do FTP (não aparece): ").strip()
    if not pw:
        raise DeployError("sem senha do FTP (FTP_PASSWORD, private/ftp_password.txt ou digite no terminal).")
    return pw


class Remote:
    """FTP com TLS, caminhos absolutos, reconecta uma vez se a conexão cair."""

    def __init__(self, password):
        self._pw = password
        self._made = set()
        self.ftp = self._connect()

    def _connect(self):
        try:
            return self._open()
        except error_perm as e:
            code = str(e)[:3]
            if code in ("530", "430"):
                raise DeployError("o FTP recusou o login: senha errada? (nada foi enviado)")
            raise DeployError(f"o FTP recusou a conexão: {str(e)[:120]} (nada foi enviado)")
        except (OSError, EOFError) as e:
            raise DeployError(f"sem conexão com {FTP_HOST}: {e} (nada foi enviado)")

    def _open(self):
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        ftp = FTP_TLS(context=ctx, timeout=60)
        ftp.connect(FTP_HOST, 21)
        ftp.login(FTP_USER, self._pw)
        ftp.prot_p()
        ftp.set_pasv(True)
        return ftp

    def _retry(self, fn):
        try:
            return fn()
        except error_perm:
            raise
        except Exception:
            try:
                self.ftp.close()
            except Exception:
                pass
            self.ftp = self._connect()
            return fn()

    def is_dir(self, path):
        cur = self.ftp.pwd()
        try:
            self.ftp.cwd(path)
            return True
        except error_perm:
            return False
        finally:
            self.ftp.cwd(cur)

    def read(self, path):
        buf = io.BytesIO()
        try:
            self._retry(lambda: self.ftp.retrbinary(f"RETR {path}", buf.write))
        except error_perm:
            return None
        return buf.getvalue()

    def mkdirs(self, d):
        parts = [p for p in d.split("/") if p]
        cur = ""
        for p in parts:
            cur += "/" + p
            if cur in self._made:
                continue
            try:
                self._retry(lambda: self.ftp.mkd(cur))
            except error_perm:
                pass  # já existe
            self._made.add(cur)

    def write(self, path, data):
        self.mkdirs(posixpath.dirname(path))
        self._retry(lambda: self.ftp.storbinary(f"STOR {path}", io.BytesIO(data)))

    def delete(self, path):
        try:
            self._retry(lambda: self.ftp.delete(path))
        except error_perm:
            pass  # já não existe

    def close(self):
        try:
            self.ftp.quit()
        except Exception:
            pass


# ── Ações ───────────────────────────────────────────────────────────────────

def schema_check():
    print("Conferindo o Notion (notion_schema_check.py)…")
    r = subprocess.run([sys.executable, os.path.join(ROOT, "tools", "notion_schema_check.py")], cwd=ROOT)
    if r.returncode != 0:
        raise DeployError("o Notion tem diferenças do que o painel espera. Nada foi enviado (R5).")


def read_manifest(remote):
    if remote is None:
        return {}
    raw = remote.read(f"{REMOTE_WEB}/{MANIFEST}")
    if raw is None:
        return {}
    try:
        data = json.loads(raw.decode("utf-8"))
        return {k: v for k, v in data.items() if isinstance(k, str) and isinstance(v, str)}
    except Exception:
        raise DeployError("o manifesto no servidor está ilegível. Pare e confira antes de enviar.")


def deploy(remote, dist=DIST, simulate=False, log=print):
    """Envia dist/ para /www/painel. remote=None só é aceito em simulação (= primeiro deploy)."""
    local = local_files(dist)
    if remote is not None and not remote.is_dir(WEB_ROOT):
        raise DeployError(f"{WEB_ROOT} não encontrado no FTP: servidor diferente do esperado.")
    old = read_manifest(remote)
    uploads, deletes = make_plan(local, old)
    log(f"Manifesto no servidor: {len(old)} arquivos" if old else "Sem manifesto no servidor: primeiro deploy")
    for r in uploads:
        log(f"  ENVIAR  {web_path(r)}")
    for r in deletes:
        log(f"  APAGAR  {web_path(r)}")
    log(f"Enviar: {len(uploads)} · apagar: {len(deletes)} · iguais: {len(local) - len(uploads)}")
    if simulate:
        log("(simulação: nada foi gravado)")
        return {"uploads": uploads, "deletes": deletes, "errors": []}

    done = {r: h for r, h in old.items() if r in local}   # o que já estava lá e continua
    errors = []
    for r in uploads:
        try:
            with open(os.path.join(dist, r), "rb") as f:
                remote.write(web_path(r), f.read())
            done[r] = local[r]
            log(f"  ok  {r}")
        except Exception as e:
            errors.append(r)
            done.pop(r, None)  # tenta de novo no próximo deploy
            log(f"  FALHOU  {r}: {e}")
    if not errors:  # só limpa os antigos quando o novo está completo
        for r in deletes:
            remote.delete(web_path(r))
            log(f"  apagado  {r}")
    else:
        for r in deletes:
            done[r] = old[r]   # ficam no manifesto, apagados no próximo deploy completo
    remote.write(f"{REMOTE_WEB}/{MANIFEST}", json.dumps(done, indent=0, sort_keys=True).encode("utf-8"))
    log(f"Enviados: {len(uploads) - len(errors)} · apagados: {0 if errors else len(deletes)} · erros: {len(errors)}")
    return {"uploads": uploads, "deletes": deletes, "errors": errors}


def secrets_payload(path=None):
    path = path or os.path.join(PRIVATE, "secrets.json")
    if not os.path.isfile(path):
        raise DeployError("private/secrets.json não existe.")
    data = json.load(open(path, encoding="utf-8"))
    extra = set(data) - SECRET_KEYS
    if extra:
        raise DeployError(f"secrets.json tem chaves inesperadas: {sorted(extra)}. Só vão {sorted(SECRET_KEYS)}.")
    missing = [k for k in SECRET_KEYS if not data.get(k)]
    ds = data.get("data_sources") or {}
    missing += [f"data_sources.{k}" for k in ("Clientes", "Posts", "Gravações") if not ds.get(k)]
    if missing:
        raise DeployError(f"secrets.json incompleto: {missing}")
    if len(data["hmac_key"]) < 32:
        raise DeployError("hmac_key curta demais (mínimo 32).")
    return json.dumps(data, ensure_ascii=False, indent=2).encode("utf-8")


def upload_secrets(remote, simulate=False, log=print, path=None):
    payload = secrets_payload(path)
    target = f"{REMOTE_PRIVATE}/secrets.json"
    log(f"  ENVIAR  {target} ({len(payload)} bytes, conteúdo não exibido)")
    log(f"  PASTA   {REMOTE_PRIVATE}/data")
    if simulate:
        log("(simulação: nada foi gravado)")
        return
    remote.mkdirs(REMOTE_PRIVATE)
    remote.mkdirs(f"{REMOTE_PRIVATE}/data")
    remote.write(target, payload)
    log("Segredos enviados.")


def main(argv):
    simulate = "--simular" in argv
    offline = "--offline" in argv
    try:
        if offline and not simulate:
            raise DeployError("--offline só existe com --simular.")
        if "--segredos" in argv:
            remote = None if simulate and offline else Remote(ftp_password())
            try:
                upload_secrets(remote, simulate)
            finally:
                if remote:
                    remote.close()
            return 0
        if not simulate:
            schema_check()
        remote = None if offline else Remote(ftp_password())
        try:
            res = deploy(remote, simulate=simulate)
        finally:
            if remote:
                remote.close()
        return 1 if res["errors"] else 0
    except DeployError as e:
        print(f"✗ {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
