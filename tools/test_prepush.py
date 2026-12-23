"""Testa tools/prepush_check.py num repositório temporário com vazamentos plantados. Não usa rede nem dados reais.

Uso:  python tools/test_prepush.py
"""
import contextlib
import io
import json
import os
import subprocess
import sys
import tempfile
import zipfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import prepush_check as P  # noqa: E402

falhas = 0


def check(nome, ok, extra=""):
    global falhas
    falhas += not ok
    print(("✓ " if ok else "✗ ") + nome + ("" if ok else f"  {extra}"))


def txt(v):
    return {"type": "rich_text", "rich_text": [{"plain_text": v}]}


def titulo(v):
    return {"type": "title", "title": [{"plain_text": v}]}


ADMIN, WORKER, CRON = "a1" * 20, "b2" * 32, "c3" * 16
DRIVE = "1EXEMPLOexemploEXEMPLOexemplo99"
CLIENTES = [
    {"properties": {"Nome": titulo("Padaria Fictícia"), "Token": txt("tok" * 8), "ICS Token": txt("ics" * 8),
                    "Código": txt("482915"), "WhatsApp": {"type": "phone_number", "phone_number": "+55 (54) 90000-1234"}}},
    {"properties": {"Nome": titulo("Teste B"), "Token": txt(""), "ICS Token": txt(""), "Código": txt("")}},
]
GRAVACOES = [{"properties": {"Título": titulo("Gravação"), "Endereço": txt("Rua Inventada, 987")}},
             {"properties": {"Título": titulo("Teste: gravação"), "Endereço": txt("Rua Exemplo, 123")}}]


def notion_falso(_cfg, base, _props):
    return iter(CLIENTES if base == "Clientes" else GRAVACOES)


def main():
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as raiz:
        priv = os.path.join(raiz, "private")
        os.mkdir(priv)

        def grava(nome, dados):
            with open(os.path.join(raiz, nome), "wb") as f:
                f.write(dados if isinstance(dados, bytes) else dados.encode("utf-8"))

        def git(*a):
            subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.hooksPath=nada", *a],
                           cwd=raiz, check=True, capture_output=True)

        def roda():
            out, codigo = io.StringIO(), 0
            with contextlib.redirect_stdout(out):
                try:
                    P.main()
                except SystemExit as e:
                    codigo = e.code
            return codigo, out.getvalue()

        P.RAIZ, P.PRIVATE, P.FTP_JSON = raiz, priv, os.path.join(raiz, "nao-existe.json")
        P.notion_linhas = notion_falso
        os.environ.pop("FTP_PASSWORD", None)
        os.environ.update(GIT_CONFIG_COUNT="1", GIT_CONFIG_KEY_0="safe.directory", GIT_CONFIG_VALUE_0="*")
        sys.argv = ["prepush_check.py"]
        grava("private/secrets.json", json.dumps({
            "notion_token": "n" * 30, "hmac_key": "h" * 40, "admin": {"token": ADMIN, "pin": "1234"},
            "data_sources": {"Clientes": "id-publico-clientes", "Gravações": "id-publico-gravacoes"}}))
        grava("private/pc_worker.json", json.dumps({"worker_key": WORKER}))
        grava("private/cronjob_api_key.txt", CRON)
        grava("private/pilots.json", json.dumps({"pilot_clients": ["Piloto Inventado"]}))
        grava("private/drive-nota.md", f"https://drive.google.com/file/d/{DRIVE}/view")
        grava(".gitignore", "private/\n")
        git("init", "-q")
        grava("ok.txt", "Teste B, Rua Exemplo, 123, id-publico-clientes, 1482915, PIN 1234")
        git("add", "-A")
        git("commit", "-qm", "inicio")

        c, o = roda()
        check("sem senha do FTP: passa, mas avisa", c == 0 and "senha do FTP" in o and "Limpo" not in o, o)
        grava("private/ftp_password.txt", "senha-ftp-falsa")
        c, o = roda()
        check("tudo verificado: Limpo", c == 0 and "✓ Limpo" in o, o)

        casos = {
            "senha do FTP": "senha-ftp-falsa", "token do admin": ADMIN, "chave do worker": WORKER, "chave do cron": CRON,
            "link do Drive": DRIVE, "piloto": "PILOTO inventado", "nome vindo do Notion": "a padaria fictícia.",
            "Token": "tok" * 8, "ICS Token": "ics" * 8, "Código": "código 482915.", "WhatsApp sem formatação": "5554900001234",
            "WhatsApp formatado": "(54) 90000-1234", "endereço": "na rua inventada, 987",
            "chave PEM": "-----BEGIN PRIVATE KEY-----\n" + "Q" * 60,
        }
        for nome, valor in casos.items():
            grava("plantado.txt", "linha 1\n" + valor)
            c, o = roda()
            check(f"bloqueia {nome}, sem mostrar o valor", c == 1 and "plantado.txt:2" in o and valor not in o, o)
        os.remove(os.path.join(raiz, "plantado.txt"))

        b = io.BytesIO()
        with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("xl/a.xml", "<t>Padaria</t><t> Fictícia</t>")
        grava("plan.xlsx", b.getvalue())
        c, o = roda()
        check("bloqueia nome dentro de .xlsx", c == 1 and "plan.xlsx!xl/a.xml" in o, o)
        git("add", "-A")
        git("commit", "-qm", "planilha")
        os.remove(os.path.join(raiz, "plan.xlsx"))
        git("add", "-A")
        git("commit", "-qm", "tira a planilha")
        c, o = roda()
        check("bloqueia .xlsx que ficou só no histórico", c == 1 and "histórico plan.xlsx" in o, o)
        git("reset", "-q", "--hard", "HEAD~2")
        git("reflog", "expire", "--expire=now", "--all")

        grava("dados.bin", b"\0\1\2" * 50)
        c, o = roda()
        check("binário desconhecido: avisa", c == 0 and "dados.bin (binário" in o, o)
        os.remove(os.path.join(raiz, "dados.bin"))

        git("commit", "-q", "--allow-empty", "-m", "ajuste da Padaria Fictícia")
        c, o = roda()
        check("bloqueia nome na mensagem de commit", c == 1 and "mensagem do commit" in o, o)
        git("reset", "-q", "--hard", "HEAD~1")

        P.notion_linhas = lambda _c, base, _p: iter([{"properties": {"Token": txt("tok" * 8)}}] if base == "Clientes" else [])
        c, o = roda()
        check("cliente sem nome na resposta: avisa", c == 0 and "nome de 1 cliente" in o and "Limpo" not in o, o)

        def sem_rede(*_a):
            raise OSError("sem rede")
        P.notion_linhas = sem_rede
        c, o = roda()
        check("Notion fora do ar: avisa", c == 0 and "Notion inacessível" in o and "Limpo" not in o, o)

    print("\n" + ("✓ tudo certo" if not falhas else f"✗ {falhas} falha(s)"))
    sys.exit(1 if falhas else 0)


if __name__ == "__main__":
    main()
