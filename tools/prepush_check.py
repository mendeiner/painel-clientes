"""Varredura de segurança antes de cada push (o repositório é PÚBLICO).

Uso:  python tools/prepush_check.py            (verifica arquivos + histórico do git)
      python tools/prepush_check.py --offline  (não consulta o Notion)

Procura, em todos os arquivos que iriam para o GitHub E em todo o histórico de commits:
  - chaves do Notion (ntn_… / secret_…), a chave real e a chave HMAC de private/secrets.json
  - a senha do FTP (de portfolio-v3/.kinghost-ftp.local.json, se existir)
  - Token e ICS Token de TODOS os clientes cadastrados no Notion
  - nomes dos clientes piloto (private/pilots.json)
  - chaves privadas (BEGIN PRIVATE KEY)
Mostra só arquivo:linha e o TIPO do achado. Nunca imprime o segredo.
Sai com código 1 se achar algo (o launcher e o hook de pre-push travam o envio).
"""
import json
import os
import re
import subprocess
import sys
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PRIVATE = os.path.join(RAIZ, "private")
FTP_JSON = os.path.join(os.path.dirname(RAIZ), "portfolio-v3", ".kinghost-ftp.local.json")


def git(*args):
    r = subprocess.run(["git", *args], cwd=RAIZ, capture_output=True)
    if r.returncode != 0:
        sys.exit("✗ git falhou: " + r.stderr.decode("utf-8", "replace").strip())
    return r.stdout.decode("utf-8", "replace")


def ler_json(caminho):
    try:
        with open(caminho, encoding="utf-8") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def tokens_do_notion(cfg):
    """Token e ICS Token de todos os clientes (só leitura)."""
    ds = (cfg.get("data_sources") or {}).get("Clientes")
    if not (cfg.get("notion_token") and ds):
        return [], "sem secrets.json/IDs: tokens dos clientes NÃO verificados"
    h = {"Authorization": f"Bearer {cfg['notion_token']}", "Notion-Version": cfg.get("notion_version", "2026-12-01"),
         "Content-Type": "application/json"}
    out, cursor = [], None
    try:
        while True:
            corpo = {"page_size": 100}
            if cursor:
                corpo["start_cursor"] = cursor
            url = f"https://api.notion.com/v1/data_sources/{ds}/query?filter_properties[]=Token&filter_properties[]=ICS%20Token"
            req = urllib.request.Request(url, data=json.dumps(corpo).encode(), headers=h, method="POST")
            with urllib.request.urlopen(req, timeout=20) as r:
                d = json.load(r)
            for pg in d.get("results", []):
                for nome in ("Token", "ICS Token"):
                    v = "".join(x.get("plain_text", "") for x in pg.get("properties", {}).get(nome, {}).get("rich_text", []))
                    if len(v.strip()) >= 16:
                        out.append((f"{nome} de cliente", v.strip()))
            if not d.get("has_more"):
                return out, None
            cursor = d.get("next_cursor")
    except Exception as e:  # noqa: BLE001
        return out, f"Notion inacessível ({type(e).__name__}): tokens dos clientes NÃO verificados"


def main():
    offline = "--offline" in sys.argv
    cfg = ler_json(os.path.join(PRIVATE, "secrets.json"))
    pilotos = ler_json(os.path.join(PRIVATE, "pilots.json")).get("pilot_clients", [])

    exatos = []  # (tipo, valor) procurados literalmente
    if cfg.get("notion_token"):
        exatos.append(("chave do Notion (secrets.json)", cfg["notion_token"]))
    if cfg.get("hmac_key"):
        exatos.append(("chave HMAC das sessões (secrets.json)", cfg["hmac_key"]))
    ftp = ler_json(FTP_JSON).get("password")
    if ftp:
        exatos.append(("senha do FTP", ftp))
    avisos = []
    if not offline:
        toks, aviso = tokens_do_notion(cfg)
        exatos += toks
        if aviso:
            avisos.append(aviso)
    else:
        avisos.append("--offline: tokens dos clientes NÃO verificados")

    padroes = [
        ("chave do Notion (ntn_)", re.compile(r"ntn_[A-Za-z0-9]{20,}")),
        ("chave antiga do Notion (secret_)", re.compile(r"secret_[A-Za-z0-9]{30,}")),
        # cabeçalho PEM seguido do conteúdo da chave (quebra de linha real ou "\n" escrito, depois 40+ base64);
        # o cabeçalho sozinho (código que monta um PEM, chave falsa de teste) não é segredo
        ("chave privada", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----(?:\r?\n|(?:\\r)?\\n)[A-Za-z0-9+/=]{40,}")),
    ] + [(f"nome de cliente piloto", re.compile(re.escape(n), re.I)) for n in pilotos]

    def varrer(texto, onde):
        achados = []
        for i, linha in enumerate(texto.splitlines(), 1):
            for tipo, rx in padroes:
                if rx.search(linha):
                    achados.append(f"{onde}:{i}  →  {tipo}")
            for tipo, v in exatos:
                if v and v in linha:
                    achados.append(f"{onde}:{i}  →  {tipo}")
        return achados

    achados = []
    # 1) arquivos que iriam para o GitHub (rastreados + novos não ignorados)
    arquivos = [f for f in git("ls-files", "-co", "--exclude-standard", "-z").split("\0") if f]
    for f in arquivos:
        p = os.path.join(RAIZ, f)
        if not os.path.isfile(p) or os.path.getsize(p) > 5_000_000:
            continue
        with open(p, "rb") as fh:
            dados = fh.read()
        if b"\0" in dados[:8000]:
            continue  # binário
        achados += varrer(dados.decode("utf-8", "replace"), f)

    # 2) histórico completo de commits (o que já foi commitado fica para sempre se for publicado)
    tem_commits = subprocess.run(["git", "rev-parse", "--verify", "HEAD"], cwd=RAIZ, capture_output=True).returncode == 0
    if tem_commits:
        hist = git("log", "--all", "-p", "--no-color", "--format=COMMIT %h")
        commit = "?"
        for linha in hist.splitlines():
            if linha.startswith("COMMIT "):
                commit = linha.split()[1]
                continue
            if linha.startswith("+") and not linha.startswith("+++"):
                for a in varrer(linha[1:], f"histórico {commit}"):
                    achados.append(a.replace(":1  →", "  →"))

    for a in avisos:
        print("⚠", a)
    print(f"Verificados: {len(arquivos)} arquivos" + (" + histórico de commits" if tem_commits else " (ainda sem commits)"))
    if achados:
        print(f"\n✗ BLOQUEADO: {len(achados)} problema(s). Nada foi enviado.")
        for a in sorted(set(achados)):
            print("  ✗", a)
        sys.exit(1)
    print("✓ Limpo: nenhum segredo, token ou nome de cliente encontrado.")


if __name__ == "__main__":
    main()
