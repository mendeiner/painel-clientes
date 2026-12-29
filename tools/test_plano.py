#!/usr/bin/env python3
"""Step 6.11 Planejamento (lib/plano.php, admin.php ?view=planejamento + plano / plano_apagar / plano_enviar).

  python tools/test_plano.py

Fake Notion (test_requests.py), temp private folder. Nothing real is touched.
"""
import concurrent.futures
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

TOKEN, PIN = "AdminTesteToken0123456789abcdefghijklmnopq", "4321"
OUT = tempfile.mkdtemp(prefix="painel_plano_")
D = datetime.date
criada_antiga = R.criada


def criada(corpo):
    """A new Posts page, as Notion answers it (the shared fake only knows recordings)."""
    if corpo["parent"]["data_source_id"].replace("-", "") != R.DS["Posts"]:
        return criada_antiga(corpo)
    pg = R.post(R.uid(next(R.NOVOS)), R.CL_A, "", None)
    pg["properties"]["Formato"] = {"type": "select", "select": None}
    for k, v in corpo["properties"].items():
        pg["properties"][k] = R.ler_valor(v)
    return pg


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
        _, _, h = E.req("POST", "admin.php", {"action": "login", "token": TOKEN, "pin": PIN}, headers=E.BOA)
        ck = (h.get("Set-Cookie") or "").split(";")[0]
        ck_a = E.login(R.TOK_A, "1357")
        hoje = R.HOJE
        prox = (hoje.replace(day=1) + datetime.timedelta(days=32)).replace(day=1)
        mes = prox.strftime("%Y-%m")

        def view(m=None, cookie=None):
            st, b, _ = E.req("GET", "admin.php?view=planejamento" + (f"&mes={m}" if m else ""), cookie=ck if cookie is None else cookie)
            return st, b

        def adm(corpo, cookie=None):
            return E.post("admin.php", corpo, ck if cookie is None else cookie)

        def limpa_limite():
            d = E.data("ratelimit")
            for f in os.listdir(d) if os.path.isdir(d) else []:
                if f.startswith("w_"):
                    os.remove(os.path.join(d, f))

        def peca(n, **k):
            return {"action": "plano", "id": f"{n:016x}", "brand": R.CL_A, "formato": "reel", "ideia": f"Peça {n}", "semana": sem[1], **k}

        print("6.11 O mês")
        st, v = view()
        ok(st == 200 and v["mes"] == mes, "sem mês na consulta → o mês que vem", f"{st} {str(v)[:200]}")
        sem = v["weeks"]
        quintas = [prox + datetime.timedelta(days=i) for i in range(31)]
        quintas = [q for q in quintas if q.month == prox.month and q.weekday() == 3]
        ok(sem == [(q - datetime.timedelta(days=3)).isoformat() for q in quintas], "semanas: as que têm a quinta-feira no mês", str(sem))
        ok(v["pieces"] == [] and {R.CL_A, R.CL_A2, R.CL_B} <= {b["key"] for b in v["brands"]} and R.CL_A3 not in {b["key"] for b in v["brands"]},
           "nenhuma peça ainda; só marcas ativas")
        st, jan = view("2027-01") if hoje < D(2027, 12, 1) else (0, {})
        ok(st == 200 and jan["weeks"] == ["2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"], "janeiro de 2027 = semanas de 4, 11, 18 e 25", str(jan.get("weeks")))
        for m, nome in (("2027-13", "mês 13"), ("abc", "texto"), ("2040-01", "longe demais")):
            ok(view(m)[0] == 400, f"mes={m} ({nome}) → 400")
        ok(view(cookie=ck_a)[0] == 401 and adm(peca(1), ck_a)[0] == 401, "cookie de cliente não vê nem escreve o plano → 401")

        print("6.11 Rascunho (só no painel)")
        qua = (D.fromisoformat(sem[1]) + datetime.timedelta(days=2)).isoformat()
        n0 = len(R.WRITES)
        st, b = adm(peca(1, ideia="  Bastidores\n da  massa ", dia=qua, hora="18:00", link="https://www.instagram.com/reel/TESTE/", nota="Abrir com o forno.", material=True))
        keep("plano.json", b)
        ok(st == 200 and b["item"] == {"id": f"{1:016x}", "brand": R.CL_A, "semana": sem[1], "formato": "reel", "ideia": "Bastidores da massa", "dia": qua, "hora": "18:00",
           "link": "https://www.instagram.com/reel/TESTE/", "nota": "Abrir com o forno.", "material": True, "origem": None, "cliente": None, "clienteTexto": None, "clienteNota": None, "gravacao": None}, "peça salva, título em uma linha", f"{st} {b}")
        adm(peca(1, ideia="Bastidores da massa", dia=qua, hora="18:00", link="https://www.instagram.com/reel/TESTE/", nota="Abrir com o forno.", material=True))
        st, b = adm(peca(2, formato="meme"))
        ok(st == 200 and b["item"]["dia"] is None and b["item"]["semana"] == sem[1] and b["item"]["material"] is None, "peça sem dia fica na semana escolhida")
        st, b = adm(peca(3, formato="feed", dia=(D.fromisoformat(sem[2]) + datetime.timedelta(days=6)).isoformat()))
        ok(b["item"]["semana"] == sem[2], "o dia manda na semana (domingo ainda é da mesma semana)")
        v = view()[1]
        ok([p["id"] for p in v["pieces"]] and len(v["pieces"]) == 3, "salvar a mesma peça duas vezes não duplica", str(len(v["pieces"])))
        ok(len(R.WRITES) == n0, "nada foi escrito no Notion")
        st, sem_cli, _ = E.req("GET", f"week.php?start={sem[1]}", cookie=ck_a)
        ok(st == 200 and "Bastidores" not in json.dumps(sem_cli, ensure_ascii=False), "o cliente não vê o rascunho")
        ontem = (hoje - datetime.timedelta(days=1)).isoformat()
        for extra, st_e, campo, nome in (({"ideia": " "}, 422, "text", "ideia vazia"), ({"ideia": "x" * 121}, 422, "text", "ideia longa"), ({"nota": "x" * 501}, 422, "text", "nota longa"),
                                         ({"link": "https://evil.example/x"}, 422, "link", "link de outro site"), ({"dia": ontem}, 422, "date", "dia que já passou"),
                                         ({"dia": "2027-02-30"}, 422, "date", "dia que não existe"), ({"semana": qua}, 422, "date", "semana que não começa na segunda"),
                                         ({"hora": "18:00"}, 422, "time", "hora sem dia"), ({"dia": qua, "hora": "25:00"}, 422, "time", "hora inválida"),
                                         ({"formato": "story"}, 400, None, "formato desconhecido"), ({"brand": R.CL_A3}, 404, None, "marca inativa"),
                                         ({"origem": "x:1"}, 400, None, "origem desconhecida"), ({"material": "sim"}, 400, None, "material que não é sim/não"), ({"id": "../x"}, 400, None, "id estranho")):
            st, b = adm(peca(9, **extra))
            ok(st == st_e and b.get("field") == campo, f"{nome} → {st_e}", f"{st} {b}")

        print("6.11 O que já existe e as ideias")
        T1, T2, T3, T4 = (R.uid(0x700 + i) for i in range(4))
        R.PAGES[T1] = R.post(T1, R.CL_B, "Meme do forno", "Agendado", data=R.utc(qua, "12:00"))
        R.PAGES[T2] = R.post(T2, R.CL_B, "Carrossel", "Planejado", data=R.utc(qua, "17:00"))
        R.PAGES[T2]["properties"]["Formato"] = {"type": "select", "select": {"name": "Feed"}}
        R.PAGES[T3] = R.post(T3, R.CL_B, "Stories do dia", None, data=qua)
        R.PAGES[T3]["properties"]["Formato"] = {"type": "select", "select": {"name": "Story"}}
        R.PAGES[T4] = R.post(T4, R.CL_A, "Post das 18h30", "Agendado", data=R.utc(qua, "18:30"))
        for t in (T1, T4):
            R.PAGES[t]["properties"]["Formato"] = {"type": "select", "select": None}
        expira(E)
        v = view()[1]
        fm = {p["id"]: p["formato"] for p in v["posts"]}
        ok(fm.get(T1) == "meme" and fm.get(T2) == "feed" and T3 not in fm, "posts do Notion ocupam a vaga: Formato, ou o título; Stories não contam", str(fm))
        ok({f"{1:016x}", T4} == set(v["clash"]), "rascunho e post da mesma marca a menos de 1 h → conflito", str(v["clash"]))
        db = sqlite3.connect(E.data("painel.sqlite"))
        with db:
            db.execute("INSERT INTO tarefas (id,tipo,titulo,post,brand,material,passos,esperado,estado,criado,at) VALUES ('aaaaaaaaaaaaaaaa','outro','t','',?,'[]','[]','','feito','x','x')", (R.CL_B,))
            refs = [{"id": str(i), "url": f"https://www.tiktok.com/@teste/video/{i}", "ideia": f"Ref {i}", "adaptacao": "Fazer com o forno."} for i in (11, 12)]
            db.execute("INSERT INTO tarefas_shortlists VALUES ('aaaaaaaaaaaaaaaa', ?, ?)", (json.dumps({"referencias": refs}), json.dumps({"11": {"decisao": "aprovada", "at": "x"}})))
        ideia = lambda: [i for i in view()[1]["ideas"] if i["origem"].startswith("meme:")]  # noqa: E731
        ok([(i["origem"], i["brand"], i["titulo"]) for i in ideia()] == [("meme:11", R.CL_B, "Ref 11")], "só a referência aprovada vira ideia, na marca dela", str(ideia()))
        adm(peca(4, brand=R.CL_B, formato="meme", origem="meme:11"))
        ok(ideia() == [], "ideia usada não é oferecida de novo")
        ok(adm({"action": "plano_apagar", "id": f"{4:016x}"})[0] == 200 and len(ideia()) == 1, "peça apagada → a ideia volta")
        datas = [d for d in json.load(open(os.path.join(H.RAIZ, "public", "api", "lib", "datas-2027.json"), encoding="utf-8"))["dates"]
                 if sem[0] <= d["date"] <= (D.fromisoformat(sem[-1]) + datetime.timedelta(days=6)).isoformat()]
        aberto = view()[1]["datesOpen"]
        ok(aberto == len(datas), "datas do ano sem resposta neste mês: contadas", f"{aberto} {len(datas)}")
        if datas:
            adm({"action": "data", "id": datas[0]["id"], "decision": "manter", "brands": [R.CL_A]})
            v = view()[1]
            ok([(d["id"], d["brands"]) for d in v["dates"]] == [(datas[0]["id"], [R.CL_A])] and v["datesOpen"] == aberto - 1, "data mantida aparece na semana, só para a marca escolhida")
        keep("planejamento.json", view()[1])
        guardado = R.PAGES[T1]["properties"].pop("Formato")
        expira(E)
        st, v = view()
        ok(st == 200 and T1 in {p["id"] for p in v["posts"]} and E.req("GET", f"week.php?start={sem[1]}", cookie=ck_a)[0] == 200,
           "coluna Formato sumiu do Notion → o plano abre e o calendário do cliente também", str(st))
        R.PAGES[T1]["properties"]["Formato"] = guardado
        expira(E)

        print("6.11 Mandar para o Notion")
        ids = [f"{i:016x}" for i in (1, 2, 3)]
        n0 = len(R.WRITES)
        st, b = adm({"action": "plano_enviar", "ids": ids})
        keep("plano-enviar.json", b)
        w = R.WRITES[n0:]
        ok(st == 200 and b == {"result": "ok", "enviadas": 2, "falhas": 0, "puladas": 1} and len(w) == 2, "2 com dia vão, a sem dia fica", f"{st} {b} {len(w)}")
        p = w[0][2]["properties"]
        ok(w[0][2]["parent"]["data_source_id"].replace("-", "") == R.DS["Posts"] and p["Status"] == {"select": {"name": "Planejado"}} and p["Formato"] == {"select": {"name": "Reel"}}
           and p["Plataforma"] == {"multi_select": [{"name": "IG Reel"}]} and p["Data"] == {"date": {"start": f"{qua}T18:00:00-03:00"}}
           and p["Cliente"]["relation"][0]["id"].replace("-", "") == R.CL_A and p["Título"]["title"][0]["text"]["content"] == "Bastidores da massa", "página certa: título, cliente, data, Planejado, formato, plataforma", str(p))
        corpo = [c["paragraph"]["rich_text"][0]["text"]["content"] for c in w[0][2].get("children", [])]
        ok(corpo == ["Referência: https://www.instagram.com/reel/TESTE/", "Material disponível: sim", "Abrir com o forno."] and "children" not in w[1][2], "referência, material e nota no corpo da página", str(corpo))
        st, sem_cli, _ = E.req("GET", f"week.php?start={sem[1]}", cookie=ck_a)
        txt = json.dumps(sem_cli, ensure_ascii=False)
        ok("Bastidores da massa" in txt and "Abrir com o forno" not in txt and "reel/TESTE" not in txt, "agora o cliente vê o post, mas não a nota nem a referência")
        v = view()[1]
        ok([x["id"] for x in v["pieces"]] == [ids[1]] and any(x["title"] == "Bastidores da massa" and x["formato"] == "reel" and x["status"] == "Planejado" for x in v["posts"]),
           "a peça sai dos rascunhos e aparece como post")
        feito = next(x for x in v["posts"] if x["title"] == "Bastidores da massa")
        def item():
            return E.req("GET", f"admin.php?view=item&id={feito['id']}", cookie=ck)[1]["item"]
        origem = f"plano:{ids[0]}"
        ok(item()["referencia"] == {"origem": origem, "link": "https://www.instagram.com/reel/TESTE/", "capa": False} and item()["foto"]["ref"] is None
           and feito["foto"] == {"id": feito["id"], "thumb": None, "capa": None, "ref": None}, "a página do post mostra a referência do plano; sem miniatura ainda", str(item()))
        with db:
            db.execute("INSERT INTO capas_links (link, capa, at) VALUES ('https://www.instagram.com/reel/TESTE/', '/9j/4AAQ', 'x')")
        ok(item()["referencia"]["capa"] is True and item()["foto"]["ref"] == origem and next(x for x in view()[1]["posts"] if x["id"] == feito["id"])["foto"]["ref"] == origem,
           "com a miniatura guardada, ela vira a foto do post", str(item()))
        ok(E.req("GET", f"admin.php?view=ideia_capa&o={origem}", cookie=ck_a)[0] == 401 and E.req("GET", "admin.php?view=ideia_capa&o=plano:" + "e" * 16, cookie=ck)[0] == 404,
           "miniatura da referência: só na sessão do Bruno")
        keep("item-post.json", E.req("GET", f"admin.php?view=item&id={feito['id']}", cookie=ck)[1])
        n0 = len(R.WRITES)
        st, b = adm({"action": "plano_enviar", "ids": ids})
        ok(b["enviadas"] == 0 and b["puladas"] == 3 and len(R.WRITES) == n0, "mandar de novo não cria nada", str(b))
        ok(adm(peca(1))[0] == 409 and adm({"action": "plano_apagar", "id": ids[0]})[0] == 409, "peça que já está no Notion não muda nem some pelo painel → 409")

        print("6.11 Falhas")
        adm(peca(5, dia=qua, hora="09:00"))
        R.FALHA_CRIAR.append(1)
        st, b = adm({"action": "plano_enviar", "ids": [f"{5:016x}"]})
        ok(st == 200 and b["result"] == "parcial" and b["falhas"] == 1, "Notion fora do ar → fica no rascunho", f"{st} {b}")
        R.FALHA_CRIAR.clear()
        # the page was created but the answer never came: the next press must find it
        X = R.uid(0x7F0)
        R.PAGES[X] = R.post(X, R.CL_A, "Peça 5", "Planejado", data=R.utc(qua, "09:00"))
        n0 = len(R.WRITES)
        st, b = adm({"action": "plano_enviar", "ids": [f"{5:016x}"]})
        ok(b["enviadas"] == 1 and len(R.WRITES) == n0 and db.execute("SELECT post FROM plano WHERE id = ?", (f"{5:016x}",)).fetchone()[0] == X,
           "resposta perdida: a segunda vez acha a página e não duplica", f"{b} {len(R.WRITES) - n0}")
        adm(peca(6, dia=qua, hora="07:00"))
        n0 = len(R.WRITES)
        with concurrent.futures.ThreadPoolExecutor(4) as ex:
            rs = list(ex.map(lambda _: adm({"action": "plano_enviar", "ids": [f"{6:016x}"]})[1], range(4)))
        ok(sum(r["enviadas"] for r in rs) == 1 and len(R.WRITES) == n0 + 1, "4 toques ao mesmo tempo → 1 página", str(rs))
        with db:
            db.execute("UPDATE plano SET dia = ? WHERE id = ?", (ontem, ids[1]))
        ok(adm({"action": "plano_enviar", "ids": [ids[1]]})[1]["puladas"] == 1, "rascunho com dia que já passou não vai")
        for c, nome in (([], "vazia"), (["x"], "id estranho"), ([f"{i:016x}" for i in range(11)], "11 peças"), ("tudo", "texto")):
            ok(adm({"action": "plano_enviar", "ids": c})[0] == 400, f"lista {nome} → 400")

        st, b = adm({"action": "plano_apagar", "id": ids[1]})
        keep("plano-apagar.json", b)
        ok(st == 200 and adm({"action": "plano_apagar", "id": ids[1]})[0] == 200, "apagar duas vezes dá o mesmo resultado")
        limpa_limite()
        cods = {adm(peca(8, ideia=f"v{i}"))[0] for i in range(35)}
        ok(cods == {200} and adm({"action": "plano_enviar", "ids": [f"{8:016x}"]})[0] == 200, "35 edições de rascunho não gastam o limite de escritas no Notion", str(cods))
        audit = open(E.data("audit.log"), encoding="utf-8").read()
        ok("admin_plano_enviar" in audit and "Bastidores" not in audit, "audit.log: ações sem o texto das ideias")
        db.close()
    finally:
        E.close()
    r = subprocess.run(["node", os.path.join("scripts", "check-contract.mjs"), f"--dir={OUT}"], cwd=H.RAIZ, capture_output=True, text=True, encoding="utf-8")
    n = len(os.listdir(os.path.join(OUT, "admin")))
    ok(r.returncode == 0 and n == 5, f"contrato com as respostas reais do PHP ({n})", (r.stdout + r.stderr)[-900:])
    shutil.rmtree(OUT, ignore_errors=True)
    print(f"\n{'✓ Planejamento: tudo passou.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s).'}")
    return 1 if H.FALHAS else 0


def expira(E):
    """Forget the cached Notion copies, as if a minute had passed."""
    for raiz, _, files in os.walk(E.data("cache")):
        for f in files:
            if f.startswith(("posts_", "formatos_")):
                os.remove(os.path.join(raiz, f))


if __name__ == "__main__":
    sys.exit(main())
