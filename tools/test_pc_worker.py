"""Exercise the local worker against the real PHP queue and fake Notion."""
import json
import sqlite3
import subprocess
import sys
import time
from contextlib import closing
from pathlib import Path

import harness3 as harness
from pc_worker import Queue, QueueError, run_once, validate_jobs
from test_tarefas import ADMIN_PIN, ADMIN_TOKEN, WORKER


def main():
    env = harness.Env({"admin": {"token": ADMIN_TOKEN, "pin": ADMIN_PIN}, "worker_key": WORKER})
    try:
        queue = Queue(env.base + "tasks.php", WORKER)
        work = Path(env.priv) / "worker-test"

        def clock(hhmm):
            (Path(env.priv) / "now.txt").write_text(f"2027-01-04T{hhmm}:00-03:00", encoding="utf-8")

        def admin(payload):
            return env.post("admin.php", payload, cookie)

        def new_task(title):
            status, body = admin({"action": "tarefa", "tipo": "outro", "title": title, "passos": ["um", "dois"]})
            assert status == 200, status
            return body["task"]["id"]

        def tasks():
            status, body, _ = env.req("GET", "admin.php?view=tarefas", cookie=cookie)
            assert status == 200, status
            return {task["id"]: task for task in body["tasks"]}

        clock("10:00")
        status, _, headers = env.req("POST", "admin.php", {"action": "login", "token": ADMIN_TOKEN, "pin": ADMIN_PIN}, headers=env.BOA)
        assert status == 200, status
        cookie = headers["Set-Cookie"].split(";", 1)[0]
        unrelated = new_task("Teste: pertence a outro PC")
        task_id = new_task("Teste: trabalho local")
        with closing(sqlite3.connect(env.data("painel.sqlite"))) as db:
            db.execute("ALTER TABLE tarefas DROP COLUMN execucao")
        assert tasks()[task_id]["execucao"] == 0
        print("✓ Migração do banco antigo preserva as tarefas e adiciona o identificador de execução.")
        commands = [[sys.executable, "-c", "from pathlib import Path; p = Path('passos.txt'); "
                     "p.write_text((p.read_text() if p.exists() else '') + '1')"],
                    [sys.executable, "-c", "from pathlib import Path; p = Path('passos.txt'); "
                     "p.write_text(p.read_text() + '2'); Path('relatorio.txt').write_text('Relatorio gerado pela rotina.')"]]
        jobs = {task_id: {"passos": commands, "resultado": "Arquivo de teste pronto.", "resultadoArquivo": "relatorio.txt"}}
        validate_jobs(jobs)

        class Disconnected:
            def call(self, action, **fields):
                if action == "checkpoint":
                    raise QueueError("Conexão interrompida para teste.")
                return queue.call(action, **fields)

        try:
            run_once(Disconnected(), jobs, work)
        except QueueError:
            pass
        else:
            raise AssertionError("a interrupção deve encerrar o worker")
        assert tasks()[task_id]["passo"] == 0
        assert (work / task_id / "passos.txt").read_text() == "1"
        assert tasks()[unrelated]["tentativa"] == 0
        print("✓ Conexão perdida: resultado local salvo, checkpoint pendente, tarefa de outro PC intacta.")

        clock("10:11")
        run_once(queue, jobs, work)
        done = tasks()[task_id]
        assert done["estado"] == "feito" and done["passo"] == 2 and done["tentativa"] == 2
        assert done["resultado"] == "Relatorio gerado pela rotina."
        assert (work / task_id / "passos.txt").read_text() == "12"
        assert tasks()[unrelated]["estado"] == "fila"
        print("✓ Lease expirado: reaproveita o passo salvo, executa o próximo e mostra o resultado no painel.")
        assert "Nenhuma tarefa" in run_once(queue, jobs, work)

        # Kill a real worker process after its local result is durable but before
        # the final checkpoint reaches PHP. Use files as a barrier, not sleeps.
        killed_id = new_task("Teste: processo interrompido")
        killed_jobs = {killed_id: jobs[task_id]}
        barrier = Path(env.priv) / "checkpoint-pronto"
        child = """
import json, sys, time
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from pc_worker import Queue, run_once
queue = Queue(sys.argv[2], sys.argv[3])
class Barrier:
    def call(self, action, **fields):
        if action == 'checkpoint' and fields['passo'] == 2:
            Path(sys.argv[6]).touch()
            while True:
                time.sleep(1)
        return queue.call(action, **fields)
run_once(Barrier(), json.loads(sys.argv[4]), Path(sys.argv[5]))
"""
        for attempt, start in enumerate(("11:00", "11:11", "11:22"), 1):
            clock(start)
            barrier.unlink(missing_ok=True)
            with subprocess.Popen([sys.executable, "-c", child, str(Path(__file__).parent),
                                   queue.url, WORKER, json.dumps(killed_jobs), str(work), str(barrier)],
                                  stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                                  creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0)) as process:
                try:
                    deadline = time.monotonic() + 15
                    while not barrier.exists():
                        if process.poll() is not None:
                            _, error = process.communicate()
                            raise AssertionError(error.decode("utf-8", "replace"))
                        assert time.monotonic() < deadline, "worker não chegou ao checkpoint"
                        time.sleep(0.02)
                    state = tasks()[killed_id]
                    assert state["estado"] == "rodando" and state["tentativa"] == attempt
                    assert state["passo"] == 1
                finally:
                    if process.poll() is None:
                        process.kill()
                    process.communicate(timeout=10)
            assert (work / killed_id / "passos.txt").read_text() == "12"
        clock("11:33")
        assert "Nenhuma tarefa" in run_once(queue, killed_jobs, work)
        stopped = tasks()[killed_id]
        assert stopped["estado"] == "travou" and stopped["tentativa"] == 3 and stopped["passo"] == 1
        status, _ = admin({"action": "retomar", "id": killed_id})
        assert status == 200
        assert "concluída" in run_once(queue, killed_jobs, work)
        resumed = tasks()[killed_id]
        assert resumed["estado"] == "feito" and resumed["tentativa"] == 1 and resumed["passo"] == 2
        assert resumed["resultado"] == "Relatorio gerado pela rotina."
        assert (work / killed_id / "passos.txt").read_text() == "12"
        print("✓ Três processos mortos: lease expira, Travou preserva o checkpoint; Retomar conclui sem duplicar passos.")

        unavailable = Queue("http://127.0.0.1:1/painel/api/tasks.php", WORKER)
        try:
            run_once(unavailable, jobs, work)
        except QueueError:
            print("✓ KingHost simulado fora do ar: sai sem repetir chamadas.")
        else:
            raise AssertionError("fila offline deve encerrar o worker")
    finally:
        env.close()


if __name__ == "__main__":
    main()
