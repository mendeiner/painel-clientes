<?php
// GET /painel/api/cron.php with header "X-Cron-Key: <secrets.json cron_key>" (step 3.2).
// cron-job.org calls it every 5 minutes (job 9043938, tools/cronjob_org.py); that visit runs the timed jobs:
//   email   — alerts to Bruno that couldn't be sent right away (3.1)
//   avisos  — push rules to clients: post waiting for approval, recording in 2 days, Monday summary (3.4)
//   agenda  — recordings → Bruno's Google Calendar (3.5)
// A job whose settings aren't in secrets.json is skipped ("off").
//
// Without the right key (or with no cron_key configured): 404 with no body, as if nothing were here.
// Reply: {"ok":true,"jobs":{...counts...}} only, never client data. A lock file makes a second call that arrives while
// one is running exit at once ({"ok":true,"skipped":"em_andamento"}). Each run ends in < 20 s (PAINEL_CRON_BUDGET);
// long work continues on the next run. Every run writes data/cron_last.json (time + result).
declare(strict_types=1);
require __DIR__ . '/lib/jobs.php';

const PAINEL_CRON_JOBS = [
    'email' => ['lib/mail.php', 'painel_job_email'],
    'avisos' => ['lib/rules.php', 'painel_job_rules'],
    'agenda' => ['lib/gcal.php', 'painel_job_gcal'],
];

function painel_cron_not_found(): never {
    http_response_code(404);
    header('Cache-Control: no-store');
    exit;
}

$key = (string) (painel_config()['cron_key'] ?? '');
$sent = (string) ($_SERVER['HTTP_X_CRON_KEY'] ?? '');
if (strlen($key) < 32 || !hash_equals($key, $sent)) painel_cron_not_found();
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') painel_cron_not_found();

@set_time_limit(30);
painel_job_start();
$lock = fopen(painel_data_dir() . '/cron.lock', 'c');
if (!$lock || !flock($lock, LOCK_EX | LOCK_NB)) {
    painel_json(200, ['ok' => true, 'skipped' => 'em_andamento']);
}

$only = $_GET['job'] ?? null;   // for a manual test of one job: ?job=email
$result = ['ok' => true, 'jobs' => []];
$errors = [];
foreach (PAINEL_CRON_JOBS as $name => [$file, $fn]) {
    if ($only !== null && $only !== $name) continue;
    if (painel_job_time_left() < 2) { $result['jobs'][$name] = 'adiado'; continue; }
    try {
        require_once __DIR__ . '/' . $file;
        $result['jobs'][$name] = $fn();
    } catch (Throwable $e) {
        $result['ok'] = false;
        $result['jobs'][$name] = 'erro';
        $errors[] = "$name: " . get_class($e);
        painel_log('error', "cron $name: " . get_class($e) . ': ' . $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine());
    }
}
$result['ms'] = (int) round((microtime(true) - $GLOBALS['PAINEL_JOB_START']) * 1000);
@file_put_contents(painel_data_dir() . '/cron_last.json', json_encode([
    'at' => painel_now()->format('Y-m-d\TH:i:sP'), 'ok' => $result['ok'], 'ms' => $result['ms'],
    'jobs' => $result['jobs'], 'errors' => $errors,
], JSON_UNESCAPED_UNICODE));
flock($lock, LOCK_UN);
fclose($lock);
// A failed job answers 500 so cron-job.org counts the run as failed and emails Bruno after repeated failures.
painel_json($result['ok'] ? 200 : 500, $result);
