"""6.9: weekly copy of KingHost's metrics (metricas.sqlite) to this PC, taken by tools/pc_worker.py at the end of a run.

Each copy is a new dated file in private/backup/metricas/ and is only kept after SQLite says it is whole. Old copies are
never deleted or changed. A failure waits TRY_AGAIN and never disturbs the worker's tasks.
"""
import os
import sqlite3
import time
from contextlib import closing

EVERY = 7 * 86400
TRY_AGAIN = 6 * 3600


def whole(path):
    """True when the file is a complete metrics store."""
    try:
        with closing(sqlite3.connect(f"{path.resolve().as_uri()}?mode=ro", uri=True)) as db:
            return db.execute("PRAGMA quick_check").fetchone()[0] == "ok" and db.execute("SELECT COUNT(*) FROM pecas").fetchone()[0] >= 0
    except sqlite3.Error:
        return False


def due(folder, now):
    copies = [p.stat().st_mtime for p in folder.glob("metricas-*.sqlite")]
    if copies and now - max(copies) < EVERY:
        return False
    tried = folder / "ultima-tentativa"
    return not tried.exists() or now - tried.stat().st_mtime >= TRY_AGAIN


def copy_metrics(download, folder, now=None):
    """download() → the file's bytes. Returns a line for the log, or None when there is nothing to do."""
    now = time.time() if now is None else now
    if not due(folder, now):
        return None
    folder.mkdir(parents=True, exist_ok=True)
    tried = folder / "ultima-tentativa"
    tried.touch()
    os.utime(tried, (now, now))
    part = folder / "metricas.parte"
    part.write_bytes(download())
    if not whole(part):
        part.unlink()
        return "Cópia das métricas: o arquivo chegou incompleto. Nova tentativa em 6 h."
    target = folder / f"metricas-{time.strftime('%Y-%m-%d-%H%M', time.localtime(now))}.sqlite"
    os.replace(part, target)
    os.utime(target, (now, now))
    return f"Cópia das métricas guardada: {target.name}"
