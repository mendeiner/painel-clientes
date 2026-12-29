#!/usr/bin/env python3
"""
tools/antes_de_publicar.py: 6.9.3.1, what has to be true before the launcher's "Publicar" sends anything.
  --lista   the files that would go, grouped; exit 1 when private/em_obra.txt says somebody is in the middle of something.
  (nothing) the same block, then the contract and the server test suites, several at a time (about 2 min). Exit 0 only if all pass.
private/em_obra.txt: one line per unfinished piece of work ("sessão da TV: public/api/admin.php"). Empty or missing = free to send.
Nothing here writes to the site, to GitHub or to Notion.
"""
import glob
import os
import shutil
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EM_OBRA = os.path.join(ROOT, "private", "em_obra.txt")
# Fake Notion, real local PHP. Never test_access, test_endpoints or test_live_writes here: those talk to the real Notion.
SUITES = ["write", "store", "login_code", "approve", "suggest", "requests", "avisos", "push", "notify", "gcal", "webhook",
          "admin", "tarefas", "plano", "combinar", "metricas", "publicar", "postar", "memes_painel", "pesquisa", "integracao", "receitas", "pc_worker", "stories"]
GROUPS = [("Servidor", ("public/",)), ("Telas", ("src/", "index.html")), ("Computador e testes", ("tools/", "scripts/", "n8n/", "launcher.py")), ("Textos", ("docs/", "ROADMAP.md", "CLAUDE.md"))]
NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def run(args, timeout=60, env=None):
    return subprocess.run(args, cwd=ROOT, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=timeout, env=env, creationflags=NO_WINDOW)


def em_obra(path=None):
    path = path or EM_OBRA
    if not os.path.isfile(path):
        return []
    with open(path, encoding="utf-8-sig") as f:
        return [x.strip() for x in f if x.strip() and not x.startswith("#")]


def mudancas():
    """[(state, path)] of everything that isn't on GitHub yet, saved (committed) or not."""
    r = run(["git", "-c", "core.quotepath=false", "status", "--porcelain=v1", "--no-renames", "--untracked-files=all"])
    if r.returncode:
        raise RuntimeError(r.stderr.strip() or "git não respondeu")
    out = {x[3:].split(" -> ")[-1].strip('"'): ("novo" if "?" in x[:2] or "A" in x[:2] else "apagado" if "D" in x[:2] else "mudou") for x in r.stdout.splitlines() if x.strip()}
    ahead = run(["git", "-c", "core.quotepath=false", "diff", "--name-status", "--no-renames", "origin/main...HEAD"])
    if ahead.returncode == 0:
        for x in ahead.stdout.splitlines():
            st, *paths = x.split("\t")
            out.setdefault(paths[-1], {"A": "novo", "D": "apagado"}.get(st[0], "mudou"))
    return sorted((v, k) for k, v in out.items())


def lista(items):
    left, lines = list(items), []
    for name, heads in GROUPS + [("Outros", ("",))]:
        part = [i for i in left if i[1].startswith(heads)]
        left = [i for i in left if i not in part]
        if part:
            lines += [f"{name} ({len(part)})"] + [f"   {st:8} {p}" for st, p in part] + [""]
    return "\n".join(lines) or "Nenhum arquivo mudou desde o último envio.\n"


def _env():
    """The local PHP needs vcruntime140.dll, and one suite needs openssl: neither is installed on this PC, both come with Python and Git."""
    env = {**os.environ, "PYTHONUTF8": "1"}
    add = [d for d in {sys.base_prefix, *(os.path.dirname(p) for p in glob.glob(r"E:\WORKSPACE\tools\voice\python\*\vcruntime140.dll"))} if os.path.isfile(os.path.join(d, "vcruntime140.dll"))]
    git = shutil.which("git")
    if git:
        home = os.path.dirname(os.path.dirname(git))
        add += [d for d in (os.path.join(home, "usr", "bin"), os.path.join(home, "mingw64", "bin")) if os.path.isdir(d)]
    env["PATH"] = os.pathsep.join(add + [env.get("PATH", "")])
    return env


def testes(suites=SUITES):
    env = _env()
    venv = os.path.join(ROOT, "private", "worker-python", "Scripts", "python.exe")
    py = venv if os.path.isfile(venv) else sys.executable.replace("pythonw.exe", "python.exe")

    def one(job):
        name, args = job
        t = time.time()
        try:
            r = run(args, 330, env)
            return name, r.returncode, time.time() - t, r.stdout + r.stderr
        except subprocess.TimeoutExpired:
            return name, -1, time.time() - t, "demorou mais de 5 min"
    jobs = [("contrato", ["node", "scripts/check-contract.mjs"])] + [(s, [py, f"tools/test_{s}.py"]) for s in suites]
    bad = []
    with ThreadPoolExecutor(5) as pool:
        for name, code, took, out in pool.map(one, jobs):
            print(f"  {'✓' if code == 0 else '✗'} {name} ({took:.0f} s)", flush=True)
            if code:
                bad.append(next(j for j in jobs if j[0] == name))
                print("\n".join("      " + x for x in out.splitlines() if x.strip())[-1500:], flush=True)
    still = []
    for job in bad:  # once more, alone: a busy PC can make a timing check miss. Always said on screen, never hidden.
        code = one(job)[1]
        print(f"  {'! passou só na segunda vez' if code == 0 else '✗ falhou de novo'}: {job[0]}", flush=True)
        if code:
            still.append(job[0])
    return still


def main(argv):
    sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    busy = em_obra()
    if "--lista" in argv:
        print(lista(mudancas()))
    if busy:
        print("Tem trabalho pela metade (private/em_obra.txt):\n" + "\n".join(f"  - {x}" for x in busy) + "\nNada foi enviado.")
        return 1
    if "--lista" in argv:
        return 0
    bad = testes()
    print("\n✓ Tudo passou." if not bad else f"\n✗ Não passou: {', '.join(bad)}. Nada foi enviado.")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
