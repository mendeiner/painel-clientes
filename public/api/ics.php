<?php
// GET /painel/api/ics.php?t=<ICS Token> → the login's recordings as iCalendar. Contract: docs/API.md
// No cookie: calendar apps (Apple, Google) fetch this from their own servers. The token is the key.
// Answers are plain text, never JSON: calendar apps show nothing useful from a JSON error.
declare(strict_types=1);
require __DIR__ . '/lib/ics.php';

function ics_text(int $status, string $body, array $headers = []): never {
    http_response_code($status);
    header('Content-Type: text/plain; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    foreach ($headers as $h) header($h);
    echo $body;
    exit;
}

$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method !== 'GET' && $method !== 'HEAD') ics_text(405, "Method not allowed\n", ['Allow: GET, HEAD']);

$t = $_GET['t'] ?? '';
// Unknown token, inactive client, bad format: the SAME 404 (nothing to learn by guessing).
if (!is_string($t) || !preg_match('/^[A-Za-z0-9]{32}$/', $t)) ics_text(404, "Not found\n");

try {
    $login = null;
    foreach (painel_clients()['data'] as $c) {
        // constant-time compare against every client, also when an earlier one matched
        if ($c['icsToken'] !== '' && hash_equals($c['icsToken'], $t) && $c['active']) $login = $c;
    }
    if (!$login) { painel_log('info', 'ics: token desconhecido ou inativo'); ics_text(404, "Not found\n"); }
    $ics = painel_build_ics($login, painel_client_data($login));
} catch (Throwable $e) {
    painel_log('warn', 'ics: ' . get_class($e) . ': ' . $e->getMessage());
    ics_text(503, "Temporarily unavailable\n", ['Retry-After: 300']);
}

http_response_code(200);
header('Content-Type: text/calendar; charset=utf-8');
header('Content-Disposition: inline; filename="brunoedita-gravacoes.ics"');
header('Cache-Control: private, max-age=300');
header('X-Content-Type-Options: nosniff');
painel_log('info', 'ics: ok');
if ($method === 'GET') echo $ics;
