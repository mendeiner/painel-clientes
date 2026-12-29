"""Real local PHP/SQLite: structured result, admin decisions and client isolation."""
import copy
import json
import sqlite3
import sys
from pathlib import Path

import harness3 as H
from pc_worker import Queue, run_once
from test_tarefas import ADMIN_PIN, ADMIN_TOKEN, WORKER


def main():
    env = H.Env({'admin': {'token': ADMIN_TOKEN, 'pin': ADMIN_PIN}, 'worker_key': WORKER})
    try:
        status, _, headers = env.req('POST', 'admin.php', {'action': 'login', 'token': ADMIN_TOKEN, 'pin': ADMIN_PIN}, headers=env.BOA)
        assert status == 200
        cookie = headers['Set-Cookie'].split(';', 1)[0]
        def admin(body):
            return env.post('admin.php', body, cookie)
        def task():
            status, body, _ = env.req('GET', f'admin.php?view=tarefa&id={task_id}', cookie=cookie)
            assert status == 200
            return body['task']
        status, body = admin({'action': 'tarefa', 'tipo': 'outro', 'title': 'Teste: revisar referências', 'passos': ['Coletar']})
        assert status == 200
        task_id = body['task']['id']
        report = {'versao': 1, 'tema': 'cozinha', 'total_consultado': 2, 'falhas': [{'url': 'indisponivel'}],
                  'segredo_ignorado': 'não deve aparecer', 'selecionados': [{
                      'id': '1000000000000000001', 'url': 'https://www.tiktok.com/@teste/video/1000000000000000001',
                      'ideia': 'O almoço começou', 'adaptacao': 'Proposta original a revisar.', 'view_count': 100000,
                      'like_count': None, 'comment_count': 50, 'repost_count': 100, 'publicado_em': '20261201',
                      'coletado_em': '2026-12-22T18:00:00+00:00'}]}
        script = 'from pathlib import Path; Path("shortlist.json").write_text(' + repr(json.dumps(report)) + ', encoding="utf-8")'
        jobs = {task_id: {'passos': [[sys.executable, '-c', script]], 'resultado': 'Referências para revisão.', 'relatorioArquivo': 'shortlist.json'}}
        assert 'concluída' in run_once(Queue(env.base + 'tasks.php', WORKER), jobs, Path(env.priv) / 'runs')
        row = task()
        assert row['estado'] == 'feito' and row['shortlist']['referencias'][0]['decisao'] == 'pendente'
        assert row['shortlist']['referencias'][0]['likes'] is None
        assert row['shortlist']['referencias'][0]['coletadoEm'] == '2026-12-22T15:00:00-03:00'
        assert 'segredo_ignorado' not in json.dumps(row)
        db = sqlite3.connect(env.data('painel.sqlite'))
        with db:   # 25 newer finished tasks: the list shows only the last 20
            cols = 'tipo, titulo, post, brand, material, passos, esperado, estado, criado'
            for n in range(25):
                db.execute(f"INSERT INTO tarefas (id, {cols}, at) SELECT ?, {cols}, '2099-01-01T00:00:00-03:00' FROM tarefas WHERE id = ?", (f'{n:016x}', task_id))
        db.close()
        assert [(t['id'], t['revisar']) for t in env.req('GET', 'admin.php?view=hoje', cookie=cookie)[1]['tasks']] == [(task_id, 1)]
        action = {'action': 'revisar_referencia', 'id': task_id, 'referencia': '1000000000000000001'}
        for decision in ('aprovada', 'aprovada', 'descartada', 'pendente'):
            status, body = admin({**action, 'decisao': decision})
            assert status == 200 and body['task']['shortlist']['referencias'][0]['decisao'] == decision
            assert task()['shortlist']['referencias'][0]['decisao'] == decision
        assert task()['shortlist']['referencias'][0]['decididoEm'] is None
        assert admin({**action, 'decisao': 'publicar'})[0] == 400
        assert admin({**action, 'referencia': '999', 'decisao': 'aprovada'})[0] == 400
        assert env.post('admin.php', {**action, 'decisao': 'aprovada'}, None)[0] == 401
        status, _, _ = env.req('POST', 'admin.php', {**action, 'decisao': 'aprovada'}, headers={**env.BOA, 'X-Worker-Key': WORKER})
        assert status == 401
        status, _, _ = env.req('POST', 'admin.php', {**action, 'decisao': 'aprovada'}, cookie=cookie, headers={'X-Painel': '1', 'Origin': 'https://example.com'})
        assert status == 403
        client = env.login(H.R.TOK_A, '1357')
        assert env.post('admin.php', {**action, 'decisao': 'aprovada'}, client)[0] == 401
        assert env.req('GET', f'admin.php?view=tarefa&id={task_id}', cookie=client)[0] == 401
        # Invalid media URLs and duplicate references must not be committed with finish.
        for change in ('url', 'duplicate'):
            status, created = admin({'action': 'tarefa', 'tipo': 'outro', 'title': 'Teste: resultado inválido', 'passos': ['Coletar']})
            assert status == 200
            queue = Queue(env.base + 'tasks.php', WORKER)
            claimed = queue.call('claim', ids=[created['task']['id']])['task']
            bad = copy.deepcopy(report)
            if change == 'url': bad['selecionados'][0]['url'] = 'javascript:alert(1)'
            else:
                bad['selecionados'].append(copy.deepcopy(bad['selecionados'][0]))
                bad['total_consultado'] = 3
            status, _, _ = env.req('POST', 'tasks.php', {'action': 'finish', 'id': claimed['id'], 'tentativa': claimed['tentativa'],
                                                      'execucao': claimed['execucao'], 'resultado': 'Teste', 'relatorio': bad}, headers={'X-Worker-Key': WORKER})
            assert status == 400
        responses = Path(env.priv) / 'contract' / 'admin'
        responses.mkdir(parents=True)
        (responses / 'tarefa.json').write_text(json.dumps({'result': 'ok', 'task': task()}), encoding='utf-8')
        valid, details = H.contract(str(responses.parent))
        assert valid, details
        print('✓ Shortlist estruturada: worker → PHP, contrato, aprovar/descartar/desfazer persistentes, URLs inválidas e clientes bloqueados.')
    finally:
        env.close()


if __name__ == '__main__':
    main()
