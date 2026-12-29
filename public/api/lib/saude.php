<?php
// Step 6.3 "Saúde": is the machine working? Read from small files only (no Notion), so the cron can check every minute.
//   cron       data/cron_last.json (written by every cron.php run). Red: never ran, last run > 10 min ago, or it failed.
//              Also red: one of the two clocks stopped while the other still calls (data/saude/relogio_*.json, 3.2).
//   pc         data/saude/pc.json {"at": ISO} — the PC worker's last check-in (written from step 6.7). Red: > 30 min.
//   tarefas    data/saude/tarefas.json {"esperando": n, "rodando": n, "travou": [{"id","title"}]} (from step 6.6).
//              Red: anything Travou (each one is its own row in Precisa de você).
//   notion     today's Notion failures in data/painel.log (5xx / network). Red: 3 or more today.
//   instagram  data/saude/instagram.json {"contas": n, "recusadas": n} (from step 6.8). Red: Instagram refused a token.
// A file that doesn't exist yet = "desligado" (that part isn't built / set up yet), never red.
// The cron job "saude" sends Bruno ONE push when something turns red that wasn't red on the last run (not one per item,
// and not again every minute). Back to normal and red again → a new push.
declare(strict_types=1);
require_once __DIR__ . '/jobs.php';

const PAINEL_SAUDE_CRON_MIN = 10;
const PAINEL_SAUDE_CLOCK2_MIN = 360;   // GitHub starts its runs late, sometimes by hours
const PAINEL_SAUDE_PC_MIN = 30;
const PAINEL_SAUDE_NOTION_ERRORS = 3;

function painel_saude_file(string $name): string {
    return painel_data_dir() . "/saude/$name.json";
}

function painel_saude_read(string $file): ?array {
    if (!is_file($file)) return null;
    try { return painel_json_read($file, [], false); } catch (Throwable) { return []; }
}

/** Minutes since an ISO time, or null when it can't be read. */
function painel_saude_age(mixed $iso): ?int {
    if (!is_string($iso)) return null;
    try { $t = new DateTimeImmutable($iso); } catch (Throwable) { return null; }
    return intdiv(painel_now()->getTimestamp() - $t->getTimestamp(), 60);
}

function painel_saude_since(int $min): string {
    if ($min < 60) return "há $min min";
    if ($min < 48 * 60) return 'há ' . intdiv($min, 60) . ' h';
    return 'há ' . intdiv($min, 1440) . ' dias';
}

/** Today's Notion failures in painel.log (server errors and network failures). */
function painel_saude_notion_errors(): int {
    $file = painel_data_dir() . '/painel.log';
    if (!is_file($file)) return 0;
    $today = painel_now()->format('Y-m-d');
    $n = 0;
    foreach (@file($file, FILE_IGNORE_NEW_LINES) ?: [] as $line) {
        if (!str_starts_with($line, $today)) continue;
        if (preg_match('/ notion \S+ \S+ → (5\d\d|falha de rede)/u', $line)) $n++;
    }
    return $n;
}

/** The stopped clocks: key => in words, the main one first. [] = both fine, or one that never called yet. */
function painel_saude_clocks(): array {
    $cfg = painel_config() ?? [];
    if (strlen((string) ($cfg['cron_key_github'] ?? '')) < 32) return [];
    $out = [];
    $age = fn (string $c) => painel_saude_age(painel_saude_read(painel_saude_file("relogio_$c"))['at'] ?? null);
    $main = $age('principal');
    if ($main !== null && $main > PAINEL_SAUDE_CRON_MIN) $out['relogio_principal'] = 'O relógio principal (cron-job.org) parou ' . painel_saude_since($main) . '. O reserva chama só de vez em quando.';
    $second = $age('reserva');
    if ($second !== null && $second > PAINEL_SAUDE_CLOCK2_MIN) $out['relogio_reserva'] = 'O relógio reserva (GitHub) não chama ' . painel_saude_since($second) . '.';
    return $out;
}

/**
 * The 5 checks, always in this order: [{key, state: ok|vermelho|desligado, detail}] + the Travou tasks.
 * @return array{checks: list<array>, travou: list<array{id:string,title:string}>}
 */
function painel_saude(): array {
    $checks = [];
    $add = function (string $key, string $state, string $detail) use (&$checks) { $checks[] = ['key' => $key, 'state' => $state, 'detail' => $detail]; };

    $c = painel_saude_read(painel_data_dir() . '/cron_last.json');
    $age = painel_saude_age($c['at'] ?? null);
    if ($c === null || $age === null) $add('cron', 'vermelho', 'O cron ainda não rodou.');
    elseif ($age > PAINEL_SAUDE_CRON_MIN) $add('cron', 'vermelho', 'Último cron ' . painel_saude_since($age) . '.');
    elseif (($c['ok'] ?? true) === false) $add('cron', 'vermelho', 'O último cron teve erro.');
    elseif ($why = painel_saude_clocks()) $add('cron', 'vermelho', implode(' ', $why));
    else $add('cron', 'ok', 'Último cron ' . ($age < 1 ? 'agora há pouco' : painel_saude_since($age)) . '.');

    $pc = painel_saude_read(painel_saude_file('pc'));
    $age = painel_saude_age($pc['at'] ?? null);
    if ($pc === null) $add('pc', 'desligado', 'Ainda não instalado (etapa 6.7).');
    elseif ($age === null || $age > PAINEL_SAUDE_PC_MIN) $add('pc', 'vermelho', 'O computador não dá sinal ' . ($age === null ? 'faz tempo' : painel_saude_since($age)) . '.');
    else $add('pc', 'ok', 'O computador deu sinal ' . ($age < 1 ? 'agora há pouco' : painel_saude_since($age)) . '.');

    $t = painel_saude_read(painel_saude_file('tarefas'));
    $travou = [];
    foreach ((array) ($t['travou'] ?? []) as $x) {
        if (is_array($x) && is_string($x['id'] ?? null) && $x['id'] !== '') {
            $travou[] = ['id' => mb_substr($x['id'], 0, 64), 'title' => mb_substr(is_string($x['title'] ?? null) && $x['title'] !== '' ? $x['title'] : 'Tarefa', 0, 120)];
        }
    }
    if ($t === null) $add('tarefas', 'desligado', 'A fila de tarefas chega na etapa 6.6.');
    else {
        $txt = sprintf('%d esperando · %d rodando · %d travou', (int) ($t['esperando'] ?? 0), (int) ($t['rodando'] ?? 0), count($travou));
        $add('tarefas', $travou ? 'vermelho' : 'ok', $txt . '.');
    }

    $n = painel_saude_notion_errors();
    $add('notion', $n >= PAINEL_SAUDE_NOTION_ERRORS ? 'vermelho' : 'ok', $n === 0 ? 'Nenhuma falha hoje.' : ($n === 1 ? '1 falha hoje.' : "$n falhas hoje."));

    $ig = painel_saude_read(painel_saude_file('instagram'));
    if ($ig === null) $add('instagram', 'desligado', 'Ainda não ligado (etapa 6.8).');
    else {
        $bad = is_int($ig['recusadas'] ?? null) ? $ig['recusadas'] : -1;
        $n = (int) ($ig['contas'] ?? 0);
        if ($bad < 0) $add('instagram', 'vermelho', 'Não sei se o acesso ao Instagram funciona.');
        elseif ($bad > 0) $add('instagram', 'vermelho', 'O Instagram recusou o acesso de ' . ($bad === 1 ? '1 conta' : "$bad contas") . '. Gere um token novo.');
        else $add('instagram', 'ok', 'Acesso funcionando em ' . ($n === 1 ? '1 conta.' : "$n contas."));
    }
    return ['checks' => $checks, 'travou' => $travou];
}

const PAINEL_SAUDE_LABEL = ['cron' => 'Cron', 'pc' => 'Computador', 'tarefas' => 'Tarefas', 'notion' => 'Notion', 'instagram' => 'Instagram'];

/** What is red now, as stable keys: "cron" (the cron itself), "relogio_…" (one of its clocks), "travou:<id>", … (tarefas red = its Travou tasks). */
function painel_saude_red(array $s): array {
    $keys = [];
    $clocks = painel_saude_clocks();
    foreach ($s['checks'] as $c) if ($c['key'] === 'cron' && $clocks && $c['detail'] === implode(' ', $clocks)) {   // each clock apart: one already told must not hide the other
        foreach ($clocks as $k => $why) $keys[$k] = "Cron: $why";
    } elseif ($c['state'] === 'vermelho' && $c['key'] !== 'tarefas') $keys[$c['key']] = PAINEL_SAUDE_LABEL[$c['key']] . ': ' . $c['detail'];
    foreach ($s['travou'] as $t) $keys['travou:' . $t['id']] = 'Travou: ' . $t['title'];
    return $keys;
}

/** cron job "saude" (and n8n every 15 min, $cron = false): ONE push to Bruno when something new turned red. Answer: counts only. */
function painel_job_saude(bool $cron = true): array {
    require_once __DIR__ . '/admin.php';
    $red = painel_saude_red(painel_saude());
    if ($cron) {   // the cron is running right now: a stopped cron can't report itself, n8n's call does (6.9.8)
        unset($red['cron']);
        foreach (painel_saude_clocks() as $k => $why) $red[$k] = "Cron: $why";   // … or the other clock's visit (3.2)
    }
    $file = painel_data_dir() . '/saude_avisado.json';
    $before = painel_json_read($file, [], false);
    $new = array_diff_key($red, array_flip(array_values(array_filter($before, 'is_string'))));
    $out = ['vermelhos' => count($red), 'novos' => count($new), 'enviados' => 0];
    if ($new && painel_admin() !== null) {
        require_once __DIR__ . '/webpush.php';
        if (painel_vapid() !== null && painel_push_subs(PAINEL_ADMIN_ID)) {
            $n = count($red);
            $r = painel_push_to_login(PAINEL_ADMIN_ID, [
                'title' => $n === 1 ? 'Painel: 1 coisa precisa de você' : "Painel: $n coisas precisam de você",
                'body' => implode(' · ', array_slice(array_values($new), 0, 3)) . (count($new) > 3 ? ' …' : ''),
                'url' => '/painel/admin/precisa', 'tag' => 'saude',
            ]);
            $out['enviados'] = $r['sent'];
        }
    }
    // a clock already told stays told while the stopped cron covers it
    $told = array_intersect(array_keys(painel_saude_clocks()), array_filter($before, 'is_string'));
    painel_file_write($file, (string) json_encode(array_values(array_unique([...array_keys($red), ...$told]))));
    return $out;
}
