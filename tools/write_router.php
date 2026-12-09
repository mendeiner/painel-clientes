<?php
// TEST ONLY (tools/test_write.py). Never deployed: deploy_ftp.py uploads dist/ only.
// Router for PHP's built-in server: the real endpoints under /painel/api/, with Notion pointed at a
// local fake (PAINEL_TEST_NOTION) and the private folder at a temp dir (PAINEL_TEST_PRIVATE, see config.php),
// plus /painel/api/_probe.php: one full write through lib/write.php (the path every Phase 2 action uses).
declare(strict_types=1);

if (PHP_SAPI !== 'cli-server') { http_response_code(404); exit; }
$GLOBALS['PAINEL_NOTION_BASE'] = getenv('PAINEL_TEST_NOTION') ?: 'http://127.0.0.1:9';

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
if (preg_match('~^/painel/api/([a-z]+\.php)$~', $path, $m) && is_file("$api/{$m[1]}")) {
    require "$api/{$m[1]}";
    exit;
}
http_response_code(404);
echo 'router: não encontrado';
