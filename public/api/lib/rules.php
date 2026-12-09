<?php
// Step 3.4, push rules (cron job "avisos", every 15 min). Only logins with at least one phone subscribed are looked at.
//   aprovar   — a post of the account is "Para aprovar" and not answered yet (today or later) → "Tem post esperando sua
//               aprovação". Once per post; again only if Bruno asks again (Aprovação back to Pendente after an answer).
//   lembrete  — a recording (Confirmada / A confirmar) starts in 2 days → time, address, "veja o checklist".
//               Once per recording and start: if Bruno moves the date, the new date gets its own reminder.
//   semana    — Monday, from 08:00: "Sua semana" with the number of posts and recordings (nothing if the week is empty).
// Quiet hours: nothing is sent between 21:00 and 08:00 (São Paulo); what is due goes out on the first run after 08:00.
// Every message is recorded in data/sent.json BEFORE it goes out (painel_sent_once), so it is sent exactly once even
// if cron-job.org calls twice. If no phone got it (all failed), the key is forgotten and the next run tries again.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/webpush.php';
require_once __DIR__ . '/requests.php';   // painel_when_text, weekday names

const PAINEL_QUIET_FROM = 21;   // 21:00
const PAINEL_QUIET_UNTIL = 8;   // 08:00

function painel_job_rules(): array|string {
    if (painel_vapid() === null) return 'desligado';
    $out = ['aprovar' => 0, 'lembrete' => 0, 'semana' => 0, 'enviados' => 0];
    $now = painel_now();
    $hour = (int) $now->format('G');
    if ($hour >= PAINEL_QUIET_FROM || $hour < PAINEL_QUIET_UNTIL) return $out + ['silencio' => true];
    $logins = painel_push_logins();
    if (!$logins) return $out;
    $byId = [];
    foreach (painel_clients()['data'] as $c) $byId[$c['id']] = $c;
    foreach ($logins as $loginId) {
        if (painel_job_time_left() < 3) { $out['adiado'] = true; break; }
        $login = $byId[$loginId] ?? null;
        if ($login === null || !$login['active']) continue;    // deactivated client: no more messages
        foreach (painel_rules_messages($login, painel_client_data($login), $now) as [$rule, $key, $msg]) {
            if (!painel_sent_once($key)) continue;
            $r = painel_push_to_login($loginId, $msg);
            if ($r['sent'] === 0 && $r['failed'] > 0) { painel_sent_forget($key); continue; }   // try again next run
            $out[$rule]++;
            $out['enviados'] += $r['sent'];
        }
    }
    return $out;
}

/**
 * The messages one login should get now, before the "sent" check: [[rule, key, message], …]. Pure: easy to test.
 * @param array $data painel_client_data($login)
 */
function painel_rules_messages(array $login, array $data, DateTimeImmutable $now): array {
    $today = $now->format('Y-m-d');
    $msgs = [];

    // aprovar: one message per post (a client usually has one or two at a time)
    foreach ($data['posts'] as $p) {
        if ($p['status'] !== 'Para aprovar' || in_array($p['approval'] ?? null, ['Aprovado', 'Ajuste pedido'], true)) continue;
        if ($p['date'] !== null && substr($p['date'], 0, 10) < $today) continue;   // a past post: don't nag
        $msgs[] = ['aprovar', "aprovar:{$p['id']}:" . ($p['answeredAt'] ?? 'novo'), [
            'title' => 'Tem post esperando sua aprovação',
            'body' => $p['title'] . ($p['date'] ? ' · ' . painel_rules_day($p['date']) : ''),
            'url' => "/painel/post/{$p['id']}", 'tag' => "aprovar-{$p['id']}",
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
