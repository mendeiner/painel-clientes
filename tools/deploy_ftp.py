#!/usr/bin/env python3
"""Deploy do painel para a KingHost (FTP com TLS). Adaptado do deploy do portfolio-v3.

  python tools/deploy_ftp.py --simular            # só lista o que faria (lê o manifesto do servidor, não grava nada)
  python tools/deploy_ftp.py --simular --offline  # idem, sem conectar (como se fosse o primeiro deploy)
  python tools/deploy_ftp.py                      # envia dist/ para /www/painel/
  python tools/deploy_ftp.py --segredos [--simular]  # envia private/secrets.json para /painel_private/ (separado, raro)
  python tools/deploy_ftp.py --metricas [--simular]  # envia private/metricas_importar.json para /painel_private/ (6.9)

Regras (ROADMAP 1.9):
- Só escreve dentro de /www/painel/ (deploy) ou /painel_private/ (só com --segredos ou --metricas). Nunca no portfolio.
- Nunca toca /www/painel/api/_data/ nem /painel_private/data/ (cache e log do servidor).
- Só apaga arquivos que ELE MESMO enviou antes (listados no manifesto antigo) e que sumiram do dist/.
- Antes de enviar, roda tools/notion_schema_check.py e para se houver diferenças (R5).
- Senha do FTP: variável FTP_PASSWORD, ou private/ftp_password.txt (gitignored), ou pergunta no terminal. Nunca é impressa.
- TLS verificado antes do login: ftp.brunoedita.com.br é um CNAME para um servidor *.kinghost.net, e o certificado é
  desse nome. O servidor não envia o certificado intermediário: ele vem do endereço AIA do próprio certificado e fica
  em private/ftp_ca.pem. A cadeia precisa chegar a uma raiz do sistema ou do bundle Mozilla do PHP portátil.
  A cadeia parcial fica desligada.
- Se um arquivo falha, index.html / sw.js / manifest.webmanifest NÃO são enviados: o site continua no index antigo.
"""
import getpass
import hashlib
import io
import json
import re
import os
import posixpath
import socket
import ssl
import subprocess
import sys
import tempfile
import urllib.request
from ftplib import FTP_TLS, error_perm

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
PRIVATE = os.path.join(ROOT, "private")

FTP_HOST = "ftp.brunoedita.com.br"
FTP_CERT_DOMAIN = ".kinghost.net"       # o certificado do FTP é *.kinghost.net (o nome real do servidor)
CA_CACHE = os.path.join(PRIVATE, "ftp_ca.pem")
CA_BUNDLE = os.path.join(ROOT, "tools", "php", "cacert.pem")
FTP_USER = "brunoedita"
WEB_ROOT = "/www"                       # portfolio (NUNCA escrever aqui fora de /www/painel)
REMOTE_WEB = "/www/painel"
REMOTE_PRIVATE = "/painel_private"      # acima da raiz web (0.2)
MANIFEST = "painel_deploy_manifest.json"
PROTECTED = ("api/_data",)              # dentro de /www/painel, nunca tocar
JUNK = {".DS_Store", "Thumbs.db", "desktop.ini"}
SECRET_KEYS = {"notion_token", "notion_version", "data_sources", "hmac_key"}
# Fase 3 (opcionais; sem elas a função fica desligada). Cada uma só com estes campos: nada de senha do FTP escondida.
OPTIONAL_SECRETS = {
    "worker_key": None,                                                           # texto, 32+ caracteres (6.7)
    "integracao_key": None,                                                        # texto, 32+ caracteres (6.9.8, n8n)
    "cron_key": None,                                                              # texto, 32+ caracteres (3.2)
    "cron_key_github": None,                                                       # texto, 32+ caracteres (3.2, relógio reserva)
    "alert_email": {"to", "from", "from_name", "transport", "smtp_host", "smtp_port", "smtp_tls_name",
                    "smtp_user", "smtp_pass"},                                     # 3.1
    "vapid": {"public", "private", "subject"},                                     # 3.3
    "google": {"client_email", "private_key", "calendar_id"},                      # 3.5
    "admin": {"token", "pin"},                                                     # 3.6: link + PIN do Bruno
}
# 6.4 / 6.8, conferidas à parte (formato próprio): lista de marcas com regras automáticas e contas do Instagram por marca
PIPELINE_SECRETS = {"pipeline_brands", "instagram", "stories_ate"}   # stories_ate: lib/stories.php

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
    # Só pergunta num terminal de verdade. No Windows, entrada vinda de NUL conta como "terminal" e o getpass
    # ficava esperando para sempre quando rodado por outro programa; com a saída redirecionada, falha na hora.
    if not pw and sys.stdin.isatty() and sys.stdout.isatty():
        pw = getpass.getpass("Senha do FTP (não aparece): ").strip()
    if not pw:
        raise DeployError("sem senha do FTP (FTP_PASSWORD, private/ftp_password.txt ou digite no terminal).")
    return pw


def ftp_server_name(resolve=None):
    """O nome real do servidor (alvo do CNAME), que é o nome no certificado. Só aceita *.kinghost.net."""
    resolve = resolve or socket.gethostbyname_ex
    try:
        canon = resolve(FTP_HOST)[0].lower().rstrip(".")
    except OSError as e:
        raise DeployError(f"sem conexão com {FTP_HOST}: {e} (nada foi enviado)")
    if not canon.endswith(FTP_CERT_DOMAIN) or not canon[:-len(FTP_CERT_DOMAIN)].replace("-", "").isalnum():
        raise DeployError(f"{FTP_HOST} aponta para {canon!r}, não para um servidor KingHost. Nada foi enviado.")
    return canon


def tls_context(intermediate_pem=None):
    """Verifica o nome e exige uma cadeia completa até uma raiz confiável."""
    ctx = ssl.create_default_context()
    ctx.verify_flags &= ~getattr(ssl, "VERIFY_X509_PARTIAL_CHAIN", 0)
    if os.path.isfile(CA_BUNDLE):
        ctx.load_verify_locations(cafile=CA_BUNDLE)
    if intermediate_pem:
        ctx.load_verify_locations(cadata=intermediate_pem)
    return ctx


def tls_handshake(host, ctx):
    """Conecta e faz AUTH TLS (verificando o certificado). Ainda sem login."""
    ftp = FTP_TLS(context=ctx, timeout=60)
    ftp.connect(host, 21)
    try:
        ftp.auth()
    except Exception:
        ftp.close()
        raise
    return ftp


def read_ca_cache():
    try:
        with open(CA_CACHE, encoding="ascii") as f:
            return f.read()
    except OSError:
        return None


def fetch_intermediate(host):
    """Baixa o intermediário indicado no próprio certificado (AIA). Seguro: ele ainda precisa fechar a cadeia
    até uma raiz confiável, e a cadeia parcial está desligada. Guarda em private/ftp_ca.pem."""
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE   # só para LER o certificado; nenhuma senha passa por esta conexão
    ftp = tls_handshake(host, ctx)
    der = ftp.sock.getpeercert(binary_form=True)
    ftp.close()
    fd, tmp = tempfile.mkstemp(suffix=".pem")
    try:
        with os.fdopen(fd, "w", encoding="ascii") as f:
            f.write(ssl.DER_cert_to_PEM_cert(der))
        urls = ssl._ssl._test_decode_cert(tmp).get("caIssuers") or ()
    finally:
        os.remove(tmp)
    url = next((u for u in urls if u.startswith(("http://", "https://"))), None)
    if not url:
        raise DeployError("o certificado do FTP não indica o intermediário (AIA). Nada foi enviado.")
    raw = urllib.request.urlopen(url, timeout=30).read(65536)
    pem = raw.decode("ascii") if raw.startswith(b"-----BEGIN") else ssl.DER_cert_to_PEM_cert(raw)
    os.makedirs(PRIVATE, exist_ok=True)
    with open(CA_CACHE, "w", encoding="ascii") as f:
        f.write(pem)
    return pem


class Remote:
    """FTP com TLS, caminhos absolutos, reconecta uma vez se a conexão cair."""

    def __init__(self, password):
        self._pw = password
        self._made = set()
        self.ftp = self._connect()

    def _connect(self):
        try:
            return self._open()
        except ssl.SSLCertVerificationError as e:
            raise DeployError(f"o certificado do FTP não confere ({e.verify_message}). A senha NÃO foi enviada (nada foi enviado).")
        except error_perm as e:
            code = str(e)[:3]
            if code in ("530", "430"):
                raise DeployError("o FTP recusou o login: senha errada? (nada foi enviado)")
            raise DeployError(f"o FTP recusou a conexão: {str(e)[:120]} (nada foi enviado)")
        except (OSError, EOFError) as e:
            raise DeployError(f"sem conexão com {FTP_HOST}: {e} (nada foi enviado)")

    def _open(self):
        host = ftp_server_name()
        try:
            ftp = tls_handshake(host, tls_context(read_ca_cache()))
        except ssl.SSLCertVerificationError as e:
            if e.verify_code != 20:   # 20 = falta o intermediário; qualquer outro erro (nome, validade…) para aqui
                raise
            ftp = tls_handshake(host, tls_context(fetch_intermediate(host)))
        # Só depois do certificado conferido:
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
        def get():
            buf = io.BytesIO()   # novo a cada tentativa: um RETR que caiu no meio não deixa bytes pela metade
            self.ftp.retrbinary(f"RETR {path}", buf.write)
            return buf.getvalue()
        try:
            return self._retry(get)
        except error_perm:
            return None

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
        return {"uploads": uploads, "deletes": deletes, "errors": [], "skipped": [], "partial": False}

    done = {r: h for r, h in old.items() if r in local}   # o que já estava lá e continua
    errors, skipped = [], []
    for r in uploads:
        if errors and r in LAST:
            # index.html / sw.js / manifest só vão quando tudo que eles referenciam chegou. Ficam com o hash antigo
            # no manifesto (ou fora dele): o próximo deploy envia de novo.
            skipped.append(r)
            log(f"  PULADO  {r} (um arquivo antes falhou: o site continua com o {r} antigo)")
            continue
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
    sent = len(uploads) - len(errors) - len(skipped)
    log(f"Enviados: {sent} · apagados: {0 if errors else len(deletes)} · erros: {len(errors)} · pulados: {len(skipped)}")
    if errors:
        log("Deploy PARCIAL: " + (f"{sent} arquivo(s) novo(s) já estão no ar, mas " if sent else "")
            + "o index.html antigo continua valendo. Rode o deploy de novo.")
    return {"uploads": uploads, "deletes": deletes, "errors": errors, "skipped": skipped, "partial": bool(errors) and sent > 0}


def secrets_payload(path=None):
    path = path or os.path.join(PRIVATE, "secrets.json")
    if not os.path.isfile(path):
        raise DeployError("private/secrets.json não existe.")
    data = json.load(open(path, encoding="utf-8"))
    extra = set(data) - SECRET_KEYS - set(OPTIONAL_SECRETS) - PIPELINE_SECRETS
    if extra:
        raise DeployError(f"secrets.json tem chaves inesperadas: {sorted(extra)}. "
                          f"Só vão {sorted(SECRET_KEYS)} e, opcionais, {sorted(OPTIONAL_SECRETS)}.")
    for key, fields in OPTIONAL_SECRETS.items():
        if key not in data:
            continue
        v = data[key]
        if fields is None:
            if not isinstance(v, str) or len(v) < 32:
                raise DeployError(f"{key} precisa ser um texto com 32+ caracteres.")
            continue
        if not isinstance(v, dict):
            raise DeployError(f"{key} precisa ser um objeto {{...}}.")
        if set(v) - fields:
            raise DeployError(f"{key} tem campos inesperados: {sorted(set(v) - fields)}. Só vão {sorted(fields)}.")
    adm = data.get("admin")
    if adm is not None and not (re.fullmatch(r"[A-Za-z0-9]{32,64}", str(adm.get("token", "")))
                                and re.fullmatch(r"[0-9]{4}", str(adm.get("pin", "")))):
        raise DeployError("admin precisa de token (32 a 64 letras/números) e pin (4 dígitos).")
    marcas = data.get("pipeline_brands", [])
    if not isinstance(marcas, list) or not all(isinstance(m, str) and re.fullmatch(r"[0-9a-f]{32}", m) for m in marcas):
        raise DeployError("pipeline_brands precisa ser uma lista de IDs de marca (32 letras/números cada).")
    contas = data.get("instagram", {})
    if not isinstance(contas, dict):
        raise DeployError("instagram precisa ser um objeto {marca: {...}}.")
    for marca, c in contas.items():
        if not re.fullmatch(r"[0-9a-f]{32}", marca) or not isinstance(c, dict) or set(c) - {"user_id", "token"} \
                or not re.fullmatch(r"[0-9]{5,30}", str(c.get("user_id", ""))) or len(str(c.get("token", ""))) < 20:
            raise DeployError("instagram: cada marca precisa só de user_id e token.")
    if data.get("cron_key_github") and data["cron_key_github"] == data.get("cron_key"):
        raise DeployError("cron_key_github precisa ser diferente de cron_key.")
    regras = data.get("stories_ate", {})
    dia = r"\d{4}-\d{2}-\d{2}"
    if not isinstance(regras, dict) or not all(
            re.fullmatch(r"[0-9a-f]{32}", m) and isinstance(r, dict) and set(r) <= {"ate", "dias", "fechado"}
            and re.fullmatch(r"(0[1-9]|1\d|2[0-2]):[0-5]\d", str(r.get("ate", "")))
            and isinstance(r.get("dias"), list) and r["dias"] and all(type(d) is int and 1 <= d <= 7 for d in r["dias"])
            and isinstance(r.get("fechado", []), list)
            and all(isinstance(f, list) and len(f) == 2 and all(re.fullmatch(dia, str(x)) for x in f) and f[0] <= f[1] for f in r.get("fechado", []))
            for m, r in regras.items()):
        raise DeployError('stories_ate: cada marca precisa de ate ("12:00"), dias (1 = segunda … 7 = domingo) e, opcional, fechado [["AAAA-MM-DD", "AAAA-MM-DD"]].')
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


def upload_metrics(remote, simulate=False, log=print, path=None):
    """6.9: números lidos no Business Suite. O cron "metricas" os guarda na próxima corrida."""
    path = path or os.path.join(PRIVATE, "metricas_importar.json")
    if not os.path.isfile(path):
        raise DeployError("private/metricas_importar.json não existe.")
    with open(path, encoding="utf-8") as f:
        data = json.load(f)
    if set(data) != {"lida", "posts"} or not isinstance(data["lida"], int) or not data["posts"] or not all(
            re.fullmatch(r"[0-9]{5,30}", str(p.get("id", ""))) and all(isinstance(v, int) for k, v in p.items() if k != "id") for p in data["posts"]):
        raise DeployError("metricas_importar.json: formato inesperado.")
    target = f"{REMOTE_PRIVATE}/metricas_importar.json"
    log(f"  ENVIAR  {target} ({len(data['posts'])} posts)")
    if simulate:
        log("(simulação: nada foi gravado)")
        return
    remote.mkdirs(REMOTE_PRIVATE)
    remote.write(target, json.dumps(data).encode("utf-8"))
    log("Números enviados.")


OPTIONS = {"--simular", "--offline", "--segredos", "--metricas"}


def main(argv):
    # Opção desconhecida (--help, erro de digitação como --simula) NUNCA vira deploy de verdade.
    if any(a in ("-h", "--help", "/?") for a in argv):
        print(__doc__.strip())
        return 0
    unknown = [a for a in argv if a not in OPTIONS]
    if unknown:
        print(f"✗ opção desconhecida: {' '.join(unknown)} (nada foi feito).\n\n{__doc__.strip()}", file=sys.stderr)
        return 2
    simulate = "--simular" in argv
    offline = "--offline" in argv
    try:
        if offline and not simulate:
            raise DeployError("--offline só existe com --simular.")
        if "--metricas" in argv and "--segredos" in argv:
            raise DeployError("--metricas e --segredos: um de cada vez.")
        if "--segredos" in argv or "--metricas" in argv:
            remote = None if simulate and offline else Remote(ftp_password())
            try:
                (upload_metrics if "--metricas" in argv else upload_secrets)(remote, simulate)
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
