#!/usr/bin/env python3
"""Step 6.9.2.11 Página do cliente (lib/cliente.php, admin.php ?view=cliente&brand=).

  python tools/test_cliente.py

Fake Notion (test_requests.py), temp private folder. Nothing real is touched. The numbers must be the same as in the tabs they open.
"""
import datetime
import json
import os
import shutil
import sqlite3
import sys
import tempfile

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402
from test_plano import PIN, TOKEN  # noqa: E402

OUT = tempfile.mkdtemp(prefix="painel_cliente_")


def main():
    hoje = R.HOJE
    seg = hoje - datetime.timedelta(days=hoje.weekday())
    d = lambda n: (hoje + datetime.timedelta(days=n)).isoformat()  # noqa: E731
    i16 = lambda n: f"{n:016x}"  # noqa: E731
    P1, P2, P3, P4, P5 = (R.uid(0x740 + i) for i in range(5))
    for p, cli, t, s, quando in ((P1, R.CL_A, "Teste de hoje", "Agendado", R.utc(d(0), "23:00")), (P2, R.CL_A, "Teste sem hora", "Em produção", d(7)),
                                 (P3, R.CL_A, "Teste que passou", "Publicado", R.utc(d(-1), "12:00")), (P4, R.CL_A2, "Teste de outra marca", "Planejado", R.utc(d(1), "12:00")),
                                 (P5, R.CL_B, "Teste de outro login", "Planejado", R.utc(d(1), "12:00"))):
        R.PAGES[p] = R.post(p, cli, t, s, data=quando)
    R.PAGES[P2]["properties"]["Gravação"] = R.rel(R.R_CONF)
    R.PAGES[P3]["properties"]["Link publicado"] = {"type": "url", "url": "https://www.instagram.com/p/teste01/"}
    E = H.Env({})
    try:
        ig = {"pipeline_brands": [R.CL_A], "instagram": {R.CL_A: {"user_id": "17841400000000001", "token": "t" * 40}}}
        E.write_secrets({"admin": {"token": TOKEN, "pin": PIN}, **ig})
        _, _, h = E.req("POST", "admin.php", {"action": "login", "token": TOKEN, "pin": PIN}, headers=E.BOA)
        ck = (h.get("Set-Cookie") or "").split(";")[0]
        ck_a = E.login(R.TOK_A, "1357")

        def adm(**corpo):
            return E.post("admin.php", corpo, ck)

        def ver(q, cookie=None):
            st, b, _ = E.req("GET", f"admin.php?view={q}", cookie=ck if cookie is None else cookie)
            return st, b

        def cliente(brand=R.CL_A):
            st, b = ver(f"cliente&brand={brand}")
            assert st == 200, (st, b)
            return b

        print("6.9.2.11 Quem é")
        n0 = len(R.WRITES)
        v = cliente()
        ok(v["brand"]["key"] == R.CL_A and v["conta"] == {"id": R.CL_A, "name": "Login A"}, "a marca e a conta", str(v)[:200])
        ok(cliente(R.CL_A2)["conta"]["id"] == R.CL_A, "marca de um login com várias: a conta é a do login")
        ok({b["key"] for b in v["brands"]} == {b["key"] for b in ver("quadro")[1]["brands"]}, "as mesmas marcas do Quadro para trocar")

        print("6.9.2.11 Os mesmos números das abas")
        adm(action="meta", brand=R.CL_A, perWeek=3)
        prox = (seg + datetime.timedelta(days=7)).isoformat()
        for n in (1, 2):
            adm(action="plano", id=i16(n), brand=R.CL_A, formato="meme", ideia=f"Teste {n}", semana=prox, **({"gravacao": R.R_CONF, "origem": "link:" + i16(0xF2)} if n == 1 else {}))
        adm(action="plano", id=i16(3), brand=R.CL_B, formato="meme", ideia="Teste de B", semana=prox)
        v = cliente()
        ok(v["ajustes"] == {"perWeek": 3, "conectada": True, "numeros": False}, "ajustes", str(v["ajustes"]))
        ok([s["semana"] for s in v["semanas"]] == [(seg + datetime.timedelta(days=7 * i)).isoformat() for i in range(4)], "esta semana e as 3 seguintes")
        cota = {n["when"]: n["detail"] for n in ver("hoje")[1]["needs"] if n["kind"] == "cota" and n["brand"] == R.CL_A}
        ok(all((f"{s['posts']} de 3 " in cota[s["semana"]]) if s["posts"] != 3 else s["semana"] not in cota for s in v["semanas"]), "semanas = Precisa de você", f"{v['semanas']} {cota}")
        ok(v["semanas"][1]["rascunhos"] == 2, "rascunhos da semana, só desta marca", str(v["semanas"]))
        quadro = {c["status"]: sum(i["brand"] == R.CL_A for i in c["items"]) for c in ver("quadro")[1]["columns"]}
        ok({e["status"]: e["n"] for e in v["etapas"]} == quadro and sum(quadro.values()) >= 3, "etapas = Quadro", str(v["etapas"]))
        ids = [p["id"] for p in v["proximos"]]
        ok(P1 in ids and P2 in ids and P3 not in ids and P4 not in ids and P5 not in ids and v["proximosTotal"] == len(ids), "próximos: de hoje em diante, só desta marca", str(ids))
        ok([p["start"][:10] for p in v["proximos"]] == sorted(p["start"][:10] for p in v["proximos"]), "por data")
        falta = {p["id"]: p["falta"] for p in v["proximos"]}
        ok(falta[P2] == ["vídeo", "legenda", "horário", "aprovação"] and "aprovação" not in falta[P1], "o que falta em cada um", str(falta))
        rev = {p["id"]: p["falta"] for s in (seg.isoformat(), prox) for m in ver(f"revisao&semana={s}")[1]["marcas"] if m["key"] == R.CL_A for p in m["pecas"]}
        ok(rev[P2] == falta[P2] and rev[P1] == falta[P1], "igual à Revisão semanal", str(rev))

        print("6.9.2.11 Gravações")
        g = {r["id"]: r for r in v["gravacoes"]}
        ok(R.R_CONF in g and not {R.R_PASSADA, R.R_ACONF, R.R_B, R.R_SOLIC} & set(g), "só as que ainda vão acontecer, desta marca", str(list(g)))
        ok((g[R.R_CONF]["itens"], g[R.R_CONF]["feitos"]) == (2, 1), "quantas peças e quantas gravadas", str(g[R.R_CONF]))
        its = ver(f"item&id={R.R_CONF}")[1]["item"]["itens"]
        ok((len(its), sum(i["feito"] for i in its)) == (2, 1), "igual ao Dia de gravação")
        ok([r["start"][:10] for r in v["gravacoes"]] == sorted(r["start"][:10] for r in v["gravacoes"]) and v["gravacoesTotal"] == len(g), "por data")

        print("6.9.2.11 Ideias")
        db = sqlite3.connect(E.data("painel.sqlite"))
        ver("banco")
        with db:
            for n, brand in ((0xF1, R.CL_A), (0xF2, R.CL_A), (0xF3, R.CL_B), (0xF4, "")):
                cols = [c[1] for c in db.execute("PRAGMA table_info(guardados)")]
                row = {"id": i16(n), "brand": brand, "link": f"https://www.tiktok.com/@teste/video/2{n:09d}", "nota": f"Teste link {n:x}", "at": "2026-12-01T10:00:00-03:00", "rede": "tiktok"}
                row = {k: x for k, x in row.items() if k in cols}
                db.execute(f"INSERT INTO guardados ({', '.join(row)}) VALUES ({', '.join('?' * len(row))})", list(row.values()))
        v = cliente()
        links = [i["origem"][-2:] for i in v["ideias"]["itens"] if i["de"] == "link"]
        ok(links == ["f1", "f4"], "as dele primeiro, depois as de qualquer cliente; usada e de outra marca ficam fora", str(v["ideias"]))
        ok(v["ideias"]["livres"] == 1 and v["ideias"]["dele"] >= 1, "as duas contas", str(v["ideias"])[:200])
        ok([i["origem"][-2:] for i in cliente(R.CL_B)["ideias"]["itens"] if i["de"] == "link"] == ["f3", "f4"], "outra marca vê as dela")

        print("6.9.2.11 Instagram")
        ok(v["resultados"]["totais"]["posts"] == 0 and v["resultados"]["melhores"] == [], "conectada, ainda sem números")
        ok(cliente(R.CL_A2)["resultados"] is None, "sem Instagram → null")
        met = sqlite3.connect(E.data("metricas", "metricas.sqlite"))
        agora = int(datetime.datetime.now().timestamp())
        with met:
            for n, views in ((1, 500), (2, 900), (3, 100), (4, 50)):
                met.execute("INSERT INTO pecas (id, brand, tipo, publicado, link, legenda, visto) VALUES (?, ?, 'reel', ?, ?, ?, ?)", (f"18{n}", R.CL_A, agora - 86400 * n, f"https://www.instagram.com/p/teste0{n}/", f"Teste legenda {n}", d(0)))
                met.execute("INSERT INTO leituras (peca, lida, dia, insights, views, likes, comments) VALUES (?, ?, ?, 1, ?, 5, 1)", (f"18{n}", agora - 60, d(0), views))
        v = cliente()
        des = next(m for m in ver("desempenho&periodo=30")[1]["marcas"] if m["key"] == R.CL_A)
        t = v["resultados"]["totais"]
        ok(t["views"] == 1550 and all(t[k] == des["totais"][k] for k in ("posts", "views", "interacoes", "seguidores")), "igual ao Desempenho", f"{t} {des['totais']}")
        ok([(m["views"], m["post"]) for m in v["resultados"]["melhores"]] == [(900, None), (500, P3), (100, None)], "os 3 melhores; o que está no Notion abre no painel", str(v["resultados"]["melhores"]))

        print("6.9.2.11 Quem pode ver")
        ok(ver(f"cliente&brand={R.CL_A}", ck_a)[0] == 401 and ver(f"cliente&brand={R.CL_A}", "")[0] == 401, "cliente e sem login → 401")
        ok(ver("cliente")[0] == 400 and ver("cliente&brand=../x")[0] == 400, "sem marca ou marca estranha → 400")
        ok(ver("cliente&brand=" + "0" * 32)[0] == 404 and ver(f"cliente&brand={R.CL_A3}")[0] == 404, "marca que não existe ou desativada → 404")
        texto = json.dumps(v, ensure_ascii=False)
        ok(R.TOK_A not in texto and "1357" not in texto and "t" * 40 not in texto, "nenhum link, PIN ou token na resposta")
        ok(len(R.WRITES) == n0, "nada foi escrito no Notion", str(R.WRITES[n0:])[:200])
        ped = [n for n in ver("hoje")[1]["needs"] if n["kind"] == "pedido"]
        ok(ped and all(n["brand"] == R.CL_A for n in ped), "pedido do cliente leva a marca dele", str([n["brand"] for n in ped]))

        os.makedirs(os.path.join(OUT, "admin"))
        for nome, corpo in (("cliente-marca", v), ("cliente-vazio", cliente(R.CL_C)), ("hoje", ver("hoje")[1])):
            json.dump(corpo, open(os.path.join(OUT, "admin", f"{nome}.json"), "w", encoding="utf-8"), ensure_ascii=False)
        bom, saida = H.contract(OUT)
        ok(bom, "as respostas batem com o contrato", saida)
        db.close()
        met.close()
    finally:
        E.close()
        shutil.rmtree(OUT, ignore_errors=True)
    print(f"\n{'✗ ' + str(len(H.FALHAS)) + ' falha(s)' if H.FALHAS else '✓ tudo certo'}")
    sys.exit(1 if H.FALHAS else 0)


if __name__ == "__main__":
    main()
