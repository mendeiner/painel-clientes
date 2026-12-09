<?php
// Runtime folder (cache + log) and the log.
// It lives in the private folder next to secrets.json, OUTSIDE the web root
// (server: /home/brunoedita/painel_private/data · local: private/data). Never under public/:
// Vite copies public/ into dist/, so a cache there would be deployed (found in step 1.2).
// The deny-all .htaccess inside it is only a second lock.
// NEVER log tokens, PINs or client data. Only what happened, and timings.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/config.php';

const PAINEL_TZ = 'America/Sao_Paulo';

function painel_data_dir(): string {
    $base = painel_private_dir();
    if ($base === null) {
        http_response_code(500);
        exit("painel: pasta privada não encontrada\n");
    }
    $dir = "$base/data";
    if (!is_dir($dir)) {
        @mkdir($dir, 0775, true);
    }
    if (!is_file("$dir/.htaccess")) {
        @file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n");
    }
    return $dir;
}

function painel_now(): DateTimeImmutable {
    // Test hook, ONLY under PHP's built-in dev server (Phase 3 tests): "now" read from <test private folder>/now.txt.
    if (PHP_SAPI === 'cli-server' && ($t = getenv('PAINEL_TEST_PRIVATE')) && is_file("$t/now.txt")) {
        return new DateTimeImmutable(trim((string) file_get_contents("$t/now.txt")), new DateTimeZone(PAINEL_TZ));
    }
    return new DateTimeImmutable('now', new DateTimeZone(PAINEL_TZ));
}

/** level: info | warn | error */
function painel_log(string $level, string $msg): void {
    $file = painel_data_dir() . '/painel.log';
    if (is_file($file) && filesize($file) > 1_000_000) {
        @rename($file, $file . '.1'); // keep one old file, ~2 MB max in total
    }
    $line = painel_now()->format('Y-m-d\TH:i:sP') . ' ' . strtoupper($level) . ' ' . str_replace("\n", ' ', $msg) . "\n";
    @file_put_contents($file, $line, FILE_APPEND | LOCK_EX);
    if (PHP_SAPI === 'cli' && !empty($GLOBALS['PAINEL_LOG_STDERR'])) {
        fwrite(STDERR, '  [log] ' . $line);
    }
}
