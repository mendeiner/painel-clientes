<?php
// Step 6.4 Approval rules (ROADMAP "How the pipeline works"), enforced on the server.
//   Store: ONE SQLite file, data/painel.sqlite (the panel's own data; not Notion — data-owner split, 6.0). KingHost has
//   SQLite 3.26: UPSERT yes, RETURNING no. Tables: approvals (the fingerprint at approval), pauses (Pausar), changed (a
//   piece that changed after approval → back to Para aprovar + a row in Precisa de você).
//   Fingerprint = sha256(video link | revision). A new video = not approved any more. The date and time are Bruno's (2026-12-28):
//   moving them keeps the approval, here and in Notion. Rows saved before that day hold the time in "fp": compare "parts", never "fp".
//   Bruno's approval alone is enough (admin status → Aprovado / Agendado). The client's "aprovar" also records it.
//   Client "não pode seguir" (Pedir ajuste + checkbox) → Status Bloqueado + push now + email (approve.php).
//   Cron job "regras", ONLY for the brands in secrets.json "pipeline_brands" (empty = nothing automatic on real clients):
//     changed after approval → Para aprovar; time passed without approval → Atrasado. At most 10 Notion writes a run.
//   Never silent (Bruno, 2026-12-28: three approved posts stayed home because approving never moved the Status back):
//     1. a post that leaves Aprovado / Agendado because it changed is remembered ("reopened"); once approved again, and the
//        client's undo minute is over, the rule puts that Status back by itself (read live from Notion just before);
//     2. up to 1 h before its time, a post the panel would publish but isn't scheduled → one push with what is missing;
//     3. its time passed → Atrasado + one push, also when it was approved but never scheduled (that one was invisible).
//   painel_publish_gate(): read right before publishing (6.8) — Pausar is read from the file at that moment.
declare(strict_types=1);
require_once __DIR__ . '/jobs.php';
require_once __DIR__ . '/write.php';   // notion_update_page, painel_cache_sync_post

const PAINEL_RULES_MAX_WRITES = 10;    // per cron run (Notion: 3 requests/s; the rest waits for the next minute)
const PAINEL_LATE_LOOKBACK_DAYS = 7;   // older than this is history: never turned into Atrasado
const PAINEL_BEFORE_APPROVAL = ['Ideia', 'Planejado', 'Gravação', 'Em produção', 'Para aprovar'];
const PAINEL_APPROVED_STATUS = ['Aprovado', 'Agendado'];
const PAINEL_REOPEN_WAIT = 90;         // s after the answer before the Status goes back: longer than the client's undo (70)
const PAINEL_REOPEN_SETTLE = 120;      // s before a remembered Status may be dropped: a cached list can be 60 s old
const PAINEL_WARN_BEFORE = 3600;       // s before its time: "não vai sair"
const PAINEL_LATE_GRACE = 900;         // s after its time a post can still go out (= PAINEL_PUB_LATE)

function painel_db(): PDO {
    static $db = null;
    if ($db instanceof PDO) return $db;
    $db = new PDO('sqlite:' . painel_data_dir() . '/painel.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec('CREATE TABLE IF NOT EXISTS approvals (post TEXT PRIMARY KEY, fp TEXT NOT NULL, parts TEXT NOT NULL, who TEXT NOT NULL, at TEXT NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS pauses (post TEXT PRIMARY KEY, at TEXT NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS changed (post TEXT PRIMARY KEY, what TEXT NOT NULL, at TEXT NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS reopened (post TEXT PRIMARY KEY, status TEXT NOT NULL, at INTEGER NOT NULL)');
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

/** The fingerprint of a post row (painel_post_row shape: driveUrl, revision?). */
function painel_fingerprint_post(array $p): string {
    return hash('sha256', json_encode([(string) ($p['driveUrl'] ?? ''), (string) ($p['revision'] ?? '')]));
}

/** Is this still the video that was approved? $parts = what painel_approval_get() kept. */
function painel_approval_same(array $parts, array $post): bool {
    return painel_fingerprint_post($parts) === painel_fingerprint_post($post);
}

/** Approved, so Bruno may schedule it: by the client or by him, and still with the same video. */
function painel_post_approved(array $p): bool {
    $on = in_array($p['status'], PAINEL_APPROVED_STATUS, true);
    if (!$on && !(in_array($p['status'], ['Para aprovar', 'Atrasado', 'Travou'], true) && $p['approval'] !== 'Ajuste pedido')) return false;
    if ($p['status'] === 'Para aprovar' && $p['approval'] !== 'Aprovado') return false;
    $a = painel_approval_get($p['id']);
    return $a !== null ? painel_approval_same($a[1], $p) : ($on || $p['approval'] === 'Aprovado');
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

// ── the Status a post had before it changed ─────────────────────────────────────────────────────────────────────
/** The post goes back for approval: keep Aprovado / Agendado, so approving it again brings that back. */
function painel_reopen_remember(string $postId, ?string $status): void {
    if (!in_array($status, PAINEL_APPROVED_STATUS, true)) return;   // changed twice: the first one stays
    painel_db()->prepare('INSERT INTO reopened (post, status, at) VALUES (?, ?, ?) ON CONFLICT(post) DO UPDATE SET status = excluded.status, at = excluded.at')
        ->execute([painel_id($postId), $status, painel_now()->getTimestamp()]);
}

function painel_reopen_forget(string $postId): void {
    painel_db()->prepare('DELETE FROM reopened WHERE post = ?')->execute([painel_id($postId)]);
}

/** @return ?array{status: string, at: int} */
function painel_reopen_get(string $postId): ?array {
    $st = painel_db()->prepare('SELECT status, at FROM reopened WHERE post = ?');
    $st->execute([painel_id($postId)]);
    $r = $st->fetch(PDO::FETCH_ASSOC);
    return $r ? ['status' => $r['status'], 'at' => (int) $r['at']] : null;
}

/** Would the panel publish this one by itself, once approved? (same conditions as painel_pub_wants, without the Status) */
function painel_post_auto(array $p, string $brand): bool {
    $ig = painel_config()['instagram'] ?? [];
    return is_array($ig) && isset($ig[$brand]) && $p['date'] !== null && strlen($p['date']) > 10 && $p['publishedUrl'] === null
        && (painel_stories($p)['total'] ?? 1) <= 1 && (bool) array_intersect(['IG Reel', 'IG Feed', 'IG Story'], $p['platforms']);
}

/** The post as it is in Notion now, or null when it isn't what the (cached) list said: then nothing is written. */
function painel_rules_live(array $p): ?array {
    $page = notion_request('GET', '/pages/' . $p['id']);
    $live = painel_post_row($page);
    $ig = $page['properties'][P('Instagram ID')]['rich_text'] ?? [];
    foreach (['status', 'approval', 'date', 'driveUrl'] as $k) $same = ($same ?? true) && $live[$k] === $p[$k];
    if ($same && empty($page['in_trash']) && !$ig && $live['publishedUrl'] === null) return $live;
    painel_cache_sync_post($page);
    return null;
}

/** One push to Bruno per key. A push that breaks is tried again on the next run. */
function painel_rules_push(string $key, string $title, string $body): void {
    if (!painel_sent_once($key)) return;
    require_once __DIR__ . '/admin.php';
    require_once __DIR__ . '/webpush.php';
    try {
        if (painel_admin() === null || painel_vapid() === null) return;
        $r = painel_push_to_login(PAINEL_ADMIN_ID, ['title' => $title, 'body' => $body, 'url' => '/painel/admin/precisa', 'tag' => 'regras-' . substr(sha1($key), 0, 8)]);
        if ($r['sent'] === 0 && $r['failed'] > 0) painel_sent_forget($key);
    } catch (Throwable $e) {
        painel_sent_forget($key);
        painel_log('warn', 'regras: aviso falhou: ' . get_class($e));
    }
}

/** What keeps this post from going out, in words. */
function painel_rules_missing(array $p): string {
    if ($p['approval'] === 'Aprovado') return "Está aprovado, mas o Status ainda é {$p['status']}. Mude para Agendado.";
    if ($p['approval'] === 'Ajuste pedido') return 'O cliente pediu ajuste e o post ainda não foi aprovado.';
    return $p['status'] === 'Para aprovar' ? 'Falta a aprovação.' : "O Status ainda é {$p['status']}.";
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
    if (!painel_approval_same($a[1], $post)) return ['ok' => false, 'why' => 'mudou'];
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
    $out = ['marcas' => count($brands), 'mudou' => 0, 'atrasado' => 0, 'adotado' => 0, 'voltou' => 0];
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
            $ts = $now->getTimestamp();
            $due = $p['date'] !== null && strlen($p['date']) > 10 ? (int) strtotime($p['date']) : null;
            $auto = painel_post_auto($p, $c['id']);
            $was = painel_reopen_get($p['id']);
            if ($was !== null && $ts - $was['at'] > PAINEL_REOPEN_SETTLE && ($p['status'] !== 'Para aprovar' || $p['approval'] === 'Ajuste pedido')) {
                painel_reopen_forget($p['id']);   // back on the schedule, moved by Bruno, or the client wants something else
                $was = null;
            }
            if ($approved && $a === null) {   // approved before 6.4 (or in Notion by hand): this is the approved version
                painel_approval_record($p['id'], $p, 'notion');
                $out['adotado']++;
                continue;
            }
            if ($approved && !painel_approval_same($a[1], $p)) {
                $what = 'o vídeo';
                $updated = notion_update_page($p['id'], [
                    P('Status') => ['select' => ['name' => 'Para aprovar']],
                    P('Aprovação') => ['select' => null], P('Respondido em') => ['date' => null],
                ]);
                $writes++;
                painel_approval_forget($p['id']);
                painel_reopen_remember($p['id'], $p['status']);
                painel_db()->prepare('INSERT INTO changed (post, what, at) VALUES (?, ?, ?) ON CONFLICT(post) DO UPDATE SET what = excluded.what, at = excluded.at')
                    ->execute([$p['id'], $what, painel_db_now()]);
                if (isset($updated['properties'])) painel_cache_sync_post($updated); else painel_cache_expire('posts_' . $c['id']);
                painel_log('info', "regras: {$p['id']} mudou ($what) depois de aprovado → Para aprovar");
                $out['mudou']++;
                continue;
            }
            $waits = in_array($p['status'], PAINEL_BEFORE_APPROVAL, true);
            $late = $due !== null && $ts > $due + PAINEL_LATE_GRACE;
            // approved again → the Status it had comes back
            if ($approved && $waits && $was !== null && !$late) {
                $at = (int) strtotime((string) ($p['answeredAt'] ?? ''));
                if ($at && $ts - $at <= PAINEL_REOPEN_WAIT) continue;   // the client can still undo
                if (painel_rules_live($p) === null) continue;
                $updated = notion_update_page($p['id'], [P('Status') => ['select' => ['name' => $was['status']]]]);
                $writes++;
                painel_reopen_forget($p['id']);
                if (isset($updated['properties'])) painel_cache_sync_post($updated); else painel_cache_expire('posts_' . $c['id']);
                painel_log('info', "regras: {$p['id']} aprovado de novo → {$was['status']}");
                $out['voltou']++;
                continue;
            }
            // approved, never scheduled, and its time is gone: nobody would ever hear about it
            if ($approved && $waits && $auto && $late && $ts - $due <= PAINEL_LATE_LOOKBACK_DAYS * 86400) {
                if (painel_paused($p['id']) || painel_rules_live($p) === null) continue;
                $updated = notion_update_page($p['id'], [P('Status') => ['select' => ['name' => 'Atrasado']]]);
                $writes++;
                if (isset($updated['properties'])) painel_cache_sync_post($updated); else painel_cache_expire('posts_' . $c['id']);
                painel_rules_push("naosaiu:{$p['id']}:$due", 'Não saiu: ' . $p['title'], 'Estava aprovado, mas não agendado. Escolha um novo horário.');
                $out['atrasado']++;
                continue;
            }
            if ($waits && $auto && $due > $ts && $due - $ts <= PAINEL_WARN_BEFORE && !painel_paused($p['id'])) {
                painel_rules_push("naovaisair:{$p['id']}:$due", 'Não vai sair às ' . date_create_immutable($p['date'])->setTimezone(new DateTimeZone(PAINEL_TZ))->format('H:i') . ': ' . $p['title'], painel_rules_missing($p));
                $out['avisados'] = ($out['avisados'] ?? 0) + 1;
            }
            // it was on the schedule: an approval in the 15 min a post can still go out must find it waiting
            if (!$approved && $was !== null && $auto && !$late) continue;
            if (!$approved && in_array($p['status'], PAINEL_BEFORE_APPROVAL, true) && painel_post_time_passed($p, $now)
                && substr((string) $p['date'], 0, 10) >= $now->modify('-' . PAINEL_LATE_LOOKBACK_DAYS . ' days')->format('Y-m-d')) {
                $updated = notion_update_page($p['id'], [P('Status') => ['select' => ['name' => 'Atrasado']]]);
                $writes++;
                if (isset($updated['properties'])) painel_cache_sync_post($updated); else painel_cache_expire('posts_' . $c['id']);
                painel_log('info', "regras: {$p['id']} passou da hora sem aprovação → Atrasado");
                $out['atrasado']++;
                if ($auto) painel_rules_push("naosaiu:{$p['id']}:$due", 'Não saiu: ' . $p['title'], painel_rules_missing($p) . ' Escolha um novo horário.');
            }
        }
    }
    return $out;
}
