<?php
// Step 6.9: the results of every piece on each connected Instagram account, and the Desempenho view.
//   Store: its own folder data/metricas/: metricas.sqlite + capas/<media id>.jpg (small covers: Instagram's own links expire
//   and can't be shown on another site). A reading is never overwritten, only added.
//     pecas          one row per piece (post, Reel, carousel, Story), published by the panel or not
//     leituras       one row per reading of a piece; NULL = Instagram didn't give that number (never 0)
//     contas_dia     followers (as counted that day) and the account's views / reach of that day
//     contas_periodo account reach of a whole period: reach can't be added up across days or posts
//     coletas        what each day's run read and missed · estado = where each account's collection stands
//   Cron job "metricas" (every minute; does something only when due, and continues on the next run when time ends):
//     from 05:00: followers + the list of posts, then one reading a day of each post up to 30 days old
//                 (31 to 90 days old: one reading only, so the first run already has something to compare with)
//     every 3 h:  the live Stories (Instagram drops their numbers after 24 h; the last reading stays)
//   Insights refused (error 10): likes, comments and followers are still kept; the panel asks again every hour, and once
//   Instagram says yes the same day's posts are read again with everything.
//   While insights are refused, numbers read by hand in Meta Business Suite come in through <private>/metricas_importar.json
//   (tools/deploy_ftp.py --metricas). They become one more reading: insights = 0 with total_* filled in.
//   Monday, 08:00 to 21:00: ONE push to Bruno with last week's posts per brand (painel_met_monday).
//   The PC worker takes a copy of the store once a week (tasks.php {"action":"metricas"}, painel_met_copy).
//   Publicado → Medido after the 7-day reading, ONLY with "metricas_medido": true in secrets.json.
// Only GET calls to Instagram. Its failures never touch the circuit breaker of "publicar".
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/publicar.php';
require_once __DIR__ . '/logos.php';

const PAINEL_MET_DAYS = 30;            // a post is read daily until this age
const PAINEL_MET_BACK = 90;            // the list goes back this far; an older post is read once (once more when insights start working)
const PAINEL_MET_HOUR = 5;
const PAINEL_MET_STORY_EVERY = 10800;
const PAINEL_MET_WAIT = 900;           // s without calls to an account after a failure
const PAINEL_MET_ASK_AGAIN = 3600;     // s between two tries while insights are refused
const PAINEL_MET_LATE = 3 * 86400;     // Instagram may correct a day's numbers for 48 h
const PAINEL_MET_TIME = 9.0;           // s that must be left to start a call
const PAINEL_MET_MEDIAN_OF = 20;       // "acima do normal": against the median of the latest posts
const PAINEL_MET_MEDIAN_MIN = 5;
const PAINEL_MET_AVG_DAYS = 90;        // the brand's own average: up to this many days before the period
const PAINEL_MET_AVG_MIN = 28;
const PAINEL_MET_MAX_RANGE = 366;
const PAINEL_MET_VALUES = ['views', 'reach', 'likes', 'comments', 'saves', 'shares', 'watch_ms', 'replies', 'total_views', 'total_likes', 'total_comments'];
const PAINEL_MET_NAMES = ['saved' => 'saves', 'ig_reels_avg_watch_time' => 'watch_ms'];   // Instagram's name → ours

function painel_met_dir(string $sub = ''): string {
    $dir = painel_data_dir() . '/metricas' . ($sub === '' ? '' : "/$sub");
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    return $dir;
}

function painel_met_db(): PDO {
    static $db = null;
    if ($db instanceof PDO) return $db;
    $db = new PDO('sqlite:' . painel_met_dir() . '/metricas.sqlite', null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC]);
    $db->exec('PRAGMA busy_timeout = 5000');
    $db->exec("CREATE TABLE IF NOT EXISTS pecas (id TEXT PRIMARY KEY, brand TEXT NOT NULL, tipo TEXT NOT NULL, publicado INTEGER NOT NULL,
        link TEXT, legenda TEXT, post TEXT, capa_url TEXT, capa INTEGER NOT NULL DEFAULT 0, visto TEXT NOT NULL,
        lista_likes INTEGER, lista_comments INTEGER, medido INTEGER NOT NULL DEFAULT 0)");
    $db->exec('CREATE INDEX IF NOT EXISTS pecas_brand ON pecas (brand, publicado)');
    $db->exec('CREATE TABLE IF NOT EXISTS leituras (peca TEXT NOT NULL, lida INTEGER NOT NULL, dia TEXT NOT NULL, insights INTEGER NOT NULL,
        poucos INTEGER NOT NULL DEFAULT 0, ' . implode(' INTEGER, ', PAINEL_MET_VALUES) . ' INTEGER)');
    $db->exec('CREATE INDEX IF NOT EXISTS leituras_peca ON leituras (peca, lida)');
    $db->exec('CREATE TABLE IF NOT EXISTS contas_dia (brand TEXT NOT NULL, dia TEXT NOT NULL, seguidores INTEGER, views INTEGER, reach INTEGER,
        lida INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (brand, dia))');
    $db->exec('CREATE TABLE IF NOT EXISTS contas_periodo (brand TEXT NOT NULL, de TEXT NOT NULL, ate TEXT NOT NULL, reach INTEGER,
        lida INTEGER NOT NULL, PRIMARY KEY (brand, de, ate))');
    $db->exec('CREATE TABLE IF NOT EXISTS coletas (brand TEXT NOT NULL, dia TEXT NOT NULL, tipo TEXT NOT NULL, lidas INTEGER NOT NULL DEFAULT 0,
        faltou INTEGER NOT NULL DEFAULT 0, em INTEGER NOT NULL, PRIMARY KEY (brand, dia, tipo))');
    // insights: -1 = never asked, 0 = refused, 1 = works
    $db->exec("CREATE TABLE IF NOT EXISTS estado (brand TEXT PRIMARY KEY, desde TEXT, insights INTEGER NOT NULL DEFAULT -1, insights_em INTEGER NOT NULL DEFAULT 0,
        espera_ate INTEGER NOT NULL DEFAULT 0, lista_dia TEXT NOT NULL DEFAULT '', stories_em INTEGER NOT NULL DEFAULT 0)");
    return $db;
}

function painel_met_all(string $sql, array $args = []): array {
    $st = painel_met_db()->prepare($sql);
    $st->execute($args);
    return $st->fetchAll();
}

function painel_met_run(string $sql, array $args = []): void {
    painel_met_db()->prepare($sql)->execute($args);
}

function painel_met_state(string $brand): array {
    painel_met_run('INSERT INTO estado (brand) VALUES (?) ON CONFLICT(brand) DO NOTHING', [$brand]);
    return painel_met_all('SELECT * FROM estado WHERE brand = ?', [$brand])[0];
}

/** Changes the state in the store and in $st. */
function painel_met_set(array &$st, array $v): void {
    $cols = implode(', ', array_map(fn ($k) => "$k = ?", array_keys($v)));   // names from this file only
    painel_met_run("UPDATE estado SET $cols WHERE brand = ?", [...array_values($v), $st['brand']]);
    $st = array_merge($st, $v);
}

function painel_met_log(string $brand, string $tipo, int $lidas, int $faltou): void {
    $now = painel_now();
    painel_met_run('INSERT INTO coletas (brand, dia, tipo, lidas, faltou, em) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(brand, dia, tipo)
        DO UPDATE SET lidas = lidas + excluded.lidas, faltou = faltou + excluded.faltou, em = excluded.em',
        [$brand, $now->format('Y-m-d'), $tipo, $lidas, $faltou, $now->getTimestamp()]);
}

// ── reading Instagram ───────────────────────────────────────────────────────────────────────────────────────────
function painel_met_int(mixed $v): ?int {
    return is_int($v) || is_float($v) ? (int) round($v) : null;
}

/** An insights answer → [our name => value]. A number Instagram left out is simply not there. */
function painel_met_values(array $answer): array {
    $out = [];
    foreach ($answer['data'] ?? [] as $m) {
        $v = painel_met_int($m['total_value']['value'] ?? $m['values'][0]['value'] ?? null);
        $name = (string) ($m['name'] ?? '');
        if ($v !== null) $out[PAINEL_MET_NAMES[$name] ?? $name] = $v;
    }
    return $out;
}

/** Error 10 has two meanings: no permission, and (Stories) fewer than 5 viewers. */
function painel_met_no_access(InstagramError $e): bool {
    return $e->getCode() === 10 && stripos($e->getMessage(), 'permission') !== false;
}

/** The numbers of one piece. @return array{v: array, insights: int, poucos: int} @throws InstagramError when Instagram is down */
function painel_met_piece(array $acc, array &$st, array $p): array {
    $now = painel_now()->getTimestamp();
    $none = ['v' => [], 'insights' => 0, 'poucos' => 0];
    if ((int) $st['insights'] === 0 && (int) $st['insights_em'] > $now - PAINEL_MET_ASK_AGAIN) return $none;
    $story = $p['tipo'] === 'story';
    $metrics = $story ? 'views,reach,replies,shares' : 'views,reach,likes,comments,saved,shares' . ($p['tipo'] === 'reel' ? ',ig_reels_avg_watch_time' : '');
    $path = PAINEL_IG_VERSION . "/{$p['id']}/insights";
    try {
        $v = painel_met_values(painel_ig_call($acc, 'GET', $path, ['metric' => $metrics]));
    } catch (InstagramError $e) {
        if ($e->kind !== 'recusado') throw $e;
        if (painel_met_no_access($e)) {
            painel_met_set($st, ['insights' => 0, 'insights_em' => $now]);
            return $none;
        }
        return ['v' => [], 'insights' => 1, 'poucos' => $e->getCode() === 10 ? 1 : 0];
    }
    if ((int) $st['insights'] !== 1) painel_met_set($st, ['insights' => 1, 'insights_em' => $now]);
    try {   // the same numbers with ads (and Facebook) included. Refused → only the organic ones are known
        $v += painel_met_values(painel_ig_call($acc, 'GET', $path, ['metric' => $story ? 'total_views' : 'total_views,total_likes,total_comments']));
    } catch (InstagramError $e) {
        if ($e->kind !== 'recusado') throw $e;
    }
    return ['v' => $v, 'insights' => 1, 'poucos' => 0];
}

function painel_met_save(array $p, array $r, ?int $at = null): void {
    $now = $at === null ? painel_now() : painel_at_sp($at);
    $vals = array_map(fn ($k) => $r['v'][$k] ?? null, PAINEL_MET_VALUES);
    painel_met_run('INSERT INTO leituras (peca, lida, dia, insights, poucos, ' . implode(', ', PAINEL_MET_VALUES) . ') VALUES (?, ?, ?, ?, ?'
        . str_repeat(', ?', count($vals)) . ')', [$p['id'], $now->getTimestamp(), $now->format('Y-m-d'), $r['insights'], $r['poucos'], ...$vals]);
}

/** @param array $m one item of /media or /stories */
function painel_met_keep(string $brand, array $m, bool $story, array $links): ?array {
    $id = (string) ($m['id'] ?? '');
    $at = strtotime((string) ($m['timestamp'] ?? ''));
    if (!ctype_digit($id) || !$at) return null;
    $type = $m['media_type'] ?? '';
    $tipo = $story ? 'story' : (($m['media_product_type'] ?? '') === 'REELS' ? 'reel' : ($type === 'CAROUSEL_ALBUM' ? 'carrossel' : ($type === 'VIDEO' ? 'reel' : 'imagem')));
    $link = https_or_null(is_string($m['permalink'] ?? null) ? $m['permalink'] : null);
    $cover = $m['thumbnail_url'] ?? ($type === 'VIDEO' ? null : ($m['media_url'] ?? null));
    painel_met_run('INSERT INTO pecas (id, brand, tipo, publicado, link, legenda, post, capa_url, visto, lista_likes, lista_comments) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET link = excluded.link, legenda = excluded.legenda, post = COALESCE(excluded.post, post), capa_url = excluded.capa_url,
        visto = excluded.visto, lista_likes = excluded.lista_likes, lista_comments = excluded.lista_comments',
        [$id, $brand, $tipo, $at, $link, mb_substr(trim((string) ($m['caption'] ?? '')), 0, 300), painel_met_link($links, $id, $link)['id'] ?? null,
            is_string($cover) ? $cover : null, painel_now()->format('Y-m-d'), painel_met_int($m['like_count'] ?? null), painel_met_int($m['comments_count'] ?? null)]);
    return ['id' => $id, 'tipo' => $tipo];
}

/** The day's list: followers + every post up to PAINEL_MET_BACK days old. */
function painel_met_list(array $acc, array &$st, array $links): void {
    $now = painel_now();
    $today = $now->format('Y-m-d');
    $me = painel_ig_call($acc, 'GET', PAINEL_IG_VERSION . "/{$acc['user']}", ['fields' => 'followers_count']);
    $from = $now->getTimestamp() - PAINEL_MET_BACK * 86400;
    $q = ['fields' => 'id,caption,media_type,media_product_type,permalink,timestamp,thumbnail_url,media_url,like_count,comments_count', 'limit' => 50];
    $items = [];
    for ($page = 0; $page < 4; $page++) {
        $b = painel_ig_call($acc, 'GET', PAINEL_IG_VERSION . "/{$acc['user']}/media", $q);
        array_push($items, ...($b['data'] ?? []));
        $last = end($items);
        $after = $b['paging']['cursors']['after'] ?? null;
        if (!is_string($after) || !isset($b['paging']['next']) || ($last && strtotime((string) ($last['timestamp'] ?? '')) < $from)) break;
        $q['after'] = $after;
    }
    painel_met_db()->beginTransaction();
    foreach ($items as $m) if (strtotime((string) ($m['timestamp'] ?? '')) >= $from) painel_met_keep($acc['brand'], $m, false, $links);
    painel_met_run('INSERT INTO contas_dia (brand, dia, seguidores) VALUES (?, ?, ?) ON CONFLICT(brand, dia) DO UPDATE SET seguidores = excluded.seguidores',
        [$acc['brand'], $today, painel_met_int($me['followers_count'] ?? null)]);
    painel_met_set($st, ['lista_dia' => $today, 'desde' => $st['desde'] ?? painel_add_days($today, -PAINEL_MET_BACK)]);
    painel_met_db()->commit();
}

/** Posts still without today's reading (with insights on: without today's full reading). */
function painel_met_due(array $st): array {
    return painel_met_all("SELECT * FROM pecas p WHERE brand = ? AND tipo != 'story' AND visto = ? AND NOT EXISTS
        (SELECT 1 FROM leituras l WHERE l.peca = p.id AND (l.dia = p.visto OR p.publicado < ?) AND l.insights >= ?) ORDER BY publicado DESC",
        [$st['brand'], painel_now()->format('Y-m-d'), painel_now()->getTimestamp() - (PAINEL_MET_DAYS + 1) * 86400, max(0, (int) $st['insights'])]);
}

function painel_met_posts(array $acc, array &$st): int {
    $n = $missed = 0;
    $again = (int) $st['insights'] === 0 && (int) $st['insights_em'] <= painel_now()->getTimestamp() - PAINEL_MET_ASK_AGAIN;
    $due = painel_met_due($st);
    if (!$due && $again) {   // everything read without insights: ask once more, with the newest post
        $p = painel_met_all("SELECT * FROM pecas WHERE brand = ? AND tipo != 'story' ORDER BY publicado DESC LIMIT 1", [$st['brand']])[0] ?? null;
        if ($p === null) return 0;
        painel_met_piece($acc, $st, $p);
        $due = painel_met_due($st);   // allowed now → today's posts are due again
    }
    try {
        foreach ($due as $p) {
            if (painel_job_time_left() < PAINEL_MET_TIME) break;
            $r = painel_met_piece($acc, $st, $p);
            $r['v'] += array_filter(['likes' => $p['lista_likes'], 'comments' => $p['lista_comments']], fn ($x) => $x !== null);
            painel_met_save($p, $r);
            $n++;
            if (!isset($r['v']['views'])) $missed++;
        }
    } finally {
        if ($n) painel_met_log($st['brand'], 'posts', $n, $missed);
    }
    return $n;
}

function painel_met_stories(array $acc, array &$st, array $links): int {
    $list = painel_ig_call($acc, 'GET', PAINEL_IG_VERSION . "/{$acc['user']}/stories",
        ['fields' => 'id,media_type,permalink,timestamp,thumbnail_url,media_url', 'limit' => 50])['data'] ?? [];
    $n = $missed = 0;
    $done = true;
    $since = painel_now()->getTimestamp() - PAINEL_MET_STORY_EVERY;
    foreach ($list as $m) {
        $p = painel_met_keep($acc['brand'], $m, true, $links);
        if ($p === null || painel_met_all('SELECT 1 FROM leituras WHERE peca = ? AND lida > ?', [$p['id'], $since])) continue;
        if (painel_job_time_left() < PAINEL_MET_TIME) { $done = false; continue; }
        $r = painel_met_piece($acc, $st, $p);
        if (!$r['insights']) { $missed++; continue; }
        painel_met_save($p, $r);
        $n++;
    }
    if ($done) painel_met_set($st, ['stories_em' => painel_now()->getTimestamp()]);
    if ($n || $missed) painel_met_log($acc['brand'], 'stories', $n, $missed);
    return $n;
}

/** Business Suite numbers → readings. {"lida": unix, "posts": [{"id": media id, …PAINEL_MET_VALUES}]}. Each file goes in once; posts not listed yet wait. */
function painel_met_import(): int {
    $file = painel_private_dir() . '/metricas_importar.json';
    if (!is_file($file)) return 0;
    $in = json_decode((string) file_get_contents($file), true);
    $at = $in['lida'] ?? null;
    $done = painel_met_dir() . '/importado.txt';
    if (!is_int($at) || !is_array($in['posts'] ?? null) || (is_file($done) && trim((string) file_get_contents($done)) === (string) $at)) return 0;
    $n = $wait = 0;
    painel_met_db()->beginTransaction();
    foreach ($in['posts'] as $x) {
        $p = is_string($x['id'] ?? null) ? painel_met_all('SELECT * FROM pecas WHERE id = ?', [$x['id']])[0] ?? null : null;
        if ($p === null) { $wait++; continue; }
        if (painel_met_all('SELECT 1 FROM leituras WHERE peca = ? AND lida = ? AND total_views IS NOT NULL', [$p['id'], $at])) continue;
        $v = ['likes' => $p['lista_likes'], 'comments' => $p['lista_comments']];
        foreach (PAINEL_MET_VALUES as $k) if (is_int($x[$k] ?? null) && $x[$k] >= 0) $v[$k] = $x[$k];
        painel_met_save($p, ['v' => $v, 'insights' => 0, 'poucos' => 0], $at);
        $n++;
    }
    painel_met_db()->commit();
    if (!$wait) file_put_contents($done, (string) $at);
    return $n;
}

/** The account's own numbers. Instagram doesn't say which clock its days follow: asked with São Paulo's midnight. */
function painel_met_account(array $acc, array $st): void {
    $now = painel_now();
    $today = $now->format('Y-m-d');
    if (painel_met_all("SELECT 1 FROM coletas WHERE brand = ? AND dia = ? AND tipo = 'conta_recusada'", [$acc['brand'], $today])) return;
    $at = fn (string $d) => (new DateTimeImmutable($d, new DateTimeZone(PAINEL_TZ)))->getTimestamp();
    $start = $at($today);
    // read again: never read, or read while Instagram could still correct it (once a day)
    $stale = fn (?array $row, string $end) => $row === null || (int) $row['lida'] === 0
        || ((int) $row['lida'] < $start && (int) $row['lida'] < $at($end) + 86400 + PAINEL_MET_LATE);
    $ask = fn (string $metric, string $from, string $to) => painel_met_values(painel_ig_call($acc, 'GET', PAINEL_IG_VERSION . "/{$acc['user']}/insights",
        ['metric' => $metric, 'period' => 'day', 'metric_type' => 'total_value', 'since' => $at($from), 'until' => $at($to) + 86399]));
    try {
        for ($i = 1; $i <= PAINEL_MET_DAYS; $i++) {
            $d = painel_add_days($today, -$i);
            if (!$stale(painel_met_all('SELECT lida FROM contas_dia WHERE brand = ? AND dia = ?', [$acc['brand'], $d])[0] ?? null, $d)) continue;
            if (painel_job_time_left() < PAINEL_MET_TIME) return;
            $v = $ask('views,reach', $d, $d);
            painel_met_run('INSERT INTO contas_dia (brand, dia, views, reach, lida) VALUES (?, ?, ?, ?, ?) ON CONFLICT(brand, dia) DO UPDATE SET
                views = COALESCE(excluded.views, views), reach = COALESCE(excluded.reach, reach), lida = excluded.lida',
                [$acc['brand'], $d, $v['views'] ?? null, $v['reach'] ?? null, $now->getTimestamp()]);
        }
        foreach (['7', '30', 'semana', 'mes', 'mes_passado'] as $tipo) {
            $r = painel_met_range($tipo);
            foreach ([[$r['de'], $r['ate']], [$r['anteriorDe'], $r['anteriorAte']]] as [$de, $ate]) {
                if (!$stale(painel_met_all('SELECT lida FROM contas_periodo WHERE brand = ? AND de = ? AND ate = ?', [$acc['brand'], $de, $ate])[0] ?? null, $ate)) continue;
                if (painel_job_time_left() < PAINEL_MET_TIME) return;
                painel_met_run('INSERT INTO contas_periodo (brand, de, ate, reach, lida) VALUES (?, ?, ?, ?, ?) ON CONFLICT(brand, de, ate) DO UPDATE SET
                    reach = COALESCE(excluded.reach, reach), lida = excluded.lida', [$acc['brand'], $de, $ate, $ask('reach', $de, $ate)['reach'] ?? null, $now->getTimestamp()]);
            }
        }
    } catch (InstagramError $e) {
        if ($e->kind !== 'recusado') throw $e;
        painel_log('warn', 'metricas: o Instagram recusou os números da conta');
        painel_met_log($acc['brand'], 'conta_recusada', 0, 1);   // tried again tomorrow, not every minute
    }
}

// ── covers ──────────────────────────────────────────────────────────────────────────────────────────────────────
function painel_met_cover_ok(string $url): bool {
    if (PHP_SAPI === 'cli-server' && ($t = getenv('PAINEL_TEST_INSTAGRAM')) && str_starts_with($url, "$t/")) return true;   // tools/test_metricas.py
    $u = parse_url($url);
    return ($u['scheme'] ?? '') === 'https' && preg_match('/\.(cdninstagram\.com|fbcdn\.net)\z/', strtolower($u['host'] ?? '')) === 1;
}

/** An image on Instagram's own servers → its small JPEG, or null. */
function painel_met_picture(string $url): ?string {
    if (!painel_met_cover_ok($url)) return null;
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 4, CURLOPT_TIMEOUT => 6,
        CURLOPT_NOPROGRESS => false, CURLOPT_PROGRESSFUNCTION => fn ($c, $total, $got) => $got > 3_000_000 ? 1 : 0]);
    $raw = curl_exec($ch);
    return is_string($raw) && (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE) === 200 ? painel_met_small($raw) : null;
}

/** The account's profile picture = the brand's logo in the panel: asked once a day; a failure keeps the last one. */
function painel_met_logo(array $acc): int {
    painel_met_dir('logos');
    $asked = painel_logo_file($acc['brand'], 'txt');
    if (is_file($asked) && (int) file_get_contents($asked) > painel_now()->getTimestamp() - 86400) return 0;
    painel_file_write($asked, (string) painel_now()->getTimestamp());
    $url = painel_ig_call($acc, 'GET', PAINEL_IG_VERSION . "/{$acc['user']}", ['fields' => 'profile_picture_url'])['profile_picture_url'] ?? null;
    $small = is_string($url) ? painel_met_picture($url) : null;
    if ($small === null) return 0;
    painel_file_write(painel_logo_file($acc['brand']), $small);
    return 1;
}

/** Keeps a small copy of each new piece's image (240 px wide where the server has GD). */
function painel_met_covers(): int {
    $n = 0;
    foreach (painel_met_all('SELECT id, capa_url FROM pecas WHERE capa = 0 AND capa_url IS NOT NULL ORDER BY publicado DESC LIMIT 25') as $p) {
        if (painel_job_time_left() < PAINEL_MET_TIME) break;
        $small = painel_met_picture($p['capa_url']);
        if ($small !== null) painel_file_write(painel_met_dir('capas') . "/{$p['id']}.jpg", $small);
        painel_met_run('UPDATE pecas SET capa = ? WHERE id = ?', [$small === null ? 2 : 1, $p['id']]);
        $n++;
    }
    return $n;
}

function painel_met_small(string $raw): ?string {
    $size = @getimagesizefromstring($raw);
    if (!$size || $size[0] * $size[1] > 25_000_000) return null;
    if (function_exists('imagecreatefromstring') && ($im = @imagecreatefromstring($raw))) {
        $im = imagescale($im, min(240, imagesx($im))) ?: $im;
        ob_start();
        imagejpeg($im, null, 78);
        return (string) ob_get_clean();
    }
    return $size[2] === IMAGETYPE_JPEG && strlen($raw) <= 600_000 ? $raw : null;
}

/** GET view=capa: one saved cover. */
function painel_met_cover(mixed $id): never {
    $file = is_string($id) && preg_match('/^\d{5,30}\z/', $id) ? painel_met_dir('capas') . "/$id.jpg" : '';
    if ($file === '' || !is_file($file)) painel_error('nao_encontrado');
    header('Content-Type: image/jpeg');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=604800');
    header('Content-Length: ' . filesize($file));
    readfile($file);
    exit;
}

// ── the Notion side ─────────────────────────────────────────────────────────────────────────────────────────────
/** The brand's Notion posts by Instagram id (the ones the panel published) and by link. Notion down → none. */
function painel_met_links(string $brand): array {
    $out = ['id' => [], 'link' => []];
    try {
        foreach (painel_clients()['data'] as $c) {
            if ($c['id'] !== $brand) continue;
            $posts = array_column(painel_posts($c)['data'], null, 'id');
            foreach ($posts as $p) if (($k = painel_met_code($p['publishedUrl'])) !== null) $out['link'][$k] = $p;
            $st = painel_pub_db()->prepare('SELECT post, media FROM publish WHERE brand = ? AND media IS NOT NULL');
            $st->execute([$brand]);
            foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) if (isset($posts[$r['post']])) $out['id'][$r['media']] = $posts[$r['post']];
        }
    } catch (NotionError $e) {
        painel_log('warn', "metricas: posts do Notion indisponíveis ({$e->kind})");
    }
    return $out;
}

/** The code in instagram.com/p/<code>/, /reel/<code>/ … */
function painel_met_code(?string $url): ?string {
    return $url !== null && preg_match('~instagram\.com/(?:[^/]+/)?(?:p|reel|reels|tv)/([A-Za-z0-9_-]+)~', $url, $m) ? $m[1] : null;
}

function painel_met_link(array $links, string $id, ?string $link): ?array {
    return $links['id'][$id] ?? $links['link'][painel_met_code($link) ?? ''] ?? null;
}

/** Publicado → Medido, once the full reading at 7 days or more is kept. Off unless Bruno turned it on. */
function painel_met_measured(string $brand): int {
    if ((painel_config()['metricas_medido'] ?? false) !== true) return 0;
    $n = 0;
    foreach (painel_met_all('SELECT id, post FROM pecas p WHERE brand = ? AND medido = 0 AND post IS NOT NULL AND EXISTS (SELECT 1 FROM leituras l
        WHERE l.peca = p.id AND l.views IS NOT NULL AND l.lida >= p.publicado + 604800) LIMIT 5', [$brand]) as $p) {
        if (painel_job_time_left() < PAINEL_MET_TIME) break;
        try {
            if (painel_post_row(notion_request('GET', '/pages/' . $p['post']))['status'] === 'Publicado') {
                $page = notion_update_page($p['post'], [P('Status') => ['select' => ['name' => 'Medido']]]);
                if (!isset($page['properties']) || !painel_cache_sync_post($page)) painel_cache_expire('posts_' . $brand);
                $n++;
            }
            painel_met_run('UPDATE pecas SET medido = 1 WHERE id = ?', [$p['id']]);
        } catch (NotionError $e) {
            painel_log('warn', "metricas: Medido não gravado ({$e->kind}), tenta de novo");
            break;
        }
    }
    return $n;
}

// ── the cron job ────────────────────────────────────────────────────────────────────────────────────────────────
function painel_job_metrics(): array {
    $accounts = painel_ig_accounts();
    if (!$accounts) return ['desligado' => true];
    $now = painel_now();
    $out = ['posts' => 0, 'stories' => 0, 'capas' => 0, 'medidos' => 0, 'esperando' => 0];
    foreach ($accounts as $brand => $acc) {
        if (painel_job_time_left() < PAINEL_MET_TIME) break;
        $st = painel_met_state($brand);
        if ((int) $st['espera_ate'] > $now->getTimestamp()) { $out['esperando']++; continue; }
        $list = (int) $now->format('G') >= PAINEL_MET_HOUR && $st['lista_dia'] !== $now->format('Y-m-d');
        $stories = (int) $st['stories_em'] <= $now->getTimestamp() - PAINEL_MET_STORY_EVERY;
        try {
            $links = $list || $stories ? painel_met_links($brand) : [];
            if ($stories) $out['stories'] += painel_met_stories($acc, $st, $links);   // first: these numbers can be lost
            if ($list && painel_job_time_left() >= PAINEL_MET_TIME) painel_met_list($acc, $st, $links);
            if ($st['lista_dia'] === $now->format('Y-m-d')) {
                $out['posts'] += painel_met_posts($acc, $st);
                if ((int) $st['insights'] === 1) painel_met_account($acc, $st);
            }
            $out['medidos'] += painel_met_measured($brand);
            if (painel_job_time_left() >= PAINEL_MET_TIME) $out['logos'] = ($out['logos'] ?? 0) + painel_met_logo($acc);
        } catch (InstagramError $e) {   // down, too many calls or token refused: leave this account alone for a while
            painel_met_set($st, ['espera_ate' => $now->getTimestamp() + PAINEL_MET_WAIT]);
            $out['esperando']++;
        }
    }
    if ($n = painel_met_import()) $out['importados'] = $n;
    if ($n = painel_met_monday($accounts, $now)) $out['segunda'] = $n;
    $out['capas'] = painel_met_covers();
    return $out;
}

// ── Monday's push and the PC's copy ─────────────────────────────────────────────────────────────────────────────
/** One brand's line: "Marca: 3 posts, 1.234 views". Views only when every post has them; else likes + comments. */
function painel_met_line(string $name, array $posts): string {
    if (!$posts) return "$name: nenhum post";
    $fmt = fn (int $n) => number_format($n, 0, ',', '.');
    $views = array_column(array_map(fn ($p) => painel_met_numbers($p, 'todos'), $posts), 'views');
    if (!in_array(null, $views, true)) $what = $fmt(array_sum($views)) . ' views';
    else {
        $known = array_filter($posts, fn ($p) => $p['likes'] !== null || $p['comments'] !== null);
        $what = $known ? $fmt(array_sum(array_column($known, 'likes')) + array_sum(array_column($known, 'comments'))) . ' curtidas e comentários' : 'ainda sem números';
    }
    return "$name: " . count($posts) . (count($posts) === 1 ? ' post, ' : ' posts, ') . $what;
}

/** Monday from 08:00: last week in one push to Bruno, once. Waits for the day's list until noon. @return int phones reached */
function painel_met_monday(array $accounts, DateTimeImmutable $now): int {
    $hour = (int) $now->format('G');
    if ($now->format('N') !== '1' || $hour < 8 || $hour >= 21 || painel_job_time_left() < PAINEL_MET_TIME) return 0;
    require_once __DIR__ . '/admin.php';
    require_once __DIR__ . '/webpush.php';
    $key = 'metricas-semana:' . $now->format('Y-m-d');
    if (painel_admin() === null || painel_vapid() === null || !painel_push_subs(PAINEL_ADMIN_ID) || isset(painel_sent_keys()[$key])) return 0;
    $r = painel_met_range('semana');
    $lines = [];
    foreach (array_keys($accounts) as $brand) {
        if ($hour < 12 && painel_met_state($brand)['lista_dia'] !== $now->format('Y-m-d')) return 0;
        $lines[] = painel_met_line(painel_client_name($brand) ?: 'Marca', painel_met_pieces($brand, $r['de'], $r['ate'], false));
    }
    if (!painel_sent_once($key)) return 0;
    $d = fn (string $day) => substr($day, 8, 2) . '/' . substr($day, 5, 2);
    $res = painel_push_to_login(PAINEL_ADMIN_ID, ['title' => 'Semana de ' . $d($r['de']) . ' a ' . $d($r['ate']), 'body' => implode("\n", $lines),
        'url' => '/painel/admin/desempenho?periodo=semana', 'tag' => 'metricas-semana']);
    if ($res['sent'] === 0 && $res['failed'] > 0) painel_sent_forget($key);   // try again on the next run
    return $res['sent'];
}

/** The whole store as bytes, read while nobody can write to it. null = nothing collected yet. */
function painel_met_copy(): ?string {
    $file = painel_met_dir() . '/metricas.sqlite';
    if (!is_file($file)) return null;
    $db = painel_met_db();
    $db->exec('BEGIN IMMEDIATE');
    try {
        $raw = file_get_contents($file);
    } finally {
        $db->exec('ROLLBACK');
    }
    return $raw === false ? null : $raw;
}

// ── the Desempenho view ─────────────────────────────────────────────────────────────────────────────────────────
/**
 * A period and the one it is compared with. "Últimos N dias" = N whole days, up to yesterday.
 * @return array{tipo: string, de: string, ate: string, anteriorDe: string, anteriorAte: string}|null
 */
function painel_met_range(string $tipo, ?string $de = null, ?string $ate = null): ?array {
    $today = painel_today();
    $yesterday = painel_add_days($today, -1);
    $month = substr($today, 0, 7) . '-01';
    $prev = null;
    if (in_array($tipo, ['7', '30', '90'], true)) {
        [$de, $ate] = [painel_add_days($today, -(int) $tipo), $yesterday];
    } elseif ($tipo === 'semana') {   // the last whole Monday–Sunday week
        $ate = painel_add_days(painel_monday_of($today), -1);
        $de = painel_add_days($ate, -6);
    } elseif ($tipo === 'mes') {
        [$de, $ate] = [$month, max($month, $yesterday)];
    } elseif ($tipo === 'mes_passado') {
        $ate = painel_add_days($month, -1);
        $de = substr($ate, 0, 7) . '-01';
        $before = painel_add_days($de, -1);
        $prev = [substr($before, 0, 7) . '-01', $before];
    } elseif ($tipo === 'livre') {
        foreach ([$de, $ate] as $d) {
            if ($d === null || !preg_match('/^(\d{4})-(\d{2})-(\d{2})\z/', $d, $m) || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])) return null;
        }
        if ($de > $ate || $ate > $today || painel_met_days($de, $ate) > PAINEL_MET_MAX_RANGE) return null;
    } else {
        return null;
    }
    $prev ??= [painel_add_days($de, -painel_met_days($de, $ate)), painel_add_days($de, -1)];
    return ['tipo' => $tipo, 'de' => $de, 'ate' => $ate, 'anteriorDe' => $prev[0], 'anteriorAte' => $prev[1]];
}

function painel_met_days(string $de, string $ate): int {
    return (int) (new DateTimeImmutable($de, new DateTimeZone('UTC')))->diff(new DateTimeImmutable($ate, new DateTimeZone('UTC')))->days + 1;
}

/** One stored piece with its last reading → the numbers of the chosen scope. todos = with ads (and Facebook). */
function painel_met_numbers(array $r, string $escopo): array {
    $n = fn (string $k) => $r[$k] === null ? null : (int) $r[$k];
    $out = [];
    foreach (['views', 'likes', 'comments'] as $k) {
        [$org, $all] = [$n($k), $n("total_$k")];
        $out[$k] = match ($escopo) {
            'organico' => $org,
            'anuncios' => $org === null || $all === null ? null : max(0, $all - $org),
            default => $all ?? $org,
        };
    }
    foreach (['reach', 'shares', 'saves', 'replies'] as $k) $out[$k] = $escopo === 'anuncios' ? null : $n($k);
    $parts = array_filter([$out['likes'], $out['comments'], $out['shares'], $out['saves']], fn ($x) => $x !== null);
    $out['interacoes'] = $parts ? array_sum($parts) : null;
    $out['engajamento'] = $out['views'] && $out['interacoes'] !== null ? round($out['interacoes'] / $out['views'] * 100, 2) : null;
    return $out;
}

/** Adds up a list of numbers. Engagement counts only the posts that have views. */
function painel_met_sum(array $list): array {
    $out = ['posts' => count($list)];
    foreach (['views', 'likes', 'comments', 'shares', 'saves', 'interacoes'] as $k) {
        $v = array_filter(array_column($list, $k), fn ($x) => $x !== null);
        $out[$k] = $v ? array_sum($v) : null;
    }
    $with = array_filter($list, fn ($x) => $x['engajamento'] !== null);
    $views = array_sum(array_column($with, 'views'));
    $out['engajamento'] = $views > 0 ? round(array_sum(array_column($with, 'interacoes')) / $views * 100, 2) : null;
    return $out;
}

/** Every piece published in [de, ate], each with its last useful reading. */
function painel_met_pieces(string $brand, string $de, string $ate, bool $stories): array {
    $at = fn (string $d) => (new DateTimeImmutable($d, new DateTimeZone(PAINEL_TZ)))->getTimestamp();
    return painel_met_all("SELECT p.*, l.* FROM pecas p LEFT JOIN leituras l ON l.rowid = (SELECT rowid FROM leituras WHERE peca = p.id
        ORDER BY COALESCE(views, total_views) IS NOT NULL DESC, lida DESC LIMIT 1) WHERE brand = ? AND publicado >= ? AND publicado < ? AND tipo " . ($stories ? '=' : '!=') . " 'story' ORDER BY publicado DESC",
        [$brand, $at($de), $at(painel_add_days($ate, 1))]);
}

function painel_met_median(array $v): ?float {
    if (count($v) < PAINEL_MET_MEDIAN_MIN) return null;
    sort($v);
    $m = intdiv(count($v), 2);
    return count($v) % 2 ? (float) $v[$m] : ($v[$m - 1] + $v[$m]) / 2;
}

/** Followers at the end of the period and the change since its start (or since the first day known). */
function painel_met_followers(string $brand, string $de, string $ate): array {
    $rows = painel_met_all('SELECT dia, seguidores FROM contas_dia WHERE brand = ? AND seguidores IS NOT NULL ORDER BY dia', [$brand]);
    $end = $start = null;
    foreach ($rows as $r) {
        if ($r['dia'] <= $de || $start === null) $start = $r;
        if ($r['dia'] <= painel_add_days($ate, 1)) $end = $r;   // counted in the morning = the end of the day before
    }
    $known = $end !== null && $start['dia'] < $end['dia'];
    return ['seguidores' => $end === null ? null : (int) $end['seguidores'], 'seguidoresDelta' => $known ? (int) $end['seguidores'] - (int) $start['seguidores'] : null,
        'seguidoresDesde' => $known ? $start['dia'] : null];
}

function painel_met_reach(string $brand, string $de, string $ate, string $escopo): ?int {
    if ($escopo === 'anuncios') return null;
    $v = painel_met_all('SELECT reach FROM contas_periodo WHERE brand = ? AND de = ? AND ate = ?', [$brand, $de, $ate])[0]['reach'] ?? null;
    return $v === null ? null : (int) $v;
}

function painel_met_brand(array $b, array $r, string $escopo): array {
    $brand = $b['key'];
    $st = painel_met_state($brand);
    $links = painel_met_links($brand);
    require_once __DIR__ . '/plano.php';
    $planned = painel_plano_sent();   // 6.11: a piece planned as a meme is one, whatever its title
    $sum = fn (string $de, string $ate) => painel_met_sum(array_map(fn ($p) => painel_met_numbers($p, $escopo), painel_met_pieces($brand, $de, $ate, false)));

    $latest = painel_met_all("SELECT p.*, l.* FROM pecas p JOIN leituras l ON l.rowid = (SELECT rowid FROM leituras WHERE peca = p.id AND COALESCE(views, total_views) IS NOT NULL ORDER BY lida DESC LIMIT 1)
        WHERE brand = ? AND tipo != 'story' ORDER BY publicado DESC LIMIT " . PAINEL_MET_MEDIAN_OF, [$brand]);
    $median = painel_met_median(array_values(array_filter(array_map(fn ($p) => painel_met_numbers($p, $escopo)['views'], $latest), fn ($v) => $v !== null)));

    $posts = $byDay = $byType = [];
    foreach (painel_met_pieces($brand, $r['de'], $r['ate'], false) as $p) {
        $n = painel_met_numbers($p, $escopo);
        $notion = painel_met_link($links, $p['id'], $p['link']);
        $title = $notion['title'] ?? trim((string) strtok((string) $p['legenda'], "\n"));
        $tipo = $notion && (($planned[$notion['id']] ?? null) === 'meme' || preg_match('/\bmeme\b/iu', $notion['title'])) ? 'meme' : $p['tipo'];
        $at = painel_at_sp((int) $p['publicado']);
        $posts[] = ['id' => $p['id'], 'title' => $title === '' ? 'Sem legenda' : mb_substr($title, 0, 120), 'tipo' => $tipo, 'publicado' => $at->format('Y-m-d\TH:i:sP'),
            'link' => $p['link'], 'capa' => (int) $p['capa'] === 1, 'watchMs' => $p['watch_ms'] === null ? null : (int) $p['watch_ms'],
            'acima' => $median && $n['views'] !== null ? round($n['views'] / $median, 1) : null] + array_diff_key($n, ['replies' => 1]);
        $byDay[$at->format('Y-m-d')][] = $n;
        $byType[$tipo][] = $n;
    }

    $accountDays = array_column(painel_met_all('SELECT * FROM contas_dia WHERE brand = ? AND dia >= ? AND dia <= ?', [$brand, $r['de'], painel_add_days($r['ate'], 1)]), null, 'dia');
    $days = [];
    for ($d = $r['de']; $d <= $r['ate']; $d = painel_add_days($d, 1)) {
        $views = $accountDays[$d]['views'] ?? null;
        $followers = $accountDays[painel_add_days($d, 1)]['seguidores'] ?? null;   // counted the next morning = the end of this day
        $s = painel_met_sum($byDay[$d] ?? []);
        $days[] = ['dia' => $d, 'views' => $views === null ? null : (int) $views, 'seguidores' => $followers === null ? null : (int) $followers,
            'posts' => $s['posts'], 'interacoes' => $s['interacoes']];
    }

    $types = [];
    foreach (['reel', 'meme', 'carrossel', 'imagem'] as $t) if (isset($byType[$t])) $types[] = ['tipo' => $t] + painel_met_sum($byType[$t]);

    $stories = array_map(fn ($p) => painel_met_numbers($p, $escopo) + ['poucos' => (int) $p['poucos']], painel_met_pieces($brand, $r['de'], $r['ate'], true));
    $total = fn (string $k) => ($v = array_filter(array_column($stories, $k), fn ($x) => $x !== null)) ? array_sum($v) : null;

    $since = $st['desde'];   // before this day the panel has nothing: no comparison, instead of a false one
    $before = $since !== null && $r['anteriorDe'] >= $since;
    $avg = null;
    if ($since !== null) {
        $from = max($since, painel_add_days($r['de'], -PAINEL_MET_AVG_DAYS));
        $n = $from < $r['de'] ? painel_met_days($from, $r['de']) - 1 : 0;
        if ($n >= PAINEL_MET_AVG_MIN) {
            $avg = $sum($from, painel_add_days($r['de'], -1));
            $len = painel_met_days($r['de'], $r['ate']);
            foreach ($avg as $k => $v) if ($k !== 'engajamento' && $v !== null) $avg[$k] = (int) round($v / $n * $len);
        }
    }
    $last = painel_met_all('SELECT MAX(em) AS em FROM coletas WHERE brand = ?', [$brand])[0]['em'];
    $manual = (int) $st['insights'] === 1 ? null : painel_met_all('SELECT MAX(l.lida) AS em FROM leituras l JOIN pecas p ON p.id = l.peca
        WHERE p.brand = ? AND l.insights = 0 AND l.total_views IS NOT NULL', [$brand])[0]['em'];
    return $b + ['conectada' => true, 'acesso' => ['-1' => 'aguardando', '0' => 'recusado', '1' => 'ok'][(string) $st['insights']], 'desde' => $since,
        'atualizadoEm' => $last === null ? null : painel_at_sp((int) $last)->format('Y-m-d\TH:i:sP'),
        'manualEm' => $manual === null ? null : painel_at_sp((int) $manual)->format('Y-m-d\TH:i:sP'),
        'totais' => painel_met_sum($posts) + painel_met_followers($brand, $r['de'], $r['ate']) + ['reach' => painel_met_reach($brand, $r['de'], $r['ate'], $escopo)],
        'anterior' => $before ? $sum($r['anteriorDe'], $r['anteriorAte']) + ['reach' => painel_met_reach($brand, $r['anteriorDe'], $r['anteriorAte'], $escopo)] : null,
        'media' => $avg, 'dias' => $days, 'tipos' => $types, 'posts' => $posts,
        'stories' => ['total' => count($stories), 'lidos' => count(array_filter($stories, fn ($s) => $s['views'] !== null)),
            'poucos' => array_sum(array_column($stories, 'poucos')), 'views' => $total('views'), 'replies' => $total('replies'), 'shares' => $total('shares')]];
}

function painel_at_sp(int $ts): DateTimeImmutable {
    return (new DateTimeImmutable("@$ts"))->setTimezone(new DateTimeZone(PAINEL_TZ));
}

/** GET view=desempenho&periodo=…&escopo=… @param list<array{key: string, name: string, color: string}> $brands the active ones */
function painel_met_view(array $brands, array $q): array {
    $s = fn (string $k, ?string $default = null) => isset($q[$k]) ? (is_string($q[$k]) ? $q[$k] : '') : $default;
    $escopo = $s('escopo', 'todos');
    $r = painel_met_range($s('periodo', '30'), $s('de'), $s('ate'));
    if ($r === null || !in_array($escopo, ['todos', 'organico', 'anuncios'], true)) painel_error('parametro_invalido');
    $on = painel_ig_accounts();
    $empty = ['conectada' => false, 'acesso' => 'aguardando', 'desde' => null, 'atualizadoEm' => null, 'manualEm' => null, 'totais' => null, 'anterior' => null, 'media' => null,
        'dias' => [], 'tipos' => [], 'posts' => [], 'stories' => null];
    return ['periodo' => $r, 'escopo' => $escopo,
        'marcas' => array_map(fn ($b) => isset($on[$b['key']]) ? painel_met_brand($b, $r, $escopo) : $b + $empty, $brands)];
}
