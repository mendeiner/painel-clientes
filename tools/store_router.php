<?php
// Test router for tools/test_store.py (step 2.7). Runs ONLY under PHP's built-in server with PAINEL_TEST_PRIVATE set
// to a temp folder (fake secrets). Never deployed: tools/ is not part of dist/.
//   GET /?a=once&k=<key>      painel_sent_once        → {"r": true|false}
//   GET /?a=keys              painel_sent_keys        → {"r": {...}}
//   GET /?a=event&k=<id>      painel_events_edit adds an event → {"r": n events}
//   GET /?a=cache             painel_cache_read of cache/x.json → {"r": null|{...}}
//   GET /?a=cachew            painel_cache_locked writes cache/x.json → {"r": {...}}
//   GET /?a=push              painel_push_subs of login 'ab' → {"r": [...]}
//   GET /?a=failwrite         painel_file_write into a folder that doesn't exist → {"r": "erro: ..."}
// A damaged critical file ends in PainelDadoDanificado → HTTP 500 {"erro": class}.
declare(strict_types=1);

if (PHP_SAPI !== 'cli-server' || !getenv('PAINEL_TEST_PRIVATE')) { http_response_code(404); exit; }

require __DIR__ . '/../public/api/lib/jobs.php';
require_once __DIR__ . '/../public/api/lib/avisos.php';
require_once __DIR__ . '/../public/api/lib/webpush.php';

header('Content-Type: application/json');
$a = $_GET['a'] ?? '';
$k = (string) ($_GET['k'] ?? '');
try {
$r = match ($a) {
    'once' => painel_sent_once($k),
    'keys' => painel_sent_keys(),
    'event' => painel_events_edit(function (array &$log) use ($k) {
        $log['events'][] = ['t' => painel_now()->getTimestamp(), 'k' => $k];
        return count($log['events']);
    }),
    'cache' => painel_cache_read(painel_data_dir() . '/cache/x.json'),
    'cachew' => painel_cache_locked(painel_data_dir() . '/cache/x.json', fn ($cur) => ['fetchedAt' => time(), 'data' => [1, 2]]),
    'push' => painel_push_subs('ab'),
    'failwrite' => (function () {
        try { painel_file_write(painel_data_dir() . '/nao-existe/x.json', '{}'); return 'gravou'; }
        catch (Throwable $e) { return 'erro: ' . $e->getMessage(); }
    })(),
    default => 'acao?',
};
} catch (Throwable $e) {
    // KingHost answers 500 to an uncaught error; the built-in server doesn't, so do it here.
    http_response_code(500);
    echo json_encode(['erro' => get_class($e)]);
    exit;
}
echo json_encode(['r' => $r]);
