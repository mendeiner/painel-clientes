<?php
// Loads secrets.json from OUTSIDE the web root.
//   Server: /home/brunoedita/painel_private/secrets.json   (api/lib -> 4 levels up = /home/brunoedita)
//   Local:  <project>/private/secrets.json                 (public/api/lib -> 3 levels up = project)
// Never echo this config. Never place secrets.json inside /www.

declare(strict_types=1);

// Library file: refuse to run when opened directly in a browser.
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

/** The private folder OUTSIDE the web root: secrets.json and runtime data (cache, log). */
function painel_private_dir(): ?string {
    // Test hook, ONLY under PHP's built-in dev server (tools/test_write.py points it at a temp folder).
    // Never used on KingHost (Apache / FPM), where PHP_SAPI is not 'cli-server'.
    if (PHP_SAPI === 'cli-server' && ($t = getenv('PAINEL_TEST_PRIVATE')) && is_file("$t/secrets.json")) return $t;
    foreach ([dirname(__DIR__, 4) . '/painel_private', dirname(__DIR__, 3) . '/private'] as $dir) {
        if (is_file("$dir/secrets.json")) return $dir;
    }
    return null;
}

function painel_config(): ?array {
    static $cfg = false;
    if ($cfg !== false) return $cfg;
    $dir = painel_private_dir();
    if ($dir === null) return $cfg = null;
    $data = json_decode((string) file_get_contents("$dir/secrets.json"), true);
    return $cfg = is_array($data) ? $data : null;
}

function painel_json(int $status, array $body): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
