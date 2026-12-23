"""Gera docs/ASSISTENTE_ESQUEMA.md (o guia de esquema do assistente no celular, etapa 5.2).

O guia sai da MESMA especificação que tools/notion_schema_check.py confere (SPEC), mais uma nota por propriedade
(NOTAS, abaixo). Assim o que o assistente sabe do Notion é sempre o que o painel espera.

Uso:
  python tools/notion_schema_check.py --guia      # regrava docs/ASSISTENTE_ESQUEMA.md (não acessa o Notion)
  python tools/test_assistente.py                 # falha se o arquivo não bate com o SPEC

Nada aqui pode ter dados reais de clientes: o repositório é público.
"""

# Quem preenche cada campo. "segredo" = nunca ler em voz alta, copiar ou escrever.
#   bruno   = o Bruno (ou o assistente, depois do "sim")
#   painel  = o servidor do painel; não mexer
#   cliente = o cliente pelo painel; não mexer
#   auto    = o Notion
NOTAS = {
    "Clientes": {
        "Nome": ("bruno", "Nome do cliente ou da marca, como o cliente vê."),
        "Token": ("segredo", "Link de acesso do cliente. Gerado no PC (gerar_acesso.py)."),
        "PIN": ("segredo", "4 dígitos. Gerado no PC."),
        "Código": ("segredo", "6 dígitos para entrar pelo endereço único brunoedita.com.br/painel. Gerado no PC. Um diferente para cada cliente."),
        "ICS Token": ("segredo", "Link da agenda do cliente. Gerado no PC."),
        "WhatsApp": ("bruno", "Telefone com DDI, ex.: +55 54 99999-9999."),
        "Logo": ("bruno", "Link https de uma imagem do logo. Pode ficar vazio."),
        "Ativo": ("bruno", "Desmarcado = o cliente perde o acesso na hora. Avise isso na confirmação."),
        "Conta": ("bruno", "Só em marcas: aponta para o cliente que faz login. Uma marca pertence a uma conta só."),
        "Marcas": ("auto", "Lado de volta de Conta. Não preencher."),
        "Cor": ("bruno", "Cor da marca no calendário. Vazio = o painel escolhe."),
    },
    "Posts": {
        "Título": ("bruno", "Nome curto do post."),
        "Cliente": ("bruno", "A marca/cliente. Com Cliente, o cliente VÊ o post na hora. Ideia interna = sem Cliente."),
        "Data": ("bruno", "Dia (com ou sem horário). Sem horário = 'horário a definir'. Sem Data = não aparece no painel."),
        "Plataforma": ("bruno", "Uma ou mais."),
        "Status": ("bruno", "Só o Bruno muda. Ir para 'Para aprovar' manda aviso ao cliente. Os estados da Fase 6 "
                   "(Ideia, Planejado, Aprovado, Medido, Atrasado, Bloqueado, Travou) são do pipeline: o painel muda "
                   "Aprovado, Medido, Atrasado e Travou sozinho; o Bruno usa Ideia, Planejado e Bloqueado. Até a Fase 6 "
                   "ficar pronta, não use esses estados em posts com Cliente (o cliente vê o post sem status)."),
        "Legenda": ("bruno", "Texto da legenda."),
        "Hashtags": ("bruno", "Hashtags, separadas por espaço."),
        "Link Drive": ("bruno", "Prévia do vídeo. Precisa estar como 'Qualquer pessoa com o link: Leitor'."),
        "Link publicado": ("bruno", "Link do post depois de publicado."),
        "Gravação": ("bruno", "A gravação de onde o post sai."),
        "Stories": ("bruno", "Só na linha 'Stories' do dia: quantos stories a marca posta. Vazio = post comum."),
        "Stories postados": ("bruno", "Quantos desses já foram postados (0, 1, 2…)."),
        "Aprovação": ("cliente", "O cliente responde pelo painel. O Bruno só volta para 'Pendente' para pedir de novo."),
        "Comentário do cliente": ("cliente", "O que o cliente escreveu ao responder."),
        "Respondido em": ("cliente", "Hora da resposta do cliente."),
        "Formato": ("bruno", "Tipo da peça para a cota da semana: Reel, Meme, Feed ou Story. Plataforma continua para o cliente."),
        "Instagram ID": ("painel", "Preenchido pelo painel depois de publicar (só cópia). Não mexer: apagar NÃO faz publicar de novo."),
    },
    "Gravações": {
        "Título": ("bruno", "Nome curto da gravação."),
        "Cliente": ("bruno", "A marca/cliente."),
        "Data": ("bruno", "Início e fim, com horário (fim = início + duração). Pedido novo de cliente fica SEM Data até o Bruno marcar."),
        "Endereço": ("bruno", "Endereço completo (vira link do Google Maps)."),
        "Checklist": ("bruno", "Um item por linha."),
        "Posts": ("auto", "Lado de volta de Posts.Gravação."),
        "Status": ("bruno", "Data + Confirmada/A confirmar manda 'Gravação marcada' ao cliente."),
        "Pedido do cliente": ("cliente", "Motivo e datas que o cliente ofereceu. Só o Bruno vê. Não apagar."),
        "Google Event ID": ("painel", "Preenchido pelo painel (agenda do Google). Não mexer."),
    },
    "Sugestões": {
        "Título": ("cliente", "O painel cria. Pode renomear."),
        "Cliente": ("cliente", "O painel preenche."),
        "Link": ("cliente", "Link que o cliente mandou."),
        "Tipo": ("cliente", "O cliente escolhe."),
        "Nota": ("cliente", "O que o cliente escreveu."),
        "Status": ("bruno", "O cliente vê este status."),
        "Post gerado": ("bruno", "Quando virar post: ligue o post criado e mude Status para 'Vai virar post'."),
        "Criado em": ("auto", "Automático."),
    },
    "Datas especiais": {
        "Nome": ("bruno", "Nome da data, ex.: Dia da Pizza."),
        "Data": ("bruno", "O dia (sem horário)."),
        "Tipo": ("bruno", "Feriado ou Data comemorativa."),
        "Marcas": ("bruno", "As marcas para quem a data importa. Vazio = nenhuma ainda."),
        "Ideia": ("bruno", "Ideia de peça para a data. Pode ficar vazio."),
    },
}

QUEM = {
    "bruno": "Bruno",
    "cliente": "cliente (não mexer)",
    "painel": "painel (não mexer)",
    "auto": "automático",
    "segredo": "🔒 segredo",
}

TIPO = {
    "title": "título", "rich_text": "texto", "phone_number": "telefone", "url": "url", "checkbox": "caixa",
    "relation": "relação", "date": "data", "multi_select": "seleção múltipla", "select": "selecionar",
    "number": "número", "created_time": "hora de criação",
}


def gerar(spec, notas=NOTAS, bancos_fase6=("Datas especiais",)):
    """Texto do guia. Levanta ValueError se uma propriedade do SPEC não tem nota (ou sobra nota)."""
    faltam = [f"{b}.{p}" for b, props in spec.items() for p in props if p not in notas.get(b, {})]
    sobram = [f"{b}.{p}" for b, props in notas.items() for p in props if p not in spec.get(b, {})]
    if faltam or sobram:
        raise ValueError(f"NOTAS fora do SPEC. Faltam: {faltam} · Sobram: {sobram}")

    out = [
        "# Esquema do Notion do painel (gerado, não editar à mão)",
        "",
        "Gerado por `python tools/notion_schema_check.py --guia` a partir da mesma lista que o painel confere.",
        f"Os nomes abaixo são **exatos** (acentos, maiúsculas, espaços). Os {len(spec)} bancos ficam na página **Painel de Clientes**.",
        "",
        "Legenda de \"Quem preenche\": **Bruno** = o Bruno ou você depois do \"sim\" · **cliente / painel (não mexer)** =",
        "nunca alterar · **automático** = o Notion · **🔒 segredo** = nunca ler em voz alta, copiar, mostrar ou escrever.",
        "",
        "**(Fase 6)** = ainda em construção: pode não existir no Notion. Se faltar, tudo bem, não é mudança no Notion;",
        "não crie e não preencha. Se existir, siga a nota.",
        "",
    ]
    for banco, props in spec.items():
        f6 = banco in bancos_fase6
        out += [f"## {banco}" + (" (Fase 6)" if f6 else ""), "", "| Propriedade | Tipo | Opções / destino | Quem preenche | Nota |", "|---|---|---|---|---|"]
        for nome, regra in props.items():
            quem, nota = notas[banco][nome]
            if "opcoes" in regra:
                extra = " · ".join(f"`{o}`" for o in regra["opcoes"])
                if regra.get("opcoes_fase6"):
                    extra += " · (Fase 6:) " + " · ".join(f"`{o}`" for o in regra["opcoes_fase6"])
            elif regra["tipo"] == "relation":
                extra = f"→ {regra['alvo']}" + (f" (mão dupla, outro lado: `{regra['par']}`)" if "par" in regra else "")
            else:
                extra = ""
            marca = " (Fase 6)" if regra.get("fase") == 6 and not f6 else ""
            out.append(f"| `{nome}`{marca} | {TIPO[regra['tipo']]} | {extra} | {QUEM[quem]} | {nota} |")
        out.append("")
    out += [
        "## Como conferir se o Notion mudou",
        "",
        "Busque os bancos dentro de **Painel de Clientes** e compare cada um com as tabelas acima:",
        "",
        "- Falta um banco, uma propriedade ou uma opção, ou o tipo é outro → **o Notion mudou**: avise e não grave nada.",
        "  Exceção: o que está marcado **(Fase 6)** pode faltar.",
        "- Existe uma propriedade ou opção a **mais** → só avise (\"tem a mais: …\"); pode continuar.",
        "",
    ]
    return "\n".join(out)
