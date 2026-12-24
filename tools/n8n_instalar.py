"""6.9.8: the panel's workflows (n8n/*.json) in the n8n of this PC (WSL "WA04", container wa04-n8n-1).

    python tools/n8n_instalar.py conferir    # reads the files: right address, no secret, all switched off
    python tools/n8n_instalar.py testar      # runs them in a throwaway n8n without network, against an invented panel
    python tools/n8n_instalar.py instalar    # backs n8n up to private/backup/, creates the key if missing, imports everything SWITCHED OFF

"instalar" never switches a workflow on: first the same key must be on the server ("Enviar segredos"), then Bruno activates them.
Safe to run again: same ids, so it updates instead of duplicating. The key goes in by stdin, never on a command line or screen.
"""
import datetime
import io
import json
import re
import secrets
import subprocess
import sys
import tarfile
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
ROOT = Path(__file__).resolve().parent.parent
PASTA, SECRETS = ROOT / "n8n", ROOT / "private" / "secrets.json"
URL, IMAGEM, CONTAINER = "https://brunoedita.com.br/painel/api/integracao.php", "n8nio/n8n:2.23.4", "wa04-n8n-1"
CREDENCIAL = {"id": "PainelIntegracao", "name": "Painel integracao"}
TIPOS = {f"n8n-nodes-base.{t}" for t in ("scheduleTrigger", "httpRequest", "if", "code", "wait", "noOp")}


def fluxos():
    return {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in sorted(PASTA.glob("*.json"))}


def conferir(todos):
    erros = []
    for nome, w in todos.items():
        nos = {n["name"] for n in w["nodes"]}
        if w.get("active") is not False:
            erros.append(f"{nome}: precisa estar desligado")
        if len(nos) != len(w["nodes"]) or {n["type"] for n in w["nodes"]} - TIPOS:
            erros.append(f"{nome}: nome repetido ou tipo de nó fora da lista")
        for de, c in w["connections"].items():
            for saida in c["main"]:
                if de not in nos or any(x["node"] not in nos for x in saida):
                    erros.append(f"{nome}: ligação para um nó que não existe")
        for n in w["nodes"]:
            if n["type"].endswith("httpRequest") and (n["parameters"].get("url") != URL or n.get("credentials") != {"httpHeaderAuth": CREDENCIAL}):
                erros.append(f"{nome}: {n['name']} fala com outro endereço ou sem a credencial")
        if re.search(r"[A-Za-z0-9]{32,}|X-Integracao-Key", json.dumps(w, ensure_ascii=False)):
            erros.append(f"{nome}: parece ter um segredo dentro")
    return erros


def wsl(args, entrada=None, limite=300):
    return subprocess.run(["wsl", "-d", "WA04", "--cd", "/", "--exec", *args], input=entrada, capture_output=True, timeout=limite)


def pacote(arquivos):
    b = io.BytesIO()
    with tarfile.open(fileobj=b, mode="w") as t:
        for nome, texto in arquivos.items():
            dados = texto.encode("utf-8")
            info = tarfile.TarInfo(nome)
            info.size, info.mode = len(dados), 0o644
            t.addfile(info, io.BytesIO(dados))
    return b.getvalue()


def credencial(chave):
    return json.dumps([{**CREDENCIAL, "type": "httpHeaderAuth", "data": {"name": "X-Integracao-Key", "value": chave}}])


# ── testar ──────────────────────────────────────────────────────────────────────────────────────────────────────────
CHAVE_TESTE = "chave-inventada-" + "0" * 24
TAREFA = {"id": "a" * 16, "tentativa": 1, "execucao": "b" * 16}
SAUDE = {"checks": [{"key": "pc", "state": "vermelho", "detail": "O computador parou."}, {"key": "cron", "state": "verde", "detail": "ok"}],
         "tarefas": {"fila": 2, "travou": 1}, "esperando": {"memes": 3, "pautas": 5}}
CENARIOS = {
    "vigia": ("vigia", {"saude": SAUDE}),
    "semana": ("pesquisa-da-semana", {"pesquisa_semanal": {"criadas": 1}, "saude": SAUDE, "tarefas_listar": {"count": {}, "tasks": [{"id": "a" * 16, "tipo": "pesquisa", "title": "x", "estado": "travou", "passo": 1, "passos": ["a"]}]}}),
    "respostas": ("respostas-dos-clientes", {"tarefa_criar": {"task": {"id": "a" * 16}}, "eventos": {"eventos": [
        {"n": 7, "tipo": "ajuste", "item": "c" * 32, "at": "x"}, {"n": 8, "tipo": "aprovar", "item": "d" * 32, "at": "x"}, {"n": 9, "tipo": "bloqueado", "item": "e" * 32, "at": "x"}]}}),
    "nada": ("respostas-dos-clientes", {"eventos": {"eventos": []}}),
    "resumo": ("tarefas-do-n8n", {"tarefa_pegar": {"task": {**TAREFA, "title": "Resumo do dia"}}, "saude": SAUDE, "tarefa_relatar": {"task": {}}}),
    "outra": ("tarefas-do-n8n", {"tarefa_pegar": {"task": {**TAREFA, "title": "Outra coisa"}}, "tarefa_relatar": {"task": {}}}),
    "vazia": ("tarefas-do-n8n", {"tarefa_pegar": {"task": None}}),
}
SERVIDOR = """const http = require('http'), fs = require('fs'); const respostas = JSON.parse(fs.readFileSync('respostas.json'))
http.createServer((q, r) => { let b = ''; q.on('data', (d) => b += d).on('end', () => {
  const nome = q.url.slice(1), corpo = JSON.parse(b); fs.appendFileSync('pedidos.txt', JSON.stringify({ nome, chave: q.headers['x-integracao-key'], corpo }) + '\\n')
  const a = respostas[nome][corpo.action]; r.writeHead(a ? 200 : 404, { 'Content-Type': 'application/json' }); r.end(a ? JSON.stringify(a) : '') }) }).listen(8099, '127.0.0.1')
"""


def testar(todos):
    arquivos = {"servidor.js": SERVIDOR, "respostas.json": json.dumps({k: v[1] for k, v in CENARIOS.items()}), "cred.json": credencial(CHAVE_TESTE)}
    for k, (nome, _) in CENARIOS.items():
        w = json.loads(json.dumps(todos[nome]).replace(URL, f"http://127.0.0.1:8099/{k}"))
        w["id"] = f"teste{k}"
        for n in w["nodes"]:
            if n["type"].endswith("scheduleTrigger"):   # the command line only starts manual triggers
                n.update(type="n8n-nodes-base.manualTrigger", typeVersion=1, parameters={})
            if n["type"].endswith("wait"):
                n["parameters"] = {"amount": 1, "unit": "seconds"}
        arquivos[f"fluxos/{k}.json"] = json.dumps(w)
    arquivos["rodar.sh"] = "\n".join(["node servidor.js &", "n8n import:credentials --input=cred.json >log.txt 2>&1", "n8n import:workflow --separate --input=fluxos >>log.txt 2>&1",
                                      *[f"n8n execute --id=teste{k} >{k}.txt 2>&1; echo \"@fim {k} $?\"" for k in CENARIOS],
                                      "echo @pedidos; cat pedidos.txt", "echo @log; tail -n 15 log.txt; tail -n 12 vigia.txt", ""])
    r = wsl(["docker", "run", "--rm", "-i", "--network", "none", "--memory", "1500m", "--entrypoint", "sh", "-e", "N8N_DIAGNOSTICS_ENABLED=false", IMAGEM,
             "-c", "mkdir /tmp/t && cd /tmp/t && tar x && sh rodar.sh"], pacote(arquivos), 600)
    saida = r.stdout.decode("utf-8", "replace")
    if "@pedidos" not in saida:
        print(saida[-3000:], r.stderr.decode("utf-8", "replace")[-2000:])
        return 1
    fins = dict(re.findall(r"@fim (\w+) (\d+)", saida))
    pedidos = [json.loads(x) for x in saida.split("@pedidos")[1].split("@log")[0].splitlines() if x.startswith("{")]
    de = lambda k: [p["corpo"] for p in pedidos if p["nome"] == k]   # noqa: E731
    acoes = lambda k: [c["action"] for c in de(k)]   # noqa: E731
    falhas = 0

    def ok(certo, nome, extra=""):
        nonlocal falhas
        falhas += not certo
        print(f"  {'✓' if certo else '✗'} {nome}" + (f"  [{extra}]" if not certo else ""))
    ok(all(fins.get(k) == "0" for k in CENARIOS), "os 7 casos terminam sem erro", str(fins))
    ok(pedidos and {p["chave"] for p in pedidos} == {CHAVE_TESTE}, "a chave vai no cabeçalho, pela credencial")
    ok(acoes("vigia") == ["saude"], "vigia: pergunta a saúde", str(de("vigia")))
    ok(acoes("semana") == ["pesquisa_semanal", "tarefas_listar", "saude"], "pesquisa da semana: pede, espera, confere e avisa se travou", str(acoes("semana")))
    criadas = [c for c in de("respostas") if c["action"] == "tarefa_criar"]
    ok([(c["key"], c["title"], c["post"]) for c in criadas] == [("evento-000000000007", "Cliente pediu ajuste", "c" * 32), ("evento-000000000009", "Cliente bloqueou o post", "e" * 32)],
       "respostas: só ajuste e bloqueio viram tarefa", str(criadas))
    ok(de("nada") == [{"action": "eventos", "depois": 0}], "sem resposta nova: não cria nada", str(de("nada")))
    fim = de("resumo")[-1] if de("resumo") else {}
    ok(fim.get("op") == "finish" and fim.get("resultado") == "Atenção: O computador parou. Fila: 2. Travadas: 1. Esperando você: 3 memes e 5 pautas.", "tarefa de resumo: escreve e entrega", str(fim))
    ok(de("outra") and de("outra")[-1].get("op") == "precisa", "tarefa que não sabe fazer: volta para você", str(de("outra")))
    ok(acoes("vazia") == ["tarefa_pegar"], "fila vazia: para ali")
    if falhas:
        print(saida.split("@log")[1][-2500:])
    print("\n✓ Os 4 fluxos rodaram num n8n de verdade." if not falhas else f"\n✗ {falhas} falha(s).")
    return 1 if falhas else 0


# ── instalar ────────────────────────────────────────────────────────────────────────────────────────────────────────
def n8n(*args, entrada=None):
    r = wsl(["docker", "exec", *(["-i"] if entrada is not None else []), CONTAINER, *args], entrada)
    if r.returncode:
        raise SystemExit("✗ n8n: " + (r.stderr or r.stdout).decode("utf-8", "replace")[-600:])
    return r.stdout.decode("utf-8", "replace")


def instalar(todos):
    antes = n8n("n8n", "export:workflow", "--all")
    copia = ROOT / "private" / "backup" / f"n8n-{datetime.datetime.now():%Y%m%d-%H%M%S}.json"
    copia.parent.mkdir(parents=True, exist_ok=True)
    copia.write_text(antes[antes.index("["):], encoding="utf-8")
    existentes = {w["id"]: w for w in json.loads(copia.read_text(encoding="utf-8"))}
    ligados = [w["name"] for w in todos.values() if existentes.get(w["id"], {}).get("active")]
    if ligados:
        raise SystemExit(f"✗ Desligue antes no n8n: {', '.join(ligados)}")   # importing switches a workflow off without saying so
    sys.path.insert(0, str(ROOT / "tools"))
    import configurar_fase3 as cfg
    dados = cfg.load()
    if len(dados.get("integracao_key", "")) < 32:
        dados["integracao_key"] = secrets.token_hex(24)
        cfg.save(dados)
        print("✓ Chave criada em private/secrets.json (falta mandar para o servidor).")
    tar = pacote({"cred.json": credencial(dados["integracao_key"]), **{f"fluxos/{k}.json": json.dumps(w) for k, w in todos.items()}})
    n8n("sh", "-c", 'rm -rf /tmp/painel && mkdir -m 700 /tmp/painel && cd /tmp/painel && tar x && n8n import:credentials --input=cred.json && n8n import:workflow --separate --input=fluxos; s=$?; rm -rf /tmp/painel; exit $s', entrada=tar)
    depois = n8n("n8n", "export:workflow", "--all")
    depois = {w["id"]: w for w in json.loads(depois[depois.index("["):])}
    certo = all(depois.get(w["id"], {}).get("active") is False for w in todos.values())
    mesmos = all(depois.get(i, {}).get("nodes") == w["nodes"] and depois[i]["active"] == w["active"] for i, w in existentes.items() if i not in {x["id"] for x in todos.values()})
    print(f"{'✓' if certo else '✗'} {len(todos)} fluxos no n8n, desligados. {'✓' if mesmos else '✗'} Os outros não mudaram. Cópia de antes: private/backup/{copia.name}")
    return 0 if certo and mesmos else 1


if __name__ == "__main__":
    modo, todos = (sys.argv[1:] or [""])[0], fluxos()
    if modo not in ("conferir", "testar", "instalar"):
        raise SystemExit(__doc__)
    problemas = conferir(todos)
    print("\n".join(f"✗ {e}" for e in problemas) or f"✓ {len(todos)} fluxos certos, desligados e sem segredos.")
    if problemas:
        raise SystemExit(1)
    raise SystemExit({"conferir": lambda t: 0, "testar": testar, "instalar": instalar}[modo](todos))
