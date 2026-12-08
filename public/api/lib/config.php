<?php
// Loads secrets.json from OUTSIDE the web root.
//   Server: /home/brunoedita/painel_private/secrets.json   (api/lib -> 4 levels up = /home/brunoedita)
//   Local:  <project>/private/secrets.json                 (public/api/lib -> 3 levels up = project)
// Never echo this config. Never place secrets.json inside /www.

declare(strict_types=1);

// Library file: refuse to run when opened directly in a browser.
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

function painel_config(): ?array {
    static $cfg = false;
    if ($cfg !== false) return $cfg;
    $candidates = [
        dirname(__DIR__, 4) . '/painel_private/secrets.json',
        dirname(__DIR__, 3) . '/private/secrets.json',
    ];
    foreach ($candidates as $path) {
        if (is_file($path)) {
            $data = json_decode((string) file_get_contents($path), true);
            return $cfg = is_array($data) ? $data : null;
        }
    }
    return $cfg = null;
}

function painel_json(int $status, array $body): never {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
