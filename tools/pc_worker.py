"""Run one configured panel task. Schedule this command to run every few minutes."""
import argparse
import json
import os
import re
import subprocess
import sys
import time
from http.client import HTTPException
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from metricas_copia import copy_metrics, copy_panel


ROOT = Path(__file__).resolve().parents[1]
TASK_ID = re.compile(r"[0-9a-f]{16}")
SITE = "https://brunoedita.com.br/painel/api/tasks.php"


class WorkerError(Exception):
    pass


class QueueError(WorkerError):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


class Queue:
    def __init__(self, url, key):
        if not isinstance(url, str):
            raise WorkerError("Informe o endereço da fila de tarefas.")
        endpoint = urlsplit(url)
        local = endpoint.scheme == "http" and endpoint.hostname in {"127.0.0.1", "::1", "localhost"}
        if not local and (endpoint.scheme != "https" or not endpoint.hostname):
            raise WorkerError("A fila requer HTTPS fora do loopback.")
        if endpoint.username is not None or endpoint.password is not None or endpoint.fragment or endpoint.query:
            raise WorkerError("O endereço da fila não pode conter credenciais, parâmetros ou fragmentos.")
        if not isinstance(key, str) or len(key) < 32 or re.search(r"[^!-~]", key):
            raise WorkerError("Configure worker_key no arquivo privado do worker.")
        self.url = url
        self.key = key
        self.opener = build_opener(NoRedirect())

    def call(self, action, **fields):
        data = json.dumps({"action": action, **fields}).encode()
        req = Request(self.url, data=data, headers={"X-Worker-Key": self.key, "Content-Type": "application/json"})
        try:
            with self.opener.open(req, timeout=15) as response:
                result = json.load(response)
        except HTTPError as error:
            raise QueueError(f"Fila: {action} retornou HTTP {error.code}.") from None
        except (URLError, TimeoutError, ValueError):
            raise QueueError(f"Fila indisponível durante {action}. A próxima execução pode retomar.") from None
        if not isinstance(result, dict):
            raise QueueError(f"Resposta inválida da fila durante {action}.")
        return result

    def download(self, action):
        req = Request(self.url, data=json.dumps({"action": action}).encode(),
                      headers={"X-Worker-Key": self.key, "Content-Type": "application/json"})
        try:
            with self.opener.open(req, timeout=60) as response:
                return response.read()
        except HTTPError as error:
            raise QueueError(f"Fila: {action} retornou HTTP {error.code}.") from None
        except (OSError, HTTPException):
            raise QueueError(f"Fila indisponível durante {action}.") from None


def validate_jobs(jobs):
    if not isinstance(jobs, dict) or len(jobs) > 100:
        raise WorkerError("Configure até 100 tarefas por identificador no arquivo privado do worker.")
    for task_id, job in jobs.items():
        if not TASK_ID.fullmatch(task_id) or not isinstance(job, dict):
            raise WorkerError("Identificador ou configuração de tarefa inválido.")
        steps = job.get("passos")
        if not isinstance(steps, list) or not 1 <= len(steps) <= 20:
            raise WorkerError(f"Tarefa {task_id}: configure entre 1 e 20 passos locais.")
        for command in steps:
            if not isinstance(command, list) or not command or any(not isinstance(arg, str) for arg in command):
                raise WorkerError(f"Tarefa {task_id}: cada passo precisa de um executável e seus argumentos.")
            executable = Path(command[0])
            if not executable.is_absolute() or executable.suffix.lower() in {".bat", ".cmd"}:
                raise WorkerError(f"Tarefa {task_id}: informe o caminho absoluto de um executável, fora do shell.")
        result = job.get("resultado")
        if not isinstance(result, str) or not result.strip() or len(result) > 2000:
            raise WorkerError(f"Tarefa {task_id}: configure a mensagem de conclusão.")
        for field in ("resultadoArquivo", "relatorioArquivo"):
            result_file = job.get(field)
            if result_file is not None and (not isinstance(result_file, str) or not result_file.strip()
                                           or Path(result_file).is_absolute() or '..' in Path(result_file).parts):
                raise WorkerError(f"Tarefa {task_id}: o arquivo de resultado precisa ficar na pasta da tarefa.")
        seconds = job.get("timeout", 1800)
        if type(seconds) is not int or not 1 <= seconds <= 7200:
            raise WorkerError(f"Tarefa {task_id}: timeout deve estar entre 1 e 7200 segundos por passo.")


def run_step(command, folder, step, execution, timeout, heartbeat):
    log = folder / f"passo-{step}-execucao-{execution}.log"
    env = {key: value for key, value in os.environ.items() if key.upper() not in {"FTP_PASSWORD", "PAINEL_WORKER_KEY"}}
    try:
        with log.open("wb") as output, subprocess.Popen(
            command, cwd=folder, stdin=subprocess.DEVNULL, stdout=output, stderr=subprocess.STDOUT, env=env,
            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0),
        ) as process:
            deadline = time.monotonic() + timeout
            try:
                while True:
                    remaining = deadline - time.monotonic()
                    if remaining <= 0:
                        raise WorkerError(f"Passo {step} excedeu o tempo limite. Consulte o log local.")
                    try:
                        code = process.wait(timeout=min(60, remaining))
                        break
                    except subprocess.TimeoutExpired:
                        if time.monotonic() < deadline:
                            heartbeat()
            finally:
                if process.poll() is None:
                    process.kill()
            if code:
                raise WorkerError(f"Passo {step} falhou com código {code}. Consulte o log local.")
    except OSError:
        raise WorkerError(f"Não consegui executar ou registrar o passo {step}. Consulte a configuração local.") from None


MEMES_BUSCADORES = {"yt-dlp", "tiktok-pagina", "openoutlier", "outlyr"}
PERFIL = {"youtube": r"@[\w.\-]{3,30}|channel/UC[\w-]{22}", "tiktok": r"[A-Za-z0-9_.]{2,24}", "instagram": r"[A-Za-z0-9_.]{1,30}"}   # same rule as painel_perfil_parse


def valid_profiles(found):
    return [{"rede": p["rede"], "nome": p["nome"]} for p in found if isinstance(p, dict) and re.fullmatch(PERFIL.get(p.get("rede"), "(?!)"), str(p.get("nome")))]


def read_profile(options, rede, nome):
    python = Path(sys.executable).with_name("python.exe")
    script = options.get("rotina") or str(ROOT / "tools" / "memes" / "rotina.py")
    env = {k: v for k, v in os.environ.items() if k.upper() not in {"FTP_PASSWORD", "PAINEL_WORKER_KEY"}}
    try:
        run = subprocess.run([str(python if python.is_file() else sys.executable), script, "perfil", rede, nome], capture_output=True, encoding="utf-8", timeout=150,
                             stdin=subprocess.DEVNULL, env=env, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        answer = json.loads(run.stdout.strip().splitlines()[-1])
        if type(answer["videos"]) is int:
            return {"videos": answer["videos"]}
        return {"videos": None, "erro": str(answer["erro"])[:200]}
    except (subprocess.TimeoutExpired, ValueError, KeyError, TypeError, IndexError):
        return {"videos": None, "erro": "O computador não conseguiu ler agora."}


def run_perfis(queue, options, work_dir, now=None):
    """6.9.2.3: the profiles of the panel's list, read once a day. One per run, after the tasks, so it never holds them up."""
    now = now or time.time()
    file = work_dir / "perfis-lidos.json"
    try:
        state = json.loads(file.read_text(encoding="utf-8"))
        read, wait = dict(state["lidos"]), float(state["esperar"])
    except (OSError, ValueError, KeyError, TypeError):
        read, wait = {}, 0
    if now < wait <= now + 600:   # nothing was due a moment ago: the list is asked for again every 10 min
        return None

    def keep(wait):
        work_dir.mkdir(parents=True, exist_ok=True)
        part = file.with_suffix(".parte")
        part.write_text(json.dumps({"lidos": read, "esperar": wait}), encoding="utf-8")
        os.replace(part, file)

    keep(now + 600)   # also when the server doesn't answer
    profiles = valid_profiles(queue.call("perfis").get("perfis") or [])
    names = {f"{p['rede']} {p['nome']}": p for p in profiles}
    read = {k: v for k, v in read.items() if k in names}
    due = sorted((k for k in names if now >= read.get(k, 0)), key=lambda k: read.get(k, 0))
    if not due:
        keep(now + 600)
        return None
    p = names[due[0]]
    answer = read_profile(options, **p)
    read[due[0]] = now + (20 if answer["videos"] is not None else 6) * 3600   # 20 h: about the same hour every day, never drifting past it
    keep(0)
    queue.call("perfis_lidos", perfis=[{**p, **answer}])
    return f"Perfil lido: {answer['videos']} vídeos." if answer["videos"] is not None else f"Perfil: {answer['erro']}"


def run_memes(queue, options, work_dir):
    """6.9.2: a meme search asked for in the panel."""
    def order(task, theme, *searchers):
        order_by = "equilibrado"
        if searchers and searchers[-1] in {"ordem:mesma-regua", "ordem:top-recentes"}:
            *searchers, last = searchers
            order_by = last[6:]
        if not searchers or not set(searchers) <= MEMES_BUSCADORES:
            return None
        try:
            found = queue.call("perfis", brand=task["brand"]).get("perfis") or []
        except QueueError:   # an older server: the search still runs
            found = []
        return {"buscadores": searchers, "ordem": order_by, "perfis": valid_profiles(found)}
    return run_routine(queue, options, work_dir, "memes", ROOT / "tools" / "memes" / "rotina.py", ("procurar", "ler", "criar"), order,
                       lambda folder: {"ideias": json.loads((folder / "ideias.json").read_text(encoding="utf-8"))})


VIDEOS_TIPOS = {   # what the panel may ask for, checked again here (lib/ideias.php painel_video_alvo)
    "tema": r"[^\x00-\x1f]{3,80}", "youtube": r"[^\x00-\x1f]{3,80}", "hashtag": r"\w{2,60}", "alta": r"[a-z]{3,20}", "criador": rf"tiktok (?:{PERFIL['tiktok']})|youtube (?:{PERFIL['youtube']})",
    "parecidos": r"[A-Za-z0-9_.]{2,24} \d{10,30}|curto [A-Za-z0-9]{5,20}", "som": r"[A-Za-z0-9_.]{2,24} \d{10,30}|curto [A-Za-z0-9]{5,20}"}
LOTE_VIDEOS = 8   # per call: PAINEL_VIDEO_DELIVERY


def achar(options, step, folder, timeout):
    """tools/memes/achar.py outside a task: marks what was delivered, or reads thumbnails."""
    python = Path(sys.executable).with_name("python.exe")
    env = {k: v for k, v in os.environ.items() if k.upper() not in {"FTP_PASSWORD", "PAINEL_WORKER_KEY"}}
    run = subprocess.run([str(python if python.is_file() else sys.executable), options.get("achar") or str(ROOT / "tools" / "memes" / "achar.py"), step], cwd=folder, stdin=subprocess.DEVNULL,
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=timeout, env=env, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    return run.returncode == 0


def run_videos(queue, options, work_dir):
    """6.9.2.9: one search for videos to swipe (Ideias). No Claude."""
    task = queue.call("videos_claim").get("task")
    if task is None:
        return None
    if not isinstance(task, dict) or not TASK_ID.fullmatch(str(task.get("id"))) or task.get("tipo") != "videos":
        raise QueueError("A fila retornou uma busca de vídeos inválida.")
    material, folder = task.get("material") or [], work_dir / task["id"]

    def prepare():
        if len(material) != 2 or not all(isinstance(x, str) for x in material) or not re.fullmatch(VIDEOS_TIPOS.get(material[0], "(?!)"), material[1]):
            raise WorkerError("O pedido desta busca não é válido neste computador.")
        (folder / "pedido.json").write_text(json.dumps({"tipo": material[0], "alvo": material[1]}, ensure_ascii=False), encoding="utf-8")
        (folder / "erro.txt").unlink(missing_ok=True)

    def deliver():
        videos = json.loads((folder / "videos.json").read_text(encoding="utf-8"))
        new = sum(queue.call("videos", veio={"tipo": material[0], "alvo": material[1]}, videos=videos[i:i + LOTE_VIDEOS])["novos"] for i in range(0, len(videos), LOTE_VIDEOS))
        try:
            achar(options, "entregues", folder, 60)
        except (OSError, subprocess.SubprocessError):   # only means they may be read again; the panel ignores repeated ones
            pass
        return "Nenhum vídeo novo desta vez." if not new else "1 vídeo novo para escolher." if new == 1 else f"{new} vídeos novos para escolher."

    python = Path(sys.executable).with_name("python.exe")
    job = {"passos": [[str(python if python.is_file() else sys.executable), options.get("achar") or str(ROOT / "tools" / "memes" / "achar.py")]], "timeout": 420, "resultado": "Vídeos em Ideias."}
    return execute(queue, task, job, work_dir, prepare, deliver)


def run_capas(queue, options, work_dir):
    """6.9.2.9: thumbnails of the links Bruno saved, a few per run."""
    links = queue.call("capas").get("links") or []
    links = [x for x in links if isinstance(x, str) and re.fullmatch(r"https://([\w-]+\.)?(tiktok\.com|youtube\.com|youtu\.be)/[^\s<>\"]{1,400}", x)][:LOTE_VIDEOS]
    if not links:
        return None
    folder = work_dir / "capas"
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "capas.json").unlink(missing_ok=True)
    (folder / "links.json").write_text(json.dumps(links), encoding="utf-8")
    try:
        found = json.loads((folder / "capas.json").read_text(encoding="utf-8")) if achar(options, "capas", folder, 150) else [{"link": x, "capa": None} for x in links]
    except (OSError, ValueError, subprocess.SubprocessError):
        found = [{"link": x, "capa": None} for x in links]
    queue.call("capas_prontas", capas=found)
    return f"Capas: {sum(bool(c['capa']) for c in found)} de {len(links)}."


def run_pesquisa(queue, options, work_dir):
    """6.9.6: the weekly research, asked for in the panel or queued by it on Mondays."""
    def order(task, theme, *more):
        if more:
            return None
        try:
            casa = queue.call("pesquisa_casa", brand=task["brand"]).get("casa")
        except QueueError:   # an older server: the search runs with the theme alone, as before
            casa = None
        return {"casa": casa} if isinstance(casa, dict) else {}
    return run_routine(queue, options, work_dir, "pesquisa", ROOT / "tools" / "pesquisa" / "pesquisa.py", ("perguntas", "buscas", "radar", "pautas"),
                       order, lambda folder: json.loads((folder / "entrega.json").read_text(encoding="utf-8")))


def run_routine(queue, options, work_dir, kind, program, steps, order, result):
    """One task of a kind that always runs the same local program: the task only brings data, never a command, path or address."""
    task = queue.call(f"{kind}_claim").get("task")
    if task is None:
        return None
    if not isinstance(task, dict) or not TASK_ID.fullmatch(str(task.get("id"))) or task.get("tipo") != kind:
        raise QueueError(f"A fila retornou uma tarefa de {kind} inválida.")
    material = task.get("material") or [""]
    folder = work_dir / task["id"]

    def prepare():
        theme = material[0]
        extra = order(task, *material) if isinstance(theme, str) and 3 <= len(theme) <= 80 and re.fullmatch(r"[0-9a-f]{32}", str(task.get("brand"))) else None
        if extra is None:
            raise WorkerError("O pedido desta busca não é válido neste computador.")
        full = {"marca": task["brand"], "tema": theme, **extra, "votos": queue.call(kind).get("votos", []), "claude": options.get("claude")}
        (folder / "pedido.json").write_text(json.dumps(full, ensure_ascii=False), encoding="utf-8")
        (folder / "erro.txt").unlink(missing_ok=True)

    python = Path(sys.executable).with_name("python.exe")
    python = str(python if python.is_file() else sys.executable)
    script = options.get("rotina") or str(program)
    job = {"passos": [[python, script, step] for step in steps], "timeout": 900, "resultado": "Ideias em Planejamento.", "resultadoArquivo": "resultado.txt"}
    return execute(queue, task, job, work_dir, prepare, lambda: queue.call(kind, **result(folder)))


def run_once(queue, jobs, work_dir):
    if not jobs:
        queue.call("ping")
        return "Nenhuma tarefa configurada neste PC."
    task = queue.call("claim", ids=list(jobs)).get("task")
    if task is None:
        return "Nenhuma tarefa deste PC disponível."
    if not isinstance(task, dict) or task.get("id") not in jobs:
        raise QueueError("A fila retornou uma tarefa que não foi cadastrada neste PC.")
    return execute(queue, task, jobs[task["id"]], work_dir)


def execute(queue, task, job, work_dir, prepare=None, deliver=None):
    task_id = task["id"]
    attempt, execution, done = (task.get(key) for key in ("tentativa", "execucao", "passo"))
    if any(type(value) is not int for value in (attempt, execution, done)) or min(attempt, execution) < 1 or done < 0:
        raise QueueError("A fila retornou uma execução inválida. Confira a versão do servidor.")

    def report(action, **fields):
        return queue.call(action, id=task_id, tentativa=attempt, execucao=execution, **fields)

    steps = job["passos"]
    panel_steps = task.get("passos")
    if not isinstance(panel_steps, list) or len(panel_steps) != len(steps) or done > len(steps):
        report("precisa", texto="Confira se os passos cadastrados neste PC correspondem à tarefa do painel.")
        return f"Tarefa {task_id}: precisa de revisão."

    folder = work_dir / task_id
    try:
        folder.mkdir(parents=True, exist_ok=True)
        if prepare:
            prepare()
        for step, command in enumerate(steps[done:], done + 1):
            marker = folder / f"passo-{step}.feito"
            if not marker.is_file():
                # The local routine must save its artifacts before exiting with code 0.
                run_step(command, folder, step, execution, job.get("timeout", 1800), lambda: report("extend"))
                marker.touch()
            report("checkpoint", passo=step)
        result = job["resultado"]
        extra = {}
        if job.get("resultadoArquivo"):
            result_path = (folder / job["resultadoArquivo"]).resolve()
            if not result_path.is_relative_to(folder.resolve()):
                raise WorkerError("O resultado está fora da pasta da tarefa.")
            with result_path.open(encoding="utf-8") as file:
                result = file.read(2001).strip()
            if not result or len(result) > 2000:
                raise WorkerError("O relatório para o painel precisa conter entre 1 e 2000 caracteres.")
        if job.get("relatorioArquivo"):
            report_path = (folder / job["relatorioArquivo"]).resolve()
            if not report_path.is_relative_to(folder.resolve()):
                raise WorkerError("O relatório está fora da pasta da tarefa.")
            raw = report_path.read_bytes()
            if len(raw) > 60000:
                raise WorkerError("O relatório estruturado excedeu o limite de tamanho.")
            try:
                extra["relatorio"] = json.loads(raw)
            except (ValueError, UnicodeError):
                raise WorkerError("O relatório estruturado não contém JSON válido.") from None
        if deliver:   # before "finish": when the panel says it is done, the result is already there
            said = deliver()
            result = said if isinstance(said, str) else result
    except QueueError:
        raise
    except (WorkerError, OSError) as error:
        message = str(error) if isinstance(error, WorkerError) else "Não consegui gravar o progresso no disco local."
        if prepare and (folder / "erro.txt").is_file():   # the program's own words, for Bruno
            message = (folder / "erro.txt").read_text(encoding="utf-8")[:500].strip() or message
        report("fail", erro=message)
        return f"Tarefa {task_id}: {message}"

    report("finish", resultado=result, **extra)
    return f"Tarefa {task_id}: concluída."


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--config", type=Path, default=ROOT / "private" / "pc_worker.json")
    parser.add_argument("--work-dir", type=Path, default=ROOT / "private" / "worker_runs")
    parser.add_argument("--copias", type=Path, default=ROOT / "private" / "backup" / "metricas", help="Pasta da cópia semanal das métricas.")
    parser.add_argument("--copias-painel", type=Path, default=ROOT / "private" / "backup" / "painel", help="Pasta da cópia diária do banco do painel.")
    parser.add_argument("--memes-enviar", type=Path, help="Manda ao painel as ideias de memes de um arquivo (memes.py exportar).")
    parser.add_argument("--verificar", action="store_true", help="Valida os caminhos e a configuração local.")
    parser.add_argument("--conectar", action="store_true", help="Testa a conexão com o painel e registra PC visto em.")
    args = parser.parse_args()
    try:
        with args.config.open(encoding="utf-8") as file:
            config = json.load(file)
        if not isinstance(config, dict):
            raise WorkerError("O arquivo privado do worker precisa conter um objeto JSON.")
        jobs = config.get("tarefas", {})
        validate_jobs(jobs)
        queue = Queue(config.get("url", SITE), config.get("worker_key"))
        if args.conectar:
            if queue.call('ping').get('ok') is not True:
                raise QueueError('O painel não confirmou a conexão do PC.')
            print('PC conectado ao painel. O servidor recebeu o check-in do worker.')
            return 0
        if args.memes_enviar:
            ideas = json.loads(args.memes_enviar.read_text(encoding="utf-8"))
            queue.call("memes", ideias=ideas)
            print(f"{len(ideas)} ideias no painel.")
            return 0
        if args.verificar:
            for job in jobs.values():
                for command in job["passos"]:
                    if not Path(command[0]).is_file():
                        raise WorkerError("Um executável configurado para a rotina não existe neste PC.")
            print(f"Configuração válida: {len(jobs)} tarefa(s) cadastrada(s) neste PC.")
            return 0
        print(run_once(queue, jobs, args.work_dir.resolve()))
        memes = config.get("memes")   # {"claude": folder}. Without it this PC never asks for meme searches nor the weekly research
        if isinstance(memes, dict):
            for name, routine in (("Vídeos", run_videos), ("Memes", run_memes), ("Pesquisa", run_pesquisa), ("Capas", run_capas), ("Perfis", run_perfis)):
                try:
                    line = routine(queue, memes, args.work_dir.resolve())
                except (OSError, ValueError, WorkerError) as error:   # also a server that doesn't know this kind yet
                    line = f"{name}: {error}"
                if line:
                    print(line)
        # 6.9.1.1 daily, 6.9 weekly. Each on its own: a failure here never counts as a failed task run nor stops the other copy
        for copy, action, label, folder in ((copy_panel, "painel", "do painel", args.copias_painel),
                                            (copy_metrics, "metricas", "das métricas", args.copias)):
            try:
                line = copy(lambda: queue.download(action), folder.resolve())
            except (OSError, WorkerError) as error:
                line = f"Cópia {label} adiada: {error}"
            if line:
                print(line)
    except (OSError, ValueError, WorkerError) as error:
        message = str(error) if isinstance(error, WorkerError) else "Não consegui ler a configuração privada do worker."
        print(message, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
