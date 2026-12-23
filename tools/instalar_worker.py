"""Validate the worker setup, then optionally register it in Windows Task Scheduler."""
import argparse
import getpass
import os
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta
from pathlib import Path

from pc_worker import ROOT, Queue, SITE, WorkerError, validate_jobs
import json


TASK_NAME = 'BrunoEdita-Painel-Worker'
NAMESPACE = 'http://schemas.microsoft.com/windows/2004/02/mit/task'


def task_xml(python, config, user):
    ET.register_namespace('', NAMESPACE)
    task = ET.Element('Task', xmlns=NAMESPACE, version='1.2')

    def add(parent, tag, text=None, **attributes):
        child = ET.SubElement(parent, tag, attributes)
        child.text = text
        return child

    triggers = add(task, 'Triggers')
    periodic = add(triggers, 'TimeTrigger')
    repetition = add(periodic, 'Repetition')
    add(repetition, 'Interval', 'PT2M')
    add(periodic, 'StartBoundary', (datetime.now() + timedelta(minutes=1)).isoformat(timespec='seconds'))
    add(periodic, 'Enabled', 'true')
    login = add(triggers, 'LogonTrigger')
    add(login, 'Enabled', 'true')
    add(login, 'UserId', user)
    principal = add(add(task, 'Principals'), 'Principal', id='Author')
    add(principal, 'UserId', user)
    add(principal, 'LogonType', 'InteractiveToken')
    add(principal, 'RunLevel', 'LeastPrivilege')
    settings = add(task, 'Settings')
    for key, value in {'MultipleInstancesPolicy': 'IgnoreNew', 'DisallowStartIfOnBatteries': 'false',
                       'StopIfGoingOnBatteries': 'false', 'StartWhenAvailable': 'true',
                       'Hidden': 'true', 'ExecutionTimeLimit': 'PT41H'}.items():
        add(settings, key, value)
    action = add(add(task, 'Actions', Context='Author'), 'Exec')
    add(action, 'Command', str(python))
    add(action, 'Arguments', subprocess.list2cmdline([str(ROOT / 'tools' / 'pc_worker.py'), '--config', str(config)]))
    add(action, 'WorkingDirectory', str(ROOT))
    return ET.tostring(task, encoding='utf-16', xml_declaration=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--config', type=Path, default=ROOT / 'private' / 'pc_worker.json')
    parser.add_argument('--instalar', action='store_true')
    args = parser.parse_args()
    try:
        config_path = args.config.resolve(strict=True)
        config = json.loads(config_path.read_text(encoding='utf-8'))
        jobs = config.get('tarefas', {})
        validate_jobs(jobs)
        queue = Queue(config.get('url', SITE), config.get('worker_key'))
        for job in jobs.values():
            for command in job['passos']:
                if not Path(command[0]).is_file():
                    raise WorkerError('Um executável da rotina não existe neste PC.')
        print(f'Configuração válida: {len(jobs)} tarefa(s) neste PC.')
        if not args.instalar:
            print('Use --instalar para registrar a execução automática neste PC.')
            return 0
        if sys.platform != 'win32':
            raise WorkerError('A instalação automática requer Windows.')
        worker_python = Path(sys.executable).with_name('pythonw.exe')
        if not worker_python.is_file():
            raise WorkerError('Não encontrei pythonw.exe para executar o worker sem abrir uma janela.')
        if queue.call('ping').get('ok') is not True:
            raise WorkerError('O painel precisa confirmar a conexão antes de agendar o worker.')
        user = getpass.getuser()
        domain = os.environ.get('USERDOMAIN')
        if domain:
            user = domain + '\\' + user
        with tempfile.TemporaryDirectory(prefix='painel-agendador-') as area:
            definition = Path(area) / 'worker.xml'
            definition.write_bytes(task_xml(worker_python, config_path, user))
            subprocess.run(['schtasks.exe', '/Create', '/TN', TASK_NAME, '/XML', str(definition)],
                           stdin=subprocess.DEVNULL, check=True, timeout=30)
        print('Worker registrado para entrar com o Windows e executar a cada dois minutos.')
        print('O PC precisa estar ligado e com este usuário conectado.')
    except (OSError, ValueError, AttributeError, WorkerError, subprocess.SubprocessError) as error:
        print(str(error) if isinstance(error, WorkerError) else 'Falha ao validar ou instalar o worker.', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
