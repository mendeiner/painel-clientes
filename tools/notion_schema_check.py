"""Confere se os bancos do Notion batem exatamente com o que o painel espera.

Uso:
  python tools/notion_schema_check.py            # só confere (não altera nada no Notion)
  python tools/notion_schema_check.py --salvar   # confere e grava os IDs dos bancos em private/secrets.json
  python tools/notion_schema_check.py --dados    # também confere os dados de teste (Teste / Teste B)
  python tools/notion_schema_check.py --guia     # só gera docs/ASSISTENTE_ESQUEMA.md (guia do assistente, 5.2)
  python tools/notion_schema_check.py --fase6    # o que é da Fase 6 também precisa existir (senão: só aviso)

Lê o token de private/secrets.json. Só faz LEITURAS na API do Notion.
Sai com código 0 quando há 0 diferenças (o deploy usa isso para travar).
"""
import json
import os
import re
import sys
import unicodedata
import urllib.error
import urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SECRETS = os.path.join(RAIZ, "private", "secrets.json")
API = "https://api.notion.com/v1"
VERSAO_PADRAO = "2026-12-01"

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")


def nfc(s):
    return unicodedata.normalize("NFC", s or "").strip()


# ── Especificação (igual ao docs/NOTION_SETUP.md e ROADMAP 0.3) ──────────────
# tipo: nome do tipo na API. opcoes: opções obrigatórias. alvo: banco da relação.
SPEC = {
    "Clientes": {
        "Nome": {"tipo": "title"},
        "Token": {"tipo": "rich_text"},
        "PIN": {"tipo": "rich_text"},
        "Código": {"tipo": "rich_text"},   # 1.13: 6 dígitos, o login pelo endereço único
        "ICS Token": {"tipo": "rich_text"},
        "WhatsApp": {"tipo": "phone_number"},
        "Logo": {"tipo": "url"},
        "Ativo": {"tipo": "checkbox"},
        # 1.5a: uma conta (login) com várias marcas. A marca aponta para quem faz login.
        "Conta": {"tipo": "relation", "alvo": "Clientes", "par": "Marcas"},
        "Marcas": {"tipo": "relation", "alvo": "Clientes", "par": "Conta"},
        "Cor": {"tipo": "select", "opcoes": ["Azul", "Verde", "Roxo", "Laranja", "Amarelo", "Ciano"]},
    },
    "Posts": {
        "Título": {"tipo": "title"},
        "Cliente": {"tipo": "relation", "alvo": "Clientes"},
        "Data": {"tipo": "date"},
        "Plataforma": {"tipo": "multi_select", "opcoes": ["IG Reel", "IG Feed", "IG Story", "TikTok"]},
        "Status": {"tipo": "select", "opcoes": ["Gravação", "Em produção", "Para aprovar", "Agendado", "Publicado"],
                   # 6.0: o mesmo Status ganha os estados do pipeline (sem campo "Etapa" separado)
                   "opcoes_fase6": ["Ideia", "Planejado", "Aprovado", "Medido", "Atrasado", "Bloqueado", "Travou"]},
        "Legenda": {"tipo": "rich_text"},
        "Hashtags": {"tipo": "rich_text"},
        "Link Drive": {"tipo": "url"},
        "Link publicado": {"tipo": "url"},
        "Gravação": {"tipo": "relation", "alvo": "Gravações", "par": "Posts"},
        "Stories": {"tipo": "number"},           # 1.5a: one row per brand per day = how many stories
        "Stories postados": {"tipo": "number"},  # how many of them are already posted
        # 2.0: aprovação pelo cliente
        "Aprovação": {"tipo": "select", "opcoes": ["Pendente", "Aprovado", "Ajuste pedido"]},
        "Comentário do cliente": {"tipo": "rich_text"},
        "Respondido em": {"tipo": "date"},
        # 6.0: pipeline. Pausar e "Aprovado sobre" NÃO ficam no Notion (dono = o painel, decisão de 2026-12-21).
        "Formato": {"tipo": "select", "opcoes": ["Reel", "Meme", "Feed", "Story"], "fase": 6},
        "Instagram ID": {"tipo": "rich_text", "fase": 6},   # só cópia; o painel guarda o original
    },
    "Gravações": {
        "Título": {"tipo": "title"},
        "Cliente": {"tipo": "relation", "alvo": "Clientes"},
        "Data": {"tipo": "date"},
        "Endereço": {"tipo": "rich_text"},
        "Checklist": {"tipo": "rich_text"},
        "Posts": {"tipo": "relation", "alvo": "Posts", "par": "Gravação"},
        "Status": {"tipo": "select", "opcoes": ["Confirmada", "A confirmar", "Solicitada pelo cliente", "Pedido de remarcação"]},
        "Pedido do cliente": {"tipo": "rich_text"},
        "Google Event ID": {"tipo": "rich_text"},
    },
    "Sugestões": {  # 2.0
        "Título": {"tipo": "title"},
        "Cliente": {"tipo": "relation", "alvo": "Clientes"},
        "Link": {"tipo": "url"},
        "Tipo": {"tipo": "select", "opcoes": ["Reel", "Trend/Áudio", "Estilo", "Ideia"]},
        "Nota": {"tipo": "rich_text"},
        "Status": {"tipo": "select", "opcoes": ["Recebida", "Em análise", "Vai virar post", "Não desta vez"]},
        "Post gerado": {"tipo": "relation", "alvo": "Posts"},
        "Criado em": {"tipo": "created_time"},
    },
    "Datas especiais": {  # 6.0 / 6.5: revisadas uma vez por ano com o Bruno
        "Nome": {"tipo": "title"},
        "Data": {"tipo": "date"},
        "Tipo": {"tipo": "select", "opcoes": ["Feriado", "Data comemorativa"]},
        "Marcas": {"tipo": "relation", "alvo": "Clientes"},
        "Ideia": {"tipo": "rich_text"},
    },
}
# Fase 6: enquanto não existe no Notion, é só aviso (o deploy não para). Com --fase6 vira erro.
BANCOS_FASE6 = {"Datas especiais"}


def da_fase6(banco, regra=None):
    return banco in BANCOS_FASE6 or bool(regra and regra.get("fase") == 6)

NOME_TIPO = {
    "title": 'Título "Aa"', "rich_text": "Texto", "phone_number": "Telefone", "url": "URL",
    "checkbox": "Caixa de seleção", "relation": "Relação", "date": "Data",
    "multi_select": "Seleção múltipla", "select": "Selecionar", "status": "Status", "number": "Número",
    "created_time": "Hora de criação",
}


# ── API ──────────────────────────────────────────────────────────────────────
class Notion:
    def __init__(self, token, versao):
        self.h = {"Authorization": f"Bearer {token}", "Notion-Version": versao, "Content-Type": "application/json"}

    def req(self, metodo, caminho, corpo=None):
        dados = json.dumps(corpo).encode() if corpo is not None else None
        r = urllib.request.Request(API + caminho, data=dados, headers=self.h, method=metodo)
        try:
            with urllib.request.urlopen(r, timeout=20) as resp:
                return json.load(resp)
        except urllib.error.HTTPError as e:
            msg = e.read().decode("utf-8", "replace")
            if e.code == 401:
                sys.exit("✗ Token recusado pelo Notion (401). Confira o token em private/secrets.json.")
            sys.exit(f"✗ Erro {e.code} do Notion em {caminho}: {msg[:400]}")
        except urllib.error.URLError as e:
            sys.exit(f"✗ Sem conexão com o Notion: {e.reason}")

    def fontes(self):
        """Todas as fontes de dados que a conexão enxerga (com paginação)."""
        out, cursor = [], None
        while True:
            corpo = {"filter": {"property": "object", "value": "data_source"}, "page_size": 100}
            if cursor:
                corpo["start_cursor"] = cursor
            r = self.req("POST", "/search", corpo)
            out += r.get("results", [])
            if not r.get("has_more"):
                return out
            cursor = r.get("next_cursor")

    def fonte(self, fid):
        return self.req("GET", f"/data_sources/{fid}")

    def consultar(self, fid, filtro=None):
        out, cursor = [], None
        while True:
            corpo = {"page_size": 100, "result_type": "page"}
            if filtro:
                corpo["filter"] = filtro
            if cursor:
                corpo["start_cursor"] = cursor
            r = self.req("POST", f"/data_sources/{fid}/query", corpo)
            out += r.get("results", [])
            if not r.get("has_more"):
                return out
            cursor = r.get("next_cursor")

    def pagina(self, pid):
        return self.req("GET", f"/pages/{pid}")


def titulo(obj):
    return nfc("".join(t.get("plain_text", "") for t in obj.get("title") or []))


# ── Conferência do esquema ───────────────────────────────────────────────────
def conferir_esquema(api, fase6=False):
    erros, avisos = [], []

    def falta(msg, f6):  # o que é da Fase 6 e ainda não existe: aviso, a não ser com --fase6
        (erros if (not f6 or fase6) else avisos).append(msg + (" [Fase 6]" if f6 else ""))
    todas = api.fontes()
    por_nome = {}
    for f in todas:
        if f.get("in_trash"):
            continue
        nome = titulo(f) or titulo(api.fonte(f["id"]))
        por_nome.setdefault(nome, []).append(f)

    ids = {}
    for banco in SPEC:
        achados = por_nome.get(nfc(banco), [])
        if not achados:
            parecidos = [n for n in por_nome if n.lower().replace("õ", "o").replace("ç", "c") ==
                         banco.lower().replace("õ", "o").replace("ç", "c")]
            dica = f' (achei "{parecidos[0]}": confira acentos)' if parecidos else \
                " (o banco não existe ou a conexão não tem acesso a ele: Passo 4 do guia)"
            falta(f'Banco "{banco}" não encontrado{dica}.', da_fase6(banco))
            continue
        if len(achados) > 1:
            erros.append(f'Existem {len(achados)} bancos chamados "{banco}". Deixe só um (ou renomeie os outros).')
            continue
        ids[banco] = achados[0]["id"]

    for banco, props_esperadas in SPEC.items():
        if banco not in ids:
            continue
        fonte = api.fonte(ids[banco])
        props = {nfc(k): v for k, v in (fonte.get("properties") or {}).items()}
        for nome, regra in props_esperadas.items():
            p = props.get(nfc(nome))
            if p is None:
                parecida = next((k for k in props if k.lower() == nome.lower() or
                                 unicodedata.normalize("NFD", k).encode("ascii", "ignore").decode().lower() ==
                                 unicodedata.normalize("NFD", nome).encode("ascii", "ignore").decode().lower()), None)
                dica = f' (existe "{parecida}": renomeie para "{nome}")' if parecida else ""
                falta(f'{banco}: falta a propriedade "{nome}" ({NOME_TIPO[regra["tipo"]]}){dica}.', da_fase6(banco, regra))
                continue
            if p["type"] != regra["tipo"]:
                extra = ' Use "Selecionar", não "Status".' if p["type"] == "status" else ""
                erros.append(f'{banco}.{nome}: tipo é "{NOME_TIPO.get(p["type"], p["type"])}", '
                             f'deveria ser "{NOME_TIPO[regra["tipo"]]}".{extra}')
                continue
            if "opcoes" in regra:
                existentes = [nfc(o["name"]) for o in p[p["type"]].get("options", [])]
                for o in regra["opcoes"]:
                    if nfc(o) not in existentes:
                        falta(f'{banco}.{nome}: falta a opção "{o}".', da_fase6(banco, regra))
                for o in regra.get("opcoes_fase6", []):
                    if nfc(o) not in existentes:
                        falta(f'{banco}.{nome}: falta a opção "{o}".', True)
                for o in existentes:
                    if o not in [nfc(x) for x in regra["opcoes"] + regra.get("opcoes_fase6", [])]:
                        avisos.append(f'{banco}.{nome}: opção extra "{o}" (o painel vai ignorá-la).')
            if regra["tipo"] == "relation":
                rel = p["relation"]
                alvo_id = ids.get(regra["alvo"])
                if alvo_id and rel.get("data_source_id", "").replace("-", "") != alvo_id.replace("-", ""):
                    erros.append(f'{banco}.{nome}: a relação aponta para outro banco. Deveria apontar para "{regra["alvo"]}".')
                if "par" in regra:
                    if rel.get("type") != "dual_property":
                        erros.append(f'{banco}.{nome}: a relação precisa ser de mão dupla ("Mostrar em {regra["alvo"]}").')
                    elif nfc(rel["dual_property"].get("synced_property_name")) != nfc(regra["par"]):
                        erros.append(f'{banco}.{nome}: do outro lado a coluna deve se chamar "{regra["par"]}".')
        for k in props:
            if k not in [nfc(n) for n in props_esperadas] and props_esperadas:
                avisos.append(f'{banco}: propriedade extra "{k}" (tudo bem, o painel ignora).')
    return ids, erros, avisos


# ── Conferência dos dados de teste (opcional, --dados) ───────────────────────
def texto(prop):
    if not prop:
        return ""
    t = prop.get("type")
    if t in ("title", "rich_text"):
        return "".join(x.get("plain_text", "") for x in prop[t])
    if t in ("url", "phone_number"):
        return prop[t] or ""
    return ""


def conferir_dados(api, ids):
    erros = []
    clientes = api.consultar(ids["Clientes"])
    por_nome = {}
    for c in clientes:
        pg = api.pagina(c["id"])
        pr = pg["properties"]
        nome = nfc(texto(pr.get("Nome")))
        por_nome[nome] = pg
        tok, ics, pin = texto(pr.get("Token")).strip(), texto(pr.get("ICS Token")).strip(), texto(pr.get("PIN")).strip()
        conta = (pr.get("Conta") or {}).get("relation") or []
        if conta and len(conta) > 1:
            erros.append(f'Cliente "{nome}": Conta aponta para {len(conta)} clientes. Uma marca pertence a UMA conta.')
        if conta and not tok:
            continue  # marca sem login próprio: entra pelo login da Conta
        if nome == "Teste C":
            continue  # marca de teste sem Conta e sem login (nunca deve aparecer)
        if not re.fullmatch(r"[A-Za-z0-9]{32}", tok):
            erros.append(f'Cliente "{nome}": Token inválido (use tools/gerar_acesso.py).')
        if not re.fullmatch(r"[A-Za-z0-9]{32}", ics):
            erros.append(f'Cliente "{nome}": ICS Token inválido (use tools/gerar_acesso.py).')
        if not re.fullmatch(r"\d{4}", pin):
            erros.append(f'Cliente "{nome}": PIN deve ter exatamente 4 dígitos.')
        cod = texto(pr.get("Código")).strip()
        if cod and not re.fullmatch(r"\d{6}", cod):
            erros.append(f'Cliente "{nome}": Código deve ter exatamente 6 dígitos (ou ficar vazio).')
    tokens = [t for t in (texto(p["properties"].get("Token")).strip() for p in por_nome.values()) if t]
    if len(tokens) != len(set(tokens)):
        erros.append("Dois clientes têm o mesmo Token. Cada cliente precisa do seu.")
    codigos = [t for t in (texto(p["properties"].get("Código")).strip() for p in por_nome.values()) if t]
    if len(codigos) != len(set(codigos)):
        erros.append("Dois clientes têm o mesmo Código. Cada cliente precisa do seu (o login por código recusa os dois).")
    for n in ("Teste", "Teste B", "Teste Loja", "Teste Café", "Teste C", "Teste B Filial"):
        if n not in por_nome:
            erros.append(f'Cliente de teste "{n}" não existe em Clientes.')
    if erros:
        return erros
    teste, teste_b = por_nome["Teste"]["id"], por_nome["Teste B"]["id"]
    posts_t = api.consultar(ids["Posts"], {"property": "Cliente", "relation": {"contains": teste}})
    posts_b = api.consultar(ids["Posts"], {"property": "Cliente", "relation": {"contains": teste_b}})
    sem_cliente = api.consultar(ids["Posts"], {"property": "Cliente", "relation": {"is_empty": True}})
    grav_t = api.consultar(ids["Gravações"], {"property": "Cliente", "relation": {"contains": teste}})
    print(f"  Posts do Teste: {len(posts_t)} (esperado 11) · Teste B: {len(posts_b)} (esperado 1) · "
          f"sem Cliente: {len(sem_cliente)} (esperado ≥1) · Gravações do Teste: {len(grav_t)} (esperado 2)")
    if len(posts_t) != 11:
        erros.append(f"Teste deveria ter 11 posts: 6 da etapa 0.3 + 3 do dia cheio (stories, post, reel) "
                     f"+ 2 já respondidos da etapa 2.2 (aprovado, ajuste pedido) (tem {len(posts_t)}).")
    for marca, conta, n_posts in (("Teste Loja", teste, 3), ("Teste Café", teste, 3), ("Teste C", None, 1), ("Teste B Filial", teste_b, 1)):
        pg = por_nome[marca]
        rel = [r["id"] for r in (pg["properties"].get("Conta") or {}).get("relation") or []]
        if rel != ([conta] if conta else []):
            erros.append(f'"{marca}": Conta deveria ser {"Teste" if conta == teste else "Teste B" if conta else "vazia"}.')
        n = len(api.consultar(ids["Posts"], {"property": "Cliente", "relation": {"contains": pg["id"]}}))
        if n != n_posts:
            erros.append(f'"{marca}" deveria ter {n_posts} posts (tem {n}).')
    if len(posts_b) != 1:
        erros.append(f"Teste B deveria ter 1 post (tem {len(posts_b)}).")
    if not sem_cliente:
        erros.append('Falta o post "Ideia interna" sem Cliente.')
    if len(grav_t) != 2:
        erros.append(f"Teste deveria ter 2 gravações (tem {len(grav_t)}).")
    return erros


GUIA = os.path.join(RAIZ, "docs", "ASSISTENTE_ESQUEMA.md")


def main():
    if "--guia" in sys.argv:  # 5.2: guia do assistente no celular, a partir do SPEC (não acessa o Notion)
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        from assistente_guia import gerar
        with open(GUIA, "w", encoding="utf-8", newline="\n") as f:
            f.write(gerar(SPEC))
        print("✓ docs/ASSISTENTE_ESQUEMA.md gerado.")
        sys.exit(0)
    if not os.path.exists(SECRETS):
        sys.exit("✗ private/secrets.json não existe. Copie private/secrets.example.json e cole o token (Passo 5 do guia).")
    with open(SECRETS, encoding="utf-8") as f:
        cfg = json.load(f)
    if not cfg.get("notion_token"):
        sys.exit('✗ "notion_token" está vazio em private/secrets.json (Passo 5 do guia).')
    api = Notion(cfg["notion_token"], cfg.get("notion_version") or VERSAO_PADRAO)

    print("Conferindo bancos do Notion…")
    ids, erros, avisos = conferir_esquema(api, fase6="--fase6" in sys.argv)
    if "--dados" in sys.argv and not erros:
        print("Conferindo dados de teste…")
        erros += conferir_dados(api, ids)

    for a in avisos:
        print("  ⚠", a)
    for e in erros:
        print("  ✗", e)
    print(f"\n{len(erros)} diferença(s)." if erros else "\n✓ 0 diferenças.")

    if "--salvar" in sys.argv and all(b in ids for b in SPEC if b not in BANCOS_FASE6):
        cfg.setdefault("data_sources", {}).update(ids)
        cfg.setdefault("notion_version", VERSAO_PADRAO)
        with open(SECRETS, "w", encoding="utf-8") as f:
            json.dump(cfg, f, ensure_ascii=False, indent=2)
        print("IDs dos bancos salvos em private/secrets.json.")
    sys.exit(1 if erros else 0)


if __name__ == "__main__":
    main()
