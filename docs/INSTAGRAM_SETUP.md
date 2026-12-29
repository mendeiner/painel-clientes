# Ligar a publicação no Instagram (etapa 6.8)

Guia para o Bruno. O código está pronto e **desligado**: nada é publicado até uma conta ser ligada no Passo 4.
Primeiro uma conta de **teste**, nunca a de um cliente.

Não precisa de Página do Facebook. Pela documentação da Meta, contas suas ou que você administra também não precisam da
revisão de app (a conta de teste vai confirmar isso).
Os nomes dos botões da Meta mudam às vezes: se a tela for diferente, mande um print.

## Passo 1: Conta de teste no Instagram

1. Crie uma conta nova no Instagram, só para testes (pode ser privada).
2. No app: Configurações → Tipo de conta → mude para **conta profissional** (Empresa ou Criador). É obrigatório.

## Passo 2: App na Meta (grátis)

A Meta só oferece o **login unificado** para apps novos. O app precisa pertencer a um portfólio empresarial (BM). As contas
do Instagram continuam no BM do dono: elas não mudam de lugar.

1. ✅ Feito em 23/12/2026: app criado, com o caso de uso do **Instagram**, e ligado a um BM.
2. No app: **Casos de uso → Personalizar → Configuração da API com login unificado**.
3. **Configure seu app → Criar nova configuração**. Token: usuário do sistema, sem validade. Permissões: `instagram_basic`,
   `instagram_content_publish` e `instagram_manage_messages` (a Meta obriga; o painel não lê nem envia mensagens).
   Tire as de anúncios e comentários, se a Meta deixar.
4. **Gerar tokens de acesso → Adicionar conta**: a conta de teste entra como **Instagram Tester**. Aceite o convite no
   site do Instagram, com a conta de teste: Configurações → Permissões do site → Apps e sites → Convites para testar.
5. **Não use o "Gerar token" dessa tela:** a janela fecha sem mostrar o token (visto em 23/12/2026). Use o BM:
   1. business.facebook.com → Configurações → **Usuários do sistema** → Adicionar, função **Employee**. A Meta recusa
      alguns nomes; use um simples.
   2. **Atribuir ativos**: o app (só "Testar app") e a conta do Instagram (só "Conteúdo").
   3. **Gerar token** → o app → **Nunca** expira → só as 3 permissões do item 3.
   4. Se o BM tiver outro administrador, ele precisa **aprovar o pedido** (vence em 7 dias). Depois, volte ao usuário do
      sistema e clique em **Gerar token** na caixa verde.
   5. O token aparece **uma vez só**: deixe a tela aberta até o Passo 4 dizer "Salvo". **Não cole no chat.**

## Passo 3: Marca Teste no Notion

A conta de teste precisa de uma marca no Notion. Peça ao Claude para criar a "Teste" (é dado fictício).

## Passo 4: Ligar a conta

No terminal, dentro de `E:\_PAINEL_CLIENTES`:

```
private\worker-python\Scripts\python.exe tools/configurar_fase3.py instagram "Teste"
```

Ele pede o token (não aparece na tela), lista os @ que o token abre para você escolher a conta certa e salva. Confira
letra por letra quando os nomes forem parecidos. Depois, no Launcher:
**Publicar** (o código novo) e **Enviar segredos** (a conta).

Isso também liga as **regras automáticas** dessa marca: post que passa da hora sem aprovação vira Atrasado, e post que
troca de vídeo depois de aprovado volta para Para aprovar (mudar só a data ou o horário não derruba a aprovação). Se ele já estava Aprovado ou Agendado, volta a esse Status sozinho uns
2 min depois de ser aprovado de novo. Até 1 h antes da hora, se faltar algo, chega "Não vai sair às…" no celular.

## Como um post sai

- Status **Aprovado** ou **Agendado**, com **data e horário**, e **um** formato em Plataforma: IG Reel, IG Feed ou IG Story.
- **Link Drive** = o arquivo (não a pasta), aberto para "Qualquer pessoa com o link".
- 15 min antes, o painel confere o arquivo e entrega ao Instagram. Se algo está errado, você recebe o aviso "Travou" com
  o motivo e ainda dá tempo: corrija e volte o post para Agendado.
- Mais de 15 min atrasado, não sai. Escolha um novo horário.
- **Pausar** vale até o último segundo.
- Depois de publicar: Status Publicado, com o ID e o link do Instagram.

| Formato | Arquivo | Limite |
|---|---|---|
| Reel | MP4 ou MOV | 300 MB, de 3 s a 15 min |
| Story | MP4, MOV ou JPG | vídeo 100 MB e até 60 s, imagem 8 MB |
| Feed | JPG (**PNG não**) | 8 MB |

Legenda + hashtags: até 2200 caracteres e 30 hashtags.

**Ainda à mão:** carrossel, linha com vários stories, TikTok e post sem horário.

## Desligar

- Um post: **Pausar** no painel.
- Uma marca: `private\worker-python\Scripts\python.exe tools/configurar_fase3.py instagram "MARCA" --desligar` e **Enviar segredos**.
- O token não vence, mas para se o dono tirar o app do BM ou mudar a conta de BM. O painel confere uma vez por dia; se o
  Instagram recusar, Saúde fica vermelha e é preciso gerar outro.
