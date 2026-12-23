"""Prepare matching server and PC worker credentials in gitignored files."""
import json
import os
import secrets
import tempfile
from pathlib import Path

from pc_worker import ROOT, SITE, Queue, WorkerError, validate_jobs


def save(path, data):
    with tempfile.NamedTemporaryFile(mode='w', encoding='utf-8', dir=path.parent, delete=False) as file:
        temporary = Path(file.name)
        json.dump(data, file, ensure_ascii=False, indent=2)
        file.write('\n')
    try:
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def main():
    private = ROOT / 'private'
    server_path = private / 'secrets.json'
    worker_path = private / 'pc_worker.json'
    try:
        server = json.loads(server_path.read_text(encoding='utf-8'))
        worker = json.loads(worker_path.read_text(encoding='utf-8')) if worker_path.exists() else {}
        if not isinstance(server, dict) or not isinstance(worker, dict):
            raise WorkerError('A configuração privada precisa conter objetos JSON.')
        server_key, local_key = server.get('worker_key'), worker.get('worker_key')
        if server_key and local_key and server_key != local_key:
            raise WorkerError('As chaves existentes do servidor e do PC são diferentes. Confira antes de substituir.')
        key = server_key or local_key or secrets.token_hex(32)
        worker.setdefault('url', SITE)
        worker.setdefault('tarefas', {})
        Queue(worker['url'], key)
        validate_jobs(worker['tarefas'])
        server['worker_key'] = worker['worker_key'] = key
        if not server_key:
            save(server_path, server)
        save(worker_path, worker)
        print('Chave do worker preparada nos arquivos privados do servidor e deste PC.')
        print('Após enviar os segredos ao KingHost, execute pc_worker.py --conectar.')
    except (OSError, ValueError, WorkerError) as error:
        print(str(error) if isinstance(error, WorkerError) else 'Não consegui preparar os arquivos privados.')
        return 1
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
