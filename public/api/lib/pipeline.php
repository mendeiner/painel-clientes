<?php
// Step 6.4 Approval rules (ROADMAP "How the pipeline works"), enforced on the server.
//   Store: ONE SQLite file, data/painel.sqlite (the panel's own data; not Notion — data-owner split, 6.0). KingHost has
//   SQLite 3.26: UPSERT yes, RETURNING no. Tables: approvals (the fingerprint at approval), pauses (Pausar), changed (a
//   piece that changed after approval → back to Para aprovar + a row in Precisa de você).
//   Fingerprint = sha256(video link | revision | date + time). A change in any of them = not approved any more.
//   Bruno's approval alone is enough (admin status → Aprovado / Agendado). The client's "aprovar" also records it.
//   Client "não pode seguir" (Pedir ajuste + checkbox) → Status Bloqueado + push now + email (approve.php).
//   Cron job "regras", ONLY for the brands in secrets.json "pipeline_brands" (empty = nothing automatic on real clients):
//     changed after approval → Para aprovar; time passed without approval → Atrasado. At most 10 Notion writes a run.
//   painel_publish_gate(): read right before publishing (6.8) — Pausar is read from the file at that moment.
declare(strict_types=1);
require_once __DIR__ . '/jobs.php';
require_once __DIR__ . '/write.php';   // notion_update_page, painel_cache_sync_post

const PAINEL_RULES_MAX_WRITES = 10;    // per cron run (Notion: 3 requests/s; the rest waits for the next minute)
const PAINEL_LATE_LOOKBACK_DAYS = 7;   // older than this is history: never turned into Atrasado
const PAINEL_BEFORE_APPROVAL = ['Ideia', 'Planejado', 'Gravação', 'Em produção', 'Para aprovar'];
const PAINEL_APPROVED_STATUS = ['Aprovado', 'Agendado'];

function painel_db(): PDO {
    static $db = null;
    if ($db instanceof PDO) return $db;
    $db = new PDO('sqlite:' . painel_data_dir() . '/painel.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec('CREATE TABLE IF NOT EXISTS approvals (post TEXT PRIMARY KEY, fp TEXT NOT NULL, parts TEXT NOT NULL, who TEXT NOT NULL, at TEXT NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS pauses (post TEXT PRIMARY KEY, at TEXT NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS changed (post TEXT PRIMARY KEY, what TEXT NOT NULL, at TEXT NOT NULL)');
    return $db;
}

/**
 * 6.9.1.1: the whole painel.sqlite, for the PC's daily copy (tasks.php "painel"); null when there is none yet. The write
 * lock keeps everybody from changing the file while it is read. (VACUUM INTO needs SQLite 3.27; KingHost has 3.26.)
 */
function painel_db_copy(): ?string {
    $file = painel_data_dir() . '/painel.sqlite';
    if (!is_file($file)) return null;
    $db = painel_db();
    // In WAL mode saved data may still be outside this file: better no copy than one with holes.
    if ($db->query('PRAGMA journal_mode')->fetchColumn() === 'wal') throw new RuntimeException('painel.sqlite em WAL');
    $db->exec('BEGIN IMMEDIATE');
    try {
        $raw = file_get_contents($file);
    } finally {
        $db->exec('ROLLBACK');
    }
    return $raw === false ? null : $raw;
}

function painel_db_now(): string { return painel_now()->format('Y-m-d\TH:i:sP'); }

/** The fingerprint of a post row (painel_post_row shape: driveUrl, revision?, date). */
function painel_fingerprint_post(array $p): string {
    return hash('sha256', json_encode([(string) ($p['driveUrl'] ?? ''), (string) ($p['revision'] ?? ''), (string) ($p['date'] ?? '')]));
}

/** What differs between two posts' fingerprinted parts, in words (for the Precisa de você row). */
function painel_fingerprint_what(array $old, array $new): string {
    $w = [];
    if (($old['driveUrl'] ?? '') !== ($new['driveUrl'] ?? '') || ($old['revision'] ?? '') !== ($new['revision'] ?? '')) $w[] = 'o vídeo';
    if (substr((string) ($old['date'] ?? ''), 0, 10) !== substr((string) ($new['date'] ?? ''), 0, 10)) $w[] = 'a data';
    elseif (($old['date'] ?? '') !== ($new['date'] ?? '')) $w[] = 'o horário';
    return $w ? implode(' e ', $w) : 'o post';
}

function painel_approval_record(string $postId, array $post, string $who): void {
    $st = painel_db()->prepare('INSERT INTO approvals (post, fp, parts, who, at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(post) DO UPDATE SET fp = excluded.fp, parts = excluded.parts, who = excluded.who, at = excluded.at');
    $parts = json_encode(['driveUrl' => $post['driveUrl'] ?? null, 'revision' => $post['revision'] ?? null, 'date' => $post['date'] ?? null]);
    $st->execute([painel_id($postId), painel_fingerprint_post($post), $parts, $who, painel_db_now()]);
    painel_db()->prepare('DELETE FROM changed WHERE post = ?')->execute([painel_id($postId)]);
}

function painel_approval_forget(string $postId): void {
    painel_db()->prepare('DELETE FROM approvals WHERE post = ?')->execute([painel_id($postId)]);
}

/** [fp, the fingerprinted parts as they were] or null. */
function painel_approval_get(string $postId): ?array {
    $st = painel_db()->prepare('SELECT fp, parts FROM approvals WHERE post = ?');
    $st->execute([painel_id($postId)]);
    $r = $st->fetch(PDO::FETCH_NUM);
    return $r ? [$r[0], json_decode($r[1], true) ?: []] : null;
}

// ── Pausar ───────────────────────────────────────────────────────────────────────────────────────────────────────
function painel_pause_set(string $postId, bool $on): void {
    if ($on) painel_db()->prepare('INSERT INTO pauses (post, at) VALUES (?, ?) ON CONFLICT(post) DO NOTHING')->execute([painel_id($postId), painel_db_now()]);
    else painel_db()->prepare('DELETE FROM pauses WHERE post = ?')->execute([painel_id($postId)]);
}

function painel_paused(string $postId): bool {
    $st = painel_db()->prepare('SELECT 1 FROM pauses WHERE post = ?');
    $st->execute([painel_id($postId)]);
    return (bool) $st->fetchColumn();
}

/** Every paused post id (for the admin lists). */
function painel_paused_ids(): array {
    return array_flip(painel_db()->query('SELECT post FROM pauses')->fetchAll(PDO::FETCH_COLUMN));
}

/** Rows for Precisa de você: [{post, what, at}]. */
function painel_changed_rows(): array {
    return painel_db()->query('SELECT post, what, at FROM changed ORDER BY at')->fetchAll(PDO::FETCH_ASSOC);
}

// ── the publish gate (6.8 calls it right before the Instagram call) ─────────────────────────────────────────────
/**
 * May this post be published NOW? Reads Pausar and the approval from the store at this moment (no cache).
 * @param array $post painel_post_row shape, read live from Notion just before
 * @return array{ok: bool, why: string}  why: ok | pausado | bloqueado | atrasado | sem_aprovacao | mudou
 */
function painel_publish_gate(array $post): array {
    if (painel_paused($post['id'])) return ['ok' => false, 'why' => 'pausado'];
    if ($post['status'] === 'Bloqueado') return ['ok' => false, 'why' => 'bloqueado'];
    if ($post['status'] === 'Atrasado') return ['ok' => false, 'why' => 'atrasado'];
    $a = painel_approval_get($post['id']);
    if ($a === null) return ['ok' => false, 'why' => 'sem_aprovacao'];
    if ($a[0] !== painel_fingerprint_post($post)) return ['ok' => false, 'why' => 'mudou'];
    return ['ok' => true, 'why' => 'ok'];
}

// ── the cron job "regras" ────────────────────────────────────────────────────────────────────────────────────────
function painel_pipeline_brands(): array {
    $b = painel_config()['pipeline_brands'] ?? [];
    return is_array($b) ? array_values(array_filter(array_map(fn ($x) => is_string($x) ? painel_id($x) : '', $b))) : [];
}

/** Has this post's time passed? A date-only post: at the end of its day. */
function painel_post_time_passed(array $p, DateTimeImmutable $now): bool {
    if (!$p['date']) return false;
    $t = strlen($p['date']) === 10
        ? (new DateTimeImmutable($p['date'], new DateTimeZone(PAINEL_TZ)))->modify('+1 day')
        : new DateTimeImmutable($p['date']);
    return $t <= $now;
}

function painel_job_rules_pipeline(): array {
    $brands = painel_pipeline_brands();
    $out = ['marcas' => count($brands), 'mudou' => 0, 'atrasado' => 0, 'adotado' => 0];
    if (!$brands) return $out + ['desligado' => true];
    $now = painel_now();
    $writes = 0;
    $seen = [];
    foreach (painel_clients()['data'] as $c) {
        if (!$c['active'] || !in_array($c['id'], $brands, true)) continue;
        foreach (painel_posts($c)['data'] as $p) {
            if (isset($seen[$p['id']]) || $writes >= PAINEL_RULES_MAX_WRITES || painel_job_time_left() < 3) continue;
            $seen[$p['id']] = 1;
            $approved = in_array($p['status'], PAINEL_APPROVED_STATUS, true) || ($p['status'] === 'Para aprovar' && $p['approval'] === 'Aprovado');
            $a = painel_approval_get($p['id']);
            if ($approved && $a === null) {   // approved before 6.4 (or in Notion by hand): this is the approved version
                painel_approval_record($p['id'], $p, 'notion');
                $out['adotado']++;
                continue;
            }
            if ($approved && $a[0] !== painel_fingerprint_post($p)) {
                $what = painel_fingerprint_what($a[1], $p);
                $updated = notion_update_page($p['id'], [
                    P('Status') => ['select' => ['name' => 'Para aprovar']],
                    P('Aprovação') => ['select' => null], P('Respondido em') => ['date' => null],
                ]);
                $writes++;
                painel_approval_forget($p['id']);
                painel_db()->prepare('INSERT INTO changed (post, what, at) VALUES (?, ?, ?) ON CONFLICT(post) DO UPDATE SET what = excluded.what, at = excluded.at')
                    ->execute([$p['id'], $what, painel_db_now()]);
                if (isset($updated['properties'])) painel_cache_sync_post($updated); else painel_cache_expire('posts_' . $c['id']);
                painel_log('info', "regras: {$p['id']} mudou ($what) depois de aprovado → Para aprovar");
                $out['mudou']++;
                continue;
            }
            if (!$approved && in_array($p['status'], PAINEL_BEFORE_APPROVAL, true) && painel_post_time_passed($p, $now)
                && substr((string) $p['date'], 0, 10) >= $now->modify('-' . PAINEL_LATE_LOOKBACK_DAYS . ' days')->format('Y-m-d')) {
                $updated = notion_update_page($p['id'], [P('Status') => ['select' => ['name' => 'Atrasado']]]);
                $writes++;
                if (isset($updated['properties'])) painel_cache_sync_post($updated); else painel_cache_expire('posts_' . $c['id']);
                painel_log('info', "regras: {$p['id']} passou da hora sem aprovação → Atrasado");
                $out['atrasado']++;
            }
        }
    }
    return $out;
}
