<?php
// Recordings → iCalendar (RFC 5545). A PORT of buildIcs() in scripts/fixtures-data.mjs:
// src/fixtures/ics/teste.ics is the golden output (DTSTAMP aside).

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/data.php';

/** Escapes TEXT values: backslash, ; , and line breaks. */
function ics_esc(string $s): string {
    return str_replace(["\\", ';', ',', "\r\n", "\n"], ["\\\\", '\;', '\,', '\n', '\n'], $s);
}

/** '2026-12-09T14:00:00-03:00' → '20261209T170000Z' */
function ics_utc(string $iso): string {
    return (new DateTimeImmutable($iso))->setTimezone(new DateTimeZone('UTC'))->format('Ymd\THis\Z');
}

/** Lines longer than 75 octets are folded (CRLF + space), never inside a UTF-8 character. */
function ics_fold(string $line): string {
    if (strlen($line) <= 75) return $line;
    $parts = [];
    $cur = '';
    foreach (mb_str_split($line, 1, 'UTF-8') as $ch) {
        $lim = $parts ? 74 : 75; // continuation lines start with a space
        if (strlen($cur . $ch) > $lim) { $parts[] = $cur; $cur = ''; }
        $cur .= $ch;
    }
    $parts[] = $cur;
    return implode("\r\n ", $parts);
}

/**
 * One calendar with the recordings of every brand of the login. With several brands, a title that does not
 * already start with the brand's name gets "<brand> · " in front, so the client knows which brand it is.
 */
function painel_build_ics(array $login, array $data): string {
    $brands = painel_account_brands($login);
    $names = [];
    foreach ($brands as $b) $names[$b['id']] = $b['name'];
    $multi = count($brands) > 1;
    $stamp = ics_utc($data['meta']['updatedAt']);

    $L = [
        'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//brunoedita//painel//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
        'X-WR-CALNAME:brunoedita · gravações', 'X-WR-TIMEZONE:America/Sao_Paulo', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
        'X-PUBLISHED-TTL:PT1H',
        // São Paulo has no DST since 2019. Events use UTC; this block also keeps a calendar with no events valid.
        'BEGIN:VTIMEZONE', 'TZID:America/Sao_Paulo', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:-0300', 'TZOFFSETTO:-0300', 'TZNAME:-03', 'END:STANDARD', 'END:VTIMEZONE',
    ];
    $recs = array_values(array_filter($data['recordings'], fn ($r) => $r['start']));
    usort($recs, fn ($a, $b) => strcmp($a['start'], $b['start']) ?: strcmp($a['id'], $b['id']));
    foreach ($recs as $r) {
        $L[] = 'BEGIN:VEVENT';
        $L[] = "UID:{$r['id']}@brunoedita.com.br";
        $L[] = "DTSTAMP:$stamp";
        if (strlen($r['start']) === 10) {
            $L[] = 'DTSTART;VALUE=DATE:' . str_replace('-', '', $r['start']);
            $L[] = 'DTEND;VALUE=DATE:' . str_replace('-', '', painel_add_days(substr($r['end'] ?? $r['start'], 0, 10), 1)); // DTEND is exclusive
        } else {
            $L[] = 'DTSTART:' . ics_utc($r['start']);
            $end = $r['end'] !== null && strlen($r['end']) > 10 ? $r['end'] : (new DateTimeImmutable($r['start']))->modify('+1 hour')->format(DATE_ATOM);
            $L[] = 'DTEND:' . ics_utc($end);
        }
        $brand = $names[$r['brand']] ?? '';
        $title = $multi && $brand !== '' && !str_starts_with($r['title'], $brand) ? "$brand · {$r['title']}" : $r['title'];
        $L[] = 'SUMMARY:' . ics_esc($title);
        if ($r['address'] !== null) $L[] = 'LOCATION:' . ics_esc($r['address']);
        $check = array_values(array_filter(array_map('trim', explode("\n", $r['checklist'])), fn ($s) => $s !== ''));
        if ($check) $L[] = 'DESCRIPTION:' . ics_esc("Checklist:\n" . implode("\n", array_map(fn ($c) => "• $c", $check)));
        $L[] = 'STATUS:' . ($r['status'] === 'Confirmada' ? 'CONFIRMED' : 'TENTATIVE');
        $L[] = 'END:VEVENT';
    }
    $L[] = 'END:VCALENDAR';
    return implode("\r\n", array_map('ics_fold', $L)) . "\r\n";
}
