<?php
// Step 3.9: Notion tells the panel when a page changes (webhook). The panel then knows Bruno is still editing that page,
// and its cache is re-read. The cron (every minute) sends the alert once the page had no event for PAINEL_SETTLE s:
// ~1–2 min after Bruno stops editing, and never a half-filled recording.
//
// State, all in the private data folder (never client text):
//   data/webhook.json        {"token", "tokenAt", "window", "lastEvent": {at, type}}
//   data/webhook_pages.json  {"<page id>": <unix time of its last event>}   (kept 1 day)
//
// "Settling": an edit in Notion is often several events (title, then date, then address). The push rules skip a post or
// recording that had an event in the last PAINEL_SETTLE seconds (painel_webhook_recent).

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/jobs.php';

const PAINEL_SETTLE = 60;               // seconds without events before a post / recording is announced
const PAINEL_WEBHOOK_WINDOW = 1800;     // tools/notion_webhook.py abrir: 30 min to receive Notion's verification token
const PAINEL_WEBHOOK_PAGES_KEEP = 86400;

/** Seconds of settling. Test hook (PHP's built-in server only): PAINEL_TEST_SETTLE. */
function painel_settle(): int {
    if (PHP_SAPI === 'cli-server' && ($t = getenv('PAINEL_TEST_SETTLE')) !== false && $t !== '') return max(0, (int) $t);
    return PAINEL_SETTLE;
}

/** Reads and changes a JSON file of the data folder under a lock. $fn gets the array and returns it (or null = unchanged). */
function painel_webhook_edit(string $name, ?callable $fn = null): array {
    $fh = fopen(painel_data_dir() . "/$name", 'c+');
    flock($fh, LOCK_EX);
    try {
        $d = json_decode((string) stream_get_contents($fh), true);
        $d = is_array($d) ? $d : [];
        if ($fn !== null && ($new = $fn($d)) !== null) {
            $d = $new;
            ftruncate($fh, 0);
            rewind($fh);
            fwrite($fh, json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
            fflush($fh);
        }
        return $d;
    } finally {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

function painel_webhook_state(): array {
    return painel_webhook_edit('webhook.json');
}

/** Records an event for a page. @return float its time. */
function painel_webhook_touch(string $pageId): float {
    $now = microtime(true);
    painel_webhook_edit('webhook_pages.json', function (array $d) use ($pageId, $now) {
        $d = array_filter($d, fn ($t) => is_numeric($t) && $t > $now - PAINEL_WEBHOOK_PAGES_KEEP);
        $d[$pageId] = $now;
        return $d;
    });
    return $now;
}

/** Page ids with an event in the last painel_settle() seconds: the push rules wait for them. */
function painel_webhook_recent(): array {
    $f = painel_data_dir() . '/webhook_pages.json';
    if (!is_file($f)) return [];
    $d = json_decode((string) file_get_contents($f), true);
    if (!is_array($d)) return [];
    $since = microtime(true) - painel_settle();
    return array_filter($d, fn ($t) => is_numeric($t) && $t > $since);
}
