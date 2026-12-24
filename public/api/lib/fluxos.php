<?php
// Step 6.9.7: the live state behind the admin's "Fluxograma" page, and what n8n may see (api/integracao.php).
//   painel_fluxos()        GET admin.php?view=fluxos: is each engine on, the last task of each kind, what waits for Bruno, what is
//                          still not connected. Small files and the panel's own store only: never Notion.
//   painel_evento(...)     one line in "eventos_saida" when a client does something. n8n FETCHES them (integracao.php "eventos"):
//                          it runs on Bruno's PC, where this server can't call it. Kind + id only, never the client's text.
declare(strict_types=1);
require_once __DIR__ . '/tarefas.php';
require_once __DIR__ . '/memes.php';
require_once __DIR__ . '/pesquisa.php';

const PAINEL_EVENTOS_KEEP = 1000;
const PAINEL_N8N_ON = 1200;   // s without a call from n8n = "parado" (its slowest routine workflow calls every 15 min)
const PAINEL_EVENTOS_TIPOS = ['aprovar', 'ajuste', 'bloqueado', 'sugestao', 'pedido_gravacao', 'remarcacao'];

function painel_eventos_db(): PDO {
    $db = painel_db();
    $db->exec("CREATE TABLE IF NOT EXISTS eventos_saida (n INTEGER PRIMARY KEY AUTOINCREMENT, tipo TEXT NOT NULL, item TEXT NOT NULL, ref TEXT NOT NULL DEFAULT '',
        visivel INTEGER NOT NULL, at TEXT NOT NULL)");
    return $db;
}

/** Never throws: an event that can't be recorded must not fail the client's action. $delay: hidden until the "Desfazer" minute is over. */
function painel_evento(string $tipo, string $item, string $ref = '', int $delay = 0): void {
    if (!in_array($tipo, PAINEL_EVENTOS_TIPOS, true)) return;
    try {
        $db = painel_eventos_db();
        $db->prepare('INSERT INTO eventos_saida (tipo, item, ref, visivel, at) VALUES (?, ?, ?, ?, ?)')->execute([$tipo, painel_id($item), $ref, painel_task_ts() + $delay, painel_db_now()]);
        $db->exec('DELETE FROM eventos_saida WHERE n <= (SELECT MAX(n) FROM eventos_saida) - ' . PAINEL_EVENTOS_KEEP);
    } catch (Throwable $e) {
        painel_log('warn', "evento $tipo não registrado: " . get_class($e));
    }
}

/** The client took the answer back ("Desfazer"): its hidden event goes too. */
function painel_evento_cancel(string $ref): void {
    try {
        painel_eventos_db()->prepare('DELETE FROM eventos_saida WHERE ref = ? AND visivel > ?')->execute([$ref, painel_task_ts()]);
    } catch (Throwable $e) {
        painel_log('warn', 'evento não cancelado: ' . get_class($e));
    }
}

/** Events after number $after, oldest first. A hidden one stops the list, so n8n's marker never jumps over it. */
function painel_eventos_after(int $after): array {
    $st = painel_eventos_db()->prepare('SELECT * FROM eventos_saida WHERE n > ? ORDER BY n LIMIT 50');
    $st->execute([$after]);
    $out = [];
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if ((int) $r['visivel'] > painel_task_ts()) break;
        $out[] = ['n' => (int) $r['n'], 'tipo' => $r['tipo'], 'item' => $r['item'], 'at' => $r['at']];
    }
    return $out;
}

/** "n8n visto em", per action: which workflow called last. */
function painel_n8n_seen(string $action): void {
    $dir = painel_data_dir() . '/saude';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    painel_json_update("$dir/n8n.json", function (array &$d) use ($action): void {
        $d['at'] = $d['acoes'][$action] = painel_now()->format('Y-m-d\TH:i:sP');
    }, false);
}

/** What waits for Bruno's yes / no in Planejamento. */
function painel_esperando(): array {
    return ['memes' => (int) painel_memes_db()->query('SELECT COUNT(*) FROM meme_ideias WHERE voto IS NULL')->fetchColumn(),
        'pautas' => (int) painel_pesquisa_db()->query('SELECT COUNT(*) FROM pautas WHERE voto IS NULL')->fetchColumn()];
}

function painel_fluxos(): array {
    require_once __DIR__ . '/saude.php';
    require_once __DIR__ . '/webpush.php';
    require_once __DIR__ . '/mail.php';
    require_once __DIR__ . '/gcal.php';
    $cfg = painel_config() ?? [];
    $read = fn (string $f) => painel_json_read(painel_data_dir() . "/$f", [], false);
    $at = fn (mixed $v) => is_string($v) && strtotime($v) ? $v : null;
    $n8n = $read('saude/n8n.json');
    $calls = [];
    foreach (is_array($n8n['acoes'] ?? null) ? $n8n['acoes'] : [] as $k => $v) if ($at($v) !== null) $calls[] = ['acao' => (string) $k, 'at' => $v];
    $hasKey = strlen((string) ($cfg['integracao_key'] ?? '')) >= 32;
    $n8nAt = $at($n8n['at'] ?? null);
    $cron = $read('cron_last.json');
    $last = [];
    $db = painel_tasks_db();
    foreach (['memes', 'pesquisa', 'n8n'] as $tipo) {
        $r = $db->query("SELECT * FROM tarefas WHERE tipo = '$tipo' ORDER BY (estado IN ('rodando', 'fila')) DESC, at DESC, rowid DESC LIMIT 1")->fetch(PDO::FETCH_ASSOC);
        $last[$tipo] = $r ? ['id' => $r['id'], 'title' => $r['titulo'], 'estado' => $r['estado'], 'passo' => (int) $r['passo'],
            'passos' => json_decode($r['passos'], true) ?: [], 'erro' => $r['erro'] ?: null, 'at' => $r['at']] : null;
    }
    $missing = [];
    if (!$hasKey) $missing[] = ['id' => 'n8n', 'texto' => 'Ligar o n8n: falta a chave de integração.'];
    if (painel_alert_config() === null) $missing[] = ['id' => 'email', 'texto' => 'Alertas por e-mail: falta a caixa de e-mail.'];
    if (painel_gcal_config() === null) $missing[] = ['id' => 'agenda', 'texto' => 'Agenda do Google: falta ligar.'];
    if (painel_vapid() === null) $missing[] = ['id' => 'push', 'texto' => 'Avisos no celular: falta a chave.'];
    return [
        'cron' => ['at' => $at($cron['at'] ?? null), 'ok' => ($cron['ok'] ?? false) === true && (painel_saude_age($cron['at'] ?? null) ?? 999) <= PAINEL_SAUDE_CRON_MIN],
        'pc' => ['at' => $at($read('saude/pc.json')['at'] ?? null), 'ok' => painel_pc_on()],
        'n8n' => ['at' => $n8nAt, 'ok' => $n8nAt !== null && painel_task_ts() - strtotime($n8nAt) < PAINEL_N8N_ON, 'chave' => $hasKey,
            'acoes' => $calls],
        'tarefas' => $last, 'esperando' => painel_esperando(), 'faltando' => $missing,
    ];
}
