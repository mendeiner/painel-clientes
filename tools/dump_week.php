<?php
// Prints one client's week as the API will send it (step 1.2 test tool). Read-only.
//
//   tools/php/php.exe -c tools/php/php.ini tools/dump_week.php [Nome] [opções]
//     Nome                 client name in Notion (default: Teste)
//     --start=YYYY-MM-DD   Monday of the week (default: this week)
//     --compare=FILE       compare with a fixture (ids and meta ignored); exit 1 if different
//     --ttl=N              cache TTL in seconds for this run (0 = always ask Notion)
//     --clear-cache        delete the cache first
//     --sim-offline        pretend the network is down (Notion address refuses connections)
//     --sim-rename=PROP    pretend the Notion property PROP was renamed
//     --quiet              do not print the JSON
// The log lines (Notion requests, cache HIT/MISS/STALE) are shown on stderr.
// Tokens and PINs are never printed.

declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

require __DIR__ . '/../public/api/lib/data.php';

$opts = ['name' => 'Teste'];
foreach (array_slice($argv, 1) as $a) {
    if (preg_match('/^--([a-z-]+)(?:=(.*))?$/', $a, $m)) $opts[$m[1]] = $m[2] ?? true;
    else $opts['name'] = $a;
}
$GLOBALS['PAINEL_LOG_STDERR'] = true;
if (isset($opts['ttl'])) $GLOBALS['PAINEL_CACHE_TTL'] = (int) $opts['ttl'];
if (isset($opts['sim-offline'])) $GLOBALS['PAINEL_NOTION_BASE'] = 'https://127.0.0.1:9/v1';
if (isset($opts['sim-rename'])) $GLOBALS['PAINEL_PROP_RENAME'] = [$opts['sim-rename'] => $opts['sim-rename'] . ' (renomeada)'];
if (isset($opts['clear-cache'])) { painel_cache_clear(); fwrite(STDERR, "  cache apagado\n"); }

try {
    $clients = painel_clients()['data'];
    $client = null;
    foreach ($clients as $c) if ($c['name'] === $opts['name']) $client = $c;
    if (!$client) { fwrite(STDERR, "✗ Cliente \"{$opts['name']}\" não encontrado.\n"); exit(2); }

    $start = $opts['start'] ?? painel_monday_of(painel_today());
    if (!painel_is_monday($start)) { fwrite(STDERR, "✗ --start precisa ser uma segunda-feira.\n"); exit(2); }

    $week = painel_build_week(painel_client_data($client), $start);
} catch (NotionError $e) {
    fwrite(STDERR, "✗ ERRO ({$e->kind}): {$e->getMessage()}\n  → o endpoint responderia 502 notion_indisponivel\n");
    exit(1);
}

$json = json_encode($week, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
if (!isset($opts['quiet'])) echo $json, "\n";
fwrite(STDERR, sprintf("  meta: updatedAt=%s stale=%s\n", $week['meta']['updatedAt'], $week['meta']['stale'] ? 'true' : 'false'));

if (isset($opts['compare'])) {
    $norm = function (array $w): string {
        unset($w['meta'], $w['today']);
        array_walk_recursive($w, function (&$v, $k) { if ($k === 'id' || $k === 'brand') $v = '<id>'; });
        return json_encode($w, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    };
    $fixture = json_decode((string) file_get_contents($opts['compare']), true);
    $a = explode("\n", $norm($week));
    $b = explode("\n", $norm($fixture));
    if ($a === $b) { fwrite(STDERR, "✓ igual à fixture {$opts['compare']} (ids, meta e today ignorados)\n"); exit(0); }
    fwrite(STDERR, "✗ DIFERENTE da fixture:\n");
    for ($i = 0; $i < max(count($a), count($b)); $i++) {
        if (($a[$i] ?? '') !== ($b[$i] ?? '')) fwrite(STDERR, sprintf("  linha %d\n    php:     %s\n    fixture: %s\n", $i + 1, $a[$i] ?? '—', $b[$i] ?? '—'));
    }
    exit(1);
}
