<?php
// Phase 3 shared pieces: the "sent" log (every timed message goes out exactly once) and the job time budget.
//
//   painel_sent_once('aprovar:<post id>:novo')  // true the FIRST time for this key (and records it), false after
//   painel_job_time_left()                       // seconds left of this cron run (each run must end in < 20 s)
//
// data/sent.json holds keys only (ids, dates), never client text. Keys older than 120 days are dropped.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/data.php';

const PAINEL_SENT_KEEP_DAYS = 120;
const PAINEL_CRON_BUDGET = 18.0;   // seconds; cron-job.org waits 30 s, the ROADMAP asks < 20 s

/** Records $key in data/sent.json. @return bool true if it was NOT there yet (= go ahead and send). */
function painel_sent_once(string $key): bool {
    $fh = fopen(painel_data_dir() . '/sent.json', 'c+');
    flock($fh, LOCK_EX);
    try {
        $d = json_decode((string) stream_get_contents($fh), true);
        $d = is_array($d) ? $d : [];
        if (isset($d[$key])) return false;
        $now = time();
        $d = array_filter($d, fn ($t) => is_int($t) && $t > $now - PAINEL_SENT_KEEP_DAYS * 86400);
        $d[$key] = $now;
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode($d));
        fflush($fh);
        return true;
    } finally {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

/** Forgets $key (the send failed: try again on the next run). */
function painel_sent_forget(string $key): void {
    $fh = fopen(painel_data_dir() . '/sent.json', 'c+');
    flock($fh, LOCK_EX);
    try {
        $d = json_decode((string) stream_get_contents($fh), true);
        if (!is_array($d) || !isset($d[$key])) return;
        unset($d[$key]);
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode($d));
        fflush($fh);
    } finally {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

function painel_job_start(): void {
    $GLOBALS['PAINEL_JOB_START'] = microtime(true);
}

function painel_job_time_left(): float {
    $start = $GLOBALS['PAINEL_JOB_START'] ?? microtime(true);
    return PAINEL_CRON_BUDGET - (microtime(true) - $start);
}

/** Name of a client id (32 hex), from the 60 s cache. Falls back to "" if Notion can't be read. */
function painel_client_name(string $id): string {
    try {
        foreach (painel_clients()['data'] as $c) if ($c['id'] === $id) return $c['name'];
    } catch (Throwable $e) {
        painel_log('warn', 'nome do cliente indisponível: ' . $e->getMessage());
    }
    return '';
}

/** Notion page link Bruno can open (any page id form). */
function painel_notion_url(string $id): string {
    return 'https://www.notion.so/' . painel_id($id);
}
