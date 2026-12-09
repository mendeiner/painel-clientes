# Painel de Clientes — Roadmap (step-gated)

Private client area at **brunoedita.com.br/painel/**. Each client sees their week, a month calendar,
their posts (Instagram + TikTok) and on-site recordings. Later they can approve posts, send suggestions
and get notifications. Bruno edits everything in **Notion**. KingHost serves the app and a small PHP API.

---

## How this document works (read first)

1. **One step at a time.** A step starts only when every box in the previous step's **Done when** list
   is checked and its **Evidence** is filled in.
2. **Sign-off.** Steps marked 🔒 need Bruno to write `OK Bruno — <date>` under Evidence before the next step starts.
3. **Outward actions need approval each time.** Uploading to KingHost, creating or pushing to GitHub,
   and writing to Notion pages with real client data are never done without Bruno's explicit OK for that action.
4. **A failed check stops the line.** If a Done-when check fails, the step stays open. Fix it, or write the
   problem and the decision in the Decision log (bottom). A change to the plan is a decision, so it gets logged too.
5. **Keep the Status board current.** Update it at the start and end of every step.

Status values: `⬜ not started` · `🟨 in progress` · `✅ done` · `⛔ blocked`

## Status board

| Step | Title | Owner | Status |
|---|---|---|---|
| 0.1 | Lock decisions + answer open questions 🔒 | Bruno | ✅ |
| 0.2 | KingHost capability check | Claude (FTP OK given 2026-12-08) | ✅ |
| 0.3 | Notion workspace setup 🔒 | Bruno (guide by Claude) | ✅ |
| 0.4 | Local dev environment | Claude | ✅ |
| 0.5 | GitHub repo + launcher app | Claude (GitHub OK given 2026-12-08) | ✅ |
| 1.1 | API contract + fixtures | Claude | ✅ |
| 1.2 | Notion reader + cache (PHP) | Claude | ✅ |
| 1.3 | Access: link + PIN + session | Claude | ✅ |
| 1.4 | Read endpoints (week / month / item) | Claude | ✅ |
| 1.5 | App shell, PIN screen, brand 🔒 | Claude | ✅ |
| 1.5a | Accounts with several brands + high volume 🔒 | Claude (Notion OK given 2026-12-08) | ✅ |
| 1.6 | Week, month and detail screens 🔒 | Claude | ✅ |
| 1.7 | Calendar subscription (ICS) | Claude | ✅ |
| 1.8 | Installable app (PWA) + offline | Claude | ✅ |
| 1.9 | Deploy tooling + first deploy | Claude (needs FTP OK) | ✅ |
| 1.10 | Real-device verification 🔒 | Bruno + Claude | ⬜ |
| 1.11 | Pilot with the 3 pilot clients 🔒 | Bruno | 🟨 |
| 1.12 | "Área do cliente" link on portfolio | Claude (needs FTP OK) | 🟨 applied locally (Bruno OK 2026-12-09); deploy open |
| 2.0 | Notion schema for client actions 🔒 | Bruno | ✅ |
| 2.1 | Safe write path (PHP → Notion) | Claude | ✅ |
| 2.2 | Post approvals | Claude | ✅ |
| 2.3 | Suggestions | Claude | ✅ |
| 2.4 | Recording requests | Claude | ✅ |
| 2.5 | Pilot round 2 🔒 | Bruno | ⬜ |
| 3.0 | Capability check for notifications | Claude (needs FTP OK) | 🟨 built + tested locally; live checks open |
| 3.1 | Email alerts to Bruno | Claude | 🟨 built + tested locally; live checks open |
| 3.2 | Scheduler | Claude | 🟨 built + tested locally; live checks open |
| 3.3 | Web push to clients | Claude | 🟨 built + tested locally; live checks open |
| 3.4 | Notification rules | Claude | 🟨 built + tested locally; live checks open |
| 3.5 | Recordings → Bruno's Google Calendar | Claude | 🟨 built + tested locally; live checks open |
| 3.6 | Bruno's "Pedidos" page (answer requests) | Claude | 🟨 built + tested locally; deploy + live checks open |
| 3.7 | Push to Bruno's phone on each request | Claude | 🟨 built + tested locally; deploy + live checks open |
| 3.8 | Offered dates as tentative events in Bruno's calendar | Claude | 🟨 built + tested locally; deploy + live checks open |
| 3.9 | Notion webhook: alerts ~1 min after Bruno edits | Claude | 🟨 built + tested locally; deploy + Notion setup open |
| 4.x | Later: Instagram metrics, store apps | — | ⬜ |

---

## Fixed decisions (from the 35-question scoping, 2026-12-08)

| Topic | Decision |
|---|---|
| Format | Installable web app (PWA). Store apps only if clients ask (Phase 4). |
| Address | `brunoedita.com.br/painel/` |
| Code | New repo in `G:\Bruno\CLAUDE\_PAINEL_CLIENTES`, deployed by FTP into `/painel/` from Bruno's PC. KingHost blocks GitHub Actions FTP. |
| Admin | Notion only. No admin screens. Bruno is the only admin. |
| Data | Notion is the source of truth. PHP caches JSON on KingHost. No MySQL. |
| Client access | Private link per client + 4-digit PIN, remembered on the phone. **No email login. No client emails stored.** |
| Platforms | Instagram (Reel / Feed / Story) and TikTok. Bruno publishes. |
| Post statuses (client-facing) | Gravação → Em produção → Para aprovar → Agendado → Publicado |
| Post card | Date/time, platform, caption + hashtags, link once published. Drive preview link on the detail page. |
| Views | "Esta semana" as home, month grid one tap away, calendar subscription link. |
| Recordings | Notion "Gravações", mostly set by Bruno. Client can request a date or a reschedule (Phase 2). Copied to Bruno's Google Calendar (Phase 3). Shows address, time, duration, prep checklist, linked posts. |
| Suggestions | Instagram / TikTok / YouTube / Pinterest link or free-text idea → Notion "Sugestões". Bruno can turn one into a post. Client sees status only. No uploads (they paste Drive links). |
| Conversation | WhatsApp only: a pre-filled wa.me button on each item (`5554996863991`). |
| Notifications | Bruno: email on every client action. Clients: web push only (installed app) for approval needed, recording reminder, Monday summary. |
| Look | Same brand as the portfolio: navy `#01224D`, paper `#FFFEFE`, signal `#FE214D`, Anton / Montserrat / Trykker. Cleaner and app-like. |
| Scheduler (Phase 3) | **cron-job.org** (free) calls a secret panel URL every **minute** (was 15, then 5; changed 2026-12-09), plus a Notion webhook (3.9). Only Phase 3 needs it: reminders, Monday summary, Google Calendar sync. |
| Language / time | PT-BR. Timezone America/Sao_Paulo. Weeks start on Monday. |
| Portfolio change | Only an "Área do cliente" link to `/painel/`, added after the pilot (step 1.12). |
| First release | Read-only calendar: week + month + recordings (Phase 1). |

## Architecture

```
Notion  (Bruno edits: Clientes · Posts · Gravações · Sugestões)
   │  Notion API, integration token kept server-side only
   ▼
KingHost /painel/api/*.php   PHP + cURL · JSON file cache (~60 s) · filters every response to ONE client
   │ JSON                                   │ text/calendar
   ▼                                        ▼
PWA /painel/ (React + Vite + Tailwind)     /painel/api/ics.php?t=<ICS token>
installed via "Adicionar à Tela de Início"  subscribed in Apple / Google Calendar
```

Reused from `G:\Bruno\CLAUDE\portfolio-v3`: `deploy_ftp.py` (FTPS, hash manifest), `launcher.py` (Tk GUI),
the `public/api/likes.php` pattern (JSON file + `flock`), brand tokens from `tailwind.config.js`,
`src/components/AsterMark.jsx`, and the `.htaccess` SPA rewrite.

## Risks we already know about (each one has a step that settles it)

| # | Risk | Why it matters | Settled in |
|---|---|---|---|
| R1 | **iPhone keeps a separate login for home-screen apps.** Safari and the installed app may not share cookies. | The client could be asked for the PIN again after installing, or land on a page with no token. | 1.8 (manifest without a fixed `start_url`, so the app opens the client's own link) · checked on a real iPhone in 1.10 |
| R2 | The root site's `.htaccess` sends unknown paths to the portfolio's `index.html`. | `/painel/semana` would open the portfolio instead of the panel. | 0.2 (test that a `/painel/.htaccess` overrides the root) |
| R3 | Secrets and cache files sit inside the public web folder. | The Notion token could be downloaded. | 0.2 (is there a folder above the web root?) · 1.9 (403 checks) |
| R4 | The Notion API changes versions (2025 moved queries from databases to "data sources"). | The API could break silently. | 0.4 (pin the version after checking Notion's docs) · the schema check script runs before every deploy |
| R5 | Bruno renames a Notion property or option. | Posts silently disappear from the panel. | 0.3 schema check script, rerun before every deploy and on demand |
| R6 | Posts are shown that shouldn't be (drafts, internal ideas). | A client sees unfinished work or another client's material. | **Decided 0.1: every post linked to a client is visible (no checkbox).** Internal ideas stay unlinked (no Cliente) until ready. Isolation tests in 1.3 and 1.4 |
| R7 | Guessing the PIN: 4 digits = 10,000 combinations. | Unauthorized access. | The link token is long and random, so the PIN is a second factor. 5 tries per 15 min per link (1.3). |
| R8 | Drive links are not public ("anyone with the link"). | Client taps "Ver vídeo" and gets "access denied". | Written into the Notion guide (0.3) · checked in the pilot (1.11) |
| R9 | Notion rate limit (about 3 requests per second). | Slow or failed loads. | 60 s cache + retry on 429 (1.2). Fine for 1–5 clients. |
| R10 | Push on iPhone works only for installed apps (iOS 16.4+), after the client taps "allow". | A client who never installs the app gets no alerts. Accepted: Bruno uses WhatsApp for them. | 3.3 |
| R12 | **The repo is public.** | Real client names, addresses, phones or tokens committed by accident would be exposed. | Fixtures use fake data only ("Teste", "Teste B"). Secrets are gitignored. A pre-push check greps for tokens and pilot client names (0.5) |
| R11 | Deploy scripts upload only and never delete. | Old files pile up, but neither site can wipe the other. Accepted. | 1.9 |

---

# Phase 0 — Foundations (nothing goes live)

## Step 0.1 — Lock decisions + answer open questions 🔒
**Goal:** No open question reaches the code.
**Tasks**
- [x] Bruno reads this roadmap, mainly the Fixed decisions and Risks sections.
- [x] Bruno answers every question in **Open questions** below. The answers go into the Decision log.
**Done when**
- [x] Every open question has an answer in the Decision log (Q9 deferred to 3.1 by agreement).
- [x] Bruno signs off.
**Evidence:** All questions answered 2026-12-08 (see Decision log). OK Bruno — 2026-12-08

### Open questions (answer these in 0.1)
1. ~~Default visibility~~ → **ANSWERED: no visibility control. A post linked to a client is visible to that client.**
2. ~~Meaning of status "Gravação"~~ → **ANSWERED: "waiting to be recorded".**
3. ~~Post time~~ → **ANSWERED: sometimes only the day. No time → "horário a definir".**
4. ~~History~~ → **ANSWERED: everything, no limit back or forward.**
5. ~~Calendar subscription content~~ → **ANSWERED: recordings only.**
6. ~~Local PHP~~ → **ANSWERED: yes, required. Portable PHP in `tools/php/`.**
7. ~~Repo~~ → **ANSWERED: `mendeiner/painel-clientes`, PUBLIC. Never commit real client data (see rules).**
8. ~~Pilot client~~ → **ANSWERED: 3 pilot clients (names in `private/pilots.json`, kept out of the public repo).**
9. **Email for Bruno's alerts:** DEFERRED to step 3.1 (agreed).

---

## Step 0.2 — KingHost capability check
**Goal:** Know exactly what the hosting allows before writing the PHP.
**Needs:** Bruno's OK to upload and then delete test files on the server via FTP.
**Tasks**
- [x] Upload `/painel/_check/check.php` and a test `.htaccess` (temporary).
- [x] Record the results in the table below.
- [x] Delete the test files and confirm they return 404.
**Done when**
- [x] HTTPS works on `https://brunoedita.com.br/painel/` with a valid certificate (PWA and secure cookies need it).
- [x] PHP ≥ 8.1, with `curl`, `openssl`, `json`, `mbstring` loaded. (`gmp` noted for Phase 3.)
- [x] PHP can reach `https://api.notion.com/v1/users/me` (a 401 without a token proves the network path).
- [x] A rewrite in `/painel/.htaccess` overrides the root `.htaccess`, so `/painel/anything` serves the panel's file and not the portfolio (R2).
- [x] PHP can create and write a file in a folder under `/painel/` (the cache).
- [x] Known: whether FTP can reach a folder **above** the web root for secrets (R3). If not, the fallback is `.htaccess` "deny all" + a `.php` secrets file that prints nothing if opened directly.
- [x] Known: whether `.htaccess` files upload over FTP (a past commit mentions KingHost blocking dotfiles).
- [x] Scheduler decided: **cron-job.org** (free external service) instead of KingHost cron. Bruno approved 2026-12-08. Details in step 3.2.
- [x] The test files are deleted (they now return the portfolio page, not their content).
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

---

## Step 0.3 — Notion workspace setup 🔒
**Goal:** The four Notion databases exist with the exact property names and types the code expects.
**Claude delivers:** ✅ `docs/NOTION_SETUP.md` (click-by-click guide, PT-BR) · ✅ `tools/notion_schema_check.py` (read-only check; tested
against fake data: catches wrong types, missing options or accents, one-way relations, duplicates) · ✅ `tools/gerar_acesso.py` (Token / ICS Token / PIN).
**Bruno does:** creates the **connection** (Notion's new name for an integration) at app.notion.com/developers/connections, with read, update and insert content (no user info),
creates the 4 databases, connects them to the integration, and fills in a client called **"Teste"**.

**Spec (Phase 1 properties; Phase 2 additions come in 2.0)**
- **Clientes:** Nome (title) · Token (text, 32 random chars, generated by the script) · PIN (text, 4 digits) · ICS Token (text, 32 random chars) · WhatsApp (phone) · Logo (url) · Ativo (checkbox)
- **Posts:** Título (title) · Cliente (relation → Clientes) · Data (date, with time) · Plataforma (multi-select: IG Reel, IG Feed, IG Story, TikTok) · Status (select: Gravação, Em produção, Para aprovar, Agendado, Publicado) · Legenda (text) · Hashtags (text) · Link Drive (url) · Link publicado (url) · Gravação (relation → Gravações)
- **Gravações:** Título (title) · Cliente (relation → Clientes) · Data (date range: start–end) · Endereço (text) · Checklist (text, one item per line) · Posts (relation → Posts, two-way with Posts.Gravação) · Status (select: Confirmada, A confirmar, Solicitada pelo cliente, Pedido de remarcação) · Pedido do cliente (text) · Google Event ID (text)
- **Sugestões:** created now, empty; its properties come in step 2.0.

**Test data for "Teste"** (used in every later step): 3 posts this week (one per status: Em produção, Para aprovar, Publicado), 1 internal idea with NO Cliente (must never appear), 1 post with only a day (no time) → "horário a definir", 1 post 6 months ago (history has no limit), 1 post next month, 1 recording this week linked to 2 posts, 1 recording crossing midnight. Plus a second client, **"Teste B"**, with 1 post (for isolation tests).

**Progress (2026-12-08):** created by Claude through the Notion MCP (Bruno's approval): page "Painel de Clientes" (private) with Clientes,
Posts, Gravações (two-way Posts ↔ Gravação confirmed) and Sugestões, plus all the test data (Teste, Teste B, 8 posts, 2 recordings).
**Still Bruno's (guide Passos 3–5):** create the "Painel brunoedita" connection, connect it to the "Painel de Clientes" page, and paste its key into `private/secrets.json`.

**Done when**
- [x] `notion_schema_check.py` reports 0 differences.
- [x] The test data exists exactly as listed above.
- [x] The Notion token and data source IDs are stored only in `private/secrets.json` (local copy, gitignored; on the server it lives in `/painel_private/` above the web root), not in chat or the repo.
- [x] Bruno signs off.
**Evidence:** 2026-12-08: `python tools/notion_schema_check.py --dados --salvar` → **✓ 0 diferenças**, exit 0.
Test data: Teste 6 posts · Teste B 1 · no-Cliente 1 · Teste recordings 2. Data source IDs saved to `private/secrets.json` and confirmed to be
the databases built via MCP. The token was never shown in chat (only its length was checked). First attempt failed: the connection had been
created in a second workspace with the same name ("Espaço de Mendeiner"); fixed by Bruno, verified by the IDs.
Calendar views added for Bruno (tabs "Calendário" + two calendars on the main page); check still 0 diferenças.
OK Bruno — 2026-12-08

---

## Step 0.4 — Local dev environment
**Goal:** The panel and its API run on Bruno's PC.
**Tasks**
- [x] `git init`; `.gitignore` covers `node_modules`, `dist`, `private/`, `api/_data/`, `tools/php/`, `*.local*`.
- [x] Vite + React + Tailwind skeleton, `base: '/painel/'`, brand tokens copied from portfolio-v3.
- [x] Portable PHP in `tools/php/` (approved in 0.1, Q6). `npm run api` starts `php -S` on port **8797**; `npm run dev` starts PHP + Vite and proxies `/painel/api` to PHP. `npm run dev:mock` (fixtures, no PHP) is wired in step 1.1, when the fixtures exist.
- [x] Notion API version checked and pinned: **2026-12-01** (done early in 0.3, see Decision log). `lib/notion.php` reads it from `secrets.json`.
- [x] `api/health.php` returns `{"ok":true}`.
**Done when**
- [x] `npm run dev` shows a branded placeholder at `http://localhost:5173/painel/`.
- [x] `/painel/api/health.php` answers through the dev proxy.
- [x] `git check-ignore private/secrets.json` confirms the file is ignored.
- [x] `npm run build` succeeds.
**Evidence:** 2026-12-08
- PHP 8.2.36 NTS x64 (same version as KingHost) downloaded from windows.php.net, **SHA-256 verified**; curl CA bundle from curl.se, SHA-256 verified. Extensions curl/openssl/mbstring/sodium/gmp load; timezone America/Sao_Paulo. Local PHP → api.notion.com → 401 (HTTPS OK).
- `npm run build` → ✓ built (dist has `index.html`, `.htaccess`, `api/health.php`, `api/lib/`), asset paths start with `/painel/`.
- `npm run dev` → `http://localhost:5173/painel/` 200; `/painel/api/health.php` via proxy → `{"ok":true,"php":"8.2.36","config":true}` (config found, token never printed).
- Screenshot at 390×844 (iPhone 13): navy background, AsterMark, Anton title, Trykker italic, "API: OK · PHP 8.2.36".
- `api/lib/config.php` opened directly → 404 (guard in the file; `.htaccess` blocks it on the server too).
- Stop test: killing only PHP also stopped Vite; no processes left.
- `git check-ignore`: private/secrets.json, tools/php/, node_modules, dist, api/_data all ignored; `private/secrets.example.json` tracked. Nothing committed yet (first commit happens in 0.5 with Bruno's OK).
- `npm audit` → 0 vulnerabilities (after the switch to React Router 7).

---

## Step 0.5 — GitHub repo + launcher app
**Launcher (added at Bruno's request):** `Painel Launcher.bat` (double-click) opens `launcher.py`: Ver mudanças · Só verificar segurança ·
**Salvar e enviar** (scan → commit → push; refuses if the scan fails) · Conferir Notion · Gerar acesso · Abrir/Parar painel local. Deploy buttons come in 1.9.
A git `pre-push` hook reruns the scan, so a push from VS Code or the terminal is blocked too.
**Needs:** Bruno's OK to create the repo and push.
**Done when**
- [x] The repo exists with the name and visibility chosen in 0.1.
- [x] First commit pushed (public repo). A `tools/prepush_check.py` script, run before every push, finds no Notion tokens (`ntn_`, `secret_`), no FTP password and no pilot client names or addresses in tracked files or history.
**Evidence:** 2026-12-08
- https://github.com/mendeiner/painel-clientes, **PUBLIC**, branch `main`, first commit `d3a0007`, author `mendeiner <…@users.noreply.github.com>`.
- `prepush_check.py` tested with planted problems (fake `ntn_` key, the real Teste token, a pilot name): all 3 blocked, exit 1. Clean tree: exit 0.
- Pre-push hook ran on the real push: "27 arquivos + histórico de commits · ✓ Limpo".
- GitHub file list (27 files) checked: no secrets.json, pilots.json, tools/php, node_modules, dist, _data or .pyc.
- Launcher smoke test: window opens, `git status` runs, buttons re-enable, everything fits on a scaled display.
- This evidence update is not pushed yet: it goes with the next "Salvar e enviar".


---

# Phase 1 — MVP: read-only calendar

## Step 1.1 — API contract + fixtures
**Goal:** The frontend and the PHP agree on exact JSON before either is built.
**Tasks**
- [x] `docs/API.md`: request and response for `session.php`, `logout.php`, `week.php?start=YYYY-MM-DD`, `month.php?ym=YYYY-MM`, `item.php?id=`, `ics.php?t=`, and every error shape (401, 403, 404, 429, 502).
- [x] `src/fixtures/*.json` match the contract and mirror the Teste data from 0.3.
**Done when**
- [x] Every field has a type, says whether it can be empty, and has an example.
- [x] Times are ISO 8601 with offset (`-03:00`). Dates without a time are flagged `allDay: true`.
- [x] The responses contain **no Notion internals** beyond opaque IDs (no token, no PIN, no other clients).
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
**Tasks**
- [x] `public/api/lib/notion.php`: query a data source with a filter, follow pagination, map properties to the contract, retry once on 429 using `Retry-After`, 10 s timeout.
- [x] `public/api/lib/cache.php`: one JSON file per query key, 60 s TTL, written with `flock` (the likes.php pattern), last good copy served if Notion fails.
- [x] `tools/dump_week.php <client>` prints that client's week, for testing.
**Done when**
- [x] The dump for "Teste" matches the 0.3 test data exactly.
- [x] A second call within 60 s is served from cache (no Notion request, logged).
- [x] With the network cut, the last good copy is served with `stale: true`.
- [x] A Notion property renamed on purpose produces a clear error in the log, not an empty week.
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
**Design:** the link is `/painel/c/<Token>`. A correct PIN sets cookie `painel_s` with client ID + expiry (90 days)
+ a short fingerprint of the current PIN, signed with HMAC. Cookie flags: `HttpOnly`, `Secure`, `SameSite=Lax`,
`Path=/painel/`. Changing the PIN in Notion logs out every phone. Unticking "Ativo" blocks access immediately
(within one cache cycle).
**Done when (test matrix, all must pass)**
- [x] Right token + right PIN → session cookie set.
- [x] Wrong PIN 5 times → 429 for 15 min for that token, even with the right PIN.
- [x] Unknown token → the same response as a wrong PIN (it reveals nothing).
- [x] PIN changed in Notion → the old cookie is rejected.
- [x] Ativo unticked → rejected.
- [x] A cookie from Teste B can never return a Teste item from any endpoint (checked in 1.4 too).
- [x] A tampered cookie (one byte changed) → 401.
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
**Done when**
- [x] The week covers Monday 00:00 to Sunday 23:59 São Paulo time. A post on Sunday at 23:30 is in that week, not the next.
- [x] The post with no Cliente never appears in any endpoint, including `item.php` called with its exact ID.
- [x] Teste B's post is unreachable with Teste's session, and the other way round.
- [x] A post with no time shows as all-day. The recording crossing midnight appears on both days.
- [x] Recordings include their linked posts, but only posts linked to the same client.
- [x] Every response matches `docs/API.md` (checked by a script against the fixtures' shape).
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
**Done when**
- [x] Routes work: `/c/:token` → PIN → `/semana`; `/mes`; `/post/:id`; `/gravacao/:id`; a 404 page.
- [x] The PIN screen has a numeric keypad, shows errors, and shows the lockout message from the 429.
- [x] Screenshots at 390×844 (iPhone 13) and 412×915 (Android) are shared with Bruno.
- [x] Bruno approves the look.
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
**Why (Bruno, 2026-12-08):** one client can own several brands (e.g. 3) and must see them **in the same calendar**, each with its own color and name.
Typical volume per brand: **6 stories + 1 post + 1 reel every day** (about 8 items per brand per day, up to ~24 a day on one screen).
**Design (approved by Bruno 2026-12-08)**
- **Notion:** `Clientes` stays the list of brands. New **Conta** (relation → Clientes, two-way, other side **Marcas**): a brand row points to the client row that logs in.
  Only the login row needs Token / PIN / ICS Token / Ativo. New optional **Cor** (select, preset brand-safe colors; empty = assigned automatically).
- **Privacy:** a login sees its own items + items of **active** brands whose Conta = that login (one level only). Nothing else.
  A brand that also has its own Token is a second login that sees only itself (+ its own brands); its owner still sees it too.
- **Contract:** `Session.brands[]` (key, name, color). Every item summary gets `brand` (that key). Fixtures and the contract are updated.
- **Calendar:** the day cell shows one line per brand (color dot + count of that brand's items that day) + a red dot if something awaits approval + a navy mark if there's a recording.
  Brand filter at the top ("Todas" + one chip per brand). Day lists grouped by brand.
- **Stories (changed 2026-12-08, Bruno):** not one Notion page per story. ONE Posts row per brand per day with **Stories** (how many) and
  **Stories postados** (how many are done) → the panel shows "2 stories · 1 de 2 postados" / "Postados ✓" (no attachment). Fixed brands use a
  Notion repeating template; the daily brand adds its row by hand. Old one-page-per-story rows still work (they collapse into one row).
  `PostSummary.stories = {total, posted}` or null.
  Card left edge = brand color. "Para aprovar" stays a red chip. Recordings stay navy cards with the brand name.
**Test data to add (fictitious only):** "Teste" gets two brands, "Teste Loja" and "Teste Café" (Conta = Teste). One heavy day with 1 stories row (2 planned; 2/1/0 posted) + 1 post + 1 reel for each
of the 3. "Teste C", an unlinked brand, must never appear for Teste. Teste B stays unchanged.
**Done when**
- [x] `notion_schema_check.py` knows Conta / Marcas / Cor and reports 0 differences. The new test data exists. Bruno signs off the Notion change.
- [x] Isolation: Teste sees Teste + Teste Loja + Teste Café, and never Teste B or Teste C, on every endpoint including `item.php` with exact ids. Teste B sees only its own items.
      A brand pointing to Teste B is not visible to Teste. A brand row with its own Token still works as its own login (sees only itself + its own brands).
- [x] `check:contract` passes on the new fixtures and on live responses. `test_access.py` and `test_endpoints.py` are updated and pass.
- [x] Screenshots of the heavy day (month, week, sheet, filter, stories rows) at both sizes. Bruno approves.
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
**Done when**
- [x] "Esta semana": days Monday–Sunday, today highlighted, post and recording cards with status chips, previous and next week.
- [x] Month grid: a dot per day with items, tap a day to list its items, previous and next month, with no limit in either direction.
- [x] Post detail: date/time, platforms, status, caption + hashtags (copy button), "Ver vídeo" (Drive) if set, "Ver post" if published.
- [x] Recording detail: date, time, duration, address with a Google Maps link, checklist, linked posts.
- [x] A WhatsApp button on each detail, pre-filled: "Oi Bruno, sobre <título> (<data>): ".
- [x] Empty week and loading states exist. Errors are in PT-BR.
- [x] Works against the local API with the Teste data. Bruno approves.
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
**Done when**
- [x] `ics.php?t=<ICS Token>` returns valid iCalendar (checked with an online validator) containing **recordings only** (title, start–end, address as LOCATION, checklist in DESCRIPTION).
- [x] An unknown token → 404. No posts appear in the feed. Recordings of other clients never appear.
- [x] The app's "Adicionar ao meu calendário" button uses `webcal://` on iPhone and Google Calendar's "add by URL" on Android.
- [x] ~~Subscribed successfully in Apple Calendar and Google Calendar.~~ **Moved to step 1.9** (needs the public https address; Decision log 2026-12-08).
      An edit in Notion shows up in the feed (checked live); Google's delay is told to clients in the card.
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
**Done when**
- [x] The manifest has the name "brunoedita · painel", brand colors, icons (192, 512, maskable, Apple touch icon), and **no fixed `start_url`**, so the installed app opens the client's own `/c/<token>` link (R1).
      *(Changed 2026-12-08: Chrome refuses to install without a start_url, so the start_url is per client — see Decision log.)*
- [x] The service worker caches the app shell and the last API responses. Offline shows the last data with a "sem conexão — dados de <hora>" banner.
- [x] An install hint appears on iPhone Safari (Compartilhar → Adicionar à Tela de Início). Android uses the native prompt.
- [x] Lighthouse reports the app as installable. *(Checked with Chrome's own installability check, which Lighthouse used; see Decision log.)*
- [x] Bruno approves the look (icon, offline bar, install hint and screen).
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
**Needs:** Bruno's OK for the first deploy.
**Tasks**
- [x] `deploy_ftp.py` (adapted from portfolio-v3): uploads `dist/` into `painel/` only, with its own manifest `painel/painel_deploy_manifest.json`, has a `--dry-run` flag, and never touches the portfolio, `/painel_private/` or `painel/api/_data/`.
- [x] Before uploading, it runs `notion_schema_check.py` and stops if there are differences (R5).
- [x] Secrets are uploaded once, by a separate command, to the place decided in 0.2.
- [x] `launcher.py` (adapted): Git, Build, Deploy, Schema check.
**Done when**
- [x] The dry run lists only paths under `painel/`.
- [x] After the deploy, `/painel/` loads and a reload on `/painel/semana` stays in the panel (R2).
- [x] `/painel/api/_data/` returns 403; `http://…/painel/` redirects to `https://` (R3, 0.2 finding).
- [x] The portfolio `/`, `/work/melissa` and `/contact` are unchanged.
- [x] (from 1.7) The live `ics.php?t=<Teste ICS Token>` passes the online iCalendar validator, and subscribing works in Apple Calendar and
      Google Calendar (Teste's recordings appear; an edit in Notion shows up after the app's own refresh).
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

## Step 1.10 — Real-device verification 🔒
**Bruno tests on a real iPhone (Safari) and a real Android (Chrome), with the Teste link:**
- [ ] Open the link → PIN → week shown correctly.
- [ ] Add to home screen → open from the icon → lands on Teste's panel, PIN asked at most once (R1).
- [ ] Close and reopen the next day → still logged in.
- [ ] Edit a post in Notion → visible in the panel within about a minute.
- [ ] Airplane mode → last data shown with the offline banner.
- [ ] "Ver vídeo" opens the Drive file without "access denied" (R8).
- [ ] Calendar subscription added on both phones. **Apple Calendar on the iPhone is the open check carried over from 1.9.** (Google already works.)
- [ ] Bruno signs off.
**Evidence:**

## Step 1.11 — Pilot with the 3 pilot clients 🔒
**Pilot setup (2026-12-09):** ONE pilot login with its 2 brands, one calendar for all 3; already has Token, PIN, ICS Token, Ativo and a color per brand. Bruno fills the real posts himself. Message: `docs/MENSAGEM_PILOTO.md` (one message + PIN).
**Tasks**
- [ ] Bruno creates the 3 pilot clients in Notion (each with its own token and PIN generated by the script) and links their real posts and recordings.
- [ ] Bruno sends each client their link + PIN on WhatsApp, with a short "how to install" text (written by Claude).
- [ ] Use it for 1–2 weeks. Bruno collects each client's reactions.
**Done when**
- [ ] The feedback is written in the Decision log, each item marked fix now / Phase 2 / no.
- [ ] Every "fix now" item is fixed and redeployed.
- [ ] Bruno signs off.
**Evidence:**

## Step 1.12 — "Área do cliente" link on the portfolio
**Needs:** Bruno's OK to change and deploy portfolio-v3.
**Done when**
- [x] `portfolio-v3/src/components/Nav.jsx` has a plain `<a href="/painel/">` (not a router `<Link>`) on desktop and in the mobile menu.
- [ ] Built and deployed with the portfolio's own launcher. The link opens the panel's "use o link que você recebeu" page.
- [ ] Every portfolio route still works.
**Evidence:**
- 2026-12-09: the change is in `docs/portfolio-1.12.patch` (Nav.jsx only: `<a href="/painel/">Área do cliente</a>` before
  "me fala" on desktop, and under "me fala →" in the mobile menu, closing the menu on tap). `git apply --check` passes on
  portfolio-v3 as it is now. **Not applied, not deployed**: needs Bruno's OK (CLAUDE.md). Steps in `docs/FASE3_SETUP.md` Passo 7.
- 2026-12-09: Bruno: "yes push it and apply the patch". Applied with `git apply` (Nav.jsx only, +14 lines; Bruno's other
  uncommitted portfolio changes untouched; nothing committed in portfolio-v3). Built into a scratch folder (not `dist/`) and
  checked in Chrome with `vite preview`: desktop shows exactly one "Área do cliente" next to "Contato"; on the phone it is
  hidden while the menu is closed (same opacity-0 overlay as the other menu links) and shows under "me fala →" when open;
  a click / tap loads `/painel/` as a full page (not the portfolio router); `/`, `/work/melissa`, `/contact` → 200; no
  sideways scroll. **Open:** deploy with the portfolio's own launcher (FTP), then the two boxes above on the live site.

---

# Phase 2 — Client actions (approvals, suggestions, recording requests)

## Step 2.0 — Notion schema for client actions 🔒
- Posts gets: **Aprovação** (select: Pendente, Aprovado, Ajuste pedido) · **Comentário do cliente** (text) · **Respondido em** (date).
- Sugestões: Título · Cliente (relation) · Link (url) · Tipo (select: Reel, Trend/Áudio, Estilo, Ideia) · Nota (text) · Status (select: Recebida, Em análise, Vai virar post, Não desta vez) · Post gerado (relation → Posts) · Criado em (created time).
- Gravações: the request fields from 0.3 are used from now on.
**Done when:** the schema check passes with the new spec, and Bruno signs off.
**Evidence:** 2026-12-09 (Bruno OK to change Notion). `notion_schema_check.py` SPEC extended (Posts: Aprovação, Comentário do cliente,
Respondido em · Sugestões: 8 properties; new type "created_time"). Before the change → 10 differences. Added through the API with the panel's
connection (empty columns only, no existing row changed). After → **✓ 0 diferenças**. Relations Sugestões.Cliente / Post gerado are one-way.
`docs/NOTION_SETUP.md` 2.2 + 2.4 updated, incl. how to turn a suggestion into a post (closes that 2.3 box early).
OK Bruno — 2026-12-09 ("go on")

## Step 2.1 — Safe write path (PHP → Notion)
**Done when**
- [x] Every write requires a valid session, a same-origin `Origin` header and a custom header (`X-Painel: 1`).
- [x] Every write checks that the target item belongs to the session's client **before** writing.
- [x] Inputs are validated: text length limits, URLs only from instagram.com, tiktok.com, youtube.com / youtu.be, pinterest.com / pin.it, drive.google.com.
- [x] Limit: 30 writes per hour per client.
- [x] Every write is appended to `data/audit.log` in the private folder (time, client, action, item).
- [x] Tests: a write to another client's item → 403; a write without the header → 403; a forbidden URL → 422.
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
**Done when**
- [x] Only posts in "Para aprovar" show **Aprovar** / **Pedir ajuste** (a comment is required for ajuste).
- [x] Notion updates within seconds. The cache for that client is cleared, so the panel shows the new state right away.
- [x] Answering twice, or answering a post that left "Para aprovar", gives a clear message, not an error.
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
**Done when**
- [x] A form (link or text, type, note) creates a Sugestão page in Notion for the right client.
- [x] "Minhas sugestões" lists them with their status.
- [x] `docs/NOTION_SETUP.md` explains how Bruno turns a suggestion into a post (create the post, link "Post gerado", set "Vai virar post").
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
**Done when**
- [x] "Pedir remarcação" on a recording: the client gives a reason + up to 3 alternative dates. The Gravação becomes "Pedido de remarcação" and "Pedido do cliente" is filled. The date does **not** change.
- [x] "Sugerir gravação": the client gives up to 3 date options + a note, creating a Gravação with status "Solicitada pelo cliente".
- [x] Pending requests appear in the panel as "aguardando confirmação".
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

## Step 2.5 — Pilot round 2 🔒
The same process as 1.11, for the Phase 2 features. **Done when** the feedback is logged, the fixes are made, and Bruno signs off.

---

# Phase 3 — Notifications + Google Calendar

## Step 3.0 — Capability check for notifications
**Done when:** these are known and recorded: KingHost SMTP details and whether `mail()` or authenticated SMTP works (send a test to Bruno);
whether a small PHP library folder can be uploaded (for web push: PHP ≥ 8.1 with `openssl`, `mbstring`, `curl`, ideally `gmp`).
**Evidence (2026-12-09, from the PC; nothing on the server yet):**
- [x] SMTP: `smtp.brunoedita.com.br` = CNAME of `smtp-vip.kinghost.net` (MX = `mx-vip-01/02.kinghost.net`). Port 587:
  STARTTLS + AUTH LOGIN/PLAIN offered; port 465: TLS. Certificate = `*.kinghost.net`, so the panel connects to
  `smtp-vip.kinghost.net` (the CNAME name fails verification). Checked with a TLS handshake only: no login, nothing sent.
- [x] No library folder needed: web push uses only `openssl` + `hash_hkdf` (KingHost has both, step 0.2). Matches the RFC 8291
  Appendix A example exactly; Node's crypto decrypts it and verifies the VAPID JWT (`tools/webpush_check.mjs`).
- [x] DNS: **no SPF** for brunoedita.com.br, DMARC `p=none`. Fix in `docs/FASE3_SETUP.md` Passo 2 (Decision log).
- [ ] A test email sent **from the server** reaches Bruno: `python tools/check_live.py --teste-email` after the deploy and
  "Enviar segredos" (needs the mailbox password, set with `tools/configurar_fase3.py email`).

## Step 3.1 — Email alerts to Bruno
**Done when:** every client action (approval, change request, suggestion, recording request) emails Bruno within a minute,
the email lands in the inbox and not spam (SPF/DKIM checked), and links straight to the Notion page.
**Evidence (2026-12-09, local: `python tools/test_notify.py` → 35 ✓, fake SMTP with real TLS):**
- [x] Approval, change request, suggestion, recording request and reschedule each send one email: subject with title + brand,
  the client's words, the direct Notion link ("Abrir no Notion: …"), From with a name, Message-ID.
- [x] Password only after STARTTLS; a server without STARTTLS or with a wrong certificate gets nothing (the email waits in the
  outbox). SMTP down → the client still gets 200; the next cron run sends it. Logs hold neither the password nor client text.
- [x] No `alert_email` → off, nothing queued.
- [ ] Live: each action emails Bruno within a minute (needs deploy + secrets).
- [ ] Live: lands in the inbox, not spam, after SPF + DKIM (Bruno, guide Passo 2).

## Step 3.2 — Scheduler (cron-job.org)
**What it is:** cron-job.org is a free website that "visits" a web address on a timer. The panel can't wake itself up,
because PHP only runs when someone opens a page. So cron-job.org opens one hidden panel address every minute (15, then 5, until 2026-12-09), and
that visit runs the timed jobs: recording reminders, the Monday summary and the Google Calendar sync.
Phases 1 and 2 do **not** depend on it. If it stops, the panel keeps working, and only the timed jobs pause.

**How it is set up**
- Bruno creates a free account at cron-job.org himself (his email, his password; Claude never holds this login).
- One job: every minute → `https://brunoedita.com.br/painel/api/cron.php`, method GET, with header `X-Cron-Key: <secret>`.
  The secret is a long random key stored only in `/painel_private/secrets.json` (above the web root) and in the cron-job.org job.
  It goes in a header, not the URL, so it doesn't end up in logs.
- `cron.php` without the right key → 404, as if nothing were there.
- `cron.php` never returns client data. Its reply is only `{"ok":true,"jobs":{...counts...}}`.
- A lock file prevents two runs from overlapping. A `sent` log makes every job idempotent: a reminder is never sent twice,
  even if cron-job.org calls twice or retries.
- Each run must finish in under 20 s. Long work (e.g. a big Google sync) is split across runs.
- Every run writes `data/cron_last.json` (private folder) (time + result).
- cron-job.org's "notify on failure" emails Bruno if the job fails repeatedly.

**If cron-job.org ever goes away:** any other URL-pinger can replace it with the same URL and header (e.g. a scheduled
GitHub Action doing an HTTP call; KingHost only blocks FTP from GitHub, not web requests). Nothing in the panel changes.

**Done when**
- [ ] The cron-job.org job is created (done: job 9043938) and shows successful runs every minute for 24 h.
- [x] Call without the key → 404. Call with a wrong key → 404.
- [x] Two calls at the same moment → the second one exits immediately (lock), with no duplicate work.
- [ ] `cron_last.json` updates on every run.
- [ ] A failure test (temporarily break the job) triggers cron-job.org's failure email to Bruno.
**Evidence (2026-12-09, local, `tools/test_notify.py` part 3.2):** no key / wrong key / POST → empty 404; a second call while
one runs → `{"ok":true,"skipped":"em_andamento"}` at once; `cron_last.json` written on every run; the reply holds only
ok / jobs / ms; a job without settings says `desligado`; a failed job → 500. `cron_key` generated into the local
`private/secrets.json` (never shown). `tools/check_live.py --cron` tested against the local server (404 with a wrong key,
200 with the right one). The boxes above need the live job: Bruno creates it (guide Passo 5).
**Live (2026-12-09):** Bruno published the Phase 3 code (live `index-BXBA3NVk.js` = the local build, `sw.js` v2) and sent the
secrets. `check_live.py` → 28 ok, server settings `cron: True, push: True, email: False, agenda: False`.
`check_live.py --cron` → 4 ok: no key and a wrong key → empty 404; right key → 200
`{"email":"desligado","avisos":{all 0},"agenda":"desligado"}` in 12 ms, numbers only; two visits at the same moment → one
answered `em_andamento` (lock). Still open: the cron-job.org job (24 h of runs, failure email) and `cron_last.json` on the
server (private folder, not readable over HTTP).
**cron-job.org job (2026-12-09):** Bruno created the account and gave an API key (kept only in the gitignored
`private/cronjob_api_key.txt`). `tools/cronjob_org.py criar` created job 9043938: GET `…/painel/api/cron.php`, header
`X-Cron-Key` read from `secrets.json` (never printed), minutes 0/15/30/45 São Paulo, failure email on, responses saved.
`tools/cronjob_org.py historico` shows its runs. First live run: HTTP 200 in 7 s. Same day, at Bruno's request, switched to
**every 5 min** (`criar --min 5` → minutes 0, 5, …, 55). Still open: 24 h of successful runs and the failure-email test.

## Step 3.3 — Web push to clients
**Done when:** the app asks for permission only after a tap on "Ativar avisos" (never on load; iOS requires this, and only in the installed app).
Subscriptions are stored per client. A test push arrives on an installed iPhone and on Android. An expired subscription is removed automatically.
**Evidence (2026-12-09, local):**
- [x] `npm run test:push-ui` → 17 ✓ (Chrome, mock API): opening Conta does **not** ask for permission; only the tap on
  "Ativar avisos" does (once); subscribe / "Enviar um teste" / "Desativar" call `push.php`; a reload stays on without asking
  again; denied or already blocked → explains how to allow it, no button; push off on the server → no card; iPhone not
  installed → explains that the panel must be installed first; no sideways scroll, one-line button labels.
- [x] `python tools/test_push.py` part 3.3 (fake push service): subscriptions stored per login (`data/push/<login>.json`),
  endpoints outside the known push services / bad keys → 400; a test push reaches only that login's phones, decrypts with
  RFC 8291 and carries a valid VAPID JWT; **410 removes the subscription by itself**; max 10 phones per login; no VAPID → off.
- [x] VAPID keys generated into the local `private/secrets.json` (`tools/configurar_fase3.py chaves`, never shown).
- [ ] A test push arrives on an installed iPhone and on Android (Bruno, guide Passo 6). **Android ✓ (2026-12-09):** in-app
  test arrived; server test (`check_live.py --teste-push`, `Urgency: high`) at 16:01 → sent 2 (PC + phone), shown on the PC
  only; Bruno changed the phone's settings; 16:03 → arrived on the **locked** Android phone. iPhone still to test. Deploy + secrets done 2026-12-09:
  the server reports `push: True` (the Conta card itself not checked yet: needs a login on a phone).

## Step 3.4 — Notification rules
**Done when** each rule is tested with Teste:
- [ ] Post moves to "Para aprovar" → push "Tem post esperando sua aprovação" (detected by cron comparing with the last snapshot).
- [ ] Recording in 2 days → push with the time, the address and "veja o checklist".
- [ ] Bruno gives a recording a date → "Gravação marcada: …" (day, time, address); a new date → "Gravação remarcada: …".
  Added 2026-12-09 at Bruno's request (Decision log).
- [ ] Monday 08:00 → "Sua semana": number of posts and recordings.
- [ ] Each one is sent exactly once.
**Evidence (2026-12-09, local, `tools/test_push.py` part 3.4, clock set with `now.txt`, fake push service):** Monday 07:30 →
nothing (quiet hours 21:00–08:00); Monday 09:00 → approval to A and B, reminder (time, address, "veja o checklist") to A,
"Sua semana" ("N posts e M gravações até domingo.") to A and B, each only on its own phones; an answered or past post gets
nothing; a second run sends nothing again; Bruno re-sending a post for approval and changing a recording's time → new
messages (the weekly one not); push service error → not counted, sent on the next run; `sent.json` holds only ids and dates.
The 4 boxes stay open until tested live with Teste on real phones (guide Passo 6). Note: "Para aprovar" is detected with
an exactly-once key per post, not by comparing snapshots (Decision log).
**Evidence "marcada" (2026-12-09, local, `tools/test_push.py`, 46 ✓ in total, +9 new):** a login's first look records the
recordings that already exist without sending (also when a phone is turned on later for a login that already has
recordings); a new Confirmada recording → "Gravação marcada: <title>" with "sex dd/mm às 09:30 · <address>" and a link,
only to that client's phones, once; past recordings and requests without a date → nothing; a request that gets a date →
"marcada"; a new time → "Gravação remarcada". `test_notify` / `test_gcal` / `test_fase3_setup` still pass. Expiry checked
directly: keys of recordings still ahead and `base:` keys are not dropped after 120 days.
**Live (2026-12-09):** after Bruno's deploy, cron runs from 13:40 reply with `agendada` (new code). Bruno's test recording
was created at 13:36, so the 13:40 first look recorded it silently and no alert went out. Fix: the first look still
announces recordings **created in the last 30 min** (`PAINEL_FRESH_MINUTES`). `test_push.py`: a phone turned on for a login
with one old recording, one created 15 min ago and one 40 min ago → only the 15-min one arrives as "marcada" (46 ✓).

## Step 3.5 — Recordings → Bruno's Google Calendar
**Done when:** a Google service account (free) has write access to Bruno's calendar. Every 15 min, new or changed Gravações
are created or updated in that calendar, and deleted or archived ones are removed. "Google Event ID" is written back to Notion.
Tested: create, edit time, change address, delete.
**Evidence (2026-12-09, local: `python tools/test_gcal.py` → 23 ✓, fake Notion + fake Google):** one event per recording with a
Data, of every client; requests without Data skipped; "Google Event ID" written back; title "<brand> · <title>" (+ "(a
confirmar)" / "(remarcação pedida)"); São Paulo time; all-day end = next day; address, status, checklist and Notion link;
JWT RS256 with only the events scope; nothing called when nothing changed; time and address edits update; trashed or
Data-less recordings lose their event (and the Notion id is cleared); an event Bruno deleted in Google is recreated; a crash
never duplicates (fixed id). Bruno's other events are never touched. `tools/configurar_fase3.py google …` checks the real
access by creating and deleting a test event. **Open:** the service account (Bruno, guide Passo 3) and the live test with
Teste: create, edit time, change address, delete.

## Step 3.6 — Bruno's "Pedidos" page
Added 2026-12-09 at Bruno's request ("I will need to see those on my end as well", Decision log).
**Done when:** Bruno opens his own link (`/painel/a/<token>`) + PIN on his phone and sees every client's open request
(new recordings and reschedules) with the dates the client offered. From there he can confirm a date (time, duration,
address), keep the current date (reschedule) or decline (new request). The client sees the answer right away. A client
login never opens the page, and his login never opens a client's data.
**Evidence (2026-12-09, local):**
- [x] `python tools/test_admin.py` (fake Notion, temp private folder) → 45 ✓: off (404) without `admin` in `secrets.json`;
  login, wrong PIN / wrong token → same 401, 5 misses → 429 even with the right PIN; separate `painel_a` cookie: a client
  cookie, or a client cookie renamed to `painel_a`, → 401, and the admin cookie doesn't open `week.php`; PIN changed in
  `secrets.json` → session drops; list = exactly the open requests of every client; confirm writes Status + Data
  (São Paulo, end = start + duration) + Endereço and the client's `requests.php` drops it at once; answering twice,
  declining a reschedule, "manter" on a new request, a Confirmada recording, an unknown id → `ja_respondido`, nothing
  written; decline → Notion trash and gone for the client; bad id / date / time / duration / action → 400 / 422, nothing
  written; audit.log has the actions with ids only, no text and no token; the 5 real PHP answers pass
  `check-contract.mjs --dir`.
- [x] `npm run test:admin-ui` (Chrome, mock API) → 30 ✓: PIN screen without
  the client WhatsApp help; wrong PIN stays; list of 3; tap "Sexta, 18 de dezembro · Tarde" → form prefilled 18/12 14:00 →
  confirm sends date, time, duration, address; "Manter a data"; "Recusar" only after the confirm dialog (cancel sends
  nothing); empty state; "já respondido" message; push off → no card; "Sair" → link needed again; already logged in → the
  link skips the PIN; a client session doesn't open `/admin`; 320 px with the form open: no sideways scroll (date and time
  stack below 360 px, found by this test). Screenshots: `docs/screens/3.6/`.
- [x] `tools/configurar_fase3.py admin` (creates a 40-character link, asks a 4-digit PIN, refuses easy PINs, copies the
  link without printing it; `--novo-link`; `copiar-link-admin`) → `test_fase3_setup.py` all ✓. Deploy accepts `admin` only
  with that shape (`test_deploy.py`).
- [x] Regression (2026-12-09): build, fixtures, contract, all 8 UI suites, `php -l` on every API file, and the local PHP
  suites write / approve / suggest / requests / deploy / notify / push / gcal / setup / admin all pass; `prepush_check` clean.
  `test_access` / `test_endpoints` not re-run: they need the Teste clients seeded in the real Notion (removed after the
  last live run) and these steps don't touch their endpoints.
- [ ] Bruno runs `configurar_fase3.py admin`, deploys, sends secrets, opens his link on the phone and answers a Teste
  request (guide Passo 8).

## Step 3.7 — Push to Bruno's phone on each request
**Done when:** a client's "Sugerir gravação" or "Pedir remarcação" sends Bruno a phone notification with the client and the
offered dates; tapping it opens his "Pedidos" page. The client never waits for it.
**Evidence (2026-12-09, local, `tools/test_admin.py` part 3.7, fake push service, messages decrypted per RFC 8291):**
- [x] Bruno subscribes from his page (`admin.php push_subscribe`, phones stored under the all-zeros id no client has);
  a request → "Pedido de gravação: <brand>" with the dates; a reschedule → "Remarcação pedida: <brand>"; only his phones,
  never the client's; the message carries brand + dates only, not the client's text; the clients' cron job ignores his
  file; after "Desativar" nothing reaches his phone. Not tested: `sw.js` re-subscribing on `pushsubscriptionchange` (now
  posts to both `push.php` and `admin.php`; a browser can't trigger that event on demand).
- [ ] A real request from Teste reaches Bruno's phone (guide Passo 8).

## Step 3.8 — Offered dates as tentative events in Bruno's calendar
**Done when:** each date a client offered appears in Bruno's Google Calendar as a tentative, "free", grey event marked "?",
and disappears once he answers.
**Evidence (2026-12-09, local, `python tools/test_gcal.py` part 3.8 → 12 ✓, 35 ✓ in total):**
- [x] one event per offered date; tarde → 13:00–18:00, manhã → 08:00, "qualquer horário" → all day (São Paulo);
  tentative + transparent + grey; title and description say "not confirmed"; reschedule uses only the LAST block of dates
  and sits next to the still-dated recording; nothing called when nothing changed; changed dates update / remove the extra;
  answered or trashed request → its option events removed; the confirmed recording becomes the normal event; Bruno's
  other events untouched.
- [ ] Live with Teste once the Google service account exists (guide Passo 3 + Passo 8).

## Step 3.9 — Notion webhook: alerts ~1 min after Bruno edits
**What it is:** Notion calls `webhook.php` when a page changes. The panel notes "Bruno is editing page X" and marks its
cache to be read again, and answers at once. The cron (**every minute**, Bruno OK 2026-12-09) sends
"Para aprovar" and "Gravação marcada / remarcada" once that page had no event for 60 s ("settling"), so alerts arrive
~1–2 min after Bruno stops editing and a half-filled recording is never announced.
**How:** the verification token is accepted only inside a 30-min window opened with the cron key
(`tools/notion_webhook.py abrir`) and copied to Bruno's clipboard by `tools/notion_webhook.py token` (never printed). Every
event needs `X-Notion-Signature` = HMAC-SHA256(raw body, token). No work runs inside the webhook request (see Live below).
**Done when**
- [x] Tests: `python tools/test_webhook.py` (below).
- [ ] Deployed; subscription created and verified in Notion by Bruno (guide Passo 9); `notion_webhook.py estado` shows events.
- [ ] Live with Teste: a recording given a date → "Gravação marcada" on the phone within ~2 min; several quick edits → one alert.
**Evidence (2026-12-09, local, `python tools/test_webhook.py` → 29 ✓):** GET without / with a wrong cron key → empty 404;
verification token outside the window → 404, nothing stored; inside → stored, window closes, `estado` never shows it, a
second token → 404; events without / with a wrong / made-up signature → 404, PUT → 404, `comment.created` → 200 ignored;
a valid event → 200 at once; a cron run right after → the recording "esperando" (and the cache already re-read); after the
wait → "Gravação marcada" once; two quick edits → the first wait sees a newer event and does nothing, the last sends one
alert; a post set to "Para aprovar" → cron waits during the edit, then sends once and the webhook's own wait doesn't repeat
it; `webhook.json` / `webhook_pages.json` hold no client text. All other suites still pass (push, notify, gcal, admin,
requests, approve, suggest, write, fase3_setup, deploy 86).
**Live (2026-12-09):** subscription created and verified by Bruno (token arrived in the window; `estado` → configurado).
Events arrive (`page.properties_updated` 14:15:59) and the run after the wait worked, **but** the 65-s wait inside the
webhook request held one of KingHost's few PHP processes: `health.php` took 35 s and the cron-job.org run at ~14:15 failed
(no answer in 30 s). Fix: no waiting on the server; the webhook only records the event and expires the cache, and the cron
does the sending after the settle time. `test_webhook.py` rewritten (the event answers in < 1.5 s, cron waits during edits,
two edits 1.2 s apart → one alert with the final time, without events the cron sends as before) → all ✓; push / notify /
gcal / admin still pass. Bruno's test recordings couldn't alert anyway: "rec" had no Status, "teste gravação" no Cliente.

---

# Phase 4 — Later (each starts only with its own scoping)
- **Instagram metrics:** each client needs an Instagram Business or Creator account linked to a Facebook Page, plus a free Meta app. Tokens must be refreshed every 60 days.
- **Store apps:** wrap the PWA with Capacitor if clients ask. Costs US$99/yr (Apple) + US$25 (Google), and needs a Mac or a cloud build.

---

## Decision log
| Date | Step | Decision / change | Why |
|---|---|---|---|
| 2026-12-08 | scoping | No client email stored; client notifications are web push only | Bruno: email login not needed |
| 2026-12-08 | scoping | Separate repo, deployed into `/painel/` | Q34 |
| 2026-12-08 | 0.1 | Q1: no visibility checkbox. Every post with a Cliente is visible to that client. | Bruno: "no need". Consequence: internal ideas must stay without a Cliente until ready (R6). |
| 2026-12-08 | 0.1 | Q2: post status "Gravação" = waiting to be recorded | Bruno |
| 2026-12-08 | 0.1 | Q6: portable PHP in `tools/php/` is required for local testing | Bruno: "yes, must" |
| 2026-12-08 | 0.1 | Q8: 3 pilot clients, names in `private/pilots.json` (3 clients, so isolation between them is tested for real) | Bruno |
| 2026-12-08 | 0.1 | Q3: posts may have only a day; shown as "horário a definir" | Bruno |
| 2026-12-08 | 0.1 | Q4: no history limit; clients scroll back to the start | Bruno |
| 2026-12-08 | 0.1 | Q5: calendar subscription (ICS) = recordings only | Bruno |
| 2026-12-08 | 0.1 | Q7: repo `mendeiner/painel-clientes`, public → added R12 + pre-push check | Bruno |
| 2026-12-08 | 0.1 | Q9 deferred to step 3.1 | agreed |
| 2026-12-08 | 0.2 | Secrets stored ABOVE the web root in `/painel_private/` (FTP path), not in `/painel/api/_private/` | Test showed the folder above `/www` is reachable by FTP and PHP but not public (R3) |
| 2026-12-08 | 0.2 | Panel `.htaccess` forces HTTPS | `http://` is served without redirect on KingHost |
| 2026-12-08 | 0.2 | Scheduler = cron-job.org (free), every 15 min, secret header, idempotent jobs. KingHost cron not needed. | Bruno: "use it if it makes the job easier, just document it" |
| 2026-12-08 | 0.2 | Removed 220 macOS junk files (`._*`, 4 KB each) from the live portfolio on KingHost; site verified after | Bruno approved. Not part of the panel, but same server. |
| 2026-12-08 | 0.3 | Notion API pinned to `2026-12-01` (checked in Notion's docs). Queries use `/v1/data_sources/{id}/query`. In this version lists return only the title unless `filter_properties` is sent, so the PHP must request the properties it needs. | R4 |
| 2026-12-08 | 0.3 | Secrets file is `secrets.json` (not .php), read by both PHP and the Python tools. Locally in `private/`, on the server in `/painel_private/` above the web root. | One format for both languages; safe because it's outside the web root (0.2) |
| 2026-12-08 | 0.3 | Use an internal **connection** with access to the "Painel de Clientes" page only, not a personal access token | A personal token acts as Bruno across the whole workspace; a connection only reaches the shared page (least privilege for a token sitting on a web server) |
| 2026-12-08 | 0.3 | Deleted 589 macOS junk files (`._*`, `.DS_Store`) from the local portfolio-v3 folder. None were tracked by git; this also fixed git's "non-monotonic index" errors. | Bruno approved |
| 2026-12-08 | 0.3 | Notion databases and test data created through the Notion MCP instead of by hand (guide Passos 1, 2, 6) | Bruno asked; less error-prone. The panel's server key is still a separate, limited connection (Passos 3–5). |
| 2026-12-08 | 0.3 | Notion returns datetimes in UTC (`2026-12-09T17:00:00.000Z` for 14:00 BRT). The PHP must convert to America/Sao_Paulo before grouping by day. | Seen in the test recording; adds to step 1.4 checks |
| 2026-12-08 | 0.3 | Bruno has TWO Notion workspaces named "Espaço de Mendeiner". The panel lives in the one with page "Painel de Clientes" (IDs starting `4308ef00-93cd`). The other one only has an empty "Painel de Cliente" page. | A connection only sees its own workspace; this caused the first failed check |
| 2026-12-08 | 0.4 | Local API port 8797 (not 8787) | 8787 is used by another Python program on Bruno's PC |
| 2026-12-08 | 0.4 | React Router **7** (`react-router`) instead of 6 | v6 has open-redirect and ReDoS advisories with no v6 fix; panel had no routing code yet. Note: portfolio-v3 still uses v6 (not touched). |
| 2026-12-08 | 0.4 | Added `G:/Bruno/CLAUDE/_PAINEL_CLIENTES` to git's global `safe.directory` | G: is exFAT (no file owners); same exception portfolio-v3 already has |
| 2026-12-08 | 0.4 | `dev.mjs` stops both servers when either one stops | First run left an orphaned Vite process that blocked the next start |
| 2026-12-08 | 0.4 | `npm run dev:mock` deferred to step 1.1 | It needs the fixtures that 1.1 creates |
| 2026-12-08 | 0.5 | Launcher app built now (Git + checks + local preview), not in 1.9 | Bruno: needs an app to commit, like the portfolio launcher |
| 2026-12-08 | 0.5 | Pilot client names moved out of ROADMAP into `private/pilots.json` (gitignored); the scan blocks them | Repo is public; CLAUDE.md rule |
| 2026-12-08 | 0.5 | Commits authored as `mendeiner` with GitHub's no-reply email (repo-local config only) | Public repo: don't expose a personal email. Portfolio commits used an old Mac identity. |
| 2026-12-08 | 0.5 | Launcher is thread-safe (queue) and DPI-aware | Smoke test showed Tk errors from worker threads and a clipped button on scaled displays |
| 2026-12-08 | 1.1 | The API sends stable **codes** for statuses and platforms (`para_aprovar`, `ig_reel`), not Notion labels. The app owns the PT-BR labels. | Renaming a Notion option can't silently break the app (R5). Labels never leave the server. |
| 2026-12-08 | 1.1 | Items with no **Data** are hidden everywhere, like items with no Cliente | They can't be placed on a week or month. Treated as drafts. |
| 2026-12-08 | 1.1 | Login with an inactive client = the same 401 as a wrong PIN. `403 acesso_suspenso` only for an existing session. Unknown item / other client / no Cliente = the same 404. | Reveal nothing about which tokens or items exist (R7) |
| 2026-12-08 | 1.1 | Added error shapes 400, 405 and 500 beyond the planned 401/403/404/429/502. POSTs require `X-Painel: 1` from Phase 1 (login/logout), not only in 2.1. | Malformed input and config errors need a defined answer. A cheap CSRF guard on login. |
| 2026-12-08 | 1.1 | Fixtures are **generated** from one fake dataset (`scripts/fixtures-data.mjs`) and serve as golden files: step 1.4 compares the PHP output to them. The mock API uses the same code. | One source of truth for the rules (week bounds, midnight crossing, sort order). No hand-edited JSON drifting apart. |
| 2026-12-08 | 1.1 | ICS times are written in UTC (`…Z`) with no VTIMEZONE block | Simplest valid form. Every calendar app converts to local time. |
| 2026-12-08 | 1.2 | Runtime data (cache + log) lives in the private folder next to `secrets.json`: `/painel_private/data` on the server, `private/data` locally. Not in `/painel/api/_data`. | Vite copies `public/` into `dist/`, so a cache under `public/` ended up in the build with tokens and PINs (caught before any deploy). Outside the web root it can't be served or deployed. The `.htaccess` 403 rule for `api/_data` stays as a second lock. Affects 1.9 (no `_data` to protect from deploys). |
| 2026-12-08 | 1.2 | Sort order of titles = plain character order (not pt-BR collation), in both JS and PHP | KingHost/local PHP has no `intl`. Only matters for two items at the same minute. |
| 2026-12-08 | 1.2 | Cache = 1 file per query: `clientes`, `posts_<client>`, `gravacoes_<client>` (all of a client's items, no date filter). Week, month and item are computed from them in PHP. | 3 Notion requests per client per minute at most. "No history limit" (Q4) for free. Fine for 1–5 clients (R9). |
| 2026-12-08 | 1.2 | Linked posts of a recording come from Posts.Gravação, not Gravações.Posts | The client's posts are already loaded, and relation lists in query results are capped at 25 |
| 2026-12-08 | 1.2 | The "renamed property" test is simulated (the code asks for a name Notion no longer has), not done by renaming in the real Notion | Same request and same Notion answer as a real rename, without touching the live databases. A real rename can be tried in 1.10 if Bruno wants. |
| 2026-12-08 | 1.3 | The session fingerprint covers the PIN **and the Token**. HMAC-keyed, so the cookie can't be used to guess the PIN offline. | Regenerating a leaked link (new Token) also logs out every phone. Note: restoring the OLD PIN/Token revives old cookies. |
| 2026-12-08 | 1.3 | Session lasts 90 days from login (not sliding). The cookie is not `Secure` only on localhost/127.0.0.1. | Simple and predictable. Local dev runs on plain http. |
| 2026-12-08 | 1.3 | Brute-force limit per token **string** (stored as an HMAC, never the token). An inactive client's login counts as a wrong PIN. No per-IP limit. | Unknown and real tokens behave identically (R7). Guessing a 32-char token is not feasible, so per-IP adds little. |
| 2026-12-08 | 1.3 | `tools/test_access.py` edits the fictitious "Teste" client in Notion (PIN, Ativo) during the test and always restores it | Tests the real "PIN changed" / "Ativo unticked" flow end to end. Teste is not real client data. |
| 2026-12-08 | 1.4 | `test_endpoints.py` tests two edge cases for real in Notion on fictitious data: it creates a Sunday 23:30 Teste post (then moves it to the trash) and links Teste B's post to a Teste recording (then unlinks it) | Proves the UTC→São Paulo conversion and the cross-client filter end to end, not only in code. The trashed test post stays in Notion's trash until Notion empties it. |
| 2026-12-08 | 1.4 | `start` / `ym` must be real dates in the years 2000–2100, otherwise 400 | Rejects junk early. Q4's "no limit" is about the client's history, which this range covers. |
| 2026-12-08 | 1.5 | The client's link token is remembered on the phone (localStorage). An expired session, or opening "/", returns to THEIR PIN screen. "Sair" forgets it. | Clients never have to find the WhatsApp message again. It also helps R1 (the installed app opening without the link). Forgetting it on "Sair" protects shared phones. |
| 2026-12-08 | 1.5 | Logged-in pages are on paper (#FFFEFE) with a navy header and bottom tabs. The PIN and message screens are full navy. | App-like and readable for content. The brand colors stay dominant. |
| 2026-12-08 | 1.5 | Added `playwright-core` (dev only, no browser download) + `npm run screens`. Screenshots are gitignored (`docs/screens/`). | Repeatable screenshots for every 🔒 UI step. Kept out of the public repo to avoid churn. |
| 2026-12-08 | 1.5 | Month grid, week calendar row, day lists and item rows moved forward from 1.6 into 1.5. 1.6 keeps: post and recording details, WhatsApp button, copy caption, empty/loading/error polish. | Bruno: "calendar has to look like a calendar". The look can't be approved without it. |
| 2026-12-08 | 1.5 | Font = **Montserrat only**. The logo is "bruno / edita" in Montserrat Black, lowercase, with a round signal-red dot (stacked on full screens, one line in the header). Anton, Trykker and the asterisk mark are dropped from the panel. CLAUDE.md brand line updated. | Bruno: "montserrat is the correct font" + sent the logo. Replaces the 0.4 choice of copying the portfolio's Anton/Trykker. |
| 2026-12-08 | 1.5 | Calendar content (look review): time bars (max 2 + "+N") in month and week cells; red = waits for approval, solid navy = recording, light navy = post; card left edge matches; all 5 status chips; "A gravar" replaces the post status label "Gravação" in the app only (Notion unchanged); no fading of the past; month day → bottom sheet; "Neste mês" list under the grid (Claude's recommendation, Bruno: "do it"); week day → scroll. | Bruno, question by question (/grilling). Red keeps one meaning in bars: "needs your attention". "Gravação" no longer means two things on one screen. |
| 2026-12-08 | 1.8 | New "Conta" tab/page: calendar subscription, install, WhatsApp and Sair live there; Sair leaves the header. | Bruno: the calendar card "should be in a config page or account page". |
| 2026-12-08 | 1.8 | The manifest gets a start_url after all: "./" in the static file, and a per-client manifest (`api/manifest.php?t=<link token>`, start_url = /painel/c/<token>) that the app links once it knows the client's link. | Tested: Chrome reports "start-url-not-valid" and will not install without one. The goal of R1 (the icon opens the client's own link) is kept. |
| 2026-12-08 | 1.8 | "Lighthouse installable" is checked with Chrome's own installability check (`Page.getInstallabilityErrors`, the check Lighthouse ran), automated in `npm run test:pwa`. | Lighthouse 12 removed the PWA category; installing new tools was also blocked in this environment. |
| 2026-12-08 | 1.7 | The real Apple / Google Calendar subscription check moves from 1.7 to 1.9 (first deploy). 1.7 is validated with the online validator on the public test file (GitHub raw). | Google and Apple fetch the calendar from their own servers, so it must be on brunoedita.com.br. An early FTP upload would be a deploy before the deploy step. Bruno: "ok". |
| 2026-12-08 | 1.5a | Stories = ONE Posts row per brand per day with number fields "Stories" + "Stories postados" (no attachment), not one page per story. Fixed brands: Notion repeating template. Notion views are only for Bruno's own screen (the API never reads them). The 18 single-story test pages went to the trash; 3 stories rows replace them. | Bruno: marking each story as posted was a chore and ~24 rows/day would clutter Notion; volume is ~2 stories per brand per day. |
| 2026-12-08 | 1.5a | Privacy line corrected: a brand with its own Token is ALSO its own login (sees only itself); its owner still sees it. Brands are one level deep and must be Ativo to show. An empty Cor gets the first unused color. | The old line "never shown through two logins" contradicted the Done-when ("a brand row with its own Token still works as its own login"); the Done-when matches the approved design (Teste Café has its own login in the test data). |
| 2026-12-08 | 1.5a | New step: one login covers several brands (Clientes.Conta / Marcas, optional Cor), shown together in one calendar with brand colors and a filter. The day cell becomes per-brand counts and markers, and stories collapse into one row. 1.5 stays approved as the base. | Bruno: "3 clients living in the same calendar" (one owner, several brands) + volume "6 stories, 1 post and 1 reel every day". The 2-bar cell cannot show ~24 items/day. Supersedes the fixed decision "filters every response to ONE client": now one ACCOUNT (a login + its brands). |
| 2026-12-09 | 1.9 / 1.10 | All test data removed from Notion (moved to trash, recoverable 30 days): 6 Teste clients, 15 Teste posts + "Ideia interna", 4 test recordings incl. "A". Kept: the pilot account login with brands its 2 brands (and its recording). The 1.9 calendar check and the 1.10 phone test now use the the pilot account link instead of Teste; the Teste-based scripts (`test_access.py`, `test_endpoints.py`, `seed_teste_marcas.py`) need their fixtures re-seeded before they can run again. | Bruno: "remove tests first of notion" |
| 2026-12-09 | 1.9 → 1.10 | Step 1.9 closed with the Apple Calendar subscription moved to 1.10. Google Calendar subscription confirmed working; live ICS checked locally (format) instead of the online validator. | Bruno has no iPhone at hand now; 1.10 already tests the subscription on a real iPhone. The online validator would receive real client data (pilot account). |
| 2026-12-09 | 1.11 | Pilot started before 1.10 is signed off (Android/iPhone checks still open). Pilot = ONE login (the pilot account) that sees its 2 brands, not 3 separate clients. Bruno fills the posts. The second brand's Notion name added to `private/pilots.json` for the pre-push scan. | Bruno: "1.11 now"; chose one login. Consequence: isolation between real clients isn't exercised by this pilot (it was tested with Teste / Teste B in 1.3–1.5a). |
| 2026-12-09 | 2.1 | Writes answer `403 sem_permissao` the same way for another client's item, an unknown id, a trashed page or a page of another database; ownership is read live from Notion (`GET /pages/{id}`), not from the 60 s cache. Writes REQUIRE the Origin header (reads/login only check it when present). | Reveal nothing (R7). A post unlinked from a client a few seconds ago must not still be writable. Browsers always send Origin on fetch POSTs. |
| 2026-12-09 | 2.1 | Write tests use a fake Notion (in `tools/test_write.py`) and a temp private folder via `PAINEL_TEST_PRIVATE`, honored ONLY under PHP's built-in server (`PHP_SAPI === 'cli-server'`); never on KingHost. | The real Notion now has only real client data; tests must not write to it. |
| 2026-12-09 | 2.2 | The client's answer goes in "Aprovação" / "Comentário do cliente" / "Respondido em"; the post's **Status is never changed by the panel**. An answered "Para aprovar" post is sent as `aprovado` / `ajuste_pedido` (new codes). To ask again, Bruno sets "Aprovação" back to Pendente. Aprovar also takes an optional comment and a confirm tap. Comment limit 1000 characters. | Bruno stays in control of the workflow (he moves the post to Agendado). A stray tap must not approve a post. The client must see their answer was received even before Bruno acts on it. |
| 2026-12-09 | 2.0–2.2 | Phase 2 (2.0 → 2.2) was done while 1.10 (🔒 real-device checks, no sign-off yet) and 1.12 are still open and 1.11 (pilot) is in progress. 1.10 and 1.12 stay open and must be closed before 2.5 (Pilot round 2). Nothing from Phase 2 is deployed yet. | Bruno: go. Logged after the fact: the 2026-12-09 code review found the out-of-order start missing from this log (CLAUDE.md rule). |
| 2026-12-09 | 2.1 / 2.2 | Code review fixes. (1) After a write the account cache is **updated, never deleted**: the post as Notion returned it is put into the cached list and kept over every fresh fetch for 60 s, and a fetch that started before a write without rows is not saved. The 2.2 Done-when "cache … is cleared" now means "updated". (2) Brand ownership for writes is also read live (`Ativo` + `Conta` of the brand row), not from the 60 s client list. (3) Links: backslash or a non-plain host refused. (4) Write body cap 16 KB; too large = `422 field:text`. (5) Deploy: TLS certificate verified before login (CNAME → `*.kinghost.net`, intermediate from AIA in `private/ftp_ca.pem`, partial chains off); after a failed file, index.html / sw.js / manifest are not sent. | Deleting the cache removed the stale fallback (R9: 502 after a write that succeeded), and a read already running could put the old status back for 60 s. A brand moved or deactivated a moment ago stayed writable. `https://evil.com\.instagram.com` passed the allow-list but opens evil.com. The FTP password went over TLS that accepted any certificate. A failed asset could go live with an index.html that needs it (blank app). |
| 2026-12-09 | 2.3 | Step 2.3 done while 1.10 / 1.12 are still open and 1.11 is in progress, under the 2.0–2.2 decision above (gate = 2.5). Nothing from Phase 2 is deployed yet. | Bruno: "next step". The first steps not done (1.10, 1.11) are Bruno's on real phones / with the pilot; 1.12 needs his OK to touch portfolio-v3. |
| 2026-12-09 | 2.3 | Suggestions: one endpoint `suggestions.php` (GET list, POST create). New **4th tab "Sugestões"** (Semana · Mês · Sugestões · Conta), not a row inside Conta. The panel writes "Título" itself (the idea's 1st line ≤ 80 characters, or "Link do Instagram" …) and Status "Recebida". Type required; link or idea required (or both); idea ≤ 1000 characters. Accounts with several brands pick the brand in the form (default: the brand filter, else the login). "Post gerado" is shown only when it is a dated post of the same account. Status chips are navy/grey, never red. | Sending a reel is a main client action, so it gets a tab (all 4 labels fit at 360 px). Notion needs a title and Bruno shouldn't have to type one. Red keeps one meaning (1.5). Showing another client's post would leak it (R7). |
| 2026-12-09 | 2.4 | Step 2.4 done under the same out-of-order decision (gate = 2.5). Bruno, while away: "don't stop until you finish all steps … review yourself each step and do better" → Claude works through every step it can do alone without stopping to report between them, then reviews them. Still asked first, every time (CLAUDE.md): FTP deploy, GitHub push, real Notion writes, portfolio-v3. So 2.4 is committed locally only, and the steps after it wait: 2.5 is Bruno's pilot (🔒), 3.0 needs FTP, 1.10 / 1.11 / 1.12 need Bruno. | Bruno's instruction (2026-12-09). The approval rules are his standing rules and the user's message didn't lift them. |
| 2026-12-09 | 2.4 | Recording requests: a new request is a Gravação **without Data** (not on the calendar or the ICS until Bruno sets the Data); a reschedule keeps its Data. Reason / what to record is required, plus 1–3 dates from today to +366 days, each with an optional period (manhã / tarde / noite). Only "Confirmada" / "A confirmar" recordings that haven't started can be rescheduled from the panel; anything else → "fale com o Bruno". "Pedido do cliente" is only for Bruno (never returned to the app). Pending requests show on this week's Semana as "Aguardando confirmação" and the way in is "Sugerir uma gravação" at the end of Semana (no 5th tab). "Remarcação pedida" chip changed from red to neutral dashed navy. | A date the client merely offered must not look booked (also in Google / Apple Calendar). Bruno stays the one who books. Red keeps one meaning: "needs your attention" (1.5), and these wait for Bruno. Four tabs already fill 360 px. |
| 2026-12-09 | 2.4 review | Fixes from the self-review of 2.2–2.4: (1) after a write whose Notion answer can't be read, the cache was expired by setting `fetchedAt = 0`, so a stale fallback reported `meta.updatedAt` / ICS `DTSTAMP` in 1970 → the real read time is kept (`dataAt`). (2) Action buttons broke onto two lines at 360 px ("Confirmar aprovação", "Enviar sugestão") and 320 px → labels never wrap; two buttons stack when they don't fit. New `npm run test:labels`. | Found while reviewing; both checks were run against the old code and fail there. 360 px is a common Android width. |
| 2026-12-09 | 1.9 tooling | `deploy_ftp.py` ignored unknown options, so `--help` or a typo like `--simula` ran a **real** deploy. Claude ran `deploy_ftp.py --help` by mistake: it passed the Notion schema check (read-only) and then hung at the hidden password prompt (no `FTP_PASSWORD`, no `private/ftp_password.txt`; on Windows, input from NUL counts as a terminal), and was stopped there. It never logged in: the live `api/requests.php` still gets the HTML fallback while `api/session.php` answers JSON 401. Fix: unknown options stop with exit 2 before anything runs, `-h` / `--help` prints the usage, and the password is only asked when both input and output are a terminal. +10 checks in `tools/test_deploy.py` (79 ✓; 10 fail on the old script). | A deploy must only ever start from the exact command. Reported to Bruno right away. |
| 2026-12-09 | tests | Teste data in Notion is now **seed → test → remove**: `tools/seed_teste.py` creates every Teste record from `scripts/fixtures-data.mjs` (one source for fixtures and Notion; new tokens / PINs for the 3 logins, never printed), `tools/test_access.py` / `test_endpoints.py` / new `test_live_writes.py` run, then `seed_teste.py --remover` trashes them. `--remover` only touches the 6 Teste clients by exact name, pages whose Cliente is **only** Teste clients, and "Ideia interna" with no Cliente. `tools/seed_teste_marcas.py` removed (replaced). | Bruno wants the pilot's Notion clean ("remove tests first of notion"), but the live tests need the data. Notion can't list trashed pages, so restoring the old ones wasn't possible; rebuilding from the fixtures keeps Notion and the golden files identical. |
| 2026-12-09 | tests | `seed_teste_marcas.py` sent to the trash **every** post whose title contained ": story " (an old 1.5a clean-up), so a real post like "Loja X: story de Natal" would have gone too. Narrowed to the exact Teste titles before running, then the script was replaced (row above). It never ran with the broad rule on pilot data. | Found before running it on the pilot's Notion. |
| 2026-12-09 | 1.12, 3.0–3.5 | Built **all of Phase 3 and 1.12 out of order**, while 1.10 (🔒 real phones), 1.11 (pilot) and 2.5 (pilot round 2) are still open. Everything is tested locally only; nothing is deployed, and each Phase 3 part stays **off** on the server until its setting is in `secrets.json`. Every step stays 🟨 until its live checks pass. | Bruno: "DO all other needed steps … You have full autonomy". Live checks need Bruno (FTP password, cron-job.org account, Google account, real phones). |
| 2026-12-09 | 1.12 | The portfolio change is delivered as `docs/portfolio-1.12.patch` (checked with `git apply --check`), not applied. | Editing `portfolio-v3` needs Bruno's OK each time (CLAUDE.md); the edit was refused while Bruno was away. |
| 2026-12-09 | 3.0 | No PHP library folder for web push: RFC 8291 encryption and RFC 8292 VAPID are done with PHP's own `openssl` + `hash_hkdf` (`lib/webpush.php`). They match the RFC 8291 example byte for byte and are checked against Node's crypto (`tools/webpush_check.mjs`). | KingHost already has openssl / curl / gmp (0.2). No third-party code to upload or keep updated. |
| 2026-12-09 | 3.0 / 3.1 | Email = authenticated SMTP to `smtp-vip.kinghost.net:587`, STARTTLS required, certificate verified. `smtp.brunoedita.com.br` is only a CNAME for it, and the certificate is for `*.kinghost.net`, so that name fails verification (checked: no login, nothing sent). Port 465 also works. `mail()` stays possible (`"transport":"mail"`) but isn't the default. | The password never travels in clear text; `mail()` gives no error when mail is lost. |
| 2026-12-09 | 3.1 | **brunoedita.com.br has no SPF record** (DMARC exists with `p=none`; MX = KingHost). Bruno adds `v=spf1 include:_spf.kinghost.net ~all` and turns on DKIM (guide Passo 2). | Without SPF, alerts are likely to go to spam (3.1 "Done when"). |
| 2026-12-09 | 3.1 | Alert emails are sent **after** the client's answer (`fastcgi_finish_request` + shutdown), from an outbox file. A failed send never fails the client's action; cron retries every 15 min, max 20 tries, then `outbox/falhou/`. | The client never waits for SMTP; nothing is lost if SMTP is down. |
| 2026-12-09 | 3.2 | `cron.php` answers **500** when a job throws, and the run is visible in `data/cron_last.json`. `?job=…` runs one job; `?job=email&teste=1` sends a test email. `tools/check_live.py --cron` / `--teste-email` make one real visit (key read from `secrets.json`, never shown). | cron-job.org only counts non-2xx as failures, so its failure email needs a 500. |
| 2026-12-09 | 3.3 | Push subscriptions only to known push services (FCM, Mozilla, Apple, Windows; https only), max 10 phones per login, 404/410 removes a phone. The service worker opens only `/painel/` URLs. | No SSRF through a fake "endpoint"; no open redirect from a notification. |
| 2026-12-09 | 3.4 | Push quiet hours **21:00–08:00** (São Paulo): messages wait for 08:00. "Sua semana" is not sent for an empty week. "Para aprovar" is detected by an exactly-once key per post and answer (`data/sent.json`), not by a snapshot diff. A message no phone received is retried on the next run. | Nobody gets a push at night; one key file is simpler than snapshots and also covers "sent exactly once". |
| 2026-12-09 | 3.4 | New push rule **"agendada"**: when Bruno gives a recording (Confirmada / A confirmar) a date today or later, the client gets "Gravação marcada: …"; a new date → "Gravação remarcada: …". Key `agendada:<id>:<start>`. The first time a login is looked at (`base:agendada:<login>`), existing recordings are marked as sent without sending. These keys don't expire while the recording is still ahead. Same tag as the 2-day reminder, so the phone keeps only the newest of the two. | Bruno: "I will also need to send notifications when I schedule a Recording". The baseline stops a flood when this goes live or when a client turns alerts on. |
| 2026-12-09 | 3.5 | Google event id is **fixed** per recording (`painel` + Notion id): a crashed run can't duplicate, and only the panel's own events are ever touched. Recordings without Data (requests) are not on the calendar. | Idempotent sync without a database. |
| 2026-12-09 | 3.x tooling | Optional secrets `cron_key`, `alert_email`, `vapid`, `google` are accepted by the deploy with a shape check. `tools/configurar_fase3.py` writes them (tests the email / Google access first, never prints a secret, restores the file if the result would fail the deploy check). `cron_key` and the VAPID keys were generated into the local `private/secrets.json`. Test hooks `PAINEL_TEST_SMTP_CA`, `PAINEL_TEST_PUSH_ORIGIN`, `PAINEL_TEST_GOOGLE` and `<private>/now.txt` work only under PHP's built-in server, like `PAINEL_TEST_PRIVATE`. | Bruno sets up Phase 3 without hand-editing JSON (a Google private key is multi-line). |
| 2026-12-09 | tooling | `prepush_check.py` "chave privada" now needs key **content** after the PEM header (a line break, real or written as `\n` in JSON, then 40+ base64 characters). Tested: real RSA and EC keys, CRLF, keys inside JSON are still blocked. | The header alone was flagged in code that builds a PEM (`lib/webpush.php`) and in a fake test key (`AAAA`); neither is a secret. |
| 2026-12-09 | 3.6–3.8 | New steps at Bruno's request: he answered "Notification on my phone, Admin page in the panel, Suggested dates in my Google Calendar" to "where will I see the events clients want to schedule?". A Notion view "Pedidos dos clientes" (Gravações filtered by the two request statuses, sorted by Data) was also created. | Before this, requests were visible only in Notion and by email. |
| 2026-12-09 | 3.6 | Bruno's login = his own link `/painel/a/<40 chars>` + PIN in `secrets.json` (`admin`), **separate cookie** `painel_a` signed with a different prefix (`adm|`), same rate limit and lockout as clients. His phones live under the id `000…0` (push files accept only hex ids). | A client session can never become an admin one (or the reverse), and the page stays off until configured. |
| 2026-12-09 | 3.6 | "Recusar" (new requests only) moves the Notion page to the **trash** (recoverable 30 days) and removes it from the client's cached list at once; reschedules can only be confirmed with a new date or kept. Bruno tells the client by WhatsApp. | No new status needed in Notion; a declined reschedule = keep the date. |
| 2026-12-09 | 3.8 | Requests now DO reach the calendar, but only as tentative, free, grey "?" events per offered date (ids `painel<id>o1..o3`), removed once answered. Period hours: manhã 08–12, tarde 13–18, noite 18–22. This amends the 3.5 row "requests are not on the calendar". | Bruno sees the offered dates next to his real schedule without blocking it. |
| 2026-12-09 | 1.1 / 3.6 | `check-contract.mjs`: fixtures under `admin/` are exempt only from the client-isolation rules (other clients' ids, brand, `notionUrl`), because Bruno's page lists every client by design. All other checks still apply. | Isolation rules exist to protect clients from each other, not from Bruno. |
| 2026-12-09 | 3.2 | cron-job.org job **created through its API** (`tools/cronjob_org.py`, API key only in `private/cronjob_api_key.txt`) and set to **every 5 min** instead of 15. Mail retries raised from 20 to 60 tries so the retry window stays ≈ 5 h. | Bruno asked Claude to create the job and for faster alerts ("why 15 minutes?"). Each run is small (a few Notion reads); the 60-s cache makes anything under 1 min useless. |
| 2026-12-09 | 3.9 | New step: **Notion webhook** (`webhook.php`) triggers the push rules + Google sync ~1 min after Bruno stops editing; cron every 5 min stays as backup. Settling = no alert for a page with a Notion event in the last 60 s. The token is received only in a 30-min window opened with the cron key. | Bruno: "I do a recording on Notion, and instantly appears?" Notion sends the first edit at once and groups later ones ~1 min after, so without settling a half-filled recording would be announced. |
| 2026-12-09 | 3.4 | The "agendada" first look no longer silences recordings created in the last 30 min. | Bruno's live test: he created a recording 4 min before the deploy, and the anti-flood baseline swallowed it ("I didn't get the notification"). |
| 2026-12-09 | 3.9 | Webhook no longer waits/runs jobs in its request; it only records the event (+ cache expiry). Sending moves to the cron, proposed **every minute** (cron-job.org free allows it; change needs Bruno's OK). | Live: a 65-s wait per event blocked KingHost's PHP processes (health 35 s, a cron run timed out). |
| 2026-12-09 | 3.2 / 3.9 | cron-job.org job 9043938 switched to **every minute** (`cronjob_org.py criar --min 1`); mail retries 60 → 300 (still ≈ 5 h). | Bruno: "yes, switch to every minute". The webhook only marks pages as being edited, so the cron does the sending; each run takes ~3–5 s. |
| 2026-12-09 | 3.3 | Pushes go out with **`Urgency: high`** (was `normal`). New `cron.php?job=avisos&teste=1` / `tools/check_live.py --teste-push`: a "Teste do painel" push to every phone signed up, answer = counts only. | Live: the cron sent "Gravação marcada" at 15:45 (`enviados: 1`, accepted by the push service) but it didn't show on Bruno's phone, while in-app tests (phone awake) did. RFC 8030: `normal` may be held while the device is idle; panel alerts are user-visible messages. The server test lets Claude send one without a client session. |
| 2026-12-09 | 3.3 | Service worker v3: notifications with a tag use **`renotify: true`**. | Live: "Gravação remarcada: rec" reached Bruno's PC but did not ring on the Android phone, while server tests (another tag) did. Android replaces a same-tag notification silently unless renotify is set; the 15:45 "Gravação marcada: rec" was still in the tray. |
