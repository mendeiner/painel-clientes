"""Cria os dados FICTÍCIOS da etapa 1.5a no Notion (pode rodar de novo: pula o que já existe).

Uso:  python tools/seed_teste_marcas.py

- Clientes: "Teste Loja" e "Teste Café" (Conta = Teste), "Teste C" (sem Conta), "Teste B Filial" (Conta = Teste B).
  "Teste Café" ganha Token/PIN/ICS próprios (marca com login próprio). Cores: Teste Azul, Teste Loja Verde, Teste Café Laranja.
- Dia cheio em 10/12/2026 para Teste, Teste Loja e Teste Café: 1 linha "stories" + 1 post + 1 reel cada.
  Stories = UMA linha por marca por dia (Stories = 2, Stories postados = 2 / 1 / 0), não uma página por story (Bruno, 2026-12-08).
  As páginas antigas "<marca>: story N" (uma por story) vão para a lixeira.
- 1 post para "Teste C" e 1 para "Teste B Filial" (nunca podem aparecer para o Teste).
- Etapa 1.7: gravação "Gravação na loja" (Teste Loja, dia inteiro 15–16/12) para o ICS (prefixo da marca, VALUE=DATE).
- Etapa 2.4 (mesmos dados de scripts/fixtures-data.mjs): "Teste: estúdio" (17/12 9h–11h, Pedido de remarcação: mantém a
  data), e 2 pedidos SEM data "Solicitada pelo cliente" (um do Teste, um do Teste B).
Nunca imprime tokens nem PINs.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import gerar_acesso  # noqa: E402
import test_access as ta  # noqa: E402

DS = ta.cfg["data_sources"]
DIA = "2026-12-10"


def rich(v):
    return {"rich_text": [{"text": {"content": v}}]}


def titulos(db, prop="Título"):
    r = ta.notion("POST", f"/data_sources/{DS[db]}/query?filter_properties[]={prop.replace('í', '%C3%AD')}", {"page_size": 100})
    out = {}
    while True:
        for p in r["results"]:
            out[ta.texto(p["properties"][prop])] = p["id"]
        if not r.get("has_more"):
            return out
        r = ta.notion("POST", f"/data_sources/{DS[db]}/query?filter_properties[]={prop.replace('í', '%C3%AD')}",
                      {"page_size": 100, "start_cursor": r["next_cursor"]})


def criar(db, props):
    return ta.notion("POST", "/pages", {"parent": {"type": "data_source_id", "data_source_id": DS[db]}, "properties": props})["id"]


def main():
    cli = titulos("Clientes", "Nome")
    criados = 0
    ta.notion("PATCH", f"/pages/{cli['Teste']}", {"properties": {"Cor": {"select": {"name": "Azul"}}}})

    marcas = [
        ("Teste Loja", cli["Teste"], "Verde", False),
        ("Teste Café", cli["Teste"], "Laranja", True),   # marca com login próprio
        ("Teste C", None, None, False),                 # sem Conta: nunca aparece para o Teste
        ("Teste B Filial", cli["Teste B"], None, False),  # marca do Teste B
    ]
    for nome, conta, cor, login in marcas:
        if nome in cli:
            continue
        props = {"Nome": {"title": [{"text": {"content": nome}}]}, "Ativo": {"checkbox": True}}
        if conta:
            props["Conta"] = {"relation": [{"id": conta}]}
        if cor:
            props["Cor"] = {"select": {"name": cor}}
        if login:
            props.update({"Token": rich(gerar_acesso.token()), "ICS Token": rich(gerar_acesso.token()), "PIN": rich(gerar_acesso.pin())})
        cli[nome] = criar("Clientes", props)
        criados += 1

    posts = titulos("Posts")
    plano = []
    for titulo, pid in posts.items():
        if ": story " in titulo:
            ta.notion("PATCH", f"/pages/{pid}", {"in_trash": True})
            print(f"  lixeira: {titulo}")
    postados = {"Teste": 2, "Teste Loja": 1, "Teste Café": 0}
    for marca in ("Teste", "Teste Loja", "Teste Café"):
        titulo = f"{marca}: stories"
        if titulo not in posts:
            criar("Posts", {
                "Título": {"title": [{"text": {"content": titulo}}]},
                "Cliente": {"relation": [{"id": cli[marca]}]},
                "Data": {"date": {"start": DIA}},
                "Plataforma": {"multi_select": [{"name": "IG Story"}]},
                "Stories": {"number": 2},
                "Stories postados": {"number": postados[marca]},
            })
            criados += 1
        plano.append((f"{marca}: post do dia", marca, "12:00", "IG Feed", "Para aprovar" if marca == "Teste Loja" else "Agendado"))
        plano.append((f"{marca}: reel do dia", marca, "19:00", "IG Reel", "Em produção"))
    plano.append(("Teste C: post", "Teste C", "10:00", "IG Reel", "Agendado"))
    plano.append(("Teste B Filial: post", "Teste B Filial", "10:00", "IG Reel", "Agendado"))

    for titulo, marca, hora, plat, status in plano:
        if titulo in posts:
            continue
        criar("Posts", {
            "Título": {"title": [{"text": {"content": titulo}}]},
            "Cliente": {"relation": [{"id": cli[marca]}]},
            "Data": {"date": {"start": f"{DIA}T{hora}:00-03:00"}},
            "Plataforma": {"multi_select": [{"name": plat}]},
            "Status": {"select": {"name": status}},
        })
        criados += 1
    # 1.7: gravação de dia inteiro (15–16/12) da Teste Loja, sem endereço nem checklist, título sem o nome da marca
    if "Gravação na loja" not in titulos("Gravações"):
        criar("Gravações", {
            "Título": {"title": [{"text": {"content": "Gravação na loja"}}]},
            "Cliente": {"relation": [{"id": cli["Teste Loja"]}]},
            "Data": {"date": {"start": "2026-12-15", "end": "2026-12-16"}},
            "Status": {"select": {"name": "A confirmar"}},
        })
        criados += 1
    # 2.4: pedidos esperando o Bruno (= c103, c104, c301 das fixtures)
    gravs = titulos("Gravações")
    pedidos = [
        ("Teste: estúdio", "Teste", {"start": "2026-12-17T09:00:00-03:00", "end": "2026-12-17T11:00:00-03:00"},
         "Pedido de remarcação", "Rua Exemplo, 123 - Centro, Farroupilha - RS"),
        ("Pedido de gravação · sex 18/12 (tarde) ou seg 21/12", "Teste", None, "Solicitada pelo cliente", None),
        ("Pedido de gravação · qua 16/12", "Teste B", None, "Solicitada pelo cliente", None),
    ]
    for titulo, marca, data, status, endereco in pedidos:
        if titulo in gravs:
            continue
        props = {
            "Título": {"title": [{"text": {"content": titulo}}]},
            "Cliente": {"relation": [{"id": cli[marca]}]},
            "Status": {"select": {"name": status}},
            "Pedido do cliente": rich("Dado de teste (etapa 2.4)."),
        }
        if data:
            props["Data"] = {"date": data}
        if endereco:
            props["Endereço"] = rich(endereco)
        criar("Gravações", props)
        criados += 1
    print(f"✓ {criados} página(s) criada(s) no Notion (dados fictícios). O resto já existia.")


if __name__ == "__main__":
    main()
