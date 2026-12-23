# Instructions for coding agents

Read `CLAUDE.md`, then the Status board and relevant step in `ROADMAP.md` before changing code.
Claude's project rules apply to Codex too, including step gates, evidence, client data handling and
approval before outward actions. Verify historical handoffs against the current files and live state.

For step 6.7, run `npm.cmd run test:worker` on Windows after worker or queue changes. This reuses
`tools/harness3.py`, fake Notion and the real local PHP/SQLite queue. It checks actual worker process
termination, recovery and queue regressions without accessing production. Python must be available in
`private/worker-python`, with portable PHP in `tools/php`.

Local checks do not replace the first routine's three-day production pilot or Bruno's sign-off.
Keep step 6.7 open until both are evidenced in `ROADMAP.md`.
