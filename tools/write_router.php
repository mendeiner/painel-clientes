<?php
// TEST ONLY (tools/test_write.py). Never deployed: deploy_ftp.py uploads dist/ only.
// Router for PHP's built-in server: the real endpoints under /painel/api/, with Notion pointed at a
// local fake (PAINEL_TEST_NOTION) and the private folder at a temp dir (PAINEL_TEST_PRIVATE, see config.php),
// plus /painel/api/_probe.php: one full write through lib/write.php (the path every Phase 2 action uses).
declare(strict_types=1);

if (PHP_SAPI !== 'cli-server') { http_response_code(404); exit; }
$GLOBALS['PAINEL_NOTION_BASE'] = getenv('PAINEL_TEST_NOTION') ?: 'http://127.0.0.1:9';
// Phase 3 tests: the fake mail server's own CA, and fake Google / push endpoints.
if ($ca = getenv('PAINEL_TEST_SMTP_CA')) $GLOBALS['PAINEL_TEST_SMTP_CA'] = $ca;

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$api = dirname(__DIR__) . '/public/api';

if ($path === '/painel/api/_probe.php') {
    require $api . '/lib/write.php';
    painel_run(function () {
        $w = painel_write_begin('teste');
        $b = $w['body'];
        $db = ($b['db'] ?? 'Posts') === 'Gravações' ? 'Gravações' : 'Posts';
        $id = is_string($b['id'] ?? null) ? $b['id'] : '';
        $text = painel_valid_text($b['text'] ?? null, 500);
        $link = painel_valid_link($b['link'] ?? null, false);
        painel_owned_page($w, $db, $id);
        $prop = $db === 'Posts' ? 'Comentário do cliente' : 'Pedido do cliente';
        notion_update_page($id, [$prop => ['rich_text' => notion_rich_text($text . ($link ? "\n$link" : ''))]]);
        painel_write_done($w, $id);
        painel_json(200, ['ok' => true]);
    });
    exit;
}
if ($path === '/painel/api/_cache_race.php') {
    // A write that lands WHILE a read is fetching from Notion (the read started first, saves last).
    require $api . '/lib/cache.php';
    $out = [];
    // 1) write without rows (expire) mid-fetch: the pre-write copy is served once but NOT kept
    $r = painel_cache('race_expire', function () { painel_cache_expire('race_expire'); return ['antes']; });
    $out['expire_served'] = $r['data'];
    $out['expire_kept'] = painel_cache_read(painel_cache_file('race_expire'))['data'] ?? null;
    $r = painel_cache('race_expire', fn () => ['depois']);
    $out['expire_next'] = $r['data'];
    // 2) write with rows (patch) mid-fetch: the written row wins, in the answer and in the file
    $r = painel_cache('race_patch', function () {
        painel_cache_patch('race_patch', [['id' => 'a', 'v' => 'escrito']]);
        return [['id' => 'a', 'v' => 'antigo'], ['id' => 'b', 'v' => 'outro']];
    });
    $out['patch_served'] = $r['data'];
    $out['patch_kept'] = painel_cache_read(painel_cache_file('race_patch'))['data'] ?? null;
    // 3) Notion lag: the next fetch still returns the old row → the patch is laid over it again
    $f = painel_cache_file('race_patch');
    $e = painel_cache_read($f); $e['fetchedAt'] = 0; file_put_contents($f, json_encode($e));
    $r = painel_cache('race_patch', fn () => [['id' => 'a', 'v' => 'antigo'], ['id' => 'b', 'v' => 'novo']]);
    $out['lag_served'] = $r['data'];
    header('Content-Type: application/json');
    echo json_encode($out);
    exit;
}
if ($path === '/painel/api/_gate.php') {
    // 6.4: the publish gate as 6.8 will call it, right before publishing: the post read LIVE from Notion, then the gate.
    // ?pause=1 first sets Pausar, ?wait_ms=N waits before reading the gate (Pausar "1 s before publish").
    require $api . '/lib/pipeline.php';
    painel_run(function () {
        $id = (string) ($_GET['id'] ?? '');
        $post = painel_post_row(notion_request('GET', "/pages/$id"));
        if (isset($_GET['wait_ms'])) usleep(max(0, min(3000, (int) $_GET['wait_ms'])) * 1000);
        painel_json(200, painel_publish_gate($post));
    });
    exit;
}
if (preg_match('~^/painel/api/([a-z]+\.php)$~', $path, $m) && is_file("$api/{$m[1]}")) {
    require "$api/{$m[1]}";
    exit;
}
http_response_code(404);
echo 'router: não encontrado';
