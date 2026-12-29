<?php
// Step 6.9.8, "Door B" of docs/N8N.md: n8n's own door. Only with header "X-Integracao-Key: <secrets.json integracao_key>"
// (≥ 32 chars, its own key: not the cron's, not the PC's). Without it: 404 with no body, as if nothing were here.
//   POST {"action":"saude"}                                 → {checks, tarefas:{fila,…}, esperando:{memes, pautas}}
//   POST {"action":"eventos","depois":n}                    → {eventos:[{n, tipo, item, at}]}   what clients did after number n
//   POST {"action":"pesquisa_semanal"}                      → {criadas}     this week's searches; calling twice creates nothing twice
//   POST {"action":"tarefas_listar"}                        → {tasks:[{id, tipo, title, estado, passo, passos}], count}
//   POST {"action":"tarefa_criar","key", tipo, title, passos, …} → {task}   key 16–64 [A-Za-z0-9_-]: the same key = the same task. tipo "outro" = for Bruno (always manual)
//   POST {"action":"tarefa_pegar"}                          → {task|null}   only tasks of type "n8n"
//   POST {"action":"tarefa_relatar","op": extend|checkpoint|finish|fail|precisa, "id","tentativa","execucao"?, …} → {task} (409 = no longer yours)
// Never here: publishing, approving for a client, login or PIN data, client text.
declare(strict_types=1);
require __DIR__ . '/lib/plano.php';
require __DIR__ . '/lib/fluxos.php';
require __DIR__ . '/lib/saude.php';

function painel_integ_not_found(): never {
    http_response_code(404);
    header('Cache-Control: no-store');
    exit;
}

$key = (string) (painel_config()['integracao_key'] ?? '');
$sent = (string) ($_SERVER['HTTP_X_INTEGRACAO_KEY'] ?? '');
if (strlen($key) < 32 || !hash_equals($key, $sent) || ($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') painel_integ_not_found();

const PAINEL_INTEG_ACTIONS = ['saude', 'eventos', 'pesquisa_semanal', 'tarefas_listar', 'tarefa_criar', 'tarefa_pegar', 'tarefa_relatar'];

/** Creates a task once per key. The key is claimed in the same transaction as the task, so two calls at once make one. */
function painel_integ_create(array $b): array {
    $key = $b['key'] ?? null;
    if (!is_string($key) || !preg_match('/^[A-Za-z0-9_-]{16,64}\z/', $key)) throw new InvalidArgumentException('key');
    $t = painel_task_clean($b);
    if ($t['tipo'] !== 'n8n') $t['manual'] = true;   // no program takes it: it is for Bruno, in "Suas tarefas"
    painel_tasks_db()->exec('CREATE TABLE IF NOT EXISTS integracao_envios (chave TEXT PRIMARY KEY, tarefa TEXT NOT NULL, at TEXT NOT NULL)');
    return painel_task_tx(function (PDO $db) use ($key, $t) {
        $st = $db->prepare('SELECT tarefa FROM integracao_envios WHERE chave = ?');
        $st->execute([$key]);
        $old = $st->fetchColumn();
        if ($old !== false) return painel_task_public(painel_task_row($db, $old));
        $new = painel_task_insert($db, $t);
        $db->prepare('INSERT INTO integracao_envios (chave, tarefa, at) VALUES (?, ?, ?)')->execute([$key, $new['id'], painel_db_now()]);
        return $new;
    });
}

painel_run(function () {
    $b = painel_json_body(PAINEL_WRITE_MAX_BODY);
    $action = $b['action'] ?? null;
    if ($b === null || !in_array($action, PAINEL_INTEG_ACTIONS, true)) painel_error('parametro_invalido');
    painel_n8n_seen($action);
    try {
        switch ($action) {
            case 'saude':
                painel_job_saude(false);   // the panel tells Bruno's phone, also when its own cron stopped
                painel_json(200, ['checks' => painel_saude()['checks'], 'tarefas' => painel_tasks_list()['count'], 'esperando' => painel_esperando()]);
            case 'eventos':
                $after = $b['depois'] ?? 0;
                if (!is_int($after) || $after < 0) painel_error('parametro_invalido');
                painel_json(200, ['eventos' => painel_eventos_after($after)]);
            case 'pesquisa_semanal':
                painel_json(200, painel_job_pesquisa());
            case 'tarefas_listar':
                $l = painel_tasks_list();
                painel_json(200, ['tasks' => array_map(fn ($t) => array_intersect_key($t, array_flip(['id', 'tipo', 'title', 'estado', 'passo', 'passos'])), $l['tasks']), 'count' => $l['count']]);
            case 'tarefa_criar':
                painel_json(200, ['task' => painel_integ_create($b)]);
            case 'tarefa_pegar':
                painel_json(200, ['task' => painel_task_claim(null, 'n8n')]);
            case 'tarefa_relatar':
                $id = $b['id'] ?? null;
                if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id) || !is_string($b['op'] ?? null)) painel_error('parametro_invalido');
                $row = painel_task_row(painel_tasks_db(), $id);
                if ($row === null || $row['tipo'] !== 'n8n') painel_error('nao_encontrado');   // the PC's tasks are never n8n's
                unset($b['relatorio']);
                painel_json(200, ['task' => painel_task_report($b['op'], $id, $b['tentativa'] ?? null, $b)]);
        }
    } catch (InvalidArgumentException) {
        painel_error('parametro_invalido');
    } catch (TaskConflict) {
        painel_json(409, ['error' => 'conflito', 'message' => 'Esta tarefa não é mais desta execução.']);
    }
});
