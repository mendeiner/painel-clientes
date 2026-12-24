"""python tools/test_antes_de_publicar.py: 6.9.3.1, in a throwaway repository (nothing real is read or sent)."""
import os
import subprocess
import sys
import tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import antes_de_publicar as A  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
os.environ.update(GIT_CONFIG_COUNT="1", GIT_CONFIG_KEY_0="safe.directory", GIT_CONFIG_VALUE_0="*")
bad = 0


def ok(cond, name, extra=""):
    global bad
    bad += not cond
    print(("  ✓ " if cond else "  ✗ ") + name + ("" if cond else f"  [{extra}]"))


with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as root:
    def put(name, text="x"):
        p = os.path.join(root, name)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        with open(p, "w", encoding="utf-8") as f:
            f.write(text)

    def git(*a):
        subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@example.com", "-c", "core.hooksPath=nada", *a], cwd=root, check=True, capture_output=True)
    A.ROOT, A.EM_OBRA = root, os.path.join(root, "private", "em_obra.txt")
    put(".gitignore", "private/*\n")
    for f in ("src/velho.jsx", "public/api/a.php", "docs/some.md"):
        put(f)
    git("init", "-q", "-b", "main")
    git("add", "-A")
    git("commit", "-qm", "um")
    git("update-ref", "refs/remotes/origin/main", "HEAD")
    ok(A.mudancas() == [] and "Nenhum arquivo" in A.lista([]), "nada mudou: diz que nada mudou")
    put("public/api/a.php", "y")
    put("src/coração.jsx")
    put("private/segredo.txt")
    os.remove(os.path.join(root, "docs/some.md"))
    got = A.mudancas()
    ok(got == [("apagado", "docs/some.md"), ("mudou", "public/api/a.php"), ("novo", "src/coração.jsx")], "novo, mudado e apagado, com acento; nada de private/", got)
    text = A.lista(got)
    ok(text.index("Servidor (1)") < text.index("Telas (1)") < text.index("Textos (1)"), "agrupado por área")
    git("add", "-A")
    git("commit", "-qm", "dois")
    ok(A.mudancas() == got, "já salvo mas não enviado também aparece", A.mudancas())
    ok(A.em_obra(A.EM_OBRA) == [] and A.main(["--lista"]) == 0, "sem em_obra.txt: livre")
    put("private/em_obra.txt", "# comentário\n\nTV: public/api/admin.php\n")
    ran = []
    A.testes = lambda *a: ran.append(1) or []
    ok(A.main(["--lista"]) == 1 and A.main([]) == 1 and not ran, "trabalho pela metade: não envia nem começa os testes")
    os.remove(A.EM_OBRA)
    ok(A.main([]) == 0 and ran == [1], "tudo passou: pode enviar")
    A.testes = lambda *a: ["plano"]
    ok(A.main([]) == 1, "um teste falhou: não envia")
print("\n✓ tudo certo" if not bad else f"\n✗ {bad} falha(s)")
sys.exit(1 if bad else 0)
