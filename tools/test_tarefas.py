"""Step 6.6: the Tarefas queue (lib/tarefas.php, tasks.php, admin.php tarefa / retomar / ?view=tarefas).
Real PHP + real SQLite + fake Notion (harness3). Time is moved with <private>/now.txt (test hook in painel_now).
Two claims at once: TWO separate PHP servers on the same private folder (two processes, one SQLite file).
    python tools/test_tarefas.py
"""
import json
import os
import subprocess
import sys
import threading
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import harness3 as H  # noqa: E402
from harness3 import R, ok  # noqa: E402
from test_write import porta_livre  # noqa: E402

ADMIN_TOKEN = "AdminTesteToken0123456789abcdefghijklmnopq"
ADMIN_PIN = "4321"
WORKER = "w" * 40
CRON = "c" * 40


def main():
    E = H.Env({"admin": {"token": ADMIN_TOKEN, "pin": ADMIN_PIN}, "worker_key": WORKER, "cron_key": CRON})
    respostas = H.tempfile.mkdtemp(prefix="painel_tar_resp_")
    outro = None

    def keep(name, obj):
        os.makedirs(os.path.join(respostas, "admin"), exist_ok=True)
        json.dump(obj, open(os.path.join(respostas, "admin", name), "w", encoding="utf-8"), ensure_ascii=False)

    def agora(dt):
        open(os.path.join(E.priv, "now.txt"), "w").write(dt)

    def w(corpo, key=WORKER, base=None):
        h = {"X-Worker-Key": key} if key else {}
        if base is None:
            return E.req("POST", "tasks.php", corpo, headers=h)[:2]
        r = urllib.request.Request(base + "tasks.php", data=json.dumps(corpo).encode(), headers={"Content-Type": "application/json", **h}, method="POST")
        try:
            with urllib.request.urlopen(r, timeout=40) as resp:
                return resp.status, json.loads(resp.read())
        except urllib.error.HTTPError as e:
            return e.code, {}

    def adm(corpo, ck):
        return E.post("admin.php", corpo, ck)

    def lista(ck):
        st, b, _ = E.req("GET", "admin.php?view=tarefas", cookie=ck)
        return st, b

    def nova(ck, title="Teste: render", passos=("Abrir projeto", "Renderizar", "Exportar"), **kw):
        st, b = adm({"action": "tarefa", "tipo": "outro", "title": title, "passos": list(passos), **kw}, ck)
        assert st == 200, (st, b)
        return b["task"]

    def cron():
        st, b, _ = E.req("GET", "cron.php?job=tarefas", headers={"X-Cron-Key": CRON})
        return st, b

    try:
        agora("2027-01-04T10:00:00-03:00")
        st, b, h = E.req("POST", "admin.php", {"action": "login", "token": ADMIN_TOKEN, "pin": ADMIN_PIN}, headers=E.BOA)
        ck = (h.get("Set-Cookie") or "").split(";")[0]
        ck_a = E.login(R.TOK_A, "1357")

        print("6.6 Porta do computador (tasks.php)")
        ok(w({"action": "ping"}, key="")[0] == 404, "sem chave → 404 (como se não existisse)")
        ok(w({"action": "ping"}, key="x" * 40)[0] == 404, "chave errada → 404")
        st, b = w({"action": "ping"})
        pc = json.load(open(E.data("saude", "pc.json")))
        ok(st == 200 and pc.get("at", "").startswith("2027-01-04T10:00"), "ping com a chave → 200 e grava 'PC visto em'", f"{st} {pc}")
        st, b = w({"action": "claim"})
        ok(st == 200 and b == {"task": None}, "fila vazia → task null")
        st, b, _ = E.req("GET", "admin.php?view=tarefas", headers={"X-Worker-Key": WORKER})
        ok(st == 401, "a chave do computador NÃO abre o admin (ver tarefas) → 401", str(st))
        st, b, _ = E.req("POST", "admin.php", {"action": "retomar", "id": "0" * 16}, headers={**E.BOA, "X-Worker-Key": WORKER})
        ok(st == 401, "a chave do computador NÃO retoma nem cria tarefas no admin → 401", str(st))
        st, b = w({"action": "retomar", "id": "0" * 16})
        ok(st == 400, "tasks.php não tem 'retomar' (só o Bruno) → 400", str(st))

        print("6.6 Criar (admin)")
        for corpo, nome in [({"tipo": "dançar", "title": "x", "passos": ["a"]}, "tipo desconhecido"),
                            ({"tipo": "outro", "title": "", "passos": ["a"]}, "sem título"),
                            ({"tipo": "outro", "title": "x", "passos": []}, "sem passos"),
                            ({"tipo": "outro", "title": "x", "passos": ["a"] * 21}, "21 passos"),
                            ({"tipo": "outro", "title": "x", "passos": ["a"], "post": "abc"}, "post que não é id")]:
            st, b = adm({"action": "tarefa", **corpo}, ck)
            ok(st == 400, f"{nome} → 400", str(st))
        st, b = adm({"action": "tarefa", "tipo": "outro", "title": "x", "passos": ["a"]}, ck_a)
        ok(st == 401, "cookie de cliente não cria tarefa → 401", str(st))
        st, b = adm({"action": "tarefa", "tipo": "outro", "title": "Teste: Reel da pizza", "passos": ["Abrir projeto", "Renderizar", "Exportar"],
                     "material": ["G:/Projetos/Teste/pizza.drp"], "esperado": "MP4 na pasta de exportação", "brand": R.CL_A}, ck)
        keep("tarefa.json", b)
        t1 = b["task"]
        ok(st == 200 and t1["estado"] == "fila" and t1["tentativa"] == 0 and t1["passo"] == 0 and t1["passos"] == ["Abrir projeto", "Renderizar", "Exportar"]
           and t1["brand"] == R.CL_A and t1["log"][0]["texto"] == "Criada.", "tarefa criada na fila (passos, material, marca, log)", str(b)[:300])

        print("6.6 Pegar, passos, terminar")
        st, b = w({"action": "claim"})
        c = b["task"]
        ok(st == 200 and c["id"] == t1["id"] and c["estado"] == "rodando" and c["tentativa"] == 1 and c["ate"].startswith("2027-01-04T10:10"),
           "claim → rodando, tentativa 1, prazo +10 min", str(c)[:200])
        ok(w({"action": "claim"})[1] == {"task": None}, "a mesma tarefa não sai duas vezes")
        st, b = w({"action": "checkpoint", "id": c["id"], "tentativa": 1, "passo": 1, "texto": "Projeto aberto"})
        ok(st == 200 and b["task"]["passo"] == 1 and b["task"]["log"][-1]["texto"] == "Projeto aberto", "checkpoint passo 1 → guardado + linha no log")
        for corpo, nome in [({"passo": 0}, "passo 0"), ({"passo": 4}, "passo além do último"), ({"passo": "2"}, "passo em texto")]:
            st, b = w({"action": "checkpoint", "id": c["id"], "tentativa": 1, **corpo})
            ok(st == 400, f"checkpoint {nome} → 400", str(st))
        st, b = w({"action": "checkpoint", "id": "f" * 16, "tentativa": 1, "passo": 1})
        ok(st == 404, "tarefa que não existe → 404", str(st))

        print("6.6 Lease: prazo, extend, janitor")
        agora("2027-01-04T10:09:00-03:00")
        st, b = w({"action": "extend", "id": c["id"], "tentativa": 1})
        ok(st == 200 and b["task"]["ate"].startswith("2027-01-04T10:19"), "extend aos 9 min → prazo vai para 10:19")
        agora("2027-01-04T10:15:00-03:00")
        st, b = w({"action": "claim"})
        ok(b == {"task": None}, "passo longo com extend: aos 15 min ninguém mais pega a tarefa")
        agora("2027-01-04T10:20:00-03:00")
        st, b = cron()
        ok(st == 200 and b["jobs"]["tarefas"] == {"devolvidas": 1}, "prazo passou → o janitor do cron devolve para a fila", str(b.get("jobs")))
        st, b = w({"action": "checkpoint", "id": c["id"], "tentativa": 1, "passo": 2})
        ok(st == 409, "a execução antiga acorda e manda o passo 2 → 409 (tentativa velha)", str(st))
        st, b = w({"action": "claim"})
        c2 = b["task"]
        ok(c2 and c2["id"] == c["id"] and c2["tentativa"] == 2 and c2["passo"] == 1 and "parou de responder" in c2["log"][-2]["texto"],
           "pode ser pega de novo: tentativa 2, continua do passo 1", str(c2)[:300])
        for op, extra in [("checkpoint", {"passo": 2}), ("extend", {}), ("finish", {}), ("fail", {"erro": "x"})]:
            n_log = len(lista(ck)[1]["tasks"][0]["log"])
            st, b = w({"action": op, "id": c["id"], "tentativa": 1, **extra})
            t_now = next(t for t in lista(ck)[1]["tasks"] if t["id"] == c["id"])
            ok(st == 409 and t_now["estado"] == "rodando" and t_now["tentativa"] == 2 and t_now["passo"] == 1 and len(t_now["log"]) == n_log,
               f"{op} com tentativa velha → 409 e nada muda", f"{st} {t_now['estado']} {t_now['passo']}")
        st, b = w({"action": "checkpoint", "id": c["id"], "tentativa": 2, "passo": 2})
        st, b = w({"action": "checkpoint", "id": c["id"], "tentativa": 2, "passo": 1})
        ok(st == 409, "checkpoint não volta para um passo anterior → 409", str(st))
        st, b = w({"action": "finish", "id": c["id"], "tentativa": 2, "resultado": "G:/Exports/Teste/P7K2.mp4"})
        ok(st == 200 and b["task"]["estado"] == "feito" and b["task"]["resultado"] == "G:/Exports/Teste/P7K2.mp4", "finish → Feito com o resultado")
        ok(w({"action": "extend", "id": c["id"], "tentativa": 2})[0] == 409, "tarefa Feita não aceita mais relatos → 409")

        print("6.6 Falhas: espera crescente + jitter, 3 → Travou")
        agora("2027-01-04T11:00:00-03:00")
        t2 = nova(ck, "Teste: falha sempre", ("Passo A", "Passo B"))
        t3 = nova(ck, "Teste: mesma marca, depois")
        c = w({"action": "claim"})[1]["task"]
        ok(c["id"] == t2["id"], "a mais antiga sai primeiro")
        w({"action": "checkpoint", "id": t2["id"], "tentativa": 1, "passo": 1})
        st, b = w({"action": "fail", "id": t2["id"], "tentativa": 1, "erro": "Resolve não abriu"})
        e1 = b["task"]["espera"]
        import datetime
        ts = lambda s: datetime.datetime.fromisoformat(s).timestamp()
        base = ts("2027-01-04T11:00:00-03:00")
        ok(st == 200 and b["task"]["estado"] == "fila" and b["task"]["erro"] == "Resolve não abriu" and 61 <= ts(e1) - base <= 90,
           "1ª falha → volta para a fila e espera 1 min + 1…30 s", f"{e1}")
        c = w({"action": "claim"})[1]["task"]
        ok(c["id"] == t3["id"], "esperando o retry, a próxima tarefa (mesma marca) sai antes: não trava a fila")
        agora("2027-01-04T11:02:00-03:00")
        c = w({"action": "claim"})[1]["task"]
        ok(c["id"] == t2["id"] and c["tentativa"] == 2 and c["passo"] == 1, "depois da espera: tentativa 2, do passo 1")
        st, b = w({"action": "fail", "id": t2["id"], "tentativa": 2, "erro": "Resolve não abriu de novo"})
        e2 = ts(b["task"]["espera"]) - ts("2027-01-04T11:02:00-03:00")
        ok(121 <= e2 <= 150, "2ª falha → espera 2 min + jitter (cresce)", str(e2))
        agora("2027-01-04T11:05:00-03:00")
        c = w({"action": "claim"})[1]["task"]
        st, b = w({"action": "fail", "id": t2["id"], "tentativa": 3, "erro": "Disco cheio"})
        ok(st == 200 and b["task"]["estado"] == "travou" and b["task"]["erro"] == "Disco cheio" and b["task"]["passo"] == 1,
           "3ª falha → Travou, guardando o último passo e o último erro")
        sau = json.load(open(E.data("saude", "tarefas.json")))
        ok(sau["travou"] == [{"id": t2["id"], "title": "Teste: falha sempre"}], "Saúde: a tarefa travada aparece (vira 'Precisa de você')", str(sau))
        st, hoje, _ = E.req("GET", "admin.php?view=hoje", cookie=ck)
        ok(any(n["key"] == f"travou:{t2['id']}" and n["priority"] == "urgente" for n in hoje["needs"]), "Hoje: 'Tarefa travou' em Precisa de você, urgente")
        ok(hoje["tasks"] == [], "Hoje: o que é do computador não entra em 'Suas tarefas'")
        t4 = nova(ck, "Teste: depois da travada")
        c = w({"action": "claim"})[1]["task"]
        ok(c["id"] == t4["id"], "uma tarefa Travou não bloqueia a próxima (nem da mesma marca)")
        jit = []
        for i in range(5):
            agora(f"2027-01-04T12:0{i}:00-03:00")
            tj = nova(ck, f"Teste: jitter {i}", ("a",))
            cj = w({"action": "claim"})[1]["task"]
            while cj and cj["id"] != tj["id"]:
                w({"action": "finish", "id": cj["id"], "tentativa": cj["tentativa"]})
                cj = w({"action": "claim"})[1]["task"]
            b = w({"action": "fail", "id": tj["id"], "tentativa": 1, "erro": "x"})[1]
            jit.append(ts(b["task"]["espera"]) - ts(f"2027-01-04T12:0{i}:00-03:00"))
        ok(len(set(jit)) > 1 and all(61 <= j <= 90 for j in jit), "a espera nunca é sempre igual (jitter)", str(jit))

        print("6.6 Retomar (Bruno)")
        st, b = adm({"action": "retomar", "id": t3["id"]}, ck)
        ok(st == 409, "retomar uma tarefa que não travou → 409", str(st))
        st, b = adm({"action": "retomar", "id": t2["id"]}, ck)
        keep("retomar.json", b)
        ok(st == 200 and b["task"]["estado"] == "fila" and b["task"]["tentativa"] == 0 and b["task"]["passo"] == 1
           and "continua do passo 2" in b["task"]["log"][-1]["texto"], "Retomar → fila, tentativas novas, continua do passo 2", str(b)[:300])
        agora("2027-01-04T13:00:00-03:00")
        cj = w({"action": "claim"})[1]["task"]
        while cj and cj["id"] != t2["id"]:
            w({"action": "finish", "id": cj["id"], "tentativa": cj["tentativa"]})
            cj = w({"action": "claim"})[1]["task"]
        ok(cj and cj["tentativa"] == 1 and cj["passo"] == 1, "o computador pega de novo: tentativa 1, último passo feito = 1")
        st, _ = w({"action": "finish", "id": t2["id"], "tentativa": 1, "execucao": 1})
        ok(st == 409, "a tentativa 1 anterior ao Retomar não pode terminar a nova execução")
        st, b = w({"action": "precisa", "id": t2["id"], "tentativa": 1, "execucao": cj["execucao"], "texto": "Qual música usar?"})
        ok(st == 200 and b["task"]["estado"] == "precisa", "o computador pergunta → Precisa de você")
        st, hoje, _ = E.req("GET", "admin.php?view=hoje", cookie=ck)
        ok(any(n["key"] == f"precisa:{t2['id']}" and "Qual música usar?" in n["detail"] for n in hoje["needs"]), "Hoje: a pergunta aparece em Precisa de você")
        ok(next(n for n in hoje["needs"] if n["key"] == f"precisa:{t2['id']}")["tarefa"] == {"id": t2["id"], "mao": True}, "com os botões Retomar e Já fiz à mão")
        st, b = adm({"action": "retomar", "id": t2["id"]}, ck)
        ok(st == 200 and b["task"]["estado"] == "fila", "Retomar depois de responder → fila")
        st, b = lista(ck)
        keep("tarefas.json", b)
        ok(st == 200 and b["count"]["travou"] == 0 and b["count"]["fila"] >= 1 and b["count"]["feito"] >= 1, "?view=tarefas: lista + contagem por estado", str(b["count"]))
        st, b = lista(ck_a)
        ok(st == 401, "cookie de cliente não vê tarefas → 401", str(st))

        print("6.6 Duas execuções ao mesmo tempo (2 servidores PHP, um SQLite)")
        agora("2027-01-04T14:00:00-03:00")
        # empty the queue first
        cj = w({"action": "claim"})[1]["task"]
        while cj:
            w({"action": "finish", "id": cj["id"], "tentativa": cj["tentativa"], "execucao": cj["execucao"]})
            cj = w({"action": "claim"})[1]["task"]
        novas = {nova(ck, f"Teste: corrida {i}", ("a",))["id"] for i in range(4)}
        p2 = porta_livre()
        env = dict(os.environ, PAINEL_TEST_PRIVATE=E.priv, PAINEL_TEST_NOTION=f"http://127.0.0.1:{E.fake.server_address[1]}")
        outro = subprocess.Popen([H.PHP, "-c", H.PHP_INI, "-S", f"127.0.0.1:{p2}", os.path.join(H.RAIZ, "tools", "write_router.php")],
                                 cwd=H.RAIZ, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        base2 = f"http://127.0.0.1:{p2}/painel/api/"
        for _ in range(50):
            try:
                urllib.request.urlopen(base2 + "health.php", timeout=2)
                break
            except Exception:
                H.time.sleep(0.1)
        got, start = [], threading.Barrier(12)

        def corre(base):
            start.wait()
            st, b = w({"action": "claim"}, base=base)
            got.append((st, (b.get("task") or {}).get("id")))
        ths = [threading.Thread(target=corre, args=(E.base if i % 2 else base2,)) for i in range(12)]
        [t.start() for t in ths]
        [t.join() for t in ths]
        ids = [i for _, i in got if i]
        ok(all(s == 200 for s, _ in got) and sorted(ids) == sorted(novas) and len(ids) == len(set(ids)),
           "12 claims juntos em 2 processos, 4 tarefas → cada tarefa sai UMA vez, ninguém pega a mesma", str(got))

        print("6.6 Contrato (respostas reais do PHP)")
        ok_c, saida = H.contract(respostas)
        ok(ok_c, "respostas de tarefas batem com o contrato", saida)
    finally:
        if outro:
            outro.terminate()
        E.close()
    if H.FALHAS:
        print(f"\n✗ {len(H.FALHAS)} falha(s).")
        return 1
    print("\n✓ Tarefas (6.6): tudo certo.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
