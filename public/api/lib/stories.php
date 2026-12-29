<?php
// Cron job "stories": brands whose Stories must be on Instagram by a fixed hour every day it is open.
//   secrets.json "stories_ate": {"<brand page id>": {"ate": "12:00", "dias": [2,3,4,5,6,7], "fechado": [["2026-12-31", "2027-01-04"]]}}
//   dias: 1 = Monday … 7 = Sunday. fechado: closed periods, both days included. No rule = this brand is not watched.
// ONE push per brand and moment: the evening before (18:00 to 22:00) and from 30 min before the hour (to 1 h after it), when
//   a Story of that day is not live and won't go out by itself, or when the day has none at all.
// Precisa de você shows the same rows while they are true: data/saude/stories.json, rewritten on every run.
// A post that Bruno paused is left out on purpose. A day with nothing in Notion but a Story on Instagram (posted by hand) is fine.
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/publicar.php';

const PAINEL_STORIES_BEFORE = 1800;     // s before the hour: the day's push
const PAINEL_STORIES_AFTER = 3600;      // s after the hour: too late to help
const PAINEL_STORIES_EVE = [18, 22];    // hours of the evening before
const PAINEL_STORIES_GRACE = 180;       // s after its time a Story may still be on its way
const PAINEL_STORIES_IG_EVERY = 600;    // s between two looks at Instagram

/** @return array<string, array{ate: string, dias: list<int>, fechado: list<array{string, string}>}> */
function painel_stories_rules(): array {
    $out = [];
    $cfg = painel_config()['stories_ate'] ?? null;
    foreach (is_array($cfg) ? $cfg : [] as $brand => $r) {
        if (!is_array($r) || !preg_match('/^(0[1-9]|1\d|2[0-2]):[0-5]\d\z/', (string) ($r['ate'] ?? '')) || !is_array($r['dias'] ?? null)) continue;
        $closed = array_values(array_filter((array) ($r['fechado'] ?? []), fn ($f) => is_array($f) && is_string($f[0] ?? null) && is_string($f[1] ?? null)));
        $out[painel_id((string) $brand)] = ['ate' => $r['ate'], 'dias' => array_map('intval', $r['dias']), 'fechado' => $closed];
    }
    return $out;
}

function painel_stories_open(array $rule, DateTimeImmutable $day): bool {
    $d = $day->format('Y-m-d');
    foreach ($rule['fechado'] as [$from, $to]) if ($from <= $d && $d <= $to) return false;
    return in_array((int) $day->format('N'), $rule['dias'], true);
}

/** That day's Stories up to the hour: how many are live, how many go out by themselves ($on = the panel publishes this brand), and the titles of the others. */
function painel_stories_count(array $posts, string $day, int $limit, int $now, bool $on): array {
    $live = $ready = 0;
    $missing = [];
    foreach ($posts as $p) {
        if ($p['date'] === null || substr($p['date'], 0, 10) !== $day || !in_array('IG Story', $p['platforms'], true)) continue;
        $many = painel_stories($p);   // a row with several Stories is posted by hand and counted there
        $many = $many !== null && $many['total'] > 1 ? $many : null;
        if (in_array($p['status'], ['Publicado', 'Medido'], true) || $p['publishedUrl'] !== null
            || ($many !== null && $many['posted'] >= $many['total']) || (painel_pub_row($p['id'])['state'] ?? '') === 'publicado') { $live++; continue; }
        $due = strlen($p['date']) === 10 ? null : (int) strtotime($p['date']);
        if (($due !== null && $due > $limit) || painel_paused($p['id'])) continue;
        $goes = $on && $due !== null && $many === null && $now <= $due + PAINEL_STORIES_GRACE && in_array($p['status'], PAINEL_APPROVED_STATUS, true)
            && in_array(painel_publish_gate($p)['why'], ['ok', 'sem_aprovacao'], true);   // sem_aprovacao: "regras" adopts it within a minute
        if ($goes) $ready++; else $missing[] = $p['title'];
    }
    return [$live, $ready, $missing];
}

/** null = all well. Else what is wrong, in one line. */
function painel_stories_problem(int $live, int $ready, array $missing, string $ate): ?string {
    if (!$missing) return $live + $ready > 0 ? null : "Nenhum story no ar nem agendado. O limite é $ate.";
    $n = count($missing);
    $names = implode(', ', array_map(fn ($t) => mb_substr($t, 0, 40), array_slice($missing, 0, 3))) . ($n > 3 ? ' …' : '');
    return ($live ? "$live no ar, " : '') . ($ready ? "$ready na fila, " : '') . ($n === 1 ? 'falta 1: ' : "faltam $n: ") . "$names. O limite é $ate.";
}

/** Did the account post any Story today, by hand? Instagram not answering = no. */
function painel_stories_by_hand(array $acc, string $day): bool {
    try {
        $list = painel_ig_call($acc, 'GET', PAINEL_IG_VERSION . "/{$acc['user']}/stories", ['fields' => 'id,timestamp', 'limit' => 50])['data'] ?? [];
    } catch (InstagramError) {
        return false;
    }
    foreach ($list as $m) {
        $t = strtotime((string) ($m['timestamp'] ?? ''));
        if ($t && painel_now()->setTimestamp($t)->format('Y-m-d') === $day) return true;
    }
    return false;
}

function painel_stories_file(): string { return painel_data_dir() . '/saude/stories.json'; }

/** For Precisa de você: [{brand, dia, detalhe}], today's and tomorrow's only. */
function painel_stories_rows(): array {
    $today = painel_now()->format('Y-m-d');
    $rows = painel_json_read(painel_stories_file(), [], false)['linhas'] ?? [];
    return array_values(array_filter(is_array($rows) ? $rows : [], fn ($r) => is_array($r) && ($r['dia'] ?? '') >= $today));
}

function painel_stories_push(string $brandName, bool $isToday, string $day, string $detail): bool {
    require_once __DIR__ . '/admin.php';
    require_once __DIR__ . '/webpush.php';
    if (painel_admin() === null || painel_vapid() === null) return false;
    return painel_push_to_login(PAINEL_ADMIN_ID, ['title' => "$brandName: stories de " . ($isToday ? 'hoje' : 'amanhã'), 'body' => $detail,
        'url' => "/painel/admin/calendario?dia=$day", 'tag' => 'stories'])['sent'] > 0;
}

/** cron job "stories". Counts only. */
function painel_job_stories(): array|string {
    $rules = painel_stories_rules();
    if (!$rules) {
        @unlink(painel_stories_file());
        return 'desligado';
    }
    $now = painel_now();
    $ts = $now->getTimestamp();
    $hour = (int) $now->format('G');
    $today = $now->format('Y-m-d');
    $before = painel_json_read(painel_stories_file(), [], false);
    $seen = array_filter((array) ($before['instagram'] ?? []), fn ($s) => is_array($s) && ($s['dia'] ?? '') === $today);
    $out = ['marcas' => 0, 'problemas' => 0, 'enviados' => 0];
    $rows = [];
    foreach (painel_clients()['data'] as $c) {
        $rule = $rules[$c['id']] ?? null;
        if ($rule === null || !$c['active']) continue;
        $out['marcas']++;
        $posts = painel_posts($c)['data'];
        foreach ([$now, $now->modify('+1 day')] as $i => $at) {
            $day = $at->format('Y-m-d');
            $limit = $at->setTime(...array_map('intval', explode(':', $rule['ate'])))->getTimestamp();
            $isToday = $i === 0;
            if (!painel_stories_open($rule, $at) || ($isToday ? $ts > $limit + PAINEL_STORIES_AFTER : $hour < PAINEL_STORIES_EVE[0])) continue;
            [$live, $ready, $missing] = painel_stories_count($posts, $day, $limit, $ts, isset(painel_ig_accounts()[$c['id']]));
            $detail = painel_stories_problem($live, $ready, $missing, $rule['ate']);
            if ($detail === null) continue;
            $pushTime = $isToday ? $ts >= $limit - PAINEL_STORIES_BEFORE : $hour < PAINEL_STORIES_EVE[1];
            if ($isToday && $pushTime && !$missing) {   // nothing in Notion: maybe Bruno posted from the phone
                $s = $seen[$c['id']] ?? ['dia' => $today, 'visto' => false, 'at' => 0];
                $acc = painel_ig_accounts()[$c['id']] ?? null;
                if (!$s['visto'] && $acc !== null && $ts - (int) $s['at'] >= PAINEL_STORIES_IG_EVERY) {
                    $s = ['dia' => $today, 'visto' => painel_stories_by_hand($acc, $today), 'at' => $ts];
                    $seen[$c['id']] = $s;
                }
                if ($s['visto']) continue;
            }
            $out['problemas']++;
            $rows[] = ['brand' => $c['id'], 'dia' => $day, 'detalhe' => $detail];
            $key = 'stories:' . ($isToday ? 'hoje' : 'vespera') . ":{$c['id']}:$day";
            if ($pushTime && painel_sent_once($key)) {
                if (painel_stories_push($c['name'], $isToday, $day, $detail)) $out['enviados']++;
                else painel_sent_forget($key);   // it reached no phone: the next run tries again
            }
        }
    }
    $dir = dirname(painel_stories_file());
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    painel_file_write(painel_stories_file(), (string) json_encode(['linhas' => $rows, 'instagram' => (object) $seen], JSON_UNESCAPED_UNICODE));
    return $out;
}
