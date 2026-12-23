# Ligar a Fase 3: avisos por e-mail, avisos no celular, agenda do Google

Guia para o Bruno (etapas 3.0 a 3.8 e 1.12 do ROADMAP). Tempo estimado: 1 h, mais 24 h esperando o cron rodar.

O código da Fase 3 já está pronto e testado no PC. **Cada parte fica desligada até a configuração dela existir no
servidor**, então dá para ligar uma de cada vez, na ordem que quiser. Nenhuma senha ou chave aparece na tela, no Git ou
no chat: tudo fica no `private/secrets.json` (no seu PC) e no `/painel_private/` (no servidor, fora do site).

| Parte | O que faz | Precisa de |
|---|---|---|
| E-mail de avisos (3.1) | Você recebe um e-mail quando um cliente aprova, pede ajuste, sugere, pede gravação ou remarcação | Uma caixa de e-mail na KingHost |
| Cron (3.2) | Um site gratuito visita o painel a cada minuto e roda os trabalhos com hora marcada | Conta sua no cron-job.org (feito: job 9043938) |
| Avisos no celular (3.3, 3.4) | O cliente recebe "Tem post esperando sua aprovação", "Gravação em 2 dias", "Sua semana" | Nada (as chaves já foram criadas). Os avisos automáticos dependem do cron |
| Agenda do Google (3.5) | Toda gravação com data vira um evento na sua agenda | Conta de serviço do Google (grátis). Depende do cron |
| Sua página de pedidos (3.6, 3.7, 3.8) | Você vê e responde os pedidos de gravação no celular, recebe um aviso a cada pedido novo, e as datas que o cliente ofereceu aparecem em cinza na agenda | Um PIN seu. Os avisos dependem dos avisos no celular; as datas na agenda, da Agenda do Google |

Comandos: no terminal, dentro de `E:\_PAINEL_CLIENTES`. Para ver o que já está configurado no seu PC:

```
private\worker-python\Scripts\python.exe tools/configurar_fase3.py status
```

---

## Passo 1: Publicar o código novo

1. Abra o **Painel Launcher**, digite a senha do FTP e clique **Simular**. Confira a lista.
2. Clique **▶ Publicar**. No fim ele confere o site sozinho.
3. Nada muda para os clientes ainda: o cartão "Avisos no celular" só aparece na aba Conta depois do Passo 4.

## Passo 2: E-mail de avisos para você (etapas 3.0 e 3.1)

1. No **Painel KingHost** → E-mails → crie a caixa `painel@brunoedita.com.br` (é ela que envia os avisos). Anote a senha.
2. No terminal (troque `SEU@EMAIL` pelo endereço onde você quer receber os avisos):
   ```
   private\worker-python\Scripts\python.exe tools/configurar_fase3.py email --de painel@brunoedita.com.br --para SEU@EMAIL
   ```
   Ele pede a senha da caixa (não aparece enquanto digita), manda um e-mail de teste e só salva se o envio deu certo.
   O servidor usado é `smtp-vip.kinghost.net`, porta 587, com criptografia (o certificado da KingHost é desse nome, não
   de `smtp.brunoedita.com.br`).
3. Confira: o e-mail "Teste do painel: e-mail funcionando" chegou na **caixa de entrada**? Se caiu no spam, faça o item 4.
4. **SPF e DKIM** (para os e-mails não caírem no spam). Hoje o domínio **não tem SPF**. No Painel KingHost → DNS do
   domínio `brunoedita.com.br`:
   - Adicione um registro **TXT** no nome `@` (ou vazio) com o valor: `v=spf1 include:_spf.kinghost.net ~all`
     (se algum dia você enviar e-mails do domínio por outro serviço, ele também entra nesse registro).
   - Procure **DKIM** nas configurações de e-mail do domínio e ative. Se não achar, peça ao suporte da KingHost:
     "ativar DKIM para brunoedita.com.br".
   - O DMARC já existe (`p=none`), não mexa.
   - Depois de umas horas, rode o item 2 de novo e veja se o teste chega na caixa de entrada.

## Passo 3: Agenda do Google (etapa 3.5)

**Dica:** crie uma agenda separada, por exemplo "Gravações (painel)". O painel só mexe nos eventos que ele mesmo criou,
mas assim fica fácil ligar e desligar a visualização.

1. Em <https://console.cloud.google.com>, com a sua conta Google:
   - Crie um projeto (ex.: `painel-brunoedita`).
   - **APIs e serviços → Biblioteca** → procure "Google Calendar API" → **Ativar**.
   - **IAM e administrador → Contas de serviço → Criar conta de serviço**. Nome: `painel-agenda`. Pule os papéis
     (não precisa de nenhum) → Concluir.
   - Abra a conta criada → aba **Chaves** → Adicionar chave → Criar nova chave → **JSON**. Um arquivo `.json` é baixado.
   - Copie o e-mail da conta de serviço (termina em `@…iam.gserviceaccount.com`).
2. Em <https://calendar.google.com>:
   - Na agenda escolhida → ⋮ → **Configurações e compartilhamento**.
   - **Compartilhar com pessoas específicas → Adicionar pessoas** → cole o e-mail da conta de serviço → permissão
     **"Fazer alterações nos eventos"** → Enviar.
   - Mais abaixo, em **Integrar agenda**, copie o **ID da agenda**.
3. No terminal (troque o caminho do arquivo e o ID):
   ```
   private\worker-python\Scripts\python.exe tools/configurar_fase3.py google "C:\Users\bruno\Downloads\ARQUIVO.json" "ID_DA_AGENDA"
   ```
   Ele cria e apaga um evento de teste na agenda e só salva se deu certo. Se der erro, a mensagem diz o que corrigir
   (agenda não compartilhada, permissão só de leitura, chave recusada).
4. Depois de salvo, **apague o arquivo `.json` baixado** (a chave ficou só no `secrets.json`).

## Passo 4: Enviar as configurações para o servidor

1. No **Painel Launcher**, com a senha do FTP: **Enviar segredos**.
2. Confira: **Conferir site**. A linha "Fase 3 configurada no servidor" deve mostrar `True` em cada parte que você ligou.
3. E-mail pelo servidor (prova que a KingHost envia):
   ```
   private\worker-python\Scripts\python.exe tools/check_live.py --teste-email
   ```
   Deve chegar de novo "Teste do painel: e-mail funcionando".

Sempre que mudar algo com o `configurar_fase3.py`, repita **Enviar segredos**.

## Passo 5: Cron (etapa 3.2)

**Já feito (2026-12-09):** o job "Painel de Clientes (cron.php)" (id 9043938) foi criado pela API com
`private\worker-python\Scripts\python.exe tools/cronjob_org.py criar --min 1` e roda **a cada minuto**. Ver as últimas execuções:
`private\worker-python\Scripts\python.exe tools/cronjob_org.py historico`. A chave da API fica só em `private/cronjob_api_key.txt`; depois de criado o job,
você pode apagar a chave no cron-job.org (Settings → API) e criar outra só quando precisar mudar o job.
Os passos abaixo são o jeito manual, caso precise refazer pelo site.

O cron-job.org é um site gratuito que "visita" um endereço num horário. A conta é **sua** (seu e-mail, sua senha).

1. Crie a conta em <https://cron-job.org> e entre.
2. **Create cronjob**:
   - Title: `Painel`
   - URL: `https://brunoedita.com.br/painel/api/cron.php`
   - Execution schedule: **Every minute**
   - Aba **Advanced** → Headers → adicione: Key `X-Cron-Key`, Value = a chave. Para copiar a chave sem ela aparecer:
     ```
     private\worker-python\Scripts\python.exe tools/configurar_fase3.py copiar-cron-key
     ```
     e cole (Ctrl+V) no campo Value.
   - Request method: **GET**.
   - Aba **Notifications** → marque **"Notify me when … the cronjob fails"** (avisa por e-mail se falhar várias vezes).
   - Salve.
3. Clique **Test run**: a resposta deve ser `200` com `{"ok":true,"jobs":{…}}`. Só números aparecem ali, nunca nomes de
   clientes.
4. Para conferir pelo terminal (faz uma visita igual à do cron-job.org):
   ```
   private\worker-python\Scripts\python.exe tools/check_live.py --cron
   ```
5. **Teste de falha** (exigido pelo ROADMAP): mude o Value do cabeçalho para `errado`, espere o cron-job.org mandar o
   e-mail de falha (algumas execuções seguidas), depois cole a chave certa de volta e confira que voltou a dar 200.
6. Depois de **24 h**, o histórico (History) deve mostrar execuções certinhas a cada minuto.

Se o cron parar, o painel continua funcionando. Só os avisos automáticos e a agenda do Google esperam ele voltar.

## Passo 6: Testar os avisos no celular (etapas 3.3 e 3.4) com o cliente Teste

1. Crie os dados de teste: `private\worker-python\Scripts\python.exe tools/seed_teste.py`. No Notion, abra o cliente **Teste** e copie o **Token** e o
   **PIN**. O link é `https://brunoedita.com.br/painel/c/TOKEN`.
2. **iPhone:** abra o link no Safari → PIN → Compartilhar → **Adicionar à Tela de Início** → abra pelo ícone → aba
   **Conta → Ativar avisos** → Permitir → **Enviar um teste**. (No iPhone os avisos só funcionam pelo ícone instalado.)
3. **Android:** no Chrome, abra o link → PIN → aba **Conta → Ativar avisos** → Permitir → **Enviar um teste**.
4. As regras (cada uma chega **uma vez só**, nunca entre 21h e 8h):
   - Um post do Teste em "Para aprovar" → cerca de 1 min depois que você para de editar (com o webhook, Passo 9; sem ele, em até 2 min): "Tem post esperando sua aprovação".
   - Você marca uma data numa gravação do Teste ("Confirmada" ou "A confirmar") → cerca de 1 min depois: "Gravação marcada: …"
     com dia, hora e endereço. Mudou a data → "Gravação remarcada: …". (As gravações que já existiam quando o celular
     ativou os avisos não são anunciadas.)
   - Uma gravação do Teste "Confirmada" daqui a 2 dias → "Gravação em 2 dias: …" com dia, endereço e "veja o checklist".
   - Segunda-feira de manhã → "Sua semana: N posts e M gravações até domingo." (não chega se a semana estiver vazia)
5. Agenda do Google: crie uma gravação do Teste com data → em 1 a 2 min aparece na agenda. Mude o horário, mude o
   endereço, apague a data (ou a página) → a agenda acompanha. O Notion ganha o "Google Event ID" sozinho.
6. Em cada celular, **Conta → Desativar** no fim. Depois: `private\worker-python\Scripts\python.exe tools/seed_teste.py --remover`.

## Passo 7: Link "Área do cliente" no portfolio (etapa 1.12)

A mudança está pronta em `docs/portfolio-1.12.patch` (só o `Nav.jsx`: um link no menu do computador, antes de "me fala",
e outro no menu do celular). Para aplicar:

```
cd G:\Bruno\CLAUDE\portfolio-v3
git apply G:\Bruno\CLAUDE\_PAINEL_CLIENTES\docs\portfolio-1.12.patch
```

Confira no `npm run dev` do portfolio, depois publique com o launcher do portfolio. (Ou peça ao Claude para aplicar:
ele precisa do seu OK, porque é o portfolio.)

## Passo 8: Sua página de pedidos (etapas 3.6, 3.7 e 3.8)

1. No terminal: `private\worker-python\Scripts\python.exe tools/configurar_fase3.py admin`. Ele pede um PIN de 4 dígitos (duas vezes, não aparece na
   tela; sequências como 1234 e anos são recusados), cria o seu link e **copia** o link (não mostra).
2. Launcher → **Enviar segredos**.
3. Cole o link numa conversa com você mesmo (WhatsApp "Eu") e abra no celular. Ele termina em `/a/…`. **Não mande para
   clientes.** Se perder: `private\worker-python\Scripts\python.exe tools/configurar_fase3.py copiar-link-admin`. Se vazar: `admin --novo-link` e Enviar
   segredos (o link antigo para na hora).
4. Digite o PIN → aparece **Pedidos dos clientes**. Instale como app (iPhone: Compartilhar → Adicionar à Tela de Início).
   No fim da página: **Ativar avisos** → Permitir → Enviar um teste.
5. Teste com o cliente Teste: no link do Teste, **Agenda → Sugerir gravação** com 2 datas. Em segundos chega no seu
   celular "Pedido de gravação: Teste". Na sua página: toque numa das datas → horário, duração, endereço → **Confirmar
   gravação**. O Teste vê a gravação confirmada na hora.
6. Com o cron e a Agenda do Google ligados: as datas que o cliente ofereceu aparecem na sua agenda **em cinza, como
   "livre"**, com "?" no título ("Pedido de gravação? Teste (opção 1 de 2)"). Quando você responde, elas somem em até
   1–2 min e fica só o evento da data confirmada.
7. As três respostas: **data do cliente** (ou **Outra data**) → confirmar; **Manter a data** (só remarcação: fica a data
   que já estava); **Recusar** (só pedido novo: a página vai para a lixeira do Notion, dá para recuperar por 30 dias;
   avise o cliente pelo WhatsApp). A visão "Pedidos dos clientes" no Notion continua mostrando os mesmos pedidos.

---

## Desligar uma parte

Apague o bloco dela no `private/secrets.json` (`alert_email`, `vapid`, `google`, `cron_key` ou `admin`) e clique **Enviar
segredos**. **Não troque as chaves `vapid`** sem motivo: com chaves novas, todos os celulares precisam "Ativar avisos" de novo.

## Passo 9: Webhook do Notion: avisos ~1 min depois que você edita (etapa 3.9)

Com o webhook, o Notion avisa o painel quando uma página muda. O painel sabe que você ainda está editando, e o cron
manda o aviso depois de **1 min sem edição** naquela página (nunca uma gravação pela metade). Com o cron a cada minuto, o aviso chega ~1–2 min depois que você para de editar.

1. O código novo precisa estar publicado (Passo 1).
2. No terminal: `private\worker-python\Scripts\python.exe tools/notion_webhook.py abrir` (abre 30 min para receber o código de verificação do Notion).
3. No Notion: <https://www.notion.so/profile/integrations> (ou app.notion.com/developers/connections) → abra a
   integração que o painel usa → aba **Webhooks** → **+ Create a subscription**:
   - Webhook URL: `https://brunoedita.com.br/painel/api/webhook.php`
   - Eventos: em **Page**, marque *created*, *properties updated*, *deleted*, *undeleted* e *moved*.
   - **Create subscription**.
4. No terminal: `private\worker-python\Scripts\python.exe tools/notion_webhook.py token` → o código fica copiado (não aparece na tela).
   No Notion: **⚠️ Verify** (canto de baixo) → cole (Ctrl+V) → **Verify subscription**.
   Se disser que não chegou: no Notion, **Resend token**, e rode `abrir` e `token` de novo.
5. Teste: numa gravação com **Cliente**, **Status** (Confirmada ou A confirmar) e **Data**, mude a data, espere ~1–2 min
   → o celular (com avisos ativados no link desse cliente) recebe "Gravação remarcada". Sem Cliente ou sem Status, não há
   aviso. Para ver o último evento recebido: `private\worker-python\Scripts\python.exe tools/notion_webhook.py estado`.

Sem o webhook (ou se o Notion perder um evento) o cron manda do mesmo jeito; só não sabe se você ainda está editando.

## Onde ver o que aconteceu (no servidor, pasta `/painel_private/data/`)

- `cron_last.json`: hora e resultado da última visita do cron.
- `webhook.json`: último evento do Notion e a última rodada disparada por ele (o código de verificação também fica aqui).
- `outbox/`: e-mails esperando nova tentativa; `outbox/falhou/`: desistiu depois de 300 tentativas (≈ 5 h).
- `painel.log`: erros (sem senhas e sem dados de clientes).
