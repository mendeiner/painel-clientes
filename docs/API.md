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
| 403 | `acesso_suspenso` | Valid cookie, but "Ativo" is now unticked. The cookie is cleared. | Message + WhatsApp button |
| 403 | `origem_invalida` | POST without `X-Painel: 1` or from another origin | — (bug) |
| 403 | `sem_permissao` | **Writes (Phase 2):** the item (or, for a suggestion, the chosen brand) isn't this account's, doesn't exist, is in the trash / inactive or is of another kind. **All look the same.** Checked against Notion at the moment of the write, not the cache. | "Você não pode alterar este item" |
| 404 | `nao_encontrado` | `item.php`: unknown id, another client's item, or an item with no Cliente. **All look the same.** | "Não encontramos este item" |
| 405 | `metodo_invalido` | Wrong HTTP method (`Allow` header lists the right ones) | — (bug) |
| 422 | `entrada_invalida` | **Writes:** empty or too long text, a link that isn't https on instagram.com, tiktok.com, youtube.com / youtu.be, pinterest.com / pin.it or drive.google.com, or bad date options (2.4) | Shows the message next to the field |
| 429 | `bloqueado` | 5 wrong PINs for that token within 15 min. Even the right PIN gets 429 until it ends. | Lockout message with the time left |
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
| `driveUrl` | https URL or null | yes | `"https://drive.google.com/file/d/…/view"` | "Ver vídeo" |
| `publishedUrl` | https URL or null | yes | `"https://www.instagram.com/p/…/"` | "Ver post" |
| `recording` | `RecordingSummary` or null | yes | | Only if it belongs to the same client |
| `answer` | `{comment, at}` or null | yes | `{"comment":"Trocar a música","at":"2026-12-08T09:30:00-03:00"}` | Step 2.2, only when `status` is `aprovado` / `ajuste_pedido`. `comment` = Notion "Comentário do cliente" (or null), `at` = "Respondido em" (or null) |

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

Body: `{"brand":"<32 hex>","type":"reel"|"trend_audio"|"estilo"|"ideia","link":"…","note":"…"}`.

| Field | Rule |
|---|---|
| `brand` | Optional; default = the login itself. Another brand must be an **active** brand of this login, read live from Notion (`Ativo`, `Conta`); otherwise `403 sem_permissao` (unknown, inactive, another account's: all identical). Malformed → `400`. |
| `type` | Required, one of the codes above, otherwise `400`. |
| `link` | Optional. Same rule as every write: https (http is upgraded) on instagram.com, tiktok.com, youtube.com / youtu.be, pinterest.com / pin.it or drive.google.com, ≤ 500 characters, otherwise `422` `field: "link"`. |
| `note` | Optional. Trimmed, 1–1000 characters, otherwise `422` `field: "text"`. |
| — | A `link` or a `note` (or both) is required: neither → `422` `field: "text"`. |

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

### `GET requests.php` — recordings waiting for Bruno (step 2.4)

`200` → `{"items": RecordingRequest[], "meta": Meta}` ([fixture](../src/fixtures/requests.json)). Every recording of the
account (same rule as `week.php`) whose Notion Status is "Pedido de remarcação" or "Solicitada pelo cliente", with or without
Data. Order: the ones **with** a date first (soonest first), then the ones without (newest created first), then `id`.
The app shows them on this week's "Semana" as "Aguardando confirmação". Errors: `401`, `403 acesso_suspenso`, `405`, `500`,
`502`. The service worker keeps the last answer for offline use.

### `POST requests.php` — "Sugerir gravação" (step 2.4)

Body: `{"brand":"<32 hex>","note":"…","options":[…]}`. `brand`: optional, same rule as `POST suggestions.php` (default = the
login; another brand is checked live, `Ativo` + `Conta`; malformed → `400`; not this account's → `403 sem_permissao`).
`note` = what to record. `options`: see *Date options*.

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

`?job=email|avisos|agenda` runs only that job (for a manual test). `?job=email&teste=1` also queues the test email
"Teste do painel: e-mail funcionando".

| Job | Counts | What it does |
|---|---|---|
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
