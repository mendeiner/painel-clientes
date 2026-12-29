# Painel de Clientes — rules for every session

- `ROADMAP.md` is the single source of truth. Read its Status board before doing anything.
- Work only on the first step that is not ✅. Never start a step while the previous one has an unchecked
  "Done when" box, empty Evidence, or (for 🔒 steps) no `OK Bruno — <date>` line.
- When a step finishes, fill in its Evidence with what was actually checked and the results, update the
  Status board, and stop to report. Don't roll into the next step in the same breath.
- Any change to the plan goes in the Decision log, with the date and the reason.
- Always ask Bruno first, every time, before: FTP uploads/deletes on KingHost, creating or pushing to GitHub,
  writing to Notion pages with real client data, or editing `G:\Bruno\CLAUDE\portfolio-v3`.
- Secrets (Notion token, FTP password, HMAC key) live only in gitignored files. Never in chat, the repo or docs.
- UI text in PT-BR. Brand: navy #01224D, paper #FFFEFE, signal #FE214D. Font: **Montserrat only** (logo = "bruno / edita" in
  Montserrat Black, lowercase, round red dot). No Anton or Trykker in the panel (Bruno, 2026-12-08).
- The GitHub repo is PUBLIC. Never commit real client data (names, addresses, phones, tokens, PINs).
  Fixtures and docs use "Teste" / "Teste B" only. Run `tools/prepush_check.py` before every push.
- Before any design work (posts, stories, covers, notices), read `private/design/README.md` and follow it. New verdicts from Bruno go there.
