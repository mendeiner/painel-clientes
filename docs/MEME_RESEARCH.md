# Meme shortlist: worker now, n8n later

Updated 2026-12-22. Scope: step 6.7 pilot. The complete planning and client approval screens remain step 6.11.

## What actually runs

The first version separates **finding references** from **collecting evidence**. An operator researches public
links for a brand and theme and saves a reviewed briefing in `private/`. The worker does not discover videos by
itself. `tools/shortlist_memes_worker.py` reads those links, uses the existing yt-dlp installation to fetch metadata
without downloading video, and ranks up to ten candidates by observed views. No paid research service is required
for this version. Search-provider integration is future work; do not describe it as already automated.

```mermaid
flowchart LR
  A[Brand + theme] --> B[Research public links]
  B --> C[Reviewed private briefing]
  C --> D[Panel task]
  D --> E[PC worker claims lease]
  E --> F[Collect public metrics]
  F --> G[Save JSON + short report]
  G --> H[Checkpoint then finish in panel]
  H --> I[Bruno reviews candidates]
```

Windows starts the existing worker every two minutes and at logon. Only task IDs configured locally can be claimed.
The queue remains on KingHost; no inbound connection to the PC is required. The PC must be on and the user logged in.

## Input and output contract

The private briefing is an object with `marca`, `tema`, and 1–30 `candidatos`. Each candidate contains:

| Field | Meaning |
|---|---|
| `url` | Full public `https://www.tiktok.com/@creator/video/ID` link; unique video ID |
| `ideia` | Short proposed idea, up to 80 characters |
| `adaptacao` | Original adaptation proposal, up to 500 characters, pending review |
| `fonte_descoberta` | Page where the reference was found; discovery provenance, not proof of current views |

No real brand names or briefings belong in this public repository. Use Teste in examples.

The routine runs in its task directory:

```text
<absolute worker Python> <absolute path>/tools/shortlist_memes_worker.py --briefing <private briefing path>
```

It creates `metricas-ID.json` per successfully queried video, `shortlist.json` with the complete report,
and `resultado.txt` with at most 2000 characters for `resultadoArquivo` in the worker configuration.
The full JSON includes the reference URL, available views/likes/comments/shares, publication date when available,
collection timestamp, discovery source, adaptation proposal, collection failures and review limitations.
Set `relatorioArquivo: "shortlist.json"` alongside `resultadoArquivo: "resultado.txt"` in the local job configuration.
On finish, the worker uploads the structured report together with the summary. PHP validates reference IDs, TikTok
URLs, metric types, timestamps and text limits, then saves the normalized report atomically with task completion.
The complete source JSON stays on the PC; the review fields and decisions live in KingHost's private SQLite store.

### The result Bruno can actually use

Hoje, under Suas tarefas, shows **Revisar N ideias**, opening `/painel/admin/revisar/<task-id>`. Each reference shows a clickable
**Abrir referência** link, metrics and collection time, publication date when available, and its adaptation proposal.
**Aprovar ideia** selects it for planning; **Descartar** excludes it; **Desfazer decisão** returns it to pending.
Decisions persist on the server after reload and are available through the admin API. A repeated identical decision
has the same effect. Nothing is written to Notion or published. Client post approval remains a separate action.

Worker state **Feito** means the report was delivered, not that Bruno approved its ideas. A dedicated single-task GET
keeps the review URL usable even after the task leaves the last twenty completed tasks. Old text-only completed
tasks do not gain structured data automatically: submit a new task with `relatorioArquivo` after deployment.

Implementation and browser tests are local until the explicitly authorized deployment. A mock preview uses Teste,
not real client data. The n8n integration credentials and endpoints are still future work.

## How other people do it (research of 2026-12-28)

Read: the automatic transcripts of the videos below, plus the pages linked. Creators' results are their own claims.

**The pipeline is nearly the same everywhere**

| Step | What they do | Seen in |
|---|---|---|
| 1. List | A hand-picked list of creators per niche. One uses 19 for one account and 91 for another | [Faschang](https://www.youtube.com/watch?v=ePO5EwlQwqs), [Melnikov](https://www.youtube.com/watch?v=JhtbnZUU_8E) |
| 2. Collect | An outside scraper reads each creator's last 15–30 days or last 40 Reels, without a login. Mostly Apify | the same, [Cooperson](https://www.youtube.com/watch?v=Cz188XkMefQ), [Dhiraj S](https://www.youtube.com/watch?v=XNBSqoIJX5U) |
| 3. Outlier | Views ÷ that creator's own median. Faschang keeps 5x, or 3x with 50k+ views; others keep the top 2–3 per creator | Faschang, Cooperson |
| 4. Watch | Only for the winners: download, a few frames + transcript, and the AI says why it worked | Faschang, Cooperson (FFmpeg + Whisper on his computer), Melnikov (Gemini) |
| 5. Pick | A person says yes / no on a list | Faschang |
| 6. Write | Three hooks and a script per idea, for the brand | Faschang, Melnikov |
| 7. Test | The three hooks go out as trial Reels; the best one stays | Faschang |

**How teams with people do it.** Duolingo's former social lead goes through the week every Monday, plans two weeks ahead at most, drops the plan
when something bigger appears, and calls the comment section "your social brief" ([interview](https://www.youtube.com/watch?v=jnORCh1HiGE)).
Agency guides (advice, not evidence) ask the scout for three things per find: the link, why it is spreading, and the brand's version. They call a
format reusable after seeing it 5–10 times from different creators ([HireOverseas](https://www.hireoverseas.com/playbooks/how-to-market-with-meme-accounts)).

**What this panel already has:** steps 3, 5 and 6, transcripts, Bruno's taste, and the no-copy check. **What is missing, in order of value:**

1. **TikTok creators (steps 1 and 2).** Free, no login, no account: `yt-dlp`, already on the PC. Test of 2026-12-28: 5 of 5 creators answered, 30
   videos each, in under 10 s, with views and shares; 34 of the 150 had 5x the creator's median or more. One test: it failed on a creator on 2026-12-24.
2. **Instagram, later.** Paid services are out (Bruno, 2026-12-28: "100% free"). The free way is Meta's own Business Discovery, through the app the
   panel already has: Reels views, likes, comments and link of other Business / Creator accounts. Not tested. The token needs two more permissions
   (`instagram_manage_insights`, `pages_read_engagement`). No automatic reading with a logged-in client account: those accounts publish the posts.
3. **Watching (step 4).** Today only speech is read, so a joke made with the picture is skipped. Frames of the 10–15 best only, deleted afterwards.
4. **Repeated formats.** Group the readings by how the joke works: the same one in 5+ creators within 14 days = "formato em alta".
5. **Learning.** Bring the result of each published meme back to its reference, so what works for the brand weighs more.

## Evidence and selection rules

1. The collector verifies that the returned video ID matches the requested one. Metrics come from TikTok through
   yt-dlp, with collection time. Search snippets and third-party counters are discovery aids only.
2. Missing metrics remain null. Candidates with missing views are excluded from ranking; failures are counted.
   Fewer than ten valid candidates produces a smaller, explicitly counted shortlist. No valid candidates fails
   the step, so the queue can retry or show Travou rather than a false success.
3. Rank by absolute views among the supplied references. Keep other metrics for review. This is not a claim of
   virality, recent growth, retention, conversion, or the ten best videos on the whole platform.
4. Show publication dates when available. An old high-view reference is an archive reference, not a current trend.
   A future ranking version can add a date window and baseline comparison; version its criteria explicitly.
5. The default routine does not watch video, listen to audio, or assess execution quality. The idea and adaptation
   are proposals based on the research context, never a verified description of the footage. Detailed 25 FPS and
   audio analysis remains optional. Bruno must review the actual reference before selecting it for production.
6. Selection does not approve a client post, publish media, schedule recording, or send a WhatsApp message.
   Those transitions belong to the approved later workflow in step 6.11.

## Failure, restart and duplicate prevention

The queue owns lease, heartbeat, execution number, checkpoints, three attempts, Travou and Retomar. A long worker
step extends its lease every minute. All reports carry both `tentativa` and `execucao`; an old run receives 409.
The collector uses bounded network calls and no rapid retries. A failed reference is recorded independently.
Metadata saved less than 24 hours ago is reused when the same task resumes; its original collection time is kept.
Results are replaced atomically. The worker saves a step marker only after the command succeeds, then reports
the checkpoint. Retomar reuses the saved steps rather than redoing them. To collect another week's fresh metrics,
create a new task, not Retomar on a finished report.

The local `npm.cmd run test:worker` harness checks actual process termination, lost checkpoints, three expired
attempts, Travou → Retomar, stale reports and concurrent queue claims. Collector checks cover ranking, missing
metrics, wrong video IDs, partial failure, duplicate inputs, bounded panel output and cached restart.
These checks do not replace the three-day production pilot or Bruno's sign-off.

## n8n workflow design — planned, not implemented

n8n should orchestrate the same routine and contracts rather than reimplement the queue. Follow
[N8N.md](N8N.md) for ownership and credentials. `api/integracao.php` is still planned; do not wire an HTTP Request
node to that path until its implementation and tests exist. The current worker key cannot create admin tasks.

Use two workflows so a long PC job does not hold an n8n execution or a queue lease while waiting for a person:

| Workflow | Nodes / responsibilities |
|---|---|
| Research request | Manual Trigger initially → validate brand/theme/week → candidate discovery adapter → normalize and deduplicate URLs → review inputs → create task through future integration API → store returned task ID → end |
| Completion and review | Verified completion event or bounded status poll → read report → validate schema and collection dates → present candidates to Bruno → wait for explicit selection → hand selected ideas to the future 6.11 draft workflow |

Start manually with Teste. A Schedule Trigger may be added only when weekly operation is authorized. Define the
schedule's timezone as America/Sao_Paulo. A useful request key is `memes:<brand-id>:<ISO-week>:v1`; the future task
creation endpoint must enforce that key transactionally. A repeated n8n execution should receive the same task ID.
That idempotent task-creation API does not exist today; the current admin `tarefa` action is not an equivalent.

Candidate discovery is a replaceable adapter: initially approved links; later a researched search API or provider
with documented access, cost and coverage. Its output is the same candidate schema. Do not assume that a TikTok
search API or account access is available. If discovery needs human attention, stop in review, not a success node.

Prefer leaving execution on the PC worker. n8n on the PC also stops when it is off; n8n Cloud cannot access local
Python or files directly. A future remote worker needs a separate authenticated dispatch mechanism and artifact
storage. Never put local paths into a cloud HTTP node and assume they are reachable. The admin review API exposes
the normalized report to Bruno's session; n8n needs its own scoped integration API to read it. Never reuse the admin
cookie or token in a workflow. Raw source JSON still stays on the PC.

For retry handling, classify errors first: invalid input/authentication → stop for correction; transient server or
rate-limit errors → bounded retry with delay; stale execution 409 → stop that run; queue unavailable → leave the
task for the next scheduled worker run. Only one component should own long job retries: the panel queue. n8n must
not create a new task on each network retry. Do not put a Wait node inside an active PC-worker lease.

n8n documents [Retry On Fail and batching with Loop Over Items / Wait](https://docs.n8n.io/integrations/builtin/handle-rate-limits/).
For longer delays, route explicitly through Wait and honor the provider's Retry-After header; do not assume the
HTTP Request node handles it automatically. An error workflow should record task ID, stage and safe error details;
notification channels need their own authorization. Keep credentials in n8n's credential store and private files.
Exported workflows contain Teste and credential references only.

Before enabling n8n, test repeated create requests, duplicate completion events, lost network replies, stale
execution reports, PC off/on, a deleted reference, rate limiting, partial results and explicit human rejection.
Only a reviewed selection may become a draft; client approval and publication remain separate guarded actions.
