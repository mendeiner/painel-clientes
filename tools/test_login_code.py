"""Etapa 1.13: um endereço de login para todos + código de 6 dígitos.

  python tools/test_login_code.py

Notion falso (o mesmo de test_requests.py), pasta privada temporária, PHP local. Não toca no Notion real.
Confere: o código certo entra (e só aquele cliente), errado → 401, formato errado → 400, cliente inativo → 403 sem
contar como tentativa, código repetido em dois clientes → ninguém entra com ele, sessões por código e por link
independentes (trocar o PIN não derruba o código e vice-versa), o contador de erros é UM para todos (10 → 429 por
15 min, nem o código certo entra; acertar não zera o contador), e nada de código ou token no log.
"""
import json
import os
import shutil
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
import harness3 as H  # noqa: E402
from harness3 import ok  # noqa: E402
import test_requests as R  # noqa: E402
from test_write import TOK_A, TOK_B, rt  # noqa: E402

RAIZ = os.path.dirname(AQUI)
FIX = os.path.join(RAIZ, "src", "fixtures", "errors")
COD_A, COD_A3, COD_B = "482915", "602817", "739104"


def fixture(nome):
    with open(os.path.join(FIX, nome), encoding="utf-8") as f:
        return json.load(f)


def main():
    R.PAGES[R.CL_A]["properties"]["Código"] = rt(COD_A)
    R.PAGES[R.CL_A3]["properties"]["Código"] = rt(COD_A3)   # CL_A3 está inativo (Ativo desmarcado)
    R.PAGES[R.CL_B]["properties"]["Código"] = rt(COD_B)
    E = H.Env()
    try:
        cache = E.data("cache")
        rl = E.data("ratelimit", "codigo.json")

        def esquecer_cache():  # o painel guarda a lista de clientes 60 s: apaga para ler o Notion de novo
            if os.path.isdir(cache):
                shutil.rmtree(cache)

        def codigo(c, extra=None):
            st, b, h = E.req("POST", "session.php", {"code": c, **(extra or {})}, headers=E.BOA)
            ck = (h.get("Set-Cookie") or "").split(";")[0]
            return st, b, ck

        def quem(ck):
            st, b, _ = E.req("GET", "session.php", cookie=ck)
            return st, b

        print("1.13 Entrar com o código")
        st, b, ck_a = codigo(COD_A)
        ok(st == 200 and b["client"]["name"] == "Login A" and ck_a.startswith("painel_s="), "código do A → entra como A", str((st, b)))
        st, s = quem(ck_a)
        ok(st == 200 and s["client"]["name"] == "Login A", "a sessão por código vale nas chamadas seguintes", str((st, s)))
        st, b, ck_b = codigo(COD_B)
        ok(st == 200 and b["client"]["name"] == "Login B", "código do B → entra como B (cada código, o seu cliente)")
        st, b, ck = codigo("913572")
        ok(st == 401 and b == fixture("401-codigo.json") and not ck, "código errado → 401 codigo_invalido (igual à fixture), sem cookie", str((st, b)))

        print("Formato")
        for ruim in ("12345", "1234567", "12a456", 123456, "", None):
            st, b, _ = codigo(ruim)
            ok(st == 400 and b.get("error") == "parametro_invalido", f"código {ruim!r} → 400")
        st, b, _ = codigo(COD_A, {"token": TOK_A, "pin": "1357"})
        ok(st == 400, "código junto com link/PIN → 400 (um jeito de entrar por vez)")
        st, b, _ = E.req("POST", "session.php", {"code": COD_A}, headers={"X-Painel": "1", "Origin": "https://outro.site"})
        ok(st == 403 and b.get("error") == "origem_invalida", "de outro site → 403 origem_invalida")

        print("Cliente inativo")
        n_antes = len(json.load(open(rl, encoding="utf-8"))["fails"]) if os.path.exists(rl) else 0
        st, b, ck = codigo(COD_A3)
        ok(st == 403 and b.get("error") == "acesso_suspenso" and not ck, "código de cliente desativado → 403 acesso_suspenso", str((st, b)))
        n_depois = len(json.load(open(rl, encoding="utf-8"))["fails"]) if os.path.exists(rl) else 0
        ok(n_depois == n_antes, "e não conta como tentativa errada")

        print("Link + PIN continua funcionando, separado do código")
        ck_link = E.login(TOK_A, "1357")
        ok(ck_link.startswith("painel_s=") and quem(ck_link)[0] == 200, "o link antigo do A + PIN ainda entra")
        R.PAGES[R.CL_A]["properties"]["PIN"] = rt("9753")
        esquecer_cache()
        ok(quem(ck_link)[0] == 401, "PIN trocado no Notion → a sessão do LINK cai")
        ok(quem(ck_a)[0] == 200, "… e a sessão do CÓDIGO continua (cada uma confere só o seu segredo)")
        R.PAGES[R.CL_A]["properties"]["Código"] = rt("508163")
        esquecer_cache()
        ok(quem(ck_a)[0] == 401, "código trocado no Notion → a sessão do código cai")
        st, _, _ = codigo(COD_A)
        ok(st == 401, "o código velho não entra mais")
        st, b, ck_a = codigo("508163")
        ok(st == 200 and b["client"]["name"] == "Login A", "o código novo entra")
        R.PAGES[R.CL_A]["properties"]["Código"] = rt("")
        esquecer_cache()
        ok(quem(ck_a)[0] == 401, "código apagado no Notion → a sessão do código cai")
        R.PAGES[R.CL_A]["properties"]["Código"] = rt(COD_A)
        R.PAGES[R.CL_A]["properties"]["PIN"] = rt("1357")

        print("O mesmo código em dois clientes")
        R.PAGES[R.CL_C]["properties"]["Código"] = rt(COD_B)
        esquecer_cache()
        st, b, _ = codigo(COD_B)
        ok(st == 401 and b.get("error") == "codigo_invalido", "código repetido → ninguém entra com ele (nada de cara ou coroa)")
        R.PAGES[R.CL_C]["properties"]["Código"] = rt("")
        esquecer_cache()
        ok(codigo(COD_B)[0] == 200, "corrigido no Notion → o B entra de novo")

        print("Um contador de erros para todos")
        os.remove(rl) if os.path.exists(rl) else None
        for _ in range(9):
            codigo("913572")
        st, b, _ = codigo(COD_A)
        ok(st == 200, "9 erros + o código certo → entra (o limite é 10)")
        st, b, h = E.req("POST", "session.php", {"code": "864209"}, headers=E.BOA)
        ok(st == 429 and b.get("error") == "bloqueado" and h.get("Retry-After") in ("900", "899"),
           "o 10º erro → 429 (acertar no meio NÃO zerou o contador)", str((st, b, h.get("Retry-After"))))
        st, b, _ = codigo(COD_B)
        ok(st == 429, "pausado: nem o código certo entra durante os 15 min")
        ok(quem(ck_b)[0] == 200, "quem já estava logado continua usando o painel")
        ok(E.login(TOK_B, "2468").startswith("painel_s="), "o link + PIN não é afetado pela pausa do código")
        with open(rl, encoding="utf-8") as f:
            guardado = f.read()
        ok(all(c not in guardado for c in (COD_A, COD_B, "913572", "864209")), "o arquivo do contador não guarda nenhum código")

        print("Log")
        log = ""
        for raiz, _, arqs in os.walk(E.data()):
            for a in arqs:
                if a.endswith(".log"):
                    log += open(os.path.join(raiz, a), encoding="utf-8", errors="replace").read()
        ok("login ok (código)" in log and "pausado por 15 min" in log, "o log registra entradas e a pausa")
        ok(all(c not in log for c in (COD_A, COD_B, "508163", "913572", TOK_A)), "o log não tem nenhum código nem token")
    finally:
        E.close()

    print(f"\n{'✓ tudo certo' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s)'}")
    sys.exit(1 if H.FALHAS else 0)


if __name__ == "__main__":
    main()
