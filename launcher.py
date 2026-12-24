#!/usr/bin/env python3
"""
Painel de Clientes — Launcher
Click-to-run app for git (save to GitHub), checks, and the local preview.
Adapted from portfolio-v3/launcher.py. Open it with "Painel Launcher.bat".

Safety: "Enviar ao GitHub" ALWAYS runs tools/prepush_check.py first and refuses to push
if it finds a secret, a client token or a client name (the repo is PUBLIC).
Deploy to KingHost (step 1.9): tools/deploy_ftp.py; the FTP password is typed here and passed only to that
process (never saved). "Publicar" = list of files + question -> tests (tools/antes_de_publicar.py) -> GitHub (same as "Salvar e enviar") -> build -> photo
of the portfolio -> deploy -> check the live site. Work marked as unfinished in private/em_obra.txt stops both sends.
"""
import os
import queue
import shutil
import subprocess
import sys
import threading
import tkinter as tk
import webbrowser
from tkinter import messagebox, scrolledtext

if sys.platform == "win32":  # sharp text and correct sizes on scaled displays
    try:
        import ctypes
        ctypes.windll.shcore.SetProcessDpiAwareness(1)
    except Exception:  # noqa: BLE001
        pass

WORK_DIR = os.path.dirname(os.path.abspath(__file__))
PY = sys.executable.replace("pythonw.exe", "python.exe")
NPM = "npm.cmd" if sys.platform == "win32" else "npm"

# Portable tools (new PC): used only when the program is not already on the PATH. The scan and git's hooks inherit it.
for _prog, _dir in (("git", r"E:\apps\git\cmd"), ("node", r"E:\apps\node")):
    if not shutil.which(_prog) and os.path.isdir(_dir):
        os.environ["PATH"] = _dir + os.pathsep + os.environ.get("PATH", "")

BG, CARD, INPUT = "#01224D", "#0B2F5E", "#123A6E"
FG, MUTED = "#FFFEFE", "#9FB0C8"
SIGNAL, GREEN, YELLOW = "#FE214D", "#6FD49A", "#F9E2AF"
FONT = ("Segoe UI", 11) if sys.platform == "win32" else ("Helvetica Neue", 13)
MONO = ("Consolas", 10) if sys.platform == "win32" else ("Menlo", 11)


class App(tk.Tk):
    def __init__(self):
        super().__init__()
        self.title("Painel de Clientes — Launcher")
        self.configure(bg=BG, padx=14, pady=14)
        self.geometry("760x820")
        self.minsize(700, 700)
        self._busy = False
        self._dev = None
        self._buttons = []
        self._q = queue.Queue()  # worker threads never touch Tk directly; the UI polls this
        self._build()
        self.after(50, self._poll)
        self.protocol("WM_DELETE_WINDOW", self._on_close)
        self.after(200, self._status)

    # ── UI ───────────────────────────────────────────────────────────────
    def _build(self):
        tk.Label(self, text="brunoedita. painel", font=(FONT[0], 18, "bold"), bg=BG, fg=FG).pack()
        tk.Label(self, text="Launcher", font=FONT, bg=BG, fg=SIGNAL).pack(pady=(0, 10))

        git = self._card(" 1 · Salvar no GitHub ")
        self._step(git, "Ver mudanças", "Lista o que mudou desde o último envio")
        self._step(git, "Salvar e enviar", "Verifica segurança → salva (commit) → envia (push)")
        row = tk.Frame(git, bg=CARD); row.pack(fill="x", pady=(10, 4))
        tk.Label(row, text="Descrição:", font=FONT, bg=CARD, fg=FG).pack(side="left")
        self.msg = tk.Entry(row, font=MONO, bg=INPUT, fg=FG, insertbackground=FG, relief="flat", bd=5)
        self.msg.pack(side="left", fill="x", expand=True, padx=(8, 0))
        self.msg.insert(0, "atualiza painel")
        btns = tk.Frame(git, bg=CARD); btns.pack(fill="x", pady=(8, 0))
        self._btn(btns, "Ver mudanças", self._git_status, YELLOW).pack(side="left", padx=(0, 6))
        self._btn(btns, "Só verificar segurança", self._check, YELLOW).pack(side="left", padx=(0, 6))
        self._btn(btns, "▶  Salvar e enviar", self._save_push, GREEN).pack(side="right")

        chk = self._card(" 2 · Conferências ")
        b2 = tk.Frame(chk, bg=CARD); b2.pack(fill="x")
        self._btn(b2, "Conferir Notion", self._notion, YELLOW).pack(side="left", padx=(0, 6))
        self._btn(b2, "Gerar acesso (cliente novo)", self._acesso, YELLOW).pack(side="left", padx=(0, 6))

        dev = self._card(" 3 · Ver o painel no PC ")
        b3 = tk.Frame(dev, bg=CARD); b3.pack(fill="x")
        self.b_dev = self._btn(b3, "▶  Abrir painel local", self._dev_start, GREEN)
        self.b_dev.pack(side="left", padx=(0, 6))
        self.b_stop = self._btn(b3, "■  Parar", self._dev_stop, SIGNAL)
        self.b_stop.pack(side="left")
        self.b_stop.config(state="disabled")

        dep = self._card(" 4 · Publicar no site (KingHost) ")
        self._step(dep, "Simular", "Build e lista o que seria enviado/apagado (não grava nada)")
        self._step(dep, "Publicar", "Mostra a lista → testa → salva no GitHub → envia o site → confere")
        row4 = tk.Frame(dep, bg=CARD); row4.pack(fill="x", pady=(10, 4))
        tk.Label(row4, text="Senha do FTP:", font=FONT, bg=CARD, fg=FG).pack(side="left")
        self.pw = tk.Entry(row4, show="•", font=MONO, bg=INPUT, fg=FG, insertbackground=FG, relief="flat", bd=5, width=22)
        self.pw.pack(side="left", padx=(8, 0))
        b4 = tk.Frame(dep, bg=CARD); b4.pack(fill="x", pady=(8, 0))
        self._btn(b4, "Simular", self._deploy_sim, YELLOW).pack(side="left", padx=(0, 6))
        self._btn(b4, "Conferir site", self._live, YELLOW).pack(side="left", padx=(0, 6))
        self._btn(b4, "Enviar segredos", self._secrets, YELLOW).pack(side="left", padx=(0, 6))
        self._btn(b4, "▶  Publicar", self._deploy, GREEN).pack(side="right")

        out = tk.LabelFrame(self, text=" Saída ", font=FONT, bg=BG, fg=MUTED, bd=0)
        out.pack(fill="both", expand=True, pady=(8, 0))
        self.out = scrolledtext.ScrolledText(out, font=MONO, bg="#00152F", fg=FG, relief="flat",
                                             state="disabled", height=14)
        self.out.pack(fill="both", expand=True)
        for tag, color in (("cmd", YELLOW), ("ok", GREEN), ("err", SIGNAL)):
            self.out.tag_config(tag, foreground=color)

    def _card(self, title):
        f = tk.LabelFrame(self, text=title, font=FONT, bg=CARD, fg=FG, bd=0, padx=12, pady=10)
        f.pack(fill="x", pady=(0, 10))
        return f

    def _step(self, parent, name, desc):
        r = tk.Frame(parent, bg=CARD); r.pack(fill="x")
        tk.Label(r, text=f"  {name}", font=(FONT[0], FONT[1], "bold"), bg=CARD, fg=YELLOW,
                 width=16, anchor="w").pack(side="left")
        tk.Label(r, text=f"— {desc}", font=FONT, bg=CARD, fg=FG).pack(side="left")

    def _btn(self, parent, text, cmd, color):
        b = tk.Button(parent, text=text, command=cmd, font=FONT, bg=color, fg="#01224D",
                      relief="flat", padx=10, pady=5, cursor="hand2", activebackground=color)
        self._buttons.append(b)
        return b

    # ── helpers ──────────────────────────────────────────────────────────
    def _write(self, text, tag=None):
        self._q.put(("write", text, tag))

    def _poll(self):
        try:
            while True:
                kind, *rest = self._q.get_nowait()
                if kind == "write":
                    text, tag = rest
                    self.out.config(state="normal")
                    self.out.insert(tk.END, text, tag) if tag else self.out.insert(tk.END, text)
                    self.out.see(tk.END)
                    self.out.config(state="disabled")
                elif kind == "enable":
                    self._enable()
        except queue.Empty:
            pass
        self.after(50, self._poll)

    def _exec(self, args, label=None, env=None, want_code=False):
        """Runs a command, streaming its output. Returns True/False, or the exit code when want_code."""
        self._write(f"\n$ {label or ' '.join(args)}\n", "cmd")
        try:
            p = subprocess.Popen(args, cwd=WORK_DIR, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                 text=True, encoding="utf-8", errors="replace", env=env,
                                 creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            for line in p.stdout:
                self._write(line)
            p.wait()
            self._write("✓ ok\n" if p.returncode == 0 else f"✗ falhou (código {p.returncode})\n",
                        "ok" if p.returncode == 0 else "err")
            return p.returncode if want_code else p.returncode == 0
        except Exception as e:  # noqa: BLE001
            self._write(f"Erro: {e}\n", "err")
            return -1 if want_code else False

    def _out(self, *args):
        """The output of a short command ('' when it fails)."""
        try:
            r = subprocess.run(args, cwd=WORK_DIR, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=60,
                               creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
            return r.stdout.strip() if r.returncode == 0 else ""
        except (OSError, subprocess.TimeoutExpired):
            return ""

    def _thread(self, fn):
        if self._busy:
            messagebox.showwarning("Aguarde", "Já tem um comando rodando.")
            return
        self._busy = True
        for b in self._buttons:
            if b not in (self.b_stop,):
                b.config(state="disabled")

        def wrap():
            try:
                fn()
            finally:
                self._busy = False
                self._q.put(("enable",))
        threading.Thread(target=wrap, daemon=True).start()

    def _enable(self):
        for b in self._buttons:
            if b is self.b_stop:
                continue
            if b is self.b_dev and self._dev:
                continue
            b.config(state="normal")

    # ── actions ──────────────────────────────────────────────────────────
    def _status(self):
        self._thread(lambda: self._exec(["git", "status", "--short", "--branch"], "git status"))

    def _git_status(self):
        self._status()

    def _check(self):
        self._thread(lambda: self._exec([PY, "tools/prepush_check.py"], "verificação de segurança"))

    def _ask(self, title, first):
        """6.9.3.1 The files that would go, and a yes or no. False too when somebody's work is marked as unfinished."""
        r = subprocess.run([PY, "tools/antes_de_publicar.py", "--lista"], cwd=WORK_DIR, capture_output=True, text=True, encoding="utf-8",
                           errors="replace", env={**os.environ, "PYTHONUTF8": "1"}, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        blocked = r.returncode != 0
        w = tk.Toplevel(self, bg=BG, padx=14, pady=14)
        w.title(title)
        w.geometry("720x620")
        w.transient(self)
        tk.Label(w, text="Não dá para enviar agora" if blocked else first, font=FONT, bg=BG, fg=SIGNAL if blocked else FG, justify="left", anchor="w").pack(fill="x")
        row = tk.Frame(w, bg=BG); row.pack(side="bottom", fill="x", pady=(10, 0))
        answer = []
        tk.Button(row, text="Fechar" if blocked else "Cancelar", command=w.destroy, font=FONT, bg=YELLOW, fg="#01224D", relief="flat", padx=14, pady=6).pack(side="left")
        if not blocked:
            tk.Button(row, text=f"▶  {title}", command=lambda: (answer.append(True), w.destroy()), font=FONT, bg=GREEN, fg="#01224D", relief="flat", padx=14, pady=6).pack(side="right")
        box = scrolledtext.ScrolledText(w, font=MONO, bg="#00152F", fg=FG, relief="flat")
        box.pack(fill="both", expand=True, pady=(8, 0))
        box.insert("1.0", (r.stdout or r.stderr).strip())
        if blocked:
            box.see(tk.END)
        box.config(state="disabled")
        w.grab_set()
        self.wait_window(w)
        return bool(answer)

    def _save_push(self):
        if self._busy:
            messagebox.showwarning("Aguarde", "Já tem um comando rodando.")
            return
        if not self._ask("Salvar e enviar", "Estes arquivos vão para o GitHub, que é público:"):
            return
        msg = self.msg.get().strip() or "atualiza painel"
        self._thread(lambda: self._git_send(msg))

    def _git_send(self, msg):
        """Scan -> commit -> push -> ask GitHub which commit it has. True only when GitHub has everything."""
        if not self._exec([PY, "tools/prepush_check.py"], "verificação de segurança"):
            self._write("\nNada foi salvo nem enviado. Corrija os itens acima.\n", "err")
            return False
        if not self._exec(["git", "add", "-A"], "git add -A"):
            return False
        staged = subprocess.run(["git", "diff", "--cached", "--quiet"], cwd=WORK_DIR,
                                creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)).returncode != 0
        if staged:
            if not self._exec(["git", "commit", "-m", msg], f'git commit -m "{msg}"'):
                return False
        else:
            self._write("(nenhuma mudança nova para salvar)\n")
        # pushes go through the pre-push hook too, which reruns the check
        self._write("\nSe abrir uma janela do GitHub, entre com a conta mendeiner. Só pede na primeira vez.\n")
        if not self._exec(["git", "push", "origin", "HEAD:main"], "git push"):
            self._write("\nNÃO foi enviado ao GitHub. Está salvo só neste PC. Veja a mensagem acima e tente de novo.\n", "err")
            return False
        # don't trust the exit code alone: ask GitHub which commit it has
        here, there = self._out("git", "rev-parse", "HEAD"), self._out("git", "ls-remote", "origin", "refs/heads/main").split("\t")[0]
        if here and here == there:
            self._write(f"\n✓ GitHub em dia: tudo enviado ({here[:7]}).\n", "ok")
            return True
        self._write("\nO envio terminou, mas não consegui confirmar no GitHub. Tente de novo.\n", "err")
        return False

    def _notion(self):
        self._thread(lambda: self._exec([PY, "tools/notion_schema_check.py", "--dados"], "conferir Notion"))

    def _acesso(self):
        self._thread(lambda: self._exec([PY, "tools/gerar_acesso.py"], "gerar acesso"))

    def _ftp_env(self):
        env = os.environ.copy()
        env["PYTHONIOENCODING"] = "utf-8"
        pw = self.pw.get().strip()
        if pw:
            env["FTP_PASSWORD"] = pw
        elif not os.path.isfile(os.path.join(WORK_DIR, "private", "ftp_password.txt")):
            messagebox.showerror("Senha", "Digite a senha do FTP.")
            return None
        return env

    def _deploy_sim(self):
        env = self._ftp_env()
        if env is None:
            return
        self._thread(lambda: self._exec([NPM, "run", "build"], "npm run build")
                     and self._exec([PY, "tools/deploy_ftp.py", "--simular"], "deploy (simulação)", env))

    def _deploy(self):
        env = self._ftp_env()
        if env is None:
            return
        if self._busy:
            messagebox.showwarning("Aguarde", "Já tem um comando rodando.")
            return
        if not self._ask("Publicar", "1. Rodar os testes (uns 2 min)\n2. Enviar estes arquivos ao GitHub, que é público\n3. Enviar o painel para brunoedita.com.br/painel"):
            return
        msg = self.msg.get().strip() or "atualiza painel"

        def do():
            if not self._exec([PY, "tools/antes_de_publicar.py"], "testes antes de publicar", {**os.environ, "PYTHONUTF8": "1"}):
                self._write("\nNada foi enviado: nem o GitHub, nem o site.\n", "err")
                return
            # GitHub first (Bruno, 2026-12-23): the site never gets a version that has no copy outside this PC
            if not self._git_send(msg):
                self._write("\nO site NÃO foi publicado: primeiro o GitHub precisa dar certo (veja acima).\n", "err")
                return
            if not self._exec([NPM, "run", "build"], "npm run build"):
                return
            if not self._exec([PY, "tools/check_live.py", "--antes"], "foto do portfolio (antes)"):
                return
            code = self._exec([PY, "tools/deploy_ftp.py"], "deploy", env, want_code=True)
            if code == 1:
                self._write("\nDeploy com erros: o index.html antigo continua valendo, então o site segue na versão "
                            "anterior (arquivos novos que já subiram não atrapalham). Rode o deploy de novo.\n", "err")
                return
            if code != 0:
                self._write("\nDeploy não terminou (veja a mensagem acima). Rode o deploy de novo.\n", "err")
                return
            self._exec([PY, "tools/check_live.py"], "conferir site")
        self._thread(do)

    def _live(self):
        self._thread(lambda: self._exec([PY, "tools/check_live.py"], "conferir site"))

    def _secrets(self):
        env = self._ftp_env()
        if env is None:
            return
        if not messagebox.askyesno("Segredos", "Enviar private/secrets.json para /painel_private/ no servidor?"):
            return
        self._thread(lambda: self._exec([PY, "tools/deploy_ftp.py", "--segredos"], "enviar segredos", env))

    def _dev_start(self):
        if self._dev:
            return
        self._write("\n$ npm run dev  (abre o navegador em alguns segundos)\n", "cmd")
        self._dev = subprocess.Popen("npm run dev", cwd=WORK_DIR, shell=True,
                                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                     creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        self.b_dev.config(state="disabled")
        self.b_stop.config(state="normal")
        self.after(4000, lambda: webbrowser.open("http://localhost:5173/painel/"))

    def _dev_stop(self):
        if not self._dev:
            return
        subprocess.run(f"taskkill /pid {self._dev.pid} /T /F", shell=True,
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        self._dev = None
        self._write("■ painel local parado\n", "ok")
        self.b_stop.config(state="disabled")
        self.b_dev.config(state="normal")

    def _on_close(self):
        self._dev_stop()
        self.destroy()


if __name__ == "__main__":
    App().mainloop()
