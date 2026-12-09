<?php
// Step 3.9: Notion tells the panel when a page changes (webhook), so alerts go out ~1 min after Bruno stops editing
// instead of waiting for the next cron-job.org visit. cron (every 5 min) stays as the backup and for the timed alerts.
//
// State, all in the private data folder (never client text):
//   data/webhook.json        {"token", "tokenAt", "window", "lastEvent": {at, type}, "lastRun": {at, result}}
//   data/webhook_pages.json  {"<page id>": <unix time of its last event>}   (kept 1 day)
//
// "Settling": an edit in Notion is often several events (title, then date, then address). The push rules skip a post or
// recording that had an event in the last PAINEL_SETTLE seconds (painel_webhook_recent), and each event, after
// answering Notion, waits PAINEL_SETTLE + 5 s and then runs the jobs, unless a newer event for the same page arrived
// meanwhile (that one runs them later). If the host cuts the wait short, cron sends it on its next visit.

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

/** Records an event for a page. @return float its time (to know later whether a newer event came). */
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

/** After the wait: run the jobs unless a newer event for the page came (its own wait will run them). */
function painel_webhook_after(string $pageId, float $mine): string {
    $last = painel_webhook_edit('webhook_pages.json')[$pageId] ?? 0;
    if ($last > $mine) return 'substituido';
    return painel_webhook_run();
}

/** The cron jobs that react to Notion edits: push rules and Google Calendar. Shares cron.php's lock. */
function painel_webhook_run(): string {
    $lock = fopen(painel_data_dir() . '/cron.lock', 'c');
    $got = false;
    for ($i = 0; $lock && $i < 25 && !($got = flock($lock, LOCK_EX | LOCK_NB)); $i++) sleep(1);   // a cron run is < 20 s
    if (!$got) {
        painel_log('warn', 'webhook: cron ocupado, fica para a próxima visita do cron');
        return 'ocupado';
    }
    try {
        painel_job_start();
        painel_cache_expire_all();
        $result = [];
        foreach (['avisos' => ['rules.php', 'painel_job_rules'], 'agenda' => ['gcal.php', 'painel_job_gcal']] as $name => [$file, $fn]) {
            try {
                require_once __DIR__ . '/' . $file;
                $result[$name] = $fn();
            } catch (Throwable $e) {
                $result[$name] = 'erro';
                painel_log('error', "webhook $name: " . get_class($e) . ': ' . $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine());
            }
        }
        painel_webhook_edit('webhook.json', function (array $s) use ($result) {
            $s['lastRun'] = ['at' => painel_now()->format('Y-m-d\TH:i:sP'), 'result' => $result];
            return $s;
        });
        return 'rodou';
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}
