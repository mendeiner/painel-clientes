<?php
// Step 2.4, recording requests: the date options a client offers and the texts written to Notion.
// Used by reschedule.php ("Pedir remarcação") and requests.php ("Sugerir gravação").
// Same rules and texts as scripts/fixtures-data.mjs (cleanOptions, optionsShort, requestText).
//
// An option = {"date": "YYYY-MM-DD", "period": "manha" | "tarde" | "noite" | null (= qualquer horário)}.
// 1 to 3 options, each a real day from today (São Paulo) up to 366 days ahead. Repeated options count once.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/write.php';

const PAINEL_PERIODS = ['manha' => 'manhã', 'tarde' => 'tarde', 'noite' => 'noite'];
const PAINEL_OPTIONS_MAX = 3;
const PAINEL_OPTIONS_DAYS = 366;
const PAINEL_REQUEST_TEXT_MAX = 1000;
const PAINEL_WEEKDAYS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'];

/** body.options → 1–3 unique options in the client's order. Anything else → 422 entrada_invalida, field "date". */
function painel_valid_options(mixed $v): array {
    $bad = fn () => painel_error('entrada_invalida', ['field' => 'date']);
    if (!is_array($v) || !array_is_list($v) || count($v) < 1 || count($v) > PAINEL_OPTIONS_MAX) $bad();
    $today = painel_today();
    $last = painel_add_days($today, PAINEL_OPTIONS_DAYS);
    $out = [];
    foreach ($v as $o) {
        if (!is_array($o)) $bad();
        $date = $o['date'] ?? null;
        $period = ($o['period'] ?? null) === '' ? null : ($o['period'] ?? null);
        if (!is_string($date) || !painel_valid_date($date) || $date < $today || $date > $last) $bad();
        if ($period !== null && !(is_string($period) && isset(PAINEL_PERIODS[$period]))) $bad();
        $out["$date|$period"] = ['date' => $date, 'period' => $period];
    }
    return array_values($out);
}

function painel_weekday(string $ymd): string {
    return PAINEL_WEEKDAYS[(int) (new DateTimeImmutable(substr($ymd, 0, 10), new DateTimeZone('UTC')))->format('N') - 1];
}
function painel_ddmm(string $ymd): string {
    return substr($ymd, 8, 2) . '/' . substr($ymd, 5, 2);
}

/** "sex 12/12 (tarde), seg 15/12 ou qua 17/12 (manhã)": for the title of a new request. */
function painel_options_short(array $options): string {
    $parts = array_map(fn ($o) => mb_substr(painel_weekday($o['date']), 0, 3) . ' ' . painel_ddmm($o['date'])
        . ($o['period'] ? ' (' . PAINEL_PERIODS[$o['period']] . ')' : ''), $options);
    $last = array_pop($parts);
    return $parts ? implode(', ', $parts) . " ou $last" : $last;
}

/** "Datas possíveis:\n• sexta, 12/12/2026 – tarde\n• …" (for "Pedido do cliente", read by Bruno in Notion). */
function painel_options_block(array $options): string {
    $lines = array_map(fn ($o) => '• ' . painel_weekday($o['date']) . ', ' . painel_ddmm($o['date']) . '/' . substr($o['date'], 0, 4)
        . ' – ' . ($o['period'] ? PAINEL_PERIODS[$o['period']] : 'qualquer horário'), $options);
    return "Datas possíveis:\n" . implode("\n", $lines);
}

/** "09/12/2026 às 10:05" (now, São Paulo). */
function painel_now_text(): string {
    $n = painel_now();
    return $n->format('d/m/Y') . ' às ' . $n->format('H:i');
}

/** "quarta, 09/12/2026 às 14:00" · "terça, 15/12/2026 (dia todo)" for a recording's current Data. */
function painel_when_text(string $start): string {
    $d = painel_weekday($start) . ', ' . painel_ddmm($start) . '/' . substr($start, 0, 4);
    return strlen($start) === 10 ? "$d (dia todo)" : "$d às " . substr($start, 11, 5);
}

// ── the date options a client offered, read back from "Pedido do cliente" ──────────────────────────────────────────
// The text is the panel's own (lib/requests.php painel_options_block): "• sexta, 12/12/2026 – tarde". Only the LAST
// "Datas possíveis:" block counts (a later request replaces the earlier one).
const PAINEL_PERIOD_FROM_LABEL = ['manhã' => 'manha', 'tarde' => 'tarde', 'noite' => 'noite', 'qualquer horário' => null];

/** @return list<array{date: string, period: ?string}> */
function painel_parse_options(?string $text): array {
    if ($text === null) return [];
    $pos = mb_strrpos($text, 'Datas possíveis:');
    if ($pos === false) return [];
    $out = [];
    foreach (preg_split('/\R/u', mb_substr($text, $pos)) as $line) {
        if (!preg_match('/^•\s*\S+,\s*(\d{2})\/(\d{2})\/(\d{4})\s*[–-]\s*(manhã|tarde|noite|qualquer horário)\s*$/u', trim($line), $m)) continue;
        $date = "$m[3]-$m[2]-$m[1]";
        if (painel_valid_date($date)) $out["$date|$m[4]"] = ['date' => $date, 'period' => PAINEL_PERIOD_FROM_LABEL[$m[4]]];
    }
    return array_values($out);
}
