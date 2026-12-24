<?php
// Step 6.8, cron job "publicar": approved posts go out on Instagram at their time, with the PC off.
//   Which: brands in "instagram" + "pipeline_brands"; Status Aprovado or Agendado; a date WITH a time; an Instagram format.
//   One file per post: a stories row with more than one story, and carousels, are not handled yet (they need 6.7b).
//   When: the file is checked and handed to Instagram from 15 min before; it goes out in the first run at or after the
//   time; more than 15 min late it never goes out: Travou + one push (6.0).
//   Table "publish", one row per post:
//     novo → container (Instagram is fetching / has the file) → publicando → publicado      side: travou
// Never twice: before the publish call the row turns "publicando" and the key publicar:<post> goes into sent.json. If the
// answer is lost (timeout, PHP killed), nothing is sent again until Instagram itself says what happened to that container.
// Pausar and the approval are read again right before the call (painel_publish_gate).
// Circuit breaker, per account: 3 failures in a row → no calls for 5 min + ONE push; then one post tests the way.
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/instagram.php';

const PAINEL_PUB_BEFORE = 900;      // s before the time: prepare
const PAINEL_PUB_LATE = 900;        // s after the time: too late
const PAINEL_PUB_LOOKBACK = 86400;
const PAINEL_PUB_SETTLE = 45;       // s before asking what happened to a publish call with no answer
const PAINEL_PUB_BREAKER = 3;
const PAINEL_PUB_BREAK = 300;       // s without calls (15 min would eat the whole window a post has)

function painel_pub_db(): PDO {
    static $ready = false;
    $db = painel_ig_db();
    if (!$ready) {
        $db->exec("CREATE TABLE IF NOT EXISTS publish (post TEXT PRIMARY KEY, brand TEXT NOT NULL, due INTEGER NOT NULL,
            state TEXT NOT NULL DEFAULT 'novo', container TEXT, hash TEXT, tries INTEGER NOT NULL DEFAULT 0,
            next_at INTEGER NOT NULL DEFAULT 0, called_at INTEGER NOT NULL DEFAULT 0, media TEXT, link TEXT, erro TEXT,
            notion_ok INTEGER NOT NULL DEFAULT 1, copy TEXT, at TEXT NOT NULL)");
        $ready = true;
    }
    return $db;
}

function painel_pub_row(string $post): ?array {
    $st = painel_pub_db()->prepare('SELECT * FROM publish WHERE post = ?');
    $st->execute([$post]);
    return $st->fetch(PDO::FETCH_ASSOC) ?: null;
}

/** Changes the row in the store and in $row. */
function painel_pub_set(array &$row, array $v): void {
    $v['at'] = painel_db_now();
    $cols = implode(', ', array_map(fn ($k) => "$k = ?", array_keys($v)));   // names from this file only
    painel_pub_db()->prepare("UPDATE publish SET $cols WHERE post = ?")->execute([...array_values($v), $row['post']]);
    $row = array_merge($row, $v);
}

/** Travou rows for Precisa de você: post id => reason. */
function painel_pub_stuck(): array {
    return array_column(painel_pub_db()->query("SELECT post, erro FROM publish WHERE state = 'travou'")->fetchAll(PDO::FETCH_ASSOC), 'erro', 'post');
}

function painel_pub_push(string $title, string $body): void {
    require_once __DIR__ . '/admin.php';
    require_once __DIR__ . '/webpush.php';
    try {
        if (painel_admin() !== null && painel_vapid() !== null) {
            painel_push_to_login(PAINEL_ADMIN_ID, ['title' => $title, 'body' => $body, 'url' => '/painel/admin/precisa', 'tag' => 'publicar']);
        }
    } catch (Throwable $e) {
        painel_log('warn', 'publicar: aviso falhou: ' . get_class($e));
    }
}

// ── circuit breaker ─────────────────────────────────────────────────────────────────────────────────────────────
function painel_pub_worked(array &$acc): void {
    if ($acc['fails'] === 0 && $acc['told'] === 0) return;
    painel_ig_db()->prepare('UPDATE ig_accounts SET fails = 0, pause_until = 0, told = 0 WHERE brand = ?')->execute([$acc['brand']]);
    $acc = ['fails' => 0, 'pause_until' => 0, 'told' => 0] + $acc;
}

function painel_pub_down(array &$acc, string $why, int $waiting): void {
    $acc['fails']++;
    if ($acc['fails'] >= PAINEL_PUB_BREAKER) {
        $acc['pause_until'] = painel_now()->getTimestamp() + PAINEL_PUB_BREAK;
        if ($acc['told'] === 0) {
            $acc['told'] = 1;
            painel_pub_push('Instagram fora: ' . ($waiting === 1 ? '1 post parado' : "$waiting posts parados"), $why);
        }
    }
    painel_ig_db()->prepare('UPDATE ig_accounts SET fails = ?, pause_until = ?, told = ? WHERE brand = ?')
        ->execute([$acc['fails'], $acc['pause_until'], $acc['told'], $acc['brand']]);
}

// ── one post ────────────────────────────────────────────────────────────────────────────────────────────────────
/** Notion's copy: Publicado + id + link, or Travou. Tried again on the next runs until it works. */
function painel_pub_notion(array &$row): void {
    $props = [P('Status') => ['select' => ['name' => $row['state'] === 'publicado' ? 'Publicado' : 'Travou']]];
    if ($row['state'] === 'publicado') {
        if ($row['media']) $props[P('Instagram ID')] = ['rich_text' => notion_rich_text($row['media'])];
        if ($row['link']) $props[P('Link publicado')] = ['url' => $row['link']];
    }
    try {
        $page = notion_update_page($row['post'], $props);
        if (!isset($page['properties']) || !painel_cache_sync_post($page)) painel_cache_expire('posts_' . $row['brand']);
        painel_pub_set($row, ['notion_ok' => 1]);
    } catch (NotionError $e) {
        painel_log('warn', "publicar: {$row['post']}: Notion não atualizado ({$e->kind}), tenta de novo");
    }
}

function painel_pub_stop(array &$row, array $acc, string $title, string $why): string {
    painel_pub_set($row, ['state' => 'travou', 'erro' => $why, 'notion_ok' => 0]);
    painel_log('warn', "publicar: {$row['post']} travou");
    if ($acc['told'] === 0) painel_pub_push("Travou: $title", $why);   // Instagram down: that push already told Bruno
    painel_pub_notion($row);
    return 'travou';
}

/** This try failed: wait 1, 2, 4 min + a random few seconds, then start from a new container. */
function painel_pub_retry(array &$row, string $why, bool $keep = false): string {
    $tries = (int) $row['tries'] + 1;
    $wait = 60 * min(4, 2 ** ($tries - 1)) - 10 + random_int(0, 20);
    painel_pub_set($row, ['tries' => $tries, 'next_at' => painel_now()->getTimestamp() + $wait, 'erro' => $why]
        + ($keep ? [] : ['state' => 'novo', 'container' => null]));
    return 'tentando';
}

function painel_pub_done(array &$row, array $acc, ?string $media, ?string $link): string {
    if ($media !== null && $link === null) {
        try {
            $link = painel_ig_call($acc, 'GET', PAINEL_IG_VERSION . "/$media", ['fields' => 'permalink'])['permalink'] ?? null;
        } catch (InstagramError) { /* published anyway: only the link is missing */ }
    }
    painel_pub_set($row, ['state' => 'publicado', 'media' => $media, 'link' => https_or_null($link), 'erro' => null, 'notion_ok' => 0]);
    painel_log('info', "publicar: {$row['post']} publicado");
    painel_pub_notion($row);
    return 'publicados';
}

/** The publish call got no clear answer: ask Instagram what happened to that container. Never sends. */
function painel_pub_find_out(array &$row, array &$acc, array $post, int $now): string {
    if ($now < (int) $row['called_at'] + PAINEL_PUB_SETTLE) return 'conferindo';
    try {
        $st = painel_ig_call($acc, 'GET', PAINEL_IG_VERSION . "/{$row['container']}", ['fields' => 'status_code'])['status_code'] ?? '';
        if ($st === 'PUBLISHED') {
            $edge = in_array('IG Story', $post['platforms'], true) ? 'stories' : 'media';
            $list = painel_ig_call($acc, 'GET', PAINEL_IG_VERSION . "/{$acc['user']}/$edge", ['fields' => 'id,permalink,timestamp', 'limit' => 5])['data'] ?? [];
            foreach ($list as $m) {
                if ((int) strtotime((string) ($m['timestamp'] ?? '')) >= (int) $row['called_at'] - 60) return painel_pub_done($row, $acc, (string) $m['id'], $m['permalink'] ?? null);
            }
            return painel_pub_done($row, $acc, null, null);
        }
        if (in_array($st, ['FINISHED', 'ERROR', 'EXPIRED'], true)) {   // it did not go out: free to try again
            painel_sent_forget('publicar:' . $row['post']);
            painel_pub_set($row, $st === 'FINISHED' ? ['state' => 'container'] : ['state' => 'novo', 'container' => null]);
            return 'tentando';
        }
    } catch (InstagramError $e) {
        painel_log('warn', "publicar: {$row['post']}: ainda não sei se saiu");
    }
    if ($now <= (int) $row['due'] + PAINEL_PUB_LATE + 300) return 'conferindo';
    return painel_pub_stop($row, $acc, $post['title'], 'Não sei se saiu: o Instagram não respondeu. Confira no Instagram antes de reagendar.');
}

/** Has the panel ever called publish for this post without knowing the end? */
function painel_pub_in_doubt(array $row): bool {
    return $row['container'] !== null && isset(painel_sent_keys()['publicar:' . $row['post']]);
}

/** @return string what happened (a counter name of the job's answer) */
function painel_pub_step(array $post, array &$acc, int $waiting): string {
    $now = painel_now()->getTimestamp();
    $due = (int) strtotime($post['date']);
    $row = painel_pub_row($post['id']);
    if ($row === null) {
        painel_pub_db()->prepare('INSERT INTO publish (post, brand, due, at) VALUES (?, ?, ?, ?)')->execute([$post['id'], $acc['brand'], $due, painel_db_now()]);
        $row = painel_pub_row($post['id']);
    }
    if ($row['state'] === 'publicado') return 'esperando';   // for good, whatever changes in Notion later
    if ($row['state'] === 'travou') {
        // Bruno put it back (Aprovado / Agendado) after the panel wrote Travou: a fresh start, unless it may have gone out
        if (!(int) $row['notion_ok']) return 'esperando';
        $doubt = painel_pub_in_doubt($row);
        painel_pub_set($row, ['due' => $due, 'tries' => 0, 'next_at' => 0, 'erro' => null]
            + ($doubt ? ['state' => 'publicando'] : ['state' => 'novo', 'container' => null]));
    }
    if ($row['state'] === 'publicando') {
        $r = painel_pub_find_out($row, $acc, $post, $now);
        if ($r !== 'tentando') return $r;
    }
    if ((int) $row['due'] !== $due) painel_pub_set($row, ['due' => $due]);

    // The post as it is in Notion now. Notion down → the copy kept when the file was handed over (≤ 15 min old).
    try {
        $page = notion_request('GET', '/pages/' . $post['id']);
        $live = painel_post_row($page);
        $ig = $page['properties'][P('Instagram ID')]['rich_text'] ?? [];
        if (!empty($page['in_trash']) || $ig || $live['publishedUrl'] !== null || !in_array($live['status'], PAINEL_APPROVED_STATUS, true)
            || $live['date'] !== $post['date']) {
            painel_cache_sync_post($page);
            return 'segurados';
        }
    } catch (NotionError $e) {
        $live = json_decode((string) $row['copy'], true);
        if (!is_array($live) || $live['date'] !== $post['date']) return 'esperando';
    }
    if (!painel_publish_gate($live)['ok']) return 'segurados';   // paused, changed, no approval: other rules tell Bruno
    if ($now > $due + PAINEL_PUB_LATE) {
        return painel_pub_stop($row, $acc, $live['title'], 'Passou mais de 15 min da hora.' . ($row['erro'] ? ' ' . $row['erro'] : '') . ' Escolha um novo horário.');
    }
    if ($now < (int) $row['next_at']) return 'esperando';
    if ($acc['pause_until'] > 0) {
        if ($now < $acc['pause_until']) return 'parados';
        $acc['pause_until'] = $now + PAINEL_PUB_BREAK;   // this post tests the way; the others keep waiting
        painel_ig_db()->prepare('UPDATE ig_accounts SET pause_until = ? WHERE brand = ?')->execute([$acc['pause_until'], $acc['brand']]);
    }

    $hash = sha1((string) json_encode([$live['driveUrl'], $live['caption'], $live['hashtags'], $live['platforms']]));
    $publishing = false;
    try {
        if ($row['state'] === 'container' && $row['hash'] !== $hash) painel_pub_set($row, ['state' => 'novo', 'container' => null]);   // edited meanwhile
        if ($row['state'] === 'novo') {
            $m = painel_ig_media($live);
            if (isset($m['erro'])) {
                return empty($m['tente']) ? painel_pub_stop($row, $acc, $live['title'], $m['erro']) : painel_pub_retry($row, $m['erro']);
            }
            $id = painel_ig_call($acc, 'POST', PAINEL_IG_VERSION . "/{$acc['user']}/media", $m['params'])['id'] ?? null;
            if (!is_string($id) || !ctype_digit($id)) throw new InstagramError('O Instagram respondeu algo inesperado.', 'fora');
            painel_pub_set($row, ['state' => 'container', 'container' => $id, 'hash' => $hash, 'copy' => json_encode($live, JSON_UNESCAPED_UNICODE)]);
        }
        $st = painel_ig_call($acc, 'GET', PAINEL_IG_VERSION . "/{$row['container']}", ['fields' => 'status_code'])['status_code'] ?? '';
        painel_pub_worked($acc);
        if ($st === 'ERROR' || $st === 'EXPIRED') return painel_pub_retry($row, 'O Instagram não conseguiu processar o arquivo.');
        if ($st !== 'FINISHED') return 'preparando';
        if (painel_now()->getTimestamp() < $due) return 'prontos';

        if (!painel_publish_gate($live)['ok']) return 'segurados';   // Pausar, up to the last second
        painel_pub_set($row, ['state' => 'publicando', 'called_at' => painel_now()->getTimestamp()]);
        if (!painel_sent_once('publicar:' . $row['post'])) return 'conferindo';   // already called once: find out first
        $publishing = true;
        $media = painel_ig_call($acc, 'POST', PAINEL_IG_VERSION . "/{$acc['user']}/media_publish", ['creation_id' => $row['container']])['id'] ?? null;
        return painel_pub_done($row, $acc, is_string($media) ? $media : null, null);
    } catch (InstagramError $e) {
        if ($e->kind === 'fora') painel_pub_down($acc, $e->getMessage(), $waiting);
        if ($publishing) {
            if ($e->unknown) return 'conferindo';   // stays "publicando"
            painel_sent_forget('publicar:' . $row['post']);
            painel_pub_set($row, ['state' => 'container']);
        }
        return painel_pub_retry($row, $e->getMessage(), $e->kind === 'fora' && $row['container'] !== null);
    }
}

/** Is this post one the panel publishes, and is it time to look at it? */
function painel_pub_wants(array $p, array $acc, int $now): bool {
    if (!in_array($p['status'], PAINEL_APPROVED_STATUS, true) || $p['publishedUrl'] !== null) return false;
    if ($p['date'] === null || strlen($p['date']) === 10 || (painel_stories($p)['total'] ?? 1) > 1) return false;
    if (!array_intersect(['IG Reel', 'IG Feed', 'IG Story'], $p['platforms'])) return false;
    $due = (int) strtotime($p['date']);
    return $due >= $acc['since'] && $due <= $now + PAINEL_PUB_BEFORE && $due >= $now - PAINEL_PUB_LOOKBACK;
}

/** cron job "publicar". Counts only. */
function painel_job_publish(): array|string {
    $accounts = painel_ig_accounts();
    if (!$accounts) {
        @unlink(painel_data_dir() . '/saude/instagram.json');   // Saúde goes back to "desligado"
        return 'desligado';
    }
    $out = ['publicados' => 0, 'travou' => 0];
    $now = painel_now()->getTimestamp();
    $todo = [];
    foreach (painel_clients()['data'] as $c) {
        if (!$c['active'] || !isset($accounts[$c['id']])) continue;
        foreach (painel_posts($c)['data'] as $p) {
            if (painel_pub_wants($p, $accounts[$c['id']], $now)) $todo[$p['id']] ??= [$p, $c['id']];
        }
    }
    uasort($todo, fn ($a, $b) => strtotime($a[0]['date']) <=> strtotime($b[0]['date']));
    $waiting = array_count_values(array_column($todo, 1));
    foreach ($todo as [$p, $brand]) {
        if (painel_job_time_left() < 7) { $out['adiados'] = ($out['adiados'] ?? 0) + 1; continue; }
        try {
            $r = painel_pub_step($p, $accounts[$brand], $waiting[$brand]);
        } catch (Throwable $e) {   // one post never stops the others
            painel_log('error', "publicar: {$p['id']}: " . get_class($e) . ' @' . basename($e->getFile()) . ':' . $e->getLine());
            $r = 'erros';
        }
        $out[$r] = ($out[$r] ?? 0) + 1;
    }
    // publish calls whose answer was lost, for posts that left the list meanwhile (e.g. Bruno moved them)
    foreach (painel_pub_db()->query("SELECT * FROM publish WHERE state = 'publicando'")->fetchAll(PDO::FETCH_ASSOC) as $row) {
        $copy = json_decode((string) $row['copy'], true);
        if (isset($todo[$row['post']]) || !isset($accounts[$row['brand']]) || !is_array($copy) || painel_job_time_left() < 7) continue;
        $r = painel_pub_find_out($row, $accounts[$row['brand']], $copy, $now);
        $out[$r] = ($out[$r] ?? 0) + 1;
    }
    foreach (painel_pub_db()->query("SELECT * FROM publish WHERE notion_ok = 0 AND state IN ('publicado', 'travou')")->fetchAll(PDO::FETCH_ASSOC) as $row) {
        if (painel_job_time_left() > 4) painel_pub_notion($row);
    }
    painel_ig_check($accounts);
    return $out;
}
