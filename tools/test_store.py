"""Step 2.7: safe writes for the panel's data files (public/api/lib/store.php).

  python tools/test_store.py

Runs tools/store_router.php on PHP's built-in server with a TEMP private folder (fake secrets, no real data, and the
alert e-mail pointed at a closed local port, so nothing is ever sent). Checks:
  - a stray half-written temporary file (what a killed write leaves) changes nothing;
  - a write that fails leaves nothing behind and throws;
  - 0-byte file = "nothing there yet" (old code created empty files on purpose);
  - damaged sent.json: NOT read as empty; request fails; file kept as is + .ruim copy; ONE alert queued; no key added;
  - damaged eventos.json and push list: same stop;
  - damaged cache file: not critical, read as "no copy" and written again;
  - 40 parallel writers + readers: no key lost, readers never see a broken file.
"""
import concurrent.futures
import glob
import json
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FALHAS = []


def ok(cond, nome):
    print(("  ✓ " if cond else "  ✗ ") + nome)
    if not cond:
        FALHAS.append(nome)


def porta_livre():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


def main():
    priv = tempfile.mkdtemp(prefix="painel_store_")
    with open(os.path.join(priv, "secrets.json"), "w", encoding="utf-8") as f:
        json.dump({"notion_token": "fake", "notion_version": "2026-12-01", "hmac_key": secrets.token_hex(32),
                   # alert e-mail ON (so the damage alert is queued) but pointed at a closed port: never sent.
                   "alert_email": {"to": "teste@example.com", "from": "painel@example.com", "transport": "smtp",
                                   "smtp_host": "127.0.0.1", "smtp_port": porta_livre(), "smtp_user": "x", "smtp_pass": "x"}}, f)
    data = os.path.join(priv, "data")
    for d in ("cache", "push"):
        os.makedirs(os.path.join(data, d), exist_ok=True)
    env = dict(os.environ, PAINEL_TEST_PRIVATE=priv)
    # 4 PHP servers on the SAME folder: PHP's built-in server answers one request at a time (Windows has no workers),
    # so this is how the parallel test really overlaps, like several PHP processes on KingHost.
    portas = [porta_livre() for _ in range(4)]
    phps = [subprocess.Popen([os.path.join(RAIZ, "tools", "php", "php.exe"), "-c", os.path.join(RAIZ, "tools", "php", "php.ini"),
                              "-S", f"127.0.0.1:{p}", os.path.join(RAIZ, "tools", "store_router.php")],
                             cwd=RAIZ, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) for p in portas]
    base = f"http://127.0.0.1:{portas[0]}/?"
    contador = [0]

    def get(q, espalhar=False):
        url = base + q
        if espalhar:
            contador[0] += 1
            url = f"http://127.0.0.1:{portas[contador[0] % len(portas)]}/?" + q
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return r.status, json.loads(r.read())["r"]
        except urllib.error.HTTPError as e:
            try:
                return e.code, json.loads(e.read()).get("erro")
            except ValueError:
                return e.code, None

    def arq(nome):
        return os.path.join(data, nome)

    def ler(nome):
        with open(arq(nome), "rb") as f:
            return f.read()

    def escrever(nome, b):
        with open(arq(nome), "wb") as f:
            f.write(b)

    def alertas():
        out = []
        for f in glob.glob(os.path.join(data, "outbox", "**", "*"), recursive=True):
            if os.path.isfile(f):
                with open(f, encoding="utf-8", errors="replace") as h:
                    if "dado_danificado" in h.read():
                        out.append(f)
        return out

    try:
        for p in portas:
            for _ in range(50):
                try:
                    urllib.request.urlopen(f"http://127.0.0.1:{p}/?a=keys", timeout=2)
                    break
                except Exception:
                    time.sleep(0.1)

        print("Escrita normal")
        st, r = get("a=once&k=lembrete:1")
        ok(st == 200 and r is True, "primeira vez → true")
        st, r = get("a=once&k=lembrete:1")
        ok(st == 200 and r is False, "segunda vez → false")
        ok(json.loads(ler("sent.json")).get("lembrete:1"), "sent.json tem a chave")
        ok(not glob.glob(arq("sent.json.tmp-*")), "nenhum arquivo temporário sobrando")

        print("Escrita morta no meio (sobra um .tmp pela metade)")
        antes = ler("sent.json")
        escrever("sent.json.tmp-morto", b'{"lembrete:1": 17')
        st, r = get("a=keys")
        ok(st == 200 and "lembrete:1" in r, "leitura ignora o .tmp pela metade")
        ok(ler("sent.json") == antes, "sent.json continua inteiro")
        st, r = get("a=once&k=lembrete:2")
        ok(st == 200 and r is True and "lembrete:1" in json.loads(ler("sent.json")), "próxima escrita funciona e mantém o antigo")

        print("Escrita que falha (disco cheio, pasta sumiu)")
        st, r = get("a=failwrite")
        ok(st == 200 and str(r).startswith("erro:"), "falha vira erro (não passa em silêncio)")
        ok(not os.path.exists(arq("nao-existe")), "nada criado pela metade")

        print("Arquivo vazio (0 bytes) = ainda não existe")
        escrever("sent.json", b"")
        st, r = get("a=once&k=x")
        ok(st == 200 and r is True, "0 bytes → segue (código antigo criava arquivos vazios)")
        ok(json.loads(ler("sent.json")) == {"x": json.loads(ler("sent.json"))["x"]}, "gravado inteiro")

        print("sent.json danificado (crítico)")
        lixo = b'{"lembrete:1": 1765'          # bytes, mas não é JSON
        escrever("sent.json", lixo)
        st, r = get("a=once&k=novo")
        ok(st == 500 and r == "PainelDadoDanificado", "pedido falha (não lê como vazio)")
        ok(ler("sent.json") == lixo, "arquivo danificado mantido como está")
        ok(os.path.exists(arq("sent.json.ruim")) and ler("sent.json.ruim") == lixo, "cópia em sent.json.ruim")
        st, _ = get("a=keys")
        ok(st == 500, "ler as chaves também para (nada é reenviado)")
        n1 = len(alertas())
        ok(n1 == 1, f"UM alerta na fila (achei {n1})")
        get("a=once&k=novo2")
        n2 = len(alertas())
        ok(n2 == 1, f"segunda falha não manda outro alerta (achei {n2})")
        escrever("sent.json", b'{"lembrete:1": 1765000000}')   # Bruno consertou
        os.remove(arq("sent.json.ruim"))
        st, r = get("a=once&k=novo")
        ok(st == 200 and r is True, "depois de consertado volta a funcionar")

        print("eventos.json e lista de push danificados (críticos)")
        escrever("eventos.json", b"{quebrado")
        st, _ = get("a=event&k=1")
        ok(st == 500 and ler("eventos.json") == b"{quebrado", "Avisos param e o arquivo fica")
        escrever(os.path.join("push", "ab.json"), b"[{\"endpoint\":")
        st, _ = get("a=push")
        ok(st == 500, "push para (não vira 'nenhum celular')")

        print("cache danificado (não crítico)")
        escrever(os.path.join("cache", "x.json"), b"{lixo")
        st, r = get("a=cache")
        ok(st == 200 and r is None, "lido como 'sem cópia' (busca de novo no Notion)")
        st, r = get("a=cachew")
        ok(st == 200 and json.loads(ler(os.path.join("cache", "x.json"))).get("data") == [1, 2], "e é regravado inteiro")

        print("40 escritas + leituras ao mesmo tempo")
        escrever("sent.json", b"{}")
        quebradas = []

        def leitor():
            for _ in range(15):
                st, r = get("a=keys", True)
                if st != 200 or not isinstance(r, (dict, list)):
                    quebradas.append(st)

        with concurrent.futures.ThreadPoolExecutor(max_workers=12) as ex:
            fs = [ex.submit(get, f"a=once&k=p{i}", True) for i in range(40)] + [ex.submit(leitor) for _ in range(3)]
            res = [f.result() for f in fs[:40]]
            [f.result() for f in fs[40:]]
        chaves = json.loads(ler("sent.json"))
        ok(all(st == 200 and r is True for st, r in res), "as 40 escritas deram certo")
        ok(all(f"p{i}" in chaves for i in range(40)), f"nenhuma chave perdida ({sum(f'p{i}' in chaves for i in range(40))}/40)")
        ok(not quebradas, f"leitores nunca viram arquivo quebrado ({len(quebradas)} falhas)")
    finally:
        for php in phps:
            php.terminate()
            php.wait(timeout=10)

    print(f"\n{len(FALHAS)} falha(s)." if FALHAS else "\n✓ tudo certo.")
    sys.exit(1 if FALHAS else 0)


if __name__ == "__main__":
    main()
