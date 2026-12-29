#!/usr/bin/env python3
"""Steps 6.9.2.2 + 6.9.2.7.4 (perfis, links guardados), 6.9.3.2 (tarefa manual), 6.9.3.4 (sugestão usada), 6.9.3.5 (editar post),
6.9.3.6 (Planejamento abre na hora), 6.10 (revisão semanal) and 6.11 (ideias e horários perguntados ao cliente).

  python tools/test_combinar.py

Fake Notion (test_requests.py), temp private folder, real PHP. Nothing real is touched.
"""
import datetime
import json
import os
import shutil
import sys
import tempfile
import time

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402
from test_plano import criada  # noqa: E402

TOKEN, PIN, WORKER = "AdminTesteToken0123456789abcdefghijklmnopq", "4321", "w" * 40
OUT = tempfile.mkdtemp(prefix="painel_combinar_")
SUG = R.uid(0x700)
D = datetime.date


def keep(name, obj):
    os.makedirs(os.path.dirname(os.path.join(OUT, name)), exist_ok=True)
    json.dump(obj, open(os.path.join(OUT, name), "w", encoding="utf-8"), ensure_ascii=False)


def main():
    R.criada = criada
    for p in R.PAGES.values():
        if p["parent"]["data_source_id"].replace("-", "") == R.DS["Posts"]:
            p["properties"]["Formato"] = {"type": "select", "select": None}
    R.PAGES[SUG] = {"id": R.dashed(SUG), "in_trash": False, "created_time": "2026-12-01T12:00:00.000Z", "parent": {"type": "data_source_id", "data_source_id": R.dashed(R.DS["Sugestões"])},
                    "properties": {"Título": {"type": "title", "title": [{"plain_text": "Teste: bastidores"}]}, "Cliente": R.rel(R.CL_A), "Tipo": R.sel("Reel"), "Status": R.sel("Recebida"),
                                   "Link": {"type": "url", "url": None}, "Nota": R.rt("Mostrar a cozinha"), "Post gerado": R.rel(),
                                   "Criado em": {"type": "created_time", "created_time": "2026-12-01T12:00:00.000Z"}}}
    E = H.Env({})
    try:
        E.write_secrets({"admin": {"token": TOKEN, "pin": PIN}, "worker_key": WORKER})
        ck = (E.req("POST", "admin.php", {"action": "login", "token": TOKEN, "pin": PIN}, headers=E.BOA)[2].get("Set-Cookie") or "").split(";")[0]
        ck_a, ck_b = E.login(R.TOK_A, "1357"), E.login(R.TOK_B, "2468")
        hoje = R.HOJE
        seg = hoje - datetime.timedelta(days=hoje.weekday())
        prox = (seg + datetime.timedelta(days=7)).isoformat()
        mes = (seg + datetime.timedelta(days=10)).strftime("%Y-%m")

        def adm(acao, cookie=None, **k):
            return E.post("admin.php", {"action": acao, **k}, cookie or ck)

        def ver(q, cookie=None):
            st, b, _ = E.req("GET", "admin.php?view=" + q, cookie=cookie or ck)
            return st, b

        def plano():
            return ver(f"planejamento&mes={mes}")[1]

        def pc(**corpo):
            st, b, _ = E.req("POST", "tasks.php", corpo, headers={"X-Worker-Key": WORKER})
            return st, b

        def cli(corpo=None, cookie=None):
            if corpo is None:
                st, b, _ = E.req("GET", "combinar.php", cookie=cookie or ck_a)
                return st, b
            return E.post("combinar.php", corpo, cookie or ck_a)

        def limpa():
            d = E.data("ratelimit")
            for f in os.listdir(d) if os.path.isdir(d) else []:
                os.remove(os.path.join(d, f))

        print("6.9.2.7.4 Colar link")
        n0 = len(R.WRITES)
        st, b = adm("guardar", brand=R.CL_A, link="https://www.instagram.com/reel/TESTE1/?igsh=abc", nota="  Mesmo corte,\n no balcão ")
        ok(st == 200 and b["item"]["link"] == "https://www.instagram.com/reel/TESTE1" and b["item"]["rede"] == "instagram" and b["item"]["usada"] is False, "link do Instagram guardado, sem o rastreio", f"{st} {b}")
        keep("admin/guardar.json", b)
        g = b["item"]["id"]
        adm("guardar", brand=R.CL_A, link="http://instagram.com/reel/TESTE1/?utm=2", nota="outra")
        st, b = adm("guardar", brand=R.CL_A, link="https://www.instagram.com/reel/TESTE1/?igsh=zzz", nota="Mesmo corte, no balcão")
        ok(b["item"]["id"] == g, "o mesmo link de novo só troca a nota")
        adm("guardar", brand=R.CL_A, link="https://www.youtube.com/watch?v=ABCDEFGHIJK&t=30s")
        adm("guardar", brand=R.CL_B, link="https://www.tiktok.com/@teste/video/1", nota="Do B")
        ok(adm("guardar", brand=R.CL_A, link="https://evil.example/x")[0] == 422 and adm("guardar", brand=R.CL_A3, link="https://youtu.be/x")[0] == 404, "site estranho → 422; marca inativa → 404")
        v = plano()
        mine = [x for x in v["guardados"] if x["brand"] == R.CL_A]
        ok({x["link"] for x in mine} >= {"https://www.instagram.com/reel/TESTE1", "https://www.youtube.com/watch?v=ABCDEFGHIJK"}, "Planejamento lista os links da marca; o YouTube guarda só o vídeo", str(mine))
        ideia = next((i for i in v["ideas"] if i["origem"] == f"link:{g}"), None)
        ok(ideia and ideia["titulo"] == "Mesmo corte, no balcão" and ideia["link"].endswith("TESTE1"), "o link vira opção ao criar uma peça", str(v["ideas"])[:300])
        st, b = adm("plano", id="a" * 16, brand=R.CL_A, semana=prox, formato="reel", ideia="Corte no balcão", link=ideia["link"], origem=ideia["origem"])
        v = plano()
        ok(st == 200 and next(x for x in v["guardados"] if x["id"] == g)["usada"] is True and not [i for i in v["ideas"] if i["origem"] == f"link:{g}"], "virou rascunho: marcado como usado e não é oferecido de novo", f"{st} {b}")
        x = next(x for x in v["guardados"] if x["brand"] == R.CL_B)["id"]
        ok(adm("guardar_apagar", id=x)[0] == 200 and all(y["id"] != x for y in plano()["guardados"]), "apagar um link")

        print("6.9.2.2 Perfis")
        for link, rede, nome in (("https://www.youtube.com/@TesteCanal/shorts", "youtube", "@testecanal"), ("https://www.tiktok.com/@Teste.B?lang=pt", "tiktok", "teste.b"),
                                 ("https://instagram.com/teste_c/", "instagram", "teste_c"), ("https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv", "youtube", "channel/UCabcdefghijklmnopqrstuv")):
            st, b = adm("perfil", brand=R.CL_A, link=link)
            ok(st == 200 and (b["item"]["rede"], b["item"]["nome"]) == (rede, nome), f"perfil do {rede}: {nome}", f"{st} {b}")
        keep("admin/perfil.json", b)
        for link in ("https://www.instagram.com/reel/ABC/", "https://www.instagram.com/explore", "https://www.youtube.com/watch?v=x", "https://www.pinterest.com/teste", "https://www.tiktok.com/@teste/video/123"):
            ok(adm("perfil", brand=R.CL_A, link=link)[0] == 422, f"não é perfil → 422 ({link[12:40]})")
        adm("perfil", brand=R.CL_A, link="https://www.youtube.com/@testecanal")
        adm("perfil", brand=R.CL_B, link="https://www.youtube.com/@testecanal")
        ps = [p for p in plano()["perfis"] if p["brand"] == R.CL_A]
        ok(len(ps) == 4, "o mesmo perfil não entra duas vezes", str(len(ps)))
        tk = next(p for p in ps if p["rede"] == "tiktok")
        adm("perfil_ativo", id=tk["id"], on=False)
        st, b = pc(action="perfis")
        ok(st == 200 and {(p["rede"], p["nome"]) for p in b["perfis"]} == {("youtube", "@testecanal"), ("instagram", "teste_c"), ("youtube", "channel/UCabcdefghijklmnopqrstuv")} and "brand" not in json.dumps(b),
           "o computador recebe só os ligados, uma vez cada, sem marca", str(b))
        ok(pc(action="perfis_lidos", perfis=[{"rede": "youtube", "nome": "@testecanal", "videos": 12}, {"rede": "instagram", "nome": "teste_c", "videos": None, "erro": "O Instagram pediu login"}])[1] == {"ok": 3}, "o computador conta o que leu")
        pc(action="perfis_lidos", perfis=[{"rede": "youtube", "nome": "@testecanal", "videos": None, "erro": "Sem resposta"}])
        st, b = pc(action="perfis", brand=R.CL_B)
        ok(st == 200 and all(p["rede"] == "youtube" for p in b["perfis"]) and len(b["perfis"]) < 3 and pc(action="perfis", brand="x")[0] == 400, "busca de memes: o PC recebe só os perfis da marca pedida", str(b))
        p = next(p for p in plano()["perfis"] if p["brand"] == R.CL_A and p["nome"] == "@testecanal")
        ok(p["lido"] and p["videos"] == 12 and p["erro"] == "Sem resposta", "uma leitura que falha mantém a data da última boa", str(p))
        ok(pc(action="perfis_lidos", perfis=[{"rede": "x", "nome": "y", "videos": 1}])[0] == 400, "leitura estranha → 400")
        ok(adm("perfil_apagar", id=tk["id"])[0] == 200 and len([p for p in plano()["perfis"] if p["brand"] == R.CL_A]) == 3, "remover um perfil")
        for q in ("week.php?start=" + prox, "suggestions.php", "combinar.php"):
            ok("testecanal" not in json.dumps(E.req("GET", q, cookie=ck_a)[1]), f"o cliente não vê perfis nem links ({q.split('?')[0]})")
        ok(len(R.WRITES) == n0, "nada disso escreveu no Notion")

        print("6.9.3.2 Tarefa manual")
        st, b = adm("tarefa", tipo="outro", manual=True, title="Teste: comprar fita", passos=["Comprar"])
        t = b["task"]
        ok(st == 200 and t["manual"] is True and t["estado"] == "fila", "tarefa manual criada", f"{st} {b}")
        keep("admin/tarefa.json", b)
        ok(pc(action="claim")[1] == {"task": None}, "o computador nunca pega a manual")
        ok(next(x for x in ver("hoje")[1]["tasks"] if x["id"] == t["id"])== {"id": t["id"], "title": t["title"], "brand": t["brand"], "post": t["post"], "revisar": 0}, "Hoje: aparece em Suas tarefas")
        ok(all(adm("tarefa", tipo=x, title="x", passos=["y"])[0] == 400 for x in ("render", "exportar", "publicar", "medir")), "os tipos que ninguém fazia não existem mais → 400")
        st, b = adm("tarefa_feito", id=t["id"])
        ok(st == 200 and b["task"]["estado"] == "feito" and b["task"]["passo"] == 1, "Feito → feita", f"{st} {b}")
        ok(adm("tarefa_feito", id=t["id"])[0] == 409, "de novo → 409")
        a = adm("tarefa", tipo="outro", title="Teste: render", passos=["Renderizar"])[1]["task"]
        ok(a["manual"] is False and pc(action="claim")[1]["task"]["id"] == a["id"] and adm("tarefa_feito", id=a["id"])[0] == 409, "a automática vai para o computador; rodando, não dá para marcar Feito")
        ok(adm("tarefa", tipo="n8n", manual=True, title="x", passos=["y"])[0] == 400, "n8n nunca é manual → 400")

        print("6.11 Ideia para o cliente")
        n0 = len(R.WRITES)
        ok(cli() == (200, {"ideias": [], "enquetes": []}), "antes de perguntar, o cliente não vê nada", str(cli()))
        st, b = adm("plano_cliente", id="a" * 16, on=True, texto="A equipe corta a peça no balcão. Topam?")
        ok(st == 200 and b["item"]["cliente"] == "enviada", "Bruno pergunta", f"{st} {b}")
        keep("admin/plano-cliente.json", b)
        st, b = cli()
        keep("combinar/combinar.json", b)
        ok(b["ideias"][0]["titulo"] == "Corte no balcão" and "instagram" not in json.dumps(b), "o cliente vê título, semana e o texto; nunca o link nem a nota", str(b))
        ok(cli(cookie=ck_b)[1]["ideias"] == [], "outro cliente não vê")
        ok(cli({"tipo": "ideia", "id": "a" * 16, "resposta": "aprovada"}, ck_b)[0] == 403, "outro cliente não responde → 403")
        ok(cli({"tipo": "ideia", "id": "a" * 16, "resposta": "ajuste"})[0] == 422, "pedir mudança sem dizer o quê → 422")
        st, b = cli({"tipo": "ideia", "id": "a" * 16, "resposta": "ajuste", "comentario": "Sem mostrar preço"})
        keep("combinar/resposta.json", b)
        ok(st == 200 and b["ideias"][0]["estado"] == "ajuste", "o cliente pede mudança", f"{st} {b}")
        ok([n for n in ver("hoje")[1]["needs"] if n["kind"] == "ideia" and "Sem mostrar preço" in n["detail"]], "aparece em Precisa de você")
        cli({"tipo": "ideia", "id": "a" * 16, "resposta": "aprovada"})
        pc_ = next(p for p in plano()["pieces"] if p["id"] == "a" * 16)
        ok(pc_["cliente"] == "aprovada" and not [n for n in ver("hoje")[1]["needs"] if n["kind"] == "ideia"], "mudou de ideia: aprovada, e sai de Precisa de você", str(pc_))
        base = {"id": "a" * 16, "brand": R.CL_A, "semana": prox, "formato": "reel"}
        adm("plano", **base, ideia="Corte no balcão", nota="só minha")
        ok(next(p for p in plano()["pieces"] if p["id"] == "a" * 16)["cliente"] == "aprovada", "mudar a nota não perde a aprovação")
        adm("plano", **base, ideia="Outra ideia")
        ok(next(p for p in plano()["pieces"] if p["id"] == "a" * 16)["cliente"] is None and cli()[1]["ideias"] == [], "mudar o título → volta a ser só do Bruno")
        ok(len(R.WRITES) == n0, "nada disso escreveu no Notion")

        print("6.11 Horário da gravação")
        limpa()
        livre = [f"{R.dia(n)}T{h}" for n, h in ((22, "09:00"), (23, "14:00"), (24, "10:30"))]
        st, b = adm("enquete", brand=R.CL_A, titulo="Gravação de janeiro", minutos=120, endereco="Rua Exemplo, 1", opcoes=[f"{R.D_CONF}T15:00", livre[0]])
        ok(st == 409 and "choca com" in b["message"], "horário em cima de outra gravação → avisa qual", f"{st} {b}")
        json.dump({"events": [{"title": "Dentista", "start": f"{R.dia(23)}T14:30:00-03:00", "end": f"{R.dia(23)}T15:00:00-03:00"}]}, open(E.data("gcal_busy.json"), "w", encoding="utf-8"))
        st, b = adm("enquete", brand=R.CL_A, titulo="Gravação de janeiro", minutos=120, opcoes=livre[:2])
        ok(st == 409 and "Dentista" in b["message"], "horário em cima da agenda do Bruno → avisa", f"{st} {b}")
        for op, nome in ((livre[:1], "uma opção só"), ([livre[0], livre[0]], "opção repetida"), ([livre[0], f"{R.dia(-1)}T10:00"], "dia que passou"), ([livre[0], "amanhã"], "texto")):
            ok(adm("enquete", brand=R.CL_A, titulo="G", minutos=60, opcoes=op)[0] == 422, f"{nome} → 422")
        st, b = adm("enquete", brand=R.CL_A, titulo="Gravação de janeiro", minutos=120, endereco="Rua Exemplo, 1", opcoes=[livre[2], livre[0]])
        ok(st == 200 and b["item"]["opcoes"] == [f"{livre[0]}:00-03:00", f"{livre[2]}:00-03:00"], "pergunta criada, em ordem", f"{st} {b}")
        keep("admin/enquete.json", b)
        e = b["item"]["id"]
        ok(cli()[1]["enquetes"][0]["id"] == e and cli(cookie=ck_b)[1]["enquetes"] == [], "só o cliente certo vê")
        ok(adm("enquete_marcar", id=e)[0] == 409, "não dá para marcar sem resposta")
        ok(cli({"tipo": "enquete", "id": e, "opcao": 0}, ck_b)[0] == 403 and cli({"tipo": "enquete", "id": e, "opcao": 5})[0] == 400 and cli({"tipo": "enquete", "id": e, "opcao": -1})[0] == 422,
           "outro cliente 403; opção que não existe 400; nenhuma sem explicar 422")
        cli({"tipo": "enquete", "id": e, "opcao": -1, "comentario": "Só de manhã"})
        ok([n for n in ver("hoje")[1]["needs"] if n["kind"] == "enquete" and "Só de manhã" in n["detail"]] and adm("enquete_marcar", id=e)[0] == 409, "nenhum serviu → Precisa de você, sem Marcar")
        st, b = cli({"tipo": "enquete", "id": e, "opcao": 1})
        ok(st == 200 and b["enquetes"][0]["escolha"] == 1 and len(R.WRITES) == n0, "escolheu: nada no Notion ainda", f"{st} {b}")
        hj = ver("hoje")[1]
        keep("admin/hoje.json", hj)
        ok([n for n in hj["needs"] if n["kind"] == "enquete" and "Falta marcar" in n["detail"]], "Precisa de você: falta marcar")
        st, b = adm("enquete_marcar", id=e)
        ok(st == 200 and len(R.WRITES) == n0 + 1, "Marcar → uma gravação no Notion", f"{st} {b}")
        props = R.WRITES[-1][2]["properties"]
        ok(props["Status"]["select"]["name"] == "Confirmada" and props["Data"]["date"] == {"start": f"{livre[2]}:00-03:00", "end": f"{R.dia(24)}T12:30:00-03:00"}, "com data, fim e Confirmada", str(props))
        keep("admin/enquete-marcar.json", b)
        ok(adm("enquete_marcar", id=e)[0] == 409 and len(R.WRITES) == n0 + 1, "tocar de novo não cria outra")
        ok(cli()[1]["enquetes"] == [] and cli({"tipo": "enquete", "id": e, "opcao": 0})[1]["result"] == "encerrada", "depois de marcada, a pergunta some; resposta atrasada → encerrada")

        print("6.9.3.4 Sugestão usada")
        limpa()
        dia = (D.fromisoformat(prox) + datetime.timedelta(days=2)).isoformat()
        origem = next(i for i in plano()["ideas"] if i["origem"] == f"cliente:{SUG}")
        adm("plano", id="b" * 16, brand=R.CL_A, semana=prox, formato="reel", ideia=origem["titulo"], dia=dia, origem=origem["origem"])
        ok(R.PAGES[SUG]["properties"]["Status"]["select"]["name"] == "Recebida", "em rascunho, a sugestão ainda não muda")
        st, b = adm("plano_enviar", ids=["b" * 16])
        ok(st == 200 and b["enviadas"] == 1 and R.PAGES[SUG]["properties"]["Status"]["select"]["name"] == "Vai virar post" and len(R.PAGES[SUG]["properties"]["Post gerado"]["relation"]) == 1,
           "Mandar → 'Vai virar post', ligada ao post", f"{st} {b}")
        s = next(x for x in E.req("GET", "suggestions.php", cookie=ck_a)[1]["items"] if x["id"] == SUG)
        ok(s["status"] == "vai_virar_post", "o cliente já vê", str(s))

        print("6.9.3.5 Editar post")
        limpa()
        novo = next(i for i, p in R.PAGES.items() if p["parent"]["data_source_id"].replace("-", "") == R.DS["Posts"] and i != R.P_A)
        item = ver(f"item&id={novo}")[1]["item"]
        antes = {"title": item["title"], "caption": item["caption"]}
        n0 = len(R.WRITES)
        st, b = adm("editar", id=novo, antes=antes, novo={"title": "Teste: novo título", "caption": "Legenda nova\ncom 2 linhas"})
        keep("admin/editar.json", b)
        ok(st == 200 and b["reaberto"] is False and set(R.WRITES[-1][2]["properties"]) == {"Título", "Legenda"} and len(R.WRITES) == n0 + 1, "título e legenda: só esses campos vão ao Notion", f"{st} {b}")
        ok(ver(f"item&id={novo}")[1]["item"]["caption"] == "Legenda nova\ncom 2 linhas", "a página já mostra")
        st, b = adm("editar", id=novo, antes=antes, novo={"title": "Outro"} | {"caption": "x"})
        ok(st == 409 and len(R.WRITES) == n0 + 1, "mudou no Notion enquanto isso → 409, nada escrito", f"{st} {b}")
        ok(adm("editar", id=novo, antes={"status": "x"}, novo={"status": "Publicado"})[0] == 400, "outro campo → 400")
        ok(adm("editar", id=novo, antes={"driveUrl": None}, novo={"driveUrl": "https://evil.example/v"})[0] == 422, "link de outro site → 422")
        adm("status", id=novo, status="Aprovado")
        d1 = f"{dia}T18:30"
        st, b = adm("editar", id=novo, antes={"date": item["start"]}, novo={"date": d1})
        ok(st == 200 and b["reaberto"] is False and b["item"]["status"] == "Aprovado" and b["item"]["approved"] is True and b["item"]["start"] == f"{d1}:00-03:00", "post aprovado com data nova → continua aprovado", f"{st} {b}")
        st, b = adm("agendar", id=novo, antes=f"{d1}:00-03:00", date=f"{dia}T19:00")
        keep("admin/agendar.json", b)
        ok(st == 200 and b["item"]["status"] == "Agendado" and set(R.WRITES[-1][2]["properties"]) == {"Data", "Status"}, "Agendar: hora e Status numa escrita só", f"{st} {b}")
        ok(adm("agendar", ck_a, id=novo, antes=f"{dia}T19:00:00-03:00", date=d1)[0] == 401, "cliente não agenda → 401")
        d1 = f"{dia}T19:00"
        st, b = adm("editar", id=novo, antes={"driveUrl": item["driveUrl"]}, novo={"driveUrl": "https://drive.google.com/file/d/outro/view"})
        ok(st == 200 and b["reaberto"] is True and b["item"]["status"] == "Para aprovar" and b["item"]["approved"] is False, "com vídeo novo → volta para aprovação", f"{st} {b}")
        st, b = adm("editar", id=novo, antes={"driveUrl": "https://drive.google.com/file/d/outro/view"}, novo={"driveUrl": item["driveUrl"]})
        ok(st == 200, "o link volta ao que era", f"{st} {b}")
        adm("status", id=novo, status="Aprovado")
        st, b = adm("editar", id=novo, antes={"title": "Teste: novo título"}, novo={"title": "Teste: título final"})
        ok(b["reaberto"] is False and b["item"]["status"] == "Aprovado", "só o título → continua aprovado")
        adm("status", id=novo, status="Publicado")
        ok(adm("editar", id=novo, antes={"date": f"{d1}:00-03:00"}, novo={"date": dia})[0] == 409, "post que já saiu não muda de data → 409")
        ok(adm("editar", id=R.CL_A, antes={"title": "Login A"}, novo={"title": "x"})[0] == 404, "página que não é post → 404")
        ok(adm("editar", ck_a, id=novo, antes={"title": "x"}, novo={"title": "y"})[0] == 401, "cliente não edita → 401")
        adm("status", id=novo, status="Aprovado")

        print("6.10 Revisão semanal")
        limpa()
        st, v = ver("revisao")
        keep("admin/revisao.json", v)
        ok(st == 200 and v["semana"] == prox, "abre na semana que vem", f"{st} {str(v)[:200]}")
        a = next(m for m in v["marcas"] if m["key"] == R.CL_A)
        ok([p["id"] for p in a["pecas"]] == [novo] and a["pecas"][0]["falta"] == ["vídeo"], "mostra as peças e o que falta", str(a["pecas"]))
        ok([p["id"] for p in a["rascunhos"]] == ["a" * 16], "e os rascunhos da semana")
        keys = [m["key"] for m in v["marcas"]]
        ok(adm("revisao_ordem", marcas=keys[::-1])[0] == 200 and [m["key"] for m in ver("revisao")[1]["marcas"]] == keys[::-1], "a ordem é do Bruno")
        nova = R.uid(0xD9)
        R.PAGES[nova] = R.cliente(nova, "Marca Nova", "", "", conta=R.CL_B)
        for f in os.listdir(E.data("cache")):
            if f.startswith("client"):
                os.remove(E.data("cache", f))
        ok([m["key"] for m in ver("revisao")[1]["marcas"]] == keys[::-1] + [nova], "marca nova no Notion entra no fim, sem mexer no código")
        adm("revisao_feita", brand=R.CL_A, semana=prox, on=True)
        ok(next(m for m in ver("revisao")[1]["marcas"] if m["key"] == R.CL_A)["feita"], "marca revisada")
        adm("revisao_feita", brand=R.CL_A, semana=prox, on=False)
        ok(next(m for m in ver("revisao")[1]["marcas"] if m["key"] == R.CL_A)["feita"] is None, "e desfaz")
        ok(ver("revisao&semana=2026-01-01")[0] == 400 and adm("revisao_ordem", marcas=keys)[0] == 400, "semana inválida e lista incompleta → 400")

        print("6.9.3.6 Planejamento abre com a última cópia")
        plano()
        arq = E.data("cache", f"posts_{R.CL_A}.json")
        c = json.load(open(arq, encoding="utf-8"))
        c["fetchedAt"] = int(time.time()) - 7200
        for k in ("patched", "patchedAt", "expiredAt"):
            c.pop(k, None)
        json.dump(c, open(arq, "w", encoding="utf-8"))
        R.PAGES[novo]["properties"]["Título"] = {"type": "title", "title": [{"plain_text": "Teste: mudou no Notion"}]}
        v = plano()
        ok(v["atualizando"] is True and "mudou no Notion" not in json.dumps(v, ensure_ascii=False), "cópia de 2 h → aparece na hora, avisando que está atualizando")
        time.sleep(1)
        v = plano()
        keep("admin/planejamento.json", v)
        ok("mudou no Notion" in json.dumps(v, ensure_ascii=False) and v["atualizando"] is False, "na próxima já veio do Notion")
        c = json.load(open(arq, encoding="utf-8"))
        c["fetchedAt"] = int(time.time()) - 7200
        json.dump(c, open(arq, "w", encoding="utf-8"))
        R.PAGES[novo]["properties"]["Título"] = {"type": "title", "title": [{"plain_text": "Teste: outra vez"}]}
        ok("outra vez" in json.dumps(ver("quadro")[1], ensure_ascii=False), "as outras páginas continuam lendo o Notion de verdade")

        good, log = H.contract(OUT)
        ok(good, "as respostas seguem o contrato", log)
    finally:
        E.close()
        shutil.rmtree(E.priv, ignore_errors=True)
        shutil.rmtree(OUT, ignore_errors=True)
    print("✓ tudo certo" if not H.FALHAS else f"✗ {len(H.FALHAS)} falha(s)")
    sys.exit(1 if H.FALHAS else 0)


if __name__ == "__main__":
    main()
