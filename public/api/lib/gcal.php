<?php
// Step 3.5: recordings → Bruno's Google Calendar (cron job "agenda", every minute, and the Notion webhook of 3.9).
//
// A Google service account (free) that Bruno shared his calendar with ("Fazer alterações nos eventos") writes the events.
// Settings: secrets.json "google": {"client_email": "…@….iam.gserviceaccount.com", "private_key": "-----BEGIN PRIVATE KEY…",
// "calendar_id": "<Bruno's calendar id>"}. No settings = job off.
//
// Every recording WITH a Data (any client) is one event: "<brand> · <title>", the time (or the whole day), the address,
// and in the description the status, the checklist and the Notion link. Recordings without Data (requests waiting for
// Bruno) are not on the calendar. A recording trashed in Notion, or whose Data was emptied, loses its event.
//
// The event id is FIXED per recording ("painel" + the Notion id, Google accepts a-v and 0-9), so a run that crashes
// halfway can never create a duplicate: inserting an id that exists → 409 → it is updated instead. It is written back to
// Gravações "Google Event ID" (for Bruno). Only events with this id are ever touched: the rest of Bruno's calendar never.
// data/gcal_state.json remembers what was sent (a hash per recording), so an unchanged recording costs nothing.
// Each run stops before the cron budget ends; what is left goes on the next run.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/write.php';     // notion_update_page, notion_rich_text
require_once __DIR__ . '/jobs.php';
require_once __DIR__ . '/requests.php';   // painel_parse_options (3.8)

const PAINEL_GCAL_SCOPE = 'https://www.googleapis.com/auth/calendar.events';

function painel_gcal_config(): ?array {
    $g = painel_config()['google'] ?? null;
    if (!is_array($g) || !preg_match('/^[^@\s]+@[^@\s]+$/', (string) ($g['client_email'] ?? ''))) return null;
    if (!str_contains((string) ($g['private_key'] ?? ''), 'PRIVATE KEY') || trim((string) ($g['calendar_id'] ?? '')) === '') return null;
    return $g;
}

function painel_google_base(string $which): string {
    // Test hook (PHP's built-in server only): a local fake Google.
    if (PHP_SAPI === 'cli-server' && ($t = getenv('PAINEL_TEST_GOOGLE'))) return $which === 'token' ? "$t/token" : "$t/calendar/v3";
    return $which === 'token' ? 'https://oauth2.googleapis.com/token' : 'https://www.googleapis.com/calendar/v3';
}

function painel_gcal_http(string $method, string $url, ?array $json = null, ?string $token = null, ?string $form = null): array {
    $ch = curl_init($url);
    $h = [];
    if ($token) $h[] = "Authorization: Bearer $token";
    if ($json !== null) $h[] = 'Content-Type: application/json';
    if ($form !== null) $h[] = 'Content-Type: application/x-www-form-urlencoded';
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => $h,
        CURLOPT_POSTFIELDS => $json !== null ? json_encode($json, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) : $form,
    ]);
    $raw = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $err = curl_error($ch);
    curl_close($ch);
    if ($raw === false) throw new RuntimeException("google: sem conexão ($err)");
    return [$code, json_decode((string) $raw, true) ?? []];
}

/** OAuth access token for the service account (JWT RS256), kept in data/ until 1 minute before it expires. */
function painel_gcal_token(array $g): string {
    $file = painel_data_dir() . '/gcal_token.json';
    $c = painel_json_read($file, [], false);   // 2.7: not critical (a new token is fetched)
    if (($c['exp'] ?? 0) > time() + 60 && ($c['who'] ?? '') === $g['client_email']) return $c['token'];
    $now = time();
    require_once __DIR__ . '/webpush.php';   // b64u
    $input = b64u(json_encode(['alg' => 'RS256', 'typ' => 'JWT'])) . '.' . b64u(json_encode([
        'iss' => $g['client_email'], 'scope' => PAINEL_GCAL_SCOPE, 'aud' => 'https://oauth2.googleapis.com/token',
        'iat' => $now, 'exp' => $now + 3600,
    ], JSON_UNESCAPED_SLASHES));
    $sig = '';
    if (!openssl_sign($input, $sig, $g['private_key'], OPENSSL_ALGO_SHA256)) throw new RuntimeException('google: chave privada inválida');
    [$code, $r] = painel_gcal_http('POST', painel_google_base('token'), null, null,
        http_build_query(['grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer', 'assertion' => "$input." . b64u($sig)]));
    if ($code !== 200 || empty($r['access_token'])) throw new RuntimeException("google: token recusado ($code " . ($r['error'] ?? '') . ')');
    try {
        painel_file_write($file, (string) json_encode(['token' => $r['access_token'], 'exp' => $now + (int) ($r['expires_in'] ?? 3600), 'who' => $g['client_email']]));
    } catch (Throwable $e) {
        painel_log('warn', 'google: token não guardado: ' . $e->getMessage());   // works anyway, fetched again next run
    }
    return $r['access_token'];
}

/** The fixed event id of a recording. */
function painel_gcal_event_id(string $recordingId): string {
    return 'painel' . painel_id($recordingId);
}

/** The event a recording should be (or null: no Data → no event). $r = painel_recording_row + 'brandName'. */
function painel_gcal_event(array $r): ?array {
    if ($r['start'] === null) return null;
    $title = $r['brandName'] !== '' && !str_starts_with($r['title'], $r['brandName']) ? "{$r['brandName']} · {$r['title']}" : $r['title'];
    $status = match ($r['status']) {
        'A confirmar' => ' (a confirmar)', 'Pedido de remarcação' => ' (remarcação pedida)', 'Solicitada pelo cliente' => ' (pedido do cliente)', default => '',
    };
    if (strlen($r['start']) === 10) {
        $endDay = $r['end'] !== null ? substr($r['end'], 0, 10) : $r['start'];
        $start = ['date' => $r['start']];
        $end = ['date' => painel_add_days($endDay, 1)];                 // Google: the end date is exclusive
    } else {
        $endAt = $r['end'] ?? (new DateTimeImmutable($r['start']))->modify('+1 hour')->format('Y-m-d\TH:i:sP');
        $start = ['dateTime' => $r['start'], 'timeZone' => PAINEL_TZ];
        $end = ['dateTime' => strlen($endAt) === 10 ? $endAt . 'T23:59:00-03:00' : $endAt, 'timeZone' => PAINEL_TZ];
    }
    $desc = 'Status: ' . ($r['status'] ?? '—') . "\n";
    if ($r['checklist'] !== '') $desc .= "\nChecklist:\n{$r['checklist']}\n";
    $desc .= "\nNotion: " . painel_notion_url($r['id']) . "\n(criado pelo painel de clientes; mude no Notion, não aqui)";
    return ['summary' => $title . $status, 'location' => $r['address'] ?? '', 'description' => $desc, 'start' => $start, 'end' => $end,
        'status' => 'confirmed'];
}

// Step 3.8: the 1–3 dates a client OFFERED in a request ("Solicitada pelo cliente" or "Pedido de remarcação") become
// tentative, "free" events in grey, ids "<recording event id>o1".."o3", so Bruno sees them next to his week. They go away
// as soon as the request is answered (Status changes), the page is trashed or the client's dates change.
const PAINEL_GCAL_PERIOD_HOURS = ['manha' => ['08:00', '12:00'], 'tarde' => ['13:00', '18:00'], 'noite' => ['18:00', '22:00']];

/** @return list<array> the option events for a recording, in the client's order (empty when it isn't an open request) */
function painel_gcal_option_events(array $r, ?string $requestText): array {
    if (!in_array($r['status'], ['Solicitada pelo cliente', 'Pedido de remarcação'], true)) return [];
    $opts = painel_parse_options($requestText);
    $n = count($opts);
    $out = [];
    foreach ($opts as $i => $o) {
        $label = $r['status'] === 'Pedido de remarcação'
            ? "Remarcação? {$r['brandName']} · {$r['title']}" : "Pedido de gravação? {$r['brandName']}";
        if ($o['period'] === null) {
            $start = ['date' => $o['date']];
            $end = ['date' => painel_add_days($o['date'], 1)];
        } else {
            [$a, $b] = PAINEL_GCAL_PERIOD_HOURS[$o['period']];
            $start = ['dateTime' => "{$o['date']}T$a:00-03:00", 'timeZone' => PAINEL_TZ];
            $end = ['dateTime' => "{$o['date']}T$b:00-03:00", 'timeZone' => PAINEL_TZ];
        }
        $out[] = [
            'summary' => trim($label) . ($n > 1 ? ' (opção ' . ($i + 1) . " de $n)" : ''),
            'description' => "Data que o cliente OFERECEU, ainda não confirmada.\n\n" . ($requestText ?? '')
                . "\n\nResponder: https://brunoedita.com.br/painel/admin\nNotion: " . painel_notion_url($r['id'])
                . "\n(criado pelo painel de clientes; some quando o pedido for respondido)",
            'start' => $start, 'end' => $end,
            'status' => 'tentative', 'transparency' => 'transparent', 'colorId' => '8',
        ];
    }
    return $out;
}

/** Puts / updates / removes the option events of one recording. Changes $state["<id>#o"] and $out. */
function painel_gcal_sync_options(string $cal, string $token, string $id, array $opts, array &$state, array &$out): void {
    $key = "$id#o";
    $prev = $state[$key] ?? null;
    $eid = painel_gcal_event_id($id);
    $hash = sha1(json_encode($opts));
    if ($opts && ($prev['h'] ?? null) === $hash) return;
    if (!$opts && $prev === null) return;
    foreach ($opts as $i => $ev) painel_gcal_put($cal, $eid . 'o' . ($i + 1), $ev, $token);
    for ($i = count($opts) + 1; $i <= (int) ($prev['n'] ?? 0); $i++) painel_gcal_delete($cal, $eid . "o$i", $token);
    if ($opts) { $state[$key] = ['h' => $hash, 'n' => count($opts)]; $out['opcoes']++; }
    else { unset($state[$key]); $out['opcoes_removidas']++; }
    painel_gcal_state($state);
}

function painel_gcal_state(?array $set = null): array {
    $file = painel_data_dir() . '/gcal_state.json';
    // 2.7: written whole; critical (losing it would leave old tentative events in Bruno's calendar).
    if ($set !== null) { painel_file_write($file, (string) json_encode($set)); return $set; }
    return painel_json_read($file);
}

/** Cron job "agenda". @return array counts | 'desligado' */
function painel_job_gcal(): array|string {
    $g = painel_gcal_config();
    if ($g === null) return 'desligado';
    $out = ['criados' => 0, 'atualizados' => 0, 'removidos' => 0, 'iguais' => 0, 'opcoes' => 0, 'opcoes_removidas' => 0];
    $names = [];
    foreach (painel_clients()['data'] as $c) $names[$c['id']] = $c['name'];
    // Live from Notion (not the 60 s cache): every recording of every client, with its Google Event ID.
    $pages = notion_query_all('Gravações', null, array_map('P', [...PROPS['Gravações'], 'Google Event ID', 'Pedido do cliente']));
    $token = painel_gcal_token($g);
    $cal = painel_google_base('calendar') . '/calendars/' . rawurlencode($g['calendar_id']) . '/events';
    $state = painel_gcal_state();
    $seen = [];
    foreach ($pages as $pg) {
        $r = painel_recording_row($pg);
        $seen[$r['id']] = true;
        $clients = ids_of(prop($pg, 'Cliente', 'relation', 'Gravações'));
        $r['brandName'] = $names[$clients[0] ?? ''] ?? '';
        $want = painel_gcal_event($r);
        $eid = painel_gcal_event_id($r['id']);
        $noted = txt($pg, 'Google Event ID', 'rich_text', 'Gravações');
        if (painel_job_time_left() < 3) { $out['adiado'] = true; break; }
        painel_gcal_sync_options($cal, $token, $r['id'], painel_gcal_option_events($r, txt($pg, 'Pedido do cliente', 'rich_text', 'Gravações')), $state, $out);
        if ($want === null) {
            if (isset($state[$r['id']]) || $noted !== null) {
                painel_gcal_delete($cal, $eid, $token);
                if ($noted !== null) notion_update_page($r['id'], [P('Google Event ID') => ['rich_text' => []]]);
                unset($state[$r['id']]);
                $out['removidos']++;
            }
            continue;
        }
        $hash = sha1(json_encode($want));
        if (($state[$r['id']] ?? null) === $hash && $noted === $eid) { $out['iguais']++; continue; }
        $created = painel_gcal_put($cal, $eid, $want, $token);
        $state[$r['id']] = $hash;
        painel_gcal_state($state);                                           // saved after every event: a crash loses nothing
        if ($noted !== $eid) notion_update_page($r['id'], [P('Google Event ID') => ['rich_text' => notion_rich_text($eid)]]);
        $out[$created ? 'criados' : 'atualizados']++;
    }
    if (empty($out['adiado'])) {
        foreach (array_keys($state) as $key) {                               // trashed or deleted in Notion
            $id = explode('#', (string) $key)[0];
            if (isset($seen[$id])) continue;
            if (painel_job_time_left() < 2) { $out['adiado'] = true; break; }
            if (str_ends_with((string) $key, '#o')) {
                painel_gcal_sync_options($cal, $token, $id, [], $state, $out);
                continue;
            }
            painel_gcal_delete($cal, painel_gcal_event_id($id), $token);
            unset($state[$id]);
            $out['removidos']++;
        }
    }
    painel_gcal_state($state);
    if (painel_job_time_left() >= 3) $out['agenda_lida'] = painel_gcal_busy_refresh($cal, $token);
    return $out;
}

// 6.5 conflicts: Bruno's OTHER events (not the panel's own "painel…" ones), next 30 days, so a recording that clashes with
// them shows in Precisa de você. Read only (events.list; the calendar.events scope already allows it), at most every
// 10 min. data/gcal_busy.json keeps start / end / title only, for Bruno's own admin screen.
const PAINEL_GCAL_BUSY_EVERY = 600;
const PAINEL_GCAL_BUSY_DAYS = 30;

function painel_gcal_busy_file(): string { return painel_data_dir() . '/gcal_busy.json'; }

/** @return int|string events kept, or 'recente' when read less than 10 min ago */
function painel_gcal_busy_refresh(string $cal, string $token, bool $force = false): int|string {
    $old = painel_json_read(painel_gcal_busy_file(), [], false);
    if (!$force && isset($old['at']) && time() - (int) $old['at'] < PAINEL_GCAL_BUSY_EVERY) return 'recente';
    $now = painel_now();
    $q = http_build_query(['timeMin' => $now->setTime(0, 0)->format(DATE_RFC3339), 'timeMax' => $now->modify('+' . PAINEL_GCAL_BUSY_DAYS . ' days')->format(DATE_RFC3339),
        'singleEvents' => 'true', 'orderBy' => 'startTime', 'maxResults' => 250, 'fields' => 'items(id,summary,start,end,status,transparency)']);
    [$code, $j] = painel_gcal_http('GET', "$cal?$q", null, $token);
    if ($code !== 200) throw new RuntimeException("google: ler a agenda → $code");
    $events = [];
    foreach ($j['items'] ?? [] as $e) {
        if (str_starts_with((string) ($e['id'] ?? ''), 'painel')) continue;            // the panel's own recordings
        if (($e['status'] ?? '') === 'cancelled' || ($e['transparency'] ?? '') === 'transparent') continue;   // "livre"
        $a = $e['start']['dateTime'] ?? $e['start']['date'] ?? null;
        $b = $e['end']['dateTime'] ?? $e['end']['date'] ?? null;
        if (!is_string($a) || !is_string($b)) continue;
        $events[] = ['start' => $a, 'end' => $b, 'title' => mb_substr(trim((string) ($e['summary'] ?? '')) ?: 'Ocupado', 0, 80)];
    }
    painel_json_update(painel_gcal_busy_file(), function (array &$d) use ($events): void { $d = ['at' => time(), 'events' => $events]; }, false);
    return count($events);
}

/** The busy events read last (any age; [] when the agenda is off). */
function painel_gcal_busy(): array {
    return painel_json_read(painel_gcal_busy_file(), [], false)['events'] ?? [];
}

/** Update the event (also brings back one Bruno deleted in Google), or create it. @return bool true = created */
function painel_gcal_put(string $cal, string $eid, array $event, string $token): bool {
    [$code] = painel_gcal_http('PATCH', "$cal/$eid", $event, $token);
    if ($code === 200) return false;
    if ($code !== 404 && $code !== 410) throw new RuntimeException("google: atualizar evento → $code");
    [$code] = painel_gcal_http('POST', $cal, $event + ['id' => $eid], $token);
    if ($code === 200) return true;
    if ($code === 409) {                                                     // already exists (e.g. cancelled): update it
        [$code] = painel_gcal_http('PUT', "$cal/$eid", $event, $token);
        if ($code === 200) return false;
    }
    throw new RuntimeException("google: criar evento → $code");
}

function painel_gcal_delete(string $cal, string $eid, string $token): void {
    [$code] = painel_gcal_http('DELETE', "$cal/$eid", null, $token);
    if (!in_array($code, [200, 204, 404, 410], true)) throw new RuntimeException("google: apagar evento → $code");
}
