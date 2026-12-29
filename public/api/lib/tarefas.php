<?php
// Step 6.6 Tarefas: the queue the PC worker (6.7) and the admin panel share. ONE table "tarefas" in data/painel.sqlite.
//   A task = the "demanda" contract (6.0): post · tipo · material · numbered steps · expected result · state · attempts ·
//   last step done · result. States: fila (Na fila) · rodando · precisa (Precisa de você) · feito · travou.
// Queue rules (research 2026-12-21, ROADMAP 6.6):
//   - Lease, not take: claim sets "ate" (deadline, now + 10 min) and adds 1 to "tentativa". The row stays until finished.
//   - Heartbeat: "extend" pushes the deadline forward; a checkpoint does too.
//   - Fencing: every worker report carries the "tentativa" it got; an old number → 409, nothing changes.
//   - Janitor (every cron minute + before each claim): an expired lease → back to the queue, or Travou after 3 attempts.
//   - Backoff + jitter: after a failure the task waits 1, 2, 4… min + a random 1–30 s before it can be claimed again.
//   - 3 attempts → Travou, keeping the last step and error. Retomar = fresh attempts, from the last checkpoint.
//   - No head-of-line blocking: a claim takes the oldest claimable task; Travou / Precisa never hold the others back.
//   - Step log: one line per step (time, step, text), the last 50 kept.
// SQLite 3.26 on KingHost: no RETURNING. A claim is a guarded UPDATE inside BEGIN IMMEDIATE, so two claims can't both win.
declare(strict_types=1);
require_once __DIR__ . '/pipeline.php';   // painel_db, painel_db_now
require_once __DIR__ . '/shortlist.php';

const PAINEL_TASK_LEASE = 600;          // seconds a claim (or extend / checkpoint) holds a task
const PAINEL_TASK_ATTEMPTS = 3;
const PAINEL_TASK_BACKOFF = 60;         // first wait after a failure; doubles each attempt
const PAINEL_TASK_JITTER = 30;          // + 1…30 s at random
const PAINEL_TASK_LOG_MAX = 50;
const PAINEL_TASK_TYPES = ['outro', 'n8n'];   // what a person (or n8n) may create. Render / exportar / publicar / medir left on 2026-12-28: no program ever took them
const PAINEL_TASK_KINDS = ['memes', 'pesquisa', 'n8n', 'videos'];   // each has its own fixed program: only a claim that asks for the kind gets it
const PAINEL_TASK_STATES = ['fila', 'rodando', 'precisa', 'feito', 'travou'];

final class TaskConflict extends RuntimeException {}   // old tentativa / wrong state → 409

function painel_tasks_db(): PDO {
    $db = painel_db();
    $db->exec('CREATE TABLE IF NOT EXISTS tarefas (id TEXT PRIMARY KEY, tipo TEXT NOT NULL, titulo TEXT NOT NULL,
        post TEXT NOT NULL, brand TEXT NOT NULL, material TEXT NOT NULL, passos TEXT NOT NULL, esperado TEXT NOT NULL,
        estado TEXT NOT NULL, tentativa INTEGER NOT NULL DEFAULT 0, execucao INTEGER NOT NULL DEFAULT 0, ate INTEGER NOT NULL DEFAULT 0,
        espera INTEGER NOT NULL DEFAULT 0, passo INTEGER NOT NULL DEFAULT 0, erro TEXT NOT NULL DEFAULT \'\',
        resultado TEXT NOT NULL DEFAULT \'\', log TEXT NOT NULL DEFAULT \'[]\', criado TEXT NOT NULL, at TEXT NOT NULL)');
    $columns = fn () => array_column($db->query('PRAGMA table_info(tarefas)')->fetchAll(), 'name');
    if (array_diff(['execucao', 'manual'], $columns())) {
        $db->exec('BEGIN IMMEDIATE');
        try {
            foreach (array_diff(['execucao', 'manual'], $columns()) as $c) $db->exec("ALTER TABLE tarefas ADD COLUMN $c INTEGER NOT NULL DEFAULT 0");
            $db->exec('COMMIT');
        } catch (Throwable $e) {
            $db->exec('ROLLBACK');
            throw $e;
        }
    }
    $db->exec('CREATE INDEX IF NOT EXISTS tarefas_fila ON tarefas (estado, criado)');
    $db->exec("CREATE TABLE IF NOT EXISTS tarefas_shortlists (tarefa TEXT PRIMARY KEY, relatorio TEXT NOT NULL, decisoes TEXT NOT NULL DEFAULT '{}')");
    return $db;
}

function painel_task_ts(): int { return painel_now()->getTimestamp(); }

/** Runs $fn inside one write transaction (BEGIN IMMEDIATE: a second writer waits, busy_timeout 5 s). */
function painel_task_tx(callable $fn): mixed {
    $db = painel_tasks_db();
    $db->exec('BEGIN IMMEDIATE');
    try {
        $r = $fn($db);
        $db->exec('COMMIT');
    } catch (Throwable $e) {
        $db->exec('ROLLBACK');
        throw $e;
    }
    painel_tasks_saude_write();
    return $r;
}

function painel_task_row(PDO $db, string $id): ?array {
    $st = $db->prepare('SELECT * FROM tarefas WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch(PDO::FETCH_ASSOC);
    return $r ?: null;
}

/** The task as the API shows it. */
function painel_task_public(array $r): array {
    $iso = fn (int $ts) => $ts > 0 ? (new DateTimeImmutable("@$ts"))->setTimezone(new DateTimeZone(PAINEL_TZ))->format('Y-m-d\TH:i:sP') : null;
    $result = [
        'id' => $r['id'], 'tipo' => $r['tipo'], 'manual' => (int) ($r['manual'] ?? 0) === 1, 'title' => $r['titulo'], 'post' => $r['post'] ?: null, 'brand' => $r['brand'] ?: null,
        'material' => json_decode($r['material'], true) ?: [], 'passos' => json_decode($r['passos'], true) ?: [],
        'esperado' => $r['esperado'], 'estado' => $r['estado'], 'tentativa' => (int) $r['tentativa'],
        'execucao' => max((int) $r['execucao'], (int) $r['tentativa']),
        'maxTentativas' => PAINEL_TASK_ATTEMPTS, 'passo' => (int) $r['passo'], 'erro' => $r['erro'] ?: null,
        'resultado' => $r['resultado'] ?: null, 'log' => json_decode($r['log'], true) ?: [],
        'ate' => $r['estado'] === 'rodando' ? $iso((int) $r['ate']) : null,
        'espera' => $r['estado'] === 'fila' && (int) $r['espera'] > painel_task_ts() ? $iso((int) $r['espera']) : null,
        'criado' => $r['criado'], 'at' => $r['at'],
    ];
    $report = painel_shortlist_get($r['id']);
    if ($report !== null) $result['shortlist'] = $report;
    return $result;
}

function painel_task_log(array $r, int $passo, string $texto): string {
    $log = json_decode($r['log'], true) ?: [];
    $log[] = ['at' => painel_db_now(), 'passo' => $passo, 'texto' => mb_substr($texto, 0, 300)];
    return json_encode(array_slice($log, -PAINEL_TASK_LOG_MAX), JSON_UNESCAPED_UNICODE);
}

/** Validates a new task (from the admin panel). Throws InvalidArgumentException. Returns the clean fields. */
function painel_task_clean(array $b): array {
    $txt = function (mixed $v, int $max, bool $req) {
        if ($v === null || $v === '') { if ($req) throw new InvalidArgumentException('texto'); return ''; }
        if (!is_string($v)) throw new InvalidArgumentException('texto');
        $v = trim(preg_replace('/[\x00-\x09\x0B-\x1F\x7F]/u', '', $v) ?? '');
        if (($req && $v === '') || mb_strlen($v) > $max) throw new InvalidArgumentException('texto');
        return $v;
    };
    $list = function (mixed $v, int $maxN, int $maxLen, bool $req) use ($txt) {
        $v ??= [];
        if (!is_array($v) || !array_is_list($v) || count($v) > $maxN || ($req && !$v)) throw new InvalidArgumentException('lista');
        return array_map(fn ($x) => $txt($x, $maxLen, true), $v);
    };
    if (!in_array($b['tipo'] ?? null, PAINEL_TASK_TYPES, true)) throw new InvalidArgumentException('tipo');
    $manual = $b['manual'] ?? false;   // 6.9.3.2: Bruno does it; no program ever takes it
    if (!is_bool($manual) || ($manual && in_array($b['tipo'], PAINEL_TASK_KINDS, true))) throw new InvalidArgumentException('manual');
    $id32 = fn ($v) => $v === null || $v === '' ? '' : (is_string($v) && preg_match('/^[0-9a-f]{32}\z/', $v) ? $v : throw new InvalidArgumentException('id'));
    return ['tipo' => $b['tipo'], 'manual' => $manual, 'titulo' => $txt($b['title'] ?? null, 120, true), 'post' => $id32($b['post'] ?? null),
        'brand' => $id32($b['brand'] ?? null), 'material' => $list($b['material'] ?? [], 10, 500, false),
        'passos' => $list($b['passos'] ?? null, 20, 200, true), 'esperado' => $txt($b['esperado'] ?? null, 500, false)];
}

function painel_task_create(array $b): array {
    $t = painel_task_clean($b);
    return painel_task_tx(fn (PDO $db) => painel_task_insert($db, $t));
}

/** Puts clean fields in the queue. Call it inside painel_task_tx. */
function painel_task_insert(PDO $db, array $t): array {
    $id = bin2hex(random_bytes(8));
    $now = painel_db_now();
    $db->prepare('INSERT INTO tarefas (id, manual, tipo, titulo, post, brand, material, passos, esperado, estado, criado, at, log)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, \'fila\', ?, ?, ?)')
        ->execute([$id, (int) ($t['manual'] ?? false), $t['tipo'], $t['titulo'], $t['post'], $t['brand'], json_encode($t['material'], JSON_UNESCAPED_UNICODE),
            json_encode($t['passos'], JSON_UNESCAPED_UNICODE), $t['esperado'], $now, $now,
            json_encode([['at' => $now, 'passo' => 0, 'texto' => 'Criada.']], JSON_UNESCAPED_UNICODE)]);
    return painel_task_public(painel_task_row($db, $id));
}

/** Janitor: expired leases go back to the queue (or Travou after the last attempt). Returns how many it moved. */
function painel_tasks_janitor_in(PDO $db): int {
    $now = painel_task_ts();
    $st = $db->prepare("SELECT * FROM tarefas WHERE estado = 'rodando' AND ate < ?");
    $st->execute([$now]);
    $n = 0;
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $last = (int) $r['tentativa'] >= PAINEL_TASK_ATTEMPTS;
        $msg = 'O computador parou de responder (prazo de 10 min passou).';
        $db->prepare('UPDATE tarefas SET estado = ?, erro = ?, espera = 0, log = ?, at = ? WHERE id = ? AND estado = \'rodando\' AND tentativa = ?')
            ->execute([$last ? 'travou' : 'fila', $msg, painel_task_log($r, (int) $r['passo'], $msg . ($last ? ' Travou.' : ' Volta para a fila.')),
                painel_db_now(), $r['id'], $r['tentativa']]);
        $n++;
    }
    return $n;
}

/** Cron job "tarefas": the janitor + the Saúde file. */
function painel_job_tasks(): array {
    $n = painel_task_tx(fn (PDO $db) => painel_tasks_janitor_in($db));
    return ['devolvidas' => $n];
}

/**
 * Claim the oldest claimable task: [task] or null. Two claims at once never get the same task.
 * $kind = only tasks of that kind (PAINEL_TASK_KINDS), run by one fixed program. Without ids, every other claim leaves them alone.
 */
function painel_task_claim(?array $ids = null, ?string $kind = null): ?array {
    if ($kind !== null && !in_array($kind, PAINEL_TASK_KINDS, true)) throw new InvalidArgumentException('kind');
    return painel_task_tx(function (PDO $db) use ($ids, $kind) {
        painel_tasks_janitor_in($db);
        $now = painel_task_ts();
        $filter = $kind !== null ? " AND tipo = '$kind'" : ($ids === null ? " AND tipo NOT IN ('" . implode("', '", PAINEL_TASK_KINDS) . "')" : ' AND id IN (' . implode(',', array_fill(0, count($ids), '?')) . ')');
        $st = $db->prepare("SELECT * FROM tarefas WHERE estado = 'fila' AND manual = 0 AND espera <= ?$filter ORDER BY criado, rowid LIMIT 1");
        $st->execute([$now, ...($ids ?? [])]);
        $r = $st->fetch(PDO::FETCH_ASSOC);
        if (!$r) return null;
        $t = (int) $r['tentativa'] + 1;
        $u = $db->prepare("UPDATE tarefas SET estado = 'rodando', tentativa = ?, execucao = ?, ate = ?, log = ?, at = ? WHERE id = ? AND estado = 'fila' AND tentativa = ?");
        $u->execute([$t, max((int) $r['execucao'], (int) $r['tentativa']) + 1, $now + PAINEL_TASK_LEASE, painel_task_log($r, (int) $r['passo'], "Tentativa $t começou" . ((int) $r['passo'] ? " (a partir do passo " . ((int) $r['passo'] + 1) . ')' : '') . '.'),
            painel_db_now(), $r['id'], $r['tentativa']]);
        if ($u->rowCount() !== 1) return null;
        return painel_task_public(painel_task_row($db, $r['id']));
    });
}

/** Loads a running task for a worker report, checking the fence. Throws TaskConflict / returns null (unknown id). */
function painel_task_fenced(PDO $db, string $id, mixed $tentativa, mixed $execucao): ?array {
    $r = painel_task_row($db, $id);
    if ($r === null) return null;
    $current = max((int) $r['execucao'], (int) $r['tentativa']);
    if ($tentativa !== (int) $r['tentativa'] || ($execucao ?? $tentativa) !== $current || $r['estado'] !== 'rodando') {
        throw new TaskConflict('fence');
    }
    return $r;
}

/**
 * A worker report. $op: extend | checkpoint (passo, texto) | finish (resultado) | fail (erro) | precisa (texto).
 * Returns the task, null for an unknown id; throws TaskConflict (old tentativa / not running), InvalidArgumentException.
 */
function painel_task_report(string $op, string $id, mixed $tentativa, array $b): ?array {
    return painel_task_tx(function (PDO $db) use ($op, $id, $tentativa, $b) {
        painel_tasks_janitor_in($db);   // an expired lease is gone before the report is judged
        $r = painel_task_fenced($db, $id, $tentativa, $b['execucao'] ?? null);
        if ($r === null) return null;
        $now = painel_task_ts();
        $text = function (string $k, int $max) use ($b): string {
            $v = $b[$k] ?? '';
            if (!is_string($v) || mb_strlen($v) > $max) throw new InvalidArgumentException($k);
            return trim($v);
        };
        $set = [];
        switch ($op) {
            case 'extend':
                $set = ['ate' => $now + PAINEL_TASK_LEASE];
                break;
            case 'checkpoint':
                $n = count(json_decode($r['passos'], true) ?: []);
                $p = $b['passo'] ?? null;
                if (!is_int($p) || $p < 1 || $p > $n) throw new InvalidArgumentException('passo');
                if ($p < (int) $r['passo']) throw new TaskConflict('passo');   // never goes back
                $set = ['passo' => $p, 'ate' => $now + PAINEL_TASK_LEASE, 'log' => painel_task_log($r, $p, $text('texto', 300) ?: 'Feito.')];
                break;
            case 'finish':
                $res = $text('resultado', 2000);
                if (array_key_exists('relatorio', $b)) {
                    $report = painel_shortlist_clean($b['relatorio']);
                    $db->prepare('INSERT INTO tarefas_shortlists (tarefa, relatorio) VALUES (?, ?)')
                        ->execute([$id, json_encode($report, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)]);
                }
                $set = ['estado' => 'feito', 'resultado' => $res, 'erro' => '', 'log' => painel_task_log($r, (int) $r['passo'], 'Terminou.')];
                break;
            case 'fail':
                $err = $text('erro', 500) ?: 'Erro sem descrição.';
                $t = (int) $r['tentativa'];
                if ($t >= PAINEL_TASK_ATTEMPTS) {
                    $set = ['estado' => 'travou', 'erro' => $err, 'log' => painel_task_log($r, (int) $r['passo'], "Falhou: $err Travou depois de $t tentativas.")];
                } else {
                    $wait = PAINEL_TASK_BACKOFF * (2 ** ($t - 1)) + random_int(1, PAINEL_TASK_JITTER);
                    $set = ['estado' => 'fila', 'erro' => $err, 'espera' => $now + $wait,
                        'log' => painel_task_log($r, (int) $r['passo'], "Falhou: $err Tenta de novo em " . (int) ceil($wait / 60) . ' min.')];
                }
                break;
            case 'precisa':
                $msg = $text('texto', 300);
                if ($msg === '') throw new InvalidArgumentException('texto');
                $set = ['estado' => 'precisa', 'erro' => $msg, 'log' => painel_task_log($r, (int) $r['passo'], "Precisa de você: $msg")];
                break;
            default:
                throw new InvalidArgumentException('op');
        }
        $set['at'] = painel_db_now();
        $cols = implode(', ', array_map(fn ($k) => "$k = ?", array_keys($set)));
        $u = $db->prepare("UPDATE tarefas SET $cols WHERE id = ? AND tentativa = ? AND estado = 'rodando'");
        $u->execute([...array_values($set), $id, $tentativa]);
        if ($u->rowCount() !== 1) throw new TaskConflict('fence');
        return painel_task_public(painel_task_row($db, $id));
    });
}

/** Retomar (Bruno): a Travou / Precisa task back to the queue with fresh attempts, continuing after its last checkpoint. */
function painel_task_retomar(string $id): ?array {
    return painel_task_tx(function (PDO $db) use ($id) {
        $r = painel_task_row($db, $id);
        if ($r === null) return null;
        if (!in_array($r['estado'], ['travou', 'precisa'], true)) throw new TaskConflict('estado');
        $from = (int) $r['passo'] + 1;
        $db->prepare("UPDATE tarefas SET estado = 'fila', tentativa = 0, espera = 0, log = ?, at = ? WHERE id = ? AND estado = ?")
            ->execute([painel_task_log($r, (int) $r['passo'], "Retomada pelo Bruno: continua do passo $from."), painel_db_now(), $id, $r['estado']]);
        return painel_task_public(painel_task_row($db, $id));
    });
}

/** 6.9.3.2 "Feito": a task Bruno did by hand. Also one made for the computer that nobody took. Never while the PC runs it, nor a search. */
function painel_task_mine_done(string $id): ?array {
    return painel_task_tx(function (PDO $db) use ($id) {
        $r = painel_task_row($db, $id);
        if ($r === null) return null;
        if (in_array($r['tipo'], PAINEL_TASK_KINDS, true) || !in_array($r['estado'], ['fila', 'precisa', 'travou'], true)) throw new TaskConflict('estado');
        $n = count(json_decode($r['passos'], true) ?: []);
        $db->prepare("UPDATE tarefas SET estado = 'feito', erro = '', passo = ?, espera = 0, log = ?, at = ? WHERE id = ? AND estado = ?")
            ->execute([$n, painel_task_log($r, $n, 'Feita à mão pelo Bruno.'), painel_db_now(), $id, $r['estado']]);
        return painel_task_public(painel_task_row($db, $id));
    });
}

/** All tasks for the admin panel: open ones first (by state), then the last 20 finished. */
function painel_tasks_list(): array {
    $db = painel_tasks_db();
    $open = $db->query("SELECT * FROM tarefas WHERE estado != 'feito' ORDER BY criado, rowid")->fetchAll(PDO::FETCH_ASSOC);
    $done = $db->query("SELECT * FROM tarefas WHERE estado = 'feito' ORDER BY at DESC, rowid DESC LIMIT 20")->fetchAll(PDO::FETCH_ASSOC);
    $rank = ['precisa' => 0, 'travou' => 1, 'rodando' => 2, 'fila' => 3];
    usort($open, fn ($a, $b) => $rank[$a['estado']] <=> $rank[$b['estado']]);
    $count = array_fill_keys(PAINEL_TASK_STATES, 0);
    foreach ($db->query('SELECT estado, COUNT(*) n FROM tarefas GROUP BY estado')->fetchAll(PDO::FETCH_ASSOC) as $c) $count[$c['estado']] = (int) $c['n'];
    return ['tasks' => array_map('painel_task_public', [...$open, ...$done]), 'count' => $count];
}

/** data/saude/tarefas.json for the Saúde block (6.3): counts + the Travou tasks. */
function painel_tasks_saude_write(): void {
    $db = painel_tasks_db();
    $c = [];
    foreach ($db->query('SELECT estado, COUNT(*) n FROM tarefas GROUP BY estado')->fetchAll(PDO::FETCH_ASSOC) as $x) $c[$x['estado']] = (int) $x['n'];
    $travou = array_map(fn ($r) => ['id' => $r['id'], 'title' => $r['titulo']],
        $db->query("SELECT id, titulo FROM tarefas WHERE estado = 'travou' ORDER BY criado, rowid")->fetchAll(PDO::FETCH_ASSOC));
    $dir = painel_data_dir() . '/saude';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    painel_json_update("$dir/tarefas.json", function (array &$d) use ($c, $travou): void {
        $d = ['esperando' => $c['fila'] ?? 0, 'rodando' => $c['rodando'] ?? 0, 'precisa' => $c['precisa'] ?? 0, 'travou' => $travou];
    }, false);
}

/**
 * "Suas tarefas" in Hoje: what Bruno does by hand, and the reference lists they haven't finished judging (revisar = how many are left).
 * $tasks = painel_tasks_list, which stops at 20 finished ones: older lists still to judge are added here. Also what n8n queued for
 * Bruno before its tasks were saved as "manual" (integracao.php).
 */
function painel_tasks_mine(array $tasks): array {
    $db = painel_tasks_db();
    $tasks = array_column($tasks, null, 'id');
    foreach ($db->query("SELECT t.* FROM tarefas t JOIN tarefas_shortlists s ON s.tarefa = t.id WHERE t.estado = 'feito' ORDER BY t.at DESC, t.rowid DESC")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $tasks[$r['id']] ??= painel_task_public($r);
    }
    $n8n = $db->query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'integracao_envios'")->fetchColumn()
        ? array_flip($db->query("SELECT e.tarefa FROM integracao_envios e JOIN tarefas t ON t.id = e.tarefa WHERE t.tipo = 'outro' AND t.estado = 'fila'")->fetchAll(PDO::FETCH_COLUMN)) : [];
    $out = [];
    foreach ($tasks as $t) {
        $left = $t['estado'] === 'feito' ? count(array_filter($t['shortlist']['referencias'] ?? [], fn ($r) => $r['decisao'] === 'pendente')) : 0;
        if ($left || (($t['manual'] || isset($n8n[$t['id']])) && $t['estado'] === 'fila')) $out[] = ['id' => $t['id'], 'title' => $t['title'], 'brand' => $t['brand'], 'post' => $t['post'], 'revisar' => $left];
    }
    return $out;
}

/** The tasks waiting for Bruno's answer (estado precisa), for Precisa de você. */
function painel_tasks_precisa(): array {
    return painel_tasks_db()->query("SELECT id, titulo, erro FROM tarefas WHERE estado = 'precisa' ORDER BY criado, rowid")->fetchAll(PDO::FETCH_ASSOC);
}

const PAINEL_PC_ON = 600;   // s without a sign of the PC = "desligado" (it calls every 2 min)

function painel_pc_on(): bool {
    $seen = strtotime((string) (painel_json_read(painel_data_dir() . '/saude/pc.json', [], false)['at'] ?? '')) ?: 0;
    return painel_task_ts() - $seen < PAINEL_PC_ON;
}

/** "PC visto em": every worker call records it (6.3 Saúde, red after 30 min of silence). */
function painel_pc_seen(): void {
    $dir = painel_data_dir() . '/saude';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    painel_json_update("$dir/pc.json", function (array &$d): void { $d = ['at' => painel_now()->format('Y-m-d\TH:i:sP')]; }, false);
}
