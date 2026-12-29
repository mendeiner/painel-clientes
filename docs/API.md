# Painel API — contract (Phase 1 reads + Phase 2 client actions + Phase 3 notifications)

The PWA and the PHP API agree on exactly this. The machine-checkable version is
[`scripts/contract.mjs`](../scripts/contract.mjs). The reference responses are in
[`src/fixtures/`](../src/fixtures/), generated from fake Teste data by `npm run fixtures`.
`npm run check:contract` checks them. The PHP (steps 1.2–1.4) must give the **same output**
for the same data.

Base URL: `https://brunoedita.com.br/painel/api/` (dev: `http://localhost:5173/painel/api/`).

## General rules

| Rule | Detail |
|---|---|
| Format | JSON, UTF-8, `Content-Type: application/json; charset=utf-8`. Only `ics.php` returns `text/calendar`. |
| Caching | Every JSON response has `Cache-Control: no-store`. Offline copies are the service worker's job (step 1.8). |
| Times | São Paulo local time. A timed value is ISO 8601 with offset: `2026-12-10T18:00:00-03:00` (no milliseconds). The PHP converts Notion's UTC values (Decision log 0.3). |
| All-day | When `allDay` is `true`, `start` / `end` are plain dates `YYYY-MM-DD`. The app shows "horário a definir" for an all-day **post**. |
| Weeks | Monday 00:00 to Sunday 23:59:59, São Paulo time. |
| IDs | `id` = the Notion page ID with no dashes (32 lowercase hex characters). It is opaque to the app, which only passes it back to `item.php`. |
| Codes, not labels | Statuses and platforms are stable codes (`para_aprovar`, `ig_reel`). The app owns the PT-BR labels, so renaming an option in Notion can't break the app (the schema check catches it first, R5). |
| Empty values | An empty optional text or URL is `null`, never `""`. A list is `[]`, never `null`. |
| No internals | Responses never contain: the link Token, the PIN, the Notion token, raw Notion properties, Notion option labels, the client's own WhatsApp, `Ativo`, `Google Event ID`, `Pedido do cliente`, or anything of another client. The contract is **strict**: a field not listed here makes `check:contract` fail. |
| Visibility | A client sees only items whose **Cliente** is that client. Items with no Cliente, or no **Data**, are not shown anywhere (they are treated as drafts). |
| Writes (POST) | Need the header `X-Painel: 1` and, on the server, a same-origin `Origin`. Otherwise `403 origem_invalida`. Phase 2 writes (`lib/write.php`, step 2.1) **require** the `Origin` header, a valid session, ownership of the item checked live in Notion, valid input, and stay under 30 per hour per login. Each one is written to `audit.log` (ids only). |

## Shared objects

### `PostSummary`

| Field | Type | Empty? | Example | Notes |
|---|---|---|---|---|
| `kind` | `"post"` | no | `"post"` | |
| `id` | string (32 hex) | no | `"0000000000000000000000000000a101"` | |
| `brand` | string (32 hex) | no | `"0000000000000000000000000000d101"` | Which brand of the account this is: a `key` from `Session.brands` |
| `title` | string | no | `"Teste: em produção"` | Notion "Título" |
| `start` | datetime or date | no | `"2026-12-10T18:00:00-03:00"` · `"2026-12-12"` | Notion "Data". A date only if `allDay`. |
| `allDay` | boolean | no | `false` | `true` when the post has a day but no time |
| `status` | enum or null | yes | `"em_producao"` | `gravacao` · `em_producao` · `para_aprovar` · `aprovado` · `ajuste_pedido` · `agendado` · `publicado`. `null` if not set in Notion. `aprovado` / `ajuste_pedido` (step 2.2) = Notion Status "Para aprovar" **and** Notion "Aprovação" = Aprovado / Ajuste pedido (the client answered; Bruno hasn't moved the post on yet). "Pendente" or empty "Aprovação" = still `para_aprovar`. |
| `platforms` | enum[] | `[]` | `["ig_feed","tiktok"]` | `ig_reel` · `ig_feed` · `ig_story` · `tiktok` |
| `stories` | `{total, posted}` or null | yes | `{"total":2,"posted":1}` | A "stories of the day" row (step 1.5a): Notion "Stories" ≥ 1 → `total`; "Stories postados" → `posted`, clamped to 0…`total` (decimals rounded down). `null` = a normal post. |
| `thumb` | `{id, resourceKey}` or null | yes | `{"id":"EXEMPLO-TESTE","resourceKey":null}` | 6.9.5: the single Drive file in "Link Drive", for the picture in lists. `null` = no link, a folder or another kind of link. The app asks Google Drive for the picture; it shows only if the file is shared by link. |

### `RecordingSummary`

| Field | Type | Empty? | Example | Notes |
|---|---|---|---|---|
| `kind` | `"recording"` | no | `"recording"` | |
| `id` | string (32 hex) | no | `"0000000000000000000000000000c101"` | |
| `brand` | string (32 hex) | no | `"0000000000000000000000000000d101"` | Which brand of the account this is: a `key` from `Session.brands` |
| `title` | string | no | `"Teste: gravação da semana"` | |
| `start` | datetime or date | no | `"2026-12-09T14:00:00-03:00"` | |
| `end` | datetime, date or null | yes | `"2026-12-09T17:00:00-03:00"` | `null` if Notion has no end. Never earlier than `start`. |
| `allDay` | boolean | no | `false` | |
| `status` | enum or null | yes | `"confirmada"` | `confirmada` · `a_confirmar` · `solicitada_cliente` · `pedido_remarcacao` |
| `address` | string or null | yes | `"Rua Exemplo, 123 - Centro, Farroupilha - RS"` | Notion "Endereço" |

### `Day`

| Field | Type | Empty? | Example |
|---|---|---|---|
| `date` | date | no | `"2026-12-11"` |
| `items` | (`PostSummary` \| `RecordingSummary`)[] | `[]` | see fixtures |

Item order within a day: all-day items first, then by `start`, then by `title` (plain character order, same in PHP and JS).
**A recording that crosses midnight appears on every day it covers** (the same object on each day).
One that ends exactly at 00:00 does not occupy the next day.

### `Suggestion` (step 2.3)

| Field | Type | Empty? | Example | Notes |
|---|---|---|---|---|
| `id` | string (32 hex) | no | `"00000000000000000000000000005101"` | The Sugestões page |
| `brand` | string (32 hex) | no | `"0000000000000000000000000000d101"` | A `key` from `Session.brands` (Notion "Cliente") |
| `title` | string | no | `"Link do Instagram"` | Notion "Título". Filled by the panel on creation (rule under `POST suggestions.php`); Bruno may rename it. |
| `type` | enum or null | yes | `"reel"` | `reel` · `trend_audio` · `estilo` · `ideia` (Notion "Tipo": Reel, Trend/Áudio, Estilo, Ideia). `null` if empty or an option the panel doesn't know. |
| `status` | enum or null | yes | `"em_analise"` | `recebida` · `em_analise` · `vai_virar_post` · `nao_desta_vez` (Notion "Status": Recebida, Em análise, Vai virar post, Não desta vez) |
| `link` | https URL or null | yes | `"https://www.instagram.com/reel/…/"` | Notion "Link" |
| `note` | string or null | yes | `"Bastidores da costura…"` | Notion "Nota": what the client wrote (line breaks kept) |
| `createdAt` | datetime | no | `"2026-12-08T09:40:00-03:00"` | Notion "Criado em", in São Paulo time |
| `post` | `PostSummary` or null | yes | | Notion "Post gerado", **only** if it is a post of this account with a Data. Another client's post, or one with no Data, gives `null`. |

### `RecordingRequest` (step 2.4)

A recording waiting for Bruno. Notion "Pedido do cliente" (what the client wrote) is **never** sent back: it is for Bruno.

| Field | Type | Empty? | Example | Notes |
|---|---|---|---|---|
| `id` | string (32 hex) | no | `"0000000000000000000000000000c103"` | The Gravações page |
| `brand` | string (32 hex) | no | `"0000000000000000000000000000d101"` | A `key` from `Session.brands` |
| `title` | string | no | `"Pedido de gravação · sex 18/12 (tarde) ou seg 21/12"` | Notion "Título" |
| `status` | enum | no | `"pedido_remarcacao"` | `pedido_remarcacao` (keeps its date) or `solicitada_cliente` (new, no date yet) |
| `start` | date / datetime or null | yes | `null` | The recording's current Data. `null` = a new request, not on the calendar yet. |
| `allDay` | boolean | no | `false` | `false` when `start` is null |

### `Meta` (on every read response)

| Field | Type | Empty? | Example | Notes |
|---|---|---|---|---|
| `updatedAt` | datetime | no | `"2026-12-08T10:00:00-03:00"` | When this data was read from Notion. Used in the offline banner "dados de <hora>". |
| `stale` | boolean | no | `false` | `true` when Notion failed and the last good copy was served (step 1.2). |

### `Error` (every error, every endpoint except `ics.php`)

| Field | Type | Empty? | Example | Notes |
|---|---|---|---|---|
| `error` | enum | no | `"sem_sessao"` | Code for the app's logic (table below) |
| `message` | string | no | `"Sua sessão expirou. …"` | PT-BR, safe to show as is |
| `triesLeft` | integer 1–4 | only on `pin_invalido` | `3` | |
| `retryAfter` | integer (seconds) | only on `bloqueado` and `limite_acoes` | `900` | Also sent as the `Retry-After` header |
| `field` | `"text"` \| `"link"` \| `"date"` | only on `entrada_invalida` (optional) | `"link"` | Which input was refused (`date` = the date options of 2.4) |

| HTTP | `error` | When | App does |
|---|---|---|---|
| 400 | `parametro_invalido` | Malformed `start` / `ym` / `id`, `start` not a Monday, bad JSON body | Goes back to the current week |
| 401 | `sem_sessao` | No cookie, expired, tampered (bad HMAC), or the PIN changed in Notion | PIN screen |
| 401 | `pin_invalido` | Login: wrong PIN, unknown token or inactive client. **All three are identical** (reveal nothing). | Shows `triesLeft` |
| 401 | `codigo_invalido` | Login with the 6-digit code (step 1.13): no client has this code (or two clients share it). Message `"Código incorreto."`, no `triesLeft`. | "Código incorreto. Confira e tente de novo." |
| 403 | `acesso_suspenso` | Valid cookie, but "Ativo" is now unticked. The cookie is cleared. | Message + WhatsApp button |
| 403 | `origem_invalida` | POST without `X-Painel: 1` or from another origin | — (bug) |
| 403 | `sem_permissao` | **Writes (Phase 2):** the item (or, for a suggestion, the chosen brand) isn't this account's, doesn't exist, is in the trash / inactive or is of another kind. **All look the same.** Checked against Notion at the moment of the write, not the cache. | "Você não pode alterar este item" |
| 404 | `nao_encontrado` | `item.php`: unknown id, another client's item, or an item with no Cliente. **All look the same.** | "Não encontramos este item" |
| 405 | `metodo_invalido` | Wrong HTTP method (`Allow` header lists the right ones) | — (bug) |
| 422 | `entrada_invalida` | **Writes:** empty or too long text, a link that isn't https on instagram.com, tiktok.com, youtube.com / youtu.be, pinterest.com / pin.it or drive.google.com, or bad date options (2.4) | Shows the message next to the field |
| 429 | `bloqueado` | 5 wrong PINs for that token within 15 min, or (code login, 1.13) 10 wrong codes within 15 min counted for everyone together. Even the right PIN / code gets 429 until it ends. | Lockout message with the time left |
| 429 | `limite_acoes` | **Writes:** more than 30 actions in the last hour by this login | Message with the time left |
| 500 | `erro_interno` | Missing config, unexpected PHP error (details only in the server log) | Retry button |
| 502 | `notion_indisponivel` | Notion failed **and** there is no cached copy | Retry button |

## Endpoints

### `POST session.php` — log in with link token + PIN

Request: headers `Content-Type: application/json`, `X-Painel: 1`. Body:

| Field | Type | Example | Notes |
|---|---|---|---|
| `token` | string | `"MockLinkTokenTeste00000000000000"` | From the link `/painel/c/<token>` (32 letters and digits) |
| `pin` | string, 4 digits | `"1234"` | A string, so `"0420"` keeps its leading zero |

`200` → `Session` (below) and sets the cookie
`painel_s=<signed>; Path=/painel/; HttpOnly; Secure; SameSite=Lax; Max-Age=7776000` (90 days; design in step 1.3).
Errors: `400`, `401 pin_invalido`, `403 origem_invalida`, `405`, `429`, `500`, `502`.
The attempt counter is kept per token **string**, so an unknown token counts down exactly like a real one.

### `POST session.php` — log in with the 6-digit code (step 1.13, the one login address)

The client opens `brunoedita.com.br/painel/` (no link) and types a code. Old `/c/<token>` links + PIN keep working.
Headers as above. Body: `{"code": "482915"}`. `code` is a string of exactly 6 digits, sent **alone**: with `token`
or `pin` in the same body → `400`.

| Answer | When |
|---|---|
| `200` → `Session` + cookie `painel_s` (same as above) | The code is one active client's "Código" in Notion |
| `400 parametro_invalido` | Not 6 digits, not a string, or sent together with `token` / `pin` |
| `401 codigo_invalido` (`"Código incorreto."`) | No client has this code, or two clients share it (nobody gets in with it; the server logs an error) |
| `403 acesso_suspenso` | Right code, but the client's "Ativo" is unticked. **Not** counted as a wrong code |
| `403 origem_invalida` | Missing `X-Painel: 1` or another origin |
| `429 bloqueado` (`retryAfter`, `Retry-After`) | **One counter for everyone:** 10 wrong codes within 15 min → the code login pauses 15 min for all clients, even the right code. A success does **not** reset the counter. Link + PIN logins and phones already logged in are not affected. Bruno gets an alert (email if set up, push if his phone has it on). |

The cookie payload of a code session carries `"m":"c"`; its fingerprint is over the client's code only. So changing or
erasing the code in Notion logs those phones out, and changing the PIN logs out only link sessions (and vice versa).

### `GET session.php` — who am I?

Used on app start (and when the installed app opens the client's link) to skip the PIN if the cookie is still good.
`200` → `Session` · `401 sem_sessao` · `403 acesso_suspenso` · `502`.

`Session` ([fixture](../src/fixtures/session.json)):

| Field | Type | Empty? | Example | Notes |
|---|---|---|---|---|
| `client.name` | string | no | `"Teste"` | Notion "Nome" |
| `client.logoUrl` | https URL or null | yes | `null` | Notion "Logo" |
| `brands` | `{key, name, color}[]` | never empty | `[{"key":"…d101","name":"Teste","color":"#2F6FED"}, …]` | The login itself **first**, then every **active** client whose Notion "Conta" is this login, by name. `color` is one of `#2F6FED` `#17A673` `#7B4FD6` `#F08A24` `#D9A400` `#0FA3B1` (Notion "Cor": Azul, Verde, Roxo, Laranja, Amarelo, Ciano); an empty Cor gets the first color nobody else in the account uses. |
| `calendar.httpsUrl` | URL | no | `"https://brunoedita.com.br/painel/api/ics.php?t=MockIcs…"` | For Google Calendar "add by URL" (step 1.7) |
| `calendar.webcalUrl` | URL | no | `"webcal://brunoedita.com.br/painel/api/ics.php?t=MockIcs…"` | For iPhone |
| `expiresAt` | datetime | no | `"2027-03-08T10:00:00-03:00"` | When the cookie expires |

The ICS token is the client's own (it is only sent to that client's session). It is not the link token.

**Accounts with several brands (step 1.5a).** `week`, `month` and `item` return the items of **every brand in
`brands`**, each tagged with `brand`. Anything outside the account is invisible (404 on `item.php`, exactly like an
unknown id). Only one level: a brand's own brands are not pulled in. A brand that also has its own Token is its own
login too, and that login sees only that brand.

### `POST logout.php`

Header `X-Painel: 1`. `200` → `{"ok": true}`, and the cookie is cleared (`Max-Age=0`). Works with or without a session.

### `GET week.php?start=YYYY-MM-DD`

`start` must be a real date on a Monday, years 2000–2100 (otherwise `400`). If it is left out, the current week is used (São Paulo time).
`200` → ([fixture](../src/fixtures/week/2026-12-07.json)):

| Field | Type | Empty? | Example | Notes |
|---|---|---|---|---|
| `start` | date | no | `"2026-12-07"` | Monday |
| `end` | date | no | `"2026-12-13"` | Sunday |
| `today` | date | no | `"2026-12-08"` | Server's today, São Paulo. The app highlights it. |
| `days` | `Day`[7] | no | | Always 7 days, Monday→Sunday, even when empty |
| `meta` | `Meta` | no | | |

Errors: `400`, `401`, `403 acesso_suspenso`, `405`, `500`, `502`.

### `GET month.php?ym=YYYY-MM`

If `ym` is left out, the current month is used. Years 2000–2100, months 01–12 (otherwise `400`). No other limit backward or forward (Decision Q4).
`200` → ([fixture](../src/fixtures/month/2026-12.json)):

| Field | Type | Empty? | Example | Notes |
|---|---|---|---|---|
| `month` | `YYYY-MM` | no | `"2026-12"` | |
| `today` | date | no | `"2026-12-08"` | |
| `days` | `Day`[] | `[]` | | **Only days that have items**, in date order. Enough for the dots in the grid and the day list after a tap. |
| `meta` | `Meta` | no | | |

Errors: as `week.php`.

### `GET item.php?id=<32 hex>`

`200` → one of these two:

**Post** ([fixture](../src/fixtures/item/0000000000000000000000000000a102.json)): `{"kind":"post","item":{…},"meta":{…}}`, where `item` is a `PostSummary` plus:

| Field | Type | Empty? | Example | Notes |
|---|---|---|---|---|
| `caption` | string or null | yes | `"Três looks, uma tarde."` | Notion "Legenda" (line breaks kept) |
| `hashtags` | string or null | yes | `"#lookdodia #verao2027"` | Notion "Hashtags" |
| `driveUrl` | https URL or null | yes | `"https://drive.google.com/file/d/…/view"` | Original link and fallback |
| `drive` | object or null | yes | `{"kind":"file","id":"EXEMPLO-TESTE","resourceKey":null}` | Drive file preview or folder link |
| `publishedUrl` | https URL or null | yes | `"https://www.instagram.com/p/…/"` | "Ver post" |
| `recording` | `RecordingSummary` or null | yes | | Only if it belongs to the same client |
| `answer` | `{comment, at}` or null | yes | `{"comment":"Trocar a música","at":"2026-12-08T09:30:00-03:00"}` | Step 2.2, only when `status` is `aprovado` / `ajuste_pedido`. `comment` = Notion "Comentário do cliente" (or null), `at` = "Respondido em" (or null) |

For the client preview, open the final file in Drive and set **Qualquer pessoa com o link → Leitor**.
Copy the file link into **Link Drive** in Notion. Keep any `resourcekey` included in the copied link.
When the saved link opens a folder, the detail page shows **Abrir pasta no Drive**.

**Recording** ([fixture](../src/fixtures/item/0000000000000000000000000000c101.json)): `{"kind":"recording","item":{…},"meta":{…}}`, where `item` is a `RecordingSummary` plus:

| Field | Type | Empty? | Example | Notes |
|---|---|---|---|---|
| `durationMinutes` | integer or null | yes | `180` | `null` if there is no end, or it is all-day |
| `checklist` | string[] | `[]` | `["Separar 3 looks da coleção", …]` | Notion "Checklist", one item per line, blank lines removed |
| `posts` | `PostSummary`[] | `[]` | | Linked posts **of the same client only**, in day order |

Errors: `400` (malformed id), `401`, `403 acesso_suspenso`, `404 nao_encontrado`, `405`, `500`, `502`.

### `POST approve.php` — the client answers a post "Para aprovar" (step 2.2)

Body: `{"id":"<32 hex>","decision":"aprovar"|"ajuste","comment":"…"}`. `comment`: optional for `aprovar`, **required** for
`ajuste`; trimmed, 1–1000 characters. Goes through the Phase 2 write rules (`X-Painel: 1`, Origin required, session, item owned
by the account read live from Notion, 30 writes per hour per login, `audit.log`).

`200` → `{"result","message","item"}` ([fixtures](../src/fixtures/approve/)):

| `result` | When | Written to Notion |
|---|---|---|
| `ok` | The post is "Para aprovar" and "Aprovação" is Pendente or empty | "Aprovação" = Aprovado / Ajuste pedido, "Comentário do cliente" = comment (or emptied), "Respondido em" = now. **"Status" never changes**: Bruno moves the post on. |
| `ja_respondido` | Already answered (Aprovado / Ajuste pedido) | nothing |
| `fora_de_aprovacao` | Status is not "Para aprovar" any more | nothing |

**Não pode seguir (step 6.4).** `{"id","decision":"ajuste","comment":"…","blocked":true}` = the client ticked "Não pode ser
publicado assim": besides the ajuste, Notion Status = **Bloqueado** (never published; the client sees `ajuste_pedido`), a
push to Bruno right away and the email (kind `bloqueado`, after the undo minute). Message: "Pedido enviado. Este post não
será publicado assim: o Bruno já foi avisado." `blocked` must be a boolean and only with `ajuste` (else `400`).
"Desfazer" of such an answer puts the Status back to Para aprovar. `aprovar` also records the approval fingerprint
(6.4: video link + date + time; a later change sends the post back to Para aprovar for the brands in `pipeline_brands`).

**Desfazer (step 4.1).** `{"id","decision":"desfazer"}` takes the answer back: `ok` ("Resposta desfeita…", `item` back to
`para_aprovar`) empties "Aprovação", "Comentário do cliente" and "Respondido em". Allowed only while "Respondido em" is at most
70 s old (the app shows 60 s) **and** Bruno's alert email is still waiting in the outbox: every approval email now waits 80 s
before it may be sent (`painel_alert(..., ['ref' => 'aprovacao:<id>', 'delay' => 80])`), and the undo takes it back
(`painel_alert_cancel`), so an undone answer never reaches Bruno. Too late, or the email already went: `prazo_encerrado`
(nothing written). Not answered / not "Para aprovar": `fora_de_aprovacao`.

`message` is PT-BR, shown as is. `item` = the post's `PostSummary` as it is now. It is null if the post has no Data, or if
Notion failed while the post was being re-read after a successful write (the answer IS saved, so this is still `200`).
The server puts the post as Notion now holds it into its cache, on `ok` and also on `ja_respondido` /
`fora_de_aprovacao` (the live post differs from what the client saw). So week / month / item show it at once, even while
Notion's own query results still lag. The cache is never deleted, so the stale copy stays available (R9). To ask again (new
version), Bruno sets "Aprovação" back to Pendente (or empties it).

Ownership is read live from Notion: the post, and for a brand's post the brand row (`Ativo`, `Conta`). A brand deactivated or
moved to another account a moment ago can't be written to any more. Body ≤ 16 KB. A larger body means the comment is too long:
`422 entrada_invalida` with `field: "text"`.

Errors: `400` (bad id or decision), `401`, `403 origem_invalida`, `403 sem_permissao` (not this account's post: all cases
identical), `403 acesso_suspenso`, `405`, `422 entrada_invalida` (`field: "text"`), `429 limite_acoes`, `500`, `502`
(only before anything was written).

### `GET suggestions.php` — "Minhas sugestões" (step 2.3)

`200` → `{"items": Suggestion[], "meta": Meta}` ([fixture](../src/fixtures/suggestions.json)). Every brand of the account
(same rule as `week.php`), **newest first** (`createdAt`, then `id`). `[]` when there are none.
Errors: `401`, `403 acesso_suspenso`, `405`, `500`, `502`. The service worker keeps the last answer for offline use, like week / month / item.

### `POST suggestions.php` — the client sends a suggestion (step 2.3)

Body: `{"brand":"<32 hex>","type":"reel"|"trend_audio"|"estilo"|"ideia","link":"…","note":"…","key":"…"}`.

| Field | Rule |
|---|---|
| `brand` | Optional; default = the login itself. Another brand must be an **active** brand of this login, read live from Notion (`Ativo`, `Conta`); otherwise `403 sem_permissao` (unknown, inactive, another account's: all identical). Malformed → `400`. |
| `type` | Required, one of the codes above, otherwise `400`. |
| `link` | Optional. Same rule as every write: https (http is upgraded) on instagram.com, tiktok.com, youtube.com / youtu.be, pinterest.com / pin.it or drive.google.com, ≤ 500 characters, otherwise `422` `field: "link"`. |
| `note` | Optional. Trimmed, 1–1000 characters, otherwise `422` `field: "text"`. |
| — | A `link` or a `note` (or both) is required: neither → `422` `field: "text"`. |
| `key` | Optional (2.6), see *Send key* below. |

Goes through the Phase 2 write rules (`X-Painel: 1`, Origin required, session, 30 writes per hour per login, `audit.log` with
the new page's id, never the text). Creates one Sugestões page: "Título" (below), "Cliente" = the brand, "Tipo", "Status" =
Recebida, "Link" and "Nota" only when given. "Post gerado" stays empty; "Criado em" is set by Notion.

"Título" = the note's first non-empty line, spaces collapsed, cut to 79 characters + "…" when longer than 80. With no note, what
the link is: "Link do Instagram", "Link do TikTok", "Link do YouTube", "Link do Pinterest", "Arquivo do Google Drive".

`200` → `{"message": "Sugestão enviada! O Bruno vai dar uma olhada.", "item": Suggestion | null}`
([fixtures](../src/fixtures/suggestions/)). `item` is null only if Notion's answer couldn't be read as a suggestion (it IS
created). The new suggestion goes into the server's cache at once, so `GET suggestions.php` lists it even while Notion's query
results still lag (the cache is updated, never deleted, as in 2.2).

Errors: `400`, `401`, `403 origem_invalida`, `403 sem_permissao`, `403 acesso_suspenso`, `405` (`Allow: GET, POST`),
`422 entrada_invalida` (`field`), `429 limite_acoes`, `500`, `502` (Notion refused the creation: nothing was created).

### Send key (step 2.6, `POST suggestions.php` and `POST requests.php`)

The form makes one random `key` when it opens (16–64 characters `A–Z a–z 0–9 _ -`; the app sends 32 hex) and sends it with
every try of that form. A send whose answer was lost (bad connection) and is repeated with the same key **creates nothing
new** and sends no new alert or push to Bruno: it gets `200` with the same `message`, and `item` = the page the first send
created, read back from Notion (`null` if that read fails). A first send still running is waited for up to 8 s; still
running → `502 notion_indisponivel` (the next try gets the first answer). If the first send failed (Notion refused:
nothing created), a repeat creates normally. Malformed `key` → `400`. No `key` (older app) → as before. The server keeps
only a hash of login + action + key, the created page's id and a time, for 7 days (`data/envios.json`), never the text.

### Date options (step 2.4, `requests.php` and `reschedule.php`)

`options` = a list of **1 to 3** `{"date":"YYYY-MM-DD","period":"manha"|"tarde"|"noite"|null}`. `period` null, `""` or
missing = "qualquer horário". Each `date` must be a real day from **today** (São Paulo) up to **366 days** ahead. The same
date + period twice counts once; the client's order is kept. Anything else (not a list, 0 or 4+ items, an item that isn't an
object, past date, 30/02, unknown period) → `422 entrada_invalida` with `field: "date"`. The text (`reason` / `note`) is
required, trimmed, 1–1000 characters, otherwise `422` `field: "text"`. Text is checked before dates.

Written to Notion "Pedido do cliente" (Bruno reads it there; the panel never shows it again), e.g.
```
Remarcação pedida pelo cliente em 08/12/2026 às 10:05.
Data marcada: quarta, 09/12/2026 às 14:00
Motivo: Viagem de última hora.
Datas possíveis:
• segunda, 14/12/2026 – tarde
• terça, 15/12/2026 – qualquer horário
```

### `GET board.php` — the Andamento board (step 4.1)

`200` → `{"today","columns":[{"status","items":[PostSummary + "late"?]}×5],"recordings":[RecordingSummary],"meta"}`
([fixture](../src/fixtures/board.json)). Columns always `gravacao, em_producao, para_aprovar, agendado, publicado`. Posts
dated from 30 days ago on; stories rows ("Stories" ≥ 1) never. `para_aprovar` also holds the answered ones (`aprovado` /
`ajuste_pedido`); `late: true|false` only on posts still waiting. Sorted by date, `publicado` newest first.
`recordings` = Confirmada / A confirmar / Pedido de remarcação occupying a day from today to today + 13.

### `GET avisos.php` — the bell (step 4.1)

`200` → `{"today","pending":[PostSummary + "late"],"news":[{"kind","at","detail","item"}],"meta"}`
([fixture](../src/fixtures/avisos.json)).

- `pending` = the ONE "waiting for this client" rule (`lib/avisos.php painel_post_pending`, also used by the push rule
  "aprovar"): Status "Para aprovar", not answered, not a stories row, dated from 7 days ago on. `late` = its date has passed.
  Oldest date first. The bell's number and the Andamento banner count this list.
- `news` = the last 30 days of `data/eventos.json`, newest first. `kind`: `agendada` · `remarcada` · `lembrete` (2 days
  before) · `respondido` (`detail` = `confirmar` | `manter`, Bruno's answer on the Pedidos page) · `publicado` (`item` has
  `publishedUrl`) · `sugestao` (`detail` = the suggestion's status; `item` = `{kind:"suggestion",id,brand,title,status}`).
  Each `item` is read from Notion now: an item deleted or no longer the account's drops out.

`data/eventos.json` is written by the cron job **`eventos`** (every minute, all active brands, push or not) and by admin.php.
It holds ids, kinds and times only, never client text; 120 days kept. The first look at a brand records what exists
silently. A declined request ("recusar") is not news: Bruno tells the client on WhatsApp.

### `GET requests.php` — recordings waiting for Bruno (step 2.4)

`200` → `{"items": RecordingRequest[], "meta": Meta}` ([fixture](../src/fixtures/requests.json)). Every recording of the
account (same rule as `week.php`) whose Notion Status is "Pedido de remarcação" or "Solicitada pelo cliente", with or without
Data. Order: the ones **with** a date first (soonest first), then the ones without (newest created first), then `id`.
The app shows them on this week's "Semana" as "Aguardando confirmação". Errors: `401`, `403 acesso_suspenso`, `405`, `500`,
`502`. The service worker keeps the last answer for offline use.

### `POST requests.php` — "Sugerir gravação" (step 2.4)

Body: `{"brand":"<32 hex>","note":"…","options":[…],"key":"…"}`. `brand`: optional, same rule as `POST suggestions.php` (default = the
login; another brand is checked live, `Ativo` + `Conta`; malformed → `400`; not this account's → `403 sem_permissao`).
`note` = what to record. `options`: see *Date options*. `key`: optional, see *Send key*.

Goes through the Phase 2 write rules. Creates one Gravações page: "Título" = `Pedido de gravação · <options>` (e.g.
`sex 18/12 (tarde), seg 21/12 (manhã) ou ter 22/12`), "Cliente" = the brand, "Status" = Solicitada pelo cliente,
"Pedido do cliente" = when + "O que gravar: …" + the dates. **No Data**: it is not on the calendar (week, month, item, ICS)
until Bruno confirms. `audit.log`: `pedido_gravacao` + the new page's id, never the text.

`200` → `{"message": "Pedido enviado! O Bruno vai confirmar a data com você.", "item": RecordingRequest | null}`
([fixtures](../src/fixtures/requests/)). `item` is null only if Notion's answer couldn't be read (it IS created). The new
recording goes into the server's cache at once, so `GET requests.php` lists it even while Notion's query results lag.

Errors: `400`, `401`, `403 origem_invalida`, `403 sem_permissao`, `403 acesso_suspenso`, `405` (`Allow: GET, POST`),
`422 entrada_invalida` (`field: "text"` / `"date"`), `429 limite_acoes`, `500`, `502` (Notion refused: nothing was created).

### `POST reschedule.php` — "Pedir remarcação" (step 2.4)

Body: `{"id":"<32 hex>","reason":"…","options":[…]}`. The recording must be this account's (read live from Notion, like
approvals; a post id, another client's recording, an unknown id: all `403 sem_permissao`).

`200` → `{"result","message","item"}` ([fixtures](../src/fixtures/reschedule/)):

| `result` | When | Written to Notion |
|---|---|---|
| `ok` | Status "Confirmada" or "A confirmar", with a Data that hasn't started (all-day: up to and including the day itself; timed: before the start time) | "Status" = Pedido de remarcação, "Pedido do cliente" = when + the current date + reason + the dates. **"Data" never changes.** |
| `ja_pedido` | Status is already "Pedido de remarcação" | nothing |
| `nao_remarcavel` | Anything else: started or past, no Data, "Solicitada pelo cliente", empty Status | nothing |

`item` = the recording's `RecordingSummary` as the calendar shows it now (status `pedido_remarcacao`, **same** `start`), or
null when it has no Data or couldn't be re-read after a successful write. The cache is updated as for approvals.
Bruno confirms by setting the new Data and Status back to "Confirmada" (or "A confirmar"); the client can then ask again.

Errors: `400` (malformed id or body), `401`, `403 origem_invalida`, `403 sem_permissao`, `403 acesso_suspenso`, `405`
(`Allow: POST`), `422 entrada_invalida` (`field: "text"` / `"date"`), `429 limite_acoes`, `500`, `502` (before anything was written).

### `GET ics.php?t=<ICS Token>` — calendar subscription

No cookie: the token is the key (it is sent by calendar apps). **Recordings only** (Decision Q5), of every brand in the
account (same rule as `week.php`).

- `200`, `Content-Type: text/calendar; charset=utf-8` ([fixture](../src/fixtures/ics/teste.ics)).
- `404` with a plain-text body for an unknown token **or an inactive client** (the same response for both).
- Calendar: `PRODID:-//brunoedita//painel//PT-BR`, `X-WR-CALNAME:brunoedita · gravações`, refresh hint 1 h, and a fixed
  `VTIMEZONE` for America/Sao_Paulo (-03:00, no DST), which also keeps a calendar with no recordings valid.
- Events sorted by start. With several brands, `SUMMARY` = `<brand> · <title>` unless the title already starts with the brand name.
- `GET` and `HEAD` only (`405` otherwise). Notion down → `503` plain text with `Retry-After: 300` (the 60 s cache and its
  stale copy are used first). `200` has `Cache-Control: private, max-age=300`.
- One `VEVENT` per recording: `UID:<id>@brunoedita.com.br`, `DTSTART`/`DTEND` in UTC (`…Z`), or `VALUE=DATE` if
  all-day. With no end: start + 1 h. `SUMMARY` = title, `LOCATION` = address, `DESCRIPTION` = "Checklist:" + one `•` line
  per item, `STATUS` = `CONFIRMED` for "Confirmada", otherwise `TENTATIVE`.
- CRLF line endings, lines folded at 75 bytes, `,` `;` `\` and line breaks escaped (RFC 5545).

### `GET manifest.php?t=<link token>` — the client's own app manifest (step 1.8)

No cookie, no lookup: a well-formed token (`[A-Za-z0-9]{1,64}`) gets `manifest.webmanifest` back with
`start_url = ../c/<token>` and `scope = ../` (paths relative to `/painel/api/`), `Content-Type: application/manifest+json`.
Anything else (bad token, other method) → `404` plain text. The app points `<link rel="manifest">` here once it knows the
client's link, so the installed icon opens that link (R1). The static `manifest.webmanifest` (`start_url: "./"`) is the fallback.
`?t=<token>&a=1` (Bruno's own link, step 3.6) → `start_url = ../a/<token>`, name "Pedidos · brunoedita", short name "Pedidos".

## Phase 3 — alerts, phone notifications, scheduler, Google Calendar

Every Phase 3 feature is **off until its setting is in `secrets.json`** (`cron_key`, `alert_email`, `vapid`, `google`; the
deploy checks their shape, see `tools/deploy_ftp.py` `OPTIONAL_SECRETS`). Off means: no email, no push, no calendar, and the
endpoints below behave as if they didn't exist.

### `GET health.php`

`{"ok":true,"php":"8.2.x","config":bool,"fase3":{"cron":bool,"email":bool,"push":bool,"agenda":bool}}`. Each `fase3` flag
only says that setting is **present**, not that it works (`cron.php?job=…` tests that). No paths, no secrets.

### `GET push.php` — is push on? (step 3.3)

Session needed (`401` otherwise). `200` → `{"enabled": bool, "publicKey": "<VAPID public key, base64url, 87 chars>" | null}`
([fixtures](../src/fixtures/push/)). `publicKey` is null when push is off; the app then doesn't show the "Avisos no celular" card at all.

### `POST push.php` — the phone's subscription (step 3.3)

Phase 2 write rules (session, `X-Painel: 1` + same-origin `Origin`, 30 per hour per login, audit log with no endpoint).
Push off → `404 nao_encontrado`.

| Body | `200` | Notes |
|---|---|---|
| `{"action":"subscribe","subscription":{"endpoint","keys":{"p256dh","auth"}}}` | `{"ok":true}` | `endpoint` must be `https://` on a known push service (Google FCM, Mozilla, Apple, Microsoft; anything else → `400`, no SSRF). Max 10 phones per login: the oldest is dropped. Stored in `data/push/<login id>.json`. |
| `{"action":"unsubscribe","endpoint":"…"}` | `{"ok":true}` | An unknown endpoint is not an error. |
| `{"action":"test"}` | `{"sent": n}` | Sends "Avisos ativados" to every phone of this login. `n = 0`: nothing reached a phone. |

Errors: `400 parametro_invalido` (bad action or subscription), `401`, `403 origem_invalida`, `403 acesso_suspenso`, `404`
(push off), `405` (`Allow: GET, POST`), `429 limite_acoes`. A push service answering `404`/`410` removes that phone.

Messages are encrypted per RFC 8291 (`aes128gcm`) and signed per RFC 8292 (VAPID, ES256), TTL 24 h. The service worker
(`public/sw.js`) shows them and opens only panel URLs (`/painel/…`) on tap.

### `GET cron.php` — the scheduler's visit (step 3.2)

Called every 15 minutes by cron-job.org with the header `X-Cron-Key: <cron_key>`. A missing or wrong key, no `cron_key`
configured (< 32 characters), or another method → **`404` with an empty body** (as if the file didn't exist).

`200` → `{"ok":true,"jobs":{"email":…,"avisos":…,"agenda":…},"ms":n}`: counts only, never client data. A job that is off
says `"desligado"`. A job that ran out of time says `"adiado"` (or `"adiado":true` inside its counts) and continues next time.
If a job threw, `ok` is false, that job is `"erro"`, and the reply is **`500`** so cron-job.org marks the run failed and
emails Bruno after repeated failures. A second call while one runs → `{"ok":true,"skipped":"em_andamento"}`. Each run stays
under ~20 s and writes `data/cron_last.json` (time, result, error class names).

**Second clock (3.2):** `.github/workflows/relogio.yml` makes the same call with its own key, `cron_key_github`. Each full visit is noted in
`data/saude/relogio_principal.json` / `relogio_reserva.json`; a clock that stops turns Saúde's `cron` red and sends one push.

`?job=email|avisos|agenda` runs only that job (for a manual test). `?job=email&teste=1` also queues the test email
"Teste do painel: e-mail funcionando".

| Job | Counts | What it does |
|---|---|---|
| `publicar` (6.8) | `publicados`, `travou` (+ `preparando`, `prontos`, `segurados`, `tentando`, `conferindo`, `parados`, `esperando`, `adiados`, `erros`) | Approved posts → Instagram at their time, for the brands in secrets.json `instagram` + `pipeline_brands`. See `lib/publicar.php` and [INSTAGRAM_SETUP.md](INSTAGRAM_SETUP.md). |
| `stories` | `marcas`, `problemas`, `enviados` | Brands in secrets.json `stories_ate` (`{"<brand>": {"ate": "12:00", "dias": [1…7], "fechado": [["from", "to"]]}}`): one push to Bruno the evening before (18:00–22:00) and from 30 min before the hour, when a Story of the day is not live and won't go out by itself, or the day has none. Same rows in Precisa de você (kind `stories`). See `lib/stories.php`. |
| `email` (3.1) | `enviados`, `pendentes`, `desistiu` | Sends alert emails still in `data/outbox/` (normally they leave right after the client's action, after the response). After 20 failed tries a message moves to `data/outbox/falhou/`. |
| `avisos` (3.4) | `aprovar`, `lembrete`, `semana`, `enviados` (+ `silencio`) | Push rules, see below. |
| `agenda` (3.5) | `criados`, `atualizados`, `removidos`, `iguais` | Every recording with a Data → an event in Bruno's Google Calendar. |

**Alert emails (3.1)** go to Bruno when a client approves, asks for a change, sends a suggestion, asks for a recording or a
reschedule. Subject e.g. "Ajuste pedido: <title> (<brand>)", body with what the client wrote and "Abrir no Notion: <link>".
SMTP only over TLS (STARTTLS on 587 or TLS on 465, verified certificate; `smtp_tls_name` when the host is a CNAME).
A failed email never fails the client's action.

**Push rules (3.4)**, each sent once (`data/sent.json` keeps the keys), never between 21:00 and 08:00 São Paulo (they wait
for 08:00):

| Rule | When | Message |
|---|---|---|
| `aprovar` | A post is "Para aprovar" with no answer (again if Bruno re-sends it after a change) | "Tem post esperando sua aprovação" |
| `lembrete` | A recording "Confirmada" or "A confirmar" starts in 2 days | "Gravação em 2 dias: <title>" · day, address, "veja o checklist" |
| `semana` | Monday, if the week has posts or recordings | "Sua semana" · "N posts e M gravações até domingo." |

If no phone received a message, it is tried again on the next run. Inactive clients get nothing.

**Google Calendar (3.5)**: a Google service account (JWT, RS256) writes to the calendar `calendar_id` shared with it. Event
id = `painel` + the Notion id (fixed, so a re-run never duplicates). Summary "<brand> · <title>", plus " (a confirmar)" or
" (remarcação pedida)"; description = status, checklist, Notion link. Changed recordings are updated, recordings that lost
their Data or were deleted in Notion lose their event. The event id is written to the recording's "Google Event ID".

**Requested dates in the calendar (3.8)**: a recording "Solicitada pelo cliente" or "Pedido de remarcação" also gets one
event per date the client offered (read from the last "Datas possíveis:" block of "Pedido do cliente"), ids
`painel<id>o1`…`o3`, status *tentative*, *free* (doesn't block the calendar), grey. Period → time: manhã 08–12, tarde
13–18, noite 18–22; no period → all day. Summary "Pedido de gravação? <brand>" or "Remarcação? <brand> · <title>", plus
" (opção i de n)"; description = "not confirmed" + link to `/painel/admin`. When Bruno answers (or the page leaves those
statuses) they are removed on the next run. Counts `opcoes`, `opcoes_removidas`.

### Bruno's "Pedidos" page — `admin.php` (steps 3.6, 3.7)

Off until `secrets.json` has `"admin": {"token": "<32–64 letters/digits>", "pin": "<4 digits>"}` (written by
`tools/configurar_fase3.py admin`): without it every call → `404 nao_encontrado`. Bruno's link is `/painel/a/<token>`.
Its session is a **separate cookie** `painel_a` (HMAC over `"adm|" + payload`, 90 days, bound to token + PIN: changing
either logs him out). A client cookie never opens `admin.php`, and `painel_a` never opens the client endpoints.

`GET admin.php` → `{"requests": [AdminRequest…], "push": {"enabled", "publicKey"}, "expiresAt"}`
([fixtures](../src/fixtures/admin/)). Live from Notion (no cache): every recording, of every client, whose Status is
"Solicitada pelo cliente" or "Pedido de remarcação", oldest request first.

`AdminRequest` = `{id, kind: "nova"|"remarcacao", brand, title, start|null, end|null, address|null, request|null,
options: [{date, period: "manha"|"tarde"|"noite"|null}], createdAt, notionUrl}`. `options` is parsed from the request text.

`POST admin.php` (`X-Painel: 1` + same-origin `Origin`, 30 writes per hour, audit log `admin_<action>` with ids only):

| Body | `200` |
|---|---|
| `{"action":"login","token","pin"}` | `{"ok":true}` + `Set-Cookie: painel_a=…`. Wrong token or PIN → `401 pin_invalido` with `triesLeft`; 5 misses → `429` for 15 min (same rules as the client login). |
| `{"action":"logout"}` | `{"ok":true}`, cookie cleared. |
| `{"action":"confirmar","id","date","time"?,"minutes"?,"address"?}` | Status → Confirmada, Data = `date` (all day) or `date`T`time` São Paulo with end = start + `minutes` (15–720), Endereço if given. |
| `{"action":"manter","id"}` | Reschedules only: Status → Confirmada, Data unchanged. |
| `{"action":"recusar","id"}` | New requests only: the page goes to Notion's trash (recoverable for 30 days) and leaves the client's list at once. |
| `{"action":"push_subscribe"…}` / `push_unsubscribe` / `push_test` | Same bodies and answers as `push.php`. Bruno's phones are stored under the id `000…0` (32 zeros), which no client has. |

Answers to `confirmar` / `manter` / `recusar`: `{"result": "ok"|"ja_respondido", "message", "requests"}` (the list without
that request). `ja_respondido` = the page is no longer an open request of that kind (already answered, wrong kind,
deleted, not a recording): nothing is written. Errors: `400 parametro_invalido`, `401 sem_sessao`, `403 origem_invalida`,
`404`, `405`, `422 entrada_invalida` (`field`: `date` or `time`), `429`.

**Push to Bruno (3.7)**: after a client's `POST requests.php` → "Pedido de gravação: <brand>", and after a `reschedule.php`
that worked → "Remarcação pedida: <brand>"; body = the offered dates, tap opens `/painel/admin`. Sent after the response
(the client never waits), only if `admin` and `vapid` are configured and Bruno subscribed a phone. Night hours don't apply.

## Phase 6 — the Tarefas queue (step 6.6)

### `POST tasks.php` — the PC worker's door
Header `X-Worker-Key: <secrets.json worker_key>` (≥ 32 chars). Without it, with a wrong one, or with no key on the
server: `404` with no body. The worker key opens only this file; `admin.php` never accepts it. Every call records
"PC visto em" (`data/saude/pc.json`) for the Saúde block.

| Body | Answer | Notes |
|---|---|---|
| `{"action":"ping"}` | `{"ok":true}` | check-in only |
| `{"action":"claim","ids"?}` | `{"task":Task\|null}` | oldest matching task; optional list of 1–100 task IDs. Claim sets a 10-min lease and increments `tentativa` and `execucao`. |
| `{"action":"extend","id","tentativa","execucao"}` | `{"task":Task}` | lease + 10 min (heartbeat for a long step) |
| `{"action":"checkpoint","id","tentativa","execucao","passo","texto"?}` | `{"task":Task}` | step `passo` (1…N) done; never goes back; lease + 10 min |
| `{"action":"finish","id","tentativa","execucao","resultado"?}` | `{"task":Task}` | Feito |
| `{"action":"fail","id","tentativa","execucao","erro"}` | `{"task":Task}` | back to the queue after 1 / 2 min + 1–30 s; the 3rd failure → Travou |
| `{"action":"precisa","id","tentativa","execucao","texto"}` | `{"task":Task}` | the worker asks Bruno → Precisa de você |
| `{"action":"metricas"}` | the SQLite file (bytes) | the metrics store, for the weekly copy on the PC (6.9); `404` when nothing was collected yet |
| `{"action":"painel"}` | the SQLite file (bytes) | the panel's own store (`painel.sqlite`: approvals, pauses, drafts, dates, tasks), for the daily copy on the PC in `private/backup/painel/painel-<date>.sqlite` (6.9.1.1) |

An old `execucao` or `tentativa`, or a stopped task, returns `409 {"error":"conflito"}`. Retomar resets the attempt count
and preserves the execution sequence. Older callers that omit `execucao` are accepted while the two numbers match.
The cron job `tarefas` returns expired leases to the queue (Travou after the 3rd attempt).

**No Tarefas page since 2026-12-28.** In `view=hoje`: `tasks` = Bruno's own open tasks and lists he hasn't finished judging
(`{id, title, brand, post, revisar}`, `revisar` = ideas left, else 0), shown in Hoje; the computer's tasks aren't in it. A `needs` row of a task that
stopped has `tarefa: {id, mao}` (else null) for its buttons Retomar and, when `mao`, Já fiz à mão. New tasks are only `outro` or `n8n`.

Admin side (`admin.php`, Bruno's cookie): `GET ?view=tarefas` → `{"tasks":[Task…],"count":{fila,rodando,precisa,feito,travou}}`;
`POST {"action":"tarefa","tipo","title","passos":[…],"material"?,"esperado"?,"post"?,"brand"?}`;
`POST {"action":"retomar","id"}` (Travou / Precisa → queue, fresh attempts, continues after the last checkpoint).
Task fields: see `TASK` in `scripts/contract.mjs`.

#### Planejamento (6.11)

`GET admin.php?view=planejamento&mes=YYYY-MM` (Bruno's cookie; default = next month; 12 months back to 12 ahead, else 400) →
`{mes, today, weeks, brands, pieces, posts, recordings, dates, datesOpen, ideas, used, best, clash}`

- `weeks`: Mondays. A week (Mon–Sun) belongs to the month of its Thursday. Each asks for 1 `reel` + 1 `meme` + 1 `feed` per brand.
- `pieces`: Bruno's drafts `{id (16 hex, made by the app), brand, semana, formato, ideia, dia, hora, link, nota, material, origem}`. They live
  only in the panel's store (table `plano`, `data/painel.sqlite`); no client endpoint reads them.
- `posts`: posts already in Notion, with the slot each one fills. `formato` = Notion's `Formato`, else what it was planned as, else read from the
  title / platform; `null` = other. Stories are left out. If the `Formato` column disappears the page still opens, and client endpoints never read it.
- `dates` = kept Datas do ano; `datesOpen` = dates of the month with no answer. `ideas` = approved meme references + open client suggestions not used
  yet; `used` = `brand|origem`. `best` = 3 most viewed posts per connected brand, last 30 days. `clash` = ids less than 1 h apart (same brand).

`POST admin.php`:
- `{"action":"plano", …piece}` creates or changes a draft (same `id` = same piece) → `{result, item}`. `dia` decides the week, must be today or later;
  `hora` needs a `dia`. 422 `field` text / link / date / time. 409 when it is already in Notion. Panel store only: 300 per hour.
- `{"action":"plano_apagar","id"}` → `{result, id}`. 409 when it is already in Notion.
- `{"action":"plano_enviar","ids":[1…10]}` → `{result: ok|parcial, enviadas, falhas, puladas}`. Creates one Posts page per piece that has a day: Status
  `Planejado`, `Formato`, `Plataforma` (Reel / Meme → IG Reel, Feed → IG Feed); link, material and note go in the page body. **From then on the
  client sees the title and the date.** Safe to press twice: a piece is claimed before the call, its page id is kept, and after an unanswered try the
  page is looked for before a new one is made.

#### Memes (6.9.2)

The PC searches and writes; Bruno judges in Planejamento. Panel store only (table `meme_ideias`); no client endpoint reads it, nothing goes to Notion.

`GET admin.php?view=memes&brand=<key>` → `{brand, ideias, buscadores, ordens, placar, busca, pcLigado}`. `placar` = `{id, nome, gostou, total}` per searcher, judged ideas only, all brands. `buscadores` = `{id, nome, sobre, motivo}` (`motivo` set = not
usable yet). `busca` = the brand's last search `{id, estado, tema, passo, passos, erro, resultado, at}` or null. `pcLigado` = the PC called in the last
10 min. An idea: `{id, tipo, gancho, falas, virada, segundos, precisa, nota, refs:[{link, views, porque}], voto, motivo, buscador, usada, capa}`;
`buscador` stays null until Bruno answers. `capa` true = the reference video has a picture:
`GET admin.php?view=meme_capa&id=<idea>` → JPEG (Bruno's session only; 404 without one).

`POST admin.php`:
- `{"action":"memes_buscar","brand","tema" (3–80),"buscadores":[…],"ordem"?}` → `{result, task}`: a task of type `memes`. One open search per brand. 20 per hour.
- `{"action":"meme_voto","id","voto": true|false|null,"motivo"?}` → `{result, item}`. null = undo.

A planned piece may carry `origem: "ideia:<id>"`; liked ideas show among the planning `ideas`.

`POST tasks.php` (PC key):
- `{"action":"memes_claim"}` → `{task|null}`: only meme searches. A plain `claim` without `ids` never takes them.
- `{"action":"memes","ideias"?:[… + brand, buscador]}` (≤ 20, all or none; same id twice = one) → `{votos:[{id, voto, motivo}]}`.
  An idea may carry `capa` (base64 JPEG, ≤ 40 000 characters); delivering again without it keeps the stored one. Body limit 1 MB.

On the PC, `"memes": {"claude": "<VS Code extensions folder>"}` in `private/pc_worker.json` turns searches on. The task brings only data: the worker
always runs `tools/memes/rotina.py` (procurar → ler → criar; `capas.mjs` shrinks the reference covers to 180×320, TikTok and YouTube image hosts only). Claude is called text-only (no tools, files or web) on Bruno's subscription.

#### Ideias (6.9.2.9)

Videos to judge by swiping, one bank of ideas for every brand, and every kind of search. Panel store only (tables `videos_ideias`,
`capas_links`, `buscas_prontas`); no client endpoint reads it, nothing goes to Notion. Shapes: `adminIdeias`, `adminBanco` in `scripts/contract.mjs`.

- `GET admin.php?view=ideias` → `{baralho, esperando, gostou, buscas, prontas, tipos, categorias, pcLigado, brands}`. `baralho` = the cards to judge:
  videos (`de: "video"`, no brand) with one pauta of the weekly search between every few. `vezes` = views ÷ that creator's normal, null when unknown.
- `GET admin.php?view=banco` → `{itens, brands}`: liked videos, memes and pautas, saved links and open client suggestions. `usos` = where it was planned;
  used ones come last. A client's suggestion is only offered for that client.
- `GET admin.php?view=ideia_capa&o=<video|link|pauta|ideia|plano>:<id>` → JPEG (Bruno's session only; 404 without one).

`POST admin.php`:
- `{"action":"videos_buscar","tipo","alvo"}` → `{result, task}`. `tipo`: tema, alta, criador, parecidos, hashtag, som, youtube. 422 `field` text / link. 60 per hour.
- `{"action":"video_voto","id","voto": true|false|null,"nota"? (300)}` → `{result, item}`. null = undo.
- `{"action":"busca_pronta","tipo","alvo","auto"}` / `{"action":"busca_pronta_apagar","id"}` → `{result, prontas}`. `auto` = once a day from 06:00,
  skipped while 40 or more videos wait.
- `guardar` accepts `"brand": null` = for every brand. A planned piece may carry `origem: "video:<id>"`.

`POST tasks.php` (PC key): `videos_claim` → the next search `{task|null}`; `videos` delivers up to 8 at a time, all or none; `capas` → saved links still
without a picture; `capas_prontas` delivers them. The task carries only a kind and a word, name or number: the PC builds the address itself
(`tools/memes/achar.py`, no login, no video stored; commenters' names are never sent).

#### Dia de gravação (6.9.2.10)

In `view=planejamento`: `pieces` get `gravacao` (32 hex or null). New `gravacoes` = upcoming recordings of every active brand `[{id, brand, title, start}]` (not cancelled, not over).
In `POST plano`: optional `gravacao`: an upcoming recording of the same brand, else 404 (400 when malformed); `null` unties; field absent = unchanged; the one it already has is always accepted.
In `POST plano_enviar`: a tied draft creates the post with the Gravação relation (left out when that recording no longer exists in Notion).

In `view=item` of a recording: `posts` is gone, replaced by
- `itens`: what to film, drafts and Notion posts together: `{id (16 hex draft / 32 hex post), de: rascunho|post, titulo, formato, semana, quando, nota, link, origem, status, feito}`. Posts also get `link`, `nota`, `origem` from the draft they came from. Stories are left out.
- `escolha`: this brand's drafts that can be chosen, without material first: `{id, titulo, formato, semana, origem, temMaterial, aqui, outra (start of the other recording it is in)}`; `null` when the recording is over.

`POST admin.php` (Bruno's cookie; the panel's store only, never Notion; the same write limit as drafts):
- `{"action":"gravar_escolher","id":<recording>,"por":[drafts],"tirar":[drafts]}` (0 to 60 each) → `{result, itens, escolha, presas}`. Drafts of another brand are ignored. `presas` = titles not changed because they are on their way to Notion or already there. 409 when the recording is over.
- `{"action":"gravado","gravacao":<recording>,"id":<draft or post>,"on":true|false}` → `{result, item: {id, feito}}`. Draft: `material`. Post: table `gravados`. 404 when it isn't in that recording. Safe to repeat.

#### Página do cliente (6.9.2.11)

`GET admin.php?view=cliente&brand=<key>` (Bruno's cookie; only reads; 400 malformed, 404 unknown or inactive brand). `lib/cliente.php`; fields: `adminCliente` in `scripts/contract.mjs`.
- `brand`, `conta` (the login it belongs to, for "Ver como cliente"), `brands` (every active brand, to switch), `ajustes: {perWeek, conectada, numeros}`.
- `semanas`: this week and the next 3: `{semana, posts, rascunhos}`. `posts` = dated posts, the same count as the weekly target in `view=hoje`.
- `etapas`: `{status, n}` in the board's column order, the same posts as `view=quadro`.
- `proximos`: up to 8 posts dated today or later, with `foto` and `falta` (the same rule as `view=revisao`); `proximosTotal` = all of them.
- `gravacoes`: up to 5 that aren't over, with `itens` / `feitos` (Dia de gravação); `gravacoesTotal`.
- `ideias: {dele, livres, itens}`: unused ideas that are only this client's, unused ones for any client, and up to 6 of them (`view=banco` items), the client's first.
- `resultados`: the last 30 days, `null` when Instagram isn't connected. `melhores` = the 3 best; `post` = that post's id in the panel, or null.

What needs Bruno comes from `view=hoje`: `needs[].brand`. A `pedido` row now carries its brand too (it was null).

#### Desempenho (6.9)

`GET admin.php?view=desempenho&periodo=7|30|90|semana|mes|mes_passado|livre&escopo=todos|organico|anuncios` (Bruno's cookie;
`livre` needs `&de=YYYY-MM-DD&ate=YYYY-MM-DD`, up to 366 days) → `{periodo, escopo, marcas:[…]}`. Fields: `adminDesempenho`
in `scripts/contract.mjs`. `null` = Instagram didn't give the number, never 0. "Últimos N dias" ends yesterday; `semana` =
the last whole Monday–Sunday. `totais` = posts published in the period; `reach`, `dias.views` and followers = the account.
`engajamento` = (likes + comments + shares + saves) ÷ views × 100. `acima` = views ÷ the median of the latest 20 posts.
`GET admin.php?view=capa&id=<media id>` → the piece's small cover (JPEG).
`manualEm` = when numbers were last read by hand in Meta Business Suite (`null` once Instagram answers by itself).
The numbers come from the cron job `metricas` (`lib/metricas.php`), stored in `data/metricas/`. Optional setting in
`secrets.json`: `"metricas_medido": true` moves Publicado → Medido after the 7-day reading (off by default).

Mondays from 08:00 (until 21:00) the same job sends Bruno ONE push with last week's posts per brand: views when every post of
the brand has them, otherwise likes + comments. Until noon it waits for that day's list. It opens Desempenho on "Semana passada".
Once a week `tools/pc_worker.py` saves a copy in `private/backup/metricas/metricas-<date>.sqlite` (`tools/metricas_copia.py`): the
file is checked before it is kept, old copies stay, and a failure waits 6 h without touching the tasks.

#### Small pictures and the link of a goal row (2026-12-28)
- `foto` = `{id, thumb, capa, ref}`: what the page needs to draw a small picture, tried in this order: Drive file, Instagram cover,
  picture of the reference the post was planned from (`ref` = `plano:<id>`, read with `view=ideia_capa`). All null = no picture yet.
  It comes on `view=item` (posts), on `posts` of `view=planejamento`, and as `fotos` (0 to 4) on each row of `needs` in `view=hoje`.
- `needs` rows of kind `cota` also carry `vagas` (how many posts are missing), and their `to` opens that week in Planejamento:
  `/admin/planejamento?marca=<brand>&mes=<YYYY-MM>&semana=<Monday>`.
- `referencia` on `view=item` (posts) = `{origem, link, capa}` or null: the reference video chosen in Planejamento.

#### One post or recording, and the logos (2026-12-23)

`GET admin.php?view=item&id=<32 hex>` → `{kind: "post"|"recording", brand: {key,name,color}, item}` (404 when it doesn't exist or
isn't an active client's). Fields: `adminItemPost` / `adminItemRecording` in `scripts/contract.mjs`.
`GET admin.php?view=logo&id=<brand key>` (Bruno's cookie) and `GET logo.php?id=<brand key>` (client's cookie, only their own
brands) → the brand's logo (JPEG, private cache for 1 day); 404 when there is none and the page shows initials.
The cron job `metricas` reads each connected account's Instagram profile picture once a day into `data/metricas/logos/`.

#### Local PC worker (6.7)

`python tools/pc_worker.py` runs once. It uses the `worker_key` and a `tarefas` object in gitignored
`private/pc_worker.json`. The server uses the same key in its own private config. The worker claims only the task IDs
listed locally. Each entry has `passos` (one list of arguments per step, starting with the absolute executable path),
`resultado` (completion text), and an optional `timeout` in seconds per step. Commands run in the task's own folder
under `private/worker_runs/`. Scripts must save their artifacts before exiting successfully and tolerate repetition
if interrupted before the step was recorded. Keep that folder while the corresponding tasks can still be resumed.
An optional `resultadoArquivo` points to a UTF-8 report inside the task folder. After completing the steps, the worker
reads that report and sends its text as the task result. Reports must contain between 1 and 2000 characters.

`python tools/instalar_worker.py --config <arquivo privado>` checks that configuration and the executables on the
current PC without contacting the queue. Add `--instalar` to register the worker in Windows Task Scheduler for the
current user, at logon and every two minutes. The PC must be running with that user logged in. Existing instances
are allowed to finish before another starts. Set the paths in the private configuration for each PC before installing.

To connect this PC, `python tools/configurar_worker.py` prepares a matching `worker_key` in gitignored
`private/secrets.json` and `private/pc_worker.json`, preserving an existing matching key. After the authorized private
config upload, `python tools/pc_worker.py --conectar` verifies the server accepts the key and records the check-in.
The installer also verifies that check-in before registering a real scheduled task.

The TikTok pilot uses `tools/baixar_tiktok_worker.py` with `yt-dlp==2026.12.12` in the worker's Python environment.
The script takes one public TikTok video link, saves one video with audio plus `tiktok.json` with the source URL and
available metrics, and reuses that download if retried. Set `--saida` under the job's private working directory.
Pass the saved video to `tools/preparar_video_worker.py` for the complete 25 FPS frame sequence, synchronized audio
and manifest. A download or extraction error fails the step and leaves the rest of the queue available.
`tools/transcrever_video_worker.py <video> --saida transcricao.json` uses faster-whisper on the CPU to record segment
and word timestamps. Recognition probabilities are included for review. Keep transcription and visual analysis as
separate saved outputs so each can be resumed independently.

`tools/piloto_video_worker.py <url> --saida <pasta privada> --claude <claude.exe>` connects acquisition, frame extraction,
contact sheets, transcription and the installed Claude Code. It requires yt-dlp and faster-whisper in the executing
Python environment, FFmpeg/FFprobe on PATH or supplied through flags, and an authenticated Claude Code installation.
The script saves analysis JSON and a bounded text summary. Each full sheet contains 100 chronological frames at 25 FPS.
`tools/analisar_video_worker.py` limits Claude to Read, records successful file reads in `analise-execucao.json`, and
rejects reports when any sheet was omitted. This coverage check verifies files opened. Visual interpretation and
transcription accuracy still require review. The audio input to the interpretation stage is the automatic transcript.

### Metadata-only meme shortlist (step 6.7)

`tools/shortlist_memes_worker.py --briefing <private JSON>` collects public TikTok metadata for previously researched
links, saves `shortlist.json` and a bounded `resultado.txt` in the task directory, and ranks up to ten references by
views. Configure `resultadoArquivo: "resultado.txt"` so the existing worker sends that summary through `finish`.
The complete source JSON remains local. Discovery is operator-assisted; video/audio analysis and client approval are separate.
With `relatorioArquivo: "shortlist.json"`, the worker also sends `relatorio` in the same `finish` request (maximum
65536-byte body). The server validates and stores the normalized review data atomically with completion. Task
responses then include optional `shortlist: {tema, totalConsultado, falhas, referencias}`. Each reference has
`id`, `url`, `ideia`, `adaptacao`, `views`, nullable `likes`/`comments`/`shares`, `coletadoEm` (panel timezone), nullable
`publicadoEm` (YYYYMMDD), `decisao` (pendente/aprovada/descartada) and nullable `decididoEm`.

Admin-only `GET admin.php?view=tarefa&id=<task-id>` returns `{result:"ok", task}` independently of the last-20 list.
`POST admin.php {action:"revisar_referencia", id, referencia, decisao}` returns the same shape and persists a
reversible internal selection. It requires the admin cookie and write-origin guard; worker keys and client cookies
cannot use it. Repeating the same decision preserves its timestamp. This uses its own 300/hour internal-action
budget and never writes to Notion or approves a client post. State `feito` describes delivery, not human approval.
See [MEME_RESEARCH.md](MEME_RESEARCH.md) for the input schema, evidence rules, recovery and planned n8n integration.

## Added on 2026-12-24 (steps 6.9.2 to 6.11)

Exact shapes: `scripts/contract.mjs`, with one fixture each. Every admin action needs the admin cookie and the write guard. "Store" = the panel's own
SQLite, never Notion.

**Client**

- `GET capa.php?id=<media id>`: the Instagram cover of one of this account's published posts. Post summaries carry `thumb` (Drive) and `capa` (Instagram).
- `GET resultados.php?periodo=30|mes|mes_passado`: this account's numbers, only for brands Bruno switched on (`session.numeros`). A number Instagram
  didn't give is `null`, never 0.
- `GET combinar.php` → `{ideias, enquetes}`. `POST {"tipo":"ideia","id","resposta":"aprovada"|"ajuste","comentario"?}` or
  `POST {"tipo":"enquete","id","opcao":n|-1,"comentario"?}`. `ajuste` and `-1` need the comment. `result: "encerrada"` = Bruno already moved on. Store only.
- `board.php` also gives `stories` (posted and planned this week, per brand).

**Admin, reading:** `?view=revisao[&semana=<Monday>]` · `pesquisa&brand=` · `fluxos` · `receitas` · `planejamento` (also `guardados`, `perfis`, `enquetes`; pieces carry
`cliente`, `clienteTexto`, `clienteNota`).

**Admin, writing**

| Action | Body | Writes to |
|---|---|---|
| `receita` | `{id, brand, nome, ligado, quando:{tipo, dias, hora}, passos:[{peca, texto}]}` (lists in `lib/receitas.php`) | panel |
| `receita_ligar` / `receita_apagar` / `receita_rodar` | `{id, on}` / `{id}` / `{id, vez}` (`vez` = the tap's own key) | panel; `receita_rodar` also the queue and Bruno's phone |
| `guardar` / `guardar_apagar` | brand, link, nota / id | Store |
| `perfil` / `perfil_ativo` / `perfil_apagar` | brand, link / id, on / id | Store |
| `plano_cliente` | id, on, texto | Store; the client sees title, format, week and texto |
| `enquete` / `enquete_cancelar` | brand, titulo, minutos, endereco, opcoes (2–6) / id | Store; each time is checked against recordings and agenda |
| `enquete_marcar` | id | **Notion**: creates the recording, after checking the time again |
| `revisao_ordem` / `revisao_feita` | marcas / brand, semana, on | Store |
| `editar` | id, antes, novo (only the changed ones of title, caption, date, driveUrl) | **Notion**. 409 if `antes` is no longer what Notion has. A new video on an approved post returns it to "Para aprovar"; a new date or time keeps the approval |
| `agendar` | id, antes (the date on the screen, or null), date (day + time) | **Notion**: Data + Status Agendado in one write; same answer as `editar`. 409 if not approved (`approved` in `?view=item` is false), already out, or changed in Notion; 422 without a time or in the past |
| `tarefa` with `manual: true` / `tarefa_feito` | as `tarefa` / id | Store; the PC never takes a manual task |
| `pesquisa_buscar` / `pesquisa_semanal` / `pauta_voto` | brand, tema / brand, on / id, voto | Store |
| `numeros` | brand, on | Store; shows or hides "Resultados" for that brand's client |

**PC worker** (`tasks.php`, `X-Worker-Key`): `pesquisa_claim`, `pesquisa`, `pesquisa_casa` (`{brand}` → `{casa: {hoje, linhas: [{estado, dia, texto}], ja: [title]}}`: the brand's
own captions of the last 120 days, pieces in production, plan and saved notes, without any client name, @, #, link, phone or e-mail), `perfis`, `perfis_lidos`, `painel` (the daily copy of the store).

**n8n** (`integracao.php`, `X-Integracao-Key`): see [N8N.md](N8N.md), Door B.

## Mock mode (`npm run dev:mock`)

Vite answers `/painel/api/*` from [`scripts/fixtures-data.mjs`](../scripts/fixtures-data.mjs), following this document, with no PHP and no Notion.

- Link: `http://localhost:5173/painel/c/MockLinkTokenTeste00000000000000` · PIN `1234`. "Today" is fixed at 2026-12-08.
- `?_mock=400|401|403|404|429|500|502` forces that error on any endpoint. `?_mock=stale` sets `meta.stale`. `?_mock=slow` waits 2 s (for loading states).
- 5 wrong PINs lock it until the dev server restarts.
- `approve.php`, `POST suggestions.php`, `POST requests.php` and `reschedule.php` change the fake data in memory until the dev
  server restarts. "Started" (reschedule) is judged at 2026-12-08 10:05.
- `push.php` answers like the server with push on (fake VAPID public key, phones kept in memory; `test` returns the number
  of phones subscribed in the mock, nothing is really sent). `?_mock=push-off` answers as if push were off on the server.
- Bruno's page: `http://localhost:5173/painel/a/MockAdminTokenBruno0000000000000` · PIN `1234` → `/admin`. Answers change the
  fake data until restart (`?_mock=push-off` works there too).

## Postar: Story and Reel (`postar.php`, `arquivo.php`)

Hoje → Postar (`/admin/postar`). Bruno's session. Finished files only: nothing is edited in the panel.

- `GET postar.php` → `{marcas:[{key,name,color}], envios:[Envio]}`. `marcas` = active brands with Instagram connected.
- `POST ?op=inicio {key, brand, tamanho, titulo?, quando, formato?: story|reel, legenda?, capa?: <bytes of the cover>}` → `{id, recebido, capa, parte}`. The same `key` resumes the same file, with the title, caption, time and brand sent now; another size, kind or cover needs another key (400). `legenda` and `capa` are only for a Reel. `quando`: `null` = now, or `YYYY-MM-DDTHH:MM` (São Paulo, up to 60 days ahead).
- `POST ?op=parte&id=&de=<byte>`, raw body up to 1 MB → `{recebido}`. A repeated piece is ignored; the client goes on from `recebido`. `&capa=1` = a piece of the cover (JPG).
- `POST ?op=fim {id}` → `{envio}`: makes the approved Posts page (IG Story or IG Reel with its caption, Agendado). The cron `publicar` sends it.
- `POST ?op=horario {id, quando}` → `{envio}`: new time, still approved. `POST ?op=cancelar {id}` → `{id}`.
- `Envio`: `{id, brand, titulo, formato, video, quando, estado: agendado|preparando|no_ar|falhou, erro, link, post}`.
- `GET arquivo.php?f=<id + secret>`: the file, for Instagram. No session; wrong secret = empty 404; ranges answered. `&capa=1` = the Reel's cover, sent to Instagram as `cover_url`.
- Limits: MP4 / MOV up to 100 MB (Story, 60 s) or 300 MB (Reel, 3 s to 15 min), caption 2200 letters and 30 hashtags, photo JPG up to 8 MB (the app converts photos), 1 GB kept in total. Files leave a day after going out; one that failed stays 7 days.
