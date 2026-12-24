<?php
// Step 3.4, push rules (cron job "avisos", every minute, and the Notion webhook of 3.9). Only logins with at least one phone subscribed are looked at.
//   aprovar   — a post of the account waits for the client's answer (lib/avisos.php painel_post_pending: the bell's rule,
//               up to 7 days after its date, stories excluded; 4.1) → "Tem post esperando sua aprovação" (+ "atrasado" when
//               its date has passed). Once per post; again only if Bruno asks again (Aprovação back to Pendente).
//   lembrete  — a recording (Confirmada / A confirmar) starts in 2 days → time, address, "veja o checklist".
//               Once per recording and start: if Bruno moves the date, the new date gets its own reminder.
//   agendada  — Bruno gives a recording (Confirmada / A confirmar) a date today or later → "Gravação marcada: …" with day,
//               time and address; a new date for one already announced → "Gravação remarcada: …". Once per recording
//               and start. The first time a login is looked at, what already exists is recorded silently (no flood),
//               except recordings created in the last 30 min.
//   semana    — Monday, from 08:00: "Sua semana" with the number of posts and recordings (nothing if the week is empty).
// Settling (3.9): "aprovar" and "agendada" wait while the post / recording had a Notion event in the last minute.
// Quiet hours: nothing is sent between 21:00 and 08:00 (São Paulo); what is due goes out on the first run after 08:00.
// Every message is recorded in data/sent.json BEFORE it goes out (painel_sent_once), so it is sent exactly once even
// if cron-job.org calls twice. If no phone got it (all failed), the key is forgotten and the next run tries again.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/webpush.php';
require_once __DIR__ . '/requests.php';   // painel_when_text, weekday names
require_once __DIR__ . '/webhook.php';    // painel_webhook_recent: pages Bruno is still editing (3.9)
require_once __DIR__ . '/avisos.php';     // painel_post_pending: the same rule as the bell (4.1)

const PAINEL_QUIET_FROM = 21;   // 21:00
const PAINEL_QUIET_UNTIL = 8;   // 08:00
const PAINEL_FRESH_MINUTES = 30; // "agendada" first look: recordings created this recently are still announced

function painel_job_rules(): array|string {
    if (painel_vapid() === null) return 'desligado';
    $out = ['aprovar' => 0, 'agendada' => 0, 'lembrete' => 0, 'semana' => 0, 'enviados' => 0];
    $now = painel_now();
    if (($_GET['teste'] ?? '') === '1') return painel_push_test_all(painel_push_logins());   // cron.php?job=avisos&teste=1, any hour
    $hour = (int) $now->format('G');
    if ($hour >= PAINEL_QUIET_FROM || $hour < PAINEL_QUIET_UNTIL) return $out + ['silencio' => true];
    $logins = painel_push_logins();
    $out['logins'] = count($logins);   // logins with at least one phone signed up (a number only: diagnosis)
    if (!$logins) return $out;
    $sent = painel_sent_keys();
    $editing = painel_webhook_recent();   // a Notion event in the last minute: wait until Bruno stops editing
    $byId = [];
    foreach (painel_clients()['data'] as $c) $byId[$c['id']] = $c;
    foreach ($logins as $loginId) {
        if (painel_job_time_left() < 3) { $out['adiado'] = true; break; }
        $login = $byId[$loginId] ?? null;
        if ($login === null || !$login['active']) continue;    // deactivated client: no more messages
        $data = painel_client_data($login);
        $msgs = painel_rules_messages($login, $data, $now, $sent);
        $base = "base:agendada:$loginId";
        if (!isset($sent[$base])) {
            // First look at this login: recordings that already existed are not news, except ones created in the last
            // PAINEL_FRESH_MINUTES (Bruno just made them, e.g. right before a deploy or before the phone was turned on).
            $fresh = [];
            foreach ($data['recordings'] as $r) {
                $c = isset($r['createdAt']) ? strtotime((string) $r['createdAt']) : false;
                if ($c !== false && $c >= $now->getTimestamp() - PAINEL_FRESH_MINUTES * 60) $fresh[$r['id']] = true;
            }
            $old = fn ($m) => $m[0] === 'agendada' && !isset($fresh[explode(':', $m[1])[1]]);
            painel_sent_mark(array_merge([$base], array_map(fn ($m) => $m[1], array_filter($msgs, $old))));
            $msgs = array_values(array_filter($msgs, fn ($m) => !$old($m)));
        }
        foreach ($msgs as [$rule, $key, $msg]) {
            if (($rule === 'aprovar' || $rule === 'agendada') && isset($editing[explode(':', $key)[1]])) {
                $out['esperando'] = ($out['esperando'] ?? 0) + 1;
                continue;
            }
            if (!painel_sent_once($key)) continue;
            $r = painel_push_to_login($loginId, $msg);
            if ($r['sent'] === 0 && $r['failed'] > 0) { painel_sent_forget($key); continue; }   // try again next run
            $out[$rule]++;
            $out['enviados'] += $r['sent'];
        }
    }
    return $out;
}

/** A test push to every phone signed up (any hour; tools/check_live.py --teste-push). Numbers only in the answer. */
function painel_push_test_all(array $logins): array {
    $out = ['teste' => true, 'logins' => count($logins), 'sent' => 0, 'gone' => 0, 'failed' => 0];
    foreach ($logins as $loginId) {
        $r = painel_push_to_login($loginId, ['title' => 'Teste do painel', 'body' => 'Aviso enviado pelo servidor ('
            . painel_now()->format('H:i') . ').', 'url' => '/painel/conta', 'tag' => 'teste-servidor']);
        foreach (['sent', 'gone', 'failed'] as $k) $out[$k] += $r[$k];
    }
    return $out;
}

/**
 * The messages one login should get now, before the "sent" check: [[rule, key, message], …]. Pure: easy to test.
 * @param array $data painel_client_data($login)
 */
function painel_rules_messages(array $login, array $data, DateTimeImmutable $now, array $sent = []): array {
    $today = $now->format('Y-m-d');
    $msgs = [];

    // aprovar: one message per post (a client usually has one or two at a time)
    foreach ($data['posts'] as $p) {
        if (!painel_post_pending($p, $today)) continue;
        $late = substr($p['date'], 0, 10) < $today;
        $msgs[] = ['aprovar', "aprovar:{$p['id']}:" . ($p['answeredAt'] ?? 'novo'), [
            'title' => 'Tem post esperando sua aprovação',
            'body' => $p['title'] . ' · ' . painel_rules_day($p['date']) . ($late ? ' · atrasado' : ''),
            'url' => "/painel/post/{$p['id']}", 'tag' => "aprovar-{$p['id']}",
        ]];
    }

    // agendada: a recording got a date (or a new one). Same tag as the reminder: on the phone the newest one stays.
    foreach ($data['recordings'] as $r) {
        if ($r['start'] === null || substr($r['start'], 0, 10) < $today) continue;
        if (!in_array($r['status'], ['Confirmada', 'A confirmar'], true)) continue;
        $before = false;
        foreach ($sent as $k => $_) if (str_starts_with((string) $k, "agendada:{$r['id']}:")) { $before = true; break; }
        $parts = [painel_rules_day($r['start'])];
        if ($r['address']) $parts[] = $r['address'];
        $msgs[] = ['agendada', "agendada:{$r['id']}:{$r['start']}", [
            'title' => ($before ? 'Gravação remarcada: ' : 'Gravação marcada: ') . $r['title'],
            'body' => implode(' · ', $parts),
            'url' => "/painel/gravacao/{$r['id']}", 'tag' => "gravacao-{$r['id']}",
        ]];
    }

    // lembrete: recordings starting in 2 days
    $in2 = painel_add_days($today, 2);
    foreach ($data['recordings'] as $r) {
        if ($r['start'] === null || substr($r['start'], 0, 10) !== $in2) continue;
        if (!in_array($r['status'], ['Confirmada', 'A confirmar'], true)) continue;
        $parts = [painel_rules_day($r['start'])];
        if ($r['address']) $parts[] = $r['address'];
        $parts[] = $r['checklist'] !== '' ? 'veja o checklist' : 'veja os detalhes';
        $msgs[] = ['lembrete', "lembrete:{$r['id']}:{$r['start']}", [
            'title' => 'Gravação em 2 dias: ' . $r['title'],
            'body' => implode(' · ', $parts),
            'url' => "/painel/gravacao/{$r['id']}", 'tag' => "gravacao-{$r['id']}",
        ]];
    }

    // semana: Monday from 08:00 (quiet hours already keep it after 08:00)
    if (painel_is_monday($today)) {
        $end = painel_add_days($today, 6);
        $in = fn (?string $d) => $d !== null && substr($d, 0, 10) >= $today && substr($d, 0, 10) <= $end;
        $posts = count(array_filter($data['posts'], fn ($p) => $in($p['date'])));
        $recs = count(array_filter($data['recordings'], fn ($r) => $in($r['start'])
            && in_array($r['status'], ['Confirmada', 'A confirmar', 'Pedido de remarcação'], true)));
        if ($posts + $recs > 0) {
            $say = fn (int $n, string $one, string $many) => $n === 1 ? "1 $one" : "$n $many";
            $body = $posts && $recs ? $say($posts, 'post', 'posts') . ' e ' . $say($recs, 'gravação', 'gravações')
                : ($posts ? $say($posts, 'post', 'posts') : $say($recs, 'gravação', 'gravações'));
            $msgs[] = ['semana', "semana:{$login['id']}:$today", [
                'title' => 'Sua semana', 'body' => $body . ' até domingo.', 'url' => '/painel/semana', 'tag' => 'semana',
            ]];
        }
    }
    return $msgs;
}

/** "qui 10/12 às 14:00" or "qui 10/12" (all day). */
function painel_rules_day(string $start): string {
    $d = new DateTimeImmutable(substr($start, 0, 10));
    $s = substr(PAINEL_WEEKDAYS[(int) $d->format('N') - 1], 0, 3) . ' ' . $d->format('d/m');
    return strlen($start) > 10 ? $s . ' às ' . substr($start, 11, 5) : $s;
}
