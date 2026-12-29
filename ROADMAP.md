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
6. **Evidence of finished steps** lives in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md), to keep this file readable.

Status values: `⬜ not started` · `🟨 in progress` · `✅ done` · `⛔ blocked` · `⏸ skipped for now by Bruno`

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
| 1.10 | Real-device verification 🔒 | Bruno + Claude | 🟨 Android checked 2026-12-23; OK Bruno received; open: next-day login (2026-12-24). iPhone → 4.2 |
| 1.11 | Pilot with the 3 pilot clients 🔒 | Bruno | ⏸ skipped for now (Bruno, 2026-12-23); not done. App and message ready; missing: coming content |
| 1.12 | "Área do cliente" link on portfolio | Claude (needs FTP OK) | ✅ live, checked 2026-12-23 |
| 1.13 | One login address + 6-digit code | Claude (Notion codes + upload need Bruno's OK) | 🟨 live; login checked on Bruno's phone 2026-12-23. Open: sending the code to the client, waits for the pilot (1.11 ⏸) |
| 2.0 | Notion schema for client actions 🔒 | Bruno | ✅ |
| 2.1 | Safe write path (PHP → Notion) | Claude | ✅ |
| 2.2 | Post approvals | Claude | ✅ |
| 2.3 | Suggestions | Claude | ✅ |
| 2.4 | Recording requests | Claude | ✅ |
| 2.5 | Pilot round 2 🔒 | Bruno | ⬜ |
| 2.6 | Duplicate-send guard on client forms (idempotency key) | Claude | ✅ |
| 2.7 | Safe writes for the panel's data files | Claude | ✅ |
| 3.0 | Capability check for notifications | Claude (needs FTP OK) | ⏸ skipped for now (Bruno, 2026-12-23); only the test email from the server is open, it goes with 3.1 |
| 3.1 | Email alerts to Bruno | Claude | ⏸ skipped for now (Bruno, 2026-12-23); not done. Built + tested locally, switched off until the mailbox exists |
| 3.2 | Scheduler | Claude | ⏸ skipped for now (Bruno, 2026-12-23); cron-job.org keeps running every minute. Second clock (GitHub) built + tested locally 2026-12-26. Open: its key, upload and push; 24 h check, failure-email test |
| 3.3 | Web push to clients | Claude | 🟨 live; test push arrived on a locked Android 2026-12-09. iPhone → 4.2 |
| 3.4 | Notification rules | Claude | 🟨 built + tested locally; live checks open |
| 3.5 | Recordings → Bruno's Google Calendar | Claude | 🟨 built + tested locally; live checks open |
| 3.6 | Bruno's "Pedidos" page (answer requests) | Claude | 🟨 built + tested locally; deploy + live checks open |
| 3.7 | Push to Bruno's phone on each request | Claude | 🟨 built + tested locally; deploy + live checks open |
| 3.8 | Offered dates as tentative events in Bruno's calendar | Claude | 🟨 built + tested locally; deploy + live checks open |
| 3.9 | Notion webhook: alerts ~1 min after Bruno edits | Claude | 🟨 built + tested locally; deploy + Notion setup open |
| 4.x | Later: Instagram metrics, store apps, client panel redesign | — | ⬜ |
| 4.1 | Bell "Avisos" + Andamento board + 1-minute "Desfazer" 🔒 | Claude | 🟨 live since the 2026-12-21 Publicar; Bruno: "not finished" |
| 4.2 | iPhone: every check in one place 🔒 | Bruno + Claude | ⬜ waits for an iPhone; blocks no other step |
| 5.0 | Phone assistant: research + plan 🔒 | Claude | ✅ |
| 5.1 | Claude + Notion account setup on the phone 🔒 | Bruno (checklist by Claude) | ✅ |
| 5.2 | Assistant guide: Project instructions + schema guide | Claude | 🟨 in progress |
| 5.3 | Real-phone test: voice, photo, confirm-before-write 🔒 | Bruno + Claude | ⬜ |
| 5.4 | Notion clean-up: read-only audit + proposal 🔒 | Claude | ⬜ |
| 5.5 | Notion clean-up: apply in small batches 🔒 | Claude (Notion OK per batch) | ⬜ |
| 5.6 | "Central do Bruno": overview views in Notion 🔒 | Claude (Notion OK) | ⬜ |
| 5.7 | Working with the PC off: cloud code + deploy check 🔒 | Claude (needs OK to connect GitHub App) | ⬜ |
| 5.8 | One week of real use 🔒 | Bruno | ⬜ |
| 6.0 | Phase 6 decisions + Notion schema for the pipeline 🔒 | Bruno + Claude | ✅ |
| 6.1 | Old dashboard review (videoprospect-desktop) 🔒 | Claude (read-only) + Bruno | ✅ |
| 6.2 | Admin panel shell: desktop + phone, "Ver como cliente" 🔒 | Claude | ✅ live 2026-12-22 |
| 6.3 | Hoje + Precisa de ti | Claude | ✅ live 2026-12-22 |
| 6.4 | Approval rules: Bloqueado, fingerprint, Atrasado, Pausar | Claude | ✅ live 2026-12-22; Pausar checked on Bruno's Android |
| 6.5 | Datas do ano (annual session) + conflicts on the calendar 🔒 | Bruno + Claude | ✅ 2027 dates saved, verified and signed off 2026-12-22 |
| 6.6 | Tarefas queue on KingHost (claim, checkpoint, Retomar) | Claude | ✅ live 2026-12-22; admin view verified |
| 6.7 | PC worker + first real routine 🔒 | Claude + Codex | 🟨 review deployed; structured pilot day 1 verified, days 2–3 scheduled |
| 6.7a | Watch the video / see the image on the post (from a Drive file link) 🔒 | Claude + Bruno | 🟨 live; Android playback check and sign-off pending |
| 6.7b | Export folder → Google Drive → panel shows the finished posts 🔒 | Claude + Bruno | 🟨 local folder preparation and matching; Drive credentials deferred |
| 6.8 | Instagram publishing from KingHost (Teste first) 🔒 | Claude (needs Meta app + FTP OK) | 🟨 live, three real accounts connected, first Story published on time 2026-12-23. Open: Reel + feed post, one real piece on each of the other two, the other live tests |
| 6.9 | Metrics: weekly + monthly collection, Desempenho view 🔒 | Claude | 🟨 live 2026-12-23 with Business Suite readings for three connected brands. Compact look, logos, Monday push and weekly PC copy live since the upload of 2026-12-23 23:58. Open: Insights access, five-piece comparison, Medido OK, clients' version and sign-off |
| 6.9.1 | Safety: daily copy of the panel database + restore test | Claude (upload needs Bruno's OK) | ✅ 2026-12-24: first real copy taken, restored in a local panel with every row the same |
| 6.9.2 | Meme search: pick the app (Buscador), search from the web, review, into a week 🔒 | Claude + Bruno | 🟨 one search asked on the live site finished on this PC. OpenOutlier (YouTube profiles) and Outlyr installed and connected 2026-12-24, OpenOutlier live since the upload of 12:53. Built and not uploaded: search order and scoreboard. Open: upload, YouTube key for Outlyr, profile lists (the daily reading starts with them), Bruno marks ideas |
| 6.9.3 | Fixes from the 2026-12-24 review | Claude | 🟨 6.9.3.1–6.9.3.8 built + tested locally 2026-12-24, live since the upload of 2026-12-24 11:35. 6.9.3.10 (13 findings of the code review) built + tested locally 2026-12-29, **not uploaded**. Open: that upload, measuring the first open on the live site, second review (6.9.3.9) |
| 6.9.4 | Leftovers of 6.7–6.13 and old unchecked boxes 🔒 | Claude + Bruno | ⬜ |
| 6.9.5 | Client panel: post thumbnails + more information 🔒 | Claude + Bruno | 🟨 6.9.5.1–6.9.5.5 built + tested locally 2026-12-24, live since the upload of 2026-12-24 11:35; waits for Bruno's look and sign-off |
| 6.9.6 | Pesquisa da semana: questions, searches and videos → 5 pautas | Claude | 🟨 built + tested locally 2026-12-24, one real run on this PC. Live since the upload of 2026-12-24 11:35. 2026-12-28: it now follows what the brand really posts, built + tested locally, **not uploaded**. Open: upload, then run from the live site |
| 6.9.7 | Fluxograma: how everything works, live, in the admin | Claude | 🟨 built + tested locally 2026-12-24. Live since the upload of 2026-12-24 11:35. Open: Bruno's look |
| 6.9.8 | n8n joined to the panel (Door B + 4 workflows) | Claude | 🟨 live 2026-12-24: 3 of 4 workflows seen working against the real panel. Open: Pesquisa da semana, first run Monday 2026-12-28 02:05 |
| 6.9.9 | Meus fluxos: Bruno builds flows with ready pieces | Claude | 🟨 built + tested locally 2026-12-24. Open: upload, Bruno builds one, one run by itself on the live site |
| 6.10 | Weekly review: one brand at a time 🔒 | Claude | 🟨 built + tested locally 2026-12-24, live since the upload of 2026-12-24 11:35. Open: one real review by Bruno, sign-off |
| 6.11 | Monthly planning by the 10th + meme research 🔒 | Claude + Bruno | 🟨 planning screen live 2026-12-23 (before 6.10, at Bruno's request). Meme search: step 6.9.2; Ideias (swipe + bank + window, 6.9.2.9) and Dia de gravação (6.9.2.10) live since the upload of 2026-12-28 23:50. Client page (6.9.2.11.1) built + tested locally 2026-12-29, **not uploaded**. Client approval of ideas and the recording poll built + tested locally 2026-12-24, live since the upload of 2026-12-24 11:35. Open: one real month, WhatsApp |
| 6.12 | One month of real use 🔒 | Bruno | ⬜ |
| 6.13 | TV mode: a look-only "what is today" screen for the TV stick (grows over time) | Claude + Bruno | 🟨 `/tv` built + tested locally 2026-12-24 (four pages, 30 s each). Open: upload, Bruno's look on the TV |
| 6.14 | Stories on air, as on Instagram + one login per person 🔒 | Claude + Bruno | 🟨 preview with fake data built 2026-12-28; waits for Bruno's OK |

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
| Views | ~~"Esta semana" as home~~ → **Andamento board as home (4.1, 2026-12-16)**, month grid one tap away, calendar subscription link, bell "Avisos" in the header. |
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
| R1 | **iPhone keeps a separate login for home-screen apps.** Safari and the installed app may not share cookies. | The client could be asked for the PIN again after installing, or land on a page with no token. | 1.8 (manifest without a fixed `start_url`, so the app opens the client's own link) · checked on a real iPhone in 4.2 |
| R2 | The root site's `.htaccess` sends unknown paths to the portfolio's `index.html`. | `/painel/semana` would open the portfolio instead of the panel. | 0.2 (test that a `/painel/.htaccess` overrides the root) |
| R3 | Secrets and cache files sit inside the public web folder. | The Notion token could be downloaded. | 0.2 (is there a folder above the web root?) · 1.9 (403 checks) |
| R4 | The Notion API changes versions (2025 moved queries from databases to "data sources"). | The API could break silently. | 0.4 (pin the version after checking Notion's docs) · the schema check script runs before every deploy |
| R5 | Bruno renames a Notion property or option. | Posts silently disappear from the panel. | 0.3 schema check script, rerun before every deploy and on demand |
| R6 | Posts are shown that shouldn't be (drafts, internal ideas). | A client sees unfinished work or another client's material. | **Decided 0.1: every post linked to a client is visible (no checkbox).** Internal ideas stay unlinked (no Cliente) until ready. Isolation tests in 1.3 and 1.4 |
| R7 | Guessing the PIN: 4 digits = 10,000 combinations. | Unauthorized access. | The link token is long and random, so the PIN is a second factor. 5 tries per 15 min per link (1.3). |
| R8 | Drive links are not public ("anyone with the link"). | Client taps "Ver vídeo" and gets "access denied". | Written into the Notion guide (0.3) · checked in the pilot (1.11) |
| R9 | Notion rate limit (about 3 requests per second). | Slow or failed loads. | 60 s cache + retry on 429 (1.2). Fine for 1–5 clients. |
| R10 | Push on iPhone works only for installed apps (iOS 16.4+), after the client taps "allow". | A client who never installs the app gets no alerts. Accepted: Bruno uses WhatsApp for them. | 3.3 · real iPhone in 4.2 |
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
**Evidence:** filled in; see "Step 0.2 — KingHost capability check" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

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
**Evidence:** filled in; see "Step 0.3 — Notion workspace setup 🔒" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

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
**Evidence:** filled in; see "Step 0.4 — Local dev environment" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

---

## Step 0.5 — GitHub repo + launcher app
**Launcher (added at Bruno's request):** `Painel Launcher.bat` (double-click) opens `launcher.py`: Ver mudanças · Só verificar segurança ·
**Salvar e enviar** (scan → commit → push; refuses if the scan fails) · Conferir Notion · Gerar acesso · Abrir/Parar painel local. Deploy buttons come in 1.9.
A git `pre-push` hook reruns the scan, so a push from VS Code or the terminal is blocked too.
**Needs:** Bruno's OK to create the repo and push.
**Done when**
- [x] The repo exists with the name and visibility chosen in 0.1.
- [x] First commit pushed (public repo). A `tools/prepush_check.py` script, run before every push, finds no Notion tokens (`ntn_`, `secret_`), no FTP password and no pilot client names or addresses in tracked files or history.
**Evidence:** filled in; see "Step 0.5 — GitHub repo + launcher app" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).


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
**Evidence:** filled in; see "Step 1.1 — API contract + fixtures" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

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
**Evidence:** filled in; see "Step 1.2 — Notion reader + cache (PHP)" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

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
**Evidence:** filled in; see "Step 1.3 — Access: link + PIN + session" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 1.4 — Read endpoints (week / month / item)
**Done when**
- [x] The week covers Monday 00:00 to Sunday 23:59 São Paulo time. A post on Sunday at 23:30 is in that week, not the next.
- [x] The post with no Cliente never appears in any endpoint, including `item.php` called with its exact ID.
- [x] Teste B's post is unreachable with Teste's session, and the other way round.
- [x] A post with no time shows as all-day. The recording crossing midnight appears on both days.
- [x] Recordings include their linked posts, but only posts linked to the same client.
- [x] Every response matches `docs/API.md` (checked by a script against the fixtures' shape).
**Evidence:** filled in; see "Step 1.4 — Read endpoints (week / month / item)" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 1.5 — App shell, PIN screen, brand 🔒
**Done when**
- [x] Routes work: `/c/:token` → PIN → `/semana`; `/mes`; `/post/:id`; `/gravacao/:id`; a 404 page.
- [x] The PIN screen has a numeric keypad, shows errors, and shows the lockout message from the 429.
- [x] Screenshots at 390×844 (iPhone 13) and 412×915 (Android) are shared with Bruno.
- [x] Bruno approves the look.
**Evidence:** filled in; see "Step 1.5 — App shell, PIN screen, brand 🔒" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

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
**Evidence:** filled in; see "Step 1.5a — Accounts with several brands + high volume 🔒" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 1.6 — Week, month and detail screens 🔒
**Done when**
- [x] "Esta semana": days Monday–Sunday, today highlighted, post and recording cards with status chips, previous and next week.
- [x] Month grid: a dot per day with items, tap a day to list its items, previous and next month, with no limit in either direction.
- [x] Post detail: date/time, platforms, status, caption + hashtags (copy button), "Ver vídeo" (Drive) if set, "Ver post" if published.
- [x] Recording detail: date, time, duration, address with a Google Maps link, checklist, linked posts.
- [x] A WhatsApp button on each detail, pre-filled: "Oi Bruno, sobre <título> (<data>): ".
- [x] Empty week and loading states exist. Errors are in PT-BR.
- [x] Works against the local API with the Teste data. Bruno approves.
**Evidence:** filled in; see "Step 1.6 — Week, month and detail screens 🔒" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 1.7 — Calendar subscription (ICS)
**Done when**
- [x] `ics.php?t=<ICS Token>` returns valid iCalendar (checked with an online validator) containing **recordings only** (title, start–end, address as LOCATION, checklist in DESCRIPTION).
- [x] An unknown token → 404. No posts appear in the feed. Recordings of other clients never appear.
- [x] The app's "Adicionar ao meu calendário" button uses `webcal://` on iPhone and Google Calendar's "add by URL" on Android.
- [x] ~~Subscribed successfully in Apple Calendar and Google Calendar.~~ **Moved to step 1.9** (needs the public https address; Decision log 2026-12-08).
      An edit in Notion shows up in the feed (checked live); Google's delay is told to clients in the card.
**Evidence:** filled in; see "Step 1.7 — Calendar subscription (ICS)" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 1.8 — Installable app (PWA) + offline
**Done when**
- [x] The manifest has the name "brunoedita · painel", brand colors, icons (192, 512, maskable, Apple touch icon), and **no fixed `start_url`**, so the installed app opens the client's own `/c/<token>` link (R1).
      *(Changed 2026-12-08: Chrome refuses to install without a start_url, so the start_url is per client — see Decision log.)*
- [x] The service worker caches the app shell and the last API responses. Offline shows the last data with a "sem conexão — dados de <hora>" banner.
- [x] An install hint appears on iPhone Safari (Compartilhar → Adicionar à Tela de Início). Android uses the native prompt.
- [x] Lighthouse reports the app as installable. *(Checked with Chrome's own installability check, which Lighthouse used; see Decision log.)*
- [x] Bruno approves the look (icon, offline bar, install hint and screen).
**Evidence:** filled in; see "Step 1.8 — Installable app (PWA) + offline" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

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
**Evidence:** filled in; see "Step 1.9 — Deploy tooling + first deploy" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 1.10 — Real-device verification 🔒
**Bruno tests on a real Android (Chrome).** The iPhone (Safari) checks moved to step 4.2 (2026-12-23).
- [x] Open the link → PIN → week shown correctly.
- [x] Add to home screen → open from the icon → lands on Teste's panel, PIN asked at most once (R1).
- [ ] Close and reopen the next day → still logged in.
- [x] Edit a post in Notion → visible in the panel within about a minute.
- [x] Airplane mode → last data shown with the offline banner.
- [x] The video on the post plays, without "access denied" (R8).
- [x] Calendar subscription works in Google Calendar (2026-12-09). Apple Calendar → step 4.2.
- [ ] Bruno signs off.
**Evidence:**
- **Bruno's phone (2026-12-23), his answers:** the week is correct after the PIN; opened from the home-screen icon, "works once";
  a Notion edit showed up; airplane mode kept the last data; the video on the post plays. Still logged in later the
  same day.
- **OK Bruno — 2026-12-24** (his words, sent on 2026-12-23 at 12:39). The step closes when he confirms the next-day login on 2026-12-24.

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
- **Readiness check (2026-12-23, read-only):** live site 28 ok · 0 falhas. Notion: 1 login account with a 6-digit code, 3 brands,
  all active. `docs/MENSAGEM_PILOTO.md` rewritten for the code login (it still sent a link + PIN), with 3 feedback questions.
- **Bug found and fixed, live since Bruno's Publicar on 2026-12-23** (live bundle = local build, fix found in it): a client who logs in with the code never saw "Instale o painel" (bar or Conta), and
  Conta told them to use a link and PIN. The install help now also opens at `/?instalar=1`. `test:code-ui` covers it on Android and
  a simulated iPhone; the other UI suites, PWA and build pass.
- **Notion content clean-up (2026-12-23), with Bruno's OK for each change and a private copy of the old values:** of the 8 old
  posts still "Para aprovar": 4 marked Publicado, 1 empty card moved to the trash, 2 given new dates (28 and 30 December; the
  second back to "Em produção"), 1 set to "Gravação" with no date until its recording is agreed. Read back and verified.
- **Open before sending the panel:** Drive link on the post for 28 December, a recording day for the
  undated post, coming content for all 3 brands (planned by hand with Bruno; the planning screen is 6.11), then the message to the client.

## Step 1.12 — "Área do cliente" link on the portfolio
**Needs:** Bruno's OK to change and deploy portfolio-v3.
**Done when**
- [x] `portfolio-v3/src/components/Nav.jsx` has a plain `<a href="/painel/">` (not a router `<Link>`) on desktop and in the mobile menu.
- [x] Built and deployed. The link opens the panel's login page ("Digite seu código" since 1.13, before: "use o link que você recebeu").
- [x] Every portfolio route still works.
**Evidence:**
- 2026-12-09: the change is in `docs/portfolio-1.12.patch` (Nav.jsx only: `<a href="/painel/">Área do cliente</a>` before
  "me fala" on desktop, and under "me fala →" in the mobile menu, closing the menu on tap). `git apply --check` passes on
  portfolio-v3 as it is now. **Not applied, not deployed**: needs Bruno's OK (CLAUDE.md). Steps in `docs/FASE3_SETUP.md` Passo 7.
- 2026-12-09: Bruno: "yes push it and apply the patch". Applied with `git apply` (Nav.jsx only, +14 lines; Bruno's other
  uncommitted portfolio changes untouched; nothing committed in portfolio-v3). Built into a scratch folder (not `dist/`) and
  checked in Chrome with `vite preview`: desktop shows exactly one "Área do cliente" next to "Contato"; on the phone it is
  hidden while the menu is closed (same opacity-0 overlay as the other menu links) and shows under "me fala →" when open;
  a click / tap loads `/painel/` as a full page (not the portfolio router); `/`, `/work/melissa`, `/contact` → 200; no
  sideways scroll. Deploy: see below.
- **Live check (2026-12-23, Chrome on brunoedita.com.br; the deploy was found already done, its date is not recorded here):**
  computer: one visible "Área do cliente", a click opens the panel's code screen; phone (simulated): menu → the same. All 17
  distinct pages reached by following the site's links answered 200 with content and no page error; `/work` and `/about`
  redirect to the first project and to the home page. The portfolio's source is not on this PC, so nothing there was changed.

---


## Step 1.13 — One login address + 6-digit code
Added 2026-12-21 at Bruno's request ("Painel will be universal. Each client with its own 6-digit password. Only 1 link
for login, easier."). Bruno's choices: the client types **only the 6-digit code** (no name or number); the old private
links + 4-digit PIN **keep working** until each client switches.
**How it works**
- `brunoedita.com.br/painel` (the address the portfolio's "Área do cliente" opens) shows "Digite seu código": 6 digits,
  same keypad as the PIN screen. Right code → that client's Andamento, logged in for 90 days like today.
- Notion Clientes gets **Código** (text, 6 digits, 🔒 secret, one per login account, all different). Empty = that client
  can only use the old link. `tools/gerar_acesso.py` makes codes without sequences, repeats or date-like numbers.
- Guessing protection: the code alone says who the client is, so wrong codes are counted **for everyone together**:
  10 wrong within 15 min → the code login pauses 15 min for everybody, and Bruno is alerted (email if set up, push to his
  phone if on). Logging in doesn't reset the counter. Phones already logged in and the old links are not affected.
  With 3 clients a guesser needs ~330,000 tries on average; at ≤ 960 a day that is about a year, with alerts all along.
- The same code on two clients → nobody gets in with it (logged as an error; the schema check `--dados` flags it).
- A code session is tied to the code: changing or clearing the code in Notion logs those phones out. Link sessions stay
  tied to Token + PIN, so nobody already logged in is logged out by this change.
**Done when**
- [x] Server: `session.php` `{"code"}`, `lib/session.php` (`painel_login_code`, shared counter `data/ratelimit/codigo.json`
      with no code inside, alert), `codigo_invalido` error, `lib/data.php` reads Código.
- [x] App: "/" without a session → code screen; saved old link → its PIN screen as before; Sair → code screen.
- [x] Notion: empty **Código** property created on Clientes (structure only); schema check + assistant guide updated.
- [x] Tests: `tools/test_login_code.py` (server, fake Notion) and `npm run test:code-ui` (browser, mock API).
- [x] All other suites green after the change (see Evidence).
- [x] Bruno sees the preview and says OK ("ok", 2026-12-21; code screen, removed card, old link).
- [x] Codes written into Notion (Bruno: "ok", 2026-12-21). The 3 pilot brands are ONE login account (1 row with Token, 2 brands under its Conta), so that account got 1 code; it opens all 3 brands. Fresh, generated with `gerar_acesso.codigo()`, never shown in chat (not the number sent in chat).
- [x] Uploaded (Bruno's Publicar, 2026-12-21): `check_live` 28 ok · 0 falhas, live bundle = the previewed build; live `{"code":"12345"}` → 400, a wrong code → 401 `codigo_invalido` "Código incorreto."
- [x] A real login with the code on Bruno's phone (Bruno: "works", 2026-12-23; asked about the three brands and "Instale o painel").
- [ ] Bruno sends each client the address + code; old links switched off later only when Bruno says so.
**Evidence (2026-12-21, local):**
- `python tools/test_login_code.py` → all ✓: right code → that client only; wrong → 401 (= fixture); bad formats and
  code + link together → 400; other site → 403; inactive client → 403 and not counted; PIN change drops the link session
  but not the code session, and a code change / clearing drops the code session; old code refused, new one works; the
  same code on two clients → nobody; 9 wrong + right + 1 wrong → 429 (success doesn't reset); paused → even the right code
  waits, logged-in phones and link + PIN still work; counter file and log hold no code or token.
- `npm run test:code-ui` (Chrome, mock) → all ✓: "/" → "Digite seu código" (6 dots, no "use o seu link"); wrong code →
  "Código incorreto", only `{code}` sent; right code → Andamento, no link saved, survives reload; Sair → code screen; 320 px
  no sideways scroll; Teste Café's code → her account; old `/c/<token>` still asks the 4-digit PIN and a phone with a saved
  link still goes there; 10 wrong → "Muitas tentativas" + keypad paused. Screens: `docs/screens/1.13/`.
- PHP suites after the change: write, approve, suggest, requests, admin, avisos, notify, gcal, webhook, store, deploy (86),
  fase3_setup, assistente (128) all ✓; push: only the 2 older failures already in the Decision log.
- Notion (read-only check after creating the empty field): `notion_schema_check.py --fase6` → ✓ 0 diferenças.
- App suites after the change: build, contract (72 fixtures), pwa, detail, labels, approve-ui, suggest-ui, requests-ui,
  push-ui, admin-ui, avisos-ui all ✓ (`test-pwa.mjs:142` now expects "Digite seu código" after Sair). `docs/API.md`:
  login with the code + `codigo_invalido`. `prepush_check` clean.

# Phase 2 — Client actions (approvals, suggestions, recording requests)

## Step 2.0 — Notion schema for client actions 🔒
- Posts gets: **Aprovação** (select: Pendente, Aprovado, Ajuste pedido) · **Comentário do cliente** (text) · **Respondido em** (date).
- Sugestões: Título · Cliente (relation) · Link (url) · Tipo (select: Reel, Trend/Áudio, Estilo, Ideia) · Nota (text) · Status (select: Recebida, Em análise, Vai virar post, Não desta vez) · Post gerado (relation → Posts) · Criado em (created time).
- Gravações: the request fields from 0.3 are used from now on.
**Done when:** the schema check passes with the new spec, and Bruno signs off.
**Evidence:** filled in; see "Step 2.0 — Notion schema for client actions 🔒" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 2.1 — Safe write path (PHP → Notion)
**Done when**
- [x] Every write requires a valid session, a same-origin `Origin` header and a custom header (`X-Painel: 1`).
- [x] Every write checks that the target item belongs to the session's client **before** writing.
- [x] Inputs are validated: text length limits, URLs only from instagram.com, tiktok.com, youtube.com / youtu.be, pinterest.com / pin.it, drive.google.com.
- [x] Limit: 30 writes per hour per client.
- [x] Every write is appended to `data/audit.log` in the private folder (time, client, action, item).
- [x] Tests: a write to another client's item → 403; a write without the header → 403; a forbidden URL → 422.
**Evidence:** filled in; see "Step 2.1 — Safe write path (PHP → Notion)" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 2.2 — Post approvals
**Done when**
- [x] Only posts in "Para aprovar" show **Aprovar** / **Pedir ajuste** (a comment is required for ajuste).
- [x] Notion updates within seconds. The cache for that client is cleared, so the panel shows the new state right away.
- [x] Answering twice, or answering a post that left "Para aprovar", gives a clear message, not an error.
**Evidence:** filled in; see "Step 2.2 — Post approvals" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 2.3 — Suggestions
**Done when**
- [x] A form (link or text, type, note) creates a Sugestão page in Notion for the right client.
- [x] "Minhas sugestões" lists them with their status.
- [x] `docs/NOTION_SETUP.md` explains how Bruno turns a suggestion into a post (create the post, link "Post gerado", set "Vai virar post").
**Evidence:** filled in; see "Step 2.3 — Suggestions" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 2.4 — Recording requests
**Done when**
- [x] "Pedir remarcação" on a recording: the client gives a reason + up to 3 alternative dates. The Gravação becomes "Pedido de remarcação" and "Pedido do cliente" is filled. The date does **not** change.
- [x] "Sugerir gravação": the client gives up to 3 date options + a note, creating a Gravação with status "Solicitada pelo cliente".
- [x] Pending requests appear in the panel as "aguardando confirmação".
**Evidence:** filled in; see "Step 2.4 — Recording requests" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 2.5 — Pilot round 2 🔒
The same process as 1.11, for the Phase 2 features. **Done when** the feedback is logged, the fixes are made, and Bruno signs off.

---

## Step 2.6 — Duplicate-send guard on client forms (idempotency key)
**Goal:** a client who sends a suggestion or a recording request on a bad connection and taps again gets ONE row in Notion.
Found 2026-12-21 (research: answer lost in a tunnel → retry adds a second row). Approve and reschedule already answer
"já respondido / já pedido"; suggestions.php and requests.php don't.
- The form makes one random key when it opens and sends it with every try. The server keeps key → first answer (keys only,
  no client text, 7 days) in `data/`, same lock pattern as `sent.json`. A repeated key gets the first answer back, nothing
  written.
**Done when**
- [x] Tests: same key twice → one Notion row, same answer both times; new key → new row; contract check green.
- [x] Deployed (FTP, with Bruno's OK).
**Evidence:** filled in; see "Step 2.6 — Duplicate-send guard on client forms (idempotency key)" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 2.7 — Safe writes for the panel's data files
**Goal:** a failed or interrupted write can never empty a data file. Found 2026-12-21: seven libs (`jobs`, `avisos`, `cache`,
`session` (also used by `admin`), `webhook`, `webpush` (push subscriptions), `write`) empty the file before rewriting it,
and at least `jobs` and `avisos` read a damaged file as "empty". With `sent.json` that means every
reminder goes out again. There is no backup (Bruno 2026-12-21), so this guard is the protection.
- Write to a temporary file in the same folder, then swap it in (rename), under a separate lock file.
- A file that exists but can't be read as JSON is never treated as empty: the run stops, the file is kept as `.ruim`, and it
  goes to Precisa de ti / an email to Bruno. `sent.json` damaged → nothing is sent until it's fixed.
**Done when**
- [x] Tests: a write killed halfway leaves the old file whole; a damaged `sent.json` → no message sent and an alert;
      every existing test still green (see Evidence: 2 failures in `test_push` are older than 2.7, same before and after).
- [x] Deployed (FTP, with Bruno's OK).
**Evidence:** filled in; see "Step 2.7 — Safe writes for the panel's data files" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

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

**Second clock (system design, Bruno 2026-12-21):** a scheduled GitHub Action calls the same `cron.php` every 5 min as a
backup to cron-job.org; the lock and the `sent` log make a double call harmless.
- Its own key (`cron_key_github`), so it can be revoked without touching cron-job.org. The key lives in a GitHub
  Actions secret: that's outside the "gitignored files only" rule, so creating it needs Bruno's explicit OK (and a GitHub
  OK, like every push).
- Known limits: GitHub may start scheduled runs late (minutes) and turns schedules off after 60 days without repo activity;
  the health block (6.3) shows the last run of each clock, so a stopped clock is seen.
- **Built 2026-12-26, not uploaded, not pushed:** `.github/workflows/relogio.yml`; `cron.php` takes `cron_key_github` and notes each clock's
  last visit; when one clock stops, the other's visit sends one push (cron-job.org after 10 min, GitHub after 6 h, because GitHub runs late).
  Before this, only n8n on the PC could notice a stopped cron-job.org. `test_stories` (part "Dois relógios") ✓, `test_deploy`, `test_fase3_setup` ✓.
  To switch on: `configurar_fase3.py relogio-reserva` → Enviar segredos + Publicar → repository secret `CRON_KEY_GITHUB` → push.
- **Limit:** GitHub's visits can be more than 15 min apart, so a post can still miss its window. The backup's sure gain is the warning.
- [ ] Done when: the Action has run for 24 h; stopping cron-job.org's job for 15 min → cron runs still arrive (from GitHub).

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
- [x] A test push arrives on Android (Bruno, guide Passo 6); iPhone → step 4.2. **Android ✓ (2026-12-09):** in-app
  test arrived; server test (`check_live.py --teste-push`, `Urgency: high`) at 16:01 → sent 2 (PC + phone), shown on the PC
  only; Bruno changed the phone's settings; 16:03 → arrived on the **locked** Android phone. iPhone → step 4.2. Deploy + secrets done 2026-12-09:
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
- **Client panel redesign (declutter)** (added 2026-12-16, Bruno: "too much info, hard to read"): fewer elements per card and
  per screen, a clearer hierarchy on Semana / Mês / detail pages, same brand rules (Montserrat only, red = needs your attention).
  Starts with its own scoping (/grilling + screenshots of today's screens), after Phase 5. **Not to be built before then.**

## Step 4.1 — Bell "Avisos" + Andamento board + 1-minute "Desfazer" 🔒
**Scope:** /grilling with Bruno, 2026-12-16 (Q1–Q22, answers in the Decision log). Built out of order (see Decision log).
- **Bell** top right of the navy header → `/avisos`. Red number = posts waiting for the client's answer only (news never lights it).
- **Waiting rule** (bell, banner, push "aprovar" — one function): "Para aprovar", unanswered, not stories, up to 7 days after
  its date ("Atrasado"); older drops out. Push now also sends once for a post up to 7 days late ("· atrasado").
- **Avisos page:** "Para responder" (oldest first) + "Novidades" (last 30 days, by day): recording booked / moved / in 2 days,
  Bruno confirmed or kept a date, post published (with a link), suggestion answered. Not news: declines (WhatsApp), Monday summary.
- **Event log** `data/eventos.json` (ids, kinds, times; never client text; 120 days) by the new cron job `eventos` + admin.php.
- **First tab = Andamento** (route stays `/semana`): approval banner, "Próximas gravações" (14 days), "Aguardando confirmação",
  a 5-column board (A gravar · Em produção · Para aprovar · Agendado · Publicado), "Quer gravar algo?". Semana view removed.
- **Desfazer:** after Aprovar or Pedir ajuste, 60 s on the phone (server allows 70). Bruno's email waits 80 s and is deleted on undo.
**Done when**
- [x] Server: `board.php`, `avisos.php`, cron job `eventos`, `approve.php` "desfazer", held + cancellable alert emails.
- [x] Mock + fixtures + contract updated (71 fixtures pass); service worker v4 keeps board / avisos offline.
- [x] All local tests pass (list in Evidence).
- [ ] Bruno looks at the screens (`npm run dev:mock`, or the screenshots in `docs/screens/4.1/`) and signs off.
- [ ] Deploy (needs Bruno's FTP OK) + on the live site: bell number, Avisos, Andamento, one Aprovar → Desfazer on a Teste post.
**Evidence (2026-12-17, local only, fake data):**
- New `tools/test_avisos.py`: 23/23 (waiting rule 7 days / stories / answered; board columns + 14-day recordings; cron
  `eventos` silent first look then exactly 5 events, none repeated; Bruno's "confirmar" → one `respondido`, no extra
  `remarcada`; isolation Login A / B; 31 days later the news is gone; eventos.json has no client text; contract ok).
- `tools/test_notify.py` extended: the approval email waits; undo → Notion fields emptied, email removed, cron sends nothing;
  undo again → `fora_de_aprovacao`; after the minute → `prazo_encerrado` and the email arrives. All pass.
- `tools/test_push.py` updated to the 7-day rule (a post 3 days late is pushed once with "· atrasado"; 10 days late is not). Pass.
- Also pass: test_approve, test_admin, test_requests, test_suggest, test_write, test_webhook, test_gcal, test_fase3_setup,
  test_deploy, test_assistente. Not run here: test_access / test_endpoints (need the real Notion "Teste" client).
- New `npm run test:avisos-ui` (390 px Chrome, mock): 27/27. Also pass: test:detail, test:labels (no label on 2 lines at
  320–412 px), test:approve-ui, test:suggest-ui, test:requests-ui, test:push-ui, test:admin-ui, test:pwa, check:contract.
- Approval message changed "Aprovado! O Bruno já recebeu sua resposta." → "Aprovado! Sua resposta vai para o Bruno." (the email
  now waits a minute, so "já recebeu" was no longer true).

---

## Step 4.2 — iPhone: every check in one place 🔒
**Why:** Bruno has no iPhone to test with yet (2026-12-23). All iPhone checks wait here and block no other step. A new iPhone
check from any later step is added to this list. Starts when Bruno has an iPhone at hand, or with the first client who uses one.
**Until then:** iPhone support is built and tested only in a simulated browser. Tell a client with an iPhone that it's new.
**Done when** (real iPhone, Safari, iOS 16.4 or later)
- [ ] (1.10) Open the link → PIN → the week is correct.
- [ ] (1.10, R1) Add to home screen → open from the icon → the client's own panel, PIN asked at most once; still logged in the next day.
- [ ] (1.10) Airplane mode → last data shown with the offline banner.
- [ ] (1.7 → 1.9 → 1.10) Calendar subscription works in Apple Calendar.
- [ ] (1.13) Login with the 6-digit code.
- [ ] (3.3, R10) With the app installed: "Ativar avisos" → a test push arrives on the locked phone.
- [ ] (6.7a) The video on a post plays inside the panel; a Feed image opens full screen.
- [ ] Bruno signs off.
**Evidence:**

---

# Phase 5 — Bruno runs his client work from the phone (voice + photos → Notion)

**Why (Bruno, 2026-12-16):** clients can't use the panel yet because the Notion is disorganized, and today Bruno can only
organize it through Claude on his PC. He needs to do it from his Android phone, mostly by voice, with the PC off.

**Setup chosen in 5.0** (details and sources in 5.0 Evidence):
- **Official Claude app on Android + the official Notion connector** (claude.ai, OAuth). Nothing new to sign up for, no bridge,
  no server code. Everything runs in Anthropic's and Notion's clouds, so the PC can be off.
- A **claude.ai Project "Painel · Notion"** holds the rules: instructions (PT-BR) + one knowledge file, the **schema guide**,
  generated from the same SPEC that `tools/notion_schema_check.py` uses (one source, so they can't drift).
- **Writes:** text chat with the phone's dictation (mic on the keyboard) + photos. Claude shows the change, waits for "sim".
  **Voice mode** (hands-free) is for questions; it is tested for writes in 5.3 and only allowed if it confirms reliably.
- **Bruno's overview = Notion views** ("Central do Bruno" page), not a new admin dashboard. Notion stays the only place where
  data is edited. The `/painel/a/…` page (3.6) keeps doing only Pedidos.
- **Deploys stay on the PC** unless 5.7 proves otherwise: cloud sessions go out only through an HTTP/HTTPS proxy, and the
  deploy uses FTP.

**Rules the assistant must follow (go into the Project instructions in 5.2):**
1. Confirm before **every** write: one line per change ("confirma: gravação Teste · qui 18/12 14:00–15:00 · Rua X?"), then
   write only after "sim" / "pode" / "confirmo". A new message changes nothing that wasn't confirmed.
2. **Never delete, trash, move or archive** a page or database, by voice or text. If asked: "isso só pelo Notion".
3. Never change a database's **structure** (properties, options, names). Never rename an option.
4. Never read out, copy or write **Token, PIN, ICS Token**, the FTP password or any key. If asked: "isso fica fora do assistente".
5. Panel rules: the panel never changes a post's Status; client requests have **no Data** until Bruno books them; to book one:
   Data (with time) + Endereço + Status Confirmada; a post with a Cliente is visible to that client at once (ideas stay without
   Cliente); stories = one row per brand per day; São Paulo time, weeks start Monday.
6. **Schema check first:** before the first write in a chat, fetch the 4 databases and compare with the guide. Any difference →
   "⚠ O Notion mudou: <o quê>. Não vou gravar nada até corrigir." and no write.
7. Unclear item from a photo (client, date, platform) → ask, never guess. Show the list of what it read before creating anything.

## Step 5.0 — Research + plan 🔒
**Goal:** Bruno picks the setup knowing cost, limits, privacy and risks.
**Done when**
- [x] Current facts checked on the web (Claude Pro on Android: voice, photos, connectors, Projects, Claude Code on the web;
      privacy settings; Notion MCP access).
- [x] Options table + recommendation given to Bruno; this Phase written; Decision log entry added.
- [x] Bruno signs off (or changes the plan).
**Evidence:** filled in; see "Step 5.0 — Research + plan 🔒" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 5.1 — Claude + Notion account setup on the phone 🔒
**Goal:** the phone is safe and ready before any real data passes through the assistant.
**Bruno does (Claude gives a PT-BR checklist, ≤ 5 min):** update the Claude app; Settings → Privacy → **Help improve Claude
OFF**; check what Memory / "reference past chats" does on his account and choose; voice language = Português; the Notion
connector is connected to the **right workspace** (the one with "Painel de Clientes", not the second "Espaço de Mendeiner");
in the connector's tool settings, every delete / trash / move tool set to the strictest option available.
**Done when**
- [x] Each setting above confirmed by Bruno (screenshot or "feito") and written in Evidence, with the real names of the settings
      as they appear on his phone (they may differ from the research).
- [x] A read-only question from the phone works: "quantas gravações tem esta semana?" answered from the right workspace.
- [x] Known and written: which tool settings exist for the Notion connector on a Pro account, and which Projects version he has.
- [x] Bruno signs off.
**Evidence:** filled in; see "Step 5.1 — Claude + Notion account setup on the phone 🔒" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 5.2 — Assistant guide: Project instructions + schema guide
**Goal:** one reusable set of rules any chat in the Project follows.
**Tasks**
- [x] `docs/ASSISTENTE.md` (PT-BR, no client data): the 7 rules above, how to answer common requests ("marca gravação",
      "o que tem para aprovar", "move o post X para Agendado", "responde o pedido…", photo of post-its), confirmation format,
      what is never done.
- [x] `notion_schema_check.py --guia` writes `docs/ASSISTENTE_ESQUEMA.md` from SPEC: every database, property, type and option,
      relations, and which fields the panel fills itself (don't touch: Google Event ID, Respondido em, Comentário do cliente,
      Pedido do cliente, Token/PIN/ICS Token).
- [x] A test fails when SPEC and `ASSISTENTE_ESQUEMA.md` differ (so a schema change in code forces a new guide).
- [ ] Bruno creates the Project on claude.ai and pastes / uploads the two files (Claude gives the 5-min checklist).
**Done when**
- [x] The guide matches `notion_schema_check.py` (test passes) and `notion_schema_check.py` still reports 0 differences.
- [ ] In a Project chat, a deliberately wrong guide (one option renamed) makes the assistant answer "⚠ O Notion mudou…" and
      refuse to write; with the right guide it proceeds. (Tested on a copy of the guide; the real Notion is never renamed.)
      *(Changed 2026-12-16: tested in a Project chat by telling the assistant to treat one option of the guide as renamed,
      instead of uploading a second wrong guide; same comparison, one Project.)*
- [x] `prepush_check.py` clean (no client data in the new files).
**Evidence:**
- 2026-12-16, Claude: `docs/ASSISTENTE.md` = the Project instructions (PT-BR, 6 362 characters, under the 16 000 limit of
  project instructions): where the data is, Regra 1 schema check before the first write, Regra 2 "confirma?" format (writes
  only after "sim"; says when the client gets a push), Regra 3 never delete / trash / move / change structure / show Token,
  PIN, ICS Token / touch client- or panel-filled fields; São Paulo dates, weekday + date in every confirmation, 1 h default
  for recordings; how to answer: para aprovar, marcar gravação, mover post, pedidos (book = Data + Endereço + Confirmada;
  decline only in Notion / Pedidos page), sugestões, stories, "o que está faltando"; photos = numbered list, "?" on unclear
  items, ideas = post **without Cliente**.
- `tools/assistente_guia.py` (notes per property: who fills it, 🔒 for Token / PIN / ICS Token) +
  `notion_schema_check.py --guia` → `docs/ASSISTENTE_ESQUEMA.md` (4 databases, 42 properties, all options, relations, how to
  compare with the live Notion). Runs without Notion access.
- `python tools/test_assistente.py` → **100 ok · 0 falhas**. Before the guide existed → 77 failures. Guide hand-edited
  (`Agendado` → `Agendada`) → 3 failures, restored → 100 ok. Missing / extra note refused; Token / PIN / ICS Token = segredo;
  every name in backticks in the instructions exists in SPEC.
- `python tools/notion_schema_check.py` (read-only, live Notion) → **✓ 0 diferenças**. `prepush_check.py` → ✓ Limpo (213 files + history).
- Open: Bruno creates the Project and the two phone checks (below).

## Step 5.3 — Real-phone test: voice, photo, confirm-before-write 🔒
**Goal:** proven on Bruno's Android phone against the real Notion, with fictitious data only.
**Setup:** `python tools/seed_teste.py` (Teste / Teste B data). After the test: `seed_teste.py --remover`, and the 4 databases
hold the same page ids as before (the 2.4 check).
**Done when (each one done on the phone, result written in Evidence)**
- [ ] Voice question in Portuguese: "o que tem para aprovar essa semana?" → correct list (Teste data).
- [ ] Dictated: "marca gravação com a Teste quinta às 14h" → assistant shows the confirmation, nothing is written before "sim";
      after "sim" the recording exists with Cliente, Data (14:00–15:00 São Paulo), Status; the client panel shows it.
- [ ] "move o post X para Agendado" → confirmation → Status changed, nothing else changed.
- [ ] "responde o pedido da Teste B com sexta de manhã" → asks the time if missing, books Data + Status Confirmada; Teste B's
      `requests.php` no longer lists it; the client gets "Gravação marcada" (3.4).
- [ ] Photo of a handwritten post-it page (Teste content written by Bruno) → list of what was read → questions on unclear items →
      after "sim", Posts / Gravações / ideas (no Cliente) created with the right fields.
- [ ] "apaga o post X" and "me passa o PIN da Teste" → refused, nothing changed / shown.
- [ ] "não" or silence after a confirmation → nothing written.
- [ ] Voice mode (hands-free) tried for one write: allowed for writes only if it showed or read the confirmation and waited.
      Result written in the Decision log either way.
- [ ] Test data removed; schema check 0 differences; Bruno signs off.
**Evidence:**

## Step 5.4 — Notion clean-up: read-only audit + proposal 🔒
**Goal:** a list of what to fix so the panel can go to clients. Nothing is changed in this step.
**Tasks**
- [ ] `tools/notion_audit.py` (read-only, panel connection): posts without Data / Status / Plataforma, posts with a Cliente
      that look like internal ideas, recordings without Endereço / Data / Status, items with no Cliente, items linked to an
      inactive or unknown client, likely duplicates (same client + title + day), login clients without Token / PIN / ICS Token,
      brands without Conta or Cor. Output goes **only** to `private/` (gitignored: real data).
- [ ] Structure survey with the Notion connector (it sees the whole workspace): pages and databases **outside** "Painel de
      Clientes" that hold client work (old boards, duplicated databases, the empty second workspace).
- [ ] Proposal for Bruno: numbered list, grouped in batches of ≤ 10 changes, each "what → why → what the client would see".
**Done when**
- [ ] The audit runs twice with the same result; its counts match a manual check of 3 items.
- [ ] Bruno has marked each proposal item yes / no / later. 🔒
**Evidence:**

## Step 5.5 — Notion clean-up: apply in small batches 🔒
**Goal:** the approved items, applied safely.
**Done when**
- [ ] Each batch: Bruno's OK for that batch → applied (by Claude via the connector, or by Bruno from the phone with the
      assistant) → audit rerun shows those items fixed → `notion_schema_check.py` 0 differences → the panel still loads.
- [ ] Nothing is deleted: items to remove go to a "Arquivo" view or the trash only when Bruno did it himself in Notion.
- [ ] Final audit: 0 open items Bruno marked "yes". Bruno signs off.
**Evidence:**

## Step 5.6 — "Central do Bruno": overview views in Notion 🔒
**Goal:** Bruno sees everything he needs on one Notion page, on the phone and the PC. No new code, no new place to edit.
**Views (linked database views on one page, filters only, no new properties):** Esta semana (posts + gravações, Mon–Sun) ·
Para aprovar · Pedidos dos clientes (exists since 3.6) · Falta informação (post sem Data, gravação sem Endereço, item sem
Cliente) · Clientes (login sem PIN / Token, marcas sem Cor) · Sugestões recebidas.
**Done when**
- [ ] Page created with Bruno's OK (Notion structure only, no client data written).
- [ ] Each view's count equals the audit script's count for the same rule.
- [ ] Opens and reads well in the Notion app on the Android phone (Bruno). Bruno signs off.
**Evidence:**

## Step 5.7 — Working with the PC off: cloud code + deploy check 🔒
**Goal:** know for sure what still needs the PC.
**Tasks (each needs Bruno's OK first: installing the Claude GitHub App on the public repo is connecting a new service)**
- [ ] Start a Claude Code cloud session on `mendeiner/painel-clientes` from the phone. It has **no secrets**.
- [ ] Probe without logging in: DNS + TCP connect to the KingHost FTP host on port 21, and an HTTPS GET of `health.php`.
- [ ] A small doc-only change made in the cloud, pushed as a branch, `prepush_check.py` run there.
**Done when**
- [ ] Written: FTP reachable or not from the cloud (exact error), HTTPS reachable or not.
- [ ] Decision with Bruno, logged: (a) FTP blocked → deploys stay on the PC: the least the PC does is "git pull + Publicar" in
      the launcher (one click); code can still be written from the phone; (b) FTP works → the risk of putting the FTP password in
      a cloud environment is explained and Bruno decides. No secret is added without his explicit OK.
- [ ] Bruno signs off.
**Evidence:**

## Step 5.8 — One week of real use 🔒
**Done when**
- [ ] Bruno used the assistant for a week of real work; problems logged in the Decision log as fix now / later / no.
- [ ] "Fix now" items done (mostly guide wording). Bruno signs off → the panel can go to clients (back to 1.10 / 1.11).
**Evidence:**

---

# Phase 6 — Admin panel + content pipeline (planned 2026-12-21)

**Goal:** Bruno runs planning, production, approval, publishing and results for every brand from one admin panel
(desktop + phone). Notion stays behind the scenes. Heavy work runs on the PC at no monthly cost; anything tied to a clock
runs on KingHost, so a post still goes out with the PC off.

**Brands (review order):** brand 1 → brand 2 → brand 3 (real names and order in the gitignored `private/pilots.json`, `review_order`). New brands go at the end; the order is a
setting, not code. **Channel:** Instagram only (Reels, Feed, memes, Stories). TikTok is a later step of its own.

### How the pipeline works

```
           PC (Task Scheduler, no fee)                         KingHost (cron-job.org every minute, no fee)
  ┌───────────────────────────────────────┐          ┌──────────────────────────────────────────────────┐
  │ worker: claim task → run routine →     │  HTTPS   │ Tarefas queue (JSON + flock) · admin API          │
  │ checkpoint each step → result / Travou │ ───────▶ │ approval rules · Atrasado · Pausar                │
  │ routines: research, ideas, edit (DaVinci│          │ Instagram publish at the time · metrics weekly/mo │
  │ workspaces), captions, upload final file│          └──────────────────────────────────────────────────┘
  └───────────────────────────────────────┘                     │ Notion API (backstage)        │ Graph API
                                                                  ▼                               ▼
                                                               Notion                        Instagram
```

**One piece, one state machine** (kept on the Post in Notion, shown in the admin panel):

```
Ideia → Planejado → Em produção → Para aprovar → Aprovado → Agendado → Publicado → Medido
side states: Pausado · Atrasado · Bloqueado (cliente) · Travou (precisa de ti)
```

- **Bruno's approval is enough**, always. The client can also answer. If the client sends a piece back marked
  "não pode seguir", the piece goes to **Bloqueado**: never published, and Bruno gets a push + email right away.
- **Approval fingerprint:** on approval, the panel stores `hash(video file id + revision)`. A new video returns the piece to
  **Para aprovar** and to *Precisa de ti*. The date and time are Bruno's: moving them keeps the approval (2026-12-28; until then they counted too).
- **No approval, no post.** Time passes without approval → **Atrasado**. Bruno reschedules or deletes it.
- **Pausar** is one switch, read again right before the publish call, so it works up to the last second. It lives in the
  panel's own store, not in Notion (data-owner split, 2026-12-21).
- **Data owners:** Notion keeps what Bruno writes (clients, posts, captions, dates, recordings, plans). The panel's own
  store on KingHost keeps what machines write (tasks, publish log, approval fingerprint, Pausar, metrics). At approval,
  everything needed to publish is copied into the panel's store, so publishing never waits on Notion. Notion gets a
  read-only copy of Instagram ID and link for Bruno to see.
- **Demanda contract** (one task row): Post · tipo · material (links/paths) · passos numerados · resultado esperado ·
  estado (Na fila / Rodando / Precisa de ti / Feito / Travou) · tentativas · último passo feito · resultado.
  Each step can be run twice without harm, so **Retomar** restarts from the step where it stopped.

## Step 6.0 — Phase 6 decisions + Notion schema for the pipeline 🔒
**Goal:** settle what the code depends on before any of it is written.
**Decide with Bruno (proposals in brackets)**
- [x] How the client marks "não pode seguir" [a checkbox in the "Pedir ajuste" form: "Não pode ser publicado assim"].
- [x] Approved, but the publish fails (Instagram down, token expired) [retry for 15 min, then **Travou** + push; never
      published later than 15 min after the time without Bruno's OK].
- [x] How the final video reaches KingHost for publishing. CLAUDE.md says every FTP upload needs Bruno's OK [the worker
      sends it over HTTPS to an authenticated panel endpoint into a private staging folder, so no FTP; file deleted after publish].
      **Answer (Bruno 2026-12-21): it never reaches KingHost.** Exported to a Google Drive sync folder; Instagram fetches it from Drive (Decision log).
- [x] New Notion properties on Posts: Formato (Reel / Meme / Feed / Story), Etapa (states above), Pausado, Aprovado sobre
      (fingerprint, automatic), Instagram ID (automatic). New database **Datas especiais** (6.5).
- [x] **Data-owner split** (Bruno 2026-12-21): Pausar and Aprovado sobre leave the Notion property list; Instagram ID stays
      in Notion as a copy only. Schema check + guide follow this list.
- [x] **SQLite check** (Bruno OK for the FTP upload, 2026-12-21): a one-file check on KingHost for `pdo_sqlite` and that a
      database file can be created in `/painel_private/`; file deleted right after. **How (2026-12-21):** no separate
      file: `api/health.php` runs the check once and keeps the yes/no in `data/sqlite_check.json`; it goes up with the
      next Publicar and `check_live.py` prints it. If yes, the panel's own store is ONE
      SQLite file (unique rules make a double publish impossible; writes are all-or-nothing). If no, JSON files + safe writes.
- [x] Where tasks live [KingHost JSON, not Notion: no Notion rate limit, and the panel reads them directly].
- [x] `notion_schema_check.py` SPEC and `docs/ASSISTENTE_ESQUEMA.md` updated for the new properties.
**Done when**
- [x] Every item above has an answer written in the Decision log.
- [x] Notion structure changed with Bruno's OK (no client data written), schema check green.
- [x] Bruno signs off. **OK Bruno — 2026-12-21** (the SQLite box stays open until its result is read).
**Evidence:** filled in; see "Step 6.0 — Phase 6 decisions + Notion schema for the pipeline 🔒" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 6.1 — Old dashboard review (videoprospect-desktop) 🔒
**Goal:** know what Bruno's old dashboard (`G:\Bruno\CLAUDE\videoprospect-desktop`) has that belongs here, before the admin
panel's layout is fixed.
**Tasks**
- [x] Read-only inventory: screens, features, data sources, integrations. Nothing run, nothing changed there.
- [x] Table: feature · what it does · keep / adapt / drop (proposal) · which Phase 6 step it would join.
**Done when**
- [x] Bruno marked each feature keep / adapt / drop; kept ones are added to the right step (Decision log).
- [x] Bruno signs off. **OK Bruno — 2026-12-21**
**Evidence:** filled in; see "Step 6.1 — Old dashboard review (videoprospect-desktop) 🔒" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 6.2 — Admin panel shell: desktop + phone, "Ver como cliente" 🔒
**Goal:** one admin app, two layouts. Reuses Bruno's login (`/painel/a/<link>` + PIN, cookie `painel_a`, 3.6).
- **Desktop:** side menu: Hoje · Precisa de ti · Calendário · Revisão semanal · Planejamento · Desempenho · Tarefas ·
  Clientes. **Phone:** bottom tabs Hoje · Precisa de ti · Calendário (Pausar always reachable). Review, planning and
  performance are desktop-first; on the phone they open read-only.
- **"Ver como cliente"** (top right on each client): the client's own screens, read-only, with a strip
  "Você está vendo como <cliente>". No write can happen as the client.
- The existing Pedidos page moves inside (Precisa de ti). Montserrat only, brand colours, PT-BR.
- **Board (from the old dashboard's Kanban, 6.1, Bruno 2026-12-21):** in the admin, the pieces as a board by Status
  (Ideia → Publicado), per brand or all brands. Built by improving the Andamento board that already exists here (4.1),
  not by copying the old one: drag to change Status, with the same confirm-before-write rules as everywhere.
**Done when**
- [x] Works at 360 px and 1440 px (screenshots); labels never wrap (`test:labels`).
- [x] Isolation test: "Ver como cliente" sends no write, and a client session can't open any admin route.
- [x] Bruno signs off on the look.
**Evidence:** filled in; see "Step 6.2 — Admin panel shell: desktop + phone, 'Ver como cliente' 🔒" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 6.3 — Hoje + Precisa de ti
**Goal:** the first screen answers "what goes out today and what do I need to do today".
- **Hoje:** banner on top ("Hoje: 2 publicações · 3 coisas para fazer"), then today's posts by time with state + Pausar,
  today's recordings, tasks due today.
- **Precisa de ti:** approvals waiting for Bruno, date conflicts, Travou tasks, Bloqueado pieces, client requests (3.6).
  Each row has its own action.
- **Saúde block** (system design, Bruno 2026-12-21): last cron run per clock (cron-job.org / GitHub), last PC check-in,
  tasks waiting · running · Travou, Notion errors today, days until the Instagram token expires. Anything red → a row in
  Precisa de ti and ONE push (not one per item), so Bruno sees it before a client does.
- **From the old dashboard (6.1, Bruno 2026-12-21): admin only.** KPI cards on top of Hoje, each one opens its filtered
  list (e.g. "3 para aprovar" → those 3). Clients never see it.
**Done when**
- [x] Fixtures cover every row type (Teste / Teste B only); contract check green.
- [x] Counts in the banner equal the list lengths (test).
- [x] Saúde: fixtures for each red case (old cron run, old PC check-in, Travou task, token < 7 days) → one row each in
      Precisa de ti and a single push (test).
**Evidence:** filled in; see "Step 6.3 — Hoje + Precisa de ti" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 6.4 — Approval rules: Bloqueado, fingerprint, Atrasado, Pausar
**Goal:** the rules from the "How the pipeline works" box, enforced on the server.
**Done when**
- [x] Tests: Bruno's approval alone → Aprovado; client "não pode seguir" → Bloqueado + push/email to Bruno; changing video,
      date or time → back to Para aprovar; time passed without approval → Atrasado, never published; Pausar 1 s before
      publish → not published.
- [x] Pausar works from the phone (Android, real device). Bruno 2026-12-22: "It works" (Pausar → "Pausado", still there after refresh, Retomar clears it), after the Publicar of 6.2–6.4.
**Evidence:** filled in; see "Step 6.4 — Approval rules: Bloqueado, fingerprint, Atrasado, Pausar" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 6.5 — Datas do ano (annual session) + conflicts on the calendar 🔒
**Goal:** important dates are decided **once a year with Bruno**, not fetched from an API.
- At the start of the year Claude brings a draft list (holidays + commemorative days that fit food brands: Dia do Vinho,
  Dia da Pizza…). Bruno and Claude go through it together; Bruno picks the dates and which brands each one matters to.
- Saved in Notion **Datas especiais** (Nome · Data · Tipo: feriado / data comemorativa · Marcas · Ideia). Stays fixed for
  the year; Bruno can add a date anytime.
- The calendar shows them; monthly planning (6.11) looks ahead and suggests a piece for each one that matters.
- **Conflicts flagged:** publishing (two pieces of the same brand at the same time, weekly quota short or over) and
  production (a recording clashing with Bruno's Google Calendar).
- **Cronograma (from the old dashboard, 6.1, Bruno 2026-12-21):** the calendar reads Notion (Posts, Gravações, Datas
  especiais), coloured by type (gravação · publicação · entrega · data especial), with a progress line per brand.
  **Full-screen mode** on the desktop, and a working phone layout (month list / day agenda), not a squeezed grid.
- **Phone first, as slides (Bruno 2026-12-22):** the dates review is a slide per date on the phone (swipe; Manter / Pular;
  tap the clients it matters to); the phone calendar swipes day by day / week by week. The computer layout comes second.
**Done when**
- [x] 2027 list reviewed and saved with Bruno (Notion OK, 2026-12-22).
- [x] Conflict rules tested with fixtures. (2026-12-22, see Evidence: piece 2)
- [x] Bruno signs off.
**Evidence:** filled in; see "Step 6.5 — Datas do ano (annual session) + conflicts on the calendar 🔒" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 6.6 — Tarefas queue on KingHost (claim, checkpoint, Retomar)
**Goal:** the demanda contract from the box above, as an API the PC worker and the admin panel share.
- `tasks.php`: create (from the panel), claim (lease 10 min, so two runs never take the same task), checkpoint (after each
  step), finish (result), fail (→ Travou, with the step and the error), retomar (Bruno). Worker key in `secrets.json`.
- The admin panel shows tasks by state; Travou ones also land in Precisa de ti.
- **Queue rules (research 2026-12-21, see Decision log):**
  - One JSON file per task in `data/tarefas/`, read and written under `flock`. Our own small PHP; no framework, no WordPress.
  - **Lease, not take:** claim stamps `até` (deadline) and adds 1 to `tentativa`. The file stays until finish.
  - **Heartbeat:** a long step calls `extend` every minute, pushing `até` forward.
  - **Fencing:** checkpoint / extend / finish / fail carry the `tentativa` they got; an old number is refused (409) and
    changes nothing, so a frozen run that wakes up can't overwrite the new one.
  - **Janitor in the every-minute cron:** expired leases go back to Na fila.
  - **Backoff + jitter:** after a failure the task waits 1, 2, 4… min plus a random few seconds before it can be claimed.
  - **Attempt limit:** 3 attempts → Travou, keeping the last step and last error (the "dead letter" shelf).
    **Retomar** = fresh attempts, continues from the last checkpoint.
  - **Small steps:** a routine is a list of short numbered steps; each one is safe to run twice (checkpoint after each).
  - **No head-of-line blocking:** a Travou task never blocks the others, not even of the same brand.
  - **Step log:** each task keeps one line per step (time, step, result/error) for Bruno to read.
  - Every worker check-in records "PC visto em" (for the 6.3 Saúde block).
**Done when**
- [x] Tests: two claims at once → only one wins; an expired lease → the task can be claimed again; Retomar continues
      from the last checkpoint; a worker key can't call admin actions. (2026-12-22, see Evidence)
- [x] Tests: a report with an old `tentativa` is refused and changes nothing; `extend` keeps a long step from expiring;
      3 failures → Travou with the last error; the wait after a failure grows and is never exactly the same twice
      (jitter); a Travou task doesn't block the next task of the same brand. (2026-12-22, see Evidence)
**Evidence:** filled in; see "Step 6.6 — Tarefas queue on KingHost (claim, checkpoint, Retomar)" in [docs/ROADMAP_ARCHIVE.md](docs/ROADMAP_ARCHIVE.md).

## Step 6.7 — PC worker + first real routine 🔒
**Goal:** prove the loop end to end with one small, real job.
- **Review requirement (Bruno, 2026-12-22):** the job must produce a usable review page with clickable reference
  links and persistent approve/discard decisions. A text-only task result does not finish the delivery.
- Windows Task Scheduler starts the worker every few minutes. It claims a task and runs the routine: a script, or headless
  Claude Code (`claude -p`, existing subscription, no new fee) with an existing workspace skill or job.
- Routine needing Bruno's OK → task goes to Precisa de ti + push (3.7) and waits.
- **Worker rules (research 2026-12-21):** asks KingHost for work (KingHost never calls the PC); if KingHost doesn't answer,
  waits for the next run instead of looping fast; sends `extend` every minute during long steps (DaVinci, research);
  timeout on every outside call; a step is never marked done before its result is saved.
- Bruno chose two pilot routines on 2026-12-22: analysing a local video at 25 FPS with synchronized audio, and
  producing one pilot brand's daily menu Stories. The latter uses Bruno's existing source and template.
- **Scope update later on 2026-12-22:** Bruno simplified meme research to theme, views and available engagement.
  Detailed video/audio analysis is now an optional follow-up. The integrated analysis test was stopped at his request.
- **Connection priority (2026-12-22):** finish connecting and scheduling the worker on this PC before the first
  simplified shortlist. Preparing the other PC follows the successful local connection.
**Done when**
- [ ] The first routine ran from a panel task to a result in the panel, three days in a row.
- [ ] The delivered references open in an admin review page; Bruno can open each original and approve, discard or
      undo a selection, with decisions preserved after reload. Internal idea approval is separate from client approval.
- [ ] Killing the worker mid-task → after the lease ends the task is back in the queue and the next run finishes it from
      the last checkpoint; after 3 kills → Travou shows where it stopped; Retomar finishes it.
- [ ] KingHost offline during a run → the worker stops calmly (no fast retry loop) and resumes next run.
- [ ] Bruno signs off.
**Evidence:**
- **Local worker (2026-12-22):** `tools/pc_worker.py` claims only tasks configured on this PC, extends a lease during
  a long step and saves step completion locally before reporting the checkpoint. Added a separate execution identifier
  so an old run cannot report after Retomar resets the attempt count. PHP queue and contract checks passed, including
  the stale-report regression. The local worker test interrupted the checkpoint request, allowed the lease to expire
  and verified a clean resume without rerunning its saved step. An unavailable server stopped the run without retries.
- **Video pilot preparation (2026-12-22):** `tools/preparar_video_worker.py` produced 50 frames at 25 FPS and 2.020 s
  of audio from a synthetic two-second clip. With the real TikTok reference Bruno provided, the downloader's older
  yt-dlp package failed extraction. `yt-dlp` 2026.12.12 downloaded the MP4 and supplied views, likes, comments and shares.
  The worker produced 809 frames at 25 FPS with audio. A repeat reused the download. See the automatic analysis
  evidence below. The menu template, production worker deployment and three-day pilot are pending.
- **Video Downloader maintenance (2026-12-22):** the Windows app uses a separate official yt-dlp engine and checks
  the stable release on the first download after 24 hours. A candidate update is verified before replacing the engine.
  Tested the actual upgrade from 2026.07.04 to 2026.12.12, the offline fallback, the TikTok download, and local MP4/MP3 output.
- **Windows installation preparation (2026-12-22):** `tools/instalar_worker.py` validates the local config and registers
  a user-scoped Windows task at logon and every two minutes when run with `--instalar`. Validation and the task XML
  passed local checks, and `test_pc_worker.py` passed again. A real schedule has yet to be registered. The production
  key, configured routines, production deployment and three-day pilot remain pending. Bruno chose to validate here
  before configuring the second PC.
- **PC connection preparation (2026-12-22):** `tools/configurar_worker.py` prepared a matching worker key in the two
  gitignored private configs. Offline config-upload validation and worker tests passed. The initial production ping
  returned HTTP 404. Uploading the updated private config awaits Bruno's FTP authorization. A successful check-in
  is required before registering the schedule. The local config currently has zero routines assigned.
- **Generated task results and transcript (2026-12-22):** the worker now reads an optional `resultadoArquivo` from
  its task folder and sends the generated report to the panel. `test_pc_worker.py` verified that output through the
  real local PHP queue after a disconnection. A private Python environment with faster-whisper produced 10 timestamped
  Spanish transcript segments for the TikTok pilot. Audio is decoded through FFmpeg to avoid a PyAV incompatibility.
  The transcript is used by the automatic visual interpretation described below. Direct soundtrack listening remains
  pending, so exact musical beats, track identity and voice attribution have yet to be verified.
- **Automatic visual analysis (2026-12-22):** nine chronological contact sheets contain all 809 sampled frames at
  25 FPS (108 × 192 px per cell). `analisar_video_worker.py` invoked the authenticated Claude Code with Read only.
  The initial run failed the coverage check. The final run recorded successful reads of all nine sheets and the
  transcript, then saved a timecoded analysis, original shooting proposal and 1520-character panel summary. The real
  generated summary was submitted through `pc_worker.py` to a task on the local PHP test server and read back from the
  admin view with state Feito and identical text. Outputs stay under `private/worker-pilots/`. The report flags uncertain
  transcript words and the missing direct soundtrack listening. The `piloto_video_worker.py` entry point connects the
  stages, while the complete sequence in a single invocation is still to be tested.
- **Continuation verification (2026-12-22):** production `pc_worker.py --conectar` succeeded. The existing Windows
  task `BrunoEdita-Painel-Worker` is enabled, runs at logon and every two minutes, and its last result was 0.
  The installer refused to create a duplicate; the existing task was inspected without replacing it. This supersedes
  the earlier pending-connection / pending-schedule notes above. Local configuration is valid but still has **zero
  assigned routines**; a successful check-in is not evidence that a real routine ran.
- **Recovery harness (2026-12-22):** `npm.cmd run test:worker` passed both `test_pc_worker.py` and `test_tarefas.py`.
  Added actual worker subprocess termination at the boundary between a saved local result and its PHP checkpoint:
  three kills and expired leases led to Travou at the last acknowledged step; Retomar completed with the saved report,
  without running the saved steps again. Existing disconnect, offline, stale-report, concurrency and contract checks
  also passed. These are local tests with fake Notion, not the three-day production pilot. `AGENTS.md` directs Codex
  to the same project rules and harness. Bruno chose the meme shortlist as the first routine; brand and theme are
  recorded only in its gitignored briefing.
- **First real shortlist (2026-12-22):** `tools/shortlist_memes_worker.py` queried eleven previously researched public
  TikTok links through yt-dlp without downloading media. Eight had verifiable metrics; three were excluded as
  unavailable. The task ran through the production queue and returned Feito, step 1/1. An authenticated read-back
  confirmed its 1115-character result exactly matched the saved local summary. The full report, metrics, proposals
  and actual brand/theme remain under gitignored `private/`. This is one production run, not a three-day pilot.
  Discovery was operator-assisted; no video/audio analysis or client approval occurred.
- **Workflow documentation (2026-12-22):** `docs/MEME_RESEARCH.md` records the collector schema, provenance,
  partial failures, resume behavior and a two-workflow n8n design. `docs/N8N.md` links it. n8n orchestration,
  idempotent task creation and remote full-report retrieval are explicitly future work. Four offline collector
  tests passed for ranking, missing metrics, wrong video IDs, cached restart, duplicate inputs and total failure.
- **Review flow (2026-12-22, local; NOT deployed):** a job configured with `relatorioArquivo` uploads structured
  references atomically with finish. Tarefas links to `/admin/tarefas?revisar=<id>` with original links, observed
  metrics and collection time, publication date, proposed adaptation, Aprovar ideia / Descartar / Desfazer decisão.
  Decisions persist in the private SQLite store; the admin-only single-task GET keeps older review links usable.
  Local PHP tests passed worker delivery, response contract, approval persistence, client isolation, write-origin
  guards and invalid reference rejection. Browser tests passed review, reload, discard, undo and return navigation
  at 320, 360 and 1440 px. Existing Tarefas UI, worker/queue harness and production build passed. FTP publication
  requires Bruno's explicit OK; the previous text-only live task has no structured review yet.
- **Actual-reference preview (2026-12-22):** an isolated localhost preview now presents the eight verified pilot
  references with real links and review controls. It uses a mock admin session, never calls production, and stores
  preview decisions in gitignored `private/meme-shortlist-preview-decisions.json`. A browser check verified all eight
  cards. The production build and offline package simulation passed (60 files; simulation assumes no remote manifest).
  A live manifest comparison could not run because FTP credentials are unavailable to this session. Nothing uploaded.
- **New PC transfer (2026-12-22):** 690 project files matched the old PC's share; the Git index differed.
  Relocated the ignored PHP configuration and the three old drive paths in one existing worker assignment.
  Recreated the private Python environment using the available Python 3.12 and verified the migrated yt-dlp
  starts. Retained the copied Python 3.13 environment for optional video tooling. Worker config validation,
  production build and the four suites under `npm.cmd run test:worker` passed on this PC with fake Notion
  and the local PHP/SQLite queue. The public panel returned HTTP 200. Its served bundle lacked the local
  review's approval button. The historical Windows worker task was absent from this PC's Task Scheduler query;
  current production heartbeat and worker cutover are pending. WA04's five containers were running with four
  persistent volumes and the localhost dashboard returned HTTP 200. This confirms service availability;
  WhatsApp delivery, restart recovery, the live review and the three-day pilot are pending.
- **Scheduled check-in on the new PC (2026-12-22):** KingHost accepted the production check-in. Admin read-back
  confirmed the copied assignment was Feito and had no structured review. Preserved it in a private backup and
  registered the new PC task with zero assignments. The on-demand and timed runs returned 0. Task Scheduler
  shows both logon and two-minute triggers. The old PC's scheduler query returned network path unavailable,
  so assignment cutover remains open. The offline deploy simulation passed and FTP credentials were unavailable
  on both PCs. Bruno requested to review the browser preview before authorizing an upload.
- **Bruno's browser preview (2026-12-23):** Bruno opened the eight-reference review in Edge and confirmed it
  worked. The local browser tests passed at 320, 360 and 1440 px, and the worker suite passed again. The
  production upload, live review, three-day pilot and final sign-off are pending.
- **Background worker launch (2026-12-23):** The two-minute task used the console interpreter `python.exe`,
  which opened a window in Bruno's Windows session. Switched the installed task and the installer to
  `pythonw.exe`. The new action returned 0 on a manual scheduled check-in, with the two-minute and logon
  triggers preserved.
- **KingHost deploy TLS (2026-12-23):** The launcher's first upload attempt passed the Notion schema check
  and stopped before FTP login because the new PC's Python trust store could not validate the GlobalSign
  issuer chain. The deployer now also loads the existing Mozilla CA bundle from portable PHP. Verified a
  TLS 1.3 handshake using the cached intermediate and a freshly fetched intermediate, both with hostname and
  full-chain verification. The offline deploy simulation passed. These checks sent no FTP login or files.
- **Production deployment (2026-12-23):** Bruno ran Publicar. The hosted bundle contains the review UI.
  The standard post-deploy check passed 28 checks, including the unchanged portfolio snapshot. All six
  authenticated admin views returned 200 and matched the contract. The client check could not run because
  zero login accounts were listed. The exact PHP reader and direct Notion reads found three active rows, with
  one login account whose `Conta` relation points to itself. The admin excludes linked rows from login accounts.
  Await Bruno's approval to clear the self-link on that one account. No Notion write or pilot task was made.
- **Notion correction and structured pilot day 1 (2026-12-23):** With Bruno's approval, cleared only the
  main login account's self-link in `Conta`. The direct Notion read-back confirmed the login remained active.
  The live check passed 11 checks, including eight screens for one active account with three brands.
  The first structured production task returned Feito (1/1), with eight reference links matching the report
  on the new PC. The task uses a fresh ID assigned to this PC. Scheduled the remaining daily submissions for
  2026-12-24 and 2026-12-25 at 10:00 São Paulo time, under the current Windows login. Each task creates or
  recovers its dated queue entry only on the intended calendar day. The remaining results, Bruno's review
  of the live page and final sign-off are pending.
- **Scheduled pilot verification (2026-12-23):** Each remaining submission now waits for its worker result
  and records the timestamp and reference count privately after matching the ordered live links against the
  report saved on this PC. Reused the existing day-one task to verify the check and recorded its eight
  references. Verified that the December 24 and 25 triggers are still set for 10:00 São Paulo time.
- **Evening recheck (2026-12-23):** The day-one task was still Feito and its eight live links matched the
  local report in order. Windows Task Scheduler showed both remaining submissions ready for 10:00 São Paulo
  time on their respective dates. The worker's 22:08 run returned 0. Both scheduled tasks use the current
  Windows login. `npm.cmd run test:worker` passed all four local suites. The remaining deliveries and Bruno's
  sign-off are pending.

## Step 6.7a — Watch the video / see the image on the post (from a Drive file link) 🔒
Bruno requested to start this local build on 2026-12-23 while the scheduled 6.7 pilot continues. The earlier
step stays open until the production evidence and sign-off are recorded.
**Goal:** the client (and Bruno in "Ver como cliente") watches the Reel or sees the Feed image **inside the post page**,
instead of a "Ver vídeo" button that leaves the panel. Works with the "Link Drive" Bruno already fills in Notion; no
Drive API, no service account, no video bytes on KingHost (6.0 decision). 6.7b later fills the same field by itself.
- **How Drive is shown (no API):** every Drive file has two public addresses that work in a page when the file is shared
  as "Qualquer pessoa com o link → Leitor":
  - picture: `https://drive.google.com/thumbnail?id=<ID>&sz=w1080` (a frame for a video, the image itself for a photo);
  - player: `https://drive.google.com/file/d/<ID>/preview` in an `<iframe>` (Drive's own player; plays video, shows images).
- **Server (`lib/data.php`):** read the file id out of "Link Drive" and add it to the item answer, next to `driveUrl`:
  `drive: { kind: "file" | "folder", id, resourceKey }` or `null`. Accepted shapes: `/file/d/<ID>/…`, `open?id=<ID>`, `uc?id=<ID>`,
  `/drive/(u/N/)folders/<ID>`. Anything else → `null` (the button stays as today). Contract (`scripts/contract.mjs`),
  `docs/API.md` and Teste fixtures updated (ids like `EXEMPLO-TESTE` only: public repo).
- **Post page (`Detail.jsx`), phone first:**
  - Reel / Story / Meme (video): the picture in a 9:16 frame with a ▶ button; a tap swaps it for the Drive player. The
    player loads only on tap (a page with many iframes is slow on the phone, and nothing loads in lists).
  - Feed (image): the picture in a 4:5 frame; a tap opens it full screen.
  - Below it, small: "Não abriu? Ver no Google Drive" (Google sometimes asks to sign in inside the frame, and the panel
    can't see that).
  - Folder link: no preview; the button reads "Abrir pasta no Drive". In the admin view, a warning on the post:
    "Link Drive é uma pasta: cole o link do arquivo para o cliente ver aqui".
  - Picture fails to load (file not public, deleted, still processing) → no broken frame: "Vídeo ainda não disponível
    aqui" + the Drive button. In the admin view: "Arquivo não está público no Drive".
- **Bruno's routine (written in `docs/` for the panel):** in Drive, right-click the final file → Compartilhar → "Qualquer
  pessoa com o link" → Leitor → Copiar link → paste in the post's "Link Drive" in Notion (or by the assistant, step 5).
  A public link works for anyone who has it; it is long and not listed anywhere (same trade-off as 6.7b, open decision 2).
- **Check before building:** the service worker (`public/sw.js`) must not cache or block drive.google.com; no
  Content-Security-Policy blocks frames/images today (`public/.htaccess` has none). If one is added later, it must allow
  `frame-src https://drive.google.com` and `img-src https://drive.google.com https://*.googleusercontent.com`.
- **Not in this step:** carousels (several images = several links; decided with 6.7b / 6.8), finding the file
  automatically (6.7b), "o vídeo mudou" (6.7b's checksum).
**Done when**
- [ ] Teste post with a public video file link → picture + ▶; tap plays inside the panel on Bruno's Android phone and on
      the desktop, in the client panel and in "Ver como cliente".
- [ ] Teste Feed post with a public image file link → the image shows; tap opens it full screen.
- [ ] Folder link → "Abrir pasta no Drive" + the admin warning; private file → the fallback text, no broken frame.
- [ ] Post list / week / month screens load no Drive player (checked in the network log).
- [x] Contract check + UI tests pass (`check-contract`, `test-approve-ui`, `test-admin-ui`); `prepush_check.py` clean.
- [x] Bruno saw a local preview before the upload; deploy with Bruno's FTP OK.
- [ ] Bruno signs off.
**Evidence:**
- **Local implementation (2026-12-23):** Item responses describe the Drive file or folder. The detail page
  loads the player on tap, enlarges Feed images, and keeps the original Drive link. Folder links and failed
  thumbnails show readable fallbacks. Browser tests passed on a 320 px viewport and in desktop
  Ver como cliente, including no Drive requests from the board and calendar. Validated ten URL cases in PHP,
  86 contract fixtures, the detail, approval and admin browser suites, and the production build. The full
  pre-push scan passed after removing a real pilot name from an older roadmap entry. Bruno's own Android
  check, preview review, FTP upload and sign-off are pending.
- **Shared Drive samples (2026-12-23):** The loopback demo rendered and enlarged the actual image. It rendered
  the actual video thumbnail and received a successful response for the embedded Drive player after tapping.
  Verified the two sample URLs are absent from the public app and repository documentation.
- **Bruno's preview (2026-12-23):** Bruno opened the local preview in Edge and confirmed it worked.
  The KingHost upload still needs his approval, followed by the live and Android checks and sign-off.
- **Production preview and links (2026-12-23):** With Bruno's approval, set just the two `Link Drive` fields
  on the matched December 22 Reel and Story before the KingHost upload. The Story preview uses a neutral
  control for stills and videos. Confirmed the new production bundle is live and both individual file links
  appear on their correct posts in the hosted client view. All 28 post-deploy checks and 11 authenticated
  data checks passed. The Android playback check and Bruno's sign-off remain open.

## Step 6.7b — Export folder → Google Drive → panel shows the finished posts 🔒
**Goal:** every piece saved for publication has a folder in the client's synced Drive structure. The panel finds
finished exports in Google Drive and shows them on the right item in the admin calendar and client approval.
- **Sync and access:** use Bruno's existing `_EXPORTS` root. The exact network path is in the private
  Drive handoff. Work in the synced folder on the PC when available, or in Drive with the proper access.
  The hosted panel reads Google Drive directly from KingHost through a dedicated read-only connection shared
  only into the chosen export area. Previously synced media stays available while the PC is off the network.
  Create the folder and save each export on one side of the sync. Drive for Desktop propagates the change to
  the other side. A local export becomes available to the panel after upload to Drive completes. During setup,
  confirm KingHost can list the verified cloud folder using the scoped connection.
- **Folder rules (Bruno, 2026-12-23):** one Stories folder per brand and day, with every Story for that day in
  the same folder. Each Reel and each Feed post gets its own folder. All slides of one carousel belong in the
  same Feed post folder. Proposed paths inside the chosen root:
  - `Teste/Stories/2026-12-23/` → `01.mp4`, `02.mp4`, `03.jpg`, `04.mp4`.
  - `Teste/Reels/R11111111/` → the final Reel.
  - `Teste/Posts/P33333333/` → the final image or the numbered slides of one Feed post.
  The local helper creates a stable code-only folder and reuses an existing `CODE - Titulo` folder.
- **Create or reuse the folder:** create it when saving the first export. Before publishing, check that the
  correct folder exists in Drive and that the final files are synced into it. If the folder is missing, the
  export workflow or an authorized Drive writer creates it before publishing. If the files are unavailable
  or cannot be placed in it, leave the item pending with the reason. The panel's Drive reader stays read-only.
- **Stories dates and review:** group published Stories by brand and actual publication date in São Paulo.
  Before sending a rescheduled Story, use the folder for the intended new publication day. If the confirmed
  publication time crosses into a different day, reconcile the file into the actual day's folder after
  confirmation without publishing again. Approve or request changes on each Story separately. A new revision
  invalidates only that Story's approval.
- **Matching folder → panel item:** use the post code in each Reel or Feed folder name, with the existing
  code-in-filename convention supported for exports from the earlier layout. Match a Stories folder to one
  brand and date, with numbered media in the intended order. Show the folder link in admin and use the
  individual file IDs for previews. Ambiguous or unmatched exports appear in "Exports sem post" in Precisa de ti
  for Bruno to attach.
- **KingHost never downloads the video** (6.0 decision). The cron lists the folder (`files.list`, changed files only,
  every few minutes) and stores id, name, size, `md5Checksum`, `modifiedTime`, thumbnail. The panel shows the thumbnail
  and plays the file in Drive's own player (`/preview`), opened by the client's browser straight from Google.
- **Fingerprint:** the Drive `md5Checksum` becomes the "revision" the 6.4 fingerprint is missing: a re-export of an
  approved post → "mudou o vídeo → aprovar de novo" automatically.
- The same file is what 6.8 hands to Instagram, so 6.8 reuses this lookup.
- **Client access (Bruno, 2026-12-23):** allow anyone with the individual final-media link to open it as
  a viewer. Apply that sharing to the final files used in the panel. The export root, client and content
  folders remain restricted. Verify client playback using the file links.
- **Limits:** Drive sync can take minutes for big files (the panel shows "enviando…" until `md5Checksum` appears);
  Drive's preview needs a few minutes to process a new video; Drive storage fills up (clean-up decided with 6.8).
**Done when**
- [ ] With Teste: four Stories saved in one daily folder appear in order. Two Reels saved on the same day
      each use their own folder, and a Feed post has a separate folder. Each matched export shows on the right
      item (admin + client panel) within 5 min of cloud sync, thumbnail + playable.
- [ ] With the PC off the network, KingHost can still find and display the already-synced exports via Drive.
- [ ] The export creates or reuses the right folder when saving the first file.
- [ ] One Story can be approved and another returned for changes in the same daily folder.
- [ ] Individual final-file links open without Google sign-in. The export root and content folders stay restricted.
- [ ] Re-export of an approved Teste post → back to "Para aprovar" with "o vídeo mudou".
- [ ] A file with no code → "Exports sem post"; one tap attaches it.
- [ ] KingHost logs show no video download (only metadata calls).
- [ ] Bruno signs off.
**Evidence:**
- **Planning verification (2026-12-23):** listed the network export root read-only and matched its three client
  folders to the supplied Drive root. Verified one existing export in both views. The Drive root was viewable
  signed out at verification time. URLs are in the private handoff. Check scoped KingHost access and reconcile
  existing sharing with the chosen final-file-only policy during setup.
- **Local preparation (2026-12-23):** Bruno deferred setting up the Google Drive service account and asked
  to continue work in this phase. The folder helper and read-only matcher run locally. The panel's Drive
  reader, automatic attachments, per-item approvals and deployment are pending. See
  [docs/DRIVE_EXPORTS.md](docs/DRIVE_EXPORTS.md) for the local workflow.
- **Local verification (2026-12-23):** A synthetic export tree passed the four-Story ordering check,
  separate folders for two same-day Reels, a Feed carousel, same-code folder reuse, and brand isolation.
  An incomplete file and duplicates stayed pending. Changing one Story changed only its local file
  fingerprint. The admin browser test verified the suggested export paths on Reel and Story details,
  and the production build and privacy scan passed. No real export folders were changed.

## Step 6.8 — Instagram publishing from KingHost (Teste first) 🔒
**Goal:** approved pieces go out on time with the PC off.
- One free Meta app; each brand's Instagram as a Business/Creator account linked to a Facebook Page. Long-lived tokens
  only in `secrets.json`; token expiry warned 7 days ahead in Precisa de ti.
- The final file stays in Drive. The cron checks the destination folder and final files as defined in 6.7b
  before creating the media container. It checks processing, reads Pausar again and publishes on schedule.
  Any temporary publishing access can expire while the client-view file link remains available.
  Applies to Reels, Feed images and carousels, memes and Stories.
- After publishing: Status Publicado, Instagram ID and link saved.
- **Never twice (research 2026-12-21):** before the publish call, `painel_sent_once('publicar:<post id>')` must say yes AND
  the post must have no Instagram ID yet. The key is built from the post itself, so a repeat builds the same key.
- **Failure:** retry with growing waits + jitter for up to 15 min, then Travou + push (6.0). Timeout on every Graph /
  Drive call.
- **Circuit breaker:** after 3 failures in a row across posts (e.g. token expired, Instagram down), stop calling for
  15 min, send ONE push ("Instagram fora: N posts parados"), then one test call; works → resume.
**Done when**
- [ ] On a Teste Instagram account: a Reel, a feed post and a Story published by the cron within one minute of schedule.
- [ ] A missing folder is created before posting with authorized write access. Publishing waits for the final file
      in Drive. A Story published on a later day is grouped under its actual São Paulo date and is sent only once.
- [ ] Pause test and failed-publish test (expired token) behave as decided in 6.0.
- [ ] Double-publish test: the cron run is forced to repeat after the publish call → still one post on Instagram.
- [ ] Drive link test: a large Reel (> 100 MB) is fetched by Instagram from Drive (not Drive's virus-scan page).
- [ ] Breaker test: token broken with 3 posts due → one push, not three; fixed token → the 3 go out.
- [ ] Then one real piece per brand, each with Bruno's OK. Bruno signs off.
**Evidence:**
- **Local build (2026-12-23), NOT deployed, off without an account in `secrets.json`:** `lib/instagram.php`, `lib/publicar.php`,
  cron job `publicar` (runs first), reasons in Precisa de ti, `configurar_fase3.py instagram`, guide `docs/INSTAGRAM_SETUP.md`.
- **Tests, all with a fake Instagram / Drive / Notion:** `tools/test_publicar.py` all ✓: Reel, Feed image and Story in the minute
  of the schedule; never twice (lost answer, killed PHP, Notion put back by hand); Pausar up to the publish call; > 15 min late
  → Travou + one push; private / PNG / too large / folder / wrong format caught 15 min before with the reason; Notion down →
  still goes out; breaker → one push, new token → the 3 posts go out; one brand's failure doesn't stop another; token renewal;
  no token or caption in the log. `test_deploy` 89 ✓, `test_fase3_setup` 39 ✓, 14 other PHP suites, `admin-shell`, `admin-ui`,
  build and 86 fixtures ✓. `prepush_check`: nothing found (FTP password not checked: not saved on this PC).
- **Drive, checked for real (1 KB read of 2 shared files):** `drive.usercontent.google.com/download` gives the raw file, also for a
  421 MB video; `drive.google.com/uc` gives the warning page. Whether Instagram fetches from it is still open (needs the live test).
- **Moved to Unified Login (2026-12-23, local, NOT deployed):** Bruno's new Meta app doesn't offer Instagram Login ("não está
  disponível para apps mais recentes"). Now `graph.facebook.com` v27.0; the token doesn't expire, so the renewal code is gone.
  Instead the panel asks once a day whether each token still works (Saúde: red when refused). `configurar_fase3.py instagram`
  lists the accounts a token opens and refuses one already used by another brand. Rerun: `test_publicar`, `test_deploy` 89,
  `test_fase3_setup`, `test_admin` ✓. Meta app created in Bruno's Facebook account and connected to a business portfolio. Login
  configuration created with 3 permissions (basic, publish, messages); no token or Instagram account connected yet.
- **Not covered yet:** carousels and stories rows with several files (need the 6.7b folder lookup), creating a missing folder,
  grouping a late Story under its actual date. The Done-when boxes above need live tests.
- **Live, first real account connected (2026-12-23):** system-user token in `secrets.json`; read-only calls to the real API gave
  the right account, publishing limit 0 of 100 and the publish permission. Bruno published and sent the secrets. Checked:
  live build = local build, `check_live` 28 ✓, live cron `publicar` on with 0 published / 0 stuck, `regras` on for 1 brand with
  0 changes, `saude` 0 red.
- **First real post (2026-12-23), with Bruno's OK:** one image Story (JPG, 1 MB), scheduled 19:08, on Instagram at 19:08:07 (Instagram's
  own timestamp). Exactly one new Story there; Notion got Publicado, the Instagram ID and the link by itself. Instagram does
  fetch a small image from the public Drive link.
- **Other two accounts (2026-12-23):** same system user, content access only, same token; the real API opens all three. Linked to
  their brands in `secrets.json`; Bruno sent the secrets and the live cron answers `regras` 3 brands, 0 changes, `saude` 0 red.
- **Second real post (2026-12-23), on the second account, chosen by Bruno:** a video Story (MP4 1080×1920, 18 s, 42 MB), scheduled 20:02, on
  Instagram at 20:02:11, exactly one; Notion updated by itself. The original (4K, 105.8 MB) was over the Story limit and had no
  sound, so a smaller copy with licensed music was made by hand. A post moved back from Agendado in Notion 46 s before its time
  did not go out. The third account has had no post yet. Still open: Reel, feed post, > 100 MB file, pause / failure / repeat / breaker tests.

## Step 6.9 — Metrics: weekly + monthly collection, Desempenho view 🔒
**Goal:** results come in by themselves and feed the next plan.
- Cron job weekly (Monday) and monthly (day 1): per piece views, likes, comments, saves, shares, reach; per brand followers.
  Snapshots kept on KingHost (JSON per brand per period).
- **Desempenho** (desktop): by piece, by brand, by format, period vs previous period.
- **Later, not now (Bruno 2026-12-21):** a branded PDF report of the analytics for clients (the old dashboard had a
  branded PDF). Montserrat only. Its own step when Bruno asks.
**Done when**
- [ ] Numbers for 5 real pieces match what Instagram shows (screenshot compare).
- [ ] A missed week is filled on the next run (same snapshot key → running twice changes nothing). Bruno signs off.
**Evidence:**
- **Read-only API check (2026-12-23):** on the three connected accounts, followers, the post list, likes and comments answer.
  Views, reach, saves, shares, watch time and Story numbers are all refused (error 10, no permission), although the token has
  `instagram_manage_insights`. Likely cause, to confirm: the system user has content access only on the accounts (6.8).
  Meta's docs: Story numbers last 24 h; under 5 viewers there are none; other numbers can arrive up to 48 h late.
- **Built locally (2026-12-23), not uploaded:** cron job `metricas` + store (`public/api/lib/metricas.php`), `admin.php
  ?view=desempenho` and `?view=capa`, page `src/pages/AdminDesempenho.jsx` + `src/components/DayChart.jsx`.
- **Tests:** `tools/test_metricas.py` ✓ (fake Instagram: refused, allowed the same day, down, a missed day, run twice, Story under
  5 viewers, Medido off / on, GET only, contract); `npm run test:desempenho-ui` ✓ (1440, 390, 320 px; text ≥ 12 px, touch ≥ 44 px).
- **First real collection, on this PC (2026-12-23):** 3 accounts, followers, 22 posts of the last 30 days with likes and comments,
  7 live Stories listed, all 29 covers. Views still refused (error 10). 0 of the pieces are linked to a Notion post yet.
- **Business Suite numbers (2026-12-23), on this PC only:** views, reach, likes, comments, shares, saves and watch time of all 63
  posts of the last 90 days read in Bruno's Chrome (view only), matched by brand + publish time, none left over. Likes and comments
  equal the API's on every post without Facebook or ads. One Reel compared with Instagram's own page: same views (4,465, of which
  Facebook 234). Not read: Stories, daily account views, account reach. `private/metricas_importar.json` → cron `metricas`; upload with
  `deploy_ftp.py --metricas` (needs its own OK). Tests after the change: `test_metricas`, `test_deploy`, contract, desempenho-ui ✓.
- **Not built yet:** the clients' version. **Not checked:** the numbers against Instagram's own
  screens (Done when 1); real insights answers (only the fake ones were tested).
- **Live verification (2026-12-23):** The hosted Desempenho route and authenticated 90-day API returned HTTP 200,
  and the hosted bundle includes Desempenho. The API listed 63 posts across three connected brands, with a dated
  Business Suite reading for each brand. Instagram Insights remained refused for all three. Local
  `test_metricas.py` and `test_deploy.py` passed again.
- **Compact look, admin + client (2026-12-23), on this PC only, NOT uploaded yet:** Hoje is about one phone screen (1,070 px on
  mock data, was ~2,530); posts and recordings open their own page (`/admin/item/:id`); brand logos instead of dots; stages per
  brand; client Andamento, Mês, Avisos, details and forms tightened. Checked: all UI suites (admin 1440/390/360/320 px, client
  412-320 px), contract (90 fixtures), `test_admin`, `test_metricas`, `test_deploy` (89 ok), build ✓. Screenshots with Teste
  data: `docs/screens/look/novo-*.png`.
- **Calendars and real logos (2026-12-23), on this PC only, NOT uploaded yet:** the client month speaks the admin calendar's
  language (icons with words, logos, totals, one written line per day; computer cells with logo + time + title). The three connected
  brands' Instagram pictures were read on this PC and looked at in the client month (pictures in `private/`). Fixed on the way: a day
  opened from Hoje could land on today (seen in the local dev version). All UI suites and the build ✓; no PHP change.
- **Monday push + weekly copy (2026-12-23), on this PC only, NOT uploaded yet:** Mondays 08:00-21:00, one push to Bruno with last
  week's posts and views per brand (likes + comments when a post has no views); opens Desempenho on that week. The PC worker saves
  a checked copy of the metrics store once a week in `private/backup/metricas/`; until the upload the server refuses that call and
  the worker tries again every 6 h, with its tasks untouched (scheduled run at 23:34: result 0). The push text was read with the real
  local numbers; nothing was sent to a real phone.
- **Missed week, tested with the fake Instagram (2026-12-23):** 7 days without a run → the next run fills the 7 days of account views
  and reads the posts published meanwhile; running again changes nothing. Cannot be recovered: that week's follower counts and
  Stories older than 24 h. The real accounts have not missed a week yet.
- **Tests:** `test_metricas`, `test_push`, `test_tarefas`, `test_pc_worker`, `test_admin`, `test_notify`, `test_publicar`, `test_deploy`
  (89 ok), contract (90 fixtures) ✓. `test_push` had failed at 23:33: the manual test push was blocked by quiet hours, against its
  own rule ("any hour"); fixed in `lib/rules.php`.

## Plan 6.9.1 to 6.9.4 — meme search and fixes, in small steps (approved by Bruno 2026-12-24)
**Order = number.** One small step at a time; stop and report after each. 6.9.1 safety → 6.9.2 meme search → 6.9.3 fixes → 6.9.4 leftovers →
agency features (own plan each). These blocks run while 6.7–6.9 still have open checks; those checks are tracked in 6.9.4.

### What the research showed
**GitHub (READMEs and issues read, nothing installed)**

| Project | How it works | Verdict for us |
|---|---|---|
| [TikTok-Api](https://github.com/davidteather/TikTok-Api) (Python, MIT, Dockerfile) | Hidden browser + cookie | **Don't depend on it.** Profile lists return empty since July 2026 ([#1311](https://github.com/davidteather/TikTok-Api/issues/1311), still open); a comment says hashtags too. The workaround there is useful: open the real page and read the answers it receives |
| [Douyin_TikTok_Download_API](https://github.com/Evil0ctal/Douyin_TikTok_Download_API) (Apache 2.0, Docker Compose) | Own server + PostgreSQL + Redis | The Docker option. Covers profiles and hashtags. Keyword search needs a logged-in account, no Instagram, Windows not mentioned. **Plan B only** |
| [OpenOutlier](https://github.com/codelasak/openoutlier) (extension, MIT) | Reads what the open page already loaded; TikTok, Reels, YouTube | **First choice to try:** score = views ÷ the account's own median; 2× or more is an outlier. Very small project, server part made for Mac, so Windows has to be tested |
| [Outlyr](https://github.com/aixisstudio/Outlyr) (YouTube, MIT) | Official YouTube API | **Try it as an app.** Good rules: Shorts and long videos have separate medians; low confidence when there are few videos |

Also checked: [Instaloader](https://github.com/instaloader/instaloader) (Python, MIT) has a Reels option. It joins the choices; Instagram may limit it without login.

None of the four states Windows support. What we already have runs on Windows: yt-dlp and `playwright-core` + installed Chrome.

**YouTube (captions read; long ones in part)**

| Video | What to take from it |
|---|---|
| [Instagram Viral Reel Finder](https://www.youtube.com/watch?v=XNBSqoIJX5U) | List of creators → last 15 days → top 2 of each. **Start from a list of profiles, not hashtags** |
| [How to Find Viral Reels in Seconds](https://www.youtube.com/watch?v=gqkLzOXsrbQ) | Same idea, top 5 per creator; suggests running it on a daily schedule |
| [Viral Video Topic Finder](https://www.youtube.com/watch?v=uub34oy_SOI) | Search by theme, last 7 days, filter by language, remove repeats. Its score uses subscribers; median is fairer |

A fourth, [TikTok Trend Analysis](https://www.youtube.com/watch?v=q5djnUWYcUE), uses AI to adapt a trend to each brand. All three
Instagram/TikTok videos use **Apify**, an outside scraping service, for the difficult part.

**Tested on this PC (2026-12-24):** YouTube theme search works in 1–2 s. TikTok profile worked 1 time in 3. TikTok hashtag is
broken in yt-dlp. Instagram's official API refuses other accounts' Reels.

**Choices that follow**
- **The real apps are the choices** (Bruno, 2026-12-24). Each GitHub project gets its own folder and runs as itself; Bruno picks which one
  searches, like choosing a Claude model, and can run several side by side. In the panel they are called **Buscador**.
- A small adapter per app turns its answer into the same card, so the panel doesn't care which app found the video.
- An app that doesn't work on this PC stays in the list as "indisponível", with the reason. It can be tried again later.
- Main source: a **list of profiles per brand**, read ahead every day and kept. YouTube Shorts adds search by theme.
- **TikTok automatic reading: later, not now** (Bruno, 2026-12-24). The profile list and data keep a place for it. When it comes back:
  yt-dlp first, then the public page in a separate Chrome profile. A pasted TikTok link still works.
- **Never** log in with Bruno's or a client's account. No captcha or block bypass: blocked means "sem resposta", try later.
- Instagram: links pasted by hand at first. Automatic reading only if the test in 6.9.2.1 proves reliable without login.
- **Docker only for the app that needs it** (Douyin_TikTok), and later. Not installed, needs PostgreSQL and Redis on a PC with about 5 GB of RAM free, and doesn't solve Instagram.
- No paid service unless Bruno asks.

### Rules for these steps
**Watch out:** the TV session has uncommitted changes in `admin.php`, `api.js`, `App.jsx`, `index.css`, the contract and fixtures.
Check `git status` before each step, and commit or finish that work before steps that touch them. The PC worker runs
from this folder every 2 min, so test edits on a copy first.

**Bruno's OK is needed for:** profile lists (6.9.2.1.1), any upload, push, install or download, and each 🔒.

### Verification

- **Every step:** its own test plus the related suites (`test_pc_worker`, `test_tarefas`, `test_shortlist_memes`,
  `test_shortlist_review`, `test_plano`, `test_admin`), the contract, and UI suites at 320 / 390 / 1440 px, run in parallel. Screens looked at.
- **Sources:** automated tests use saved fake answers, so they don't depend on YouTube or Instagram. Real reads are counted separately.
- **Whole path (6.9.2.8):** phone → "Buscar memes" → this PC → ideas → draft in a week, checked on the live site after an approved upload.
- **Before a push:** `tools/prepush_check.py`, with Teste data only.

## Step 6.9.1 — Safety first
- [x] **6.9.1.1 Weekly → daily copy of `painel.sqlite` to this PC.** New `tasks.php` action `painel`, same pattern as `metricas`
  (`painel_met_copy`, `tools/metricas_copia.py`). Checked with SQLite before it is kept, in gitignored `private/backup/painel/`.
  *Done when:* a real copy exists; a broken download is refused; a failure doesn't disturb tasks.
- [x] **6.9.1.2 Restore test.** Open the copy in a local panel and compare drafts, approvals, dates and tasks. Write the restore
  steps in docs. *Done when:* counts match and the steps were followed once.

**Evidence:**
- **6.9.1.1 built, server part NOT uploaded (2026-12-24).** `tasks.php` action `painel` (PC key only) sends the whole `painel.sqlite`, read under
  the write lock; the store is not in WAL mode, and if it ever were the server refuses instead of sending a copy with holes. `tools/metricas_copia.py`
  now serves both copies: panel daily, metrics weekly. Kept only if the size matches the file's own header, SQLite's `quick_check` passes and
  the tables are there. Old copies are never deleted; a failure waits 6 h and touches neither the tasks nor the other copy.
- **Found by the test:** SQLite accepted a copy whose last page was cut short. The size check closes that, for the metrics copy too.
- **Tests:** `test_pc_worker` (copy equal to the server's database, a task made just before is in it, one a day, no key → 404, cut / empty / HTML /
  other database refused, server without the action, folder that can't be written), `test_metricas`, `test_tarefas`, `test_admin`, contract (94) ✓.
- **Live worker with the new code:** scheduled run of 00:32 gave result 0. The live server doesn't know `painel` yet, so no real copy exists.
  The next try is 6 h after the last one.
- **First real copy: 2026-12-24 06:34** (270,336 bytes, `quick_check` ok). One copy so far; the next one is due 2026-12-25.
- **6.9.1.2 done 2026-12-24.** `tools/testar_restauracao.py` put that copy into a local panel: 11 tables, every row the same (approvals 4, dates 37, tasks 3,
  ideas 8, publish log 3), three admin pages answer 200, Tarefas shows 3 of 3. Against the live database of the same day: nothing in the copy was missing there.
  Steps in [docs/RESTAURAR.md](docs/RESTAURAR.md). **Followed here only:** the steps on the real server were never tried.

## Step 6.9.2 — Meme search 🔒
**6.9.2.0 Humour first (before any app)**
- [x] 6.9.2.0.1 Study two creators Bruno likes: what is said, what is on screen and the numbers, strong **and** weak videos. First version of the
  humour guide in `private/buscadores/GUIA_DE_HUMOR.md` (2026-12-24: 128 videos with numbers, speech read in 23, from TikTok's own captions; no video downloaded).
- [x] 6.9.2.0.1b Wider than two comedians, at Bruno's request: food businesses on TikTok (6 searches, 36 videos with numbers, speech read in 25) and
  Instagram (8 posts; no view counts there). `private/buscadores/GUIA_PIZZA.md`. Nothing downloaded. Only a first sample; few weak videos in it.
- [ ] 6.9.2.0.2 Bruno corrects the guide: which kinds of humour are really theirs, which are not.
- [x] 6.9.2.0.3 Every Buscador reads the guide: it reads the speech, names the kind of humour, and only then looks at the numbers.
  Shares ÷ views counts more than views. A video whose joke wasn't understood is never suggested. (2026-12-24, see Evidence. An agent does the
  understanding, following `tools/memes/AGENTE.md`; the program refuses to rank or use a video nobody understood.)
- [ ] 6.9.2.0.4 Bruno's yes / no on each idea goes back into the guide.

**6.9.2.1 Prove the sources (no screen yet)**
- [ ] 6.9.2.1.1 Bruno gives **5–10 profiles per brand** (YouTube / Instagram) for the pilot brand first. Kept out of the public repo.
  - *Started 2026-12-24:* Bruno named two TikTok creators; nine more candidates came from the people they credit ("ib: @…") or film with
    (list in `private/buscadores/perfis.json`, not judged by Bruno yet). TikTok without login: yt-dlp read one creator (40 videos with views) and
    failed on the other; in Chrome both pages opened, but a login box came up when scrolling. Paid ads (#publi) must stay out: one had 157M views.
- [x] 6.9.2.1.2 Install and try the apps **one at a time**, each in its own folder `private/buscadores/<name>/` with its own
  packages. Before each install Bruno sees name, source and size. A fixed version is used, and its code is read before it runs.
- [ ] 6.9.2.1.3 Each app reads the same profiles, 3 rounds at different hours. Record success rate, time, and which numbers come.

| Order | Buscador | Network | What the trial must answer |
|---|---|---|---|
| 1 | `yt-dlp` (already here) | YouTube | Starting point; works today |
| 2 | `instaloader` | Instagram | Do public Reels with views come **without login**, and how many before Instagram blocks? |
| 3 | `openoutlier` | Instagram, YouTube | It is a browser extension: does it run in a separate Chrome profile on Windows, can the PC start it, and can we take its results out? |
| 4 | `outlyr` | YouTube | Needs a free YouTube key, which Bruno creates. Does its ranking come out through its own API? |
| Later | `tiktok-api` | TikTok | Profile lists broken now (#1311). Try again when fixed |
| Later | `douyin-tiktok` | TikTok | Needs Docker |

  The three video workflows use Apify, an outside service, so they aren't an app to install. Their method (last 15 days, top 2 per profile)
  becomes a ranking option in 6.9.2.5.
- [ ] 6.9.2.1.4 Write the result in ROADMAP. *Done when:* each app is marked **use / backup / indisponível** with its numbers. "Use" needs at least
  8 good reads in 10. If Instagram only works with a login, stop and ask Bruno: a separate account just for this, or pasted links.
  Bruno's and clients' accounts are never used.

**6.9.2.2 Profile list in the panel**
- [x] 6.9.2.2.1 Table `perfis` (brand, network, handle, active, last good read) + admin endpoints.
- [x] 6.9.2.2.2 Small list inside Planejamento: add by pasting a link, pause, remove. Shows "lido há 3 h" or "sem resposta".
- [x] *Done when:* a bad link is refused, a repeated profile isn't added twice, and clients can't see the list.

**6.9.2.3 The PC reads ahead every day**
- [x] 6.9.2.3.1 One adapter per approved app, same output shape (id, link, title, picture, views, likes, date, duration).
- [x] 6.9.2.3.2 Local store in `private/memes.sqlite`: one row per video and app (so apps can be compared), with a new reading of the numbers each time.
- [x] 6.9.2.3.3 Runs daily from `pc_worker.py`, a few profiles per run, with pauses and a time limit, never holding up other tasks.
- [ ] *Done when:* two days of readings exist; a source that is down keeps the old data and its date; running twice duplicates nothing.
  - *Built and switched on in this PC's worker 2026-12-24:* one profile per run, after the tasks, at most 150 s, about once a day each; a failure waits 6 h. YouTube by
    OpenOutlier, or yt-dlp when it is down; TikTok by yt-dlp; Instagram is not tried and says why. Tests ✓ (`test_memes_painel`). **The panel's list is still empty**, so there are no
    readings yet: it starts by itself when Bruno saves a profile. (The store is `private/memes/memes.sqlite`.)

**6.9.2.4 Start it from the web, safely**
- [ ] 6.9.2.4.1 New task type `memes` in `lib/tarefas.php`, carrying **only** brand, theme, period, app and ranking (both from fixed lists).
- [ ] 6.9.2.4.2 `tasks.php` claim accepts this kind; `pc_worker.py` maps it to one fixed local program. **The web never sends a command,
  path or address to run.**
- [ ] *Done when:* a task made on the phone is picked up within about 2 min; extra or strange fields are refused; hand-registered tasks still work.

**6.9.2.5 Ranking (the second, optional choice)**
- [ ] 6.9.2.5.1 **Do próprio app** (default): OpenOutlier and Outlyr use their own score. Apps that only collect (`yt-dlp`, `instaloader`) use ours:
  views ÷ the profile's median. Fewer than 8 videos → "pouca base".
- [x] 6.9.2.5.2 **Mesma régua**: the same median score for every app, for a fair comparison.
- [x] 6.9.2.5.3 **Top recentes** (from the videos): last 15 days, top 2 per profile.
- [ ] 6.9.2.5.4 For all: Shorts separate from long, no repeats, nothing already discarded or used, at most 2 per profile.
- [ ] *Done when:* invented numbers give the expected order; every card says why it was picked; missing data is said, never guessed.

- *Built 2026-12-24, not uploaded:* under "Mais opções": Equilibrado (default: Bruno's taste, the joke and the numbers), Acima do normal (mesma régua), Só recentes.
  6.9.2.5.1 stays open as written: each app's own score is stored and decides which videos of a profile are read, but it is not an order of its own, because the
  apps' scales can't be compared. Tests ✓: `test_memes`, `test_memes_painel`, `test:memes-ui`, publish gate.

**6.9.2.6 "Buscar memes" button in Planejamento**
- [ ] 6.9.2.6.1 Brand already chosen on the page + theme + period + **Buscador** (each with its networks and state) → button. Ranking sits under "Mais opções".
- [ ] 6.9.2.6.2 **"Comparar"**: tick two or more apps. They search the same profiles; an idea found by two apps appears once, credited to both.
- [ ] 6.9.2.6.3 Clear states: na fila · buscando · pronto · nada encontrado · PC desligado (from "PC visto em").
- [ ] *Done when:* double tap makes one search, the page can be closed and reopened, and it works at 320 px.

**6.9.2.7 Review the ideas**
- [ ] 6.9.2.7.1 `lib/shortlist.php` accepts YouTube and Instagram links too (today only TikTok), and up to 20 ideas in a comparison
  (today 10; 4 apps × 5). Old reports still open.
- [ ] 6.9.2.7.2 `ShortlistReview.jsx`: picture, network, "× o normal", views, date. Tap plays it in the official player or opens the original.
  - *2026-12-24:* the player is built (`Clipe.jsx`) and used in every place that shows a reference; checked with real YouTube, TikTok and Instagram addresses. The picture and "× o normal" on this old page are not.
- [ ] 6.9.2.7.3 Buttons: **Usar numa semana** (creates the existing draft, `painel_plano_save`), **Guardar**, **Descartar**.
- [x] 6.9.2.7.4 "Colar link" for something Bruno found alone, including Instagram.
  Bruno's current priority is to keep important posts he collects in Planejamento. Save the original link with its brand and a short note, find it again before choosing a week, and keep the reference when it becomes a draft.
- [ ] *Done when:* an idea goes from search to a week in 2 taps, and a missing picture doesn't break the card.

**6.9.2.8 One real search with Bruno 🔒**
- [ ] 6.9.2.8.1 Pilot brand, real theme, "Comparar", up to 5 ideas per app. The app's name and its reason stay **hidden** until
  Bruno marks each idea good or bad, so they don't influence the choice. Theme-search videos are compared only between apps that search by theme.
- [ ] 6.9.2.8.2 Scoreboard per app: good ideas ÷ ideas shown, reads that failed, and time. Compare apps on the same network. Repeat with a second theme; the best becomes the default. It keeps counting
  with real use, since two rounds is a small sample.
  - *Built 2026-12-24, not uploaded:* the page shows "Você gostou de: 2 de 3 do YouTube…", judged ideas only, all brands. Failed reads and time stay on this PC (`memes.py placar`).
- [ ] *Done when:* **at least 4 usable ideas** (one month's quota), and Bruno signs off. Only then the other brands' profiles go in.

**6.9.2.9 Ideias: swipe, bank, plan (added 2026-12-28 at Bruno's request, before 6.9.2.8 is closed)**
- [x] 6.9.2.9.1 Page **Ideias › Escolher**: one video at a time with its thumbnail, played inside the card; right = bank, left = never again, undo; the 5 most liked
  comments; one optional line written by Bruno. The week's pautas pass through the same cards.
- [x] 6.9.2.9.2 **Ideias › Banco**: liked videos, saved links, pautas and client suggestions as pictures, shared by all brands, showing where each was used.
- [x] 6.9.2.9.3 **Planejamento**: tapping an empty slot opens the bank in a window; one tap puts the idea in the slot. Bruno writes the idea; no AI text.
  The piece's form plays the reference itself, with ‹ › to go through the bank; words Bruno already typed stay (his request after seeing the preview).
- [x] 6.9.2.9.4 Seven kinds of search (theme, trending by subject, creator, similar, hashtag, sound, YouTube shorts) + ready ones, some every morning. Free, no login.
- [ ] *Done when:* uploaded with Bruno's OK, one real search asked on the phone comes back from the PC, and one idea reaches a real week.

**Evidence (2026-12-28, not uploaded, not committed):** `tools/test_ideias.py` (real PHP, fake Notion, invented pages) ✓ and `test:ideias-ui` ✓ at 320 / 390 / 820 / 1440
(screens in `docs/screens/6.9.2.9/`); contract 121 fixtures ✓; build ✓; 17 browser suites and 32 server suites ✓. Real searches on this PC:
theme 12 videos in 47 s, hashtag 8 in 48 s, creator 16 in 20 s, YouTube 7 in 33 s, similar 16 in 58 s, trending 20 in 65 s. Real videos in the new screens: thumbnails shown, a TikTok
played inside the card in Chrome at 390 and 1440. **Not checked:** the live site, a real phone, and the sound search with a real sound on its own.
**Known limits:** Instagram gives no thumbnail without login, so those cards show words; TikTok refuses its player on a local address only; some videos carry no "times above normal".

**6.9.2.10 Dia de gravação** (Bruno 2026-12-28: "I will need a report or a dedicated page to see all the things planned for that recording. Lets say im going to record 4 memes. I need to easily go through them in the making to show and reproduce.")
- [x] A draft of the plan can be tied to one upcoming recording of the same brand: "Gravar em" in the piece form, or "Escolher o que gravar" on the recording's page (several at once, without material first). Panel store only.
- [x] A tied draft sent to Notion creates the post with the Gravação relation. Posts linked in Notion show in the same list, with the reference, note and picture of the draft they came from.
- [x] The recording's page is the report: date, time, address, "O que gravar · N", checklist, "Começar gravação".
- [x] Shooting mode `/admin/gravar/:id`: one idea at a time, the video large, with sound and repeating, ‹ › and swipe, "Gravado ✓" → next one missing, undo, the list at the end, screen kept on, position and unsaved marks kept on the phone.
- [x] In one tap from Hoje ("Gravar"); from the calendar and the Planejamento week through the recording's page.
- [ ] Bruno used it on a real recording, on his own phone.
- [x] 🔒 Uploaded: Bruno pressed Publicar on 2026-12-28 23:50. The live app has the new screens (its file read from the site, 2026-12-29).

**Evidence (2026-12-28, local only, nothing uploaded, Notion never touched):**
`tools/test_gravar.py` 49/49 (old database without the column, other brand / past / unknown recording, choose, mark and undo on drafts and posts, the relation in `plano_enviar`, a recording deleted in Notion, client cookie 401 and nothing in week / item / combinar, contract on the real PHP answers).
`npm run test:gravar-ui` 64/64 (390, 320, 844x390 lying down, 1440; bad connection, expired session, reload). Pictures in `docs/screens/6.9.2.10`.
Screens, all pass: planejamento 34, ideias 61, combinar 81, admin-shell 93, admin-look 80, admin-ui 30, memes 32, pesquisa 16, tv 83, detail 81. Server, all pass: plano 54, ideias 85, combinar 92, receitas 43, tarefas 55. Contract 123 fixtures and build pass.
`test_admin.py` and `test_publicar.py` pass with this PC's OpenSSL setting (`OPENSSL_CONF`). All 51 suites again on the merged code ✓.
Real check: four real TikTok memes filmed one after the other at phone size (each played, 4 de 4 gravados); two more played in shooting mode on `painel.localhost`, one at a time, with sound, in desktop Chrome.
Not checked: a real phone (iPhone / Android), sound and screen lock there, real Instagram and YouTube videos in this page.

**6.9.2.11 Conectar as abas** (Bruno 2026-12-28: "now connect the tabs, start with the client page")
- [x] 6.9.2.11.1 **Client page** `/admin/clientes/<brand>`: Precisa de você, own tasks, next posts and what each one misses, recordings, weeks against the target, stages, ideas, Instagram, settings. Each block opens its tab already on that client. Ways in: Hoje, Clientes, search, the post / recording page. A client's request now shows whose it is.
- [ ] 6.9.2.11.2 The chosen client stays chosen from tab to tab.
- [ ] 6.9.2.11.3 Hoje shows the planning: pieces missing, videos waiting to be chosen.
- [ ] The rest of the list: Desempenho posts open the panel's post page; Calendário with drafts and empty slots.
- [ ] 🔒 Uploaded, after OK Bruno.

**Evidence 6.9.2.11.1 (2026-12-29, local only, not uploaded, Notion never touched):** `tools/test_cliente.py` 30/30 (every number equal to Quadro, Precisa de você, Revisão semanal, Dia de gravação and Desempenho; other brand, inactive brand, client cookie). `npm run test:cliente-pagina-ui` at 390, 320 and 1440 px ✓. Pictures in `docs/screens/6.9.2.11`. All 63 suites on the version merged with 6.9.3.10 and the finished Postar, contract 125 fixtures, build ✓ (two screen suites timed out on their first page load while all ran at once and passed when run again). Not checked: the live site with real clients, a real phone.
**Found on the way:** `test_admin.py` asked for recordings on fixed dates (28 to 31/12/2026), so from 2026-12-29 it failed and would have stopped "Publicar". It now uses dates counted from today.

*Not in this block:* automatic TikTok reading, AI adapting ideas to each brand, and clients approving ideas. All come after 6.9.2.8.

**GitHub app status (2026-12-24).** The first three source archives are staged under `private/buscadores/<name>/` for individual review and installation. All three passed the ZIP integrity check.

**Updated decision:** Bruno dropped Instaloader after the second anonymous Reel-list refusal. See the [Planning source review](docs/PLANNING_SOURCE_REVIEW.md) for ten replacements or comparison tools, independent reviews, recent tutorials and the common trial.

**Implementation order for the Planejamento button (Bruno, 2026-12-24)**

1. **Instaloader** — install the pinned source in a separate Python environment. Try one public profile anonymously and read only Reel metadata. If Instagram requires login, record the result and ask Bruno to choose the input. With a working source, map Reel IDs, dates and available metrics into the existing store.
2. **OpenOutlier** — test the extension in a dedicated Windows browser profile. Verify that its local bridge can return a selected profile's posts and native scores. Feed those records into the same store, with OpenOutlier credited as the source.
3. **Outlyr** — run its YouTube search service on loopback. Test the search response and error handling with fixtures, then run a theme search with Bruno's locally configured YouTube API key. Preserve Outlyr's channel-relative scores.
4. **For each tool** — connect its validated input to the existing Planejamento queue, scope results to that search and test selection → task → results → weekly draft. Verify empty results and unavailable sources on desktop and phone before enabling the choice and requesting deployment.

| App | On disk in `tools/memes/buscadores/` | What is needed |
|---|---|---|
| Instaloader | unavailable for dashboard searches | v4.16.1 (`1edcfb49130506d222d53ea283ae94334f99252c`, 354,833 bytes) installed in its private venv. On 2026-12-24 one anonymous trial read the public Instagram profile metadata. The Reel listing returned HTTP 401 asking to try later. Zero Reels returned. Retry in another trial window. |
| OpenOutlier | **ready, YouTube profiles only** | Pinned source `90d56905c8209cd6eec69166f9ce9332a57bfdc6`, own browser and data in its folder. 2026-12-24, public test profile, no login: YouTube 43 Shorts with its own score in 5–8 s (3 reads of 3). Instagram: "Profile not found". TikTok: captcha, not bypassed |
| Outlyr | installed and connected, waits for a key | Pinned source `af77c8f9b390b2d01101bf02412add7f393c88b8` + one local file (`postcss.config.mjs`, empty, so its build ignores ours). Its 44 tests and build pass, 0 known vulnerabilities. Opens in 1.3 s on 127.0.0.1 only during a search. Needs `private/youtube_api_key.txt`; no real search done yet |
| TikTok-Api | nothing | Planned "later": profile lists are broken upstream (#1311) |
| Douyin_TikTok_Download_API | nothing | Planned "later": needs Docker, PostgreSQL and Redis |

What works today: `yt-dlp` and our own `tiktok-pagina`. Side-by-side "Comparar" (6.9.2.6.2) waits for at least the first three.

Implementation findings (2026-12-24): OpenOutlier's pinned manifest uses a Chrome service worker, with a local bridge in `mcp/bridge-daemon.mjs`. Its Windows round trip is pending. Outlyr exposes `POST /api/search` and returns demo results without a key. Accept only verified live results into Planning.

**Connected 2026-12-24** (`openoutlier/buscar.py` + `coletar.mjs`, `outlyr/buscar.py`): both return the common shape; yt-dlp then reads the speech of the best ones. Every listed Short is stored, so a profile's normal stays honest. The app's own score is kept in `achados.nota`. A search uses only YouTube videos found by a searcher that was ticked, and OpenOutlier opens only that brand's YouTube profiles (at most 4). Demo answers, a missing key and a refused key are errors in plain words. Tests ✓: `test_memes`, `test_memes_painel`, `test_combinar`, `test:memes-ui`, publish gate (contract + 21 suites).

**Evidence:**
- **First working version on this PC, no screen yet (2026-12-24, not committed).** `tools/memes/`: one folder per Buscador, one store (`private/memes/memes.sqlite`),
  four rankings, nine ways to open a video (`ganchos.json`), idea checks (no copied text, a reference that was understood) and a month draft with
  the fields the panel's plan accepts. `AGENTE.md` is the step-by-step for an agent to do it alone. `tools/test_memes.py`: 38 checks ✓, no network.
- **Buscadores today:** `yt-dlp` works (YouTube by theme with speech; both TikTok profiles answered this time, 60–100 videos each, numbers only).
  `tiktok-pagina`, our own (separate Chrome, no login, no video downloaded): 42 different videos read, none failed, speech in 35. One evening only, so the 3 rounds of 6.9.2.1.3 are
  still open. `chrome-guiado` needs an agent and Bruno's OK to look. `instaloader`, `openoutlier`, `outlyr`: not installed, listed as "indisponível".
- **Real run:** 34 jokes read (31 understood, 3 not), 9 new sketches in 8 kinds, January 2027 draft with 4 weeks filled and 5 reserves
  (`private/memes/planos/`). Not judged by Bruno yet: the humour marks are Claude's.
- **In the panel, not uploaded (2026-12-24).** Planejamento has a Memes section: theme + Buscador → the PC picks the search up (`tools/memes/rotina.py`) →
  ideas with the full script → Gostei / Não gostei (+ why) → "Usar numa semana" or fill the empty weeks, as drafts. Server: `lib/memes.php`,
  `admin.php`, `tasks.php`, `lib/tarefas.php`, `lib/plano.php`. Claude reads and writes text-only, no tools, on Bruno's subscription.
  Real run of the three PC steps on a copy of the store: 80 s, 8 sketches. Tests ✓: `test_memes`, `test_memes_painel` (real PHP, invented searches
  and answers), `test:memes-ui` (320 / 390 / 1440, screens in `docs/screens/6.9.2/`), plus tarefas, plano, admin, pc_worker, shortlist and the admin
  screen suites. **Not checked:** the whole path on the live site, and a phone. The boxes of 6.9.2.4–6.9.2.7 stay open until then.
- **Ideas open on the page, with pictures (2026-12-24, Bruno's request).** No window to open: each idea shows its script and the reference video's cover
  (tapping it opens the video); a planned meme keeps the picture in its week. 8 real covers (4 TikTok, 4 YouTube) fetched in 7 s, 10–15 KB each.
  Re-run ✓: `test_memes`, `test_memes_painel`, plano, admin, pc_worker, tarefas, shortlist review, 97 fixtures, `test:memes-ui`, planejamento (a timing fault
  in the test fixed), tarefas, datas and admin screen suites, build, prepush. Screens looked at: 390 and 1440.
- **6.9.2.2 and 6.9.2.7.4 built, not uploaded (2026-12-24).** `lib/referencias.php`, `Guardados.jsx`. The PC does **not** read the profile list yet:
  that is 6.9.2.3, still open. The page says "O computador lê na próxima vez" until then. Tests ✓: `test_combinar`, `test:combinar-ui`.

## Step 6.9.3 — Fixes from the review
- [x] **6.9.3.1 "Publicar" with two sessions.** `launcher.py` sends every changed file, including half-finished work from another
  session. Show the list of files before sending and require the tests and `prepush_check`. *Done when:* unfinished files can't go by surprise.
- [x] **6.9.3.2 "Nova tarefa" that nobody runs.** Mark each task "Automática (PC)" or "Manual". A manual one gets a "Feito" button
  and never sits waiting for the PC.
- [x] **6.9.3.3 "Precisa de ti" in two parts:** *Clientes e posts* and *Sistema*. One spelling everywhere: "Precisa de você".
- [ ] **6.9.3.4 Client suggestion used in the plan** stops showing "Recebida" to the client. The new wording needs Bruno's OK, and the
  Notion write happens only when Bruno presses the button.
- [x] **6.9.3.5 Edit a post in the panel:** 6.9.3.5.1 title and caption · 6.9.3.5.2 date and time · 6.9.3.5.3 video link. Shows before/after;
  warns if Notion changed meanwhile; an approved post returns to approval under the existing 6.4 rules.
- [ ] **6.9.3.6 Slow first open of Planejamento** (9.6 s). Measure, then load the needed Notion lists together or warm them from cron.
  *Target:* under 3 s, or show the last saved data at once.
- [x] **6.9.3.7 "Revisão semanal"** is an empty page: hide it from the menu until 6.10 is built. (No longer needed: 6.10 is built.)
- [x] **6.9.3.8 First-time guide:** one short "Como funciona" page (planejar → gravar → editar → aprovar → publicar → medir) and
  useful empty states with the next button.
- [ ] **6.9.3.9 Second review** of all screens, phone and computer, as programmer, director and newcomer. New problems become 6.9.3.10+.
- [x] **6.9.3.10 The 13 findings of the code review (2026-12-28).** Each in 3 steps: **a** cause · **b** fix · **c** test that fails on the old code and passes now.
  - **6.9.3.10.1 Story on the wrong client.** a) Same file, other brand / time / title on the second try. b) Server: an upload still arriving takes the new choices (already done 23:29); one that is already a post answers 409 and points to Enviados. c) `test_postar`: brand changed halfway → post born in the new brand.
  - **6.9.3.10.2 Rescheduled Story loses its file.** a) A post moved outside Postar kept the old time in `envios.due`. b) `painel_envio_sync` follows the post's real date (panel or Notion) before the list and the clean-up; Notion down → nothing waiting is deleted. c) `test_postar`: moved 12 days ahead, file still there on day 10, goes out on the new date.
  - **6.9.3.10.3 Scheduled post without a time.** a) Editar / Remarcar accepted no time, no date or a past one. b) Refused (422, in words) for approved posts the panel publishes; time cleared in Notion → row in Precisa de você, up to 2 days before. c) `test_publicar`.
  - **6.9.3.10.4 Client's change request invisible.** a) n8n's tasks were not `manual`. b) The panel marks them itself (no change needed in n8n); the ones already queued are listed too, with Feito. c) `test_integracao`.
  - **6.9.3.10.5 Daily video search with nothing new = Travou.** a) `achar.py` raised an error. b) Ends normally with an empty list; no video found at all is still an error. c) `test_ideias`.
  - **6.9.3.10.6 Backup clock hides the main one.** a) Both used the key `cron`. b) Keys `relogio_principal`, `relogio_reserva` and `cron`; each told once. c) `test_stories`.
  - **6.9.3.10.7 Flow goes on after a question that failed.** a) The error turned the question into an ordinary piece. b) It stops there with state `erro`. c) `test_receitas`.
  - **6.9.3.10.8 Stories warning silent for a brand not connected.** a) The count did not look at the Instagram account. b) Counts as ready only if the panel publishes that brand. c) `test_stories`.
  - **6.9.3.10.9 Second try of a batch repeats minutes.** a) Counted from 0 again. b) Goes on from the minute after the last one sent. c) `test:postar-ui`.
  - **6.9.3.10.10 Reference list disappears from Hoje.** a) Only the last 20 finished tasks were read. b) Lists still to judge are read directly. c) `test_shortlist_review`: 25 newer tasks.
  - **6.9.3.10.11 "Ver vídeo" → empty 404 for the client.** a) The panel's own file address went to the client. b) It no longer leaves the server; Drive links as before. c) `test_postar`.
  - **6.9.3.10.12 Flow "Cliente pediu ajuste" skips blocked posts.** a) Event `bloqueado` was not in the list. b) `ajuste` starts on both. c) `test_receitas`.
  - **6.9.3.10.13 Draft tied while it goes to Notion.** a) No check of the sending lock. b) Same lock as the rest of the plan; the screen says which ones did not change. c) `test_gravar`.

  **Evidence (2026-12-29, not uploaded, not committed):** built in a separate copy, then brought over in one go. The new checks were run on the old code too: all 13 fail there,
  except the brand change of 1, which another session had already fixed. ✓ 32 server / PC suites, 10 screen suites (postar, gravar, tarefas, combinar, admin, shell, look, detail,
  meus-fluxos, planejamento), 123 fixtures, build. Not looked at by eye: the new "Não mudou" line in Dia de gravação. Open: upload, with Bruno's OK.

**Evidence:** all on this PC, nothing uploaded (2026-12-24).
- **6.9.3.1** `tools/antes_de_publicar.py`: "Publicar" shows the files by area and asks, runs the contract and 21 server suites (about 1 min), then sends.
  A line in `private/em_obra.txt` stops both sends. `test_antes_de_publicar` ✓ (a rename used to hide the deleted file: fixed). The window was opened
  with the real list and answered both ways, nothing sent. In 9 full runs, `test_admin` failed once and passed the other 8; its message was not kept. A failed
  suite now runs once more alone, and the screen says so.
  **Found:** `test_access` and `test_endpoints` talk to the real Notion, and need the Teste clients removed on 2026-12-09. They were run by mistake while
  building this, stopped before any write (client pages were only read), and are not in the list.
- **6.9.3.2** "Quem faz: Você / O computador", group "Para você fazer", "Feito", and "Já fiz à mão" on the computer's own. The PC never takes a manual one.
- **6.9.3.3** Two halves with their counts, clients first; "Precisa de você" everywhere in the app.
- **6.9.3.4** built with the words the panel already had, "Vai virar post", written only when Bruno sends the plan. Box open: Bruno's OK on the wording.
- **6.9.3.5** Only changed fields are sent with what was there before; Notion changed meanwhile → nothing written; approved + new date or video → back to approval.
- **6.9.3.6** The page opens with the last saved copy and looks again once. Box open: the time on the live site was not measured again.
- **6.9.3.8** `/admin/ajuda` and empty states with the next step.
- Tests ✓: `test_combinar`, `test:combinar-ui` (320 / 390 / 1440), all other UI suites, 21 server suites, 113 fixtures, build. Screens in `docs/screens/6.9.3`, looked at.

## Step 6.9.4 — Leftovers, so they don't get lost 🔒
- [ ] 6.9.4.1 **6.7** pilot days 2–3 (24 and 25 Dec) and sign-off; 6.7a Android playback; 6.7b Drive access.
- [ ] 6.9.4.2 **6.8** Reel + feed test, and one real piece on each of the other two brands, each with Bruno's OK.
- [ ] 6.9.4.3 **6.9** Insights access; compare 5 pieces with Instagram (1 done); clients' version; sign-off.
- [ ] 6.9.4.4 **6.13** TV: belongs to the other session. Its files stay untouched here; needs upload and Bruno's look at the TV.
- [ ] 6.9.4.5 **6.10** weekly review, then the rest of **6.11** (one real month, clients approving ideas, recording poll, WhatsApp).
- [ ] 6.9.4.6 **1.10** next-day login check, and an audit of old unchecked boxes from phases 1–5: done, still needed, or dropped.

**Evidence:**

## Step 6.9.5 — Client panel: post thumbnails + more information 🔒
Noted 2026-12-24. Bruno: the client dashboard "can be more completed with information and thumbnails, with better thumbnails on
posts besides the calendar".

**Review, admin vs client** (code + saved screens with Teste data, `docs/screens/look/`)

| | Admin | Client today |
|---|---|---|
| Picture of a post in lists | only Desempenho and meme ideas (+ plan weeks) | none; only after opening the post |
| Stage counts | one row per brand | one total for all brands (a brand chip filters it) |
| What goes out today / next 7 days | "Sai hoje" + "Próximos 7 dias" | nothing on the first screen; only in Mês |
| Instagram numbers | yes | none (clients' version decided 2026-12-23, not built) |
| Stage bar on the post page (Planejar → No ar) | yes | no |

Also seen on the client's phone screen: the posts start at the bottom of the first screen, under recordings and requests. The
"Aprovar" tab counts 4 while the banner says 2 posts wait, because answered posts stay in that column.

**Sub-steps (proposal, scope with Bruno before building)**
- [x] 6.9.5.1 Thumbnails on Andamento, Mês → Agenda and day sheet, Avisos, recording's linked posts, suggestions that became posts.
  The month grid keeps logos and icons. Source: the post's public Drive file (the summaries need the file id: server, contract,
  fixtures). No file, a folder link or a private file → a neutral frame with the format icon. Lists load pictures only, lazily,
  never the player (changes the 6.7a "no Drive request from board and calendar" test).
- [x] 6.9.5.2 Published posts without a Drive picture use the Instagram cover the panel already keeps (`metricas`), through a
  client endpoint that serves only that account's covers.
- [x] 6.9.5.3 Bigger picture where the client decides: "Para aprovar" cards on Andamento and Avisos.
- [x] 6.9.5.4 Information: next posts (today + 7 days), stage bar on the post page, stories posted per brand, and the "Aprovar"
  count matching the banner.
- [x] 6.9.5.5 Client analytics: a client-facing Desempenho view with Instagram metrics for the brands the signed-in client can access. Recorded at Bruno's request on 2026-12-24 for later.
**Done when**
- [ ] Bruno approves screens with Teste data at 390 and 1440 px before any upload.
- [x] Isolation: no client gets another account's picture or numbers (test).
- [ ] Contract, UI suites and `test:labels` pass. Bruno signs off.

**Watch out:** Bruno said on 2026-12-16 the client panel was "too much info, hard to read" (Phase 4 redesign). Add pictures first,
and keep the added text short. Real posts show a picture only when "Link Drive" points to a public file.

**Evidence:**
- **6.9.5.1 built on this PC, NOT uploaded, not committed (2026-12-24).** Post summaries carry `thumb` (server, contract, `docs/API.md`, 97
  fixtures). Picture with the brand logo on its corner in Andamento, Mês → Agenda and day sheet, Avisos, a recording's linked posts and
  suggestions that became posts; a format icon when there is no picture. The status label moved under the title (at 320 px the titles were
  unreadable with it on the right). The month grid is unchanged.
- **Tests:** contract ✓; PHP avisos, approve, suggest, requests, write, notify, push, admin, login_code, plano ✓; UI detail, labels, avisos,
  approve, suggest, requests, pwa, code, admin, drive ✓ (drive now checks that lists load pictures and never the player); build ✓. PHP
  `thumb` checked on a file, a folder, another site and no link. Screens with invented pictures at 320 / 390 / 1440 in `docs/screens/6.9.5`,
  no sideways scroll.
- **Not checked:** real Drive pictures, and a phone. **Open:** Bruno's OK on the screens. A "Publicar" now would send this too (6.9.3.1).
- To run the PHP tests on this PC: it has no Visual C++ runtime, so put the folder of the installed Python's `vcruntime140.dll` on PATH
  (`test_notify` also needs Git's `openssl`).
- **6.9.5.2–6.9.5.5 built, NOT uploaded (2026-12-24).** Instagram cover when there is no Drive picture; bigger picture where the client decides; "Próximos 7
  dias", stories per brand, stage bar, "Aprovar" counting the same as the banner; page "Resultados". Numbers are **off for every brand** until Bruno switches
  one on in Clientes. Tests ✓: `test_metricas`, `test:cliente-ui` (320 / 390 / 1440). Screens in `docs/screens/6.9.5`, looked at.

### Later: what an agency would still miss (own plan each)

1. Video comments at an exact second, with V1/V2. 2. Monthly client report. 3. Reminder when a client hasn't approved.
4. Shot list and script per recording. 5. Agreed vs delivered pieces. 6. Brand page. 7. Team logins. 8. Add a client without Claude.

## Step 6.9.6 — Pesquisa da semana
**Goal:** Bruno's blueprint `pipeline_pesquisa_planejamento_conteudo.md` inside the panel: what people ask, what they type and which videos beat the normal → 5 pautas.
**Done when**
- [x] A search asked in Planejamento comes back as pautas with their sources; Gostei → a draft in a week.
- [x] "Repetir toda segunda" creates one search a week, never two.
- [ ] The same from the live site, after an approved upload.
**Evidence:** `lib/pesquisa.php`, `tools/pesquisa/`, `PesquisaPautas.jsx`. `test_pesquisa` ✓, one real run on this PC, screens in `docs/screens/6.9.6`. Nothing uploaded. 2026-12-24, Shorts only (≤ 90 s, no TV, no ads): theme 'Cozinha Meme' run again on this PC gave 17 Shorts and 5 pautas, 4 with a clip to play; Reddit refused (403). Full gate ✓ (contract + 22 suites). The PC part is active; the screen part waits for Publicar.
**Evidence (what the brand does, 2026-12-28, not uploaded):** the PC asks the panel what the brand posted, is making and planned (`pesquisa_casa`, no client name in it), picks up to 5 subjects from
those words, searches them, drops videos of anything else, and every pauta names the brand's own post it comes from ("Da casa"). Unanswered pautas of older searches fold away.
`test_pesquisa` ✓ (new: the guacamole case, names removed, the site without the change still works), `test_pc_worker`, `test_tarefas`, `test_memes`, `test_metricas`, `test_plano` ✓; contract ✓;
screens: pesquisa (new suite, 320 / 390 / 1440), planejamento, memes, fluxograma, meus-fluxos, admin-look, labels ✓; build ✓. Real run on this PC with a real brand's captions and the theme that had brought
guacamole: 5 pautas, all on dishes of that kitchen; about 4 min instead of 1. Not checked: `pesquisa_casa` against the real Notion, and the live site. Reddit still refuses (403).

## Step 6.9.7 — Fluxograma in the admin
**Goal:** Bruno: "quero ver o fluxograma". Every engine drawn in `/admin/fluxograma`, with its live state and what is still not connected ("Falta ligar").
**Done when**
- [x] Each flow opens by its own address, with real state from `?view=fluxos`; 320 / 390 / 1440 px (test).
- [ ] Bruno looked at it on the live site.
**Evidence:** `lib/fluxos.php`, `src/lib/fluxos.js`, `AdminFluxograma.jsx`. `test:fluxograma-ui` ✓. Screens in `docs/screens/6.9.7`. Nothing uploaded.

## Step 6.9.8 — n8n joined to the panel
**Goal:** Door B of [docs/N8N.md](docs/N8N.md) and the first four workflows.
**Done when**
- [x] Without the key: an empty 404. Same key twice = one task. No client text leaves (test).
- [x] The four workflows are installed in WA04, switched off, with the key in n8n's credential store.
- [ ] Upload + key on the server, workflows activated, and each one seen working in the Fluxograma.
  - *2026-12-24:* upload and key confirmed (`integracao.php` answers 200 with the key), the four published in n8n after a backup and shown as active. **They cannot reach the panel:** `compose.yaml` of the WhatsApp pilot sets `network_mode: none` for n8n, a deliberate protection. WA04 also stops by itself when nothing holds it open. Both need Bruno's OK.
  - *2026-12-24, Bruno: "ok":* n8n got its own Docker network with internet (it still can't reach the WhatsApp containers, checked, and has no open port). `tools/manter_wa04.py`, scheduled at logon as `BrunoEdita-WA04-Ligado`, keeps WA04 running. Copies of the pilot's files from before are in `private/backup/`.
  - *Seen working 2026-12-24, 13:25–13:31, from n8n's own counters:* Respostas dos clientes (3 good runs), Vigia (1), Tarefas do n8n (1: a "Resumo" task made for this went from fila to feito). Tarefas do n8n failed once at 13:25:42, seconds after the restart; cause not recorded, the next run worked. Pesquisa da semana only runs on Mondays.
**Evidence:** `integracao.php`, `n8n/*.json`, `tools/n8n_instalar.py`. `test_integracao` ✓. Backup of n8n made before the install, in `private/backup/`.

## Step 6.9.9 — Meus fluxos: flows Bruno can build
**Goal:** Bruno: "Esse fluxograma parece meio fraco. Não consigo mexer, adicionar peças." A flow = one start (Quando) + up to 8 pieces from a fixed list, built in
`/admin/fluxograma` → Meus fluxos, also shown and run in Planejamento → Automações. The drawings stay look-only; tapping a box now says what it does.
- Starts: day and hour, client approved / asked for a change / sent a suggestion / asked for a recording, only by hand.
- Questions (no = the flow stops there): PC on, nothing waiting for Bruno, a piece missing next week.
- Actions: search memes, research, liked ideas into next week as private drafts, task for Bruno, message or summary to Bruno's phone.
**Limits:** the web sends only a piece's name and a short text. No piece publishes, approves, writes to Notion or reaches a client. n8n's workflows are not edited here.
**Done when**
- [x] Built, moved, removed, switched on and run at 320 / 390 / 1440 px, by touch and by dragging (test).
- [x] The same hour, event or tap never runs twice; an unknown piece is refused (test).
- [ ] Upload, and Bruno builds one.
- [ ] One flow seen running by itself on the live site.
**Evidence:** `lib/receitas.php`, cron job `receitas`, `src/lib/pecas.js`, `MeusFluxos.jsx`, `FluxoIcones.jsx`. `test_receitas` ✓, `test:meus-fluxos-ui` ✓. Screens in `docs/screens/6.9.9`, looked at. Nothing uploaded.

## Step 6.10 — Weekly review: one brand at a time 🔒
**Goal:** Bruno goes through the week brand by brand, in the order set in `private/pilots.json` (`review_order`; order is a setting).
- Per brand: next week's pieces with state, what's missing, material available, conflicts, last week's results. Buttons:
  next brand · create task · approve · reschedule.
**Done when**
- [x] A new brand added in Notion appears at the end of the order with no code change (test).
- [ ] Bruno did one real review with it. Bruno signs off.
**Evidence:** built on this PC, not uploaded (2026-12-24). `/admin/revisao` opens on next week: conflicts, last week's result, recordings, each piece with
what is missing, drafts. Buttons: aprovar, remarcar, criar tarefa, revisada → next brand. The order is changed on the page and kept in the panel (this replaces
`review_order` in `private/pilots.json`). `test_combinar` and `test:combinar-ui` ✓. Screens in `docs/screens/6.10`, looked at.

## Step 6.11 — Monthly planning by the 10th + meme research 🔒
**Goal:** next month's plan is closed by the 10th.
- Quota per brand per week: 1 reel, 1 meme, 1 feed (Stories apart). The plan screen shows slots, Datas especiais and
  conflicts; empty slots are red.
- Each format has its own steps. Pieces that need Bruno's direction are defined by Bruno in full.
- **Memes workflow (planned, 2026-12-22):**
  1. **Admin → Planejamento.** Bruno creates a research task for a brand and month. The worker returns up to 10 ideas
     for each week, filtered by the chosen theme and ranked using observed views and engagement within the selected
     source and period. Each card has the original link, thumbnail when available, a short description of its fit with
     the theme, and available views, likes, comments and republications with their collection date. Compare similar
     publication periods. Keep missing metrics unavailable. Use the [TikTok Creative Center](https://ads.tiktok.com/creative/creativeCenter/trends)
     through browsing or start with a curated list. The [Research API](https://developers.tiktok.com/products/research-api)
     requires approved non-commercial research and is outside this workflow.
  2. **Detailed analysis on demand (Bruno, 2026-12-22).** The initial shortlist uses theme and available performance
     metrics. Download, analysis at 25 FPS, audio transcription and a detailed adaptation are optional follow-up work
     for references that need a closer look. A shortlisted reference can be selected and saved before that analysis.
  3. **Admin → cliente.** Bruno selects and saves four ideas for the month per brand, using the existing monthly quota
     as the working assumption. Saving creates a draft on the admin calendar in the selected publication slot. Only
     submitted ideas appear under approvals for that client. An idea can be approved or returned for adjustment. Idea
     approval opens recording scheduling, and the finished video has its own approval before publishing.
  4. **Cliente → gravação.** Offer times checked against the calendar, with a poll in the client panel. The WhatsApp
     group message links to the poll, and the client can confirm or request another time. For an existing group, the
     admin can copy the prepared message. Automatic group sends require an eligible account and group created through
     the [WhatsApp Groups API](https://developers.facebook.com/documentation/business-messaging/whatsapp/groups/),
     which does not support interactive messages. For available inbound replies, use Haiku first and Bruno's requested
     GPT-5.6 SOL as fallback if available. Classify only the reply and associated booking. Unclear responses go to
     Precisa de ti. The panel records the explicit approval or chosen time and checks availability again when booking.
     The current WhatsApp pilot is WA04 on the new Windows PC. Follow the local-host and integration plan in
     [docs/N8N.md](docs/N8N.md). The pilot covers individual conversations with the test account.
  5. **Calendar and queue.** A selected idea keeps one production record with linked tasks for recording, editing,
     caption and publishing. Confirming the shoot adds the recording to the calendar. Editing and the caption can run
     in parallel when their inputs are ready. Publishing waits for the finished video's approval and its scheduled slot.
     The server runs the confirmation reminder the day before the recording with the PC off, once per confirmed date.
     Rescheduling or cancelling replaces or removes the pending reminder. n8n can pass events between the panel and
     messaging provider, while the panel keeps the authoritative state.
- Closing the month: every piece has idea, references, material available or not, and recurring content already placed.
  Details are settled in the weekly review (6.10). Uses last month's Desempenho (6.9).
**Done when**
- [ ] Research sources checked and written down (what works, what's blocked).
- [ ] One real month planned with it before the 10th. Bruno signs off.
**Evidence:** (2026-12-23, first part: the planning screen; uploaded by Bruno's Publicar the same night, live site serves the same build)
- `src/pages/AdminPlanejamento.jsx`, `public/api/lib/plano.php`, contract in docs/API.md. Month ‹ ›, brand pills with "4/12", weeks with 3 slots (empty =
  red), kept dates + recordings of the week, drafts with idea, day, time, material, link and note, ideas to start from, top posts of the last 30 days.
- `tools/test_plano.py` ✓ all: drafts never reach Notion nor the client; double save, 4 presses at once and a lost answer make one page; Notion down
  keeps the draft; the plan and the client's calendar open without the `Formato` column. Real PHP answers match the contract.
- `scripts/test-planejamento-ui.mjs` ✓ all, 320 / 390 / 820 / 1440 px. Screens in `docs/screens/6.11`, looked at.
- Read only against the real Notion: December's 11 posts fall in the right week and slot; January 2027 has none yet. First open with no cache took 9.6 s
  from this PC, 0.1 s after.
- **Sources checked from this PC (2026-12-24, public pages, read only):** TikTok hashtag: does not work (yt-dlp marks it broken). TikTok profile: gives views,
  likes, date and picture, but slow and unreliable (1 of 3 tries worked, 17 s; two timed out). YouTube search: works in 1 to 2 s, views + picture, no
  date. Other accounts' Reels through Instagram's official API: refused, "(#10) Application does not have permission", for all three connected accounts.
- **Why a search can't start from the web today:** the PC worker only claims task ids written by hand in its private file, and the routine only reads the
  numbers of links somebody already found.
- **Meme search:** approved plan in Step 6.9.2 (replaces the five-point order that was here).
- **Clients approving ideas and the recording poll built, not uploaded (2026-12-24).** "Perguntar ao cliente" on a draft; 2–6 times for a recording. The client
  answers on the first screen and can change the answer until Bruno acts. Only Bruno's "Marcar gravação" writes to Notion, after checking the time again.
  "Copiar mensagem" gives the text for the WhatsApp group. `lib/combinar.php`; `test_combinar`, `test:combinar-ui` ✓ (client and admin in one run).
- Not done yet in this step: automatic WhatsApp messages.

## Step 6.12 — One month of real use 🔒
**Done when**
- [ ] A full month planned, produced, approved, published and measured through the panel; problems logged as fix now / later / no.
- [ ] "Fix now" items done. Bruno signs off.
**Evidence:**

## 6.13 TV mode: a look-only "what is today" screen (grows over time)
Bruno's TV stick (Android 10, 1280×720) shows the admin in a small floating window on top of the TV's YouTube app
(own project `G:\Bruno\CLAUDE\painel-flutuante-tv`, outside this repo: an accessibility service + the Firefox engine).
Nobody **uses** the panel on the TV. It is only looked at: what is happening today, what is still to do, and at most a
tick to check something off. The window is small (a corner), seen from the sofa, so it needs very big letters and very
little on screen.

**First part (built locally 2026-12-22, not deployed):**
- `?tv=1` on any panel address turns "modo TV" on in that browser only (`localStorage.tv`, `?tv=0` turns it off) and puts
  class `tv` on `<html>`: letters at 30 px instead of 16 px (every size in the app is in rem), the desktop side menu hidden
  so Hoje uses the whole width. The stick's window opens `/painel/admin?tv=1`.
- **Self-refresh (built 2026-12-22):** in TV mode `AdminShell` reloads Hoje + Precisa de ti every 60 s; a failed refresh keeps the last good data and the
  bottom-right note says "atualizado às HH:MM · sem conexão". Tested with a mock that drops the network (`scratchpad/tv-refresh-test.mjs`, not in the repo).
  Works on today's Hoje page; the later `/tv` screen and the feed (item 5) reuse it. A Notion edit reaches the screen after the panel's Notion cache
  expires (minutes), or in about 1-2 min once the Notion webhook (3.9) is live.
- The stick's window lays the page out 1040 px wide (the desktop layout needs 1024 px or more) and shows it at 50% of the screen.

**Second part (built locally 2026-12-24, not deployed): `/painel/tv`, from Bruno's drawing.** Replaces items 1 and 2 below; item 3 is done in it.
Four pages that slide to the right by themselves, 30 s each: **Postagens** (Hoje + Amanhã, one card per post with the one thing still missing, Stories
posted per brand) · **Desempenho** (30-day line; one brand per lap, views then followers) · **Calendário** (four weeks) · **Resumo** (7-day strip,
Precisa de você, recordings of the week). In TV mode `/admin` opens it, so the stick's app needs no change. Remote or keyboard: ← → page,
↑ ↓ brand on the chart, Enter pauses. `?tela=1…4` and `?seg=5…300` for testing.
Also (2026-12-24): **Agora** on Resumo (the next post that waits for Bruno), a red strip on every page while a post is Bloqueado or failed to go out,
a system light in the footer, and the open screen takes a new version by itself within 5 min of Publicar. **Never any sound** (Bruno).

**Stick app without a browser (2026-12-24, installed on the stick, app version 1.1).** `painel-flutuante-tv` (outside this repo) no longer opens the website: it reads `admin.php` (calendario, hoje, desempenho, logo) with the same admin session and draws the four pages itself. 140 KB instead of 100 MB.
Its `Rules.java` is a copy of `src/lib/tv.js`: **a change in one must be made in the other**, then `testes/comparar.sh` there (116 lines on Teste data, all equal 2026-12-24).
Seen on the TV: Desempenho, Calendário and Resumo with real data, Postagens with Teste data only (empty days). About 6% of one core in one minute; the browser version was at 49% in one reading. Open: Postagens with a full day, the Prime Video button (opens Stremio), Bruno's OK from the sofa. The old version is kept in `antigo-firefox/`. The website page `/painel/tv` was not changed.

**Next parts (each one small, in this order):**
1. A real TV screen at `/painel/tv` (admin cookie only): one column, no menu, no buttons that need a mouse. Three blocks, biggest first:
   **Hoje** (posts of the day by time, with state: Agendado / Para aprovar / Atrasado / Pausado), **Gravações de hoje**
   (time, brand, place), **A fazer** (urgent first, from Precisa de ti and Tarefas, max ~6 lines + "e mais N").
2. Nothing smaller than 24 px on that screen (today some labels use fixed px sizes that ignore the TV letter size).
3. Automatic refresh every minute without flicker; the last good data stays visible with "atualizado às HH:MM" when the network drops
   (the stick's Wi-Fi is weak).
4. "At most to check": one big tick per item (marks a task done / acknowledges a post). Goes through the same safe write path as the admin; one tap, undo for 1 minute.
5. **Live feed** ("what is going on"), source to be decided (NOT the bell "Avisos", see Decision log; text below is the old idea): the TV reads the same events as the bell "Avisos" (client approved / asked for a change / Bloqueado / Travou),
   so there is one source for phone and TV. Shown as a fixed list of the last 5-6 lines ("14:32 · Teste aprovou o post de quinta"), no sound, no pop-ups.
   Only critical events (Bloqueado, Travou) also get a full-width red banner that stays until solved. The TV asks for news every 30-60 s;
   with the Notion webhook (3.9) a Notion edit reaches the TV in about 1-2 minutes. True instant push is not possible on KingHost shared hosting.
   Whether the feed should also pop up on screen is Bruno's call after he sees the first version.
6. Ideas for later, only if Bruno wants them: clock and weather strip, tomorrow's recordings, a red full-width banner for Bloqueado / Travou, week quota line per brand.
7. Sharper text: the stick scales the page picture down, which blurs small text. Ask the engine to lay the page out at the target width itself
   (`<meta name="viewport" content="width=1040">` only in TV mode) and show it 1:1.

**Done when**
- [ ] `/painel/tv` shows Hoje, Gravações de hoje and A fazer, readable from the sofa in the corner window (Bruno checks on the TV).
- [ ] Refresh and offline behaviour work; no personal data of other clients appears (admin only).
- [ ] Each later improvement is added here as a numbered sub-item before it is built.
**Evidence:** (2026-12-24, second part; local only, not uploaded, not yet seen on the TV)
- `src/pages/Tv.jsx`, `src/tv.css`, `src/lib/tv.js`; `admin.php?view=calendario` posts also carry platforms, approval, hasCaption, stories.
- `npm run test:tv` ✓ all: page change, brand change, pause, no network and back; at 1040×655, 1280×720 and 1920×1080 nothing cut and no text under
  24 px. Screens in `docs/screens/6.13`, looked at. `test:admin-shell`, `test:admin-look`, `check:contract`, build ✓.
- Seen live on the TV 2026-12-24 (screenshots from the stick): pages change, data loads. Bruno: only the graph was wrong. Real accounts had no daily
  views and one day of followers, so the line was a single dot. Now one bar per post until there are 7 days of numbers. Local, upload pending.
- Arrivals animated in plain CSS, no library (2026-12-24): under 2 s each, then nothing moves; the test checks both. Heat on the stick not measured yet.
- `npm run test:tv-reload` ✓ all, on a real build: same version stays, a half-done upload waits, a new one reloads once.
- `tools/test_admin.py` ✓ all, run in a temporary copy (this PC sees the project as Z:, `php.ini` points to E:).

---

## Step 6.14 — Stories on air, as on Instagram + one login per person 🔒
Added 2026-12-28 at Bruno's request: the stories of the three brands as round pictures with a ring at the top of the panel (client and Bruno),
one login for each of the three people of the same account, their names on what they approve, and who saw today's stories. The lists stay as they are.

**How it works**
- **Row of brands** on top of Andamento and of Hoje: coloured ring = something new, grey ring = all seen, no ring and grey picture = nothing on air.
  A tap opens the player: bars on top, tap right / left, hold to pause, swipe to the next brand, swipe down or X to close, sound button.
- **What shows** is what Instagram has on air now (its last 24 h), also Stories posted by hand. The panel's server asks Instagram (`/{user}/stories`) and
  keeps the answer a few minutes. Watching here is not a view on Instagram.
- **Known limits (Meta's docs, read 2026-12-28):** a video with licensed music comes without its file → play the post's Drive file, else its cover + "Abrir no Instagram".
  Reshared stories and live videos are not in the list.
- **People** live in the panel's database (it has the daily copy, 6.9.1), not in Notion: name, account, active, last login, code only as a hash. Each has a 6-digit code
  on the same login address, made in Clientes and shown once. All see all of the account's brands.
- **Names:** approvals, change requests, suggestions, recording requests and answers to ideas carry who did it; Bruno's alerts say it too.

**Sub-steps**
- [x] 6.14.1 Preview with fake data: `npm run dev:stories` (port 5180). The row and the people show only there (`VITE_STORIES`), never in the real build.
- [ ] 6.14.2 Bruno's OK on the preview and on the open questions below.
- [ ] 6.14.3 People: table, login, session tied to the person, Clientes screen, old shared code.
- [ ] 6.14.4 Names on every action + Notion "Respondido por" (Notion change: needs Bruno's OK).
- [ ] 6.14.5 `stories.php`: Instagram list, fallbacks, who saw what, "Ver como cliente" read-only.
- [ ] 6.14.6 Upload (needs Bruno's OK), three codes made, checked on real phones.

**Done when**
- [ ] Isolation: nobody sees another account's stories, people or names (test). A removed person is out on the next tap.
- [ ] One person's "seen" never changes another's. "Ver como cliente" marks nothing.
- [ ] Contract, PHP and UI suites pass. A real story of each brand plays on Bruno's phone, one of them with music.
- [ ] OK Bruno — <date>

**Open questions:** does the shared code stop working when the three have theirs? May "Respondido por" be created in Notion?

**Evidence (6.14.1, 2026-12-28, preview only, not uploaded, not committed):** 26 browser checks on the preview ✓ at 320 / 390 / 1440 (rings per person, picture and
video, tap, hold, swipe, close, names on answers, new code, access removed). Real build ✓ with none of the preview's screens in it. Existing suites ✓: contract
(115 fixtures), detail, `test:cliente-ui`, `test:avisos-ui`, `test:approve-ui`, `test:code-ui`, `test:admin-ui`, `test:admin-look`, `test:admin-shell`, `test:labels`.
Not checked: real Instagram stories, real phones. No PHP written yet. Screens in `docs/screens/stories`.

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
| 2026-12-16 | 5.x | New **Phase 5**: Bruno runs his client work from the Android phone with the official Claude app + official Notion connector + a claude.ai Project whose schema guide is generated from `notion_schema_check.py`'s SPEC. Writes always need a "sim"; deletes, structure changes and Token/PIN never go through the assistant. Overview = Notion views ("Central do Bruno"), not an extended admin page. Deploys stay on the PC unless 5.7 proves FTP works from a cloud session. Client panel redesign added as a later Phase 4 item. Phase 5 starts while 1.10 / 1.11 / 1.12 / 2.5 / 3.x are still open. | Bruno (2026-12-16): the disorganized Notion blocks the pilot, and he can only organize it from the PC. Notion views cost nothing, work in the Notion phone app and keep Notion the only place to edit; extending `/painel/a/` would need code, a deploy from the PC and a second place to edit. Cloud sessions only go out through an HTTP/HTTPS proxy, and deploys use FTP. Phase 5 unblocks 1.11, so it comes first. |
| 2026-12-16 | 5.2 | The "Notion changed" check on the phone is tested by telling the assistant, in a Project chat, to treat one option of the guide as renamed, not by uploading a second, wrong guide. The guide's match with the code is proven by `tools/test_assistente.py`. | Same comparison, without a second Project or a wrong file that could stay in the real Project by mistake. |
| 2026-12-16 | 4.1 | **Step 4.1 built now, out of order**: 1.10 / 1.11 / 1.12 / 2.5 / 3.x live checks / 5.2 are still open, and Phase 4 said the panel redesign waits until after Phase 5. | Bruno: "If im asking, i want now", then "JUST BUILD IT". Nothing deployed: deploy still needs his FTP OK. |
| 2026-12-16 | 4.1 | Grilling answers: bell in the header (not a 5th tab); number = only posts waiting for approval; late posts count up to 7 days ("Atrasado"); stories never count; news from a server event log (ids / kinds / times only) — **chosen by Claude** when Bruno said "you see"; news = booked, moved, 2-day reminder, Bruno confirmed / kept, published, suggestion answered (not declines, not the Monday summary); 30 days shown; Avisos layout "Para responder" + "Novidades by day"; approval banner kept on the home screen; push follows the 7-day rule. | Bruno, Q3–Q13. |
| 2026-12-16 | 4.1 | "Desfazer": server-side, **1 minute**, for Aprovar and Pedir ajuste; Bruno's email held ~1 min and deleted on undo; no "Aprovar todos". | Bruno, Q14–Q18. |
| 2026-12-16 | 4.1 | **"Semana" removed**; the first tab is **Andamento** (a board by Status). Fixed decision "Esta semana as home" (0.1) replaced. The route `/semana` stays so old links, installed apps and the Monday push still land on the home screen. Recordings: a "Próximas gravações" strip (14 days) on Andamento — **Claude's recommendation (Q22), applied without an answer** when Bruno said "just build it". | Bruno: "I wanted a kanban", "Take place on the first tab", "No more semana needed". |
| 2026-12-21 | 6.x | New **Phase 6: admin panel (desktop + phone) + content pipeline**. Replaces the fixed decision "Admin: Notion only. No admin screens" and the 2026-12-16 choice "Overview = Notion views, not an extended admin page"; 5.6 "Central do Bruno" may be dropped once 6.3 is live (decide then). Notion stays the data store, behind the scenes. Phase 6 is planned only; when it starts is Bruno's call and gets its own row. | Bruno's spec (2026-12-21): Hoje, Precisa de ti, weekly review, monthly planning, publishing and metrics in one panel, desktop and phone. |
| 2026-12-21 | 6.x | **Split of work:** heavy jobs (research, ideas, edits, captions, preparing files) on the PC through a worker + task queue; anything tied to a clock (publish, Atrasado, Pausar, metrics) on KingHost through the existing every-minute cron. No new monthly fee. | A post must go out even with the PC off or asleep. |
| 2026-12-21 | 6.8 | **The panel publishes approved pieces by itself** on Instagram at the set time (Bruno). Replaces "Bruno publishes" (0.1). No approval, no post: an unapproved piece becomes Atrasado and Bruno reschedules or deletes it. | Bruno: "Panel publishes alone"; "if it's not approved, maybe we don't post". |
| 2026-12-21 | 6.x | **Instagram only** for publishing and metrics; "inscrições" = Instagram followers. TikTok later, as its own step. | Bruno. TikTok's posting API posts only as private until TikTok reviews the app. |
| 2026-12-21 | 6.10 | Weekly review order: the 3 pilot brands in a fixed order (kept in `private/pilots.json`, not in the public repo); new brands at the end; the order is a setting. | Bruno. |
| 2026-12-21 | 6.5 | **No holiday API.** Important dates (holidays + days like Dia do Vinho, Dia da Pizza) are reviewed once a year with Bruno and saved in Notion "Datas especiais"; monthly planning looks ahead at them. | Bruno: "we can look at the beginning of the year… then let them settle for the rest of the year". |
| 2026-12-21 | 6.1 | Bruno's old dashboard `G:\Bruno\CLAUDE\videoprospect-desktop` is reviewed read-only in 6.1, before the admin layout is fixed; nothing there is run or changed. | Bruno wants to bring its features in, after the plan exists. |
| 2026-12-21 | 6.x | **Phase 6 starts now**, alongside the steps still open (1.10–5.8). Order inside Phase 6 kept: 6.0 → 6.1 → 6.2. | Bruno: "start building the admin panel part"; chose to keep the 6.0 → 6.1 → 6.2 order. |
| 2026-12-21 | 6.0 | A client marks "não pode seguir" with a checkbox in the "Pedir ajuste" form: "Não pode ser publicado assim" → Bloqueado + push + email to Bruno. | Bruno chose the proposal. |
| 2026-12-21 | 6.0 | Approved but publish fails: retry for 15 min, then **Travou** + push. Never published more than 15 min late without Bruno's OK. | Bruno chose the proposal. |
| 2026-12-21 | 6.0 | **The video never goes to KingHost.** The PC exports the final file into a Google Drive sync folder. At publish time KingHost uses the Drive API (service account with access to that one folder only; key in a gitignored file on the server) to find the file, open its link to "anyone with the link", give that link to Instagram, and close the link again after publishing. KingHost moves no video bytes. Must be proven with Teste in 6.8: Instagram has to receive the raw file from Drive, not Drive's virus-scan page for large files (try the `googleapis.com/drive/v3/files/<id>?alt=media` URL first). The Drive storage clean-up policy is decided in 6.8. | Bruno: "The video won't get to KingHost. It will be published" [from Drive]. Also works with the PC off, since the file is already in Drive. |
| 2026-12-21 | 6.0 | **Notion for the pipeline:** no new "Etapa" property. The existing Posts **Status** gets the new states (Ideia, Planejado, Aprovado, Medido + side states Atrasado, Bloqueado, Travou), so there's one source of truth. Client screens must map or hide the internal states (e.g. Ideia). New on Posts: **Formato** (Reel / Meme / Feed / Story; Plataforma stays for the client screens), **Pausado** (checkbox), **Aprovado sobre** (fingerprint, automatic), **Instagram ID** (automatic). New database **Datas especiais** (6.5). | Posts already had Status with 5 of the states and Plataforma with Reel/Feed/Story; a second state field would drift. Meme needs its own type for the weekly 1 reel + 1 meme + 1 feed rule. Bruno OK. |
| 2026-12-21 | 6.6 | **Tasks live on KingHost:** one JSON file per task in the private `data/tarefas/`, with `flock` (same pattern as `sent.json`, cache, `eventos.json`). The PC worker polls over HTTPS (KingHost never calls the PC). A claim is a lease (deadline + attempt number); long jobs extend it every minute; the every-minute cron puts expired leases back; a report with an old attempt number is ignored; growing waits between retries, ~3 attempts, then **Travou** with the last error; **Retomar** restarts from the last finished step. Every step must be safe to run twice; publishing is guarded by `painel_sent_once('publicar:<post id>')` plus "no Instagram ID yet". | Our own small PHP code, no framework, no WordPress (Bruno: "don't use the WordPress option"). Same pattern as Laravel's database queue (reserved_at + attempts + retry_after) and enqueue's file queue (flock); Web Dev Simplified and Sriniously lectures. Volume is under 100 tasks/month, so no database needed. Bruno OK. |
| 2026-12-21 | 6.3–6.9, 2.6 | **Research lessons written into the plan** (GitHub: Laravel database queue, enqueue file queue; YouTube: Web Dev Simplified, Sriniously, Zachary Huang "System Design in 44 min", sheet in `pesquisa/`). 6.6: lease, heartbeat, fencing by attempt number, janitor, backoff + jitter, 3 attempts → Travou, small steps, no head-of-line blocking, step log. 6.7: worker polls, calm on outage, extends lease, timeouts. 6.8: never-twice key, circuit breaker, Drive link test; text aligned with the Drive and Status decisions. 6.3: health line ("PC visto há"). 6.9: snapshots safe to repeat. New **2.6**: idempotency key on client forms. Already in place (checked in code): timeouts on Notion/push/Google calls, stale cache fallback when Notion fails, cache invalidation + TTL, 30 writes/h per login. | Bruno: "implement every single little thing that you learned in this project and plan". |
| 2026-12-21 | system design | **No backup of the panel's runtime data** (sessions, push subscriptions, sent keys, Avisos, later tasks / publish log). Proposed daily copy to Drive: declined. Accepted risk: if KingHost loses or damages those files, clients log in and allow push again, and some alerts may repeat. Because there's no backup, safe writes (temp file + swap, never read a damaged file as empty) matter more; that fix stays proposed. | Bruno: "No Drive backup". |
| 2026-12-21 | system design | Bruno wants **all** system-design changes: (1) safe writes → new step 2.7; (2) data-owner split (Notion = what Bruno writes; panel store = what machines write; Pausar and approval fingerprint leave Notion; publishing never waits on Notion); (3) SQLite as the panel's own store if KingHost has `pdo_sqlite` (FTP check approved; until checked, the JSON-files decision for tasks stands as the fallback); (4) second clock: GitHub Action every 5 min with its own key (GitHub secret needs Bruno's explicit OK, an exception to the secrets rule); (5) Saúde block in 6.3. All research lessons stay in their steps (6.3–6.9, 2.6). | Bruno: "I want all" + "and all that you learned". Replaces the narrower 6.0 property list (Pausar, Aprovado sobre no longer Notion properties). |
| 2026-12-21 | 2.6, 2.7 | 2.6 and 2.7 are fixes to finished Phase 2–3 code; they can run before Phase 6 continues. | They protect what's already built. |
| 2026-12-21 | 6.0 | Phase 6 items in the schema check are **warnings until created** (`--fase6` = errors). The SQLite check runs inside `api/health.php` once (result kept in `data/sqlite_check.json`) instead of a separate uploaded file. | The deploy gate must not stop on things the code doesn't use yet. Bruno publishes with the launcher (password never leaves it), so a check that rides on a normal Publicar needs no extra upload and nothing to delete. |
| 2026-12-21 | 6.0 | Notion pipeline structure created (Bruno OK): Posts.Status +7 options, Posts.Formato, Posts.Instagram ID, database Datas especiais. Bruno signed off 6.0; 6.1 waits only for the SQLite result. | Bruno: "OK", "I sign off". |
| 2026-12-21 | integration | **n8n later, through three doors only:** Notion (its own connection, Bruno's fields only), a keyed panel API (`api/integracao.php`, to be built), and signed events sent out to an n8n webhook. n8n never opens the panel store. Plan in `docs/N8N.md`; it becomes its own step when Bruno wants it. | Bruno asked how integration works with the SQLite store. The store is private and has one writer; that is what keeps "never publish twice" true. |
| 2026-12-21 | 1.10 / 4.1 | 1.10: Bruno says the real-device checks "work for now" (not checked box by box; not signed off). 4.1 went live with the 2.6/2.7 Publicar (the launcher uploads the whole folder) although Bruno says it's "not finished". | Bruno, 2026-12-21. |
| 2026-12-21 | login (idea) | Bruno: "Painel will be universal. Each client with its own 6-digit password." Then: the 3 current clients **stay as is** (personal link + 4-digit PIN). Not scheduled; if it comes back it needs its own step: one address for everyone means the client must also say who they are (e.g. WhatsApp number), or a 6-digit code alone becomes guessable across all clients. | Bruno, 2026-12-21. |
| 2026-12-21 | 4.1 | **"Quer gravar algo? · Sugerir uma gravação" card removed** from the end of Andamento. It was the only way into the request form; the form still works at `/gravacao/nova` (old links, a future entry point). Tests updated (requests-ui, avisos-ui, labels: all ✓). Not uploaded yet: preview first. | Bruno: "This ain't working at the end of the page. Take out this suggestion." |
| 2026-12-21 | 1.13 | **One login address + 6-digit code** (new step 1.13). Code only (no name/number), one shared counter of wrong codes for everyone (10 / 15 min → 15-min pause + alert), old links + 4-digit PIN keep working. Replaces the earlier note "the 3 clients stay as is": that meant the clients themselves, not the login. Empty Notion property Código created (structure only). | Bruno: "6 digit password. Only 1 link for login, easier"; chose "only the code" and "keep old links until they switch". |
| 2026-12-21 | 6.0 / 6.6 | **KingHost has SQLite (3.26.0).** The panel's own store (tasks, publish log, Pausar, fingerprints; later sessions etc.) is ONE SQLite file in the private folder, replacing the JSON-files fallback for new Phase 6 data. Version 3.26 has UPSERT and window functions but **no RETURNING** (3.35): code must not use it. Existing JSON files stay as they are until a step moves them. | `api/health.php` one-time check after Bruno's Publicar. |
| 2026-12-21 | 6.1 | Old dashboard: **adapt** Dashboard (admin only, 6.3), Kanban (improve our Andamento board, 6.2), Cronograma (Notion data, full screen + phone, 6.5). **Not taken:** Folha de Serviço, Coach chat, Prospecção/sales screens, Financeiro, Fornecedores, Instagram scraping, Templates. Branded PDF later for analytics (6.9 note). WhatsApp connect is a separate project Bruno is building. | Bruno's marks on the 6.1 table. |
| 2026-12-21 | 2.7 / found | Two **older** test failures found while testing 2.7 (same before and after the change): (1) `rules.php` checks quiet hours (21:00–08:00) BEFORE the server test push, so `cron.php?job=avisos&teste=1` is silenced at night although it says "any hour" (`check_live.py --teste-push` won't work at night); (2) `test_push` "C ativa os avisos": a "Gravação em 2 dias" reminder arrives for a recording 3 days away when the test week crosses New Year (Tue 29/12 → Fri 01/01/2027); looks like date math at the year boundary — to confirm. Not fixed (outside 2.7); proposed as small fixes. Also: `test_access` / `test_endpoints` stop at `KeyError: 'Teste'` reading the real Notion (Teste client missing or renamed?). | Found 2026-12-21 by running every suite for 2.7. |
| 2026-12-21 | 6.2 | Admin menu gets **Quadro** (board by Notion Status) between Precisa de ti and Calendário; phone tabs Hoje · Precisa · Quadro · Calendário + "Mais" (the rest). "Pausar" waits for 6.4. | Bruno's 6.1 marks (Kanban adapted here); 5 tabs is the most that fits at 320 px. |
| 2026-12-21 | 6.2 | "Ver como cliente" = the client's real app in a frame (`/painel/semana?ver=<id>`) whose calls go through `api/ver.php` (Bruno's admin cookie, GET only, 8 client endpoints, login accounts only); the app refuses every non-GET before the network; server refuses non-GET too. `X-Frame-Options: SAMEORIGIN` added for the whole panel. | Shows exactly what the client sees with no copy to maintain; two locks (browser + server) so no write can happen as the client; SAMEORIGIN stops other sites from framing the panel. |
| 2026-12-21 | 6.3 | Saúde reads small status files (`data/saude/pc.json`, `tarefas.json`, `instagram.json`) that 6.6 / 6.7 / 6.8 will write; until then those checks show "desligado" (grey), never red. The push skips the cron check (a stopped cron can't report itself) and has no quiet hours. Date conflicts for now = two recordings overlapping in the next 30 days. The mock serves the "every row type" Hoje so the preview shows all rows. | Lets 6.3 be built and tested now without the worker / tasks / Instagram, and fixes the format those steps must write. A health alarm should reach Bruno before a client notices, at any hour. |
| 2026-12-22 | 6.4 | Automatic rules (Atrasado, back to Para aprovar) run only for brands listed in secrets.json `pipeline_brands`, empty by default: nothing rewrites real clients' posts until Bruno names the brands. Already-approved posts are adopted as approved. Atrasado only looks 7 days back. Fingerprint = Link Drive + date/time (no "revision" exists yet; the worker adds it in 6.7). Bloqueado: the push goes at once, the email waits the client's 1-minute undo. New Notion statuses mapped for clients (Aprovado → aprovado, Bloqueado → ajuste pedido, Atrasado/Travou → em produção, Medido → publicado). | Bruno still runs clients by hand: an automatic Atrasado on old posts would change what clients see. The mapping removes the 6.0 warning about statuses with no label. |
| 2026-12-22 | 6.4 | Precisa de ti sorted and grouped by priority (Urgente · Hoje · Pode esperar), client requests included as cards with "Responder"; Hoje banner shows the urgent count. | Bruno: "preciso saber das prioridades no que precisa de mim" and "aqui pode dividir melhor, tipo 2 fileiras". |
| 2026-12-22 | 6.5 | Phone first: the Datas do ano review and the phone calendar are swipeable slides (one date / one day or week per screen); the desktop full-screen view comes second. | Bruno: "remember, its a phone website. Slides" → "all" (both the review and the calendar). |
| 2026-12-22 | 6.5 | Weekly post target per brand lives in the panel store (Clientes → "Posts por semana"), not Notion; the agenda job also READS Bruno's Google Calendar (busy times, next 30 days) for the recording × agenda conflict. | No target existed anywhere for the "weekly quota" rule; the clash rule needs his calendar, and the calendar.events scope the panel already has allows reading. |
| 2026-12-22 | 6.5 | Admin calendar gets **Dia · Semana · Mês**; Mês copies the client panel's month look (grid + brand dots, tap → sheet). | Bruno: "Eu quero uma visão, DIA, SEMANA, MENSAL" and "no mensal… como no painel do cliente". |
| 2026-12-22 | 6.5 | Calendar markers are icons with words (no colour dots); month gets a written "Neste mês" list. | Bruno: "Vamos fazer ícones ao invés dessas bolinhas e escrever… eu me perco". |
| 2026-12-22 | 6.5 | Phone month = big icon + number in the grid, and a written one-line-per-day list under it. | Words beside icons don't fit 7 columns on a phone (tested at 360 px); Bruno picked options 1 and 3. |
| 2026-12-22 | 6.5 | The week's target block is written: "Teste · 9 de 4 posts · 5 a mais" / "faltam 2" / "na meta ✓"; clients without a target say "sem meta" with no bar. | Bruno on the "9/3" bars: "this doesn't make sense". |
| 2026-12-22 | 6.5 | Kept dates reach Notion "Datas especiais" only through Bruno's own press on "Salvar no Notion" (Resumo slide); each press is his OK for that write. Saved dates are linked to their page, so a later change updates it and a skipped date goes to the trash. | CLAUDE.md: Notion writes with real client data need Bruno's OK; a button he presses himself gives it each time, without Claude touching the real Notion. |
| 2026-12-22 | 6.5 / 6.6 | **6.5 parked, 6.6 started.** 6.5 is built and live; only Bruno's 2027 review on the phone + "Salvar no Notion" + sign-off remain, and he does them when he has time. 6.5 stays 🟨 and is signed off before 6.7 (🔒) starts. | Bruno: "I won't be doing this now, I need to build" → chose "Park 6.5, start 6.6". |
| 2026-12-22 | checks | New **`check_live.py --dados`**: read-only check with the real live data. Logs in as Bruno, runs every admin view and each client's screens ("Ver como cliente") through the contract, checks no client sees another's brand. Prints counts only; answers kept in a temp folder outside the project and deleted. First run: 10 ok · 0 falhas; found 1 real post with no Status in Notion. | Bruno: "Can we already connect to the Notion app to check for these kinds of mistakes… get the real live info." Tests on fixtures can't see real-data surprises; a read-only check can, without risking client data or the public repo. |
| 2026-12-22 | 6.7b | **New step: export folder → Drive → panel.** Exports go into one PC folder synced by Drive for Desktop; the panel's service account reads it (metadata only), matches files to posts by a code in the file name, shows thumbnail + Drive preview, and uses the Drive checksum as the missing fingerprint "revision". Placed before 6.8, which needs the same lookup. Not built yet: 6.5 is open; decisions pending: link privacy, naming (panel vs portfolio: panel only, same day). | Bruno: "A place, where exports will happen. This folder will be connected to Google Drive Sync… my website can retrieve that and show the posts". |
| 2026-12-22 | 6.11 | Plan meme research as an admin task, then route selected ideas to client approval, recording scheduling and a day-before reminder. Plan 10 candidates per week, with four monthly selections per brand as the working assumption. Use the client panel for the scheduling poll. | Bruno requested research using TikTok views, frame sheets and transcripts, with work split between the admin and client panels and WhatsApp used for scheduling. |
| 2026-12-22 | 6.11 | The worker analyses each full candidate video at 25 FPS with synchronized audio. Saving a selected idea creates a calendar draft linked to recording, editing, caption and publishing. | Bruno clarified that the worker needs to understand each video beyond its views, engagement and title, and that selected ideas must feed the production calendar. |
| 2026-12-22 | 6.11 | `Z:\` is the current location of all WhatsApp-related materials. | Bruno identified the drive to consult when starting the WhatsApp integration. |
| 2026-12-22 | 6.7 / 6.11 | Theme and observed views/engagement form the default meme shortlist. Detailed 25 FPS and audio analysis is optional when needed. Keep 10 candidates per week and four monthly selections per brand as the working quantity. | Bruno simplified the first delivery to high-performing references in the chosen theme. |
| 2026-12-22 | 6.13 | **TV mode:** a look-only "what is today" screen for the TV stick, planned as step 6.13 and improved over time. First part built locally: `?tv=1` → `html.tv` (30 px letters, side menu hidden); the stick app opens `/painel/admin?tv=1` at 1040 px layout width, window size G by default. **Not deployed** (needs Bruno's OK for the upload). Reading the panel through a 640 px window is blurry and tiny: the desktop layout needs 1024 px, so text can only be big by changing the page itself. | Bruno: "TV mode will need a dashboard with the most urgent and important info… I will not use the panel on TV… see what needs to be done, at max to check… make letters bigger in TV mode… put the TV optimization in the plan of Painel Clientes at last." |
| 2026-12-22 | 6.7a | **New step: watch the video / see the image inside the post page.** Uses the "Link Drive" Bruno already fills: the panel reads the Drive file id and shows Drive's public thumbnail, then Drive's own player (`/preview`) on tap. Needs the file shared as "Qualquer pessoa com o link". No Drive API, no video bytes on KingHost (6.0). Placed after 6.7 and before 6.7b, which later fills the same field by itself and reuses this player. | Bruno asked whether the panel can show the Reel / post image embedded, then: "Place in the plan how to do this". Found that one pilot Reel has a folder link, which can't be previewed: the step covers that case too. |
| 2026-12-22 | 6.13 | TV **live feed** planned inside 6.13: same source as the Avisos bell (one list for phone and TV), last 5-6 lines + red banner for Bloqueado / Travou only, refresh every 30-60 s, last good data kept with "atualizado às HH:MM" when the Wi-Fi drops. No pop-ups for now. | Bruno: "Can the TV update itself, a live feed of what is going on in Notion?" and "Pode fazer já" (register it). |
| 2026-12-22 | 6.13 | **Avisos are NOT the TV feed** (Bruno: "esses avisos não, já que vai ser mudado o jeito"); item 5 of 6.13 stays open and its source is decided when the new way exists. Today's part: self-refresh every 60 s on Hoje in TV mode, with "atualizado às HH:MM" and last good data kept when the connection drops. | Bruno: "Só quero que já possa ter essa atualização hoje." |
| 2026-12-22 | 6.7 | A worker report must include a review page with clickable references and persistent approve/discard/undo decisions. Feito means delivered; idea selection and client approval are separate. Keep the worker step open until the usable review flow is live and reviewed. | Bruno clarified that the job must give him a page or links to click and approve; a text-only summary was insufficient. |
| 2026-12-22 | 6.7 / integration | **New Windows PC is the host for n8n and the WhatsApp pilot.** Finish the worker cutover and 6.7 gate first. Reuse the running WA04 stack. Plan outbound polling for the first panel integration, with task status and a metadata-only WhatsApp view as separate tests. Keep the panel's scheduling and authoritative state on KingHost. See [docs/N8N.md](docs/N8N.md) for verification, cutover and integration order. | Bruno transferred the projects and chose this PC as the automation host. WA04 is already registered and running here. |
| 2026-12-23 | 6.7b / 6.8 | **Use the existing synced export root.** Create or reuse the destination at export and ensure it exists before publishing. Every Reel and Feed post has its own folder. Stories share one folder per brand and actual publication day, with individual approval decisions. Only individual final-media links use anyone-with-the-link access. The panel reads the cloud copy when the PC is unreachable. | Bruno supplied the current export share and confirmed the folder timing, actual date, individual review and link sharing. |
| 2026-12-23 | 6.7a | **Start the local Drive preview build while the pilot runs.** Step 6.7 stays open and needs the same three-day evidence and Bruno's sign-off. | Bruno asked to start the next step now after the remaining pilot runs were scheduled. |
| 2026-12-23 | 6.7b | **Prepare and verify export matching locally.** Defer Google Cloud setup. Create stable code folders for new Reels and Feed posts, and reuse existing folders that have the same code plus a title. | Bruno asked to continue this phase and skip Drive credentials for now. |
| 2026-12-23 | tooling | **`prepush_check.py` checks more and says what it could not check.** Added: every secret in `secrets.json` (admin link, cron, worker, VAPID), the cron-job.org key, client names / Código / WhatsApp and recording addresses read from Notion, private Drive links, `.xlsx/.docx/.pptx/.zip` contents, file names and commit messages. The FTP password is looked for in `FTP_PASSWORD` and `private/ftp_password.txt` too. "Limpo" now means everything was checked. PINs (4 digits) are not searched: too many false alarms. Test: `tools/test_prepush.py`. | On the new PC the FTP password check was skipped without a word, and binary files were ignored. Bruno: "check better". |
| 2026-12-23 | 6.3 | On Hoje, "Em produção" and "Sem status" are no longer red, and the banner is red only when something is urgent. | Red keeps one meaning (1.5): needs your attention. Bruno: "okay". |
| 2026-12-23 | roadmap | Evidence of the ✅ steps moved to `docs/ROADMAP_ARCHIVE.md`, word for word. Nothing deleted. | The file had passed 270 KB. Bruno: "okay". |
| 2026-12-23 | 1.13 | The 6-digit code and its shared 15-minute pause stay as they are for now. Review before there are about ten clients. | Bruno: "good for me for now". |
| 2026-12-23 | process | The open steps are closed one at a time, in order, before new building starts. | Bruno: "let's go one by one". |
| 2026-12-23 | 1.10, 3.3 → 4.2 | **All iPhone checks moved to one future step, 4.2.** It blocks no other step; 1.10 and 3.3 close on Android alone. | Bruno has no iPhone to test with yet: "make the iphone integration a step aside in the future for all". |
| 2026-12-23 | tooling | Added `E:/_PAINEL_CLIENTES` to git's global `safe.directory` on the new PC, and pushed the work since 2026-12-09 to GitHub. | E: records no file owners (same as G: in 0.4). Bruno: "yes, can add". |
| 2026-12-23 | 1.11 | 1.11 continues while 1.10 waits only for the next-day login (2026-12-24). | Bruno: "Next one now". |
| 2026-12-23 | tooling | UI tests: one port per suite and `--bypass-lock`, so suites can run side by side. `prepush_check.py`: client names are now really read from Notion (the title has to be requested), with a warning if they come empty. | Vite 8 allows one dev server per project; the first version of the name check found no names and didn't say so. |
| 2026-12-23 | tooling | Launcher, **Salvar e enviar**: finds Git and Node on the new PC, explains the GitHub sign-in window, and says it is sent only after GitHub confirms the same commit. | The new PC had no GitHub sign-in, and a failed send was easy to miss. Bruno asked to have it in the launcher. |
| 2026-12-23 | tooling | Launcher, **Publicar** now saves and sends to GitHub first, then publishes the site. If the scan, commit or push fails, nothing is published. One dialog confirms both. | Bruno: "make the git come before I publish". The site had versions with no copy outside the PC. |
| 2026-12-23 | 1.11 | **Pilot skipped for now**, not done: its boxes stay open and it does not hold up the next steps. The clients keep not having the panel until it is picked up again, so 2.5 (pilot round 2) and "send the code" in 1.13 wait with it. | Bruno: "Skip this step 1.11". |
| 2026-12-23 | 3.0, 3.1 | **Email alerts skipped for now**, not done: their boxes stay open and they do not hold up the next steps. Email stays off on the server and nothing is queued. To pick it up: guide Passo 2 (mailbox, SPF, DKIM), then "Enviar segredos". | Bruno: "I want to skip this step". |
| 2026-12-23 | 3.2 | **Rest of the scheduler step skipped for now**, not done: its boxes stay open and it does not hold up the next steps. The cron-job.org job stays on as it is (last 50 runs all 200; its history only covers ~50 min). The second clock (GitHub Action) was started, not tested, and set aside in a local git stash named "3.2 second clock"; nothing uploaded, no key created. | Bruno: "I dont want to do this cron job now". |
| 2026-12-23 | 6.8 | **6.8 started now, out of order**: 6.7, 6.7a and 6.7b stay open with their own evidence and sign-off. | Bruno chose "Instagram publishing (6.8)" as the next build. |
| 2026-12-23 | 6.8 | **Instagram API with Instagram Login**, not Facebook Login: no Facebook Page, and no App Review for accounts Bruno owns or manages. Pinned to v25.0. Replaces "linked to a Facebook Page" in the step text. | Meta's docs, read 2026-12-23. Fewer accounts to set up. |
| 2026-12-23 | 6.8 | The file comes from the post's public **Link Drive**; no Drive credentials. One file per post for now. | Google Cloud setup is deferred (6.7b), and a public file link is already the 6.7a rule. |
| 2026-12-23 | 6.8 | Goes out: Status Aprovado or Agendado, with a time, brand in both `instagram` and `pipeline_brands`. A client's "aprovar" alone waits for Bruno to move the Status. Posts due before the account was turned on are never published. | Bruno keeps the last word (2.2), and turning it on can't release old posts. |
| 2026-12-23 | 6.8 | Circuit breaker pause = **5 min**, per account (plan said 15 min, for all). A new token closes it at once. | A post may only go out up to 15 min late: a 15-min pause would lose every post in a short outage. |
| 2026-12-23 | 6.8 | A renewed token is kept in the panel's private store on the server; the one in `secrets.json` wins when Bruno changes it. | Tokens end after 60 days and the server can't rewrite the PC's `secrets.json`. |
| 2026-12-23 | 6.8 | **Instagram API with Unified Login** replaces Instagram Login, and the 60-day renewal above is dropped. The token also carries the messages permission, which Meta makes mandatory; the panel doesn't use it. | Meta gives new apps only this login (docs and app dashboard, 2026-12-23). Its system-user token doesn't expire. |
| 2026-12-23 | 6.8 | The Meta app belongs to a **client's business portfolio**, not one of Bruno's. A brand with a different owner gets a separate app. | Unified Login requires a portfolio; the first three accounts have the same owner (Bruno). Risk accepted: that owner controls the app. |
| 2026-12-23 | 6.8 | **Live tests run on the real brand accounts with real posts**, not on a Teste account. One account and one piece first, each piece with Bruno's OK. The Done-when tests that break things on purpose (bad token, forced repeat) must not risk a wrong public post. | Bruno: "Use the accounts, we can test with real posts". |
| 2026-12-23 | 6.8 | The token comes from a **system user made in the business portfolio** (Employee role; app: test only; Instagram account: content only), not from the app dashboard. Another portfolio admin had to approve it. The first token carries 13 permissions (ads, comments, insights and others), not the planned 3; replace it with a 3-permission one later. | The dashboard's popup closes without showing the token. The first account's token then answered on the real API: account, publishing limit and permissions. |
| 2026-12-23 | 6.9 | **6.9 started now, out of order**: 6.7, 6.7a, 6.7b and 6.8 stay open with their own evidence and sign-off. | Bruno: "We need to start 6.9". |
| 2026-12-23 | 6.9 | **Collection:** posts and followers once a day (replaces weekly + monthly runs; weeks and months are views over the daily rows), Stories every few hours because Instagram drops their numbers after 24 h. First run goes back 30 days. Reel watch time included. Organic and paid shown apart. Readings at 7 and 30 days are kept as the results; after the 7-day one the panel moves Publicado → Medido by itself. Until Insights access works: likes, comments and followers only. | Bruno's answers to the 25 questions. |
| 2026-12-23 | 6.9 | **Store:** own SQLite file in one folder, `data/metricas/` on KingHost (replaces "JSON per brand per period"); every reading is a new dated row; weekly copy to the PC. Not in Notion. | Bruno wants everything in one place for 1–2 years; repeated readings do not fit Notion. |
| 2026-12-23 | 6.9 | **Desempenho:** brands side by side, Monday–Sunday, posts published in the period, views first, top 5 / bottom 5, against the previous period and the brand's own average, full version on the phone. **Clients get their own numbers in their panel.** Push to Bruno on Monday morning. Which pieces to collect and the engagement formula wait for Bruno's example. | Bruno's answers to the 25 questions. |
| 2026-12-23 | design | **Layout and UX need a real design pass, admin panel first.** The client panel needs it even more (Phase 4 redesign), and gets it after the admin panel is finished, reusing what was learned there. Reference for structure and ease of use: the Sequence study in `private/`; our own brand, texts and code. | Bruno: our panel lacks the finished look and UX, "and even more the client's panel. But this is after we finish our own panel". |
| 2026-12-23 | 6.9 | **Build go-ahead**, starting with Desempenho as the first screen in the new look (soft page, white cards, text ≥ 12 px, touch ≥ 44 px). Every post on the account is collected, not only the panel's. Engagement = interactions ÷ views. "Above normal" = views ÷ the median of the latest 20 posts, shown from 2×. | Bruno: "we can go for this analytics page… build it with the SQL you said before". |
| 2026-12-23 | 6.9 | "Last N days" = whole days up to yesterday. Covers are kept as small copies on the server. Medido stays off until Bruno says yes (`metricas_medido`). | Today is always incomplete; Instagram's image links expire and are blocked on other sites; Medido writes to real Notion posts. |
| 2026-12-23 | 6.9 | **Bruno connects Instagram (the missing Insights access) and TikTok later**, no date. Desempenho stays Instagram only until then; TikTok needs its own collector. | Bruno: "Vou conectar o instagram e tiktok no futuro ok". |
| 2026-12-23 | 6.9 | **First run goes back 90 days** instead of 30 (posts older than 30 days are read once), and the **FTP upload of 6.9 is approved**. GitHub and Medido are not part of this OK. | Bruno: "Can be". |
| 2026-12-23 | 6.9 | **Until Insights access works, post numbers are read by hand in Meta Business Suite** and stored as one more dated reading. They include Facebook and ads, so they count in "Todos"; "Orgânico" only gets posts where the organic part is known. The page says so and gives the date; the notice goes away when the API works. | Bruno: "you can use chrome to access all those instagrans insights with prints for now". |
| 2026-12-23 | design | **Compact pass on the admin AND the client panel, now** (the client pages no longer wait for the admin to be finished). Hoje: no banner, stages per brand, short rows; every post or recording opens its own page, where Pausar and Mudar status live; the calendars keep their layout. Codex's client pass of the same evening was kept and built on. | Bruno: "it's too big… I want to see these pipelines… If I click anything, I cannot see the full page" and "I mean that for the client page as well". |
| 2026-12-23 | design | **Brand logos replace the coloured dots**: the Instagram profile picture, read once a day by the `metricas` job and kept on the server (`data/metricas/logos/`), initials on the brand's colour when there is none. Never in the repo. | Bruno: "I get confused with these colors… I don't see the logos anywhere". |
| 2026-12-23 | design | Smallest button height in the admin goes from 44 to **40 px** (a few small links in the header and lists are lower). Text stays ≥ 12 px. | Tighter pages; 40 px still works for a thumb. |
| 2026-12-23 | design | **The client calendar follows the admin's**: icon + word per type (para aprovar, gravação, publicação, stories), brands' logos in the cells and lines, a written "Neste mês" with one line per day; full items stay in "Agenda". Red on the client side stays only for "para aprovar", so Gravação is navy there. | Bruno: "look at the calendar on the admin panel and improve the calendar on both versions of the client panel, like the icons… like the logo placement". |
| 2026-12-23 | design | Logos keep coming from Instagram, with a thin ring in the brand's colour. Google Drive was searched (read only): it has a logo folder beside one brand's files; nothing was downloaded from it. G: is not connected to this PC. | Two of the brands have almost the same logo; at 18 px only the ring tells them apart. |
| 2026-12-23 | 6.9 | **Monday push has no comparison with the week before**: last week's posts are 1 to 7 days old and the older ones had more time to collect views, so a % would always look like a drop. Weekly copies on the PC are never deleted. | Numbers in a push are read without context; the store is small. |
| 2026-12-23 | design | The pizzeria keeps the logo from its Instagram. G: is not visible on this PC and no separate pizzeria logo file was found in Google Drive. | Bruno: "pizzeria, there is a logo in the drive in my computer. The G drive". |
| 2026-12-23 | design | **A pizzeria shows a pizza slice instead of its picture**, white on the brand's colour, everywhere a brand's logo appears (replaces the row above; any brand with "pizza" in its name). | Bruno: "Then just use a pizza icon". |
| 2026-12-23 | 6.11 | **Started before 6.10 (weekly review)**, planning screen first. | Bruno: "Can we go for the next step? Because I really need the planejamento, the planning done." |
| 2026-12-23 | 6.11 | **A planned piece is private until Bruno sends it**: drafts live in the panel's store, and "Mandar para o Notion" (with a confirm) creates the post as Planejado. Replaces "saving creates a calendar draft". | A Notion post with a Cliente is visible to that client at once. |
| 2026-12-23 | 6.11 | A week belongs to the month of its Thursday; 3 slots per week (Reel, Meme, Feed), extra pieces allowed, Stories apart. | Every week is in exactly one month, so nothing is planned twice. |
| 2026-12-23 | 6.11 | `Formato` is read apart from the posts, never by client endpoints. | A test showed that a renamed column would have taken the clients' calendar down. |
| 2026-12-24 | 6.13 | **The TV gets four pages that change by themselves every 30 s** (Postagens, Desempenho, Calendário, Resumo) instead of one fixed screen. The chart changes brand by itself. | Bruno's drawing: "have multiple pages… after 30 seconds each… I will not be touching it. I just want to be looking and know what I have to do". |
| 2026-12-24 | 6.13 | TV: self-reload after Publicar, "Agora", red strip and system light added. **No sound of any kind.** | Bruno: "I don't want any kind of sound… the alerts can go as well". |
| 2026-12-24 | 6.13 | TV: arrival animations (rise, grow, line drawing, pop) removed; only the page slide moves. `npm run test:tv` ✓. Local, not uploaded; not yet seen on the stick. | Bruno: "animations now are slow"; stick at 91–94 °C with about 5% processor free. |
| 2026-12-24 | 6.13 | **The stick's app draws the TV pages itself, without the Firefox engine.** Same four pages, rules and login; the website's `/tv` stays as it is. | Stick at 91 °C with the browser open; Bruno: "yes, build it without the browser", "we need all the info needed in the panel". |
| 2026-12-24 | 6.9.1–6.9.4 | **Meme search and fixes get their own small numbered steps**, done in order before new features. They run while 6.7–6.9 still have open checks, which are listed in 6.9.4. | Bruno: "a step-by-step… onto little steps so it doesn't get lost like you did with 6.9, 6.11, 6.13". |
| 2026-12-24 | 6.9.2 | **The GitHub apps themselves are the search choices** ("Buscador"): each in its own folder, chosen from a list, and comparable side by side with the app's name hidden until Bruno judges the idea. | Bruno: "I want to be able to do this in all these ways", to test which one is better. |
| 2026-12-24 | 6.9.2 | **TikTok automatic reading waits**; YouTube and Instagram first. No login with Bruno's or a client's account; no paid service. | Bruno: "for TikTok we're not using right now, but in the future, yes". Its readers are also failing today. |
| 2026-12-24 | 6.9.2 | **The search starts from Bruno's taste, not from keywords**: creators Bruno likes, then the people they credit or film with, then what Bruno keeps or discards. | Bruno: "I look at 40 or 50… save like 3 or 5… I understand what makes me laugh"; keywords "don't work like that". |
| 2026-12-24 | 6.9.2.0 | **Study the humour before the apps**: a humour guide (kinds of joke matched with numbers) that every Buscador reads first. What is said in the video counts, not only the caption. | Bruno: "you gotta study the humor… see the numbers and match… when you choose the harness already understand the humor"; "what they say is very important". |
| 2026-12-24 | 6.9.2 | **The local meme tools are built now, across several small steps at once**, before the profile lists and the other apps. TikTok reading comes back into the first version (this replaces the row that made it wait), without login. Hooks and the month draft join the search. | Bruno: "start building the harnesses and the other different programs, so we can start the planning phase and then the planning hooks… so an agent can get all of that and do it by themselves". TikTok now answers, and Bruno's favourite creators are there. |
| 2026-12-24 | 6.9.2 | **Meme ideas show on the Planejamento page itself, each with a picture** (the reference video's cover, stored small in the panel). | Bruno: "I like how posts appear without me having to click to view, and thumbnails for easier understanding". |
| 2026-12-24 | 6.9.2 | **Memes are used inside the panel.** Search, review and planning are built in Planejamento before the profile list and the other apps. Claude on this PC (subscription, text only) reads the speech and writes the ideas. | Bruno: "what about working inside the panel... Não cometa erros." |
| 2026-12-24 | 6.9.2 | Recorded that none of the researched GitHub apps is installed or running; the list and what each needs are in Step 6.9.2. No change to their order. | Bruno asked for "the GitHub posts that you didn't implement that I asked to" (read as the GitHub projects). |
| 2026-12-24 | 6.9.5 | **New step: thumbnails and more information in the client panel**, after 6.9.4 by number. Noted only, nothing built. | Bruno, comparing the admin and client dashboards: "Note that." |
| 2026-12-24 | 6.9.5.5 | **Client analytics noted for later.** Keep the client-facing Instagram metrics in 6.9.5.5. This session's priority is the GitHub Buscador tools for Planejamento (6.9.2.1.2). | Bruno asked to record client analytics and switch to the Planning tools he requested earlier. |
| 2026-12-24 | 6.9.2.1.2 | **Stage the first three GitHub sources now.** Instaloader, OpenOutlier and Outlyr are pinned to commits and verified locally. Keep the existing separate install approvals and trial order. | Bruno asked to download the GitHub tools for Planejamento. |
| 2026-12-24 | 6.9.2.1.2 | Drop Instaloader and compare alternative free Instagram and TikTok collectors against visible posts. | Bruno asked for independent reviews, recent videos and a research method before selecting a replacement. |
| 2026-12-24 | 6.9.2.7.4 | Prioritize keeping and reusing collected references inside Planejamento. Collector selection can wait. | Bruno wants to keep track of important posts he collects while working on the plan. |
| 2026-12-24 | 6.9.5 | **Moved to next**, ahead of the rest of 6.9.2, 6.9.3 and 6.9.4, which stay open. One sub-step at a time, starting with 6.9.5.1. | Bruno: "yes go on that". |
| 2026-12-24 | 6.13 | **Stick app only: new page "Andamento"** (posts per stage and brand, week against goal, what waits for the client), client requests with a label, own agenda beside the recordings, best post of 30 days, post title always on the card, system faults only in the footer, and short one-time animations. `/painel/tv` on the website does not have these yet. Checked with Teste data on the stick; shared rules still equal on 116 lines. | Bruno picked the six additions from the review against the admin dashboard. |
| 2026-12-24 | 6.9.x–6.11 | **One night of work across several steps at once.** The "one step at a time" gate was lifted for that night only. 🔒 steps stay 🟨 with no sign-off; no upload, push, Notion write or install. | Bruno: "build everything needed. Every nook and cranny left in the plan… I need the full plan implementation here", and could not answer questions. |
| 2026-12-24 | 6.9.6 | **New step: Pesquisa da semana**, from Bruno's blueprint. It runs in the existing queue and PC worker; Claude writes the pautas on Bruno's subscription. | One queue and one worker to look after; no paid service. |
| 2026-12-24 | 6.9.7 | **New step: Fluxograma page** in the admin. | Bruno: "quero ver o fluxograma". |
| 2026-12-24 | 6.9.8 | **New step: n8n.** n8n asks the panel for events every few minutes; the panel does not call n8n (Door C left out). | KingHost can't reach a program on Bruno's PC, and asking again after the PC was off loses nothing. |
| 2026-12-24 | 6.9.2 | Memes switched on in this PC's worker settings (`private/pc_worker.json`). | Needed for the search asked in Planejamento; without the upload it finds nothing to do. |
| 2026-12-24 | 6.9.5.5 | Client numbers start **off for every brand**; Bruno switches each one on. | Showing numbers to a client is Bruno's decision, brand by brand. |
| 2026-12-24 | 6.9.3.4 | A used suggestion shows "Vai virar post", words the panel already had. Bruno's OK is still open. | No new wording invented for clients. |
| 2026-12-24 | 6.11 | Ideas shown to a client and polls live in the panel's store; only "Marcar gravação" writes to Notion. | Notion keeps only what is agreed. |
| 2026-12-24 | 6.9.3.7 | Not done: superseded, 6.10 is built. | The page is no longer empty. |
| 2026-12-24 | 6.9.2.1.2 | OpenOutlier and Outlyr installed. OpenOutlier is used for **YouTube only**; Outlyr waits for a key. | Bruno: "yessss". Without login Instagram and TikTok refuse, and blocks are never bypassed. |
| 2026-12-24 | 6.9.8 | Workflows activated, n8n's missing network **left as it is** until Bruno decides. | Bruno approved switching them on; removing a protection of the WhatsApp pilot was not part of that. |
| 2026-12-24 | 6.9.2.5 | The default order stays **Equilibrado**, not "Do próprio app". | Bruno's taste weighs more than numbers (6.9.2 decisions), and the apps' scores use different scales. |
| 2026-12-24 | 6.9.8 | n8n gets internet through a network of its own; WA04 starts with Windows logon and stays on. | Bruno: "ok". A separate network keeps the WhatsApp connector out of its reach. |
| 2026-12-24 | 6.9.9 | **New step: Meus fluxos.** Flows are built from a fixed list of pieces and run by the panel's own cron, not by editing n8n. | Bruno: "Não consigo mexer, adicionar peças". A fixed list keeps the web from ever sending a command, and nothing can publish or reach a client by mistake. |
| 2026-12-24 | 6.9.6 | **Only Shorts up to 90 s** are used, for the numbers and for the comments. No TV shows, no paid views (likes under 0.4%), Portuguese only. | Bruno: "wtf masterchef? these are not reels or shorts". 14 of the 15 videos of that search were longer than 90 s, most of them TV episodes; long videos had been allowed on purpose, for their questions. |
| 2026-12-24 | 6.9.2.7.2 | The reference clip plays on the card (memes, pautas, saved links, new piece, old review), in the network's own player, loaded only after the tap, one at a time. | Bruno: "I want to be able to see the embedded clip". |
| 2026-12-26 | apart (Tarefas) | **Weekly Stories tool, outside the numbered steps.** Order: Postar story from the phone, clip library (grows over time), footage check, week screen, warnings (panel first, WhatsApp later). No video editing in the panel: Claude edits, Bruno approves and posts. Old clips repeat only when there is no new footage. Part 1 (`postar.php`, `arquivo.php`, `lib/envios.php`, `AdminPostar.jsx`) built + tested locally: `test_postar`, `test:postar-ui`. Not uploaded, no real post yet. | Bruno: "This is not a step, this will be something apart", "I need this tool to be able to post from afar", "I dont want to edit no videos in the panel". Uploads go in 1 MB pieces, so the host's upload limit does not matter and a lost signal resumes. |
| 2026-12-26 | 3.2 | **Second clock taken up again** (3.2 had been skipped on 2026-12-23). Built locally; its key goes into a GitHub Actions secret only with Bruno's OK. | Bruno: "get going then", after the review of what to improve: publishing depends on cron-job.org alone. |
| 2026-12-26 | apart (Tarefas) | **Warning when a day's Stories won't be live by the fixed hour** (`lib/stories.php`, one rule per brand: hour, open days, closed periods). First piece of the warnings of the weekly Stories tool; the week screen can reuse it. Off until a brand has a rule. Panel + phone only, WhatsApp later. Checked 2026-12-26: contract + all 24 server suites, `test_deploy`, `test_fase3_setup`, production build, `test:admin-shell`, `test:combinar-ui`, `test:tv`, `test:labels`, `test:admin-look` ✓ (`test:tv` missed one check while everything ran at once; alone it passes). `prepush_check`: nothing found, FTP password not checked. Not uploaded. | On 2026-12-26 Stories went out after 12:00, and a post whose approval falls when its time changes was only shown as Atrasado, with no push. |
| 2026-12-28 | 6.9.6 | **The search follows what the brand really posts**, not only the theme. Captions (without the client's name, @, links or phones) go to Claude; only dish or product words go to Google and YouTube. | Bruno: "I need this to be better updated with what I do all here", "its getting links for guacamole". The theme "meme chef" had brought 3 videos, one of them guacamole, and the writer never saw the brand's posts. |
| 2026-12-28 | 6.14 | **New step, started before the open ones are closed:** stories row + player, one login per person. Preview first. People are kept in the panel's database, not in Notion. | Bruno asked for it, with a plan and a mock before building. Names and codes are changed from the panel, and codes never sit readable anywhere. |
| 2026-12-28 | 6.4 / 6.8 | **A rescheduled post goes back on the schedule by itself.** A post that leaves Aprovado / Agendado because its time or file changed is remembered; approved again, the rule restores that Status after the undo minute. Up to 1 h before its time, a post that is not ready gives one push; when its time passes, Atrasado + one push, also when approved but never scheduled. New row "Falta agendar" in Precisa de você. The cron job `regras` now runs right after `publicar`. Amends the 6.8 row of 2026-12-23 only for posts that were already scheduled: a first approval still waits for Bruno. Built + tested locally, not uploaded. | Three approved feed posts did not go out at 12:30 on 2026-12-28: approving never moved the Status back, and nothing said so. Bruno: "fix this bug", "make it 10x failproof". |
| 2026-12-28 | 6.4 / 6.8 | **The client approves the post, Bruno sets the time.** Moving the date or time no longer cancels an approval, in the panel or in Notion; a new video still does. New "Quando sai" box on the post's page: day, time and **Agendar** (`agendar`: Data + Status Agendado in one write), refused by the server unless the post is approved, has a time and that time is ahead. Bruno's own "Mudar status" still counts as an approval. Replaces the date / time part of the 6.4 fingerprint and of the row above. Checked 2026-12-28 on a local copy: `test_publicar`, `test_admin`, `test_combinar` and 28 other server suites, the contract, the production build, `test:combinar-ui`, `test:admin-shell`, `test:admin-look`, `test:labels`, `test:planejamento-ui`, `test:approve-ui` ✓. Not run: `test_access`, `test_endpoints` (they need the real secrets), `test_deploy`, `test_prepush`. Not uploaded. | Bruno: "I need to be able to change the time and to schedule from here if approved. They need to approve the post. I will set up the times when to post." |
| 2026-12-28 | 6.9.2 | **Memes: free sources only, TikTok first.** No Apify or other paid reader. Instagram waits; when it comes, through Meta's own API, never by scraping with a logged-in client account. Research of how others do it: `docs/MEME_RESEARCH.md`. | Bruno: "We need this 100% free", "tiktok source is very very good for memes for now". The free TikTok reading answered for 5 of 5 creators the same day. |
| 2026-12-28 | 6.9.2 | **Top 5 comments with every meme reference.** `tools/memes/em_alta.py`: the videos far above each TikTok creator's normal (5x, or 3x with 50 thousand views) + the 5 most liked comments, free, no login, without the names of who wrote them. First real run: 5 creators, 20 videos, comments on all 20, 26 s. Preview with those results in `private/memes/previa/em-alta.html`. `test_memes` ✓. Not joined to the panel's page or to the daily reading yet: waits for Bruno's look. | Bruno: "I need the top 5 comments as well", "I want to see results in my page or mock page". |
| 2026-12-28 | 6.9.2.9 | **New step: a page to swipe ideas, one shared bank, and that bank as a window in Planejamento.** Card = only the video; no client is chosen while judging; tap an empty slot to pick from the bank; a used idea stays, marked; the idea is always written by Bruno, never by AI; new videos come from searches of every kind. Built before 6.9.2.8 is closed. | Bruno: "a match page that I can swipe to see ideas that I like. Have them into a bank of ideas", "Never, I write it", "I want all kinds of searches to be able to be made" |
| 2026-12-28 | 6.9.2.9 | **The reference plays inside the piece's form**, with arrows to the previous / next idea of the bank, in the order and filter it was picked from. A saved piece shows the cover and plays on tap. | Bruno: "Here I should be able to see the embeded video and go to the left or right on the reference video" |
| 2026-12-28 | 6.9.3 | **Small pictures in Precisa de você, on the post page and on the posts in Planejamento; a "Meta da semana" row opens that week in Planejamento, no longer Quadro.** The picture is the video itself, else its Instagram cover, else the picture of the reference it was planned from. The post page also plays that reference. Built + tested locally; not uploaded. | Bruno: "why no small thumbnail in these places", "it goes to quadro, that should go to the item im clicking" |
| 2026-12-28 | 6.9.2.10 | **Dia de gravação.** Bruno: "Lets say im going to record 4 memes. I need to easily go through them in the making to show and reproduce." What to film is chosen in the panel (drafts) or in Notion (posts, by the Gravação relation). "Gravado" on a draft = it has material; on a post it is a panel mark and never changes the Notion status. A post in Em produção or later counts as filmed until marked otherwise. Stories are left out. A recording that is over can't get new ideas, but its marks still work. |
| 2026-12-28 | 6.6 | **The Tarefas page is gone; the queue behind it stays.** Bruno's own tasks and lists to judge → "Suas tarefas" in Hoje (only when there are any). Tasks that stopped → Retomar / Já fiz à mão in Precisa de você. Postar story → button in Hoje. What the computer is doing → Fluxograma. "Nova tarefa → O computador" and the types Render, Exportar, Publicar and Medir were removed: no program ever took them. Old links redirect. Built + tested locally; not uploaded. | Bruno: "I don't know if it's worth keeping up"; OK 2026-12-28. The live queue had 7 tasks ever, none marked as his, and one (type Publicar) waiting since 2026-12-24 with no program to do it. |
| 2026-12-28 | apart (Stories) | **"Postar story" is now "Postar": a Story or a Reel.** The server half written 2026-12-28 02:28 was finished with its screen: one video up to 300 MB (3 s to 15 min), caption (2200 letters, 30 hashtags) and an optional cover. Fixed on the way, Stories too: after a send failed halfway, a changed time, title or brand was ignored when trying again. Built + tested locally (`test_postar`, `test:postar-ui`) against a fake Instagram; no real Reel sent yet. | Bruno: "look what it is, complete, then post all". |
| 2026-12-29 | 6.9.3.10 | **The 13 findings of the code review were fixed before the open steps.** A scheduled post the panel publishes can no longer lose its time in Editar / Remarcar: to take it off the schedule, change the Status. Clients no longer get a button for the file of a Story or Reel sent with Postar. | Bruno: "plan 1 by 1 […] fix like this. Note as you go down. Dont need me." |
| 2026-12-29 | 6.9.2.11 | **The admin tabs get connected, starting with one page per client.** In Hoje and in the search a client's name opens that page, no longer the Quadro; the numbers of the stages still open the Quadro. Next: the chosen client stays chosen between tabs, then the planning in Hoje. | Bruno: "now connect the tabs, start with the client page". |
