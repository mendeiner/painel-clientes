#!/usr/bin/env python3
"""Step 6.9: cron job "metricas" (Instagram results → data/metricas/metricas.sqlite) and admin.php ?view=desempenho, end to
end, WITHOUT touching the real Instagram or Notion.

  python tools/test_metricas.py

PHP's built-in server + the fake Notion of test_requests.py + a fake Instagram with insights that can be refused, down or
partial. The panel's clock is <private>/now.txt, so days pass at once. Fake data only.
"""
import base64
import datetime
import glob
import json
import os
import pathlib
import shutil
import sqlite3
import subprocess
import sys
import threading
import urllib.parse
import urllib.request
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402
from metricas_copia import copy_metrics  # noqa: E402
from pc_worker import Queue, QueueError  # noqa: E402

CK = "k" * 40
ADMIN = {"token": "AdminTesteToken0123456789abcdefghijklmnopq", "pin": "4321"}
TOKEN, USER = "tokenteste" * 6, "17840000000000001"
AGORA = [datetime.datetime(2027, 3, 10, 4, 0, 0, tzinfo=R.SP)]   # a Wednesday, before 05:00
JPEG = base64.b64decode("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=")


class IG:
    media, stories, chamadas, metodos = [], [], [], set()
    acesso = False      # insights allowed?
    modo = "ok"         # ok | fora
    seguidores = 1000
    base = ""


def idade(iso):
    return AGORA[0] - datetime.datetime.fromisoformat(iso)


def node(*args, stdin=None):
    r = subprocess.run(["node", os.path.join(H.RAIZ, "tools", "webpush_check.mjs"), *args], input=stdin, capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(r.stdout)


class Push(BaseHTTPRequestHandler):
    recebidos, codigo = [], 201

    def log_message(self, *a):
        pass

    def do_POST(self):
        body = self.rfile.read(int(self.headers["Content-Length"]))
        Push.recebidos.append({"path": self.path, "headers": {k.lower(): v for k, v in self.headers.items()}, "body": base64.b64encode(body).decode()})
        self.send_response(Push.codigo)
        self.send_header("Content-Length", "0")
        self.end_headers()


class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, obj):
        b = obj if isinstance(obj, bytes) else json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "image/jpeg" if isinstance(obj, bytes) else "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def nao(self, code, n, msg):
        self.send(code, {"error": {"code": n, "message": msg}})

    def do_POST(self):
        IG.metodos.add("POST")
        self.nao(400, 100, "no")

    def do_GET(self):
        IG.metodos.add("GET")
        u = urllib.parse.urlparse(self.path)
        q = dict(urllib.parse.parse_qsl(u.query))
        if u.path.startswith("/capa/"):
            return self.send(200, JPEG)
        IG.chamadas.append((u.path, q))
        if self.headers.get("Authorization") != f"Bearer {TOKEN}":
            return self.nao(400, 190, "bad token")
        if IG.modo == "fora":
            return self.nao(500, 2, "down")
        p = u.path.split("/")[2:]
        if p == [USER]:
            return self.send(200, {"id": USER, "followers_count": IG.seguidores, "profile_picture_url": f"{IG.base}/capa/logo.jpg"})
        if p == [USER, "media"]:
            i = int(q.get("after", 0))
            page = IG.media[i:i + 50]
            out = {"data": [{k: v for k, v in m.items() if k != "ins"} for m in page]}
            if i + 50 < len(IG.media):
                out["paging"] = {"cursors": {"after": str(i + 50)}, "next": "x"}
            return self.send(200, out)
        if p == [USER, "stories"]:
            return self.send(200, {"data": [{k: v for k, v in m.items() if k != "ins"} for m in IG.stories if idade(m["timestamp"]) < datetime.timedelta(days=1)]})
        if p[-1] == "insights":
            if not IG.acesso:
                return self.nao(400, 10, "(#10) Application does not have permission for this action")
            nomes = q["metric"].split(",")
            if p[0] == USER:
                dias = (int(q["until"]) - int(q["since"]) + 1) // 86400
                val = {"views": 100 * dias, "reach": 70 if dias == 1 else 400}
                return self.send(200, {"data": [{"name": n, "total_value": {"value": val[n]}} for n in nomes]})
            m = next((m for m in IG.media + IG.stories if m["id"] == p[0]), None)
            if m is None or m["ins"] is None:
                return self.nao(400, 100, "Unsupported")
            if m["ins"] == "poucos":
                return self.nao(400, 10, "(#10) Not enough viewers for the media to show insights")
            return self.send(200, {"data": [{"name": n, "values": [{"value": m["ins"][n]}]} for n in nomes if n in m["ins"]]})
        return self.nao(404, 100, "?")


def main():
    fake = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
    threading.Thread(target=fake.serve_forever, daemon=True).start()
    IG.base = f"http://127.0.0.1:{fake.server_address[1]}"
    avisos = ThreadingHTTPServer(("127.0.0.1", 0), Push)
    threading.Thread(target=avisos.serve_forever, daemon=True).start()
    origem = f"http://127.0.0.1:{avisos.server_address[1]}"
    E = H.Env({}, env={"PAINEL_TEST_INSTAGRAM": IG.base, "PAINEL_TEST_PUSH_ORIGIN": origem})
    BASE = {"cron_key": CK, "admin": ADMIN, "pipeline_brands": [R.CL_A]}
    LIGADO = {**BASE, "instagram": {R.CL_A: {"user_id": USER, "token": TOKEN}}}

    def relogio(**d):
        AGORA[0] += datetime.timedelta(**d)
        with open(os.path.join(E.priv, "now.txt"), "w") as f:
            f.write(AGORA[0].strftime("%Y-%m-%dT%H:%M:%S"))
        for f in glob.glob(E.data("cache", "*.json")):
            os.remove(f)

    def cron(**d):
        relogio(**d)
        IG.chamadas.clear()
        st, b, _ = E.req("GET", "cron.php?job=metricas", headers={"X-Cron-Key": CK})
        assert st == 200, f"cron {st} {b}"
        return b["jobs"]["metricas"]

    def sql(q, *a):
        with closing(sqlite3.connect(E.data("metricas", "metricas.sqlite"))) as db:
            db.row_factory = sqlite3.Row
            return [dict(r) for r in db.execute(q, a)]

    def insights():
        return [c for c in IG.chamadas if c[0].endswith("/insights")]

    def ver(q="periodo=30", espera=200):
        st, b, _ = E.req("GET", f"admin.php?view=desempenho&{q}", cookie=ck)
        ok(st == espera, f"?view=desempenho&{q} → {espera}", f"{st} {b}")
        return next((m for m in b["marcas"] if m["key"] == R.CL_A), None) if st == 200 else b

    def peca(n, dias, tipo="reel", ins=None, likes=10, comments=2, legenda="Legenda de teste"):
        t = AGORA[0].replace(hour=3, minute=0) - datetime.timedelta(days=dias)
        return {"id": f"17900000000{n:04d}", "caption": legenda, "media_type": {"reel": "VIDEO", "carrossel": "CAROUSEL_ALBUM"}.get(tipo, "IMAGE"),
                "media_product_type": "REELS" if tipo == "reel" else "FEED", "permalink": f"https://www.instagram.com/p/cod{n}/", "timestamp": t.isoformat(),
                "thumbnail_url" if tipo == "reel" else "media_url": f"{IG.base}/capa/{n}.jpg", "like_count": likes, "comments_count": comments, "ins": ins}

    def ins(v, **mais):
        return {"views": v, "reach": v // 2, "likes": 10, "comments": 2, "saved": 3, "shares": 5, "ig_reels_avg_watch_time": 4200,
                "total_views": v + 50, "total_likes": 12, "total_comments": 2, **mais}

    try:
        relogio()
        E.write_secrets(LIGADO)
        _, _, h = E.req("POST", "admin.php", {"action": "login", **ADMIN}, headers=E.BOA)
        ck = (h.get("Set-Cookie") or "").split(";")[0]

        print("Desligado e horário")
        E.write_secrets(BASE)
        ok(cron() == {"desligado": True} and not IG.chamadas, "sem conta do Instagram → desligado, nenhuma chamada")
        E.write_secrets(LIGADO)
        IG.media = [peca(1, 1, ins=ins(1000)), peca(2, 3, "imagem", ins(200, saved=0)), peca(3, 5, "carrossel", ins(300)), peca(4, 10, ins=ins(400)),
                    peca(5, 12, "imagem", ins(500)), peca(6, 20, ins=None), peca(7, 100, ins=ins(9999)), peca(8, 45, likes=7, ins=ins(600))]
        r = cron()
        ok(r["posts"] == 0 and not sql("SELECT * FROM pecas"), "antes das 5h: posts esperam", str(r))

        print("Instagram recusa os números detalhados (como hoje)")
        r = cron(hours=1, minutes=30)
        ok(r["posts"] == 7, "7 posts lidos, um deles com 45 dias; o de 100 dias fica fora", str(r))
        ok(len(insights()) == 1, "pergunta uma vez só, não uma por post", str(len(insights())))
        ls = sql("SELECT * FROM leituras")
        ok(all(x["likes"] in (7, 10) and x["comments"] == 2 and x["views"] is None and x["saves"] is None for x in ls), "curtidas e comentários guardados; o resto vazio, nunca 0")
        ok(sql("SELECT seguidores FROM contas_dia")[0]["seguidores"] == 1000, "seguidores do dia guardados")
        r = cron(minutes=1)
        ok(r["posts"] == 0 and not IG.chamadas and len(sql("SELECT * FROM leituras")) == 7, "rodar de novo não muda nada e não chama o Instagram", str(IG.chamadas))
        m = ver()
        t = m["totais"]
        ok(m["acesso"] == "recusado" and t["posts"] == 6 and t["views"] is None and t["engajamento"] is None and t["likes"] == 60 and t["interacoes"] == 72, "página: views vazio, curtidas 60, interações 72", str(t))
        ok(m["anterior"]["likes"] == 7 and m["anterior"]["views"] is None and ver("periodo=90")["anterior"] is None and t["reach"] is None and t["seguidores"] == 1000 and t["seguidoresDelta"] is None, "30 dias já compara com os 30 anteriores; 90 dias não tem com o que comparar")

        print("Lido à mão no Business Suite")
        lida = int(AGORA[0].timestamp())
        novo = {"id": "179000000009999", "total_views": 5}
        def importar(at, *posts):  # noqa: E306
            with open(os.path.join(E.priv, "metricas_importar.json"), "w") as f:
                json.dump({"lida": at, "posts": list(posts)}, f)
        importar(lida, {"id": "179000000000001", "total_views": 1100, "total_likes": 12, "total_comments": 2, "shares": 5, "saves": 3, "watch_ms": "x"},
                 {"id": "179000000000002", "views": 210, "total_views": 210, "reach": 90, "shares": 0, "saves": 0}, novo)
        r = cron(minutes=1)
        ok(r.get("importados") == 2 and "importados" not in cron(minutes=1), "entra uma vez só; post que o painel não conhece espera", str(r))
        x = sql("SELECT * FROM leituras WHERE peca = '179000000000001' AND total_views IS NOT NULL")
        ok(len(x) == 1 and x[0]["views"] is None and x[0]["insights"] == 0 and x[0]["likes"] == 10 and x[0]["watch_ms"] is None, "vira mais uma leitura; valor estranho fica vazio", str(x))
        m = ver()
        ok(m["totais"]["views"] == 1310 and m["acesso"] == "recusado" and m["manualEm"], "página: usa esses números e diz quando foram lidos", str(m["totais"]))
        ok(ver("escopo=organico")["totais"]["views"] == 210, "orgânico: só o que se sabe que é orgânico")
        importar(lida, novo | {"id": "179000000000003", "total_views": 300})
        cron(minutes=1)
        ok(os.path.exists(E.data("metricas", "importado.txt")) and len(sql("SELECT * FROM leituras WHERE total_views IS NOT NULL")) == 3, "tudo importado: arquivo marcado como lido")

        print("Acesso liberado")
        IG.acesso = True
        r = cron(minutes=6)
        ok(not insights(), "ainda dentro da hora de espera: não pergunta")
        r = cron(minutes=60)
        ok(r["posts"] == 7 and ver()["manualEm"] is None, "na hora seguinte lê tudo de novo, no mesmo dia; o aviso do Business Suite some", str(r))
        for _ in range(4):
            cron(minutes=1)
        r = cron(minutes=1)
        ok(not IG.chamadas and r["posts"] == 0, "terminado: nenhuma chamada", str(IG.chamadas[:2]))
        x = sql("SELECT * FROM leituras WHERE peca = ? AND views IS NOT NULL AND insights = 1", "179000000000001")
        ok(len(x) == 1 and (x[0]["views"], x[0]["total_views"], x[0]["watch_ms"], x[0]["saves"], x[0]["shares"]) == (1000, 1050, 4200, 3, 5), "Reel: views, com anúncios, tempo médio, salvos, compart.", str(x))
        x = sql("SELECT * FROM leituras WHERE peca = ? AND insights = 1", "179000000000006")
        ok(len(x) == 1 and x[0]["views"] is None and x[0]["likes"] == 10, "post que o Instagram não mede: fica só com curtidas")
        x = sql("SELECT * FROM leituras WHERE peca = ? AND insights = 1", "179000000000002")
        ok(x[0]["saves"] == 0, "zero de verdade continua zero")
        ok(len(sql("SELECT * FROM contas_dia WHERE views = 100")) == 30, "conta: 30 dias de views")

        m = ver("periodo=30&escopo=organico")
        t = m["totais"]
        ok(t["views"] == 2400 and t["likes"] == 60 and t["saves"] == 12 and t["shares"] == 25 and t["reach"] == 400, "orgânico: soma dos posts; alcance é o da conta no período inteiro", str(t))
        ok(t["engajamento"] == round((50 + 10 + 12 + 25) / 2400 * 100, 2), "engajamento = interações ÷ views, só dos posts com views", str(t["engajamento"]))
        ok(ver("periodo=30&escopo=todos")["totais"]["views"] == 2650, "todos: com anúncios")
        a = ver("periodo=30&escopo=anuncios")["totais"]
        ok(a["views"] == 250 and a["likes"] == 10 and a["shares"] is None and a["reach"] is None, "anúncios: a diferença; o que o Instagram não separa fica vazio", str(a))
        ok(m["acesso"] == "ok" and [x["tipo"] for x in m["tipos"]] == ["reel", "carrossel", "imagem"], "resultado por tipo", str([x["tipo"] for x in m["tipos"]]))
        ok(next(p for p in m["posts"] if p["id"].endswith("0001"))["acima"] == 2.2, "acima do normal: 1000 ÷ mediana 450 = 2,2", str([p["acima"] for p in m["posts"]]))
        ok(len(ver("periodo=7")["posts"]) == 3 and ver("periodo=7")["anterior"]["posts"] == 2, "7 dias: 3 posts, comparado com os 7 anteriores")
        s = ver("periodo=semana")
        ok(s["dias"][0]["dia"] == "2027-03-01" and s["dias"][-1]["dia"] == "2027-03-07", "semana passada = segunda a domingo", str(s["dias"][0]))

        print("Capas")
        req = urllib.request.Request(E.base + "admin.php?view=capa&id=179000000000001", headers={"Cookie": ck})
        with urllib.request.urlopen(req) as resp:
            ok(resp.headers["Content-Type"] == "image/jpeg" and resp.read()[:2] == b"\xff\xd8" and "private" in resp.headers["Cache-Control"], "capa guardada e servida só para o admin")
        ok(E.req("GET", "admin.php?view=capa&id=179000000000001")[0] == 401 and E.req("GET", "admin.php?view=capa&id=../metricas", cookie=ck)[0] == 404, "sem login → 401; caminho estranho → 404")

        print("Logos")
        marca = ver("periodo=7")["key"]
        req = urllib.request.Request(E.base + f"admin.php?view=logo&id={marca}", headers={"Cookie": ck})
        with urllib.request.urlopen(req) as resp:
            ok(resp.headers["Content-Type"] == "image/jpeg" and resp.read()[:2] == b"\xff\xd8", "foto de perfil do Instagram = logo da marca")
        ok(sum(1 for c, q in IG.chamadas if q.get("fields") == "profile_picture_url") <= 40, "pedida no máximo uma vez por dia")
        ok(E.req("GET", f"admin.php?view=logo&id={marca}")[0] == 401 and E.req("GET", f"logo.php?id={marca}")[0] == 401, "logo sem login → 401 (admin e cliente)")
        ok(E.req("GET", "admin.php?view=logo&id=" + "f" * 32, cookie=ck)[0] == 404 and E.req("GET", "admin.php?view=logo&id=../x", cookie=ck)[0] == 404, "marca sem logo ou caminho estranho → 404")

        print("Stories")
        base = (AGORA[0] - datetime.timedelta(hours=1)).isoformat()
        IG.stories = [{"id": "18000000000000001", "media_type": "IMAGE", "timestamp": base, "media_url": f"{IG.base}/capa/s.jpg", "ins": {"views": 80, "reach": 60, "replies": 1, "shares": 0, "total_views": 80}},
                      {"id": "18000000000000002", "media_type": "IMAGE", "timestamp": base, "media_url": f"{IG.base}/capa/s.jpg", "ins": "poucos"}]
        r = cron(hours=3)
        ok(r["stories"] == 2, "Stories lidos a cada 3 h", str(r))
        IG.stories[0]["ins"].update(views=95, total_views=95)
        cron(hours=3)
        ok(len(sql("SELECT * FROM leituras WHERE peca = '18000000000000001'")) == 2, "cada leitura é uma linha nova")
        ok(sql("SELECT insights FROM estado")[0]["insights"] == 1, "\"poucos espectadores\" (erro 10) não é falta de acesso")
        m = ver("periodo=livre&de=2027-03-08&ate=2027-03-10")
        ok(m["stories"] == {"total": 2, "lidos": 1, "poucos": 1, "views": 95, "replies": 1, "shares": 0} and all(p["tipo"] != "story" for p in m["posts"]), "Stories em bloco próprio, com a última leitura", str(m["stories"]))

        print("Dia seguinte, falha e dia perdido")
        antes = len(sql("SELECT * FROM leituras"))
        IG.modo, IG.seguidores = "fora", 1012
        r = cron(days=1)
        ok(r["esperando"] == 1 and len(sql("SELECT * FROM leituras")) == antes, "Instagram fora: espera, não grava nada", str(r))
        ok(not cron(minutes=5)["posts"] and not IG.chamadas, "15 min sem chamadas")
        IG.modo = "ok"
        IG.media[0]["ins"]["views"] = 1500
        r = cron(minutes=11)
        ok(r["posts"] == 6 and len(sql("SELECT * FROM leituras WHERE peca = '179000000000001' AND views IS NOT NULL")) == 2, "voltou: lê o dia; a leitura de ontem continua lá", str(r))
        ok(ver("periodo=livre&de=2027-03-01&ate=2027-03-11&escopo=organico")["totais"]["seguidoresDelta"] == 12, "seguidores: +12 desde o primeiro dia guardado")
        ok(len(sql("SELECT * FROM leituras WHERE peca = '179000000000008' AND insights = 1")) == 1, "post de mais de 30 dias: lido uma vez só com tudo")
        r = cron(days=2)
        ok(r["posts"] == 6 and sql("SELECT COUNT(DISTINCT dia) n FROM leituras WHERE peca = '179000000000001'")[0]["n"] == 3, "um dia sem rodar: a corrida seguinte continua", str(r))
        with closing(sqlite3.connect(E.data("painel.sqlite"))) as db:
            ok(db.execute("SELECT COALESCE(SUM(fails), 0) FROM ig_accounts").fetchone()[0] == 0, "a trava do publicar não é mexida")

        print("Ligação com o Notion e Medido")
        p = R.uid(0x901)
        pg = R.post(p, R.CL_A, "Teste: meme do dia", "Publicado", data="2027-03-09T06:00:00.000Z")
        pg["properties"]["Link publicado"] = {"type": "url", "url": "https://www.instagram.com/reel/cod1/"}
        R.PAGES[p] = pg
        status = lambda: R.PAGES[p]["properties"]["Status"]["select"]["name"]   # noqa: E731
        cron(days=6)
        x = next(x for x in ver("periodo=30")["posts"] if x["id"].endswith("0001"))
        ok(x["title"] == "Teste: meme do dia" and x["tipo"] == "meme", "título e tipo vêm do post do Notion", str(x))
        ok(status() == "Publicado", "Medido desligado por padrão: o Notion não muda")
        E.write_secrets({**LIGADO, "metricas_medido": True})
        r = cron(minutes=1)
        ok(r["medidos"] == 1 and status() == "Medido", "ligado: Publicado → Medido depois da leitura de 7 dias", f"{r} {status()}")
        ok(cron(minutes=1)["medidos"] == 0, "uma vez só")

        print("Uma semana inteira sem rodar")
        E.write_secrets(LIGADO)
        relogio(days=(7 - AGORA[0].weekday()) % 7 or 7)        # a Monday
        AGORA[0] = AGORA[0].replace(hour=5, minute=30)
        IG.media.insert(0, peca(20, 0, ins=ins(700)))
        cron()
        AGORA[0] += datetime.timedelta(days=7)                 # nothing runs for a week; two posts go out meanwhile
        IG.media[:0] = [peca(22, 2, "imagem", ins(1234)), peca(21, 4, ins=ins(1000))]
        for _ in range(6):
            cron(minutes=1)
        conta = "SELECT (SELECT COUNT(*) FROM leituras) l, (SELECT COUNT(*) FROM contas_dia) d, (SELECT COUNT(*) FROM pecas) p"
        cheio = sql(conta)
        hoje = AGORA[0].date()
        falta = [str(hoje - datetime.timedelta(days=i)) for i in range(1, 8)]
        dias = {x["dia"] for x in sql("SELECT dia FROM contas_dia WHERE views IS NOT NULL")}
        ok(set(falta) <= dias, "os 7 dias perdidos da conta são preenchidos", str(sorted(set(falta) - dias)))
        ok(len(sql("SELECT * FROM leituras WHERE peca IN ('179000000000021', '179000000000022') AND views IS NOT NULL")) == 2, "os posts publicados nessa semana entram com números")
        t = ver("periodo=semana")["totais"]
        ok(t["posts"] == 3 and t["views"] == 750 + 1050 + 1284, "a semana perdida aparece inteira em Desempenho", str(t))
        cron(minutes=1)
        ok(sql(conta) == cheio, "rodar de novo não muda nada", f"{cheio} {sql(conta)}")

        print("Aviso de segunda-feira para o Bruno")
        fone, vapid = node("keys"), node("vapid")
        COM_PUSH = {**LIGADO, "vapid": {"public": vapid["public"], "private": vapid["d"], "subject": "mailto:painel@teste.invalid"}}
        E.write_secrets(COM_PUSH)
        AGORA[0] = AGORA[0].replace(hour=8, minute=0)
        cron(minutes=1)
        ok(not Push.recebidos, "sem aparelho inscrito: nada sai")
        os.makedirs(E.data("push"), exist_ok=True)
        with open(E.data("push", "0" * 32 + ".json"), "w") as f:
            json.dump([{"endpoint": origem + "/sub/bruno", "p256dh": fone["public"], "auth": fone["auth"]}], f)
        AGORA[0] = AGORA[0].replace(hour=7, minute=50)
        cron(minutes=1)
        ok(not Push.recebidos, "antes das 8h: nada")
        AGORA[0] = AGORA[0].replace(hour=8, minute=5)
        Push.codigo = 500
        cron(minutes=1)
        ok(len(Push.recebidos) == 1, "serviço de avisos fora: tentou")
        Push.recebidos.clear()
        Push.codigo = 201
        r = cron(minutes=1)
        ok(r.get("segunda") == 1 and len(Push.recebidos) == 1, "tenta de novo e sai", str(r))
        aberto = node("check", stdin=json.dumps({"vapidPublic": vapid["public"], "phones": {"/sub/bruno": fone}, "received": Push.recebidos}))
        texto = json.dumps(aberto, ensure_ascii=False)
        ok(": 3 posts, 3.084 views" in texto and "/painel/admin/desempenho?periodo=semana" in texto and f"Semana de {falta[-1][8:]}/{falta[-1][5:7]}" in texto, "texto: a semana, a marca, posts e views; abre Desempenho", texto)
        cron(minutes=1)
        cron(days=1)
        ok(len(Push.recebidos) == 1, "um aviso só; terça não tem")
        Push.recebidos.clear()
        AGORA[0] = AGORA[0].replace(hour=8, minute=30) + datetime.timedelta(days=6)
        IG.modo = "fora"
        cron()
        ok(not Push.recebidos, "Instagram fora na segunda: espera até o meio-dia")
        AGORA[0] = AGORA[0].replace(hour=12, minute=1)
        cron()
        ok(len(Push.recebidos) == 1, "meio-dia: sai com o que há")
        IG.modo = "ok"

        print("Cópia semanal no PC")
        pasta = pathlib.Path(E.priv) / "copias"
        CHAVE = "w" * 40
        fila = Queue(E.base + "tasks.php", CHAVE)
        E.write_secrets({**LIGADO, "worker_key": "x" * 40})
        t0 = 1_800_000_000
        try:
            copy_metrics(lambda: fila.download("metricas"), pasta, t0)
            ok(False, "chave errada → recusado")
        except QueueError as e:
            ok("404" in str(e) and not list(pasta.glob("*.sqlite")), "chave errada → 404, nada gravado", str(e))
        E.write_secrets({**LIGADO, "worker_key": CHAVE})
        ok(copy_metrics(lambda: fila.download("metricas"), pasta, t0 + 3600) is None, "depois de uma falha espera 6 h")
        ok("guardada" in (copy_metrics(lambda: fila.download("metricas"), pasta, t0 + 7 * 3600) or ""), "depois das 6 h copia")
        copias = list(pasta.glob("*.sqlite"))
        with closing(sqlite3.connect(copias[0])) as db:
            ok(db.execute("SELECT COUNT(*) FROM leituras").fetchone()[0] == len(sql("SELECT 1 FROM leituras")), "a cópia tem todas as leituras")
        ok(copy_metrics(lambda: fila.download("metricas"), pasta, t0 + 5 * 86400) is None, "antes de 7 dias: nada")
        ok("incompleto" in (copy_metrics(lambda: fila.download("metricas")[:-3000], pasta, t0 + 8 * 86400) or "") and list(pasta.glob("*.sqlite")) == copias and not (pasta / "metricas.parte").exists(), "arquivo cortado: não fica, a cópia boa continua")
        copy_metrics(lambda: fila.download("metricas"), pasta, t0 + 9 * 86400)
        ok(len(list(pasta.glob("*.sqlite"))) == 2, "semana seguinte: mais uma, a antiga fica")

        print("O que o cliente vê (6.9.5)")
        ck_a, ck_b = E.login(R.TOK_A, "1357"), E.login(R.TOK_B, "2468")
        cli = lambda path, c=ck_a: E.req("GET", path, cookie=c)   # noqa: E731
        liga = lambda on, brand=R.CL_A, c=ck: E.post("admin.php", {"action": "numeros", "brand": brand, "on": on}, c)   # noqa: E731
        capa = "179000000000001"
        ok(cli(f"item.php?id={p}")[1]["item"]["capa"] == capa, "post no ar sem arquivo no Drive leva a capa do Instagram")
        R.PAGES[p]["properties"]["Link Drive"] = {"type": "url", "url": "https://drive.google.com/file/d/EXEMPLO_TESTE_123/view"}
        relogio()
        ok(cli(f"item.php?id={p}")[1]["item"]["capa"] is None, "com arquivo no Drive, a capa não é usada")
        with urllib.request.urlopen(urllib.request.Request(E.base + f"capa.php?id={capa}", headers={"Cookie": ck_a})) as r:
            ok(r.headers["Content-Type"] == "image/jpeg" and r.read(3) == b"\xff\xd8\xff" and "private" in r.headers["Cache-Control"], "o cliente abre a capa do post dele")
        ok(cli(f"capa.php?id={capa}", ck_b)[0] == 404 and E.req("GET", f"capa.php?id={capa}")[0] == 401 and cli("capa.php?id=../x")[0] == 404 and cli("capa.php?id=99999999")[0] == 404, "outro cliente, sem login, id estranho: nada")
        ok(cli("session.php")[1]["numeros"] is False and cli("resultados.php")[1]["marcas"] == [], "números desligados por padrão: sem página, sem dados")
        ok(liga(True, c=ck_a)[0] == 401 and liga("sim")[0] == 400 and liga(True, "f" * 32)[0] == 404, "só o Bruno liga; valor ou marca estranha recusados")
        ok(liga(True)[0] == 200 and cli("session.php")[1]["numeros"] is True, "ligado para uma marca")
        _, r, _ = cli("resultados.php?periodo=30")
        adm = ver("periodo=30")
        ok([m["brand"] for m in r["marcas"]] == [R.CL_A] and r["marcas"][0]["totais"]["views"] == adm["totais"]["views"] and r["marcas"][0]["totais"]["interacoes"] == adm["totais"]["interacoes"], "os mesmos números do Desempenho", str(r)[:400])
        ok(not any(f'"{k}"' in json.dumps(r) for k in ("acima", "media", "acesso", "stories")), "nada do que é só do Bruno", str(r)[:300])
        ok(cli("session.php", ck_b)[1]["numeros"] is False and cli("resultados.php", ck_b)[1]["marcas"] == [], "outro cliente não vê nada")
        ok(cli("resultados.php?periodo=90")[0] == 400 and cli("resultados.php?periodo[]=30")[0] == 400 and E.req("GET", "resultados.php")[0] == 401, "período estranho → 400; sem login → 401")
        ok(E.req("GET", f"ver.php?c={R.CL_A}&ep=resultados&periodo=mes", cookie=ck)[1]["marcas"][0]["brand"] == R.CL_A, "'Ver como cliente' mostra a mesma página")
        saida = os.path.join(E.priv, "contrato-cliente")
        os.makedirs(saida)
        for nome, caminho in (("resultados", "resultados.php"), ("board", "board.php"), ("session", "session.php")):
            with open(os.path.join(saida, nome + ".json"), "w", encoding="utf-8") as f:
                json.dump(cli(caminho)[1], f, ensure_ascii=False)
        bom, texto = H.contract(saida)
        ok(bom, "respostas do cliente batem com o contrato", texto)
        liga(False)
        ok(cli("session.php")[1]["numeros"] is False, "desligar esconde na hora")

        print("Entradas, acesso e contrato")
        for q in ("periodo=9", "periodo=livre", "periodo=livre&de=2027-03-05&ate=2027-03-01", "periodo=livre&de=2027-02-30&ate=2027-03-01", "periodo=livre&de=2027-03-01&ate=2030-01-01", "escopo=x", "periodo[]=7"):
            ver(q, 400)
        ok(E.req("GET", "admin.php?view=desempenho")[0] == 401, "sem login de admin → 401")
        ok(IG.metodos == {"GET"}, "só leituras: nenhum POST ao Instagram", str(IG.metodos))
        pasta = os.path.join(E.priv, "contrato")
        os.makedirs(os.path.join(pasta, "admin"))
        for nome, q in (("desempenho", "periodo=30"), ("desempenho-livre", "periodo=livre&de=2026-12-01&ate=2027-03-10&escopo=anuncios"), ("desempenho-mes", "periodo=mes_passado")):
            _, b, _ = E.req("GET", f"admin.php?view=desempenho&{q}", cookie=ck)
            with open(os.path.join(pasta, "admin", nome + ".json"), "w", encoding="utf-8") as f:
                json.dump(b, f, ensure_ascii=False)
        bom, texto = H.contract(pasta)
        ok(bom, "respostas batem com o contrato", texto)
        with open(E.data("painel.log"), encoding="utf-8") as f:
            log = f.read()
        ok(TOKEN not in log and USER not in log and " ERROR " not in log, "log sem token, sem id da conta e sem erros", log[-600:])
    finally:
        E.close()
        fake.shutdown()
        avisos.shutdown()
        shutil.rmtree(E.priv, ignore_errors=True)
    print(f"\n✗ {len(H.FALHAS)} falha(s): {H.FALHAS}" if H.FALHAS else "\n✓ tudo certo")
    sys.exit(1 if H.FALHAS else 0)


if __name__ == "__main__":
    main()
