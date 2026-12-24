"""Varredura de segurança antes de cada push (o repositório é PÚBLICO).

Uso:  python tools/prepush_check.py            (verifica arquivos + histórico do git)
      python tools/prepush_check.py --offline  (não consulta o Notion)

Procura, em todos os arquivos que iriam para o GitHub E em todo o histórico de commits:
  - chaves do Notion (ntn_… / secret_…) e TODOS os segredos de private/secrets.json, pc_worker.json, cronjob_api_key.txt e youtube_api_key.txt
  - a senha do FTP (FTP_PASSWORD, private/ftp_password.txt ou portfolio-v3/.kinghost-ftp.local.json)
  - de TODOS os clientes no Notion: nome, Token, ICS Token, Código e WhatsApp; e o Endereço das Gravações
  - nomes dos clientes piloto (private/pilots.json) e links do Drive anotados em private/drive-*
  - chaves privadas (BEGIN PRIVATE KEY)
Também abre .xlsx/.docx/.pptx/.zip e lê as mensagens de commit. PIN de 4 dígitos não é procurado (daria alarme falso).
O que não deu para verificar aparece com ⚠ e no resultado final: "Limpo" sozinho quer dizer que tudo foi verificado.
Mostra só arquivo:linha e o TIPO do achado. Nunca imprime o segredo.
Sai com código 1 se achar algo (o launcher e o hook de pre-push travam o envio).
"""
import glob
import io
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request
import zipfile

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
        with open(caminho, encoding="utf-8-sig") as f:
            return json.load(f)
    except (FileNotFoundError, json.JSONDecodeError):
        return {}


def ler_texto(caminho):
    try:
        with open(caminho, encoding="utf-8-sig", errors="replace") as f:
            return f.read()
    except FileNotFoundError:
        return ""


# Em secrets.json, o que NÃO é segredo (ou é curto demais para procurar). Todo o resto é: chave nova já entra na busca.
NAO_SEGREDO = {"notion_version", "data_sources", "public", "subject", "pin", "to", "from", "calendar_id"}


def segredos_de(valor, nome=""):
    if isinstance(valor, dict):
        for k, v in valor.items():
            if k not in NAO_SEGREDO:
                yield from segredos_de(v, f"{nome}.{k}" if nome else k)
    elif isinstance(valor, list):
        for v in valor:
            yield from segredos_de(v, nome)
    elif isinstance(valor, str) and len(valor) >= 16:
        yield nome, valor


def senha_ftp():
    return (os.environ.get("FTP_PASSWORD", "").strip() or ler_texto(os.path.join(PRIVATE, "ftp_password.txt")).strip()
            or ler_json(FTP_JSON).get("password"))


def palavra(texto):
    """O texto inteiro, sem estar colado em outra letra ou número."""
    return re.compile(r"(?<!\w)" + re.escape(texto) + r"(?!\w)", re.I)


def texto_prop(prop):
    v = prop.get(prop.get("type", ""))
    return ("".join(x.get("plain_text", "") for x in v) if isinstance(v, list) else v if isinstance(v, str) else "").strip()


def notion_linhas(cfg, base, props):
    """Todas as linhas de uma base (só leitura)."""
    h = {"Authorization": f"Bearer {cfg['notion_token']}", "Notion-Version": cfg.get("notion_version", "2026-12-01"),
         "Content-Type": "application/json"}
    filtro = "&".join("filter_properties[]=" + urllib.parse.quote(p) for p in ["title", *props])   # o título só vem se for pedido
    url = f"https://api.notion.com/v1/data_sources/{cfg['data_sources'][base]}/query?{filtro}"
    corpo = {"page_size": 100}
    while True:
        req = urllib.request.Request(url, data=json.dumps(corpo).encode(), headers=h, method="POST")
        with urllib.request.urlopen(req, timeout=20) as r:
            d = json.load(r)
        yield from d.get("results", [])
        if not d.get("has_more"):
            return
        corpo["start_cursor"] = d["next_cursor"]


def dados_do_notion(cfg):
    """[(tipo, regex)] com os dados reais dos clientes, e um aviso se não deu para ler."""
    out = []
    fontes = cfg.get("data_sources") or {}
    if not (cfg.get("notion_token") and fontes.get("Clientes") and fontes.get("Gravações")):
        return out, "sem secrets.json/IDs: dados dos clientes no Notion"
    sem_nome = 0
    try:
        for pg in notion_linhas(cfg, "Clientes", ["Token", "ICS Token", "Código", "WhatsApp"]):
            pr = pg.get("properties", {})
            nome = next((texto_prop(v) for v in pr.values() if v.get("type") == "title"), "")
            if not nome:
                sem_nome += 1
            if len(nome) >= 4 and not re.match(r"teste\b", nome, re.I):
                out.append(("nome de cliente", palavra(nome)))
            for campo in ("Token", "ICS Token"):
                v = texto_prop(pr.get(campo, {}))
                if len(v) >= 16:
                    out.append((f"{campo} de cliente", re.compile(re.escape(v))))
            cod = texto_prop(pr.get("Código", {}))
            if re.fullmatch(r"\d{6}", cod):
                out.append(("Código de cliente", palavra(cod)))
            fone = re.sub(r"\D", "", texto_prop(pr.get("WhatsApp", {})))
            if len(fone) >= 8:   # os 8 últimos dígitos, com ou sem espaço, traço ou parênteses no meio
                out.append(("WhatsApp de cliente", re.compile(r"[\s().-]*".join(fone[-8:]) + r"(?!\d)")))
        for pg in notion_linhas(cfg, "Gravações", ["Endereço"]):
            pr = pg.get("properties", {})
            titulo = next((texto_prop(v) for v in pr.values() if v.get("type") == "title"), "")
            fim = texto_prop(pr.get("Endereço", {}))
            if len(fim) >= 10 and not re.match(r"teste\b", titulo, re.I):
                out.append(("endereço de gravação", palavra(fim)))
        return out, f"nome de {sem_nome} cliente(s) no Notion (veio vazio)" if sem_nome else None
    except Exception as e:  # noqa: BLE001
        return out, f"Notion inacessível ({type(e).__name__}): dados dos clientes no Notion"


def montar_padroes(offline):
    """(padrões, o que não deu para verificar)"""
    cfg = ler_json(os.path.join(PRIVATE, "secrets.json"))
    faltou = []
    padroes = [
        ("chave do Notion (ntn_)", re.compile(r"ntn_[A-Za-z0-9]{20,}")),
        ("chave antiga do Notion (secret_)", re.compile(r"secret_[A-Za-z0-9]{30,}")),
        # cabeçalho PEM seguido do conteúdo da chave (quebra de linha real ou "\n" escrito, depois 40+ base64);
        # o cabeçalho sozinho (código que monta um PEM, chave falsa de teste) não é segredo
        ("chave privada", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----(?:\r?\n|(?:\\r)?\\n)[A-Za-z0-9+/=]{40,}")),
    ]

    def exato(tipo, v):
        padroes.append((tipo, re.compile(re.escape(v))))

    for arq in ("secrets.json", "pc_worker.json"):
        dados = ler_json(os.path.join(PRIVATE, arq))
        if arq == "pc_worker.json":
            dados = {"worker_key": dados.get("worker_key")}
        elif not dados:
            faltou.append("segredos de private/secrets.json (arquivo ausente ou ilegível)")
        for nome, v in segredos_de(dados):
            exato(f"{nome} ({arq})", v)
    cron = ler_texto(os.path.join(PRIVATE, "cronjob_api_key.txt")).strip()
    if cron:
        exato("chave do cron-job.org", cron)
    youtube = ler_texto(os.path.join(PRIVATE, "youtube_api_key.txt")).strip()
    if youtube:
        exato("chave do YouTube", youtube)
    ftp = senha_ftp()
    if ftp:
        exato("senha do FTP", ftp)
    else:
        faltou.append("senha do FTP (não está salva neste PC)")

    pilotos = ler_json(os.path.join(PRIVATE, "pilots.json")).get("pilot_clients", [])
    if not pilotos:
        faltou.append("nomes dos clientes piloto (private/pilots.json ausente ou vazio)")
    padroes += [("nome de cliente piloto", re.compile(re.escape(n), re.I)) for n in pilotos]
    drive = set()
    for f in glob.glob(os.path.join(PRIVATE, "drive-*")):
        drive |= set(re.findall(r"(?:/d/|/folders/|[?&]id=)([A-Za-z0-9_-]{20,})", ler_texto(f)))
    for i in sorted(drive):
        exato("link privado do Drive", i)

    if offline:
        faltou.append("dados dos clientes no Notion (--offline)")
    else:
        do_notion, aviso = dados_do_notion(cfg)
        padroes += do_notion
        if aviso:
            faltou.append(aviso)
    return padroes, faltou


ZIPS = (".xlsx", ".docx", ".pptx", ".zip")
IMAGENS = (".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".woff", ".woff2")


def textos_de(nome, dados):
    """[(onde, texto)] de um arquivo; None = não dá para ler por dentro."""
    if nome.lower().endswith(ZIPS):
        try:
            out = []
            with zipfile.ZipFile(io.BytesIO(dados)) as z:
                for i in z.infolist():
                    if i.file_size > 20_000_000:
                        return None
                    bruto = z.read(i).decode("utf-8", "replace")
                    out.append((f"{nome}!{i.filename}", bruto))
                    # o Word parte uma palavra em várias tags: procura também só no texto
                    if i.filename.endswith(".xml"):
                        out.append((f"{nome}!{i.filename}", re.sub(r"<[^>]+>", "", bruto)))
            return out
        except (zipfile.BadZipFile, RuntimeError, NotImplementedError):
            return None
    if b"\0" in dados[:8000]:
        return None
    return [(nome, dados.decode("utf-8", "replace"))]


def main():
    padroes, faltou = montar_padroes("--offline" in sys.argv)
    achados, imagens = [], 0

    def varrer(texto, onde, com_linha=True):
        # texto inteiro, não linha a linha: uma chave PEM ocupa várias linhas
        for tipo, rx in padroes:
            for m in rx.finditer(texto):
                linha = f":{texto.count(chr(10), 0, m.start()) + 1}" if com_linha else ""
                achados.append(f"{onde}{linha}  →  {tipo}")

    def varrer_arquivo(nome, dados, onde):
        nonlocal imagens
        partes = textos_de(nome, dados)
        if partes is None:
            if nome.lower().endswith(IMAGENS):
                imagens += 1
            else:
                faltou.append(f"{onde} (binário: não dá para ler por dentro)")
            return
        for parte, texto in partes:
            varrer(texto, onde + parte[len(nome):])

    # 1) arquivos que iriam para o GitHub (rastreados + novos não ignorados)
    arquivos = [f for f in git("ls-files", "-co", "--exclude-standard", "-z").split("\0") if f]
    for f in arquivos:
        p = os.path.join(RAIZ, f)
        varrer(f, f"nome do arquivo {f}", False)
        if os.path.isfile(p):
            with open(p, "rb") as fh:
                varrer_arquivo(f, fh.read(), f)

    # 2) histórico completo de commits (o que já foi commitado fica para sempre se for publicado)
    tem_commits = subprocess.run(["git", "rev-parse", "--verify", "HEAD"], cwd=RAIZ, capture_output=True).returncode == 0
    if tem_commits:
        for bloco in ("\n" + git("log", "--all", "-p", "--no-color", "--format=COMMIT %h")).split("\nCOMMIT ")[1:]:
            commit, _, corpo = bloco.partition("\n")
            varrer("\n".join(x[1:] for x in corpo.split("\n") if x.startswith("+") and not x.startswith("+++ ")),
                   f"histórico {commit}", False)
        for msg in git("log", "--all", "--format=%h%n%B%x00").split("\0"):
            commit, _, corpo = msg.strip().partition("\n")
            varrer(corpo, f"mensagem do commit {commit}", False)
        for linha in git("rev-list", "--objects", "--all").splitlines():
            sha, _, nome = linha.partition(" ")
            if nome.lower().endswith(ZIPS):
                dados = subprocess.run(["git", "cat-file", "blob", sha], cwd=RAIZ, capture_output=True).stdout
                varrer_arquivo(nome, dados, f"histórico {nome}")

    print(f"Verificados: {len(arquivos)} arquivos" + (" + histórico de commits" if tem_commits else " (ainda sem commits)")
          + f" · {len(padroes)} padrões")
    if imagens:
        print(f"  {imagens} imagens/fontes não são lidas por dentro: confira a olho antes de enviar imagens novas.")
    for a in faltou:
        print("⚠ NÃO verificado:", a)
    if achados:
        unicos = sorted(set(achados))
        print(f"\n✗ BLOQUEADO: {len(unicos)} problema(s). Nada foi enviado.")
        for a in unicos:
            print("  ✗", a)
        sys.exit(1)
    if faltou:
        print(f"✓ Nada encontrado, mas {len(faltou)} item(ns) acima NÃO foram verificados.")
    else:
        print("✓ Limpo: nenhum segredo, token ou dado de cliente encontrado.")


if __name__ == "__main__":
    main()
