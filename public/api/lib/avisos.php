<?php
// Step 4.1 ("Avisos" bell + Andamento board), Bruno's grilling 2026-12-16.
//
//   painel_post_pending($p, $today)  the ONE rule for "waiting for this client's approval": status "Para aprovar", not
//                                    answered yet, not a stories row, dated from 7 days ago on (older = dropped).
//                                    Used by the bell, the Andamento banner and the push rule "aprovar" (rules.php).
//   painel_job_events()              cron job "eventos" (every minute): looks at every ACTIVE client (brand) and records
//                                    what changed in data/eventos.json (ids, kinds, times; never client text):
//                                      agendada  a recording (Confirmada / A confirmar) gets a date, today or later
//                                      remarcada a recording's date changes
//                                      lembrete  a recording starts in 2 days
//                                      publicado a post's Status becomes "Publicado"
//                                      sugestao  a suggestion's Status becomes "Vai virar post" or "Não desta vez"
//                                    The first look at a brand records what exists silently (no flood of old news).
//                                    Pages Bruno edited in the last minute (webhook, 3.9) wait for the next run.
//   painel_events_answered(...)      admin.php: Bruno answered a request ("confirmar" / "manter") → event "respondido".
//   painel_build_avisos($login)      GET avisos.php: {pending, news (last 30 days), today, meta}. The text of each item is
//                                    read from Notion NOW: an item that no longer exists (or isn't the account's) drops out.
//   painel_build_board($login)       GET board.php: posts by Status column + recordings of the next 14 days.
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/data.php';

const PAINEL_PENDING_LATE_DAYS = 7;     // a post still counts as waiting up to 7 days after its date ("atrasado")
const PAINEL_NEWS_DAYS = 30;            // the news list shows the last 30 days
const PAINEL_EVENTS_KEEP_DAYS = 120;    // the log keeps 120 days
const PAINEL_BOARD_RECORDING_DAYS = 14; // "Próximas gravações": today + 13 days
const PAINEL_BOARD_PAST_DAYS = 30;      // the board shows posts dated from 30 days ago on
const PAINEL_BOARD_COLUMNS = ['gravacao', 'em_producao', 'para_aprovar', 'agendado', 'publicado'];
const PAINEL_RECORDING_LIVE = ['Confirmada', 'A confirmar'];

// ── the "waiting for approval" rule ─────────────────────────────────────────
function painel_post_pending(array $p, string $today): bool {
    if (($p['status'] ?? null) !== 'Para aprovar') return false;
    if (in_array($p['approval'] ?? null, ['Aprovado', 'Ajuste pedido'], true)) return false;
    if (painel_stories($p) !== null) return false;                       // stories stay out (Bruno, 2026-12-16)
    if (($p['date'] ?? null) === null) return false;                     // no date = not visible to the client at all
    return substr($p['date'], 0, 10) >= painel_add_days($today, -PAINEL_PENDING_LATE_DAYS);
}

// ── the event log ───────────────────────────────────────────────────────────
function painel_events_file(): string {
    return painel_data_dir() . '/eventos.json';
}

/** Runs $fn(array &$log) with data/eventos.json locked; writes it back. $log = {events: [], seen: {}, base: {}}. */
function painel_events_edit(callable $fn): mixed {
    // 2.7: critical file, written whole (temporary file + swap). Damaged → stop + alert, never "empty".
    return painel_json_update(painel_events_file(), function (array &$log) use ($fn): mixed {
        $log += ['events' => [], 'seen' => [], 'base' => []];
        $out = $fn($log);
        $cut = painel_now()->getTimestamp() - PAINEL_EVENTS_KEEP_DAYS * 86400;
        $log['events'] = array_values(array_filter($log['events'], fn ($e) => is_array($e) && ($e['t'] ?? 0) >= $cut));
        return $out;
    }, true, JSON_UNESCAPED_SLASHES);
}

function painel_events_read(): array {
    return painel_json_read(painel_events_file()) + ['events' => [], 'seen' => [], 'base' => []];
}

/**
 * What changed for one brand since the last look: [[kind, itemId, extra], …] and the new "seen" values. Pure.
 * $seen holds "rec:<id>" => start, "post:<id>" => Status, "sug:<id>" => Status, "lembrete:<id>:<start>" => 1.
 */
function painel_events_diff(array $posts, array $recordings, array $suggestions, array $seen, string $today, array $skip = [], bool $first = false): array {
    $events = [];
    $set = [];
    foreach ($recordings as $r) {
        if (isset($skip[$r['id']]) || $r['start'] === null) continue;
        $live = in_array($r['status'], PAINEL_RECORDING_LIVE, true) && substr($r['start'], 0, 10) >= $today;
        $key = "rec:{$r['id']}";
        $before = $seen[$key] ?? null;
        if ($before !== $r['start'] && ($live || $first)) {
            // a date waiting on a request (Pedido de remarcação, …) or in the past is not recorded: when Bruno settles it,
            // the change is compared with the date the client last saw announced
            if ($live) $events[] = [$before === null ? 'agendada' : 'remarcada', $r['id'], null];
            $set[$key] = $r['start'];
        }
        if ($live && substr($r['start'], 0, 10) === painel_add_days($today, 2)) {
            $lk = "lembrete:{$r['id']}:{$r['start']}";
            if (!isset($seen[$lk])) { $events[] = ['lembrete', $r['id'], null]; $set[$lk] = 1; }
        }
    }
    foreach ($posts as $p) {
        if (isset($skip[$p['id']])) continue;
        $key = "post:{$p['id']}";
        $status = $p['status'] ?? '';
        if (($seen[$key] ?? null) === $status) continue;
        if ($status === 'Publicado' && $p['date'] !== null && painel_stories($p) === null) $events[] = ['publicado', $p['id'], null];
        $set[$key] = $status;
    }
    foreach ($suggestions as $s) {
        if (isset($skip[$s['id']])) continue;
        $key = "sug:{$s['id']}";
        $status = $s['status'] ?? '';
        if (($seen[$key] ?? null) === $status) continue;
        if (in_array($status, ['Vai virar post', 'Não desta vez'], true)) $events[] = ['sugestao', $s['id'], SUGGESTION_STATUS_CODE[$status]];
        $set[$key] = $status;
    }
    return [$first ? [] : $events, $set];
}

/** Cron job "eventos". @return array counts only (never client data). */
function painel_job_events(): array {
    require_once __DIR__ . '/webhook.php';
    $out = ['marcas' => 0, 'eventos' => 0];
    $today = painel_today();
    $editing = painel_webhook_recent();
    foreach (painel_clients()['data'] as $brand) {
        if (!$brand['active']) continue;
        if (painel_job_time_left() < 3) { $out['adiado'] = true; break; }
        $posts = painel_posts($brand)['data'];
        $recordings = painel_recordings($brand)['data'];
        $suggestions = painel_events_suggestions($brand);
        $out['marcas']++;
        $out['eventos'] += painel_events_edit(function (array &$log) use ($brand, $posts, $recordings, $suggestions, $today, $editing) {
            $first = !isset($log['base'][$brand['id']]);   // what already exists at the first look is not news
            [$events, $set] = painel_events_diff($posts, $recordings, $suggestions, $log['seen'], $today, $first ? [] : $editing, $first);
            foreach ($set as $k => $v) $log['seen'][$k] = $v;
            if ($first) $log['base'][$brand['id']] = painel_now()->getTimestamp();
            $t = painel_now()->getTimestamp();
            foreach ($events as [$kind, $id, $extra]) $log['events'][] = ['t' => $t, 'k' => $kind, 'id' => $id, 'x' => $extra];
            return count($events);
        });
    }
    return $out;
}

/**
 * One brand's suggestions, or [] when Sugestões can't be read: a problem there must not stop the recording / post news,
 * nor break the bell (it is logged; tools/notion_schema_check.py names a renamed property).
 */
function painel_events_suggestions(array $brand): array {
    try {
        return painel_suggestions($brand)['data'];
    } catch (NotionError $e) {
        painel_log('warn', "avisos: sugestões de {$brand['id']} não lidas ({$e->kind}); sem novidades de sugestão agora");
        return [];
    }
}

/** admin.php: Bruno confirmed a request (new date) or kept the date. Never makes the answer fail. */
function painel_events_answered(string $id, string $action, ?array $page): void {
    try {
        $start = null;
        if ($page !== null && isset($page['properties'])) $start = painel_local(prop($page, 'Data', 'date', 'Gravações')['start'] ?? null);
        $id = painel_id($id);
        painel_events_edit(function (array &$log) use ($id, $action, $start) {
            $log['events'][] = ['t' => painel_now()->getTimestamp(), 'k' => 'respondido', 'id' => $id, 'x' => $action];
            if ($start !== null) $log['seen']["rec:$id"] = $start;   // so the cron doesn't also call it "remarcada"
        });
    } catch (Throwable $e) {
        painel_log('warn', 'evento respondido não gravado: ' . get_class($e));
    }
}

// ── GET avisos.php ──────────────────────────────────────────────────────────
function painel_pending_summary(array $p, string $today): array {
    return painel_post_summary($p) + ['late' => substr($p['date'], 0, 10) < $today];
}

function painel_build_avisos(array $login, ?array $log = null): array {
    $data = painel_client_data($login);
    $today = painel_today();
    $pending = [];
    foreach ($data['posts'] as $p) if (painel_post_pending($p, $today)) $pending[] = painel_pending_summary($p, $today);
    usort($pending, fn ($a, $b) => strcmp($a['start'], $b['start']) ?: strcmp($a['id'], $b['id']));

    $posts = $recs = $sugs = [];
    foreach ($data['posts'] as $p) if ($p['date'] !== null) $posts[$p['id']] = $p;
    foreach ($data['recordings'] as $r) if ($r['start'] !== null) $recs[$r['id']] = $r;
    foreach (painel_account_brands($login) as $brand) {
        foreach (painel_events_suggestions($brand) as $s) $sugs[$s['id']] ??= $s + ['brand' => $brand['id']];
    }
    $log ??= painel_events_read();
    $cut = painel_now()->getTimestamp() - PAINEL_NEWS_DAYS * 86400;
    $news = [];
    foreach ($log['events'] as $e) {
        if (!is_array($e) || ($e['t'] ?? 0) < $cut) continue;
        $id = (string) ($e['id'] ?? '');
        $at = (new DateTimeImmutable('@' . (int) $e['t']))->setTimezone(new DateTimeZone(PAINEL_TZ))->format('Y-m-d\TH:i:sP');
        $kind = (string) ($e['k'] ?? '');
        $item = null;
        if (in_array($kind, ['agendada', 'remarcada', 'lembrete', 'respondido'], true) && isset($recs[$id])) {
            // an old "agendada" for a date that has since changed is still news of that moment, but shows today's date
            $item = painel_recording_summary($recs[$id]);
        } elseif ($kind === 'publicado' && isset($posts[$id])) {
            $item = painel_post_summary($posts[$id]) + ['publishedUrl' => $posts[$id]['publishedUrl']];
        } elseif ($kind === 'sugestao' && isset($sugs[$id])) {
            $s = $sugs[$id];
            $item = ['kind' => 'suggestion', 'id' => $s['id'], 'brand' => $s['brand'], 'title' => $s['title'],
                'status' => SUGGESTION_STATUS_CODE[$s['status'] ?? ''] ?? null];
        }
        if ($item === null) continue;
        // detail: "confirmar" | "manter" (respondido), the suggestion's status code (sugestao); else null
        $extra = $e['x'] ?? null;
        $news[] = ['kind' => $kind, 'at' => $at, 'detail' => is_string($extra) ? $extra : null, 'item' => $item];
    }
    usort($news, fn ($a, $b) => strcmp($b['at'], $a['at']) ?: strcmp($a['item']['id'], $b['item']['id']));
    return ['today' => $today, 'pending' => $pending, 'news' => $news, 'meta' => $data['meta']];
}

// ── GET board.php ───────────────────────────────────────────────────────────
function painel_build_board(array $login): array {
    $data = painel_client_data($login);
    $today = painel_today();
    $from = painel_add_days($today, -PAINEL_BOARD_PAST_DAYS);
    $columns = array_fill_keys(PAINEL_BOARD_COLUMNS, []);
    $monday = painel_monday_of($today);
    $stories = [];   // 6.9.5.4: this week's stories per brand (Monday to Sunday)
    foreach ($data['posts'] as $p) {
        if ($p['date'] !== null && ($st = painel_stories($p)) !== null && ($d = substr($p['date'], 0, 10)) >= $monday && $d <= painel_add_days($monday, 6)) {
            $stories[$p['brand']] ??= ['brand' => $p['brand'], 'total' => 0, 'posted' => 0];
            $stories[$p['brand']]['total'] += $st['total'];
            $stories[$p['brand']]['posted'] += $st['posted'];
        }
        if ($p['date'] === null || painel_stories($p) !== null || substr($p['date'], 0, 10) < $from) continue;
        $s = painel_post_summary($p);
        $col = in_array($s['status'], ['aprovado', 'ajuste_pedido'], true) ? 'para_aprovar' : $s['status'];
        if ($col === null || !isset($columns[$col])) continue;
        $columns[$col][] = $s + ($s['status'] === 'para_aprovar' ? ['late' => substr($p['date'], 0, 10) < $today] : []);
    }
    $out = [];
    foreach ($columns as $status => $items) {
        usort($items, fn ($a, $b) => $status === 'publicado'
            ? (strcmp($b['start'], $a['start']) ?: strcmp($a['id'], $b['id']))
            : (strcmp($a['start'], $b['start']) ?: strcmp($a['id'], $b['id'])));
        $out[] = ['status' => $status, 'items' => $items];
    }
    $until = painel_add_days($today, PAINEL_BOARD_RECORDING_DAYS - 1);
    $recordings = [];
    foreach ($data['recordings'] as $r) {
        if ($r['start'] === null || !in_array($r['status'], ['Confirmada', 'A confirmar', 'Pedido de remarcação'], true)) continue;
        $days = painel_days_of($r['start'], $r['end']);
        if (end($days) < $today || $days[0] > $until) continue;
        $recordings[] = painel_recording_summary($r);
    }
    usort($recordings, fn ($a, $b) => strcmp(substr($a['start'], 0, 10), substr($b['start'], 0, 10)) ?: ((int) $b['allDay'] - (int) $a['allDay']) ?: strcmp($a['start'], $b['start']));
    return ['today' => $today, 'columns' => $out, 'stories' => array_values($stories), 'recordings' => $recordings, 'meta' => $data['meta']];
}
