"""Copies of KingHost's two stores to this PC, taken by tools/pc_worker.py at the end of a run.

- 6.9: metricas.sqlite once a week, in private/backup/metricas/.
- 6.9.1.1: painel.sqlite (drafts, approvals, dates, tasks) once a day, in private/backup/painel/.

Each copy is a new dated file and is only kept after SQLite says it is whole and has its tables. Old copies are never
deleted or changed. A failure waits TRY_AGAIN and never disturbs the worker's tasks nor the other copy.
"""
import os
import sqlite3
import time
from contextlib import closing

WEEK = 7 * 86400
DAY = 86400
TRY_AGAIN = 6 * 3600


def whole(path, tables):
    """True when the file is a complete SQLite database that has these tables."""
    # quick_check can accept a file whose last page was cut, so the size must match what the header says (page size x pages)
    head = path.read_bytes()[:32]
    if head[:16] != b"SQLite format 3\0":
        return False
    page = int.from_bytes(head[16:18], "big")
    if path.stat().st_size != (65536 if page == 1 else page) * int.from_bytes(head[28:32], "big"):
        return False
    try:
        with closing(sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True)) as db:
            found = {row[0] for row in db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}
            return db.execute("PRAGMA quick_check").fetchone()[0] == "ok" and found.issuperset(tables)
    except sqlite3.Error:
        return False


def due(folder, now, name, every):
    copies = [p.stat().st_mtime for p in folder.glob(f"{name}-*.sqlite")]
    if copies and now - max(copies) < every:
        return False
    tried = folder / "ultima-tentativa"
    return not tried.exists() or now - tried.stat().st_mtime >= TRY_AGAIN


def copy_metrics(download, folder, now=None):
    return copy_store(download, folder, now, "metricas", "das métricas", WEEK, {"pecas"})


def copy_panel(download, folder, now=None):
    # The other tables (plano, tarefas, datas…) are created on first use, so a new panel may not have them yet.
    return copy_store(download, folder, now, "painel", "do painel", DAY, {"approvals", "pauses", "changed"})


def copy_store(download, folder, now, name, label, every, tables):
    """download() → the file's bytes. Returns a line for the log, or None when there is nothing to do."""
    now = time.time() if now is None else now
    if not due(folder, now, name, every):
        return None
    folder.mkdir(parents=True, exist_ok=True)
    tried = folder / "ultima-tentativa"
    tried.touch()
    os.utime(tried, (now, now))
    part = folder / f"{name}.parte"
    part.write_bytes(download())
    if not whole(part, tables):
        part.unlink()
        return f"Cópia {label}: o arquivo chegou incompleto. Nova tentativa em 6 h."
    target = folder / f"{name}-{time.strftime('%Y-%m-%d-%H%M', time.localtime(now))}.sqlite"
    os.replace(part, target)
    os.utime(target, (now, now))
    return f"Cópia {label} guardada: {target.name}"
