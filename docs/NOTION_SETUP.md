# Configurar o Notion para o Painel de Clientes

Guia passo a passo (etapa 0.3 do ROADMAP). Tempo estimado: 40–60 min.
No fim, você roda um script que confere se está tudo certo. Ele diz exatamente o que corrigir.

> **Regra de ouro:** os **nomes** das propriedades e das opções precisam ser **idênticos** aos deste guia,
> com acentos, maiúsculas e espaços. O painel procura por esses nomes. Se um nome mudar, o item some do painel.

---

## Passo 1: Página-mãe

1. No Notion, na barra lateral, crie uma página nova chamada **Painel de Clientes**.
   Pode ser em "Particular" (Private).
2. Os 4 bancos de dados abaixo ficam **dentro** dessa página.

> O link "Bem-vindo ao Notion" é a página de boas-vindas que todo Notion novo traz. Pode apagar ou ignorar.

## Passo 2: Criar os 4 bancos de dados

Dentro de **Painel de Clientes**, digite `/banco de dados` (ou `/database`) e escolha **Banco de dados: página inteira**
(*Database – Full page*). Repita 4 vezes, com estes nomes exatos:

1. `Clientes`
2. `Posts`
3. `Gravações`
4. `Sugestões`

Todo banco novo já vem com uma coluna de título chamada "Nome" (ou "Name"). Nos passos abaixo você **renomeia** essa coluna.
Ela é a que tem o ícone "Aa". Apague as colunas de exemplo que o Notion criar (ex.: "Tags").

Para criar uma propriedade: clique no **+** no fim dos cabeçalhos da tabela, escolha o tipo e digite o nome.
O tipo aparece em português no Notion. O nome em inglês está entre parênteses para ajudar.

### 2.1 Clientes

| Nome da propriedade | Tipo | Observação |
|---|---|---|
| `Nome` | Título "Aa" (*Title*) | Já existe. Só confirme o nome. |
| `Token` | Texto (*Text*) | Gerado pelo script (Passo 6). Nunca invente. |
| `PIN` | Texto (*Text*) | 4 dígitos, gerado pelo script. É **Texto**, não Número (para manter zeros à esquerda). |
| `ICS Token` | Texto (*Text*) | Gerado pelo script. |
| `WhatsApp` | Telefone (*Phone*) | Ex.: +55 54 99999-9999 |
| `Logo` | URL | Link de uma imagem do logo (pode ficar vazio). |
| `Ativo` | Caixa de seleção (*Checkbox*) | Desmarcado = o cliente perde o acesso na hora. |
| `Conta` | Relação (*Relation*) → **Clientes** (o próprio banco), **mão dupla**: do outro lado a coluna se chama `Marcas` | Só para **marcas** de um cliente que tem várias. Na linha da marca, aponte para o cliente que faz login. Deixe vazio nos clientes normais. (Etapa 1.5a) |
| `Marcas` | (criada sozinha pela relação `Conta`) | Na linha de quem faz login, mostra as marcas dele. Não precisa preencher. |
| `Cor` | Selecionar (*Select*): Azul, Verde, Roxo, Laranja, Amarelo, Ciano | Cor da marca no calendário. Vazio = o painel escolhe. |

### 2.2 Posts

| Nome da propriedade | Tipo | Opções / observação |
|---|---|---|
| `Título` | Título "Aa" (*Title*) | Renomeie a coluna "Nome" para `Título`. |
| `Cliente` | Relação (*Relation*) → **Clientes** | Pode ativar "Mostrar em Clientes", tanto faz. |
| `Data` | Data (*Date*) | Com ou sem horário. Sem horário aparece como "horário a definir". |
| `Plataforma` | Seleção múltipla (*Multi-select*) | `IG Reel`, `IG Feed`, `IG Story`, `TikTok` |
| `Status` | **Selecionar** (*Select*) | `Gravação`, `Em produção`, `Para aprovar`, `Agendado`, `Publicado` |
| `Legenda` | Texto (*Text*) | |
| `Hashtags` | Texto (*Text*) | |
| `Link Drive` | URL | Prévia do vídeo (veja a regra do Drive no Passo 8). |
| `Link publicado` | URL | Link do post depois de publicado. |
| `Gravação` | Relação (*Relation*) → **Gravações** | **Ative "Mostrar em Gravações"** e dê o nome `Posts` à coluna do outro lado. |
| `Stories` | Número (*Number*) | Só na linha "stories do dia": quantos stories a marca posta naquele dia (ex.: 2). Vazio = post comum. |
| `Stories postados` | Número (*Number*) | Quantos desses já foram postados (0, 1, 2…). É o único campo que você muda durante o dia. |
| `Aprovação` | **Selecionar** (*Select*) | `Pendente`, `Aprovado`, `Ajuste pedido`. Etapa 2.0. O **cliente** responde pelo painel (Fase 2); você não precisa mexer. |
| `Comentário do cliente` | Texto (*Text*) | O painel preenche quando o cliente pede ajuste. |
| `Respondido em` | Data (*Date*) | O painel preenche com a hora da resposta do cliente. |

> ⚠ **Status:** o Notion tem um tipo chamado "Status" e outro chamado "Selecionar". Use **Selecionar** (*Select*).
> O tipo "Status" tem grupos fixos e não funciona com este painel.

### 2.3 Gravações

| Nome da propriedade | Tipo | Opções / observação |
|---|---|---|
| `Título` | Título "Aa" (*Title*) | Renomeie "Nome" para `Título`. |
| `Cliente` | Relação (*Relation*) → **Clientes** | |
| `Data` | Data (*Date*) | Ao preencher, ligue **"Data de término"** e **"Incluir horário"**. Início–fim = duração. |
| `Endereço` | Texto (*Text*) | Endereço completo (vira link do Google Maps). |
| `Checklist` | Texto (*Text*) | Um item por linha (Shift+Enter para quebrar linha). |
| `Posts` | Relação | **Criada automaticamente** pelo "Mostrar em Gravações" do passo 2.2. Confirme o nome `Posts`. |
| `Status` | **Selecionar** (*Select*) | `Confirmada`, `A confirmar`, `Solicitada pelo cliente`, `Pedido de remarcação` |
| `Pedido do cliente` | Texto (*Text*) | O painel preenche quando o cliente pede (etapa 2.4). Só você vê: o cliente não vê este texto. |
| `Google Event ID` | Texto (*Text*) | Fica vazio. O painel preenche na Fase 3. Não edite. |

### 2.4 Sugestões

Criado na etapa 2.0. O **cliente** cria as sugestões pelo painel (Fase 2); você só muda o `Status`.

| Nome da propriedade | Tipo | Opções / observação |
|---|---|---|
| `Título` | Título "Aa" (*Title*) | O painel preenche (resumo do link ou da ideia). |
| `Cliente` | Relação (*Relation*) → **Clientes** | O painel preenche. |
| `Link` | URL | Instagram, TikTok, YouTube, Pinterest ou Drive. Pode ficar vazio (ideia só em texto). |
| `Tipo` | **Selecionar** (*Select*) | `Reel`, `Trend/Áudio`, `Estilo`, `Ideia` |
| `Nota` | Texto (*Text*) | O que o cliente escreveu. |
| `Status` | **Selecionar** (*Select*) | `Recebida`, `Em análise`, `Vai virar post`, `Não desta vez`. O cliente vê este status. |
| `Post gerado` | Relação (*Relation*) → **Posts** | Quando a sugestão virar post, ligue aqui o post criado. |
| `Criado em` | Hora de criação (*Created time*) | Automático. |

**Transformar uma sugestão em post:** crie o post em **Posts** (com Cliente e Data), volte na sugestão, ligue o post em
`Post gerado` e mude o `Status` para `Vai virar post`.

**O que o cliente vê** (aba **Sugestões** do painel): cada sugestão com o `Tipo`, o `Título`, o link, a data em que mandou e o
`Status`. Quando `Post gerado` aponta para um post **dele** que já tem `Data`, aparece "Virou este post" com o post (um post
de outro cliente nunca aparece). O painel cria o `Título` sozinho (a 1ª linha da ideia, ou "Link do Instagram", "Link do
TikTok"…); você pode renomear à vontade. Uma mudança sua aparece no painel em até 1 minuto (logo depois de o cliente enviar,
em até 2).

## Passo 3: Criar a conexão (a "chave" do painel)

Só o **dono do workspace** consegue criar a conexão (você).

1. Abra **https://app.notion.com/developers/connections**
   Confira, na barra lateral, se você está no workspace certo: a conexão fica presa a ele.
2. Na aba **Developer connections**, clique em **New connection**.
3. Nome: `Painel brunoedita`. Em **Authentication method** escolha **API token** → **Create connection**.
4. Na aba **Configuration**, deixe ligado **apenas**:
   - ✅ Read content (ler)
   - ✅ Update content (atualizar), usado na Fase 2 (aprovações)
   - ✅ Insert content (inserir), usado na Fase 2 (sugestões)
   - ⬜ Read user information: **desligado** (o painel não precisa)
5. Ainda em **Configuration**, copie o **API token**.

> 🔒 **Nunca** cole o token no chat, no WhatsApp ou em qualquer arquivo além do indicado no Passo 5.
> Se ele vazar, volte em **Configuration** e gere outro (*refresh*). O antigo para de funcionar na hora.

## Passo 4: Dar acesso à conexão

1. Abra a página **Painel de Clientes**.
2. Clique em **•••** (canto superior direito) → **Conexões** (*Connections*) → **+ Adicionar conexão** → escolha `Painel brunoedita` → confirme.
3. Isso dá acesso à página e ao que está dentro dela. O Notion não garante isso para bancos de dados filhos.
   Se o script do Passo 7 disser que falta algum banco, abra o banco e repita o item 2 **nele**.

Dê acesso **só** a essa página, não ao workspace inteiro. Assim, se a chave vazar um dia, ela só alcança o painel.

## Passo 5: Guardar o token no seu PC

1. Na pasta `G:\Bruno\CLAUDE\_PAINEL_CLIENTES\private\`, copie o arquivo `secrets.example.json` e renomeie a cópia para `secrets.json`.
2. Abra o `secrets.json` no Bloco de Notas e cole o token entre as aspas de `"notion_token"`.
3. Salve. Essa pasta `private` nunca vai para o GitHub nem para o site.

## Passo 6: Clientes de teste (com códigos gerados)

No terminal, dentro de `G:\Bruno\CLAUDE\_PAINEL_CLIENTES`:

```
python tools/gerar_acesso.py
```

Ele mostra um **Token**, um **ICS Token** e um **PIN**. Crie em **Clientes**:

| Nome | Token / ICS Token / PIN | Ativo |
|---|---|---|
| `Teste` | rode o script e cole os 3 valores | ✅ |
| `Teste B` | rode o script **de novo** (valores novos) | ✅ |

Depois crie os dados de teste exatamente assim (todos com `Cliente` = **Teste**, exceto onde indicado):

**Posts**

| Título | Data | Plataforma | Status | Observação |
|---|---|---|---|---|
| Teste: em produção | esta semana, com horário | IG Reel | Em produção | preencha Legenda e Hashtags |
| Teste: para aprovar | esta semana, com horário | IG Feed, TikTok | Para aprovar | preencha Link Drive |
| Teste: publicado | esta semana, com horário | IG Story | Publicado | preencha Link publicado |
| Teste: só o dia | esta semana, **sem** horário | TikTok | Agendado | |
| Teste: antigo | 6 meses atrás | IG Reel | Publicado | |
| Teste: mês que vem | mês que vem | IG Reel | Gravação | |
| Ideia interna | qualquer | IG Reel | Em produção | **Sem Cliente.** Nunca pode aparecer no painel. |
| Teste B: post | esta semana | IG Reel | Agendado | Cliente = **Teste B** |

**Gravações**

| Título | Data (início–fim) | Observação |
|---|---|---|
| Teste: gravação da semana | esta semana, ex. 14:00–17:00 | Endereço + Checklist (3 linhas). Em `Posts`, ligue "Teste: em produção" e "Teste: para aprovar". Status Confirmada. |
| Teste: virada | um dia às 22:00 até o dia seguinte às 01:00 | Status A confirmar. |

## Passo 7: Conferir com o script

```
python tools/notion_schema_check.py
```

- Ele lista cada diferença em português ("falta a propriedade X", "opção Y escrita diferente"...).
- Corrija no Notion e rode de novo até aparecer **`0 diferenças`**.
- Com `--salvar`, ele grava os IDs dos bancos no `secrets.json` (não precisa copiar nada à mão):
  `python tools/notion_schema_check.py --salvar`

### Pedidos de gravação dos clientes (etapa 2.4)

O cliente pode pedir pelo painel, e o `Status` da gravação mostra o que esperar de você:

- **Pedir remarcação** (numa gravação `Confirmada` ou `A confirmar` que ainda não começou): o `Status` vira
  `Pedido de remarcação` e `Pedido do cliente` recebe o motivo e até 3 datas possíveis (com manhã / tarde / noite).
  **A `Data` não muda.** O cliente continua vendo a data antiga, com "Remarcação pedida".
  → Para responder: combine com o cliente, troque a `Data` (com o horário) e volte o `Status` para `Confirmada`
  (ou `A confirmar`). Se não der para mudar, só volte o `Status`: a data antiga continua valendo.
- **Sugerir gravação** (botão "Sugerir uma gravação" no fim da Semana): o painel **cria** uma gravação com `Status`
  `Solicitada pelo cliente`, **sem `Data`**, título "Pedido de gravação · sex 18/12 (tarde) ou seg 21/12", e o que gravar +
  as datas em `Pedido do cliente`. Sem `Data`, ela não aparece no calendário nem no Google/Apple Agenda do cliente.
  → Para confirmar: preencha a `Data` (com o horário), o `Endereço`, o `Checklist` se tiver, troque o título se quiser
  e mude o `Status` para `Confirmada`. Se não for gravar, mova a página para a lixeira (ou avise o cliente antes).

Enquanto o `Status` for `Pedido de remarcação` ou `Solicitada pelo cliente`, o cliente vê o pedido em **"Aguardando
confirmação"** no topo da Semana. Pode deixar `Pedido do cliente` como está depois de responder: o cliente nunca vê esse texto.
Uma resposta sua aparece no painel em até 1 minuto.

## Passo 8: Regras para o dia a dia (vale para sempre)

1. **Todo post com `Cliente` preenchido aparece para aquele cliente.** Ideias internas ficam **sem Cliente** até estarem prontas.
2. **Links do Drive:** compartilhe como **"Qualquer pessoa com o link: Leitor"**. Senão o cliente vê "acesso negado".
3. **Não renomeie** propriedades nem opções. Se precisar, me avise antes: o script de conferência roda antes de cada publicação e trava se algo mudar.
4. **Novo cliente:** rode `python tools/gerar_acesso.py`, crie a linha em Clientes com os 3 valores e marque Ativo. Mande o link + PIN pelo WhatsApp.
5. **Cliente saiu:** desmarque **Ativo**. Não apague (o histórico continua no Notion).
6. **Trocar o PIN** de um cliente desconecta todos os celulares dele. Ele digita o PIN novo uma vez.
7. **Cliente com várias marcas** (ex.: um dono com 3 empresas): o login é a linha principal (com Token, PIN, ICS Token, Ativo).
   Crie uma linha em Clientes para **cada outra marca**, preencha `Conta` = a linha principal e escolha uma `Cor`. A marca **não precisa** de Token/PIN.
   Os posts e gravações de cada marca usam `Cliente` = a marca. O dono vê tudo junto no mesmo calendário, com a cor e o nome de cada marca.
   Uma marca pertence a **uma** conta só. Se a marca também precisar de um login próprio (ex.: o gerente da loja), gere Token/PIN para ela: esse login vê só aquela marca.
8. **Stories: UMA linha por marca por dia**, não uma por story. Em Posts: Título `Stories`, `Cliente` = a marca, `Data` = o dia
   (**sem horário**), `Plataforma` = IG Story, `Stories` = quantos (ex.: 2), `Stories postados` = 0. Ao postar, mude só `Stories postados`
   (0 → 1 → 2). O cliente vê "2 stories · 1 de 2 postados" e depois "Postados ✓". `Status` pode ficar vazio.
   - **Marca com stories fixos todo dia** → modelo que se repete sozinho (faça uma vez por marca):
     1. No banco **Posts**, clique na setinha ao lado de **New / Novo** → **+ New template / Novo modelo**.
     2. No modelo: Título `Stories`, `Cliente` = a marca, `Plataforma` = IG Story, `Stories` = 2, `Stories postados` = 0.
        Em `Data`, escolha **Today / Hoje** (assim cada cópia recebe o dia em que foi criada). Volte.
     3. Na setinha de novo, no modelo → **•••** → **Repeat / Repetir** → **Daily / Diário**, de manhã cedo.
        O Notion cria a linha do dia sozinho. Você só muda `Stories postados`.
   - **Marca com stories que mudam todo dia** → crie a linha você mesmo (ou duplique a de ontem e troque a data).
9. **Notion limpo:** crie visualizações (views) no Notion à vontade: "Hoje", "Esta semana", uma por marca, passado escondido.
   O painel **não usa** as visualizações: ele lê o banco inteiro direto, com o próprio filtro. Esconder algo numa view esconde só de você.
