<?php
// Step 3.9: https://brunoedita.com.br/painel/api/webhook.php
//
// POST from Notion (webhook subscription of the panel's integration):
//   {"verification_token": "…"}  only while a setup window is open (tools/notion_webhook.py abrir, 30 min): stored in
//                                 data/webhook.json; Bruno pastes it into Notion ("Verify"). Outside the window: 404.
//   an event                      header X-Notion-Signature = "sha256=" + HMAC-SHA256(raw body, token), else 404.
//                                 page.* → the page's event time is recorded, every cache entry is marked to be read
//                                 again, Notion gets 200 at once, and after the settle wait the push rules + Google
//                                 Calendar run (lib/webhook.php). Other events → 200, ignored.
// GET with header X-Cron-Key (the cron key; for tools/notion_webhook.py), without it: 404.
//   ?acao=estado  {"configurado", "janelaAberta", "ultimoEvento", "ultimaRodada"}  (never the token)
//   ?acao=abrir   opens the 30-min window for the verification token
//   ?acao=token   {"token": …} so the tool can copy it to Bruno's clipboard
// Replies never hold client data.
declare(strict_types=1);
require __DIR__ . '/lib/webhook.php';

function painel_webhook_not_found(): never {
    http_response_code(404);
    header('Cache-Control: no-store');
    exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
// Test hook (PHP's built-in server only): it can't answer and keep working, so the test calls the "after" step itself.
$deferTest = PHP_SAPI === 'cli-server' && getenv('PAINEL_TEST_WEBHOOK_DEFER') === '1';

if ($method === 'GET') {
    $key = (string) (painel_config()['cron_key'] ?? '');
    if (strlen($key) < 32 || !hash_equals($key, (string) ($_SERVER['HTTP_X_CRON_KEY'] ?? ''))) painel_webhook_not_found();
    $acao = (string) ($_GET['acao'] ?? 'estado');
    if ($acao === 'abrir') {
        $s = painel_webhook_edit('webhook.json', function (array $s) { $s['window'] = time() + PAINEL_WEBHOOK_WINDOW; return $s; });
        painel_json(200, ['ok' => true, 'abertaAte' => date('c', $s['window'])]);
    }
    $s = painel_webhook_state();
    if ($acao === 'token') painel_json(200, ['token' => $s['token'] ?? null]);
    if ($acao === 'estado') painel_json(200, [
        'configurado' => !empty($s['token']), 'janelaAberta' => ($s['window'] ?? 0) > time(),
        'ultimoEvento' => $s['lastEvent'] ?? null, 'ultimaRodada' => $s['lastRun'] ?? null,
    ]);
    if ($acao === 'depois' && $deferTest) {
        painel_json(200, ['resultado' => painel_webhook_after((string) ($_GET['id'] ?? ''), (float) ($_GET['evento'] ?? 0))]);
    }
    painel_webhook_not_found();
}
if ($method !== 'POST') painel_webhook_not_found();

$raw = (string) file_get_contents('php://input');
if ($raw === '' || strlen($raw) > 65536) painel_webhook_not_found();
$body = json_decode($raw, true);
if (!is_array($body)) painel_webhook_not_found();

// 1. Verification: Notion sends the token once when the subscription is created (or "Resend token").
if (isset($body['verification_token']) && !isset($body['type'])) {
    $token = $body['verification_token'];
    $state = painel_webhook_state();
    if (($state['window'] ?? 0) < time() || !is_string($token) || !preg_match('/^[A-Za-z0-9_\-]{16,300}$/', $token)) {
        painel_webhook_not_found();
    }
    painel_webhook_edit('webhook.json', function (array $s) use ($token) {
        $s['token'] = $token;
        $s['tokenAt'] = painel_now()->format('Y-m-d\TH:i:sP');
        $s['window'] = 0;   // one token per window
        return $s;
    });
    painel_log('info', 'webhook: token de verificação do Notion recebido');
    painel_json(200, ['ok' => true]);
}

// 2. An event: only with a valid signature.
$token = (string) (painel_webhook_state()['token'] ?? '');
$sig = (string) ($_SERVER['HTTP_X_NOTION_SIGNATURE'] ?? '');
if ($token === '' || !hash_equals('sha256=' . hash_hmac('sha256', $raw, $token), $sig)) painel_webhook_not_found();

$type = is_string($body['type'] ?? null) ? $body['type'] : '';
$entityId = $body['entity']['id'] ?? null;
if (!str_starts_with($type, 'page.') || !is_string($entityId) || !preg_match('/^[0-9a-f]{32}$/', $id = painel_id($entityId))) {
    painel_json(200, ['ok' => true, 'ignorado' => true]);
}
$mine = painel_webhook_touch($id);
painel_cache_expire_all();   // the panel shows the change on its next read, even before the alerts go out
painel_webhook_edit('webhook.json', function (array $s) use ($type) {
    $s['lastEvent'] = ['at' => painel_now()->format('Y-m-d\TH:i:sP'), 'type' => $type];
    return $s;
});

if (!$deferTest) {
    register_shutdown_function(function () use ($id, $mine) {
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();   // Notion already has its 200
        elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
        ignore_user_abort(true);
        @set_time_limit(painel_settle() + 60);
        sleep(painel_settle() + 5);
        try {
            painel_webhook_after($id, $mine);
        } catch (Throwable $e) {
            painel_log('error', 'webhook depois: ' . get_class($e) . ': ' . $e->getMessage());
        }
    });
}
painel_json(200, ['ok' => true, 'evento' => $mine]);
