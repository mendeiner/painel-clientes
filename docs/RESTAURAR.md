# Putting the panel's database back

The panel keeps its own data (tasks, plan, approvals, answers, ideas, publish log) in one file on KingHost: `data/painel.sqlite`.
This PC gets a copy every day in `private/backup/painel/painel-AAAA-MM-DD-HHMM.sqlite` (gitignored: it is real data).
Clients, posts and recordings live in Notion and are not in this file.

**Every step on the server needs Bruno's OK first.**

1. **Test the copy here:** `python tools/testar_restauracao.py` (newest copy) or with a file. It has to end with "A cópia volta inteira".
2. **Pause publishing** in the admin (Pausar) for each brand. If the panel doesn't open, stop the job at cron-job.org instead.
3. **Keep what is on the server now**, even if damaged: download `data/painel.sqlite` and any `data/painel.sqlite-journal` to `private/backup/`.
4. **Send the copy** under another name in the same folder (`painel.nova.sqlite`), check that the size is the same as here, then rename: the
   current one to `painel.ruim.sqlite`, the new one to `painel.sqlite`. If a `painel.sqlite-journal` exists, rename it too: it belongs to the old file.
5. **Open Admin → Tarefas and Planejamento** and compare the counts with step 1.
6. **Before turning publishing back on:** whatever was published after the copy was made is missing from its publish log. For each post
   between the copy's time and now, check Instagram and set Status = Publicado in Notion. Otherwise the panel could try to publish it again.
7. Turn publishing back on. Client answers given after the copy are lost: approvals can be read in Notion (Aprovação, Comentário do cliente).

Notes:
- The copy is at most one day old. The worker takes it (`tools/metricas_copia.py`); after a failure it waits 6 h.
- Steps 2 to 7 have never been done on the real server. Step 1 was done on 2026-12-24.
