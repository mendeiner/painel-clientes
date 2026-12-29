#!/usr/bin/env python3
"""Step 6.9.2.10 Dia de gravação (lib/gravar.php, plano.gravacao, admin.php ?view=item + gravar_escolher / gravado).

  python tools/test_gravar.py

Fake Notion (test_requests.py), temp private folder. Nothing real is touched.
"""
import datetime
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402
from test_plano import PIN, TOKEN, criada, expira  # noqa: E402

OUT = tempfile.mkdtemp(prefix="painel_gravar_")
VELHA = """CREATE TABLE plano (id TEXT PRIMARY KEY, brand TEXT NOT NULL, semana TEXT NOT NULL, formato TEXT NOT NULL,
 ideia TEXT NOT NULL, dia TEXT NOT NULL DEFAULT '', hora TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '', nota TEXT NOT NULL DEFAULT '',
 material INTEGER, origem TEXT NOT NULL DEFAULT '', post TEXT NOT NULL DEFAULT '', enviando INTEGER NOT NULL DEFAULT 0,
 tentou INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL)"""


def keep(name, obj):
    os.makedirs(os.path.join(OUT, "admin"), exist_ok=True)
    json.dump(obj, open(os.path.join(OUT, "admin", name), "w", encoding="utf-8"), ensure_ascii=False)


def main():
    R.criada = criada
    for p in R.PAGES.values():
        if p["parent"]["data_source_id"].replace("-", "") == R.DS["Posts"]:
            p["properties"]["Formato"] = {"type": "select", "select": None}
    E = H.Env({})
    try:
        E.write_secrets({"admin": {"token": TOKEN, "pin": PIN}})
        hoje = R.HOJE
        sem = (hoje - datetime.timedelta(days=hoje.weekday())).isoformat()
        prox = (hoje - datetime.timedelta(days=hoje.weekday()) + datetime.timedelta(days=7)).isoformat()
        d = lambda n: (hoje + datetime.timedelta(days=n)).isoformat()  # noqa: E731
        i16 = lambda n: f"{n:016x}"  # noqa: E731

        print("6.9.2.10 Banco que já existe (sem a coluna nova)")
        os.makedirs(os.path.dirname(E.data("painel.sqlite")), exist_ok=True)
        db = sqlite3.connect(E.data("painel.sqlite"))
        with db:
            db.execute(VELHA)
            db.execute("INSERT INTO plano (id, brand, semana, formato, ideia, nota, at) VALUES (?, ?, ?, 'meme', 'Teste antigo', 'Nota antiga', 'x')", (i16(1), R.CL_A, prox))
        _, _, h = E.req("POST", "admin.php", {"action": "login", "token": TOKEN, "pin": PIN}, headers=E.BOA)
        ck = (h.get("Set-Cookie") or "").split(";")[0]
        ck_a = E.login(R.TOK_A, "1357")

        def adm(corpo, cookie=None):
            return E.post("admin.php", corpo, ck if cookie is None else cookie)

        def item(rid, cookie=None):
            st, b, _ = E.req("GET", f"admin.php?view=item&id={rid}", cookie=ck if cookie is None else cookie)
            return st, b

        def limpa_limite():
            p = E.data("ratelimit")
            for f in os.listdir(p) if os.path.isdir(p) else []:
                if f.startswith("w_"):
                    os.remove(os.path.join(p, f))

        def peca(n, **k):
            return {"action": "plano", "id": i16(n), "brand": R.CL_A, "formato": "meme", "ideia": f"Teste {n}", "semana": prox, **k}

        def escolher(rid, por=(), tirar=()):
            return adm({"action": "gravar_escolher", "id": rid, "por": list(por), "tirar": list(tirar)})

        def gravado(rid, i, on=True):
            return adm({"action": "gravado", "gravacao": rid, "id": i, "on": on})

        st, it = item(R.R_CONF)
        ok(st == 200 and [(e["id"], e["titulo"], e["aqui"]) for e in it["item"]["escolha"]] == [(i16(1), "Teste antigo", False)], "rascunho antigo continua inteiro e pode ser escolhido", f"{st} {str(it)[:300]}")
        ok("gravacao" in [c[1] for c in db.execute("PRAGMA table_info(plano)")], "coluna criada sozinha")
        ok("posts" not in it["item"] and it["item"]["itens"] == [], "nada escolhido → lista vazia")

        print("6.9.2.10 Gravar em (Planejamento)")
        n0 = len(R.WRITES)
        _, v, _ = E.req("GET", "admin.php?view=planejamento", cookie=ck)
        gs = {g["id"]: g for g in v["gravacoes"]}
        ok({R.R_CONF, R.R_ACONF, R.R_B} <= set(gs) and R.R_PASSADA not in gs, "só gravações que ainda vão acontecer são oferecidas", str(list(gs)))
        ok(gs[R.R_CONF]["brand"] == R.CL_A and [g["start"][:10] for g in v["gravacoes"]] == sorted(g["start"][:10] for g in v["gravacoes"]), "com a marca de cada uma, por data")
        st, b = adm(peca(2, gravacao=R.R_CONF, link="https://www.tiktok.com/@teste/video/2000000002", nota="De costas."))
        ok(st == 200 and b["item"]["gravacao"] == R.R_CONF, "peça ligada à gravação", f"{st} {b}")
        keep("plano.json", b)
        ok(adm(peca(2, nota="De costas."))[1]["item"]["gravacao"] == R.R_CONF, "tela antiga, sem o campo → a gravação fica")
        for g, c, nome in ((R.R_B, 404, "gravação de outra marca"), (R.R_ACONF, 404, "gravação de outra loja"), (R.R_PASSADA, 404, "gravação que já passou"), ("0" * 32, 404, "gravação que não existe"), ("x", 400, "id estranho"), (7, 400, "número")):
            st, b = adm(peca(3, gravacao=g))
            ok(st == c, f"{nome} → {c}", f"{st} {b}")
        ok(adm(peca(2, gravacao=None, link="https://www.tiktok.com/@teste/video/2000000002", nota="De costas."))[1]["item"]["gravacao"] is None, "'ainda não sei' desliga")

        print("6.9.2.10 Escolher o que gravar")
        adm(peca(3, material=True))
        adm(peca(4, formato="feed"))
        adm(peca(5, brand=R.CL_B))
        st, b = escolher(R.R_CONF, [i16(1), i16(2), i16(3), i16(5)])
        keep("gravar-escolher.json", b)
        ok(st == 200 and {x["id"] for x in b["itens"]} == {i16(1), i16(2), i16(3)}, "vários de uma vez; o de outra marca fica de fora", f"{st} {str(b)[:300]}")
        ok([e["temMaterial"] for e in b["escolha"]] == [False, False, False, True], "sem material primeiro", str(b["escolha"]))
        um = next(x for x in b["itens"] if x["id"] == i16(2))
        ok((um["de"], um["link"], um["nota"], um["feito"]) == ("rascunho", "https://www.tiktok.com/@teste/video/2000000002", "De costas.", False), "referência e nota vão junto")
        st, b = escolher(R.R_CONF, [], [i16(1), i16(3)])
        ok([x["id"] for x in b["itens"]] == [i16(2)], "tirar da gravação")
        ok(escolher(R.R_B, [], [i16(2)])[0] == 200 and len(item(R.R_CONF)[1]["item"]["itens"]) == 1, "outra gravação não tira o que não é dela")
        ok(escolher(R.R_PASSADA, [i16(1)])[0] == 409 and item(R.R_PASSADA)[1]["item"]["escolha"] is None, "gravação que passou → 409, sem escolha")
        for por, tirar, nome in (("tudo", [], "texto"), ([i16(1)], None, "sem tirar"), (["x"], [], "id estranho"), ([i16(n) for n in range(61)], [], "61 peças"), ({"a": i16(1)}, [], "objeto")):
            ok(adm({"action": "gravar_escolher", "id": R.R_CONF, "por": por, "tirar": tirar})[0] == 400, f"{nome} → 400")
        ok(escolher("0" * 32, [i16(1)])[0] == 404, "gravação que não existe → 404")

        with db:
            db.execute("UPDATE plano SET enviando = strftime('%s', 'now') WHERE id IN (?, ?)", (i16(1), i16(2)))
        st, b = escolher(R.R_CONF, [i16(1), i16(3)], [i16(2)])
        ok(st == 200 and sorted(b["presas"]) == ["Teste 2", "Teste antigo"] and {x["id"] for x in b["itens"]} == {i16(2), i16(3)}, "indo para o Notion agora: não muda, e diz quais", f"{st} {b.get('presas')}")
        with db:
            db.execute("UPDATE plano SET enviando = 0")
        ok(escolher(R.R_CONF, [], [i16(3)])[1]["presas"] == [], "depois muda normalmente")

        print("6.9.2.10 Gravado ✓")
        limpa_limite()
        st, b = gravado(R.R_CONF, i16(2))
        keep("gravado.json", b)
        ok(st == 200 and b == {"result": "ok", "item": {"id": i16(2), "feito": True}} and db.execute("SELECT material FROM plano WHERE id = ?", (i16(2),)).fetchone()[0] == 1, "rascunho gravado = já tem material", f"{st} {b}")
        ok(gravado(R.R_CONF, i16(2))[0] == 200, "marcar duas vezes não dá erro")
        ok(gravado(R.R_CONF, i16(2), False)[0] == 200 and item(R.R_CONF)[1]["item"]["itens"][0]["feito"] is False, "desfazer")
        ok(gravado(R.R_CONF, i16(1))[0] == 404, "o que não está nesta gravação → 404")
        for c, nome in (({"on": "sim"}, "on que não é sim/não"), ({"id": "../x"}, "id estranho"), ({"id": None}, "sem id")):
            ok(adm({"action": "gravado", "gravacao": R.R_CONF, "id": i16(2), "on": True, **c})[0] == 400, f"{nome} → 400")

        print("6.9.2.10 Posts que já estão no Notion")
        P1, P2, P3, P4 = (R.uid(0x740 + i) for i in range(4))
        for p, cli, t, s, f in ((P1, R.CL_A, "Teste planejado", "Planejado", "Reel"), (P2, R.CL_A, "Teste em edição", "Em produção", "Meme"), (P3, R.CL_A, "Stories de teste", None, "Story"), (P4, R.CL_A, "Teste sem ligação", "Planejado", "Reel")):
            R.PAGES[p] = R.post(p, cli, t, s, data=R.utc(d(12), "12:00"))
            R.PAGES[p]["properties"]["Formato"] = {"type": "select", "select": {"name": f}}
            if p != P4:
                R.PAGES[p]["properties"]["Gravação"] = R.rel(R.R_CONF)
        expira(E)
        its = {x["id"]: x for x in item(R.R_CONF)[1]["item"]["itens"]}
        ok(set(its) == {i16(2), P1, P2}, "os ligados no Notion aparecem junto; Stories e os sem ligação não", str(list(its)))
        ok((its[P1]["feito"], its[P2]["feito"], its[P1]["de"], its[P1]["link"]) == (False, True, "post", None), "'Em produção' já conta como gravado")
        ok(gravado(R.R_CONF, P1)[0] == 200 and gravado(R.R_CONF, P2, False)[0] == 200, "marcar e desmarcar posts")
        its = {x["id"]: x for x in item(R.R_CONF)[1]["item"]["itens"]}
        ok(its[P1]["feito"] is True and its[P2]["feito"] is False, "a marca do Bruno vale mais que o status")
        ok(gravado(R.R_CONF, P4)[0] == 404 and gravado(R.R_B, P1)[0] == 404, "post de fora desta gravação → 404")
        ok(len(R.WRITES) == n0, "nada foi escrito no Notion até aqui", str(R.WRITES[n0:])[:300])

        print("6.9.2.10 Enviar ao Notion")
        adm(peca(2, gravacao=R.R_CONF, dia=d(14), link="https://www.tiktok.com/@teste/video/2000000002", nota="De costas.", origem="link:00000000000000f2"))
        st, b = adm({"action": "plano_enviar", "ids": [i16(2)]})
        w = R.WRITES[n0:]
        ok(st == 200 and b["enviadas"] == 1 and len(w) == 1 and [r["id"].replace("-", "") for r in w[0][2]["properties"]["Gravação"]["relation"]] == [R.R_CONF], "o post nasce ligado à gravação", f"{st} {b} {str(w)[:300]}")
        expira(E)
        novo = db.execute("SELECT post FROM plano WHERE id = ?", (i16(2),)).fetchone()[0]
        its = {x["id"]: x for x in item(R.R_CONF)[1]["item"]["itens"]}
        ok(novo in its and i16(2) not in its, "aparece uma vez só, agora como post", str(list(its)))
        ok((its.get(novo) or {}).get("link") == "https://www.tiktok.com/@teste/video/2000000002" and its[novo]["nota"] == "De costas." and its[novo]["origem"] == "link:00000000000000f2", "referência, nota e capa vêm do rascunho")
        ok(gravado(R.R_CONF, i16(2))[0] == 200 and {x["id"]: x["feito"] for x in item(R.R_CONF)[1]["item"]["itens"]}[novo] is True, "celular com a tela antiga: a marca vai para o post")
        adm(peca(6, dia=d(15)))
        n1 = len(R.WRITES)
        adm({"action": "plano_enviar", "ids": [i16(6)]})
        ok(len(R.WRITES) == n1 + 1 and "Gravação" not in R.WRITES[-1][2]["properties"], "peça sem gravação → sem o campo")
        adm(peca(7, dia=d(16), gravacao=R.R_CONF))
        guardada = R.PAGES.pop(R.R_CONF)
        shutil.rmtree(E.data("cache"), ignore_errors=True)
        n1 = len(R.WRITES)
        st, b = adm({"action": "plano_enviar", "ids": [i16(7)]})
        ok(b.get("enviadas") == 1 and "Gravação" not in R.WRITES[-1][2]["properties"], "gravação apagada no Notion não segura o envio", f"{st} {b}")
        R.PAGES[R.R_CONF] = guardada
        shutil.rmtree(E.data("cache"), ignore_errors=True)
        keep("item-gravacao.json", item(R.R_CONF)[1])

        print("6.9.2.10 O cliente não vê nada")
        escolher(R.R_CONF, [i16(1), i16(3)])
        ok(item(R.R_CONF, ck_a)[0] == 401 and adm({"action": "gravado", "gravacao": R.R_CONF, "id": i16(1), "on": True}, ck_a)[0] == 401
           and adm({"action": "gravar_escolher", "id": R.R_CONF, "por": [], "tirar": []}, ck_a)[0] == 401, "cookie de cliente → 401 nas três")
        txt = ""
        for u in (f"week.php?start={d(10 - (hoje + datetime.timedelta(days=10)).weekday())}", f"week.php?start={sem}", f"item.php?id={R.R_CONF}", "combinar.php"):
            _, b, _ = E.req("GET", u, cookie=ck_a)
            txt += json.dumps(b, ensure_ascii=False)
        ok("Teste antigo" not in txt and "Teste 3" not in txt and "Nota antiga" not in txt and "escolha" not in txt and "feito" not in txt, "nem na semana, nem na gravação, nem em combinar", txt[:300])
        audit = open(E.data("audit.log"), encoding="utf-8").read()
        ok("admin_gravar_escolher" in audit and "admin_gravado" in audit and "De costas" not in audit, "audit.log: ações sem o texto")
        db.close()
    finally:
        E.close()
    r = subprocess.run(["node", os.path.join("scripts", "check-contract.mjs"), f"--dir={OUT}"], cwd=H.RAIZ, capture_output=True, text=True, encoding="utf-8")
    n = len(os.listdir(os.path.join(OUT, "admin")))
    ok(r.returncode == 0 and n == 4, f"contrato com as respostas reais do PHP ({n})", (r.stdout + r.stderr)[-900:])
    shutil.rmtree(OUT, ignore_errors=True)
    print(f"\n{'✓ Dia de gravação: tudo passou.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s).'}")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
