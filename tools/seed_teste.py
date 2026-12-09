"""Dados FICTÍCIOS de teste no Notion, iguais às fixtures (fonte única: scripts/fixtures-data.mjs).

  python tools/seed_teste.py            # cria o que falta (pode rodar de novo: pula o que já existe)
  python tools/seed_teste.py --remover  # manda TODOS os dados de teste para a lixeira (sobram só os dados reais)

Para quê: tools/test_access.py e tools/test_endpoints.py rodam contra o Notion de verdade e comparam com as fixtures.
O Notion do piloto fica limpo: crie, rode os testes e remova (Bruno, 2026-12-09: "remove tests first of notion").

- Clientes: os 6 de CLIENTS (Teste, Teste B, Teste Loja, Teste Café, Teste C, Teste B Filial), com Conta e Cor.
  Os que têm login nas fixtures (Teste, Teste B, Teste Café) ganham Token / ICS Token / PIN NOVOS. Nunca imprime.
- Posts, Gravações e Sugestões de POSTS / RECORDINGS / SUGGESTIONS, com as relações (Gravação, Post gerado).
- Só toca páginas de teste: clientes com um desses 6 nomes; posts / gravações / sugestões cujo Cliente é SÓ clientes
  de teste; e o post sem cliente "Ideia interna" (título exato). Nada de cliente real, nunca.
- O que o Notion não deixa gravar fica diferente das fixtures: ids e "Criado em" / created_time (= agora).
"""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gerar_acesso  # noqa: E402
import test_access as ta  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
DS = ta.cfg["data_sources"]
SEM_CLIENTE = "Ideia interna"
PEDIDO_TESTE = "Dado de teste (etapa 2.4)."
PEDIDOS = ("Solicitada pelo cliente", "Pedido de remarcação")


def fixtures():
    js = ("import('./scripts/fixtures-data.mjs').then(m => process.stdout.write(JSON.stringify("
          "{CLIENTS: m.CLIENTS, POSTS: m.POSTS, RECORDINGS: m.RECORDINGS, SUGGESTIONS: m.SUGGESTIONS})))")
    out = subprocess.run(["node", "-e", js], cwd=ta.RAIZ, capture_output=True, check=True)
    return json.loads(out.stdout.decode("utf-8"))


def consultar(db, filtro=None):
    corpo, out = {"page_size": 100}, []
    if filtro:
        corpo["filter"] = filtro
    while True:
        r = ta.notion("POST", f"/data_sources/{DS[db]}/query", corpo)
        out += r["results"]
        if not r.get("has_more"):
            return out
        corpo["start_cursor"] = r["next_cursor"]


def titulo(p):
    for v in p["properties"].values():
        if v["type"] == "title":
            return ta.texto(v)
    return ""


def rel_ids(p, prop="Cliente"):
    return {x["id"] for x in p["properties"].get(prop, {}).get("relation", [])}


def rich(v):
    return {"rich_text": [{"text": {"content": v}}]}


def criar(db, props):
    return ta.notion("POST", "/pages", {"parent": {"type": "data_source_id", "data_source_id": DS[db]},
                                        "properties": props})["id"]


def clientes_teste(nomes):
    """{nome: page_id} só dos clientes com nome de teste."""
    return {titulo(p): p["id"] for p in consultar("Clientes") if titulo(p) in nomes}


def paginas_teste(teste_ids):
    """{db: [página]} cujo Cliente é só de teste (+ "Ideia interna" sem Cliente)."""
    out = {}
    for db in ("Posts", "Gravações", "Sugestões"):
        vistos = {}
        for cid in teste_ids:
            for p in consultar(db, {"property": "Cliente", "relation": {"contains": cid}}):
                if rel_ids(p) <= teste_ids:          # ligada também a um cliente real → não é de teste
                    vistos[p["id"]] = p
        out[db] = list(vistos.values())
    for p in consultar("Posts", {"and": [{"property": "Cliente", "relation": {"is_empty": True}},
                                         {"property": "Título", "title": {"equals": SEM_CLIENTE}}]}):
        if titulo(p) == SEM_CLIENTE and not rel_ids(p):
            out["Posts"].append(p)
    return out


def criar_tudo(fx):
    nomes = {c["name"] for c in fx["CLIENTS"]}
    existentes = clientes_teste(nomes)
    cid, criados = {}, 0
    for c in fx["CLIENTS"]:                      # contas antes das marcas (ordem das fixtures)
        if c["name"] in existentes:
            cid[c["id"]] = existentes[c["name"]]
            continue
        props = {"Nome": {"title": [{"text": {"content": c["name"]}}]}, "Ativo": {"checkbox": bool(c["active"])}}
        if c["cor"]:
            props["Cor"] = {"select": {"name": c["cor"]}}
        if c["conta"]:
            props["Conta"] = {"relation": [{"id": cid[c["conta"]]}]}
        if c["icsToken"]:                        # tem login próprio nas fixtures
            props.update({"Token": rich(gerar_acesso.token()), "ICS Token": rich(gerar_acesso.token()),
                          "PIN": rich(gerar_acesso.pin())})
        cid[c["id"]] = criar("Clientes", props)
        criados += 1

    ja = paginas_teste(set(cid.values()))
    por_titulo = {db: {titulo(p): p["id"] for p in ps} for db, ps in ja.items()}

    rid = {}
    for r in fx["RECORDINGS"]:
        if r["title"] in por_titulo["Gravações"]:
            rid[r["id"]] = por_titulo["Gravações"][r["title"]]
            continue
        props = {"Título": {"title": [{"text": {"content": r["title"]}}]},
                 "Cliente": {"relation": [{"id": cid[r["client"]]}]},
                 "Status": {"select": {"name": r["status"]}}}
        if r["start"]:
            props["Data"] = {"date": {"start": r["start"], **({"end": r["end"]} if r.get("end") else {})}}
        if r.get("address"):
            props["Endereço"] = rich(r["address"])
        if r.get("checklist"):
            props["Checklist"] = rich(r["checklist"])
        if r["status"] in PEDIDOS:
            props["Pedido do cliente"] = rich(PEDIDO_TESTE)
        rid[r["id"]] = criar("Gravações", props)
        criados += 1

    pid = {}
    for p in fx["POSTS"]:
        if p["title"] in por_titulo["Posts"]:
            pid[p["id"]] = por_titulo["Posts"][p["title"]]
            continue
        props = {"Título": {"title": [{"text": {"content": p["title"]}}]},
                 "Data": {"date": {"start": p["date"]}},
                 "Plataforma": {"multi_select": [{"name": x} for x in p["platforms"]]}}
        if p["client"]:
            props["Cliente"] = {"relation": [{"id": cid[p["client"]]}]}
        if p["status"]:
            props["Status"] = {"select": {"name": p["status"]}}
        for campo, nome in (("caption", "Legenda"), ("hashtags", "Hashtags"), ("clientComment", "Comentário do cliente")):
            if p.get(campo):
                props[nome] = rich(p[campo])
        for campo, nome in (("driveUrl", "Link Drive"), ("publishedUrl", "Link publicado")):
            if p.get(campo):
                props[nome] = {"url": p[campo]}
        if p.get("recording"):
            props["Gravação"] = {"relation": [{"id": rid[p["recording"]]}]}
        if p.get("storiesTotal") is not None:
            props["Stories"] = {"number": p["storiesTotal"]}
            props["Stories postados"] = {"number": p["storiesPosted"]}
        if p.get("approval"):
            props["Aprovação"] = {"select": {"name": p["approval"]}}
        if p.get("answeredAt"):
            props["Respondido em"] = {"date": {"start": p["answeredAt"]}}
        pid[p["id"]] = criar("Posts", props)
        criados += 1

    # mais antigas primeiro: o created_time do Notion fica na mesma ordem de "Criado em" das fixtures
    for s in sorted(fx["SUGGESTIONS"], key=lambda s: s["createdAt"]):
        if s["title"] in por_titulo["Sugestões"]:
            continue
        props = {"Título": {"title": [{"text": {"content": s["title"]}}]},
                 "Cliente": {"relation": [{"id": cid[s["client"]]}]},
                 "Tipo": {"select": {"name": s["type"]}},
                 "Status": {"select": {"name": s["status"]}}}
        if s.get("link"):
            props["Link"] = {"url": s["link"]}
        if s.get("note"):
            props["Nota"] = rich(s["note"])
        if s.get("post"):
            props["Post gerado"] = {"relation": [{"id": pid[s["post"]]}]}
        criar("Sugestões", props)
        criados += 1
    total = len(fx["CLIENTS"]) + len(fx["RECORDINGS"]) + len(fx["POSTS"]) + len(fx["SUGGESTIONS"])
    print(f"✓ {criados} página(s) de teste criada(s) no Notion; {total - criados} já existiam.")


def lixeira(page_id):
    try:
        ta.notion("PATCH", f"/pages/{page_id}", {"in_trash": True})
    except Exception:
        ta.notion("PATCH", f"/pages/{page_id}", {"archived": True})


def remover_tudo(fx):
    nomes = {c["name"] for c in fx["CLIENTS"]}
    cli = clientes_teste(nomes)
    paginas = paginas_teste(set(cli.values())) if cli else {"Posts": [], "Gravações": [], "Sugestões": []}
    if not cli:                                  # sem clientes de teste: ainda pode sobrar "Ideia interna"
        paginas["Posts"] = [p for p in consultar("Posts", {"property": "Título", "title": {"equals": SEM_CLIENTE}})
                            if not rel_ids(p)]
    n = 0
    for db in ("Sugestões", "Posts", "Gravações"):
        for p in paginas[db]:
            lixeira(p["id"])
            n += 1
    for nome in sorted(cli, key=lambda x: x in ("Teste", "Teste B")):   # marcas antes das contas
        lixeira(cli[nome])
        n += 1
    resumo = ", ".join(f"{db} {len(ps)}" for db, ps in paginas.items())
    print(f"✓ {n} página(s) de teste na lixeira (Clientes {len(cli)}, {resumo}). Recuperáveis por 30 dias.")


if __name__ == "__main__":
    args = sys.argv[1:]
    if any(a not in ("--remover",) for a in args):
        print(__doc__.strip())
        sys.exit(0 if any(a in ("-h", "--help") for a in args) else 2)
    dados = fixtures()
    remover_tudo(dados) if "--remover" in args else criar_tudo(dados)
