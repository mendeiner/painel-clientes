# painel-clientes

Client panel (installable web app) for a video production studio: clients see their weekly content
calendar, posts and on-site recording sessions. Content is managed in Notion; a small PHP API on shared
hosting reads it and serves each client only their own items.

- Frontend: React 19 + Vite + Tailwind, served at `/painel/`
- API: PHP 8.2 (`public/api/`), Notion API `2026-12-01`
- Plan and status: [ROADMAP.md](ROADMAP.md) · Notion setup: [docs/NOTION_SETUP.md](docs/NOTION_SETUP.md)

## Local development

```
npm install
npm run dev          # PHP API (port 8797) + Vite → http://localhost:5173/painel/
```

Requires `private/secrets.json` (see `private/secrets.example.json`) and portable PHP in `tools/php/`.
Secrets and client data never go in this repository; `tools/prepush_check.py` blocks any push that contains them.

Run `npm run test:worker` on Windows to check the PC worker and PHP task queue using the existing
`private/worker-python` environment and portable PHP. The harness uses temporary data and fake Notion;
it does not contact production. It covers lost connections, three terminated worker processes,
lease expiration, Travou and Retomar, plus queue concurrency and stale execution reports.
It also checks the metadata-only meme collector. See [docs/MEME_RESEARCH.md](docs/MEME_RESEARCH.md)
for the pilot contract, review rules and later n8n workflow.
