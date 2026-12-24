"""6.9.1.2: proves that the daily copy of the panel's database can be put back.

    python tools/testar_restauracao.py            # newest copy in private/backup/painel/
    python tools/testar_restauracao.py <file>

Opens a local panel in a temp folder (real PHP, fake Notion, no internet), puts the copy in the place of its database and compares, table by
table, what is in the copy with what the panel holds after answering its admin pages. The copy itself is only read. Prints counts, never content.
The real restore is in docs/RESTAURAR.md. PHP must be on PATH, as in the other server tests.
"""
import json
import shutil
import sqlite3
import sys
from contextlib import closing
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
import harness3 as H  # noqa: E402

TOKEN, PIN = "AdminTesteToken0123456789abcdefghijklmnopq", "4321"


def tabelas(path, colunas=None):
    """{table: (its columns, its rows)}. `colunas` limits the rows to the columns the copy has: a newer panel may add some."""
    with closing(sqlite3.connect(f"file:{Path(path).as_posix()}?mode=ro", uri=True)) as db:
        assert db.execute("PRAGMA quick_check").fetchone()[0] == "ok", "arquivo com defeito"
        nomes = [r[0] for r in db.execute("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")]
        out = {}
        for t in nomes:
            existem = [r[1] for r in db.execute(f'PRAGMA table_info("{t}")')]
            usar = colunas.get(t, existem) if colunas else existem
            faltam = set(usar) - set(existem)
            linhas = [] if faltam else sorted(map(repr, db.execute(f"SELECT {', '.join(chr(34) + c + chr(34) for c in usar)} FROM \"{t}\"")))
            out[t] = (existem, linhas)
        return out


def main():
    copias = sorted((HERE.parent / "private" / "backup" / "painel").glob("painel-*.sqlite"))
    origem = Path(sys.argv[1]) if len(sys.argv) > 1 else copias[-1] if copias else None
    if origem is None or not origem.is_file():
        raise SystemExit("✗ Nenhuma cópia para testar.")
    antes = tabelas(origem)
    env = H.Env({"admin": {"token": TOKEN, "pin": PIN}})
    falhas = 0
    try:
        banco = Path(env.data("painel.sqlite"))
        banco.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(origem, banco)
        _, _, h = env.req("POST", "admin.php", {"action": "login", "token": TOKEN, "pin": PIN}, headers=env.BOA)
        cookie = (h.get("Set-Cookie") or "").split(";")[0]
        paginas = {}
        for view in ("tarefas", "planejamento", "fluxos"):
            status, corpo, _ = env.req("GET", f"admin.php?view={view}", cookie=cookie)
            paginas[view] = corpo
            falhas += status != 200
            print(f"  {'✓' if status == 200 else '✗'} página {view}: {status}")
        depois = tabelas(banco, {t: c for t, (c, _) in antes.items()})
        for t, (colunas, linhas) in antes.items():
            novas = len(depois[t][0]) - len(colunas) if t in depois else 0
            igual = t in depois and depois[t][1] == linhas
            falhas += not igual
            print(f"  {'✓' if igual else '✗'} {t}: {len(linhas)} na cópia, {len(depois[t][1]) if t in depois else 0} no painel" + (f" ({novas} coluna(s) nova(s) da versão atual)" if novas else ""))
        no_painel = sum((paginas["tarefas"] or {}).get("count", {}).values()) if isinstance(paginas["tarefas"], dict) else -1
        total = len(antes["tarefas"][1]) if "tarefas" in antes else 0
        certo = no_painel == total
        falhas += not certo
        print(f"  {'✓' if certo else '✗'} a tela de Tarefas mostra {no_painel} de {total}")
    finally:
        env.close()
    print(json.dumps({"copia": origem.name, "tabelas": len(antes)}, ensure_ascii=False))
    print("✓ A cópia volta inteira." if not falhas else f"✗ {falhas} diferença(s).")
    return 1 if falhas else 0


if __name__ == "__main__":
    sys.exit(main())
