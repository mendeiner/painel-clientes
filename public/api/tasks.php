<?php
// Step 6.6: the PC worker's door to the Tarefas queue (lib/tarefas.php). Only with header "X-Worker-Key: <secrets.json
// worker_key>" (≥ 32 chars); without it, or with no key configured: 404 with no body, as if nothing were here.
// The worker key opens ONLY this file: admin.php never accepts it (Bruno's cookie only).
//   POST {"action":"ping"}                                   → {"ok":true}                  ("PC visto em")
//   POST {"action":"claim"}                                  → {"task":Task|null}
//   POST {"action":"extend","id","tentativa"}                → {"task":Task}               (lease + 10 min)
//   POST {"action":"checkpoint","id","tentativa","passo","texto"?} → {"task":Task}         (step done; lease + 10 min)
//   POST {"action":"finish","id","tentativa","resultado"?}   → {"task":Task}               (Feito)
//   POST {"action":"fail","id","tentativa","erro"}           → {"task":Task}               (wait 1/2/4… min + jitter, or Travou)
//   POST {"action":"precisa","id","tentativa","texto"}       → {"task":Task}               (asks Bruno; Precisa de você)
//   POST {"action":"metricas"}                               → the metrics store, a SQLite file (weekly copy to the PC, 6.9)
//   POST {"action":"painel"}                                 → the panel's own store, painel.sqlite (daily copy, 6.9.1.1)
//   POST {"action":"memes_claim"}                            → {"task":Task|null}          (only meme searches, 6.9.2)
//   POST {"action":"pesquisa_claim"} / {"action":"pesquisa","pautas"?,"relatorio"?} → the same, for the weekly research (6.9.6)
//   POST {"action":"pesquisa_casa","brand"} → {"casa":{hoje, linhas:[{estado,dia,texto}], ja:[title]}}   (what the brand does, without its name)
//   POST {"action":"memes","ideias"?:[…]}                    → {"votos":[{id,voto,motivo}]} (delivers ideas; Bruno's answers so far)
//   POST {"action":"videos_claim"} → {"task":Task|null} · {"action":"videos","veio":{tipo,alvo},"videos":[… ≤ 8]} → {"novos":n}   (videos to swipe, 6.9.2.9)
//   POST {"action":"capas"} → {"links":[…]} · {"action":"capas_prontas","capas":[{link,capa|null}]} → {"ok":n}     (thumbnails of saved links)
//   POST {"action":"perfis","brand"?} → {"perfis":[{rede,nome}]} · {"action":"perfis_lidos","perfis":[{rede,nome,videos,erro?}]} → {"ok":n}  (daily read-ahead, 6.9.2.3)
// An old "tentativa" (another run owns the task now) or a task not running → 409 {"error":"conflito"}: nothing changed.
// Claim can restrict the search to local task ids. Reports include execucao from claim, which stays unique after Retomar.
// Every call records "PC visto em" for the Saúde block.
declare(strict_types=1);
require __DIR__ . '/lib/tarefas.php';
require __DIR__ . '/lib/plano.php';      // + memes, pesquisa

function painel_tasks_not_found(): never {
    http_response_code(404);
    header('Cache-Control: no-store');
    exit;
}

$key = (string) (painel_config()['worker_key'] ?? '');
$sent = (string) ($_SERVER['HTTP_X_WORKER_KEY'] ?? '');
if (strlen($key) < 32 || !hash_equals($key, $sent)) painel_tasks_not_found();
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'POST') painel_tasks_not_found();

painel_run(function () {
    $b = painel_json_body(1048576); // the PC key only: a shortlist, or up to 20 meme ideas with their small pictures
    if ($b === null) painel_error('parametro_invalido');
    painel_pc_seen();
    $action = $b['action'] ?? null;
    if ($action === 'ping') painel_json(200, ['ok' => true]);
    if ($action === 'metricas' || $action === 'painel') {
        if ($action === 'metricas') require_once __DIR__ . '/lib/metricas.php';
        $raw = $action === 'metricas' ? painel_met_copy() : painel_db_copy();
        if ($raw === null) painel_error('nao_encontrado');
        header('Content-Type: application/octet-stream');
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: no-store');
        header('Content-Length: ' . strlen($raw));
        echo $raw;
        exit;
    }
    if ($action === 'memes_claim') painel_json(200, ['task' => painel_task_claim(null, 'memes')]);
    if ($action === 'videos_claim') painel_json(200, ['task' => painel_task_claim(null, 'videos')]);
    if ($action === 'capas') painel_json(200, ['links' => painel_capas_faltam()]);
    if ($action === 'videos' || $action === 'capas_prontas') {
        try {
            painel_json(200, $action === 'videos' ? ['novos' => painel_videos_receive($b['videos'] ?? null, $b['veio'] ?? null)] : ['ok' => painel_capas_receive($b['capas'] ?? null)]);
        } catch (InvalidArgumentException) {
            painel_error('parametro_invalido');
        }
    }
    if ($action === 'pesquisa_claim') painel_json(200, ['task' => painel_task_claim(null, 'pesquisa')]);
    if ($action === 'memes') {
        try {
            painel_json(200, ['votos' => painel_memes_receive($b['ideias'] ?? [])]);
        } catch (InvalidArgumentException) {
            painel_error('parametro_invalido');
        }
    }
    if ($action === 'perfis') {
        try {
            painel_json(200, ['perfis' => painel_perfis_pc($b['brand'] ?? null)]);
        } catch (InvalidArgumentException) {
            painel_error('parametro_invalido');
        }
    }
    if ($action === 'perfis_lidos') {
        try {
            painel_json(200, ['ok' => painel_perfis_lidos($b['perfis'] ?? null)]);
        } catch (InvalidArgumentException) {
            painel_error('parametro_invalido');
        }
    }
    if ($action === 'pesquisa_casa') {
        try {
            painel_json(200, ['casa' => painel_pesquisa_casa($b['brand'] ?? null)]);
        } catch (InvalidArgumentException) {
            painel_error('parametro_invalido');
        }
    }
    if ($action === 'pesquisa') {
        try {
            painel_json(200, ['votos' => painel_pesquisa_receive($b['pautas'] ?? [], $b['relatorio'] ?? null)]);
        } catch (InvalidArgumentException) {
            painel_error('parametro_invalido');
        }
    }
    if ($action === 'claim') {
        $ids = $b['ids'] ?? null;
        if ($ids !== null && (!is_array($ids) || !array_is_list($ids) || !$ids || count($ids) > 100)) {
            painel_error('parametro_invalido');
        }
        foreach ($ids ?? [] as $candidate) {
            if (!is_string($candidate) || !preg_match('/^[0-9a-f]{16}\z/', $candidate)) painel_error('parametro_invalido');
        }
        painel_json(200, ['task' => painel_task_claim($ids)]);
    }
    if (!in_array($action, ['extend', 'checkpoint', 'finish', 'fail', 'precisa'], true)) painel_error('parametro_invalido');
    $id = $b['id'] ?? null;
    if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
    try {
        $t = painel_task_report($action, $id, $b['tentativa'] ?? null, $b);
    } catch (TaskConflict) {
        painel_json(409, ['error' => 'conflito', 'message' => 'Esta tarefa não é mais desta execução.']);
    } catch (InvalidArgumentException) {
        painel_error('parametro_invalido');
    }
    if ($t === null) painel_error('nao_encontrado');
    painel_json(200, ['task' => $t]);
});
