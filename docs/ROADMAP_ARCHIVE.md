# Painel de Clientes — Roadmap archive

Evidence of the finished (✅) steps, moved out of `ROADMAP.md` word for word on 2026-12-23. The goals, "Done when"
lists, Status board and Decision log stay in `ROADMAP.md`. When a step becomes ✅, its evidence can move here.

## Step 0.2 — KingHost capability check
**Evidence (results table):**

| Check | Result |
|---|---|
| HTTPS | ✅ Valid Let's Encrypt cert on brunoedita.com.br and www (expires 2027-02-16, auto-renewed). ⚠ `http://` does NOT redirect to `https://` → the panel's `.htaccess` must force HTTPS (step 1.9). |
| PHP version / extensions | ✅ PHP 8.2.36. curl, openssl, json, mbstring, gmp, bcmath, sodium all loaded. Default timezone already America/Sao_Paulo. Disabled: exec, shell_exec, system, proc_open, popen, putenv (not needed). |
| Outbound to Notion | ✅ `api.notion.com/v1/users/me` → 401 (network path OK). |
| Subdir .htaccess override | ✅ `/painel/semana` and `/painel/c/abc123` served the panel's file (200), not the portfolio. Portfolio `/` and `/work/melissa` unaffected. |
| Writable folder | ✅ PHP mkdir + write + flock work under `/painel/`. FTP can delete files PHP created (same owner). |
| Folder above web root | ✅ FTP `/` = `/home/brunoedita/` (not public); web root = `/www`. PHP can read it (open_basedir allows `/home/brunoedita/`). → **Secrets go in `/painel_private/` above the web root** (R3 solved). |
| Dotfile upload | ✅ `.htaccess` uploads over FTP. A deny-all `.htaccess` gave 403 on the protected file. |
| Cron available | ➖ Not needed: decided to use cron-job.org (see step 3.2 and Decision log). |

Cleanup: all test files and folders deleted 2026-12-08 and verified. `/www/painel` and the test folder `/painel_check_private` no longer exist. Note: after deletion, missing `/painel/...` paths return the portfolio page (200) because of the root SPA rewrite. That is expected, not a leftover.

## Step 0.3 — Notion workspace setup 🔒
**Evidence:** 2026-12-08: `python tools/notion_schema_check.py --dados --salvar` → **✓ 0 diferenças**, exit 0.
Test data: Teste 6 posts · Teste B 1 · no-Cliente 1 · Teste recordings 2. Data source IDs saved to `private/secrets.json` and confirmed to be
the databases built via MCP. The token was never shown in chat (only its length was checked). First attempt failed: the connection had been
created in a second workspace with the same name ("Espaço de Mendeiner"); fixed by Bruno, verified by the IDs.
Calendar views added for Bruno (tabs "Calendário" + two calendars on the main page); check still 0 diferenças.
OK Bruno — 2026-12-08

## Step 0.4 — Local dev environment
**Evidence:** 2026-12-08
- PHP 8.2.36 NTS x64 (same version as KingHost) downloaded from windows.php.net, **SHA-256 verified**; curl CA bundle from curl.se, SHA-256 verified. Extensions curl/openssl/mbstring/sodium/gmp load; timezone America/Sao_Paulo. Local PHP → api.notion.com → 401 (HTTPS OK).
- `npm run build` → ✓ built (dist has `index.html`, `.htaccess`, `api/health.php`, `api/lib/`), asset paths start with `/painel/`.
- `npm run dev` → `http://localhost:5173/painel/` 200; `/painel/api/health.php` via proxy → `{"ok":true,"php":"8.2.36","config":true}` (config found, token never printed).
- Screenshot at 390×844 (iPhone 13): navy background, AsterMark, Anton title, Trykker italic, "API: OK · PHP 8.2.36".
- `api/lib/config.php` opened directly → 404 (guard in the file; `.htaccess` blocks it on the server too).
- Stop test: killing only PHP also stopped Vite; no processes left.
- `git check-ignore`: private/secrets.json, tools/php/, node_modules, dist, api/_data all ignored; `private/secrets.example.json` tracked. Nothing committed yet (first commit happens in 0.5 with Bruno's OK).
- `npm audit` → 0 vulnerabilities (after the switch to React Router 7).

## Step 0.5 — GitHub repo + launcher app
**Evidence:** 2026-12-08
- https://github.com/mendeiner/painel-clientes, **PUBLIC**, branch `main`, first commit `d3a0007`, author `mendeiner <…@users.noreply.github.com>`.
- `prepush_check.py` tested with planted problems (fake `ntn_` key, the real Teste token, a pilot name): all 3 blocked, exit 1. Clean tree: exit 0.
- Pre-push hook ran on the real push: "27 arquivos + histórico de commits · ✓ Limpo".
- GitHub file list (27 files) checked: no secrets.json, pilots.json, tools/php, node_modules, dist, _data or .pyc.
- Launcher smoke test: window opens, `git status` runs, buttons re-enable, everything fits on a scaled display.
- This evidence update is not pushed yet: it goes with the next "Salvar e enviar".

## Step 1.1 — API contract + fixtures
**Evidence:** 2026-12-08
- Teste data read from Notion (read-only, tokens/PINs hidden): 6 Teste posts, 1 Teste B post, 1 with no Cliente, 2 recordings. It matches 0.3.
  The fixtures mirror it with **fake IDs and fake tokens** (`scripts/fixtures-data.mjs`), so the public repo holds no real identifiers.
- `docs/API.md`: 7 endpoints (session GET/POST, logout, week, month, item, ics). Every field has a table row with type, "Empty?" and an example.
  10 error codes (400, 401 ×2, 403 ×2, 404, 405, 429, 500, 502) share one shape. The same contract is code in `scripts/contract.mjs`, in **strict** mode: an unlisted field fails.
- `npm run fixtures` → 29 fixtures: session, logout, 3 weeks, 3 months (incl. 6 months back and next month), 8 items, Teste B session + week, 10 errors, ICS.
- `npm run check:contract` → **✓ 29 fixtures batem com o contrato**, exit 0. It checks: shape, allDay ↔ date vs `-03:00` datetime, forbidden keys
  (token/pin/notion*/google*/…), no Notion labels, no item of the other client, no post without Cliente, week = Mon..Sun ×7, month = only days with items,
  ICS = CRLF + folding ≤75 bytes + recordings only. Teste data checks: 4 posts in the week, "virada" on 11 and 12/12, "só o dia" allDay and listed first,
  recording with 2 linked posts, Teste B sees only its own post.
- Negative test: I planted a `pin` field, a non-ISO date, a Teste B item, the no-Cliente post and a post in the ICS. **All caught**, exit 1. Fixtures restored and the check passes again.
- `npm run dev:mock` wired (deferred from 0.4): all endpoints exercised with curl. No session → 401. POST without `X-Painel` → 403. Wrong PIN → 401 with triesLeft 4…1, then 429.
  Right PIN → 200 + cookie. Non-Monday `start` → 400. `ym=2026-13` → 400. Own item → 200. No-Cliente item and Teste B item → 404. `_mock=stale`/`502` work.
  ICS 200, bad token 404. SPA route 200.
- `npm run build` OK. Fixtures and mock code are not in `dist/`. `prepush_check.py` (online, client tokens checked) → ✓ Limpo.

## Step 1.2 — Notion reader + cache (PHP)
**Evidence:** 2026-12-08 (local PHP 8.2.36, live Notion, Teste data)
- Files: `public/api/lib/{log,notion,cache,data}.php` + `tools/dump_week.php` (CLI only; answers 404 if ever served).
  `data.php` is a port of the rules in `scripts/fixtures-data.mjs`. Map to contract, week bounds, midnight crossing and sort order are all done in PHP.
- **Matches the 0.3 data:** `dump_week.php --compare=<fixture>` (ids, meta and today ignored) → **✓ igual** for Teste weeks 2026-12-07,
  2026-06-08 (6 months back) and 2027-01-11 (next month), and for Teste B's week (only its own post). Notion's UTC times came out as `-03:00`.
- **Cache:** first run → 3 Notion requests (clientes, posts, gravações) of about 700 ms each, logged `cache MISS … → gravado`. Second run 11 s later →
  `cache HIT` ×3 and **no** `notion POST` lines in the log.
- **Network cut** (`--sim-offline`: Notion address refuses connections) with the cache expired (`--ttl=0`) → `WARN cache STALE …`, `meta.stale=true`,
  and the week is still identical to the fixture. With no cache at all → `ERROR cache MISS … sem cópia` and exit 1 (the endpoint answers 502).
- **Rename** (`--sim-rename=X`: the code asks for a name that no longer exists, which is what Notion sees after a rename). Tried Legenda, Cliente
  (used in the filter) and ICS Token. Each one gives `ERROR … ESQUEMA: o banco <X> não tem mais uma propriedade que o painel usa … Rode
  tools/notion_schema_check.py` plus Notion's own message naming the property. With no cache → error, not an empty week. With a cache → the last copy is served, stale, with the ERROR logged.
- **429:** against a local fake Notion that answers 429 + `Retry-After: 2` once → `WARN notion 429: nova tentativa em 2s`, then 200 after 2.1 s.
- Timeouts: connect 5 s, total 10 s (curl). The log never contains the Notion token, tokens or PINs (grep: 0). Data-source ids are shortened in log lines.
- **Problem found and fixed:** the first version kept the cache in `public/api/_data`, and `npm run build` copied it into `dist/`. That cache includes
  the clients' tokens and PINs, so a deploy would have published them. The runtime data now lives next to `secrets.json`, outside the web root
  (see Decision log). Rebuilt: `dist/` has no `_data`, `.log` or cache file. Nothing had been deployed.
- `health.php` still OK. `check:contract` ✓ (fixtures regenerated after the sort change). `prepush_check.py` ✓ Limpo.

## Step 1.3 — Access: link + PIN + session
**Evidence:** 2026-12-08. `python tools/test_access.py` → **✓ Todos os testes de acesso passaram (36 checks)**, exit 0. It runs against the local PHP and live Notion,
and the "Teste" client was restored afterwards (PIN original = sim, Ativo = True).
- Files: `public/api/session.php`, `public/api/logout.php`, `public/api/lib/session.php` (cookie, PIN check, limit), `public/api/lib/http.php`
  (error bodies with the same texts as the fixtures, method and origin checks, 500/502 wrapper). New `hmac_key` (64 hex chars) generated straight into
  `private/secrets.json` and never printed. `secrets.example.json` has an empty `hmac_key`.
- Right PIN → 200, the Session has exactly the contract fields, cookie `HttpOnly; SameSite=Lax; path=/painel/; Max-Age=7776000` (90 days), plus `Secure`
  on the real domain (Host brunoedita.com.br). The response holds neither the Token nor the PIN. The decoded cookie has no PIN or Token either.
- Wrong PIN → 401 `triesLeft` 4. An unknown token → a **byte-identical** response. 5th wrong → 429 `bloqueado`, `Retry-After` ≈ 900 s, and then even the right PIN →
  429 with no cookie. Teste B (another token) still logs in. After the lock time (simulated by moving `lockedUntil` into the past) the right PIN works again.
- Tampering: 1 byte changed in the payload → 401 (and the cookie is cleared). 1 byte in the signature → 401. Teste B's cookie with its client id swapped to
  Teste's → 401. A correctly signed but expired cookie → 401. Teste B's own cookie → session "Teste B", never Teste. (Item isolation is checked in 1.4.)
- **PIN changed in Notion** (test changed Teste's PIN via the API): old cookie → 401, old PIN refused, new PIN accepted. PIN restored.
- **Ativo unticked** (via the API): existing cookie → 403 `acesso_suspenso` + cookie cleared. Login → identical to a wrong PIN. Re-ticked → login works.
- POST without `X-Painel` → 403. Origin `https://evil.example` → 403. Same origin → 200. Malformed PIN → 400. PUT → 405 with `Allow`. Logout → `{"ok":true}` + cookie cleared. GET logout → 405.
- The log contains no tokens, PINs or HMAC key. `prepush_check.py` now also blocks the HMAC key (tested with a planted copy → BLOQUEADO).
- "Within one cache cycle": the test clears the cache instead of waiting. The 60 s TTL itself was proven in 1.2.

## Step 1.4 — Read endpoints (week / month / item)
**Evidence:** 2026-12-08. `python tools/test_endpoints.py` → **✓ Todos os testes dos endpoints passaram (38 checks)**, exit 0, local PHP + live Notion.
- Files: `public/api/week.php`, `month.php`, `item.php`. `data.php` gained `painel_build_month` / `painel_build_item` (ported from the fixture generator) and date validation.
  `scripts/check-contract.mjs --dir=<folder>` now checks saved live responses too.
- **Golden match** (ids, meta and today ignored): weeks 2026-12-07 / 2026-06-08 / 2027-01-11, months 2026-12 / 2026-06 / 2027-01, **all 8 Teste items**, and Teste B's
  week are identical to `src/fixtures`. With no `start`/`ym`, the current week (Mon–Sun containing today) and month are used.
- **Sunday 23:30, real:** the test created a temporary Teste post in Notion at 13/12 23:30 (stored by Notion as 14/12 02:30 UTC). It shows in week 07–13, on day 13, as
  `2026-12-13T23:30:00-03:00`, and not in week 14–20.
- **No Cliente:** `item.php` with the exact id of "Ideia interna" → 404 for both Teste and Teste B. It is absent from every saved Teste response.
- **Isolation:** Teste → Teste B's post → 404, and the response is identical to a made-up id. Teste B → **each of the 8** Teste items → 404. Teste B's months have no Teste ids. No Teste response
  contains "Teste B".
- **Day rules:** "só o dia" → `allDay: true`, `start: "2026-12-12"`. "virada" 22:00–01:00 is listed on 11 and 12/12. Week recording → 180 min, 3 checklist lines, 2 posts.
- **Cross-client link, real:** the test linked Teste B's post to Teste's recording in Notion. Teste's recording still lists only its 2 posts, and Teste B's post shows `recording: null`.
- Errors: non-Monday / impossible date / junk `start`, month 13, junk `ym`, bad or missing `id` → 400 `parametro_invalido`. No cookie → 401 on all three. POST → 405 `Allow: GET`.
- **Contract:** the 22 saved live responses (session, weeks, months, items, errors) → `check-contract.mjs --dir` → ✓ batem com o contrato.
- **Notion restored:** temporary post moved to the trash, relation removed. `notion_schema_check.py --dados` → ✓ 0 diferenças (6 / 1 / 1 / 2). Teste B post Gravação = [],
  week recording = its 2 posts. `test_access.py` (36) ✓, `check:contract` ✓, `dump_week --compare` ✓, build OK, `prepush_check.py` ✓ Limpo.

## Step 1.5 — App shell, PIN screen, brand 🔒
**Evidence:** 2026-12-08
- Files: `src/App.jsx` (routes), `src/lib/{api,session,dates,whatsapp}.js(x)`, `src/pages/{Pin,Guards,Placeholders}.jsx`, `src/components/{Shell,Wordmark,Message,Splash}.jsx`.
  First version: week, month and detail pages were placeholders inside the shell (date range + item counts).
- **Bruno's review (1st round): "calendar has to look like a calendar."** → `src/pages/Calendar.jsx`. **Mês** = real month grid (Seg–Dom columns, grid lines, days outside the
  month greyed, today = red circle, tapped day = navy circle, navy dot = post, red dot = gravação, legend). Tapping a day lists its items below; ‹ › change month, with no limit.
  **Semana** = one calendar row Seg–Dom with the same dots + the week's items grouped by day; ‹ › change week. Item rows (`ItemRow.jsx`): time (or "A definir" / "22:00–…" across midnight),
  platform, title (2 lines), status chip. Recordings are navy cards with the address. Post / recording **detail** pages stay placeholders (step 1.6).
- **Bruno's review (2nd round): "Montserrat is the correct font"** + the brand logo image (lowercase "bruno / edita" in heavy Montserrat, round red dot). → All Anton and Trykker
  text replaced with Montserrat (headings 800 in normal case, small labels 600 uppercase). `Wordmark.jsx` redrawn as the logo: stacked "bruno / edita●" in Montserrat Black on
  the PIN, message and loading screens, and one line "brunoedita●" in the app header. The red asterisk (AsterMark) was removed. Anton and Trykker are no longer downloaded. 24 screenshots retaken.
- **Bruno's review (3rd round, calendar content, decided question by question):** day cells show up to 2 **time bars** ("18h", "14h30", "—", "…1h" for a recording continuing
  from the day before) + "+N". Bar colors: recording solid navy, post light navy, post "Para aprovar" red. Same bars in the week row. List cards get a left edge in the bar's color.
  All 5 status chips stay; the post status "Gravação" is shown as **"A gravar"** (chip) / "Aguardando gravação" (detail page, 1.6). Past and future look the same.
  Month: tapping a day opens a **bottom sheet** with its items (closes by tapping outside, "Fechar" or Esc); under the grid: legend + **"Neste mês"** list grouped by day.
  Week: tapping a day scrolls to it in the list. Empty calendar rows are compact. `npm run screens` → **26 screenshots** (adds "mês lista" and the sheet).
- OK Bruno — 2026-12-08
- PIN screen: 3×4 keypad (72 px keys), 4 dots, auto-submit on the 4th digit, shake + "PIN incorreto. Restam N tentativas", lockout "Muitas tentativas. Tente de novo em mm:ss"
  with a live countdown and the keypad disabled (it survives a reload). The keyboard works on a computer. "Esqueceu o PIN? Fale com o Bruno" opens WhatsApp.
- Other screens: "/" without a link → "Use o link que você recebeu" + "Pedir meu link" (WhatsApp). 404. "Acesso desativado". "Sem conexão" + retry.
- `npm run screens` (new, `scripts/screenshots.mjs`, playwright-core driving the installed Chrome, mock API) → **24 screenshots** (12 states × iPhone 390×844 + Android 412×915:
  sem link, PIN vazio / digitando / errado / bloqueado, semana, semana rolada, mês, mês com dia tocado, mês seguinte, post, 404)
  in `docs/screens/1.5/` (gitignored), opened for Bruno. The same run checks: expired session on "/" and on "/semana" → back to the client's OWN PIN screen (R1 groundwork).
- **Against the real local PHP + Notion** (Teste, first version): wrong PIN → "Restam 4 tentativas". Right PIN → `/semana` "Olá, Teste", "4 posts · 2 gravações". A reload keeps the session (cookie via the dev proxy).
  "Sair" → "Use o link…". `/semana` after that → no access. 6/6 ✓.
- `npm run build` OK. `npm audit` 0 vulnerabilities (after adding playwright-core as a dev dependency).

## Step 1.5a — Accounts with several brands + high volume 🔒
**Evidence:**
- **Notion** (Bruno OK 2026-12-08): Conta / Marcas / Cor added to Clientes; **Stories** + **Stories postados** (number) added to Posts.
  `tools/seed_teste_marcas.py` created Teste Loja, Teste Café (own Token/PIN/ICS), Teste C (no Conta), Teste B Filial (Conta = Teste B) and
  the heavy day 10/12: per brand 1 stories row (2 planned; 2/1/0 posted) + post + reel. The 18 old single-story pages went to the trash.
  A rerun creates 0 pages. `notion_schema_check.py --dados` → **✓ 0 diferenças** (Posts do Teste 9, Loja 3, Café 3, Teste C 1, B Filial 1).
- **Contract:** `Session.brands[]` {key, name, color} (login first, then brands by name; color from Cor or the first unused of 6),
  `brand` on every summary, `PostSummary.stories` {total, posted} | null. docs/API.md updated. `npm run fixtures` → 33 files.
  `npm run check:contract` → **✓ 33 fixtures**: per-file account isolation (no item/id/ICS token from outside the account), every `brand`
  in the account, distinct brand colors, posted ≤ total, 13 posts in the test week, stories rows 0/2 · 1/2 · 2/2 on 10/12 (all-day).
- **PHP:** `painel_account_brands()` + `painel_client_data()` merge the login's active brands (a page linked to two brands shows once);
  `painel_stories()` reads the two numbers. `dump_week.php --compare` = fixture.
- **`test_endpoints.py` → 51/51 ✓** against live Notion, incl.: Teste/Teste B/Teste Café brands + colors = fixtures; week/month/items =
  golden (brand compared by name); every item of the Teste account opens; Teste → Teste C / Teste B Filial → 404; Teste B → Filial → 200;
  Teste Café login → Teste/Loja items → 404; stories row = {2, 1}; "Stories postados" 5 of 2 → 2/2; empty "Stories" → null (normal post);
  live responses pass `check:contract --dir`. Notion restored.
- **`test_access.py` → 41/41 ✓**, new: Session.brands = Teste, Teste Café, Teste Loja; Teste Loja Ativo off → gone from brands and week,
  back on → its 3 items return. Notion restored (PIN, Ativo, Teste Loja Ativo).
- **UI** (`npm run screens 1.5a` → 40 shots, iPhone 390 + Android 412, in docs/screens/1.5a): brand chips (Todas + 3), day cell with per-brand
  lines (● count, red dot = para aprovar, navy square = gravação), lists grouped by brand with brand-colored left edges, stories row
  "No dia · 2 stories · ●○ · 1 de 2 postados / Postados ✓", filter Teste Loja → classic bars ("1/2" for stories), month + day sheet, and
  the Teste Café login (1 brand) → no chips, no brand lines. Chosen chip kept in localStorage.
- Mock: second login `MockLinkTokenTesteCafe0000000000` / PIN 1234.
- Windows: a folder watched by vite can't be deleted (stays "delete pending"). vite now ignores private/ tools/ docs/ src/fixtures/;
  tests empty folders instead of deleting them; build-fixtures overwrites in place. The stuck `private/data` was moved to
  `private/data_old_locked` (gitignored; delete it after a reboot).
- OK Bruno — 2026-12-08
- Pending: Bruno's look approval (last box).

## Step 1.6 — Week, month and detail screens 🔒
**Evidence:**
- Week, month, empty/loading states and the brand view were built and approved in 1.5 / 1.5a (the month shows time bars or
  per-brand lines instead of plain dots, as decided in the 1.5 look review).
- New `src/pages/Detail.jsx` (replaces the placeholder) + `src/lib/detail.js` (text rules):
  - **Post:** brand · platforms, title, status chip with the long label ("Aguardando gravação"), "Sexta, 11 de dezembro · 12:00"
    (or "horário a definir"), stories count for a stories row, **Legenda** = caption + hashtags with **Copiar** ("Copiado ✓"; fallback
    for browsers without clipboard access), "Ver vídeo" (Drive) / "Ver post" (published), and the recording it comes from.
  - **Recording:** status, when (same day "14:00–17:00"; across midnight "Sexta, 11 de dezembro, 22:00 → sábado, 12 de dezembro, 01:00";
    "dia todo"), duration ("3 h de gravação"), address + "Abrir no Google Maps", checklist "Para o dia", "Vira 2 posts".
  - **WhatsApp** button on both: `wa.me/5554996863991?text=Oi Bruno, sobre <título> (<dd/mm>): `.
  - "Voltar" goes back to where the client came from (week/month, same scroll), or to the week when the link was opened directly.
  - Unknown / other client's id → "Não encontrado" + "Ir para a semana". Loading = skeleton.
- `npm run test:detail` → **12/12 ✓** (duration 180/90/45, post with/without time, recording same day / across midnight / no end /
  all day, WhatsApp text, Maps URL).
- `npm run screens 1.6` → 54 shots (iPhone 390 + Android 412) in docs/screens/1.6, with automatic checks on both sizes: "Copiar" puts
  caption + hashtags on the clipboard, the WhatsApp link is exact, "Voltar" returns to the week.
- **Real local API** (npm run dev, Teste's real link + PIN from Notion, one-off script, secrets never printed): logged in, opened the
  week of 07/12 and **all 12 detail pages → 12/12 opened with real data, 0 page errors**.
- `check:contract` 33 ✓ · build ✓ · prepush clean.
- OK Bruno — 2026-12-08

## Step 1.7 — Calendar subscription (ICS)
**Evidence:**
- New `public/api/ics.php` + `lib/ics.php` (port of `buildIcs()`; golden = `src/fixtures/ics/teste.ics`). Plain-text 404 for unknown /
  malformed / empty token **and** inactive client (identical), 405 for other methods, 503 + Retry-After if Notion is down.
  Constant-time token compare. Account-wide (login + its brands); brand prefix in SUMMARY when the title lacks it.
  VTIMEZONE America/Sao_Paulo always present (an empty calendar stays valid RFC 5545).
- Test data: new fictitious all-day recording "Gravação na loja" (Teste Loja, 15–16/12) → `DTSTART;VALUE=DATE:20261215`,
  `DTEND;VALUE=DATE:20261217` (exclusive), `SUMMARY:Teste Loja · Gravação na loja`. Seed rerun creates 0; schema check 0 differences.
- `check:contract` → **34 ✓** (adds teste-cafe.ics; checks CRLF, 75-octet folding, VTIMEZONE, event count = account recordings, no
  post id/title, brand prefix, all-day exclusive end).
- **`test_endpoints.py` → 61/61 ✓** live, new section 5b: Teste ICS = fixture (ids/DTSTAMP ignored), text/calendar; no posts, no
  Teste B / Teste C; Teste Café login → its own (empty, valid) calendar; Teste B ICS has nothing of Teste's account; unknown / bad /
  empty token → identical `404 Not found`; POST → 405; Teste Café Ativo off → same 404; **an address edited in Notion
  ("Rua Editada; 789, Teste") shows up in the ICS with `;` and `,` escaped**. Notion restored.
- UI: `CalendarCard` at the end of "Semana": iPhone → one button `webcal://…`; Android → Google Agenda
  `calendar.google.com/calendar/render?cid=webcal%3A%2F%2F…`; computer → Apple/Outlook + Google + "Copiar link". Note says
  recordings only, and that Google can take hours. `npm run screens 1.7` → 56 shots; the button link is checked on both phones.
- **Online validator** (icalendar.org, v1.22, text input; its URL input is broken server-side: "Call to undefined function curl_exec()"):
  `teste.ics` → **"Success! No errors found"**, 3 events, 1 timezone; `teste-cafe.ics` (no events) → **"Success! No errors found"**,
  1 timezone. The PHP output equals these files (test_endpoints 5b), so the live feed is the same calendar.
- Real Apple / Google subscription → moved to step 1.9 (Decision log). Bruno OK — 2026-12-08 (commit, push, move).

## Step 1.8 — Installable app (PWA) + offline
**Evidence:**
- **Icons** (`npm run icons`, rendered from the logo with Chrome): icon-192/512 (any), maskable-512 (logo inside the 80 % safe zone),
  apple-touch-icon 180, favicon 32/16 ("b●").
- **Manifest:** name "brunoedita · painel", short "painel", id/scope `/painel/`, standalone, portrait, navy #01224D, lang pt-BR.
  Generic `manifest.webmanifest` has `start_url: "./"`; new `api/manifest.php?t=<link token>` (and the mock) serves the same with
  `start_url = /painel/c/<token>`. The app switches `<link rel="manifest">` to it on the PIN page, at login and on app start
  (saved link); logout switches back. index.html: manifest, favicons, apple-touch-icon, apple-mobile-web-app-* tags.
- **Service worker** (`public/sw.js`, built app only): app shell (index + this build's /assets + icons + Google fonts) cached on install;
  pages network-first → cached index offline; API reads (session/week/month/item) network-first 6 s → last good answer, marked
  `X-Painel-Offline` → red bar "Sem conexão · dados de hoje, 23:49 · Atualizar". Never cached: ics, health, manifest.php, POSTs.
  The API copy is deleted on login, on logout and on any 401/403 (shared phone: no other client's data).
- **Install help:** bar "Instale o painel no celular →" (phone browsers only, not inside the installed app, "×" hides it for good) →
  `/c/<token>?instalar=1`: iPhone = 3 steps (Compartilhar → Adicionar à Tela de Início → Adicionar, PIN once); Android = native
  "Instalar" button when Chrome offers it, else the ⋮ menu steps; computer = "Abra este link no celular". Installing FROM that page
  keeps the client's link on iPhone too (whose installed app has its own empty storage).
- **`npm run test:pwa` → 24/24 ✓** on the built app (vite preview + mock, Chrome, normal profile): manifest fields; service worker
  controls the page; **Chrome `Page.getInstallabilityErrors` → 0 errors**; Chrome reads the client's manifest with 0 errors and resolves
  start_url to `/painel/c/<token>`, one app id `/painel/`; **server stopped** → week, month and a seen detail open with the bar; an unseen
  detail shows the error (no endless loading); server back → bar gone; logout: 4 saved answers → 0; install bar + screen on iPhone and
  Android, "×" persists; installed app (standalone): 1st open asks the PIN of its own link, then straight to the week, no install bar.
- Real PHP: `manifest.php?t=AbcDEF123` → 200 `application/manifest+json`, start_url `../c/AbcDEF123`; bad token / POST → 404.
- **Conta page** (Bruno, 2026-12-08: the calendar card belongs in an account page): third tab "Conta" with the client's name and
  brands, the calendar subscription card (moved from the end of "Semana"), "Instalar o painel no celular", "Falar com o Bruno no
  WhatsApp" and "Sair deste celular" (moved from the header). The install bar is not shown on Conta. Screen: iphone-07d-conta.
- Regression: `npm run screens 1.8` 56 ✓ (all earlier checks), `check:contract` 34 ✓, `test:detail` ✓, prepush clean.
- Screens: docs/screens/1.8 → android-20-offline-semana, android-21-offline-detalhe, iphone/android-22-dica-instalar, -23-instalar;
  icons in public/icons.
- OK Bruno — 2026-12-09 (look approved, including the Conta page).
- Known limit: on iPhone, adding to the home screen from Safari's menu on any OTHER page (not via the hint) saves that page; if the
  session then is missing, the client sees "Use o link que você recebeu". The hint avoids this; real-device check in 1.10.

## Step 1.9 — Deploy tooling + first deploy
**Evidence:**
- **`tools/deploy_ftp.py`** (FTP + TLS, from portfolio-v3): absolute paths; every remote path goes through one guard that refuses
  anything outside `/www/painel/` and anything in `api/_data`. Its own manifest `/www/painel/painel_deploy_manifest.json` (blocked by
  `.htaccess`, 403). Order: `.htaccess` first, then api/assets/icons, `manifest.webmanifest`, `sw.js`, `index.html` last. Deletes only files
  it uploaded before and that left dist/, and only after a complete upload; a failed file stays out of the manifest and goes again next
  time. Stops if dist/ has secrets.json, a .log, `_data`, fixtures, mock data (`MockLinkToken`) or no index.html, or if `/www` is missing.
  `--simular` writes nothing (`--offline` = without connecting). Before a real upload it runs `notion_schema_check.py` and stops on any
  difference (R5). FTP password: `FTP_PASSWORD` (the launcher's field), or `private/ftp_password.txt` (gitignored), or typed; never printed.
- **Secrets:** `deploy_ftp.py --segredos` uploads `private/secrets.json` to `/painel_private/secrets.json` and creates `/painel_private/data`
  (0.2). Refuses extra keys (e.g. an FTP password), empty token/IDs or a short hmac_key; content never printed.
- **`tools/test_deploy.py` → 43/43 ✓** with a fake FTP in memory: path guards (`../`, absolute, `api/_data`, backslash); first deploy
  only under /www/painel, portfolio + `/painel_private` + server cache untouched; order; 2nd deploy sends nothing; new build sends 4,
  deletes the 2 old assets after the upload, keeps a file it never sent; mid-upload failure deletes nothing and retries; forbidden files
  stop it; secrets go only to /painel_private, never printed, bad files refused.
- **`tools/check_live.py`** (read-only HTTP): `--antes` saves a photo of the portfolio (`/`, `/work/melissa`, `/contact`: 200, 1223 bytes,
  same SPA index — taken 2026-12-09); after the deploy it checks the panel routes (reload stays in the panel, R2), manifest, sw, health
  (PHP 8, config found), 401 without login, 403 on `api/_data`, `api/lib`, the deploy manifest, no secrets on any guessable URL,
  http → 301 https, and the portfolio identical to the photo.
- **`launcher.py`**: new "4 · Publicar no site" section: FTP password field (only passed to the process), Simular (build + dry run),
  Publicar (build → portfolio photo → deploy → site check), Conferir site, Enviar segredos (asks first). Window opens (760×820).
- **Dry run** (`--simular --offline`, fresh build): 29 files, every one under `/www/painel/`; nothing deleted.
- 2026-12-09 recheck before the first deploy: fresh build → dry run again 29 files, all under `/www/painel/`, 0 deletes;
  `test_deploy.py` 43/43 ✓; `notion_schema_check.py` ✓ 0 diferenças. Bruno's OK given; he ran it himself from the launcher.
- **First deploy 2026-12-09** (Bruno, launcher: Enviar segredos + Publicar). `check_live.py` → **21 ok · 0 falhas** (his run, and
  rerun by Claude): `/painel/` + reloads on semana/mes/conta/c/<x> stay in the panel (R2); manifest, sw 200; health ok, PHP 8, secrets
  found; session 401 without login; `api/_data`, `api/lib`, `config.php`, deploy manifest → 403; no secrets on guessable URLs;
  http → 301 https; `/`, `/work/melissa`, `/contact` identical to the photo.
- **Live ICS** (pilot account, token never printed): `ics.php` → 200 `text/calendar; charset=utf-8`, 2 events (one per brand, 16/12 and
  17/12, brand prefix in SUMMARY), CRLF only, lines ≤ 75 octets, VTIMEZONE, UID + DTSTAMP on each event. Not sent to the
  online validator (real client data); same generator as the validated 1.7 files. Google Calendar subscription **works** (Bruno, 2026-12-09: the panel's Google button → "Adicionar agenda" → added, recordings shown).
  Apple Calendar moved to step 1.10 (no iPhone at hand; see Decision log).

## Step 2.0 — Notion schema for client actions 🔒
**Evidence:** 2026-12-09 (Bruno OK to change Notion). `notion_schema_check.py` SPEC extended (Posts: Aprovação, Comentário do cliente,
Respondido em · Sugestões: 8 properties; new type "created_time"). Before the change → 10 differences. Added through the API with the panel's
connection (empty columns only, no existing row changed). After → **✓ 0 diferenças**. Relations Sugestões.Cliente / Post gerado are one-way.
`docs/NOTION_SETUP.md` 2.2 + 2.4 updated, incl. how to turn a suggestion into a post (closes that 2.3 box early).
OK Bruno — 2026-12-09 ("go on")

## Step 2.1 — Safe write path (PHP → Notion)
**Evidence:** 2026-12-09
- New `public/api/lib/write.php`: `painel_write_begin` (POST, `X-Painel: 1`, **Origin required** and same-origin, session, rate
  limit, JSON body) → `painel_owned_page` (page read **live** from Notion, not the cache: right database, not in the trash, Cliente ∩ the
  login's brands) → `painel_valid_text` / `painel_valid_link` → `notion_update_page` / `notion_create_page` → `painel_write_done`
  (audit line + this account's posts/recordings/suggestions cache cleared). Rate limit 30 per hour per login, sliding window, file
  named by HMAC, counted before the write. `audit.log` (private folder): time, login id, action, item id, ok/recusada; never the text.
- New error codes `sem_permissao` 403, `entrada_invalida` 422 (+ `field`), `limite_acoes` 429 (+ `retryAfter`, `Retry-After`):
  `http.php`, docs/API.md, contract + fixtures (`check:contract` → **37 ✓**).
- **`python tools/test_write.py` → 54/54 ✓.** It runs the real PHP (built-in server, `tools/write_router.php`, never deployed) against a
  **fake Notion** inside the test, with fake clients and a temp private folder, so the real Notion is never touched. Checks: no cookie
  401; no `X-Painel` / no Origin / foreign Origin → 403; GET 405; empty body 400. Own post, a brand's post (Conta) and own recording →
  200 and the PATCH lands on the right page and property. Another client's post, no-Cliente, trashed, unknown id, another database,
  post sent as recording → **6 identical 403s**, and B → A's posts 403; none reaches Notion. Malformed id → 400 with no Notion call.
  10 bad inputs (empty, 501 chars, non-string, evil.com, instagram.com.evil.com, javascript:, user@, port, ftp, space) → 422, nothing
  written; 500 chars and 7 allowed links → 200, http → https. audit.log and painel.log hold no text, PIN or token. Write clears the
  account's cache (login + brand), keeps `clientes`. The 31st write in an hour → 429 + Retry-After, nothing sent; another login unaffected.
- Regression: build ✓ (dist has `lib/write.php`, no router/probe), `test_deploy.py` 43 ✓, `test:detail` ✓, php -l ✓, prepush clean.
  `test_access.py` / `test_endpoints.py` not run: they need the Teste data, removed on 2026-12-09 (Decision log).

## Step 2.2 — Post approvals
**Evidence:** 2026-12-09 (not deployed yet: the live site still runs the 1.9 build)
- **`public/api/approve.php`** (through `lib/write.php`): `{id, decision: aprovar|ajuste, comment}` → writes Posts "Aprovação"
  (Aprovado / Ajuste pedido), "Comentário do cliente", "Respondido em" (São Paulo time). **Never changes "Status"**. Already
  answered → `200 ja_respondido`, Status ≠ "Para aprovar" → `200 fora_de_aprovacao`, both with a PT-BR message and nothing written.
  The read side shows an answered post as `aprovado` / `ajuste_pedido` + `answer {comment, at}` on item.php. docs/API.md,
  contract + fixtures (`approve/`, a107 aprovado, a108 ajuste pedido) → `check:contract` **43 ✓**.
- **App** (`Detail.jsx`): on "Para aprovar" a "Sua aprovação" box with **Aprovar** / **Pedir ajuste**; both open a comment field
  and need a second tap (Confirmar aprovação / Enviar pedido); ajuste refuses an empty comment, counter from 900 characters,
  1000 max. After the answer: the server's message, chip "Aprovado por você ✓" / "Você pediu ajuste", "Sua resposta" with day,
  time and comment. Week/month chips "Aprovado ✓" / "Ajuste pedido"; red stays only for posts still waiting.
- **`python tools/test_approve.py` → 45/45 ✓** (real PHP, fake Notion that keeps full post pages and applies each PATCH; real
  Notion never touched): aprovar → exactly 1 PATCH on the right page, Status untouched, week.php right after shows `aprovado`
  (cache cleared, no 60 s wait), item.php shows the answer; 2nd answer / already Aprovado in Notion / Em produção → 200 with the
  message, 0 writes; ajuste with no / blank / 1001-char / non-text comment → 422 `field:text`, 0 writes; brand post (Conta) ok;
  day-only post ok; Bruno sets Pendente again → client can answer again (read live, not from cache); B → A's post and brand
  → 403, A → B's → 403; bad decision / id → 400; no session 401; no Origin 403; GET 405; audit.log has ids, no comment text.
- **`npm run test:approve-ui` → 24/24 ✓** (Chrome, mock API, iPhone size): who sees the buttons, focus, empty ajuste blocked
  with no request sent, Cancelar, 1001 chars blocked, ajuste and aprovar POST bodies, chips and "Sua resposta" update at once,
  week shows "Ajuste pedido", stale copy → "Este post já foi respondido." and the real answer, 429 → message and the button works
  again, offline → "Confira sua internet". Screenshots in `docs/screens/2.2/` (gitignored).
- Regression: `test_write.py` ✓, `test_deploy.py` 43 ✓, `test:detail` ✓ (+8 answer/counter checks), `npm run screens` 56 ✓,
  `test:pwa` ✓, build ✓ (dist has `approve.php`), php -l ✓, prepush clean.
- **Code review fixes (2026-12-09, after the 1.9–2.2 commit):** see the Decision log. `python tools/test_approve.py` → **51/51 ✓**
  (+6: Bruno moved the post → `fora_de_aprovacao` and item.php shows `agendado` at once; Notion still returning the old row
  after the write → week stays `aprovado`; Notion down right after the write → `200 ok` from the stale copy with the answer,
  week/item 200 stale; no copy at all → `200 ok, item null`, retry → `ja_respondido`). `python tools/test_write.py` → **69 ✓**
  (+ cache marked, not deleted; brand deactivated / moved to B → A gets 403 at once, B can write; backslash / `%5C` links
  → 422; id + newline → 400 on write and item.php; 400 emoji + 400 pasted control chars → 200, controls stripped; 17 KB → 422
  text; read/write race probe: a pre-write fetch isn't kept, a written row wins, Notion lag can't undo it).
  `python tools/test_deploy.py` → **68 ✓** (+ failed asset → index.html/sw.js/manifest not sent, old index stays, manifest keeps
  its old hash, next run sends them last; RETR retried after a drop doesn't append; CNAME must be `*.kinghost.net`; wrong
  certificate → stops before the password; missing intermediate → fetched, then verified). Real TLS handshake to KingHost
  verified (no login). `check:contract` 43 ✓, fixtures unchanged, php -l ✓.
- **Not checked yet:** a real answer on the live site against the real Notion. It needs a deploy (FTP OK) and a post of the
  pilot account in "Para aprovar" (real client data), so it waits for Bruno's OK.

## Step 2.3 — Suggestions
**Evidence:** 2026-12-09 (not deployed yet: the live site still runs the 1.9 build)
- **`public/api/suggestions.php`** (through `lib/write.php`): `GET` = every brand's suggestions, newest first; `POST {brand?, type,
  link?, note?}` → `POST /pages` in Sugestões: Título (made by the panel: the note's 1st line, ≤ 80 characters, or "Link do
  Instagram" / "Link do TikTok" / …), Cliente = the brand (default the login; another brand checked **live**: Ativo + Conta),
  Tipo, Status = Recebida, Link / Nota only when given. Link or note required; note ≤ 1000; links = the 2.1 allow-list. The new
  page goes straight into the account's cache (`painel_cache_sync_suggestion`, same idea as the 2.2 review), so the list shows
  it even while Notion's queries lag. "Post gerado" is shown only when it is a dated post of the same account.
  `lib/data.php`: Sugestões loader (60 s cache `sugestoes_<brand>`, the key 2.1 already expired), codes for Tipo / Status.
  docs/API.md (`Suggestion` + both endpoints), contract + fixtures (`suggestions.json`, `teste-b/suggestions.json`,
  `suggestions/`) → `check:contract` **47 ✓** (no existing fixture changed). Mock API answers both.
- **App:** new 4th tab **Sugestões** (Semana · Mês · Sugestões · Conta) → `/sugestoes` "Minhas sugestões": "+ Nova sugestão"
  opens the form (brand chips only for accounts with several brands, type chips, link, idea with a counter from 900);
  instant checks with the server's messages; "instagram.com/…" pasted without https gets it. Cards: type, status chip (navy/grey:
  red stays "needs your attention"), title, the rest of the note without repeating the title, "Abrir no Instagram →", brand +
  "Enviada em 08/12", and "Virou este post · 11/12" with the post. Offline: the last list is shown (service worker).
- **`python tools/test_suggest.py` → 61/61 ✓** (real PHP, fake Notion that creates pages and answers with the whole page; real
  Notion never touched): list order, UTC → São Paulo, codes, Post gerado (own dated post → shown; other client's → null);
  B never sees A's; link-only / idea-only / brand A2 → exactly 1 `POST /pages` with the right parent and properties, Status
  Recebida, no empty Nota; list right after shows it (no 60 s wait); http → https; 1000 emoji ok; titles (1st line, cut + …).
  Inactive brand, login B, B's brand, unknown id → **4 identical 403s**, malformed brand 400, 12 bad inputs → 400/422 with the
  right `field`, none reaches Notion; no session 401, no Origin / no X-Painel 403, PUT 405. Notion lag after creating → still
  listed; Bruno sets "Vai virar post" + Post gerado → shown after the cache; unknown Tipo → `type: null`; Notion down on create
  → 502 and nothing listed. audit.log: ids only. The PHP answers pass `check-contract --dir`.
- **`npm run test:suggest-ui` → 35/35 ✓** (Chrome, mock API, iPhone 390 px + Android 360 px): 4 tab labels fit at both widths;
  6 cards, nothing of Teste B; statuses; linked post opens its detail; no-type / no-content / other-site link / 1001 characters
  blocked with no request sent; Cancelar; send for Teste Loja (POST body checked, link got https), new card first, no duplicate;
  429 / offline / server 422 keep the text and show the message; one-brand login: no brand chips, POST without `brand`, empty
  list text. Screenshots in `docs/screens/2.3/` (gitignored).
- `npm run test:detail` ✓ (+31: link rules, title rule = the PHP's, card text, "Enviada em"). `npm run test:pwa` ✓ (+1:
  "Minhas sugestões" opens offline with the banner).
- Regression: `test_write.py` 69 ✓, `test_approve.py` 51 ✓ (write_done now takes the database), `test_deploy.py` 68 ✓,
  `test:approve-ui` ✓, `npm run screens` 56 ✓, build ✓ (dist has `suggestions.php`), php -l ✓.
- **Not checked yet:** a real suggestion on the live site into the real Notion. It needs a deploy (FTP OK) and writes a page for
  the pilot account (real client data), so it waits for Bruno's OK, like 2.2.

## Step 2.4 — Recording requests
**Evidence:** 2026-12-09 (not deployed yet: the live site still runs the 1.9 build; real Notion never touched)
- **`public/api/reschedule.php`** (`POST {id, reason, options}`, through `lib/write.php`): ownership read live; only a
  "Confirmada" / "A confirmar" recording that hasn't started → `PATCH` Status = Pedido de remarcação + "Pedido do cliente"
  ("Remarcação pedida pelo cliente em …", current date, reason, the dates with manhã / tarde / noite / qualquer horário).
  **Data is never sent.** Already asked → `ja_pedido`; started / no date / other status → `nao_remarcavel`: 200, nothing
  written, both audited. **`public/api/requests.php`**: `GET` = the account's recordings in "Pedido de remarcação" or
  "Solicitada pelo cliente" (dated first, soonest first; then undated, newest first); `POST {brand?, note, options}` →
  `POST /pages` in Gravações: Título "Pedido de gravação · sex 18/12 (tarde) ou seg 21/12", Cliente, Status Solicitada pelo
  cliente, Pedido do cliente, **no Data** (so it is not in week / month / item / ICS until Bruno confirms).
  `lib/requests.php`: 1–3 options, real days from today (São Paulo) to +366, repeats once, period codes; texts ≤ 1000.
  `lib/write.php`: `painel_brand_param` / `painel_require_brand` (shared with suggestions), one generic cache sync
  (`painel_cache_sync_rows`) for posts / suggestions / recordings. "Pedido do cliente" is never sent to the app.
- **Contract:** `RecordingRequest`, `requests` / `request` / `reschedule` schemas, `field: "date"`. Fixtures **57 ✓** (+10:
  `requests.json`, `teste-b/requests.json`, `requests/`, `reschedule/`, `week/2026-12-14.json`, item c103). Two existing fixtures
  changed on purpose: `month/2026-12.json` and `ics/teste.ics` gain the new test recording "Teste: estúdio" (17/12,
  Pedido de remarcação). Mock API answers all three. `docs/API.md` (objects, *Date options*, 3 endpoints),
  `docs/NOTION_SETUP.md` (how Bruno answers each kind of request).
- **App:** recording detail → "Precisa mudar a data?" → **Pedir remarcação** (reason + 1–3 dates: the phone's date picker,
  weekday shown under it, Qualquer horário / Manhã / Tarde / Noite, "+ Outra data", Remover). After sending: notice +
  "Aguardando confirmação" box; same date shown; button gone. Hidden once the recording started (same rule as the server).
  **Semana** (this week only): "Aguardando confirmação · N" (brand chip filters it too; a dated request opens its recording)
  and "Quer gravar algo? → Sugerir uma gravação" at the end → **/gravacao/nova** (brand chips for several brands, what to
  record, dates) → "Pedido enviado" screen. Neutral colors only; the "Remarcação pedida" chip is no longer red.
  Offline: the pending list comes from the service worker like the week.
- **`python tools/test_requests.py` → 87/87 ✓** (real PHP, fake Notion; dates relative to the real today): list order + isolation;
  reschedule = exactly 1 PATCH with only Status + Pedido do cliente (Data untouched, text checked line by line), week /
  item / pending list updated at once; ja_pedido / nao_remarcavel (passed, undated, no status) write nothing; all-day text
  "(dia todo)"; Bruno confirms a new date → leaves the list, can be asked again; A→B, B→A, unknown, post id → identical 403;
  13 bad inputs → 422 with the right `field`; today and +366 accepted; new request = 1 `POST /pages`, right parent and
  properties, no Data, title with weekdays, listed after the dated ones, not in week / item (404) / ICS; brand A2 ok,
  inactive / other / unknown brand 403; Notion lag and Notion down handled; no session 401, no Origin 403, GET / DELETE 405;
  audit.log ids only. Real PHP answers pass `check-contract --dir`.
- **`npm run test:requests-ui` → 45/45 ✓** (Chrome, mock API, clock fixed at 2026-12-08 10:05; 390 px + 320 px): pending card
  content / order / no red / filter / only this week; c103 shows "Aguardando confirmação" and no button; reschedule form:
  focus, empty reason, no date, min/max, weekday label, 3-option cap, POST body (repeat sent once), result screen;
  /gravacao/nova: brand choice, past date refused in the app, server 422 (date) and 429 shown in place, POST body, sent
  screen, back on Semana in the right order; a recording in progress has no button; one-brand login at 320 px: no brand
  chips, POST without `brand`, period null. Screenshots in `docs/screens/2.4/` (gitignored).
- `npm run test:detail` **81 ✓** (+30: today in São Paulo, can-reschedule rule incl. all-day, form checks, options sent,
  server error mapping, texts, the title rule shared with the PHP). `npm run test:pwa` ✓ (+1: pending list offline).
- **Self-review fixes** (see Decision log): stale copy after an expired write reported `1970` (now the real read time; new
  check fails on the old code); buttons breaking onto 2 lines at 360 / 320 px in 2.2 / 2.3 / 2.4 → new
  **`npm run test:labels` 35 ✓** (7 screens × 412 / 390 / 375 / 360 / 320 px; fails on the old 2.3 form).
- Regression: `test_write.py` 69 ✓, `test_approve.py` 51 ✓, `test_suggest.py` 61 ✓, `test_deploy.py` 68 ✓,
  `test:approve-ui` 24 ✓, `test:suggest-ui` 35 ✓, `npm run screens` 56 ✓, build ✓, php -l ✓, prepush ✓.
- **Real Notion, 2026-12-09** (Bruno's OK: "go on"), on fictitious data only, then removed again:
  `python tools/seed_teste.py` (new: builds every Teste record from `scripts/fixtures-data.mjs`) → 40 pages; a 2nd run creates 0.
  **`test_access.py` 42 ✓** · **`test_endpoints.py` 66 ✓** (weeks incl. 2026-12-14, months, all items, ICS, `requests.php` for
  Teste and Teste B = fixtures; contract on 42 real responses ✓) · new **`tools/test_live_writes.py` 33 ✓**: approve (Notion
  "Aprovação" / "Respondido em" / comment written, Status kept, 2nd answer = `ja_respondido`), suggestion (page created with the
  right Cliente, Tipo, Status, Nota, Título; brand = Teste Loja), recording request (Gravação with **empty Data**, Status
  "Solicitada pelo cliente", listed by `requests.php`, not openable in `item.php`), reschedule (Status changes, **Data
  identical**, 2nd = `ja_pedido`), Teste B → Teste's post / brand / recording = 403, audit.log has no client text, real
  responses match the contract. Then `seed_teste.py --remover` → 43 pages to the trash and the 4 databases hold **exactly the
  same page ids as before** (3 / 0 / 1 / 0: only the pilot's real data).
- **Not checked yet:** the live site (needs the deploy: the FTP password isn't stored on this computer).

## Step 2.6 — Duplicate-send guard on client forms (idempotency key)
**Evidence (2026-12-21, local):**
- Server (`lib/write.php`): `painel_send_key` (optional body `key`, 16–64 `A–Z a–z 0–9 _ -`, else 400; stored as
  HMAC(login | action | key)), `painel_send_claim` / `_done` / `_release` / `_page` on `data/envios.json` (store.php from
  2.7, not critical; 7 days; only hash + page id + time). A repeat creates nothing, sends no alert / push to Bruno, and
  answers the same message with the page read back from Notion (null if that read fails). A first send still running is
  waited for up to 8 s, then 502. Notion refused the first send → claim dropped, the repeat creates. `suggestions.php`,
  `requests.php`: one answer function for first send and repeat. No key (older app) → unchanged.
- App: `newSendKey()` in `src/lib/api.js` (32 hex); one key per opened form (`Sugestoes.jsx` form, `PedirGravacao.jsx`).
  Mock (`scripts/mock-api.mjs`) follows the same rule. Contract: *Send key* section in `docs/API.md`.
- `python tools/test_suggest.py`: all ✓, new: same key twice → 1 page, same message + same item (read back); list shows it
  once; `envios.json` has no text and no raw key; new key → new page; no key → works; 4 malformed keys → 400, nothing
  created; Notion down on the 1st send → 502, repeat creates it; **repeat handled by a 2nd PHP server WHILE the 1st send
  was still running** (fake Notion slowed to 3 s) → waited 2.5 s, both 200, 1 page, same item.
- `python tools/test_requests.py`: all ✓, new: same key twice → 1 recording + same item; new key → new; malformed → 400.
- `npm run test:suggest-ui`: ✓, new: the 4 tries of one open form (429, no internet, 422, sent) carry the SAME key; a new
  form gets a new key. `npm run test:requests-ui`: ✓, new: 3 tries of one request carry the same key; reschedule sends
  none (it already refuses a repeat). `npm run check:contract`: 71 fixtures ✓.
- Also green after the change: test_write, test_approve, test_admin, test_avisos, test_notify, test_store, test_deploy.
- `prepush_check.py`: ✓ Limpo (the 4 older ROADMAP lines with pilot names were replaced, 2026-12-21).
- **Deployed 2026-12-21** by Bruno with the launcher (Publicar: build → deploy → live check). `check_live.py` after: 28 ok · 0 falhas (API 401/405/404 as expected, blocked paths 403, portfolio unchanged). Live bundle = local build (`index-MM7_UqLW.js`); `api/lib/store.php` and `api/lib/write.php` → 403 (not readable). This upload also carried the other uncommitted work in the folder (3.6–3.9, `avisos.php`, `board.php`): both answer 401 without login.

## Step 2.7 — Safe writes for the panel's data files
**Evidence (2026-12-21, local):**
- New `public/api/lib/store.php`: `painel_file_write` (temporary file + rename), `painel_json_read`, `painel_json_update`
  (lock in `data/locks/<sha1>.lock`; written only if changed). Missing or 0-byte file = not there yet. Damaged critical
  file → `.ruim` copy, log, ONE e-mail (`dado_danificado`), `PainelDadoDanificado` thrown. Not critical → rebuilt.
- Moved onto it: `jobs` (sent.json, critical), `avisos` (eventos.json, critical), `webpush` (push lists, critical),
  `webhook` (webhook.json critical, webhook_pages.json not), `gcal` (state critical, token not), `cache` (not),
  `session` + `admin` (login counters, not), `write` (30/h counter, not), `mail` (outbox files), `cron` (cron_last.json).
  No `ftruncate` left in `public/api`. All PHP files pass `php -l`.
- `python tools/test_store.py` (new; 4 PHP servers on one temp folder, fake secrets, alert e-mail to a closed port):
  **24/24 ✓**. Half-written `.tmp` left by a "killed" write → reads and the next write unaffected; failing write →
  error, nothing half-made; 0-byte file → works; damaged `sent.json` → 500, file kept, `.ruim` copy, exactly 1 alert
  (2nd failure: still 1), keys stop too, works again after the fix; damaged `eventos.json` / push list → stop; damaged
  cache → re-read and rewritten; 40 parallel writes + 45 reads → 40/40 keys kept, 0 broken reads.
- Existing suites: test_admin, test_approve, test_avisos, test_deploy, test_fase3_setup, test_gcal, test_notify,
  test_requests, test_suggest, test_webhook, test_write, test_assistente → all ✓. (First run: test_approve / suggest /
  requests broke because the tests list every file in `cache/`, and the first version put `.lock` files there → locks
  moved to `data/locks/`, then green.)
- `test_push`: 53 ✓, 2 ✗ — **identical on a copy of the code from before 2.7** (same 53 / same 2), so not caused by it.
  See Decision log (found issues).
- `test_access`, `test_endpoints`: not run against code — they read the REAL Notion first and stop at
  `KeyError: 'Teste'` in the Python setup (no PHP reached). Left alone (no real-Notion runs without Bruno).
- **Deployed 2026-12-21** by Bruno with the launcher (Publicar: build → deploy → live check). `check_live.py` after: 28 ok · 0 falhas (API 401/405/404 as expected, blocked paths 403, portfolio unchanged). Live bundle = local build (`index-MM7_UqLW.js`); `api/lib/store.php` and `api/lib/write.php` → 403 (not readable). This upload also carried the other uncommitted work in the folder (3.6–3.9, `avisos.php`, `board.php`): both answer 401 without login.

## Step 5.0 — Research + plan 🔒
**Evidence (2026-12-16):**
- Voice mode: all plans incl. Pro, iOS + Android; languages other than English are **beta** (Portuguese not listed by name);
  spoken language set in Settings → Capabilities → Voice; connected tools "work the same way in voice mode as in text chat";
  counts toward the plan's limits. No mention of photos inside voice mode. (support.claude.com article 11101966)
- Connectors: available on Claude Mobile (iOS **and Android**); a service connected on the web is available on the phone;
  adding connectors from the phone is beta. Notion's connector acts with **Bruno's full Notion permissions** (whole
  workspace, cannot be limited to one page), unlike the panel's own connection. (support.claude.com 11176164,
  notion.com/help/notion-mcp)
- Per-tool "Always allow / Always ask / Blocked" is an Owner control on Team/Enterprise; for a Pro user only "ask before
  each use" is described → checked on the real settings screen in 5.1.
- Projects: on all plans, with instructions + knowledge (support.claude.com 9519177); a newer Projects version is rolling
  out → which one Bruno's account has is checked in 5.1.
- Claude Code cloud sessions: included in Pro, usable from the Claude mobile app's Code tab; repo must be on GitHub (Claude
  GitHub App); "Cloud sessions … run behind an HTTP/HTTPS network proxy"; env variables are readable by anyone using the
  environment; keys go in "network secrets", which the proxy attaches to **HTTP requests** for listed hosts.
  (code.claude.com/docs/en/claude-code-on-the-web, /cloud-environments) → FTP from the cloud is very likely blocked; 5.7 tests it.
- Privacy: consumer plans (Pro) have "Help improve Claude" in Settings → Privacy; on = chats may train models and are kept up
  to 5 years; off = about 30 days. Claude Code on a Pro account follows the same toggle. (third-party summaries; checked on
  Bruno's own screen in 5.1)
- Cost: all of this is inside Pro. Voice, photos and connector calls use the normal 5-hour / weekly limits.
- Bruno chose setup A (Claude app + Notion connector + Project) and overview (a) (Notion views), as recommended.
- OK Bruno — 2026-12-16

## Step 5.1 — Claude + Notion account setup on the phone 🔒
**Evidence:**
- 2026-12-16, Bruno: app updated, **Help improve Claude OFF**. Voice language: "português ou inglês, tanto faz" → set to
  Português (commands and client names are in PT; open until Bruno confirms it is set).
- 2026-12-16, Claude (read-only, same claude.ai account): the Notion connector finds "Painel de Clientes" and the Clientes /
  Posts / Gravações databases with ids starting `4308ef00-93cd` = the **right workspace** (Decision log 2026-12-08), not the
  empty second one.
- 2026-12-16, Bruno: **Memory OFF**. Notion connector **has a per-tool list** on his Pro account (Connectors → Notion).
  **Projects** is in the side menu.
- 2026-12-16, Bruno: delete / trash / move tools of the Notion connector set to **Block** (or "Always ask" where Block
  isn't offered): "A ok". Read-only question from the phone, new chat, "quantas gravações tem esta semana no Notion?" →
  **answered**.
- Projects: present in the side menu. Which version (classic or the new beta) shows when Bruno creates it in 5.2; the
  instructions + one file work in both.
- Voice language: Bruno has no preference; Português recommended for PT commands and names.
- OK Bruno — 2026-12-16

## Step 6.0 — Phase 6 decisions + Notion schema for the pipeline 🔒
**Evidence (2026-12-21, partial):**
- Schema check (`tools/notion_schema_check.py`): Posts.Status + 7 options (Ideia, Planejado, Aprovado, Medido, Atrasado,
  Bloqueado, Travou), Posts.Formato (Reel / Meme / Feed / Story), Posts.Instagram ID (text, copy only), new database
  Datas especiais (Nome · Data · Tipo: Feriado / Data comemorativa · Marcas → Clientes · Ideia). No Pausado, no
  Aprovado sobre (data-owner split). Phase 6 items missing in Notion = **warning**, so Publicar keeps working; `--fase6`
  makes them errors. An older property missing is still an error.
- Live Notion, read-only: `✓ 0 diferenças`, 10 warnings `[Fase 6]` (1 database + 7 options + 2 properties), rc 0.
- Guide: `assistente_guia.py` notes for the new items, marked **(Fase 6)** = may be missing, don't create;
  `docs/ASSISTENTE_ESQUEMA.md` regenerated. `test_assistente.py`: 126 ok, incl. a fake Notion: today → 0 errors +
  10 Phase 6 warnings; `--fase6` → 10 errors; with Phase 6 created → 0 / 0; an older property missing → error.
- SQLite check in `api/health.php`, tested locally: without the driver → `{"ok":false,"driver":false}`, second visit
  writes nothing; with `pdo_sqlite` → `{"ok":true,"versao":"3.54.1"}` (create, transaction, unique key refuses a
  duplicate, read back), the test database deleted. **KingHost result (2026-12-21, after Bruno's Publicar): `{"ok":true,"driver":true,"versao":"3.26.0"}`** → the panel's own store is ONE SQLite file.
- `test_deploy` 86 ok, `test_write`, `test_store` green; `prepush_check` clean.
- **Notion changed (Bruno: "OK", 2026-12-21)** through the panel's own connection, structure only: dry run first
  (Status kept its 5 options with their ids, +7; +Formato; +Instagram ID; new database Datas especiais inside
  Painel de Clientes, Marcas → Clientes). Then `notion_schema_check.py --fase6 --salvar` → **✓ 0 diferenças** (the first
  run right after creating missed the new database: Notion's search needed ~20 s), IDs saved in `private/secrets.json`.
- Until 6.2–6.4 map them, a post with a client and one of the new statuses still shows in the client's panel, **with no
  status label** (same as an empty Status today). Use them only on posts without Cliente, or wait.
- Integration later: `docs/N8N.md` (how n8n would connect: Notion, a keyed panel API, signed events out).

## Step 6.1 — Old dashboard review (videoprospect-desktop) 🔒
**Evidence (2026-12-21, read-only):** `videoprospect-desktop` = a PySide6 desktop **sales/prospecting CRM** (15 screens in
the sidebar), sharing a Prisma SQLite file with a Next.js twin; services: Google Maps + DuckDuckGo + Playwright/Firecrawl
scraping, BrasilAPI (CNPJ), Instagram follower scrape, Gmail/KingHost SMTP, WhatsApp via n8n + Evolution API (Docker on
the PC), `claude` CLI for AI. Read: CLAUDE.md, file tree, every page's docstring and labels, the job queue worker, the
coach agent. Not opened: `.env`, `.secrets.local`, the databases. Nothing run.

| # | Feature (old screen) | What it does | Proposal | Joins |
|---|---|---|---|---|
| 1 | Dashboard "Hoje" + KPI cards | Today: replies, follow-ups due, meetings; each card opens the filtered list | **Adapt** | 6.3 Hoje + Precisa de ti (cards that open their list) |
| 2 | Kanban board (Funil) | Drag cards between columns, right-click to move | **Adapt**: pieces by Status (Ideia → Publicado), per brand | 6.2 shell / 6.3 |
| 3 | Cronograma | Month calendar coloured by type (PPM, Reperage, Filmagem, Pós, Entrega, Reunião), project timeline, progress bar | **Adapt**: types = gravação, publicação, entrega, data especial; progress per brand | 6.5 calendar, 6.10 weekly review |
| 4 | Folha de Serviço | Team, casting, storyboard cards with image, shot list (rodagem) | **Later** (own step after Phase 6): a recording's shooting plan | — |
| 5 | Coach chat | `claude` CLI chat, model choice, web search, proposes "learnings" that Bruno approves before saving | **Adapt the pattern**: PC agent tasks run on the `claude` CLI; any learning is proposed and saved only with Bruno's OK | 6.7 worker, 6.11 meme research |
| 6 | Export PDF (branded) | Quote PDF with navy bands + signal red | **Adapt**: monthly client report; Montserrat only (the old one uses Anton) | 6.9 metrics |
| 7 | Templates (+ AI) | Message templates per channel/stage, AI drafts | **Drop** (sales outreach) | — |
| 8 | Empresas, Prospecção, Eventos, Funil, Follow-ups, Clientes (ativos/prospectos) | Lead scraping, enrichment, outreach, sales funnel | **Drop**: stays in VideoProspect | — |
| 9 | Financeiro, Dashboard financeiro, Orçamentos, Pacotes | Receivable/payable, yearly cash view, quote editor, service packages | **Drop for Phase 6** (a finance phase later if wanted) | — |
| 10 | Fornecedores | Supplier list with favourites | **Drop** | — |
| 11 | Configurações: WhatsApp connect | Evolution API gateway in Docker on the PC | **Drop** (the panel uses push; needs the PC + Docker running) | — |
| 12 | Instagram follower scrape | Follower count by scraping | **Drop**: 6.9 uses the official Instagram API | — |

**Lessons for the plan (not features):** the old job queue marks a job "running" with no deadline, so a crash leaves it
stuck forever: 6.6's lease + janitor already prevents that. Two apps writing one SQLite file worked only because one
person used one at a time: the panel keeps ONE writer (Decision log, n8n). Its rule "ask before acting, don't offer
unrequested work" matches this project's.
**Bruno's marks (2026-12-21):**
- **Adapt:** Dashboard → admin only (6.3 KPI cards). Kanban → improve the Andamento board we already have (6.2).
  Cronograma → with Notion data, full screen when needed and on the phone (6.5).
- **Not taken:** Folha de Serviço (not needed at all, no later step either: "won't be needed"), Coach chat, Branded PDF (needed later for analytics: noted in 6.9 as its own later
  step), Prospecção (and the other sales screens), Financeiro, Fornecedores, Instagram follower scraping.
- **WhatsApp connect:** not in the panel; Bruno is building it separately (another project, on the PC "Desktop-toja3mm").
- Templates (row 7) was not mentioned: stays dropped as proposed.

## Step 6.2 — Admin panel shell: desktop + phone, "Ver como cliente" 🔒
**Evidence:** (2026-12-21, test data only; nothing uploaded)
- **Built:** `src/pages/AdminShell.jsx` (frame: side menu ≥ 1024 px; phone tabs Hoje · Precisa · Quadro · Calendário +
  "Mais" with the rest and Sair), `src/pages/AdminPages.jsx` (Hoje placeholder with the pedidos count, Quadro, Clientes,
  Ver como cliente, placeholders "Em construção · etapa 6.x"), `src/pages/Admin.jsx` → the "Precisa de ti" page (the
  old Pedidos; its date options are now two-line rows: date / period). Routes `/admin`, `/admin/precisa|quadro|calendario|
  revisao|planejamento|desempenho|tarefas|clientes`, `/admin/ver/:id`. Server: `admin.php ?view=clientes|quadro`, POST
  `status`; `api/ver.php`; view-as hook in `painel_require_session`; `.htaccess` `X-Frame-Options: SAMEORIGIN`.
- **Quadro:** 13 columns (the 12 Notion Status + "Sem status"), empty ones hidden behind "Mostrar colunas vazias";
  brand chips; Publicado = last 30 days. Status change by dragging (desktop) or "Mudar status…" (any screen) → always a
  confirm dialog "Mudar o status no Notion?" → 1 PATCH. On the phone: one column at a time with status chips.
- **`npm run test:admin-shell`** (new, ✓ tudo certo): 1440 menu + every section opens; brand filter; menu → dialog,
  Cancelar → nothing sent; drag → same dialog → POST `status` with id + status, card moves; "Ver como cliente": the
  client's app in a frame, **all 8 of its calls go through ver.php as GET**, approving a post inside it → **no POST
  leaves the browser**; 360 + 320 px: tabs, "Mais", every section, the dialog, no sideways scroll; client session →
  all 6 admin routes show "Entre pelo seu link", and its cookie gets 401 on ver.php, the board, Clientes and the status
  POST; `?ver=` outside a frame is ignored. Labels: the `test:labels` rule (one line, not cut) runs inside this test on
  every admin screen at 1440 / 360 / 320 (count badges and the two-line date rows excluded by design); `test:labels`
  itself (client screens) ✓ at 412–320 px.
- **`tools/test_admin.py`** (real PHP + fake Notion, ✓): Clientes = login accounts + brands, no token/PIN/code in the
  answer; quadro 13 columns; status: bad value 400 / a recording's id 404 / client cookie 401 / no Origin 403 — none
  writes; right one → exactly 1 PATCH, Status = Publicado, board shows it. ver.php: same answer as the client's own
  board.php, `no-store`; ep=session/item work; as Login B, A's post → 404; ep admin / `../admin` / push → 400; a brand
  without its own login, unknown id → 404; client cookie / no cookie → 401; POST (suggestions, requests, session) → 405;
  **0 Notion writes** through ver.php; 8 real answers match the contract.
- **Whole suite:** write, approve, suggest, requests, avisos, notify, gcal, webhook, store, login_code ✓; assistente
  128 ok; deploy 86 ok; fase3_setup ✓; push: only the 2 old failures (Decision log 2026-12-21). UI: pwa, detail,
  labels, approve, suggest, requests, push, admin-ui (adapted to the new frame), avisos, code, admin-shell ✓;
  `check:contract` 75 ✓; `vite build` ✓.
- Screenshots: `docs/screens/6.2/` (gitignored): 1440 hoje / quadro / clientes / ver-como; 360 hoje / precisa / quadro /
  quadro-dialogo / quadro-lista / clientes / ver-como.
- **Bruno's review of the preview:** "too much space" + the "Mudar status" select → cards made tighter (brand · title ·
  date + a small ⇅ button on one row) and the select replaced by a list of the 12 statuses (sheet on the phone, box on
  the computer), still followed by the confirm dialog. `test:admin-shell` re-run ✓ (list has 12 statuses; labels fit
  at 360 / 320).
- OK Bruno — 2026-12-21 ("go on", after the local preview). Not online yet: goes up with the next Publicar, with Bruno's OK.

## Step 6.3 — Hoje + Precisa de ti
**Evidence:** (2026-12-21, test data only; nothing uploaded)
- **Server:** `admin.php ?view=hoje` (`admin_hoje()`): today's posts and recordings of every active account (by time),
  tasks (empty until 6.6), KPI cards = the board's Para aprovar · Em produção · Agendado · Atrasado columns, the
  Precisa de ti rows (`needs`: saude, travou, conflito = two recordings overlapping in the next 30 days, atrasado,
  bloqueado, ajuste = client asked for changes, pedido = each open client request), banner `{posts, todo}` with
  todo = needs + tasks. New `lib/saude.php`: 5 checks from files only — cron (`cron_last.json`, red > 10 min / failed /
  never), pc (`data/saude/pc.json`, red > 30 min), tarefas (`data/saude/tarefas.json`, red = anything Travou, one row
  per task), notion (today's 5xx / network failures in `painel.log`, red ≥ 3), instagram (`data/saude/instagram.json`,
  red < 7 days). A file that doesn't exist yet = "desligado" (grey), never red: steps 6.6 / 6.7 / 6.8 write them.
  New cron job `saude` (every minute): ONE push "Painel: N coisas precisam de você" → /painel/admin/precisa when
  something NEW turns red; nothing while it stays red; red again after going green → a new push.
- **App:** Hoje = banner "Hoje: N publicações · N coisas para fazer" (→ Precisa de ti), 4 KPI cards (each opens the
  board on that one column, "Só <status> ✕" to go back), Sai hoje, Gravações de hoje, Tarefas de hoje, Saúde block
  (green / red / grey dot). Precisa de ti = one row per item with its own action (Abrir no Notion, Ver no quadro,
  Ver tarefas; Saúde rows only inform), then "Pedidos dos clientes" (the 3.6 cards). Menu count = the rows.
- **`tools/test_admin.py`** (real PHP + fake Notion, ✓): today's posts of 2 brands by time; today's recording;
  banner = list lengths; atrasado, bloqueado (another client), ajuste rows; conflicts: one row per overlapping pair
  (2 pairs, different clients); pedido rows = open requests; all-green Saúde → no rows, PC / Instagram "desligado";
  KPI cards = board columns; client cookie → 401. Red: old cron (25 min), PC (90 min), 2 Travou tasks, 3 Notion 502s,
  token in 3 days → the 5 checks red, one row each (each Travou task its own row), banner still = lists. Cron `saude`:
  5 new reds → **1 push** ("Painel: 5 coisas precisam de você", opens Precisa de ti); next minute → 0; a 3rd task
  travou → 1 more; all green → 0; red again → 1; wrong key → 404. 10 real answers match the contract.
- **Fixtures:** `admin/hoje.json` (normal day) and `admin/hoje-todos.json` (every row type + every check red);
  `check:contract` 77 ✓. The mock serves the "todos" one so the preview shows every row.
- **`npm run test:admin-shell`** (✓): banner "12 publicações" = 12 in the list; Saúde has 5 checks; card "Para aprovar 4"
  → board with only that column, 4 cards; Precisa de ti 13 rows = "13 coisas para fazer"; one row per case (4 saúde,
  2 travou, conflito, atrasado, bloqueado, ajuste) each with its action; with the normal-day fixture → no Saúde rows;
  labels in one line + no sideways scroll at 1440 / 360 / 320. `test:admin-ui` adapted ("Pedidos dos clientes · 3") ✓.
- **Whole suite:** all PHP suites ✓ (push: the 2 old failures only), deploy 86, assistente 128, every UI suite ✓.
- Not in this step (later steps own them): Pausar (6.4), tasks due today and "Retomar" (6.6), the PC check-in (6.7),
  the Instagram token (6.8), date conflicts with Datas do ano (6.5), a second cron clock (GitHub).

## Step 6.4 — Approval rules: Bloqueado, fingerprint, Atrasado, Pausar
**Evidence:** (2026-12-22, test data only; nothing uploaded)
- **Store:** `lib/pipeline.php` → ONE SQLite file `data/painel.sqlite` (tables approvals · pauses · changed; only
  SQLite 3.26 features: UPSERT, no RETURNING). Local test PHP got `pdo_sqlite` switched on (`tools/php/php.ini`, local).
- **Rules:** fingerprint = sha256(Link Drive | revision | Data with time), recorded at Bruno's approval (admin status →
  Aprovado / Agendado; back to Ideia…Para aprovar forgets it) and at the client's "aprovar" (undo forgets it).
  Cron job `regras` (every minute) — **only for the brands in secrets.json `pipeline_brands`; empty = off**: an approved
  post whose fingerprint changed → Status Para aprovar, client answer cleared, a "Mudou … depois de aprovado" row in
  Precisa de ti (gone when approved again); a post before approval whose time passed (≤ 7 days back) → Atrasado.
  Approved posts with no fingerprint yet (approved before 6.4) are adopted as they are. Max 10 Notion writes a run.
  `painel_publish_gate()` (6.8 calls it right before publishing): pausado · bloqueado · atrasado · sem_aprovacao · mudou
  → not published; Pausar read from the store at that moment.
- **Client:** "Pedir ajuste" has the box "Não pode ser publicado assim" → `blocked:true` → Status Bloqueado + push to
  Bruno now + email "NÃO PODE SEGUIR" (after the undo minute); undo → Para aprovar. New Notion statuses mapped for the
  client: Aprovado → aprovado, Bloqueado → ajuste pedido, Atrasado / Travou → em produção, Medido → publicado.
- **Admin:** Pausar / Retomar button on each of today's posts (Hoje) and in each board card's status sheet; "Pausado"
  on Hoje rows and board cards (`paused` in the answers); POST `pausar {id, on}`.
- **`tools/test_admin.py`** (real PHP + fake Notion + real SQLite, ✓): no `pipeline_brands` → regras off, 0 writes;
  Bruno → Aprovado: gate ok, client sees "aprovado"; client approval also counts; time changed (Q1) / video changed (Q2)
  → gate "mudou", regras → both back to Para aprovar (client answer cleared), rows "Mudou o horário…" / "Mudou o
  vídeo…"; approved again → row gone, gate ok, next run doesn't touch it; late post → Atrasado + gate "atrasado"; 10-day-
  old post, a brand outside the pilot, an approved+scheduled post → untouched; blocked with aprovar / non-boolean → 400;
  "não pode seguir" → Bloqueado + Ajuste pedido + push "Não pode seguir: …" to Bruno's phone + gate "bloqueado", client
  sees ajuste pedido; undo → Para aprovar; Pausar → gate "pausado", board shows it, Retomar → ok; **Pausar written
  while the publish check is running (1.1 s before it reads) → "pausado"**; bad `on` 400, unknown post 404, client
  cookie 401. 12 real answers match the contract (incl. `pausar.json`, `hoje-mudou.json`).
- **UI:** `test:approve-ui` — the box is there unticked; unticked → no `blocked`; ticked → POST `{ajuste, blocked:true}`
  and the message. `test:admin-shell` — Pausar on Hoje → POST pausar → "Pausado", Retomar; Pausar in the status sheet →
  card "Pausado"; the "mudou" row; labels fit at 1440 / 360 / 320.
- **Whole suite:** all ✓; `test_push` only the old quiet-hours failure (run after midnight). The year-boundary one passed
  this time only because the test week no longer crosses New Year: still open (Decision log 2026-12-21).
- **Priorities on Precisa de ti** (Bruno 2026-12-22: "2 fileiras", "preciso saber das prioridades", "fix ui ux"): every
  row has `priority` urgente / hoje / depois (server: saúde, travou, bloqueado, late = urgente; ≤ 48 h = urgente; client
  requests and ≤ 7 days = hoje; the rest = pode esperar) and `when`; sorted on the server. Screen: chips "N Urgente ·
  N Hoje · N Pode esperar" (tap → that group), one group per priority, 2 columns on the phone / 3 on the computer,
  card edge red / navy / grey; client requests are cards too, "Responder" scrolls to the request and flashes it. Hoje
  banner shows "N urgentes". Checked: `test_admin.py` ✓ (banner.urgent = urgente rows, order, saúde/travou/bloqueado
  always urgente); `test:admin-shell` ✓ (15 cards = banner; order; group sizes = chips; Responder → the right
  request; chip scrolls; labels fit at 1440 / 360 / 320, card buttons shortened to fit 320); `test:admin-ui`,
  `test:labels`, contract (78) ✓.
- **Live (2026-12-22, after Bruno's Publicar):** live bundle = the new build; `check_live.py` 28 ok · 0 falhas; ver.php /
  board.php / admin.php?view=hoje → 401 without login; lib/saude.php, lib/pipeline.php → 403; X-Frame-Options SAMEORIGIN;
  `check_live.py --cron` 4 ok: jobs `saude` (0 vermelhos, 0 enviados) and `regras` (desligado: no pilot brand) run.
  Bruno's Android: Pausar / Retomar ✓.

## Step 6.5 — Datas do ano (annual session) + conflicts on the calendar 🔒
**Evidence:**
- OK Bruno — 2026-12-22
- **Production check (2026-12-22):** `check_live.py --dados` confirmed all 37 dates answered and 33 changes waiting
  for the save to Notion. Wait for the save and Bruno's 6.5 sign-off before starting 6.7.
- **Production save attempt (2026-12-22):** the admin summary reported 33 failed writes. The local config contains the
  Datas especiais data source and `notion_schema_check.py --fase6` found no schema differences. The offline private
  config upload simulation passed. The leading hypothesis is that KingHost still has an older private config. The
  deployed screen does not report the underlying error. Updating the private config requires Bruno's FTP action.
- **Save verified (2026-12-22):** Bruno saved the list. The live panel returned 37/37 answered and zero pending
  changes. A read-only query of Notion's Datas especiais returned 33 entries dated in 2027. The strict live admin
  check passed 11 checks, including Tarefas.
- **Piece 1 — the dates review as slides (2026-12-22, test data only; nothing uploaded, nothing in Notion):** draft
  list `public/api/lib/datas-2027.json` (37 public dates: national holidays + food-brand days; 4 marked "conferir";
  moving dates checked: Carnaval 9/2, Sexta-feira Santa 26/3, Páscoa 28/3, Mães 9/5, Corpus Christi 27/5, Pais 8/8,
  Black Friday 26/11). Answers = panel store (`data/painel.sqlite`, table `datas`), never Notion. `admin.php`
  GET `view=datas`, POST `data {id, decision manter|pular|null, brands}`; its own write budget (300/h) because it never
  touches Notion (the 30/h Notion budget is unchanged). Screen: Calendário → "Datas do ano" → one date per screen
  (swipe, ‹ ›, arrow keys), Pular / Manter + brand chips (holiday = all brands to start), the next unanswered date slides
  in, the last slide is the summary. Checked: `test_admin.py` ✓ (order, save, repeat brand once, change of mind, undo,
  7 bad inputs → 400/404, client cookie 401, a whole review doesn't spend the Notion budget, audit); `test:datas-ui` ✓
  (360 / 320×640 / 1440: buttons and the date visible without scrolling, labels fit, no side scroll; POST bodies;
  auto-advance; swipe; summary counts; reload keeps answers); whole UI suite + contract (80) ✓; PHP suites ✓ except
  `test_push`'s old quiet-hours case (run at 00:54).
- **Piece 2 — conflicts (2026-12-22, test data only):** `lib/conflitos.php` (pure rules) → rows in Precisa de ti with
  their priority: two posts of the SAME brand < 1 h apart ("conflito"); a week (this + 3) short of / over the brand's
  target ("cota", "N de M posts · faltam X / X a mais"); a recording × one of Bruno's OWN Google Calendar events
  ("Choca com a sua agenda"). Weekly target = new "Posts por semana" − / + on Clientes (panel store, table `metas`;
  0 = no target). Agenda reading: the agenda job (3.5) now also lists Bruno's events for the next 30 days, at most every
  10 min, keeping start / end / title only in `data/gcal_busy.json` (skips the panel's own events, "livre" and
  cancelled ones). Off until the live server has the Google settings (`agenda: False` today). Checked: `test_admin.py`
  ✓ (40 min apart → conflict, 70 min → not; target weeks computed independently from the board = the rows; target 0 →
  none; bad target 400/404; client 401; agenda clash only with the overlapping event; no file → nothing);
  `test_gcal.py` ✓ (events.list with today…+30 d, singleEvents; not again within 10 min; keeps only busy events, 3 fields).
- **Piece 3 — the calendar (Cronograma), 2026-12-22:** `admin.php?view=calendario` (Monday −4 weeks … +12 weeks:
  posts, recordings, kept special dates, Bruno's agenda, the ids that clash, the weekly targets). Phone: **Semana** = one
  week a screen (7 days, each brand's posts vs target on top), **Dia** = one day a screen; swipe, ‹ ›, arrow keys,
  "Hoje"; clashes red with "Conflito"; tap a post / recording → Notion. Computer: 7 columns + "Tela cheia". Colours stay
  on the brand palette (publicação navy · gravação red · data especial hollow navy · sua agenda grey). "Entrega" has no
  data source yet: left for 6.8. Checked: `test_admin.py` ✓ (window, types, kept date inside the window, order, clash ids,
  targets, client 401; 17 real answers match the contract); `test:datas-ui` ✓ (opens on this week, today marked, target
  bar, › next week with the clash in red + "Dentista", swipe to the Ano Novo week with the kept date, "Hoje", Dia mode,
  labels fit / no side scroll at 360 / 320, 7 columns at 1440).
- **Mês (Bruno 2026-12-22: "DIA, SEMANA, MENSAL" … "no mensal, um calendário visualmente, como no painel do cliente"):**
  buttons Dia · Semana · Mês. Mês = the client panel's month grid (number, today in a red circle, per day one line per
  brand: dot + count, navy square = recording, red dot = conflict; ring = special date, grey dot = Bruno's agenda);
  one month a screen (swipe / ‹ ›); tap a day → bottom sheet with that day's items + "Ver este dia" (→ Dia on that day).
  Computer: the cells show up to 4 titles (recording navy, post light, conflict red). Checked in `test:datas-ui` ✓
  (opens on this month, today circled, day 17 marked as conflict, sheet with the conflict, "Ver este dia" → Dia 17,
  › January with the Ano Novo ring, no side scroll at 360 / 1440, titles inside the day at 1440).
- **Icons + words, not dots (Bruno 2026-12-22: "ícones ao invés dessas bolinhas e escrever… eu me perco"):** one icon
  per type everywhere in the calendar (publicação = image, gravação = camera, data especial = star, sua agenda = clock,
  conflito = red warning triangle); month cells show icon + count per type; legends are icon + word; under the month a
  written "Neste mês" (totals in words, then each day with its items). Checked: `test:datas-ui` ✓ (day 17: conflict +
  1 recording; Jan 1 star; written totals; legend icons), `test:admin-shell`, `test:labels` ✓.
- **Month on the phone, final (Bruno 2026-12-22, "ícones maiores… o escrito do lado"; tested: words beside the icons
  do NOT fit in a 7-column grid on a phone, ~45 px a day → Bruno chose "1 and 3"):** the grid shows a bigger icon (17 px)
  + the number; under it, "Neste mês" written: the month's totals, then one line per day with icon + words in full
  ("1 conflito · 1 gravação · sua agenda", special dates by name); tapping a line opens that day. Checked:
  `test:datas-ui` ✓ (cells fit at 360 / 412, day-17 line text, tapping the line opens the day), admin-shell, labels ✓.
- **Piece 4 — "Salvar no Notion" (2026-12-22, test data only; nothing sent to the real Notion):** the review's Resumo
  slide has a button "Salvar N mudanças no Notion". Only Bruno's press sends the kept dates to Notion **Datas especiais**
  (Nome · Data · Tipo Feriado / Data comemorativa · Marcas = the clients' pages · Ideia); the table exists in the real
  Notion with these fields (`notion_schema_check.py --fase6`: 0 differences). Each saved date remembers its Notion page
  (table `datas`, columns `notion` + `sig`): pressing again updates the same page, an unchanged date is not written, a
  date skipped or undone afterwards goes to Notion's trash. A press = 1 of the 30 Notion writes per hour. Checked:
  `test_admin.py` ✓ (no "Datas especiais" in secrets → nothing written, still pending; 2 pages created with the right
  fields; again → 0 writes; brands changed → PATCH on the same page; pular → trash; undo → trash, review shows
  "sem resposta"; client cookie 401; audit; 18 real answers match the contract); `test:datas-ui` ✓ (button text, one
  POST, "Tudo salvo no Notion ✓" + "Notion: 2 novas.", labels fit at 360, survives reload); contract 83 ✓; build ✓;
  admin-ui / admin-shell / labels ✓; deploy simular: 57 files.

## Step 6.6 — Tarefas queue on KingHost (claim, checkpoint, Retomar)
**Evidence:** (2026-12-22, local tests with fake data and production read-only verification)
- **Store:** table `tarefas` in `data/painel.sqlite` (the 2026-12-21 SQLite decision replaces "one JSON file per task").
  `lib/tarefas.php`: claim = guarded UPDATE inside `BEGIN IMMEDIATE` (SQLite 3.26, no RETURNING); lease 10 min;
  extend / checkpoint push it; every report carries `tentativa` (fence → 409, nothing changed); janitor before each
  claim + cron job `tarefas` every minute (expired → queue, or Travou after the 3rd attempt); fail → 1, 2 min + 1–30 s
  random; 3rd → Travou keeping step + error; Retomar = fresh attempts from the last checkpoint; worker can ask Bruno
  ("precisa" → Precisa de ti); step log (last 50 lines); `data/saude/tarefas.json` + `pc.json` ("PC visto em") feed Saúde.
- **Doors:** `tasks.php` (header `X-Worker-Key`, ≥ 32 chars; no key on the server = 404, so it stays shut until 6.7
  creates the key); admin: `?view=tarefas`, POST `tarefa` / `retomar` (Bruno's cookie). Documented in `docs/API.md`.
- **Screen:** Mais → Tarefas (phone first): counts, groups Precisa de você · Travou · Rodando · Na fila · Feitas,
  step bar "N de M passos", attempts, "Tenta de novo às", last error / question, "Retomar do passo N", "Passos e
  histórico"; "+ Nova tarefa" sheet (tipo, cliente, título, passos one per line, material, resultado esperado). Hoje's
  "Tarefas de hoje" lists the open ones; Travou / Precisa land in Precisa de ti (urgent).
- **Checked:** `tools/test_tarefas.py` ✓ 50 checks: no key / wrong key → 404; worker key on admin.php → 401 (view,
  create, retomar); bad inputs → 400; claim → rodando, attempt 1, deadline +10 min; extend at 9 min keeps it at 15 min;
  cron janitor returns it at 20 min; the old run's checkpoint / extend / finish / fail → 409 and nothing changes
  (state, step, log); claimed again: attempt 2 from step 1; checkpoint can't go back; 1st failure waits 61–90 s,
  2nd 121–150 s; the next task of the same brand runs during the wait; 3rd → Travou with step + error, in Saúde and
  Precisa de ti; a Travou task doesn't block the next; 5 failures → different waits; Retomar → attempt 1 from step 2;
  "precisa" → Precisa de ti with the question; **12 claims at once on TWO PHP processes, one SQLite file, 4 tasks →
  each task out once**; real answers match the contract. `test:tarefas-ui` ✓ (counts, order, card lines, history,
  Retomar POST, Nova tarefa POST, 360 / 320 / 1440 labels fit, no side scroll, client 401). All 12 other PHP suites ✓
  (`test_endpoints` fails as before: old KeyError, file untouched since 2026-12-09), all 13 UI suites ✓, contract 86 ✓,
  build ✓, deploy simular: 59 files (incl. `tasks.php`, `lib/tarefas.php`, `cron.php`).
- **Admin verification (2026-12-22):** `npm run test:admin` groups the four admin browser suites and contract checks.
  All four suites passed with Bruno's dev server still open. Each suite starts a mock server on its own loopback port.
  Both `test_admin.py` and `test_tarefas.py` passed locally. Before publication, `check_live.py --dados --exigir-tarefas`
  correctly failed the missing Tarefas view with HTTP 400. After Bruno's publication, the same check returned 11 passed
  and 0 failures, including `?view=tarefas` with HTTP 200 and a matching response contract. Datas do ano returned 37/37
  answered, with 33 changes still to save in Notion at the time of publication.
