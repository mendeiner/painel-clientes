#!/usr/bin/env python3
"""The warning about the day's Stories (lib/stories.php) and the two clocks (3.2), end to end, with test_publicar.py's fake
Instagram, Notion and push service. Fake data only.

  python tools/test_stories.py
"""
import datetime
import json
import os
import shutil
import sqlite3
import sys
import threading
import time
from http.server import ThreadingHTTPServer

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
import test_publicar as P  # noqa: E402
from harness3 import R, ok  # noqa: E402

CK2 = "g" * 40
SEQ = iter(range(0xA00, 0xAFF))


def main():
    phones, vapid = {"/sub/bruno": P.node("keys")}, P.node("vapid")
    fake = ThreadingHTTPServer(("127.0.0.1", 0), P.Fake)
    threading.Thread(target=fake.serve_forever, daemon=True).start()
    origin = f"http://127.0.0.1:{fake.server_address[1]}"
    E = H.Env({}, env={"PAINEL_TEST_PUSH_ORIGIN": origin, "PAINEL_TEST_INSTAGRAM": origin, "PAINEL_TEST_DRIVE": origin})
    BASE = {"cron_key": P.CK, "admin": P.ADMIN, "vapid": {"public": vapid["public"], "private": vapid["d"], "subject": "mailto:painel@teste.invalid"},
            "pipeline_brands": [R.CL_A], "instagram": {R.CL_A: {"user_id": P.USER, "token": P.TOKEN}}}
    REGRA = {"ate": "12:00", "dias": [2, 3, 4, 5, 6, 7], "fechado": [["2027-03-18", "2027-03-19"]]}   # closed on Mondays

    def relogio(quando):
        P.AGORA[0] = datetime.datetime.strptime(quando, "%Y-%m-%d %H:%M").replace(tzinfo=R.SP)
        open(os.path.join(E.priv, "now.txt"), "w").write(P.AGORA[0].strftime("%Y-%m-%dT%H:%M:%S"))
        shutil.rmtree(E.data("cache"), ignore_errors=True)
        shutil.rmtree(E.data("ratelimit"), ignore_errors=True)

    def cron(quando, job="stories", chave=P.CK):
        relogio(quando)
        st, b, _ = E.req("GET", "cron.php" + (f"?job={job}" if job else ""), headers={"X-Cron-Key": chave})
        return b["jobs"][job] if job and st == 200 else (st, b)

    def avisos():
        out = [x["payload"] for x in P.node("check", stdin=json.dumps({"vapidPublic": vapid["public"], "phones": phones, "received": list(P.PUSH)})) if x["ok"]]
        P.PUSH.clear()
        return out

    def story(titulo, quando, status="Agendado", aprovar=True, plataforma="IG Story", arquivo="story"):
        p = R.uid(next(SEQ))
        dia, hora = quando.split(" ")
        pg = R.post(p, R.CL_A, titulo, status, data=R.utc(dia, hora))
        pr = pg["properties"]
        pr["Plataforma"]["multi_select"] = [{"name": plataforma}]
        pr["Link Drive"] = {"type": "url", "url": f"https://drive.google.com/file/d/{arquivo}/view"}
        pr["Legenda"], pr["Hashtags"], pr["Instagram ID"] = R.rt(""), R.rt(""), R.rt("")
        R.PAGES[p] = pg
        if aprovar:
            st, b = E.post("admin.php", {"action": "status", "id": p, "status": status}, ck)
            assert st == 200, f"{st} {b}"
        return p

    def muda(p, status):
        R.PAGES[p]["properties"]["Status"] = R.sel(status)

    def linhas():
        shutil.rmtree(E.data("cache"), ignore_errors=True)
        b = E.req("GET", "admin.php?view=hoje", cookie=ck)[1]
        return [n for n in b["needs"] if n["kind"] == "stories"]

    try:
        relogio("2027-03-09 08:00")   # a Tuesday
        E.write_secrets(BASE)
        ck = (E.req("POST", "admin.php", {"action": "login", **P.ADMIN}, headers=E.BOA)[2].get("Set-Cookie") or "").split(";")[0]
        E.post("admin.php", {"action": "push_subscribe", "subscription": {"endpoint": origin + "/sub/bruno", "keys": {
            "p256dh": phones["/sub/bruno"]["public"], "auth": phones["/sub/bruno"]["auth"]}}}, ck)

        print("Desligado e véspera")
        ok(cron("2027-03-09 18:30") == "desligado" and not avisos() and not linhas(), "sem regra: desligado")
        E.write_secrets({**BASE, "stories_ate": {R.CL_A: REGRA}})
        ok(cron("2027-03-09 17:59")["problemas"] == 0, "antes das 18:00: não olha amanhã")
        r = cron("2027-03-09 18:00")
        av = avisos()
        ok(r == {"marcas": 1, "problemas": 1, "enviados": 1} and len(av) == 1 and av[0]["title"].endswith(": stories de amanhã")
           and av[0]["body"] == "Nenhum story no ar nem agendado. O limite é 12:00." and av[0]["url"].endswith("dia=2027-03-10"), "véspera sem nada: um aviso", f"{r} {av}")
        cron("2027-03-09 18:01")
        ok(not avisos(), "um minuto depois: não repete")
        n = linhas()
        ok(len(n) == 1 and n[0]["title"] == "Stories de amanhã" and n[0]["priority"] == "urgente" and n[0]["brand"] == R.CL_A, "e aparece em Precisa de você", str(n))
        a, b = story("Cardápio", "2027-03-10 11:00"), story("Prato", "2027-03-10 11:01")
        ok(cron("2027-03-09 18:05")["problemas"] == 0 and not linhas(), "dois agendados: some sozinho")

        print("No dia")
        ok(cron("2027-03-10 10:59")["problemas"] == 0, "agendados para daqui a pouco: tudo certo")
        muda(a, "Publicado")
        ok(cron("2027-03-10 11:03")["problemas"] == 0, "passou 2 min da hora: ainda pode estar saindo")
        muda(b, "Para aprovar")   # what happened on 2026-12-26: the time changed, the approval fell, nobody was told
        cron("2027-03-10 11:29")
        ok(not avisos() and len(linhas()) == 1, "11:29: só no painel")
        cron("2027-03-10 11:30")
        av = avisos()
        ok(len(av) == 1 and av[0]["title"].endswith(": stories de hoje") and av[0]["body"] == "1 no ar, falta 1: Prato. O limite é 12:00.", "11:30: aviso com o nome do que falta", str(av))
        cron("2027-03-10 11:45")
        ok(not avisos(), "um aviso só por dia")
        ok(cron("2027-03-10 13:01")["problemas"] == 0 and not linhas(), "1 h depois do limite: sai da lista")
        c = story("Story da noite", "2027-03-10 20:00", "Em produção", aprovar=False)
        muda(b, "Publicado")
        ok(cron("2027-03-10 11:50")["problemas"] == 0, "story marcado para depois do limite não conta")

        print("O que não vai sair sozinho")
        relogio("2027-03-11 08:00")
        p = story("Trocado", "2027-03-11 11:00")
        R.PAGES[p]["properties"]["Link Drive"]["url"] = "https://drive.google.com/file/d/outro/view"
        cron("2027-03-11 10:00")
        ok(linhas() and "Trocado" in linhas()[0]["detail"], "vídeo trocado depois de aprovado: falta")
        E.post("admin.php", {"action": "status", "id": p, "status": "Agendado"}, ck)
        ok(cron("2027-03-11 10:01")["problemas"] == 0, "aprovado de novo: certo")
        q = story("Pausado", "2027-03-11 11:05")
        E.post("admin.php", {"action": "pausar", "id": q, "on": True}, ck)
        ok(cron("2027-03-11 10:02")["problemas"] == 0, "pausado de propósito: não avisa")
        s = story("Sem horário", "2027-03-11 11:00", aprovar=False)
        R.PAGES[s]["properties"]["Data"]["date"]["start"] = "2027-03-11"
        ok(cron("2027-03-11 10:03")["problemas"] == 1, "sem horário: falta")
        R.PAGES[s]["in_trash"] = True
        reel = story("Reel", "2027-03-11 11:00", "Em produção", aprovar=False, plataforma="IG Reel")
        ok(cron("2027-03-11 10:04")["problemas"] == 0, "Reel não conta como story")
        db = sqlite3.connect(E.data("painel.sqlite"))
        db.execute("INSERT INTO publish (post, brand, due, state, at) VALUES (?, ?, 0, 'publicado', '')", (p, R.CL_A))
        db.commit()
        db.close()
        ok(cron("2027-03-11 11:40")["problemas"] == 0, "saiu, mas o Notion ainda não sabe: conta como no ar")
        avisos()

        print("Postado à mão, folga e Instagram fora")
        P.IG.chamadas.clear()
        P.IG.publicados.append({"id": "7", "container": "x", "user": P.USER, "timestamp": "2027-03-12T11:20:00-03:00"})
        ok(cron("2027-03-12 11:30")["problemas"] == 0 and not avisos(), "nada no Notion, story de hoje no Instagram: tudo certo")
        n = len(P.IG.chamadas)
        cron("2027-03-12 11:31")
        ok(n == 1 and len(P.IG.chamadas) == 1, "pergunta ao Instagram uma vez", str(n))
        P.IG.modo = "fora"
        ok(cron("2027-03-13 11:30")["enviados"] == 1 and len(avisos()) == 1, "Instagram não responde: avisa mesmo assim")
        P.IG.modo = "ok"
        cron("2027-03-14 18:30")
        ok(not avisos(), "domingo à noite: segunda é folga, sem aviso")
        ok(cron("2027-03-15 11:30")["problemas"] == 0, "segunda: folga")
        ok(cron("2027-03-17 18:30")["problemas"] == 0 and cron("2027-03-18 11:30")["problemas"] == 0 and not avisos(), "período fechado: silêncio")
        ok(cron("2027-03-19 18:30")["enviados"] == 1, "véspera da volta: avisa")
        avisos()
        P.PUSH.clear()

        print("Marca que o painel não publica")
        relogio("2027-03-23 08:00")
        story("Sem conta", "2027-03-24 11:00")
        ok(cron("2027-03-23 18:30")["problemas"] == 0, "conectada: agendado conta como certo")
        E.write_secrets({**BASE, "stories_ate": {R.CL_A: REGRA}, "instagram": {}})
        ok(cron("2027-03-23 18:31")["enviados"] == 1 and "Sem conta" in avisos()[0]["body"], "conta desligada: avisa já na véspera")
        P.PUSH.clear()

        print("Dois relógios (3.2)")
        E.write_secrets(BASE)
        ok(cron("2027-03-20 09:00", None, CK2)[0] == 404, "chave reserva sem configurar: 404")
        E.write_secrets({**BASE, "cron_key_github": CK2})
        ok(cron("2027-03-20 09:00", None)[0] == 200 and cron("2027-03-20 09:02", None, CK2)[0] == 200, "as duas chaves funcionam")
        ok(cron("2027-03-20 09:02", None, "z" * 40)[0] == 404, "outra chave: 404")
        avisos()
        cron("2027-03-20 09:09", None, CK2)
        ok(not avisos(), "o principal calado há 9 min: ainda normal")
        cron("2027-03-20 09:15", None, CK2)
        av = avisos()
        ok(len(av) == 1 and "cron-job.org) parou há 15 min" in av[0]["body"], "o principal parou: a visita do reserva avisa", str(av))
        cron("2027-03-20 09:20", None, CK2)
        ok(not avisos(), "sem repetir")
        cron("2027-03-20 09:21", None)
        ok(json.load(open(E.data("saude_avisado.json"))) == [], "o principal voltou: normal")
        cron("2027-03-20 14:00", None)
        ok(not avisos(), "o GitHub atrasa horas: normal")
        cron("2027-03-20 15:30", None)
        av = avisos()
        ok(len(av) == 1 and "GitHub) não chama há 6 h" in av[0]["body"], "6 h sem o reserva: avisa", str(av))
        cron("2027-03-20 15:31", None)
        ok(not avisos(), "sem repetir")
        E.write_secrets({**BASE, "cron_key_github": CK2, "integracao_key": "n" * 40})

        def n8n(quando):
            relogio(quando)
            return E.req("POST", "integracao.php", {"action": "saude"}, headers={"X-Integracao-Key": "n" * 40})[0]
        ok(n8n("2027-03-20 15:50") == 200, "n8n confere a saúde")
        av = avisos()
        ok(len(av) == 1 and "Último cron há 19 min" in av[0]["body"], "o reserva já estava parado e o principal para também: avisa", str(av))
        n8n("2027-03-20 16:05")
        ok(not avisos(), "sem repetir")
        cron("2027-03-20 16:10", None)
        ok(not avisos(), "o principal volta: o reserva, já avisado, não avisa de novo")
        log = open(E.data("painel.log"), encoding="utf-8").read()
        ok(" ERROR " not in log and CK2 not in log, "nenhum erro de programa, nenhuma chave no log", "\n".join(x for x in log.splitlines() if " ERROR " in x)[:600])
    finally:
        E.close()
        fake.shutdown()
        time.sleep(0.2)
        shutil.rmtree(E.priv, ignore_errors=True)
    print(f"\n{'✓ Todos os testes dos stories passaram.' if not H.FALHAS else f'✗ {len(H.FALHAS)} falha(s): ' + '; '.join(H.FALHAS)}")
    return 1 if H.FALHAS else 0


if __name__ == "__main__":
    sys.exit(main())
