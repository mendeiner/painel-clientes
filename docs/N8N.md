# PC migration and panel integration

The Windows PC that runs the WA04 WSL distribution is the host for n8n and the WhatsApp pilot.
The pilot stack is running locally. The bridge to the hosted Painel de Clientes (Door B) is built and tested on this PC. It is live since 2026-12-24 and the four workflows are active, reaching the panel through n8n's own Docker network (`n8n_saida`: internet only, no access to the other containers). `tools/manter_wa04.py` keeps WA04 running while Bruno is logged in.
[ROADMAP.md](../ROADMAP.md) controls when panel work starts.

## 1. Where the data lives

| Data | Lives in | Who writes it | n8n reaches it through |
|---|---|---|---|
| Clients, posts, recordings, suggestions, Datas especiais | **Notion** | Bruno (and clients, through the panel) | n8n's Notion node |
| Tasks, publish log, sessions, push phones, sent alerts, Pausar, approval fingerprint | **Private panel store** on KingHost, including the SQLite queue used in 6.6 | The panel only | The panel's API (section 3) |
| WhatsApp pilot history, linked session and n8n workflows | **WA04** on the Windows PC, in persistent Docker volumes | WA04 services | The local pilot interface and workflows |

The panel store sits in `/painel_private/`, outside the website. Nothing on the internet can open it, n8n included,
and that stays so. Shared hosting has no remote database access, and a second writer on the file would break the
"never publish twice" guarantees.

## 2. Where n8n runs

Reuse the existing `whatsapp-piloto-04` project and its Compose stack. It runs the local pilot dashboard, n8n,
Evolution API, PostgreSQL and Redis inside WA04. Docker runs inside WSL. The pilot dashboard answers on
`127.0.0.1:8064`, and n8n has no published Windows port. The pilot uses a test WhatsApp account with an
unofficial connector and currently covers individual conversations. Use the pilot's own runbook for its
recovery procedure and test account checks.

The hosted panel, Notion and KingHost cron keep serving the core workflow when this PC is asleep or off.
The PC worker, n8n workflows and WhatsApp capture depend on this PC being awake and online.

## 3. The three doors

### Door A: Notion (n8n reads and writes Bruno's own fields)
- n8n's Notion credential uses its **own** Notion connection, not the panel's token. Bruno shares only the databases
  it needs, and can switch it off without touching the panel.
- It follows the same field rules as the phone assistant: `docs/ASSISTENTE_ESQUEMA.md`, column "Quem preenche".
  Fields marked **cliente** or **painel** are never written. That includes Aprovação, Comentário do cliente,
  Google Event ID and Instagram ID.
- A Notion change is picked up by the panel the usual way: the webhook (3.9), then the cron about a minute later.
  n8n doesn't need to tell the panel anything.

### Door B: the panel's API for n8n (`api/integracao.php`, built 2026-12-24)
- Its own key, `integracao_key` in `secrets.json`, sent as the header `X-Integracao-Key` over HTTPS. It is separate
  from the cron key, so it can be replaced alone. Without the key, the answer is an empty 404, same as `cron.php`.
- Actions (exact bodies at the top of `integracao.php`):
  - `tarefas_listar`: list tasks and their state.
  - `tarefa_criar`: create a task, e.g. "prepare captions for next week".
  - `tarefa_pegar` / `tarefa_relatar`: n8n works as one more worker of the 6.6 queue, with the same lease, attempt
    number and Travou rules as the PC worker.
  - `saude`: the Saúde block (6.3) as numbers.
  - `eventos`: what clients did after event number n. Kind and id only, never the client's text. n8n asks; the panel never calls this PC.
  - `pesquisa_semanal`: queues this week's research. Calling it twice creates nothing twice.
- Every write carries a send key (`key`, 16–64 characters), the same rule as the client forms (2.6). If n8n repeats a
  call, nothing is created twice.
- Never through n8n: publishing to Instagram (the panel owns it, with the never-twice key), approving for a client,
  login and PIN data.

**The four workflows** (`n8n/*.json`, no key or client data inside; the panel draws the same four in Admin → Fluxograma):

| File | What it does |
|---|---|
| `vigia.json` | Reads `saude` and shows what is down |
| `respostas-dos-clientes.json` | Reads `eventos` and turns client answers into tasks |
| `tarefas-do-n8n.json` | Takes tasks of type `n8n` from the queue and reports back |
| `pesquisa-da-semana.json` | Queues the weekly research |

`tools/n8n_instalar.py` puts them in WA04 and stores the key in n8n's own credential store. They arrive **switched off**. To turn them on: upload the
panel, send the secrets (`integracao_key`), then activate them. WA04 must stay running (`BrunoEdita-WA04-Ligado`).

### Door C: the panel calls n8n (later, if required)
Not needed for now: n8n asks for `eventos` instead (Decision log, 2026-12-24).

- On chosen events the cron does a POST to one n8n **Webhook** URL (`n8n_webhook_url` in `secrets.json`). Example
  events: request received, post approved, adjustment asked, Travou, a damaged data file.
- The body holds ids and the event name only, never client text. A header `X-Painel-Assinatura` carries
  HMAC-SHA256(body, `n8n_webhook_secret`); the n8n workflow checks it first and drops anything else.
- If n8n is off, the call fails and is retried a few times, then dropped. The panel never waits on n8n.

## 4. Step-by-step plan

1. **Verify and prepare the transfer.** The canonical panel workspace is `E:\_PAINEL_CLIENTES`. Preserve
   the dirty working tree and the source PC copy. On 2026-12-22, 690 root, documentation, frontend, API,
   script and top-level tool files matched the authorized network share byte for byte. The Git index files
   differed. Keep the two other panel copies under the general workspace separate. Node and Git run from
   `E:\apps`. The ignored PHP config now uses current workspace paths. PHP needs the Microsoft runtime;
   the migration checks loaded the available runtime from `E:\WORKSPACE\tools\voice\llm` via the session PATH.
   The worker now uses a recreated Python 3.12 environment and the migrated yt-dlp package. Its old Python 3.13
   environment is retained privately. Restore the optional video/audio dependencies when that routine is needed.
2. **Cut over the 6.7 worker.** Validate paths and ownership of the scheduled worker on both PCs. Retire the
   old PC's schedule before enabling this PC's production schedule. Then verify the production check-in and
   that the new task runs after Windows logon. The historical schedule was missing from the current PC's
   Task Scheduler query. One copied shortlist task validates locally after relocation.
3. **Finish step 6.7.** With Bruno's FTP authorization, publish the structured review and verify a newly
   delivered shortlist in the hosted admin. Open the original links and check approve, discard and undo after
   reload. Run the first routine from task to review for three consecutive production days, record evidence
   in the roadmap and obtain Bruno's sign-off. The earlier live text-only result covers one historical run.
4. **Verify WA04 recovery before using it for panel work.** Back up and verify restore of the n8n data and its
   credential encryption key, the pilot history, PostgreSQL and the linked session using private storage.
   Confirm the Windows-side Notion reader works under the current profile and reauthorize it locally if
   needed. At an agreed restart, verify startup and persistent state. With the test account, verify receipt,
   a manual reply, reopening on a second inbound message and deduplication. Record any gap after downtime.
   Keep automatic sends disabled. [n8n Docker persistence](https://docs.n8n.io/hosting/installation/docker/)
5. **Build the first bridge after its roadmap gate.** Use Door B over outbound HTTPS. Start with Teste task
   status, then one task creation with a persistent send key. Test duplicate requests, revocable scoped access,
   and reconnection after this PC is offline. Reuse the panel's PHP queue for task ownership and retries. Add
   Door C only when a workflow requires immediate delivery and its endpoint and retries have been designed.
6. **Show a WhatsApp pilot status in Precisa de você.** First use the separate test panel and a test contact.
   Send only the matched record ID, reply status and last activity time. Keep the message text and history in
   WA04. Verify one pending item per conversation, resolution after a manual reply and isolation across
   brands. Review provider eligibility and delivery behavior separately before group messaging or live client
   automation. The 6.11 scheduling poll and authoritative booking stay in the panel. Keep exported workflows
   free of secrets and client data and run the existing pre-push check before any approved push.

## 5. Rules that don't change
- Notion = what Bruno writes. The panel store = what machines write. n8n goes through doors A, B and C only.
- Any automation that writes must be safe to run twice.
- Secrets live only in gitignored files and in n8n's credential store, never in chat, the repo or a workflow file.

## 6. Meme research workflow

See [MEME_RESEARCH.md](MEME_RESEARCH.md) for the step 6.7 pilot, evidence rules, input/output contract, and planned
request/completion workflows in n8n. The PC routine and n8n orchestration are separate: Door B
creates tasks once per key, but reading a finished report through it is not implemented. The admin review API
is implemented locally, with its own authenticated review page; n8n must not reuse Bruno's admin session.
Reuse the panel queue for execution,
checkpoints and retries; do not give n8n direct access to SQLite or make the worker key an admin credential.
