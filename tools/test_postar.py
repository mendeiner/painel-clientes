#!/usr/bin/env python3
"""Hoje → "Postar" (Story and Reel): phone → panel → Instagram, end to end, WITHOUT the real Instagram, Notion or Drive.

  python tools/test_postar.py

PHP's built-in server + the fake Notion and the fake Instagram of test_publicar.py. Fake data only.
"""
import datetime
import glob
import json
import os
import shutil
import sqlite3
import sys
import threading
import urllib.error
import urllib.request
from http.server import ThreadingHTTPServer

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
import test_publicar as P  # noqa: E402
from harness3 import R, ok  # noqa: E402

IG, MB = P.IG, 1048576
SITE = "https://brunoedita.com.br/painel/api/"


def video(tamanho, marca=b"isom"):
    return b"\0\0\0\x18ftyp" + marca + bytes(i % 251 for i in range(tamanho - 12))


def criada(corpo):
    """A new Posts page, as Notion answers it: every property of the database, the sent ones filled."""
    pg = R.post(R.uid(next(NOVOS)), R.CL_A, "", None)
    pg["parent"]["data_source_id"] = corpo["parent"]["data_source_id"]
    pr = pg["properties"]
    pr["Link Drive"], pr["Link publicado"], pr["Instagram ID"] = {"type": "url", "url": None}, {"type": "url", "url": None}, R.rt("")
    for k, v in corpo["properties"].items():
        pr[k] = R.ler_valor(v)
    return pg


NOVOS = iter(range(0xA00, 0xAFF))

def main():
    R.criada = criada
    fake = ThreadingHTTPServer(("127.0.0.1", 0), P.Fake)
    threading.Thread(target=fake.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{fake.server_address[1]}"
    E = H.Env({}, env={"PAINEL_TEST_INSTAGRAM": origin, "PAINEL_TEST_DRIVE": origin})
    agora = [datetime.datetime(2027, 3, 10, 10, 0, 5, tzinfo=R.SP)]
    P.AGORA = agora
    E.write_secrets({"cron_key": P.CK, "admin": P.ADMIN, "pipeline_brands": [R.CL_A, R.CL_A2],
                     "instagram": {R.CL_A: {"user_id": P.USER, "token": P.TOKEN}}})

    def relogio(minutos=0):
        agora[0] += datetime.timedelta(minutes=minutos)
        with open(os.path.join(E.priv, "now.txt"), "w") as f:
            f.write(agora[0].strftime("%Y-%m-%dT%H:%M:%S"))

    def cron(minutos=0):
        relogio(minutos)
        for f in glob.glob(E.data("cache", "*.json")):
            os.remove(f)
        out = {}
        for job in ("publicar", "regras"):
            st, b, _ = E.req("GET", f"cron.php?job={job}", headers={"X-Cron-Key": P.CK})
            assert st == 200, f"cron {st} {b}"
            out[job] = b["jobs"][job]
        return out

    def op(nome, corpo):
        return E.post(f"postar.php?op={nome}", corpo, ck)

    def parte(i, de, dados, cookie=None, cab=None):
        r = urllib.request.Request(E.base + f"postar.php?op=parte&id={i}&de={de}", data=dados, method="POST",
                                   headers={"Content-Type": "application/octet-stream", "Cookie": ck if cookie is None else cookie, **(E.BOA if cab is None else cab)})
        try:
            with urllib.request.urlopen(r, timeout=30) as x:
                return x.status, json.loads(x.read())
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read() or b"{}")

    n = iter(range(1, 999))

    def chave():
        return f"chave-de-teste-{next(n):04d}"

    def comeca(dados, quando=None, titulo="", brand=R.CL_A, key=None):
        return op("inicio", {"key": key or chave(), "brand": brand, "tamanho": len(dados), "titulo": titulo, "quando": quando})

    def envia(dados, **k):
        st, b = comeca(dados, **k)
        assert st == 200, f"{st} {b}"
        for de in range(0, len(dados), MB):
            s, x = parte(b["id"], de, dados[de:de + MB])
            assert s == 200, f"{s} {x}"
        st, x = op("fim", {"id": b["id"]})
        return st, x.get("envio", x), b["id"]

    def reel(dados, capa=b"", legenda="", key=None, **k):
        return op("inicio", {"key": key or chave(), "brand": R.CL_A, "tamanho": len(dados), "titulo": "", "quando": None, "formato": "reel", "legenda": legenda, "capa": len(capa), **k})

    def parte_capa(i, de, dados):
        r = urllib.request.Request(E.base + f"postar.php?op=parte&id={i}&de={de}&capa=1", data=dados, method="POST", headers={"Content-Type": "application/octet-stream", "Cookie": ck, **E.BOA})
        with urllib.request.urlopen(r, timeout=30) as x:
            return json.loads(x.read())["recebido"]

    def link(post):
        return R.PAGES[post]["properties"]["Link Drive"]["url"]

    def baixa(url, cab=None, metodo="GET"):
        r = urllib.request.Request(url.replace(SITE, E.base), headers=cab or {}, method=metodo)
        try:
            with urllib.request.urlopen(r, timeout=30) as x:
                return x.status, x.read(), dict(x.headers)
        except urllib.error.HTTPError as e:
            return e.code, e.read(), dict(e.headers)

    def lista():
        st, b, _ = E.req("GET", "postar.php", cookie=ck)
        assert st == 200, b
        return b

    def estado(i):
        return next((x for x in lista()["envios"] if x["id"] == i), {}).get("estado")

    def notion(post, campo="Status"):
        return (R.PAGES[post]["properties"][campo]["select"] or {}).get("name")

    def sql(q, *a):
        db = sqlite3.connect(E.data("painel.sqlite"))
        try:
            r = db.execute(q, a).fetchall()
            db.commit()
            return r
        finally:
            db.close()

    try:
        relogio()
        st, b, h = E.req("POST", "admin.php", {"action": "login", **P.ADMIN}, headers=E.BOA)
        ck = (h.get("Set-Cookie") or "").split(";")[0]
        cron()
        relogio(2)   # the panel never publishes what was due before it first saw the account

        print("Quem pode")
        ok(E.req("GET", "postar.php")[0] == 401, "sem login → 401")
        ok(E.req("POST", "postar.php?op=inicio", {}, headers=E.BOA)[0] == 401, "enviar sem login → 401")
        ok(E.req("POST", "postar.php?op=inicio", {}, cookie=ck, headers={"X-Painel": "1"})[0] == 403, "sem Origin → 403")
        ck_cliente = E.login(R.TOK_A, "1357")
        ok(E.req("GET", "postar.php", cookie=ck_cliente)[0] == 401, "sessão de cliente → 401")
        m = lista()["marcas"]
        ok([x["key"] for x in m] == [R.CL_A] and m[0]["color"].startswith("#"), "só marcas com Instagram conectado", str(m))
        v = video(int(2.5 * MB))
        ok(comeca(v, brand=R.CL_A2)[0] == 404, "marca sem Instagram → recusada")

        print("Um vídeo, agora")
        key = chave()
        st, b = comeca(v, titulo="salmão", key=key)
        i = b["id"]
        ok(st == 200 and b["recebido"] == 0 and b["parte"] == MB, "início")
        ok(parte(i, 0, v[:MB], cookie="")[0] == 401 and parte(i, 0, v[:MB], cab={"X-Painel": "1"})[0] == 403, "parte sem login ou de outro site → recusada")
        ok(parte(i, 0, v[:MB])[1]["recebido"] == MB, "primeira parte")
        ok(parte(i, 0, v[:MB])[1]["recebido"] == MB, "parte repetida: ignorada")
        ok(parte(i, 2 * MB, v[2 * MB:])[1]["recebido"] == MB, "parte adiantada: não grava, diz onde está")
        st, b = op("fim", {"id": i})
        ok(st == 409 and b["recebido"] == MB, "fim antes da hora → 409 com o que chegou", str(b))
        st, b = comeca(v, titulo="salmão", key=key)
        ok(b["id"] == i and b["recebido"] == MB, "sinal caiu: a mesma chave continua de onde parou")
        parte(i, MB, v[MB:2 * MB])
        ok(parte(i, 2 * MB, v[2 * MB:] + b"xx")[0] == 400, "mais bytes que o combinado → recusado")
        parte(i, 2 * MB, v[2 * MB:])
        antes = len(R.WRITES)
        st, b = op("fim", {"id": i})
        e = b["envio"]
        post = e["post"]
        pr = R.PAGES[post]["properties"]
        ok(st == 200 and e["estado"] == "preparando" and e["video"] is True, "fim: preparando", str(b))
        ok(notion(post) == "Agendado" and notion(post, "Formato") == "Story" and pr["Plataforma"]["multi_select"] == [{"name": "IG Story"}]
           and "".join(x["plain_text"] for x in pr["Título"]["title"]) == "Story Login A - 10/03: salmão", "Notion: Agendado, Story, título", str(pr["Título"]))
        ok(op("fim", {"id": i})[1]["envio"]["post"] == post and len(R.WRITES) == antes + 1, "fim repetido: o mesmo post, um só no Notion")

        print("O link do arquivo")
        url = link(post)
        st, d, h = baixa(url)
        ok(st == 200 and d == v and h["Content-Type"] == "video/mp4", "o Instagram recebe o arquivo igual, byte a byte")
        st, d, h = baixa(url, {"Range": "bytes=1000-1999"})
        ok(st == 206 and d == v[1000:2000] and h["Content-Range"] == f"bytes 1000-1999/{len(v)}", "por pedaços")
        ok(baixa(url, {"Range": "bytes=-10"})[1] == v[-10:] and baixa(url, {"Range": f"bytes={len(v)}-"})[0] == 416, "fim do arquivo e pedaço que não existe")
        st, d, h = baixa(url, metodo="HEAD")
        ok(st == 200 and not d and int(h["Content-Length"]) == len(v), "HEAD")
        ruim = url[:-1] + ("0" if url[-1] != "0" else "1")
        ok(baixa(ruim)[0] == 404 and baixa(SITE + "arquivo.php")[0] == 404 and baixa(SITE + "arquivo.php?f[]=1")[0] == 404, "segredo errado ou sem segredo → 404")

        for f in glob.glob(E.data("cache", "*.json")):
            os.remove(f)
        st, b, _ = E.req("GET", f"item.php?id={post}", cookie=ck_cliente)
        ok(st == 200 and b["item"]["driveUrl"] is None and "arquivo.php" not in json.dumps(b), "o cliente vê o post, sem o endereço do arquivo", f"{st} {str(b)[:300]}")

        print("Vai ao ar uma vez")
        r = cron()
        c = list(IG.containers.values())[-1]["q"]
        ok(c["media_type"] == "STORIES" and c["video_url"] == url and "caption" not in c, "o Instagram recebe o link do painel como Story", str(c))
        ok(r["publicar"]["publicados"] == 1 and len(IG.publicados) == 1 and notion(post) == "Publicado", "publicado", str(r))
        ok(estado(i) == "no_ar" and lista()["envios"][0]["link"], "a tela diz no ar, com link")
        cron(1)
        ok(len(IG.publicados) == 1, "nunca duas vezes")
        ok(op("horario", {"id": i, "quando": None})[0] == 409 and op("cancelar", {"id": i})[0] == 409, "depois de sair: não muda nem cancela")

        print("Quatro de uma vez, em ordem")
        ids = [envia(video(5000 + k), titulo=f"n{k}")[2] for k in range(4)]
        quando = [next(x["quando"] for x in lista()["envios"] if x["id"] == k)[11:16] for k in ids]
        base = agora[0].replace(second=0)
        ok(quando == [(base + datetime.timedelta(minutes=k)).strftime("%H:%M") for k in range(4)], "um por minuto", str(quando))
        antes = len(IG.publicados)
        for _ in range(4):
            cron(1)
        urls = [IG.containers[m["container"]]["q"]["video_url"] for m in IG.publicados[antes:]]
        ok(urls == [link(next(x["post"] for x in lista()["envios"] if x["id"] == k)) for k in ids], "os 4 saíram na ordem enviada", f"{len(urls)}")

        print("Reel: legenda e capa")
        jpg = b"\xff\xd8\xff\xe0" + b"c" * 3000
        v = video(int(1.2 * MB))
        texto = "Massa fresca todo dia 🍝\n\n" + "a" * 2050 + "\n#massa #teste"
        st, b = reel(v, jpg, texto)
        i = b["id"]
        ok(st == 200 and b["recebido"] == 0 and b["capa"] == 0, "início do Reel", str(b))
        parte(i, 0, v[:MB]), parte(i, MB, v[MB:])
        st, b = op("fim", {"id": i})
        ok(st == 409 and "capa" in b["message"] and b["capa"] == 0, "sem a capa inteira → espera", str(b))
        ok(parte_capa(i, 0, jpg[:1000]) == 1000 and parte_capa(i, 1000, jpg[1000:]) == len(jpg), "a capa chega em partes")
        st, b = op("fim", {"id": i})
        e = b["envio"]
        pr = R.PAGES[e["post"]]["properties"]
        ok(st == 200 and e["formato"] == "reel" and notion(e["post"]) == "Agendado" and notion(e["post"], "Formato") == "Reel" and pr["Plataforma"]["multi_select"] == [{"name": "IG Reel"}]
           and "".join(x["plain_text"] for x in pr["Título"]["title"]).startswith("Reel Login A - ") and "".join(x["plain_text"] for x in pr["Legenda"]["rich_text"]) == texto, "Notion: Agendado, Reel, a legenda inteira", str(e))
        url = link(e["post"])
        st, d, h = baixa(url + "&capa=1")
        ok(st == 200 and d == jpg and h["Content-Type"] == "image/jpeg" and baixa(url)[1] == v, "vídeo e capa, cada um no seu endereço")
        antes = len(IG.publicados)
        cron()
        c = list(IG.containers.values())[-1]["q"]
        ok(c["media_type"] == "REELS" and c["video_url"] == url and c["cover_url"] == url + "&capa=1" and c["caption"] == texto and c["share_to_feed"] == "true", "o Instagram recebe Reel, legenda e capa", str({k: x[:60] for k, x in c.items()}))
        ok(len(IG.publicados) == antes + 1 and estado(i) == "no_ar", "publicado uma vez")
        cron(1)
        ok(len(IG.publicados) == antes + 1, "nunca duas vezes")
        ok(baixa(link(R_story := next(x["post"] for x in lista()["envios"] if x["formato"] == "story")) + "&capa=1")[0] == 404 and R_story, "Story não tem capa → 404")
        st, b = reel(video(5000))
        parte(b["id"], 0, video(5000))
        op("fim", {"id": b["id"]})
        cron()
        c = list(IG.containers.values())[-1]["q"]
        ok(c["media_type"] == "REELS" and "cover_url" not in c and "caption" not in c, "sem legenda e sem capa também sai", str(c))
        ok(reel(v, tamanho=301 * MB)[0] == 422 and reel(v, tamanho=200 * MB)[0] == 200, "até 300 MB")
        ok(reel(v, legenda="a" * 2201)[0] == 422 and reel(v, legenda=" ".join(f"#t{k}" for k in range(31)))[0] == 422, "legenda longa ou mais de 30 hashtags → recusada")
        ok(reel(v, capa=b"x", formato="story")[0] == 400 and reel(v, formato="feed")[0] == 400, "Story com capa ou formato desconhecido → 400")
        foto = b"\xff\xd8\xff\xe0" + b"j" * 5000
        st, b = reel(foto)
        parte(b["id"], 0, foto)
        st, x = op("fim", {"id": b["id"]})
        ok(st == 422 and "vídeo" in x["message"], "foto como Reel → recusada", str(x))
        st, b = reel(video(5000), b"nao e uma imagem")
        parte(b["id"], 0, video(5000)), parte_capa(b["id"], 0, b"nao e uma imagem")
        st, x = op("fim", {"id": b["id"]})
        ok(st == 422 and "JPG" in x["message"] and not glob.glob(E.data("envios", b["id"] + "*")), "capa que não é JPG → recusada, nada fica no disco", str(x))

        print("Mudou algo antes de tentar de novo")
        k, v = chave(), video(int(1.5 * MB))
        i = comeca(v, titulo="velho", key=k)[1]["id"]
        parte(i, 0, v[:MB])
        amanha = (agora[0] + datetime.timedelta(days=1)).strftime("%Y-%m-%dT%H:%M")
        st, b = comeca(v, titulo="novo", quando=amanha, key=k)
        ok(st == 200 and b["id"] == i and b["recebido"] == MB, "continua de onde parou")
        ok(comeca(v + b"x", key=k)[0] == 400, "a mesma chave com outro arquivo → 400")
        parte(i, MB, v[MB:])
        e = op("fim", {"id": i})[1]["envio"]
        ok(e["titulo"] == "novo" and e["estado"] == "agendado" and e["quando"].startswith(amanha), "vale o horário e o título novos", str(e))
        ok(comeca(v, titulo="novo", quando=amanha, key=k)[1]["recebido"] == len(v), "resposta perdida: os mesmos dados → é o mesmo envio")
        ok(comeca(v, titulo="novo", quando=None, key=k)[0] == 409 and comeca(v, titulo="outro", quando=amanha, key=k)[0] == 409 and comeca(v, titulo="novo", quando=amanha, brand=R.CL_A2, key=k)[0] == 409,
           "já virou post: outro horário, título ou marca → avisa, não finge que mudou")
        ok(op("cancelar", {"id": i})[0] == 200, "cancelado")
        segredos = lambda *marcas: E.write_secrets({"cron_key": P.CK, "admin": P.ADMIN, "pipeline_brands": [R.CL_A, R.CL_A2], "instagram": {m: {"user_id": P.USER, "token": P.TOKEN} for m in marcas}})  # noqa: E731
        segredos(R.CL_A, R.CL_A2)
        k = chave()
        i = comeca(v, key=k)[1]["id"]
        parte(i, 0, v[:MB])
        ok(comeca(v, brand=R.CL_A2, key=k)[1]["id"] == i, "marca trocada no meio do envio")
        parte(i, MB, v[MB:])
        e = op("fim", {"id": i})[1]["envio"]
        ok(e["brand"] == R.CL_A2 and R.PAGES[e["post"]]["properties"]["Cliente"]["relation"][0]["id"].replace("-", "") == R.CL_A2, "o post nasce na marca nova, nunca na antiga", str(e))
        op("cancelar", {"id": i})
        segredos(R.CL_A)

        print("Agendar, mudar a hora, cancelar")
        futuro = (agora[0] + datetime.timedelta(hours=3)).strftime("%Y-%m-%dT%H:%M")
        st, e, i = envia(video(6000), quando=futuro)
        ok(st == 200 and e["estado"] == "agendado" and e["quando"].startswith(futuro), "agendado", str(e))
        cron(1)
        novo = (agora[0] + datetime.timedelta(hours=1)).strftime("%Y-%m-%dT%H:%M")
        st, b = op("horario", {"id": i, "quando": novo})
        r = cron(1)
        ok(st == 200 and b["envio"]["quando"].startswith(novo) and r["regras"]["mudou"] == 0 and notion(e["post"]) == "Agendado", "mudou a hora e continua aprovado", str(r))
        antes = len(IG.publicados)
        op("horario", {"id": i, "quando": None})
        cron()
        ok(len(IG.publicados) == antes + 1 and estado(i) == "no_ar", "mudar para agora → sai na hora")
        st, e, i = envia(video(6100), quando=(agora[0] + datetime.timedelta(minutes=5)).strftime("%Y-%m-%dT%H:%M"))
        ok(op("cancelar", {"id": i})[0] == 200 and R.PAGES[e["post"]].get("in_trash") is True and estado(i) is None and not os.path.exists(E.data("envios", i + ".bin")),
           "cancelar: some do Notion, da lista e do disco")
        antes = len(IG.publicados)
        cron(6)
        ok(len(IG.publicados) == antes, "cancelado não sai")
        with open(E.data("cron.lock"), "a"):
            pass
        ontem = (agora[0] - datetime.timedelta(days=1)).strftime("%Y-%m-%dT%H:%M")
        longe = (agora[0] + datetime.timedelta(days=90)).strftime("%Y-%m-%dT%H:%M")
        ok(comeca(v, quando=ontem)[0] == 422 and comeca(v, quando=longe)[0] == 422 and comeca(v, quando="amanhã")[0] == 400, "hora passada, longe demais ou malformada → recusada")

        print("Remarcado fora do Postar")
        em = lambda **k: (agora[0] + datetime.timedelta(**k)).strftime("%Y-%m-%dT%H:%M")  # noqa: E731
        st, e, i = envia(video(6200), quando=em(hours=2))
        post, arq = e["post"], E.data("envios", i + ".bin")
        novo = em(days=12)
        st, b = E.post("admin.php", {"action": "agendar", "id": post, "antes": e["quando"], "date": novo}, ck)
        x = next(x for x in lista()["envios"] if x["id"] == i)
        ok(st == 200 and x["estado"] == "agendado" and x["quando"].startswith(novo), "mudou na página do post: Postar mostra a hora nova", f"{st} {b} {x}")
        guardado = agora[0]
        relogio(10 * 1440)
        comeca(video(90))
        ok(os.path.exists(arq) and estado(i) == "agendado", "10 dias depois do horário antigo: o arquivo continua lá")
        R.PAGES[post]["properties"]["Data"]["date"]["start"] = agora[0].strftime("%Y-%m-%d")
        for f in glob.glob(E.data("cache", "*.json")):
            os.remove(f)
        x = next(x for x in lista()["envios"] if x["id"] == i)
        ok(x["estado"] == "falhou" and "sem horário" in x["erro"], "horário apagado no Notion: diz que assim não sai", str(x))
        R.PAGES[post]["properties"]["Data"]["date"]["start"] = agora[0].replace(second=0).isoformat()
        antes = len(IG.publicados)
        cron()
        ok(len(IG.publicados) == antes + 1 and estado(i) == "no_ar", "e sai na data nova")
        agora[0] = guardado
        relogio()
        sql("DELETE FROM envios WHERE id = ?", i)
        os.remove(arq)

        print("Arquivos que o Instagram não aceita")
        st, b = op("inicio", {"key": chave(), "brand": R.CL_A, "tamanho": 134 * MB, "titulo": "", "quando": None})
        ok(st == 422 and "134 MB" in b["message"], "vídeo de 134 MB → recusado antes de enviar", str(b))
        ok(envia(video(4000, b"heic"))[0] == 422 and envia(b"PK\x03\x04" + b"x" * 500)[0] == 422, "HEIC e outros → recusados")
        st, e, i = envia(b"\xff\xd8\xff\xe0" + b"j" * 5000)
        cron()
        ok(st == 200 and e["video"] is False and "image_url" in list(IG.containers.values())[-1]["q"] and estado(i) == "no_ar", "foto JPG sai")
        ok(envia(video(4000, b"qt  "))[0] == 200, "vídeo do iPhone (MOV) aceito")
        cron()

        print("Quando algo falha")
        R.FALHA_CRIAR.append(1)
        dados = video(7000)
        st, b = comeca(dados)
        i = b["id"]
        parte(i, 0, dados)
        paginas = len(R.PAGES)
        ok(op("fim", {"id": i})[0] == 502 and len(R.PAGES) == paginas, "Notion fora: erro claro")
        R.FALHA_CRIAR.clear()
        ok(op("fim", {"id": i})[0] == 200 and len(R.PAGES) == paginas + 1, "tentar de novo: sem reenviar o vídeo")
        for _ in range(3):   # what waits its minute goes out before the clock jumps
            cron(1)
        st, e, i = envia(video(7100), quando=(agora[0] + datetime.timedelta(minutes=30)).strftime("%Y-%m-%dT%H:%M"))
        copia = json.loads(json.dumps(R.PAGES[e["post"]]))
        outra = R.uid(0x9F0)
        copia["id"] = outra
        R.PAGES[outra] = copia
        antes = len(IG.publicados)
        cron()
        cron(30)
        ok(len(IG.publicados) == antes + 1 and estado(i) == "no_ar" and notion(outra) == "Travou", "página repetida no Notion: o arquivo sai uma vez só", notion(outra))
        st, e, i = envia(video(7200))
        os.remove(E.data("envios", i + ".bin"))
        cron()
        x = next(x for x in lista()["envios"] if x["id"] == i)
        ok(x["estado"] == "falhou" and "Envie de novo" in x["erro"], "arquivo sumiu: falhou, com o motivo", str(x))

        print("Limpeza")
        st, e, parado = envia(video(7300))
        cron(20)
        ok(estado(parado) == "falhou", "passou da hora com o painel parado: falhou, não sai atrasado")
        sql("UPDATE envios SET criado = criado - 200000, due = due - 200000")
        comeca(video(100))
        ok([os.path.basename(f) for f in glob.glob(E.data("envios", "*.bin"))] == [parado + ".bin"], "publicados e largados saem do disco; o que falhou fica para tentar de novo",
           str(sql("SELECT e.id, e.titulo, e.tamanho, e.tipo, e.estado, e.due, p.state, p.erro FROM envios e LEFT JOIN publish p ON p.post = e.post WHERE e.id IN (%s)" % ",".join(repr(os.path.basename(f)[:-4]) for f in glob.glob(E.data("envios", "*.bin"))))))
        with open(E.data("painel.log"), encoding="utf-8") as f:
            log = f.read()
        ok(P.TOKEN not in log and "arquivo.php?f=" not in log, "nenhum token nem link secreto no log")
        ok("ERROR" not in log, "nenhum erro interno", "\n".join(x for x in log.splitlines() if "ERROR" in x)[-500:])
    except Exception:
        with open(E.data("painel.log"), encoding="utf-8") as f:
            print(f.read()[-1500:])
        raise
    finally:
        E.close()
        fake.shutdown()
        shutil.rmtree(E.priv, ignore_errors=True)
    print(f"\n{'✗ ' + str(len(H.FALHAS)) + ' falha(s)' if H.FALHAS else '✓ tudo certo'}")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
