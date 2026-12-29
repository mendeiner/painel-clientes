#!/usr/bin/env python3
"""Step 6.8: cron job "publicar" (approved posts → Instagram at their time), end to end, WITHOUT touching the real
Instagram, Drive, Notion or push service.

  python tools/test_publicar.py

PHP's built-in server + the fake Notion of test_requests.py + a fake Instagram (containers, publish, media, token check),
a fake Drive and a fake push service. The panel's clock is <private>/now.txt, so minutes pass at once. Fake data only.
"""
import base64
import datetime
import glob
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import threading
import time
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402

CK = "k" * 40
ADMIN = {"token": "AdminTesteToken0123456789abcdefghijklmnopq", "pin": "4321"}
TOKEN, TOKEN_B = "tokenteste" * 6, "tokenmarcb" * 6
USER, USER_B = "17840000000000001", "17840000000000002"
MB = 1048576
CHECK = os.path.join(H.RAIZ, "tools", "webpush_check.mjs")

# Drive: file id → (type, size). None = not public (Google answers a sign-in page). "fora" = 503
DRIVE = {"reel": ("video/mp4", 120 * MB), "foto": ("image/jpeg", 2 * MB), "png": ("image/png", 4 * MB), "grande": ("video/mp4", 421 * MB),
         "story": ("video/mp4", 30 * MB), "storygrande": ("video/mp4", 150 * MB), "privado": None}
DRIVE_FORA = []


class IG:
    """The fake Instagram's state. publicados = what the world would see."""
    containers, publicados, chamadas = {}, [], []
    modo = "ok"          # ok | fora (500) | token (190) | sem_resposta (publishes, then answers 500) | perdido (500, nothing published)
    status = "FINISHED"  # what a new container answers
    tokens = {TOKEN, TOKEN_B}
    n = 1000


class Fake(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, obj=None, tipo="application/json", extra=None):
        b = json.dumps(obj).encode() if tipo == "application/json" else (obj or b"")
        self.send_response(code)
        self.send_header("Content-Type", tipo)
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def graph(self, metodo, path, q):
        IG.chamadas.append((metodo, path, q))
        token = (self.headers.get("Authorization") or "").removeprefix("Bearer ")
        if IG.modo == "token" or token not in IG.tokens:
            return self.send(400, {"error": {"code": 190, "message": "Error validating access token"}})
        if IG.modo == "fora":
            return self.send(500, {"error": {"code": 2, "message": "temporarily unavailable"}})
        p = path.split("/")[2:]   # /v27.0/<…>
        if not path.startswith("/v27.0/"):
            return self.send(400, {"error": {"code": 2635}})
        if metodo == "GET" and p in ([USER], [USER_B]):
            return self.send(200, {"id": p[0], "username": "teste"})
        if metodo == "POST" and p[1:] == ["media"]:
            IG.n += 1
            IG.containers[str(IG.n)] = {"q": q, "status": IG.status, "user": p[0]}
            return self.send(200, {"id": str(IG.n)})
        if metodo == "POST" and p[1:] == ["media_publish"]:
            c = IG.containers.get(q.get("creation_id"))
            if IG.modo == "perdido":
                return self.send(500, {"error": {"code": 1}})
            if not c or c["status"] != "FINISHED":
                return self.send(400, {"error": {"code": 9007, "message": "Media ID is not available"}})
            c["status"] = "PUBLISHED"
            IG.n += 1
            IG.publicados.append({"id": str(IG.n), "container": q["creation_id"], "user": p[0], "timestamp": AGORA[0].isoformat()})
            if IG.modo == "sem_resposta":
                return self.send(500, {"error": {"code": 1}})
            return self.send(200, {"id": str(IG.n)})
        if metodo == "GET" and len(p) == 2 and p[1] in ("media", "stories"):
            return self.send(200, {"data": [{**m, "permalink": f"https://www.instagram.com/p/{m['id']}/"} for m in reversed(IG.publicados) if m["user"] == p[0]]})
        if metodo == "GET" and p[0] in IG.containers:
            return self.send(200, {"id": p[0], "status_code": IG.containers[p[0]]["status"]})
        if metodo == "GET" and any(m["id"] == p[0] for m in IG.publicados):
            return self.send(200, {"id": p[0], "permalink": f"https://www.instagram.com/p/{p[0]}/"})
        return self.send(404, {"error": {"code": 100}})

    def do_GET(self):
        u = urllib.parse.urlparse(self.path)
        q = dict(urllib.parse.parse_qsl(u.query))
        if u.path == "/download":
            f = DRIVE.get(q.get("id"))
            if DRIVE_FORA:
                return self.send(503, b"", "text/html")
            if f is None:
                return self.send(200, b"<html>Entrar</html>", "text/html; charset=utf-8")
            return self.send(206, b"\0", f[0], {"Content-Range": f"bytes 0-0/{f[1]}"})
        return self.graph("GET", u.path, q)

    def do_POST(self):
        raw = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        if self.path.startswith("/sub/"):
            PUSH.append({"path": self.path, "headers": {k.lower(): v for k, v in self.headers.items()}, "body": base64.b64encode(raw).decode()})
            return self.send(201, b"", "text/plain")
        return self.graph("POST", self.path, dict(urllib.parse.parse_qsl(raw.decode())))


PUSH = []
AGORA = [datetime.datetime(2027, 3, 10, 10, 0, 5, tzinfo=R.SP)]
SEQ = iter(range(0x800, 0x8FF))


def node(*args, stdin=None):
    r = subprocess.run(["node", CHECK, *args], input=stdin, capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(r.stdout)


def main():
    phones, vapid = {"/sub/bruno": node("keys")}, node("vapid")
    fake = ThreadingHTTPServer(("127.0.0.1", 0), Fake)
    threading.Thread(target=fake.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{fake.server_address[1]}"
    E = H.Env({}, env={"PAINEL_TEST_PUSH_ORIGIN": origin, "PAINEL_TEST_INSTAGRAM": origin, "PAINEL_TEST_DRIVE": origin})
    CONTA = {"user_id": USER, "token": TOKEN}
    BASE = {"cron_key": CK, "admin": ADMIN, "vapid": {"public": vapid["public"], "private": vapid["d"], "subject": "mailto:painel@teste.invalid"},
            "pipeline_brands": [R.CL_A, R.CL_A2]}
    LIGADO = {**BASE, "instagram": {R.CL_A: CONTA}}

    def relogio(minutos=0):
        AGORA[0] += datetime.timedelta(minutes=minutos)
        open(os.path.join(E.priv, "now.txt"), "w").write(AGORA[0].strftime("%Y-%m-%dT%H:%M:%S"))

    def limpa_cache():
        for f in glob.glob(E.data("cache", "*.json")):
            os.remove(f)

    def cron(minutos=0):
        relogio(minutos)
        limpa_cache()
        st, b, _ = E.req("GET", "cron.php?job=publicar", headers={"X-Cron-Key": CK})
        assert st == 200, f"cron {st} {b}"
        return b["jobs"]["publicar"]

    def avisos():
        out = [x["payload"] for x in node("check", stdin=json.dumps({"vapidPublic": vapid["public"], "phones": phones, "received": list(PUSH)})) if x["ok"]]
        PUSH.clear()
        return out

    def adm(corpo):
        return E.post("admin.php", corpo, ck_adm)

    def novo(titulo, arquivo="reel", em=10, plataforma=("IG Reel",), cliente=None, aprovar="Agendado", url=None, legenda="Legenda de teste", tags="#teste"):
        """A post due `em` minutes from now (at :00), approved by Bruno in the admin unless aprovar=None."""
        p = R.uid(next(SEQ))
        t = (AGORA[0] + datetime.timedelta(minutes=em)).replace(second=0, microsecond=0)
        pg = R.post(p, cliente or R.CL_A, titulo, "Em produção", data=t.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"))
        pr = pg["properties"]
        pr["Plataforma"]["multi_select"] = [{"name": x} for x in plataforma]
        pr["Link Drive"] = {"type": "url", "url": url or f"https://drive.google.com/file/d/{arquivo}/view"}
        pr["Legenda"], pr["Hashtags"], pr["Instagram ID"] = R.rt(legenda), R.rt(tags), R.rt("")
        R.PAGES[p] = pg
        if aprovar:
            zera_limite()
            st, b = adm({"action": "status", "id": p, "status": aprovar})
            assert st == 200, f"{st} {b}"
        return p

    def zera_limite():
        for f in glob.glob(E.data("ratelimit", "w_*.json")):
            os.remove(f)

    def status(p):
        return (R.PAGES[p]["properties"]["Status"]["select"] or {}).get("name")

    def texto(p, campo):
        return "".join(x["plain_text"] for x in R.PAGES[p]["properties"][campo]["rich_text"])

    def linha(p):
        db = sqlite3.connect(E.data("painel.sqlite"))
        db.row_factory = sqlite3.Row
        r = db.execute("SELECT * FROM publish WHERE post = ?", (p,)).fetchone()
        db.close()
        return dict(r) if r else None

    def saiu():
        return len(IG.publicados)

    def tira(*ps):
        for p in ps:
            R.PAGES[p]["in_trash"] = True

    def precisa():
        limpa_cache()
        st, b, _ = E.req("GET", "admin.php?view=hoje", cookie=ck_adm)
        return {n["key"]: n for n in b["needs"]}

    try:
        relogio()
        E.write_secrets(BASE)
        st, b, h = E.req("POST", "admin.php", {"action": "login", **ADMIN}, headers=E.BOA)
        ck_adm = (h.get("Set-Cookie") or "").split(";")[0]
        st, b = adm({"action": "push_subscribe", "subscription": {"endpoint": origin + "/sub/bruno", "keys": {
            "p256dh": phones["/sub/bruno"]["public"], "auth": phones["/sub/bruno"]["auth"]}}})
        assert st == 200, b

        print("Desligado")
        antigo = novo("Antes de ligar", em=-5)
        ok(cron() == "desligado" and not IG.chamadas, "sem conta do Instagram no secrets.json → desligado, nenhuma chamada")
        E.write_secrets({**BASE, "pipeline_brands": [], "instagram": {R.CL_A: CONTA}})
        ok(cron() == "desligado" and not IG.chamadas, "conta sem as regras automáticas (pipeline_brands) → desligado")
        E.write_secrets(LIGADO)
        r = cron()
        ok(r == {"publicados": 0, "travou": 0} and saiu() == 0 and status(antigo) == "Agendado", "post de antes de ligar: não sai e não trava", str(r))
        tira(antigo)

        print("Um Reel sai na hora")
        p = novo("Reel do dia", em=20)
        ok(cron() == {"publicados": 0, "travou": 0} and not IG.containers, "20 min antes: nada ainda")
        IG.status = "IN_PROGRESS"
        r = cron(6)
        ok(r.get("preparando") == 1 and len(IG.containers) == 1, "14 min antes: o arquivo é entregue ao Instagram", str(r))
        c = next(iter(IG.containers.values()))
        ok(c["q"]["media_type"] == "REELS" and c["q"]["caption"] == "Legenda de teste\n\n#teste" and "id=reel" in c["q"]["video_url"] and c["user"] == USER,
           "Reel com legenda + hashtags e o link direto do Drive", str(c))
        c["status"] = "FINISHED"
        IG.status = "FINISHED"
        r = cron(5)
        ok(r.get("prontos") == 1 and saiu() == 0 and len(IG.containers) == 1, "pronto antes da hora: espera (sem entregar de novo)", str(r))
        r = cron(9)
        ok(r["publicados"] == 1 and saiu() == 1, "na hora: publicado, no mesmo minuto", str(r))
        mid = IG.publicados[0]["id"]
        ok(status(p) == "Publicado" and texto(p, "Instagram ID") == mid
           and R.PAGES[p]["properties"]["Link publicado"]["url"] == f"https://www.instagram.com/p/{mid}/", "Notion: Publicado + ID + link", f"{status(p)}")
        for _ in range(3):
            cron(1)
        R.PAGES[p]["properties"]["Status"] = R.sel("Agendado")
        R.PAGES[p]["properties"]["Instagram ID"], R.PAGES[p]["properties"]["Link publicado"] = R.rt(""), {"type": "url", "url": None}
        cron(1)
        ok(saiu() == 1, "nunca duas vezes: nem com o Notion de volta a Agendado, sem ID e sem link")
        tira(p)
        ok(not avisos(), "publicar não manda aviso")

        print("Imagem e Story")
        f, s = novo("Foto", "foto", 1, ("IG Feed",)), novo("Story", "story", 1, ("IG Story",))
        r = cron(1)
        q1, q2 = [IG.containers[m["container"]]["q"] for m in IG.publicados[-2:]]
        qs = {("STORIES" if "media_type" in q else "FEED"): q for q in (q1, q2)}
        ok(r["publicados"] == 2 and "id=foto" in qs["FEED"]["image_url"] and qs["FEED"]["caption"].startswith("Legenda")
           and "video_url" in qs["STORIES"] and "caption" not in qs["STORIES"], "imagem no feed com legenda; Story sem legenda", str(r))
        tira(f, s)

        print("O que não sai")
        n = saiu()
        varios = [novo("Sem aprovação", em=1, aprovar=None), novo("Só TikTok", em=1, plataforma=("TikTok",)), novo("Outra marca", em=1, cliente=R.CL_B)]
        so_dia = novo("Só o dia", em=1)
        R.PAGES[so_dia]["properties"]["Data"]["date"]["start"] = AGORA[0].date().isoformat()
        stories = novo("3 stories", "story", 1, ("IG Story",))
        R.PAGES[stories]["properties"]["Stories"]["number"] = 3
        jatem = novo("Já publicado à mão", em=1)
        R.PAGES[jatem]["properties"]["Instagram ID"] = R.rt("123")
        r = cron(1)
        ok(saiu() == n and r["travou"] == 0, "sem aprovação, TikTok, marca sem conta, sem horário, vários stories, já com Instagram ID → não sai", str(r))
        mudou = novo("Mudou o vídeo", em=1)
        R.PAGES[mudou]["properties"]["Link Drive"]["url"] = "https://drive.google.com/file/d/story/view"
        r = cron(1)
        ok(saiu() == n and r.get("segurados") == 2, "vídeo trocado depois da aprovação → segurado", str(r))
        tira(*varios, so_dia, stories, jatem, mudou)

        print("Pausar até o último segundo")
        p = novo("Pausado", em=2)
        cron()
        ok(linha(p)["state"] == "container", "arquivo já pronto no Instagram")
        zera_limite()
        adm({"action": "pausar", "id": p, "on": True})
        r = cron(2)
        ok(saiu() == n and r.get("segurados") == 1, "pausado antes da hora → não sai", str(r))
        cron(20)
        ok(status(p) == "Agendado" and not avisos(), "pausado e passou da hora: fica quieto, não trava")
        adm({"action": "pausar", "id": p, "on": False})
        r = cron()
        av = avisos()
        ok(saiu() == n and r["travou"] == 1 and status(p) == "Travou" and len(av) == 1, "retomado 20 min depois → não sai atrasado: Travou + 1 aviso", f"{r} {av}")
        tira(p)

        print("Arquivo com problema: avisa 15 min antes, com o motivo")
        casos = [("privado", ("IG Reel",), "não está público"), ("png", ("IG Feed",), "JPG"), ("grande", ("IG Reel",), "421 MB"),
                 ("storygrande", ("IG Story",), "150 MB"), ("foto", ("IG Reel",), "vídeo"), ("reel", ("IG Feed",), "IG Reel"),
                 ("reel", ("IG Reel", "IG Story"), "mais de um formato")]
        ps = [novo(f"Caso {i}", a, 14, pl) for i, (a, pl, _) in enumerate(casos)]
        ps.append(novo("Pasta", em=14, url="https://drive.google.com/drive/folders/pasta"))
        ps.append(novo("Legenda longa", em=14, legenda="a" * 2200))
        ps.append(novo("Muitas hashtags", em=14, tags=" ".join(f"#t{i}" for i in range(31))))
        motivos = [m for *_, m in casos] + ["pasta", "2200", "30 hashtags"]
        antes = len(IG.containers)
        for _ in range(3):
            cron()
        erros = [linha(p)["erro"] for p in ps]
        ok(all(linha(p)["state"] == "travou" and m in e for p, m, e in zip(ps, motivos, erros)) and len(IG.containers) == antes,
           "privado, PNG, grande demais, formato errado, pasta, legenda → Travou com o motivo, sem chamar o Instagram", str(erros))
        av = avisos()
        ok(len(av) == len(ps), "um aviso por post, uma vez só", str(len(av)))
        pr = precisa()
        ok(pr.get(f"publicar:{ps[1]}", {}).get("detail", "").startswith("O Instagram só aceita imagem JPG") and pr[f"publicar:{ps[1]}"]["priority"] == "urgente",
           "o motivo aparece em Precisa de você, em Urgente", str(pr.get(f"publicar:{ps[1]}")))
        DRIVE["privado"] = ("video/mp4", 10 * MB)
        zera_limite()
        adm({"action": "status", "id": ps[0], "status": "Agendado"})
        cron()
        ok(linha(ps[0])["state"] == "container" and f"publicar:{ps[0]}" not in precisa(), "arquivo liberado + de volta a Agendado → segue e some de Precisa de você")
        cron(14)
        ok(status(ps[0]) == "Publicado", "e sai na hora marcada")
        tira(*ps)
        avisos()

        print("Resposta perdida: nunca publica duas vezes")
        n = saiu()
        p = novo("Resposta perdida", em=1)
        IG.modo = "sem_resposta"
        r = cron(1)
        IG.modo = "ok"
        ok(saiu() == n + 1 and r.get("conferindo") == 1 and linha(p)["state"] == "publicando", "saiu, mas a resposta não chegou → em conferência", str(r))
        cron()
        ok(saiu() == n + 1, "rodar de novo na hora não publica outra vez")
        r = cron(1)
        ok(saiu() == n + 1 and r["publicados"] == 1 and status(p) == "Publicado" and texto(p, "Instagram ID") == IG.publicados[-1]["id"],
           "pergunta ao Instagram, vê que saiu e guarda o ID", str(r))
        tira(p)
        p = novo("Não saiu", em=1)
        IG.modo = "perdido"
        cron(1)
        IG.modo = "ok"
        ok(saiu() == n + 1 and linha(p)["state"] == "publicando", "erro sem publicar → também confere antes")
        r = cron(1)
        ok(saiu() == n + 2 and r["publicados"] == 1, "o Instagram diz que não saiu → publica, uma vez", str(r))
        tira(p)
        p = novo("PHP morto", em=1)
        cron()
        db = sqlite3.connect(E.data("painel.sqlite"))
        db.execute("UPDATE publish SET state = 'publicando', called_at = ? WHERE post = ?", (int(AGORA[0].timestamp()) + 60, p))
        db.commit()
        db.close()
        cid = linha(p)["container"]
        relogio(1)
        IG.containers[cid]["status"] = "PUBLISHED"
        IG.publicados.append({"id": "999001", "container": cid, "user": USER, "timestamp": AGORA[0].isoformat()})
        cron(1)
        ok(saiu() == n + 3 and status(p) == "Publicado" and texto(p, "Instagram ID") == "999001", "processo morto logo depois de publicar → não repete")
        tira(p)

        print("Notion fora do ar na hora")
        p = novo("Notion fora", em=2)
        cron()
        pg = R.PAGES[p]
        relogio(2)
        guardado = R.FakeNotion.do_GET, R.FakeNotion.do_PATCH
        R.FakeNotion.do_GET = R.FakeNotion.do_PATCH = lambda self: (self.body(), self.send(503, {"code": "service_unavailable", "message": "fora"}))
        st, b, _ = E.req("GET", "cron.php?job=publicar", headers={"X-Cron-Key": CK})
        R.FakeNotion.do_GET, R.FakeNotion.do_PATCH = guardado
        ok(b["jobs"]["publicar"]["publicados"] == 1 and saiu() == n + 4 and pg["properties"]["Status"]["select"]["name"] == "Agendado",
           "publica com a cópia guardada; o Notion fica para depois", str(b))
        cron(1)
        ok(status(p) == "Publicado" and saiu() == n + 4, "Notion voltou → Publicado, sem publicar de novo")
        tira(p)

        print("Instagram fora: disjuntor")
        ps = [novo(f"Fila {i}", em=5) for i in range(3)]
        n = saiu()
        IG.modo = "token"
        avisos()
        IG.chamadas.clear()
        cron()
        av = avisos()
        ok(len(av) == 1 and av[0]["title"] == "Instagram fora: 3 posts parados" and "token" in av[0]["body"], "3 posts, token recusado → UM aviso", str(av))
        k = len(IG.chamadas)
        r = cron(1)
        r2 = cron(3)
        ok(len(IG.chamadas) == k and r2.get("parados") == 3, "nos 5 min seguintes não chama o Instagram", f"{r} {r2}")
        cron(2)
        ok(len(IG.chamadas) == k + 1 and not avisos(), "depois, UM post testa o caminho; sem aviso novo", str(len(IG.chamadas) - k))
        IG.modo = "ok"
        IG.tokens.add("tokentroca" * 6)
        E.write_secrets({**BASE, "instagram": {R.CL_A: {**CONTA, "token": "tokentroca" * 6}}})
        for _ in range(5):
            cron(1)
        ok(saiu() == n + 3 and [status(p) for p in ps] == ["Publicado"] * 3, "token novo → os 3 saem, sem esperar", f"{saiu() - n}")
        ok(not avisos(), "e nenhum aviso a mais")
        tira(*ps)
        E.write_secrets(LIGADO)
        ps = [novo(f"Queda {i}", em=1) for i in range(3)]
        IG.modo = "fora"
        for _ in range(18):
            cron(1)
        av = avisos()
        ok(saiu() == n + 3 and [status(p) for p in ps] == ["Travou"] * 3 and len(av) == 1, "fora do ar por mais de 15 min → Travou, com UM aviso no total", f"{[status(p) for p in ps]} {len(av)}")
        IG.modo = "ok"
        for _ in range(7):
            cron(1)
        ok(saiu() == n + 3, "Instagram voltou: nada sai atrasado por conta própria")
        tira(*ps)

        print("Uma marca com problema não para a outra")
        E.write_secrets({**BASE, "instagram": {R.CL_A: {**CONTA, "token": "tokenruimx" * 6}, R.CL_A2: {"user_id": USER_B, "token": TOKEN_B}}})
        cron()
        ps = [novo(f"A{i}", em=3) for i in range(3)]
        b2 = novo("Da marca 2", em=3, cliente=R.CL_A2)
        for _ in range(4):
            cron(1)
        ok(status(b2) == "Publicado" and IG.publicados[-1]["user"] == USER_B and all(status(p) != "Publicado" for p in ps), "marca 2 publica na conta dela")
        tira(*ps, b2)
        avisos()

        print("Drive fora por um momento")
        E.write_secrets(LIGADO)
        cron()
        p = novo("Drive instável", em=5)
        DRIVE_FORA.append(1)
        r = cron()
        DRIVE_FORA.clear()
        ok(r.get("tentando") == 1 and linha(p)["state"] == "novo", "Drive não respondeu → tenta de novo, sem travar", str(r))
        for _ in range(6):
            cron(1)
        ok(status(p) == "Publicado", "e sai na hora")
        tira(p)

        print("O token ainda funciona? (Saúde)")

        def saude():
            return json.load(open(E.data("saude", "instagram.json")))

        def checou():
            return sum(c[0] == "GET" and c[1] == f"/v27.0/{USER}" for c in IG.chamadas)

        AGORA[0] += datetime.timedelta(days=2)
        IG.chamadas.clear()
        for _ in range(3):
            cron(1)
        ok(checou() == 1 and saude() == {"contas": 1, "recusadas": 0}, "pergunta uma vez por dia, não a cada minuto", f"{checou()} {saude()}")
        AGORA[0] += datetime.timedelta(days=2)
        IG.modo = "fora"
        cron()
        ok(saude()["recusadas"] == 0, "Instagram fora do ar não quer dizer token ruim")
        AGORA[0] += datetime.timedelta(days=2)
        IG.modo = "token"
        cron()
        ok(saude() == {"contas": 1, "recusadas": 1}, "token recusado → Saúde fica sabendo, sem esperar um post")
        IG.modo = "ok"
        cron(5)
        ok(saude()["recusadas"] == 1, "recusado: só confere de novo depois de 1 h")
        cron(60)
        ok(saude()["recusadas"] == 0, "acesso voltou → Saúde volta ao normal")
        E.write_secrets(BASE)
        cron()
        ok(not os.path.exists(E.data("saude", "instagram.json")), "conta desligada → Saúde volta a desligado")
        E.write_secrets(LIGADO)

        print("Remarcado depois de agendado (o caso de 28/12/2026)")

        def minuto(n=1):
            """n visits of the clock, one a minute, with both jobs."""
            for _ in range(n):
                relogio(1)
                for job in ("publicar", "regras"):
                    limpa_cache()
                    st, b, _ = E.req("GET", f"cron.php?job={job}", headers={"X-Cron-Key": CK})
                    assert st == 200, f"{job} {st} {b}"
            return b["jobs"]["regras"]

        VIDEO2 = "https://drive.google.com/file/d/story/view"

        def pagina(p):
            zera_limite()
            limpa_cache()
            return E.req("GET", f"admin.php?view=item&id={p}", cookie=ck_adm)[1]["item"]

        def hora(em):
            return (AGORA[0] + datetime.timedelta(minutes=em)).strftime("%Y-%m-%dT%H:%M")

        def remarca(p, em, video=True):
            """Bruno's "Editar post": a new time and, unless video=False, a new video (that is what needs a new approval)."""
            i = pagina(p)
            antes, novo_ = {"date": i["start"]}, {"date": hora(em)}
            if video:
                antes["driveUrl"], novo_["driveUrl"] = i["driveUrl"], VIDEO2
            return adm({"action": "editar", "id": p, "antes": antes, "novo": novo_})

        def agenda(p, em, **k):
            """Bruno's "Agendar" on the post's page."""
            i = pagina(p)
            return adm({"action": "agendar", "id": p, "antes": i["start"], "date": hora(em), **k})

        def responde(p, decisao="aprovar", **k):
            zera_limite()
            return E.post("approve.php", {"id": p, "decision": decisao, **k}, ck_cli)

        def aprovacao(p):
            return (R.PAGES[p]["properties"]["Aprovação"]["select"] or {}).get("name")

        IG.modo = "ok"
        ck_cli = E.login(R.TOK_A, "1357")
        minuto()
        avisos()
        n = saiu()
        p = novo("Remarcado no painel", em=600)
        minuto()
        st, b = remarca(p, 12)
        ok(st == 200 and b["reaberto"] and status(p) == "Para aprovar", "mudou o vídeo e a hora → volta para aprovação", f"{st} {b}")
        minuto()
        av = avisos()
        ok(len(av) == 1 and av[0]["title"].startswith("Não vai sair às ") and av[0]["body"] == "Falta a aprovação.", "falta menos de 1 h e não está aprovado → aviso no celular", str(av))
        minuto()
        ok(not avisos(), "o aviso não se repete a cada minuto")
        st, b = responde(p)
        ok(st == 200 and b["result"] == "ok" and status(p) == "Para aprovar", "o cliente aprova", f"{st} {b}")
        minuto()
        ok(status(p) == "Para aprovar", "no minuto do 'Desfazer' ainda espera")
        minuto(2)
        ok(status(p) == "Agendado" and aprovacao(p) == "Aprovado", "depois volta SOZINHO para Agendado", f"{status(p)} {aprovacao(p)}")
        minuto(10)
        ok(saiu() == n + 1 and status(p) == "Publicado" and not avisos(), "e sai na hora nova, uma vez, sem aviso falso", f"{saiu() - n} {status(p)}")
        tira(p)

        n = saiu()
        p = novo("Remarcado no Notion", em=600, aprovar="Aprovado")
        minuto()
        R.PAGES[p]["properties"]["Data"]["date"]["start"] = (AGORA[0] + datetime.timedelta(minutes=9)).replace(second=0).isoformat()
        R.PAGES[p]["properties"]["Link Drive"]["url"] = VIDEO2
        minuto()
        ok(status(p) == "Para aprovar", "vídeo e hora mudados no Notion → a regra devolve para aprovação")
        R.PAGES[p]["properties"]["Aprovação"] = R.sel("Aprovado")
        minuto(3)
        ok(status(p) == "Aprovado", "aprovado à mão no Notion → volta ao Status que tinha", status(p))
        minuto(8)
        ok(saiu() == n + 1 and status(p) == "Publicado", "e sai", f"{saiu() - n} {status(p)}")
        tira(p)
        avisos()

        n = saiu()
        p = novo("Aprovado em cima da hora", em=600)
        minuto()
        remarca(p, 3)
        minuto(3)
        responde(p)
        minuto(5)
        ok(saiu() == n + 1 and status(p) == "Publicado", "aprovado na hora marcada → ainda sai, dentro dos 15 min", f"{saiu() - n} {status(p)}")
        tira(p)
        avisos()

        n = saiu()
        p = novo("Desfeito", em=600)
        minuto()
        remarca(p, 8)
        responde(p)
        st, b = responde(p, "desfazer")
        minuto(26)
        ok(b["result"] == "ok" and saiu() == n and status(p) == "Atrasado", "aprovou e desfez → não volta para a agenda e não sai", f"{b.get('result')} {status(p)}")
        av = [a["title"] for a in avisos()]
        ok(av == ["Não vai sair às " + a for a in [av[0].removeprefix("Não vai sair às ")]] + ["Não saiu: Desfeito"], "um aviso antes e um depois da hora", str(av))
        tira(p)

        p = novo("Pediu ajuste", em=600)
        minuto()
        remarca(p, 30)
        responde(p, "ajuste", comment="Trocar a foto")
        minuto(4)
        R.PAGES[p]["properties"]["Aprovação"] = R.sel("Aprovado")
        minuto(4)
        ok(status(p) == "Para aprovar", "pediu ajuste → a agenda antiga é esquecida: só o Bruno agenda de novo", status(p))
        tira(p)
        avisos()

        p = novo("Sem hora não", em=600)
        minuto()
        i, w = pagina(p), len(R.WRITES)
        tenta = lambda d: adm({"action": "editar", "id": p, "antes": {"date": i["start"]}, "novo": {"date": d}})  # noqa: E731
        rs = [tenta(i["start"][:10]), tenta(None), tenta(hora(-60))]
        ok([r[0] for r in rs] == [422] * 3 and "dia e horário" in rs[0][1]["message"] and "já passou" in rs[2][1]["message"] and len(R.WRITES) == w, "agendado: tirar a hora, a data ou pôr no passado → recusado, nada muda", str(rs))
        ok(tenta(hora(700))[0] == 200 and status(p) == "Agendado", "outra hora: continua agendado")
        R.PAGES[p]["properties"]["Data"]["date"]["start"] = AGORA[0].strftime("%Y-%m-%d")
        ok("sem horário" in (precisa().get(f"agendar:{p}") or {}).get("detail", ""), "hora apagada no Notion → aparece em Precisa de você")
        tira(p)
        avisos()

        p = novo("Bruno tirou da agenda", em=600)
        minuto()
        remarca(p, 30)
        zera_limite()
        adm({"action": "status", "id": p, "status": "Para aprovar"})
        responde(p)
        minuto(4)
        av = avisos()
        ok(status(p) == "Para aprovar" and av and "Mude para Agendado" in av[-1]["body"], "o Bruno escolheu o Status à mão → não volta sozinho, mas avisa o que falta", f"{status(p)} {av}")
        pr = precisa()
        ok(pr.get(f"agendar:{p}", {}).get("kind") == "agendar", "e aparece em Precisa de você: 'Aprovado, mas sem agendar'", str(pr.get(f"agendar:{p}")))
        n = saiu()
        minuto(45)
        av = avisos()
        ok(saiu() == n and status(p) == "Atrasado" and [a["title"] for a in av] == ["Não saiu: Bruno tirou da agenda"], "passou da hora aprovado e sem agendar → Atrasado + aviso (antes: silêncio)", f"{status(p)} {av}")
        tira(p)

        p = novo("Pausado e sem aprovar", em=30, aprovar=None)
        zera_limite()
        limpa_cache()
        assert adm({"action": "pausar", "id": p, "on": True})[0] == 200
        q = novo("Outra rede", em=30, aprovar=None, plataforma=("TikTok",))
        minuto(2)
        ok(not avisos(), "pausado, ou que o painel não publica (TikTok) → sem aviso")
        tira(p, q)

        p = novo("Notion fora na volta", em=600)
        minuto()
        remarca(p, 30)
        responde(p)
        relogio(3)
        guardado = R.FakeNotion.do_PATCH
        R.FakeNotion.do_PATCH = lambda self: (self.body(), self.send(503, {"code": "service_unavailable", "message": "fora"}))
        limpa_cache()
        st, b, _ = E.req("GET", "cron.php?job=regras", headers={"X-Cron-Key": CK})
        R.FakeNotion.do_PATCH = guardado
        ok(status(p) == "Para aprovar", "o Notion falhou ao gravar", f"{st} {b}")
        minuto(2)
        ok(status(p) == "Agendado", "no minuto seguinte tenta de novo e volta para Agendado", status(p))
        tira(p)
        avisos()

        print("O horário é do Bruno: mudar só a hora não derruba a aprovação")
        IG.modo = "ok"
        n = saiu()
        p = novo("Só a hora, no painel", em=600)
        minuto()
        st, b = remarca(p, 12, video=False)
        ok(st == 200 and not b["reaberto"] and status(p) == "Agendado" and b["item"]["approved"], "hora nova no painel → continua Agendado", f"{st} {b}")
        q = novo("Só a hora, no Notion", em=600)
        db = sqlite3.connect(E.data("painel.sqlite"), timeout=5)
        db.execute("UPDATE approvals SET fp = 'antes-de-28-12' WHERE post = ?", (q,))   # a row saved by the old rule (time inside fp)
        db.commit()
        db.close()
        minuto()
        R.PAGES[q]["properties"]["Data"]["date"]["start"] = (AGORA[0] + datetime.timedelta(minutes=9)).replace(second=0).isoformat()
        minuto(14)
        ok(saiu() == n + 2 and status(p) == status(q) == "Publicado" and not avisos(), "os dois saem na hora nova, uma vez, sem aviso", f"{saiu() - n} {status(p)} {status(q)}")
        st, b = agenda(p, 60)
        ok(st == 409 and "já saiu" in b["message"], "o que já saiu não agenda de novo", f"{st} {b}")
        tira(p, q)

        print("Agendar na página do post")
        n = saiu()
        p = novo("Agendar", em=600, aprovar=None)
        R.PAGES[p]["properties"]["Status"] = R.sel("Para aprovar")
        w = len(R.WRITES)
        st, b = agenda(p, 12)
        ok(st == 409 and "não está aprovado" in b["message"] and len(R.WRITES) == w and not pagina(p)["approved"], "sem aprovação → não agenda, nada escrito", f"{st} {b}")
        st, b = responde(p)
        ok(st == 200 and pagina(p)["approved"], "o cliente aprova → dá para agendar", f"{st} {b}")
        w = len(R.WRITES)
        st, b = agenda(p, -5)
        ok(st == 422 and "já passou" in b["message"], "horário que passou → 422", f"{st} {b}")
        st, b = agenda(p, 12, date=hora(12)[:10])
        ok(st == 422, "só o dia, sem hora → 422", f"{st} {b}")
        st, b = agenda(p, 12, antes="2020-01-01T10:00:00-03:00")
        ok(st == 409 and len(R.WRITES) == w, "a data mudou no Notion enquanto isso → 409; até aqui nada escrito", f"{st} {b}")
        st, b = agenda(p, 12)
        ok(st == 200 and status(p) == "Agendado" and len(R.WRITES) == w + 1, "Agendar → Agendado, uma escrita", f"{st} {b}")
        st, b = responde(p, "desfazer")
        ok(status(p) == "Agendado" and aprovacao(p) == "Aprovado", "depois de agendado o cliente não desfaz mais", f"{st} {b}")
        minuto(14)
        ok(saiu() == n + 1 and status(p) == "Publicado" and not avisos(), "sai sozinho na hora", f"{saiu() - n} {status(p)}")
        tira(p)

        n = saiu()
        p = novo("Perdeu a hora", em=5, aprovar=None)
        R.PAGES[p]["properties"]["Status"] = R.sel("Para aprovar")
        responde(p)
        minuto(22)
        ok(status(p) == "Atrasado" and pagina(p)["approved"], "aprovado e não agendado: passou da hora → Atrasado, ainda aprovado", status(p))
        st, b = agenda(p, 6)
        minuto(8)
        ok(st == 200 and saiu() == n + 1 and status(p) == "Publicado", "novo horário → sai, sem pedir aprovação de novo", f"{st} {saiu() - n} {status(p)}")
        tira(p)

        n = saiu()
        p = novo("Vídeo trocado", em=60)
        minuto()
        R.PAGES[p]["properties"]["Link Drive"]["url"] = VIDEO2
        st, b = agenda(p, 5)
        ok(st == 409, "vídeo trocado no Notion → não agenda", f"{st} {b}")
        zera_limite()
        adm({"action": "status", "id": p, "status": "Bloqueado"})
        st, b = agenda(p, 5)
        minuto(8)
        ok(st == 409 and saiu() == n and status(p) == "Bloqueado", "bloqueado → não agenda e não sai", f"{st} {b}")
        tira(p)
        avisos()

        print("Segredos")
        log = open(E.data("painel.log"), encoding="utf-8").read()
        ok(not any(t in log for t in IG.tokens) and "Legenda de teste" not in log and USER not in log, "painel.log sem token, sem legenda e sem a conta")
        st, b, _ = E.req("GET", "cron.php?job=publicar", headers={"X-Cron-Key": CK})
        ok(all(isinstance(v, int) for v in b["jobs"]["publicar"].values()), "a resposta do cron tem só números")
        ok("erros" not in b["jobs"]["publicar"] and "cron publicar" not in log and " ERROR publicar" not in log.upper().replace("PUBLICAR", "publicar"), "nenhum erro de programa no log")
    finally:
        E.close()
        fake.shutdown()
        time.sleep(0.2)
        shutil.rmtree(E.priv, ignore_errors=True)
    print(f"\n{'✓ Todos os testes de publicação passaram.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s): ' + '; '.join(H.FALHAS)}")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
