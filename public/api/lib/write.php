<?php
// Safe write path: panel → Notion (step 2.1). Every client action (approve, suggest, request) goes through here.
//
//   $w = painel_write_begin('acao');            // POST only, X-Painel + same-origin Origin (required), valid session,
//                                              // 30 writes per hour per login, returns [client, body]
//   $page = painel_owned_page($w, 'Posts', $id) // the page is read FRESH from Notion (not the 60 s cache) and must
//                                              // belong to one of the login's brands → else 403 sem_permissao
//   painel_valid_text(...) / painel_valid_link(...)   // 422 entrada_invalida
//   notion_update_page(...) / notion_create_page(...)
//   painel_write_done($w, 'acao', $itemId)     // audit line + clears this account's cache
//
// Unknown id, trashed page, page of another client, page of another database: all the SAME 403 (reveal nothing).
// The audit log holds ids only (time, login id, action, item id), never text the client typed.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/session.php';

const PAINEL_WRITE_LIMIT = 30;     // writes …
const PAINEL_WRITE_WINDOW = 3600;  // … per hour, per login

/** Hosts a client may paste. Subdomains allowed (www., m., vm.tiktok.com …). */
const PAINEL_LINK_HOSTS = ['instagram.com', 'tiktok.com', 'youtube.com', 'youtu.be', 'pinterest.com', 'pin.it', 'drive.google.com'];

/** Starts a write: checks method, origin, session and the hourly limit. @return array{client: array, body: array} */
function painel_write_begin(string $action): array {
    painel_method(['POST']);
    painel_require_write_origin();
    [$client] = painel_require_session();
    painel_write_rate($client);
    $body = painel_json_body();
    if ($body === null) painel_error('parametro_invalido');
    return ['client' => $client, 'body' => $body, 'action' => $action];
}

/** 30 writes per hour per login (sliding window). Counted before the write, so failed attempts count too. */
function painel_write_rate(array $client): void {
    $dir = painel_data_dir() . '/ratelimit';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    $file = $dir . '/w_' . hash_hmac('sha256', "w|{$client['id']}", painel_hmac_key()) . '.json';
    $fh = fopen($file, 'c+');
    flock($fh, LOCK_EX);
    try {
        $now = time();
        $d = json_decode((string) stream_get_contents($fh), true);
        $times = array_values(array_filter((array) ($d['t'] ?? []), fn ($x) => is_int($x) && $x > $now - PAINEL_WRITE_WINDOW));
        if (count($times) >= PAINEL_WRITE_LIMIT) {
            $wait = max(1, min($times) + PAINEL_WRITE_WINDOW - $now);
            painel_log('warn', "escrita: limite de " . PAINEL_WRITE_LIMIT . "/h atingido (cliente {$client['id']})");
            painel_error('limite_acoes', ['retryAfter' => $wait], ["Retry-After: $wait"]);
        }
        $times[] = $now;
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode(['t' => $times]));
        fflush($fh);
    } finally {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

/**
 * The Notion page $id of database $db, read fresh, IF it belongs to this login's account
 * (its "Cliente" contains the login or one of its active brands). Otherwise 403 sem_permissao.
 */
function painel_owned_page(array $w, string $db, string $id): array {
    if (!preg_match('/^[0-9a-f]{32}$/', $id)) painel_error('parametro_invalido');
    $dsId = painel_id(painel_config()['data_sources'][$db] ?? '');
    try {
        $page = notion_request('GET', "/pages/$id");
    } catch (NotionError $e) {
        if (in_array($e->status, [400, 404], true)) { painel_write_denied($w, "$db $id não existe"); }
        throw $e;
    }
    $parent = $page['parent'] ?? [];
    $parentDs = painel_id((string) ($parent['data_source_id'] ?? ''));
    if ($dsId === '' || $parentDs !== $dsId) painel_write_denied($w, "$db $id é de outro banco");
    if (!empty($page['in_trash']) || !empty($page['archived'])) painel_write_denied($w, "$db $id está na lixeira");
    $rel = $page['properties'][P('Cliente')] ?? null;
    if (!is_array($rel) || ($rel['type'] ?? '') !== 'relation') {
        throw new NotionError("ESQUEMA: \"Cliente\" em $db não é uma relação. Rode tools/notion_schema_check.py.", 'schema');
    }
    $brands = array_map(fn ($b) => $b['id'], painel_account_brands($w['client']));
    if (!array_intersect(ids_of($rel['relation']), $brands)) painel_write_denied($w, "$db $id é de outro cliente");
    return $page;
}

function painel_write_denied(array $w, string $why): never {
    painel_log('warn', "escrita recusada ({$w['action']}, cliente {$w['client']['id']}): $why");
    painel_audit($w['client'], $w['action'], '-', 'recusada');
    painel_error('sem_permissao');
}

/** Text the client typed: trimmed, 1..$max characters (or empty when !$required). Else 422. */
function painel_valid_text(mixed $v, int $max, bool $required = true): ?string {
    if ($v === null && !$required) return null;
    if (!is_string($v)) painel_error('entrada_invalida', ['field' => 'text']);
    $s = trim(str_replace("\r\n", "\n", $v));
    $s = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s) ?? '';
    if ($s === '') {
        if ($required) painel_error('entrada_invalida', ['field' => 'text']);
        return null;
    }
    if (mb_strlen($s) > $max) painel_error('entrada_invalida', ['field' => 'text']);
    return $s;
}

/** A link the client pasted: https (http upgraded) on an allowed host, ≤ 500 chars. Else 422. */
function painel_valid_link(mixed $v, bool $required = true): ?string {
    if (($v === null || $v === '') && !$required) return null;
    if (!is_string($v)) painel_error('entrada_invalida', ['field' => 'link']);
    $s = trim($v);
    if (preg_match('~^http://~i', $s)) $s = 'https://' . substr($s, 7);
    if (strlen($s) > 500 || !preg_match('~^https://[^\s<>"]+$~i', $s)) painel_error('entrada_invalida', ['field' => 'link']);
    $u = parse_url($s);
    if (!$u || isset($u['user']) || isset($u['pass']) || isset($u['port'])) painel_error('entrada_invalida', ['field' => 'link']);
    $host = strtolower($u['host'] ?? '');
    foreach (PAINEL_LINK_HOSTS as $h) {
        if ($host === $h || str_ends_with($host, ".$h")) return $s;
    }
    painel_error('entrada_invalida', ['field' => 'link']);
}

// ── Notion writes ───────────────────────────────────────────────────────────
/** Notion rich_text value (split in ≤ 2000-char pieces, Notion's limit per piece). */
function notion_rich_text(?string $s): array {
    if ($s === null || $s === '') return [];
    return array_map(fn ($c) => ['type' => 'text', 'text' => ['content' => $c]], mb_str_split($s, 2000));
}

function notion_update_page(string $id, array $properties): array {
    return notion_request('PATCH', "/pages/$id", ['properties' => $properties]);
}

function notion_create_page(string $db, array $properties): array {
    $ds = painel_config()['data_sources'][$db] ?? '';
    if ($ds === '') throw new NotionError("config: data_sources.$db ausente em secrets.json", 'config');
    return notion_request('POST', '/pages', ['parent' => ['type' => 'data_source_id', 'data_source_id' => $ds], 'properties' => $properties]);
}

/** After a successful write: audit line + this account's cached posts/recordings dropped (the panel shows it now). */
function painel_write_done(array $w, string $itemId): void {
    painel_audit($w['client'], $w['action'], $itemId, 'ok');
    foreach (painel_account_brands($w['client']) as $b) {
        painel_cache_clear("posts_{$b['id']}");
        painel_cache_clear("gravacoes_{$b['id']}");
        painel_cache_clear("sugestoes_{$b['id']}");
    }
}

/** data/audit.log: time · login id · action · item id · result. Ids only. */
function painel_audit(array $client, string $action, string $itemId, string $result): void {
    $line = painel_now()->format('Y-m-d\TH:i:sP') . "\t{$client['id']}\t$action\t$itemId\t$result\n";
    @file_put_contents(painel_data_dir() . '/audit.log', $line, FILE_APPEND | LOCK_EX);
}
