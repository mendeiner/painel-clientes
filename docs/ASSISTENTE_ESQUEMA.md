# Esquema do Notion do painel (gerado, não editar à mão)

Gerado por `python tools/notion_schema_check.py --guia` a partir da mesma lista que o painel confere.
Os nomes abaixo são **exatos** (acentos, maiúsculas, espaços). Os 5 bancos ficam na página **Painel de Clientes**.

Legenda de "Quem preenche": **Bruno** = o Bruno ou você depois do "sim" · **cliente / painel (não mexer)** =
nunca alterar · **automático** = o Notion · **🔒 segredo** = nunca ler em voz alta, copiar, mostrar ou escrever.

**(Fase 6)** = ainda em construção: pode não existir no Notion. Se faltar, tudo bem, não é mudança no Notion;
não crie e não preencha. Se existir, siga a nota.

## Clientes

| Propriedade | Tipo | Opções / destino | Quem preenche | Nota |
|---|---|---|---|---|
| `Nome` | título |  | Bruno | Nome do cliente ou da marca, como o cliente vê. |
| `Token` | texto |  | 🔒 segredo | Link de acesso do cliente. Gerado no PC (gerar_acesso.py). |
| `PIN` | texto |  | 🔒 segredo | 4 dígitos. Gerado no PC. |
| `Código` | texto |  | 🔒 segredo | 6 dígitos para entrar pelo endereço único brunoedita.com.br/painel. Gerado no PC. Um diferente para cada cliente. |
| `ICS Token` | texto |  | 🔒 segredo | Link da agenda do cliente. Gerado no PC. |
| `WhatsApp` | telefone |  | Bruno | Telefone com DDI, ex.: +55 54 99999-9999. |
| `Logo` | url |  | Bruno | Link https de uma imagem do logo. Pode ficar vazio. |
| `Ativo` | caixa |  | Bruno | Desmarcado = o cliente perde o acesso na hora. Avise isso na confirmação. |
| `Conta` | relação | → Clientes (mão dupla, outro lado: `Marcas`) | Bruno | Só em marcas: aponta para o cliente que faz login. Uma marca pertence a uma conta só. |
| `Marcas` | relação | → Clientes (mão dupla, outro lado: `Conta`) | automático | Lado de volta de Conta. Não preencher. |
| `Cor` | selecionar | `Azul` · `Verde` · `Roxo` · `Laranja` · `Amarelo` · `Ciano` | Bruno | Cor da marca no calendário. Vazio = o painel escolhe. |

## Posts

| Propriedade | Tipo | Opções / destino | Quem preenche | Nota |
|---|---|---|---|---|
| `Título` | título |  | Bruno | Nome curto do post. |
| `Cliente` | relação | → Clientes | Bruno | A marca/cliente. Com Cliente, o cliente VÊ o post na hora. Ideia interna = sem Cliente. |
| `Data` | data |  | Bruno | Dia (com ou sem horário). Sem horário = 'horário a definir'. Sem Data = não aparece no painel. |
| `Plataforma` | seleção múltipla | `IG Reel` · `IG Feed` · `IG Story` · `TikTok` | Bruno | Uma ou mais. |
| `Status` | selecionar | `Gravação` · `Em produção` · `Para aprovar` · `Agendado` · `Publicado` · (Fase 6:) `Ideia` · `Planejado` · `Aprovado` · `Medido` · `Atrasado` · `Bloqueado` · `Travou` | Bruno | Só o Bruno muda. Ir para 'Para aprovar' manda aviso ao cliente. Os estados da Fase 6 (Ideia, Planejado, Aprovado, Medido, Atrasado, Bloqueado, Travou) são do pipeline: o painel muda Aprovado, Medido, Atrasado e Travou sozinho; o Bruno usa Ideia, Planejado e Bloqueado. Até a Fase 6 ficar pronta, não use esses estados em posts com Cliente (o cliente vê o post sem status). |
| `Legenda` | texto |  | Bruno | Texto da legenda. |
| `Hashtags` | texto |  | Bruno | Hashtags, separadas por espaço. |
| `Link Drive` | url |  | Bruno | Prévia do vídeo. Precisa estar como 'Qualquer pessoa com o link: Leitor'. |
| `Link publicado` | url |  | Bruno | Link do post depois de publicado. |
| `Gravação` | relação | → Gravações (mão dupla, outro lado: `Posts`) | Bruno | A gravação de onde o post sai. |
| `Stories` | número |  | Bruno | Só na linha 'Stories' do dia: quantos stories a marca posta. Vazio = post comum. |
| `Stories postados` | número |  | Bruno | Quantos desses já foram postados (0, 1, 2…). |
| `Aprovação` | selecionar | `Pendente` · `Aprovado` · `Ajuste pedido` | cliente (não mexer) | O cliente responde pelo painel. O Bruno só volta para 'Pendente' para pedir de novo. |
| `Comentário do cliente` | texto |  | cliente (não mexer) | O que o cliente escreveu ao responder. |
| `Respondido em` | data |  | cliente (não mexer) | Hora da resposta do cliente. |
| `Formato` (Fase 6) | selecionar | `Reel` · `Meme` · `Feed` · `Story` | Bruno | Tipo da peça para a cota da semana: Reel, Meme, Feed ou Story. Plataforma continua para o cliente. |
| `Instagram ID` (Fase 6) | texto |  | painel (não mexer) | Preenchido pelo painel depois de publicar (só cópia). Não mexer: apagar NÃO faz publicar de novo. |

## Gravações

| Propriedade | Tipo | Opções / destino | Quem preenche | Nota |
|---|---|---|---|---|
| `Título` | título |  | Bruno | Nome curto da gravação. |
| `Cliente` | relação | → Clientes | Bruno | A marca/cliente. |
| `Data` | data |  | Bruno | Início e fim, com horário (fim = início + duração). Pedido novo de cliente fica SEM Data até o Bruno marcar. |
| `Endereço` | texto |  | Bruno | Endereço completo (vira link do Google Maps). |
| `Checklist` | texto |  | Bruno | Um item por linha. |
| `Posts` | relação | → Posts (mão dupla, outro lado: `Gravação`) | automático | Lado de volta de Posts.Gravação. |
| `Status` | selecionar | `Confirmada` · `A confirmar` · `Solicitada pelo cliente` · `Pedido de remarcação` | Bruno | Data + Confirmada/A confirmar manda 'Gravação marcada' ao cliente. |
| `Pedido do cliente` | texto |  | cliente (não mexer) | Motivo e datas que o cliente ofereceu. Só o Bruno vê. Não apagar. |
| `Google Event ID` | texto |  | painel (não mexer) | Preenchido pelo painel (agenda do Google). Não mexer. |

## Sugestões

| Propriedade | Tipo | Opções / destino | Quem preenche | Nota |
|---|---|---|---|---|
| `Título` | título |  | cliente (não mexer) | O painel cria. Pode renomear. |
| `Cliente` | relação | → Clientes | cliente (não mexer) | O painel preenche. |
| `Link` | url |  | cliente (não mexer) | Link que o cliente mandou. |
| `Tipo` | selecionar | `Reel` · `Trend/Áudio` · `Estilo` · `Ideia` | cliente (não mexer) | O cliente escolhe. |
| `Nota` | texto |  | cliente (não mexer) | O que o cliente escreveu. |
| `Status` | selecionar | `Recebida` · `Em análise` · `Vai virar post` · `Não desta vez` | Bruno | O cliente vê este status. |
| `Post gerado` | relação | → Posts | Bruno | Quando virar post: ligue o post criado e mude Status para 'Vai virar post'. |
| `Criado em` | hora de criação |  | automático | Automático. |

## Datas especiais (Fase 6)

| Propriedade | Tipo | Opções / destino | Quem preenche | Nota |
|---|---|---|---|---|
| `Nome` | título |  | Bruno | Nome da data, ex.: Dia da Pizza. |
| `Data` | data |  | Bruno | O dia (sem horário). |
| `Tipo` | selecionar | `Feriado` · `Data comemorativa` | Bruno | Feriado ou Data comemorativa. |
| `Marcas` | relação | → Clientes | Bruno | As marcas para quem a data importa. Vazio = nenhuma ainda. |
| `Ideia` | texto |  | Bruno | Ideia de peça para a data. Pode ficar vazio. |

## Como conferir se o Notion mudou

Busque os bancos dentro de **Painel de Clientes** e compare cada um com as tabelas acima:

- Falta um banco, uma propriedade ou uma opção, ou o tipo é outro → **o Notion mudou**: avise e não grave nada.
  Exceção: o que está marcado **(Fase 6)** pode faltar.
- Existe uma propriedade ou opção a **mais** → só avise ("tem a mais: …"); pode continuar.
