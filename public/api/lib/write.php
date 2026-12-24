<?php
// Safe write path: panel → Notion (step 2.1). Every client action (approve, suggest, request) goes through here.
//
//   $w = painel_write_begin('acao');            // POST only, X-Painel + same-origin Origin (required), valid session,
//                                              // 30 writes per hour per login, returns [client, body]
//   $page = painel_owned_page($w, 'Posts', $id) // the page is read FRESH from Notion (not the 60 s cache) and must
//                                              // belong to the login or one of its brands, also read fresh
//                                              // (Ativo + Conta) → else 403 sem_permissao
//   painel_valid_text(...) / painel_valid_link(...)   // 422 entrada_invalida
//   notion_update_page(...) / notion_create_page(...)
//   painel_write_done($w, $itemId[, $page, $db]) // audit line + the account's cache patched with what Notion now holds
//                                              // (or marked to fetch again); never deleted, so R9's stale copy stays
//
// Unknown id, trashed page, page of another client, page of another database: all the SAME 403 (reveal nothing).
// The audit log holds ids only (time, login id, action, item id), never text the client typed.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/session.php';

const PAINEL_WRITE_LIMIT = 30;     // writes …
const PAINEL_WRITE_WINDOW = 3600;  // … per hour, per login
const PAINEL_WRITE_MAX_BODY = 16384;

/** Hosts a client may paste. Subdomains allowed (www., m., vm.tiktok.com …). */
const PAINEL_LINK_HOSTS = ['instagram.com', 'tiktok.com', 'youtube.com', 'youtu.be', 'pinterest.com', 'pin.it', 'drive.google.com'];

/** Starts a write: checks method, origin, session and the hourly limit. @return array{client: array, body: array} */
function painel_write_begin(string $action): array {
    painel_method(['POST']);
    painel_require_write_origin();
    [$client] = painel_require_session();
    painel_write_rate($client);
    // Own body cap: a 1000-character comment (emoji = 4 bytes, pasted control characters = 6 bytes as \u00XX) can pass
    // the 4 KB the read endpoints allow. Too large means the text is too long (422), not a malformed request.
    $raw = file_get_contents('php://input');
    if ($raw !== false && strlen($raw) > PAINEL_WRITE_MAX_BODY) painel_error('entrada_invalida', ['field' => 'text']);
    $body = painel_json_body(PAINEL_WRITE_MAX_BODY);
    if ($body === null) painel_error('parametro_invalido');
    return ['client' => $client, 'body' => $body, 'action' => $action];
}

/** 30 writes per hour per login (sliding window). Counted before the write, so failed attempts count too. */
/** $kind / $limit: a separate budget for writes that never reach Notion (6.5 Datas do ano: 37 answers in one sitting). */
function painel_write_rate(array $client, string $kind = 'w', int $limit = PAINEL_WRITE_LIMIT): void {
    $dir = painel_data_dir() . '/ratelimit';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    $file = $dir . "/{$kind}_" . hash_hmac('sha256', "$kind|{$client['id']}", painel_hmac_key()) . '.json';
    // 2.7: written whole; not critical (a damaged counter starts again). Over the limit ends the request, nothing written.
    painel_json_update($file, function (array &$d) use ($client, $limit): void {
        $now = time();
        $times = array_values(array_filter((array) ($d['t'] ?? []), fn ($x) => is_int($x) && $x > $now - PAINEL_WRITE_WINDOW));
        if (count($times) >= $limit) {
            $wait = max(1, min($times) + PAINEL_WRITE_WINDOW - $now);
            painel_log('warn', "escrita: limite de $limit/h atingido (cliente {$client['id']})");
            painel_error('limite_acoes', ['retryAfter' => $wait], ["Retry-After: $wait"]);
        }
        $times[] = $now;
        $d = ['t' => $times];
    }, false);
}

/**
 * The Notion page $id of database $db, read fresh, IF it belongs to this login's account
 * (its "Cliente" contains the login or one of its active brands). Otherwise 403 sem_permissao.
 */
function painel_owned_page(array $w, string $db, string $id): array {
    if (!preg_match('/^[0-9a-f]{32}\z/', $id)) painel_error('parametro_invalido'); // \z: "$" would accept a trailing newline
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
    foreach (array_unique(ids_of($rel['relation'])) as $cid) {
        if (painel_id($cid) === $w['client']['id'] || painel_brand_of_live($w['client'], $cid)) return $page;
    }
    painel_write_denied($w, "$db $id é de outro cliente");
}

/**
 * Is client page $cid, read FRESH from Notion, an active brand of this login (its Conta = the login)? Same rule as
 * painel_account_brands, but not from the 60 s cache: a brand Bruno just deactivated or moved to another account
 * must not stay writable.
 */
function painel_brand_of_live(array $login, string $cid): bool {
    try {
        $pg = notion_request('GET', '/pages/' . painel_id($cid));
    } catch (NotionError $e) {
        if (in_array($e->status, [400, 404], true)) return false;
        throw $e;
    }
    $ds = painel_id(painel_config()['data_sources']['Clientes'] ?? '');
    if ($ds === '' || painel_id((string) ($pg['parent']['data_source_id'] ?? '')) !== $ds) return false;
    if (!empty($pg['in_trash']) || !empty($pg['archived'])) return false;
    if (!prop($pg, 'Ativo', 'checkbox', 'Clientes')) return false;
    return (ids_of(prop($pg, 'Conta', 'relation', 'Clientes'))[0] ?? null) === $login['id'];
}

/** body.brand for a write that CREATES a page (2.3, 2.4): default the login itself; malformed → 400. Check it with painel_require_brand. */
function painel_brand_param(array $w): string {
    $brand = $w['body']['brand'] ?? $w['client']['id'];
    if (!is_string($brand) || !preg_match('/^[0-9a-f]{32}\z/', $brand)) painel_error('parametro_invalido');
    return $brand;
}

/** The login itself, or one of its active brands read LIVE from Notion. Otherwise 403 sem_permissao (all cases alike). */
function painel_require_brand(array $w, string $brand): void {
    if ($brand !== $w['client']['id'] && !painel_brand_of_live($w['client'], $brand)) {
        painel_write_denied($w, "marca $brand não é desta conta");
    }
}

// ── send key (step 2.6): a send repeated on a bad connection creates ONE page ─────────────────────────────
// The form makes one random key when it opens and sends it with every try (body "key"). data/envios.json keeps, per
// HMAC(login | action | key): when it was claimed and the created page's id. Never the client's text. Kept 7 days.
// A form from an older app (no key) works as before.
const PAINEL_SEND_KEY_DAYS = 7;
const PAINEL_SEND_PENDING = 60;   // s: a claim with no page after this is treated as dead (the PHP run was killed)
const PAINEL_SEND_WAIT = 8.0;     // s: a repeat waits this long for a first send that is still running

/** body.key → its hash, or null (no key: older app). Malformed → 400. */
function painel_send_key(array $w): ?string {
    $k = $w['body']['key'] ?? null;
    if ($k === null) return null;
    if (!is_string($k) || !preg_match('/^[A-Za-z0-9_-]{16,64}$/', $k)) painel_error('parametro_invalido');
    return hash_hmac('sha256', "envio|{$w['client']['id']}|{$w['action']}|$k", painel_hmac_key());
}

function painel_send_file(): string {
    return painel_data_dir() . '/envios.json';
}

/**
 * Claims a send. @return null = first time: go ahead and create (then painel_send_done / painel_send_release), or the
 * id of the page the first send created (= a repeat: create nothing). A first send still running is waited for up to
 * PAINEL_SEND_WAIT seconds; still running after that → 502 (the client tries again and then gets the first answer).
 */
function painel_send_claim(string $h): ?string {
    $until = microtime(true) + PAINEL_SEND_WAIT;
    while (true) {
        $r = painel_json_update(painel_send_file(), function (array &$d) use ($h): string {
            $now = time();
            $d = array_filter($d, fn ($e) => is_array($e) && ($e['t'] ?? 0) > $now - PAINEL_SEND_KEY_DAYS * 86400);
            $e = $d[$h] ?? null;
            if ($e !== null && isset($e['id'])) return 'id:' . $e['id'];
            if ($e !== null && $e['t'] > $now - PAINEL_SEND_PENDING) return 'pendente';
            $d[$h] = ['t' => $now];
            return 'novo';
        }, false);   // not critical: a damaged file is started again (worst case, one duplicate)
        if ($r === 'novo') return null;
        if (str_starts_with($r, 'id:')) return substr($r, 3);
        if (microtime(true) >= $until) {
            painel_log('warn', 'envio repetido enquanto o primeiro ainda roda: 502, o cliente tenta de novo');
            painel_error('notion_indisponivel');
        }
        usleep(400000);
    }
}

/** The first send created $id: repeats now get this page. */
function painel_send_done(string $h, string $id): void {
    painel_json_update(painel_send_file(), function (array &$d) use ($h, $id): void {
        $d[$h] = ['t' => time(), 'id' => $id];
    }, false);
}

/** The first send failed (nothing created): a repeat may try again. */
function painel_send_release(string $h): void {
    painel_json_update(painel_send_file(), function (array &$d) use ($h): void {
        unset($d[$h]);
    }, false);
}

/** The page a first send created, read live (to answer a repeat like the first time). null if it can't be read. */
function painel_send_page(string $id): ?array {
    try {
        $pg = notion_request('GET', '/pages/' . $id);
        return isset($pg['properties']) && empty($pg['in_trash']) ? $pg : null;
    } catch (Throwable $e) {
        painel_log('warn', 'envio repetido: página criada não pôde ser lida (' . get_class($e) . '); item = null');
        return null;
    }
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
    // Browsers read "\" as "/" in https URLs, parse_url doesn't: https://evil.com\.instagram.com/x would open evil.com.
    if (str_contains($s, '\\')) painel_error('entrada_invalida', ['field' => 'link']);
    $u = parse_url($s);
    if (!$u || isset($u['user']) || isset($u['pass']) || isset($u['port'])) painel_error('entrada_invalida', ['field' => 'link']);
    $host = strtolower($u['host'] ?? '');
    if (!preg_match('/^[a-z0-9.-]+\z/', $host)) painel_error('entrada_invalida', ['field' => 'link']);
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

/** $children = blocks of the page's body (6.11: notes only Bruno reads). */
function notion_create_page(string $db, array $properties, array $children = []): array {
    $ds = painel_config()['data_sources'][$db] ?? '';
    if ($ds === '') throw new NotionError("config: data_sources.$db ausente em secrets.json", 'config');
    return notion_request('POST', '/pages', ['parent' => ['type' => 'data_source_id', 'data_source_id' => $ds], 'properties' => $properties]
        + ($children ? ['children' => $children] : []));
}

/**
 * After a successful write: audit line + the cache brought up to date, never deleted (the old copy stays the stale
 * fallback, R9). $page = the page of database $db (Posts, Gravações or Sugestões) as Notion returned it after the write
 * (PATCH or POST /pages answer): its row goes straight into the cache. Without it, this account's
 * posts/recordings/suggestions are marked to be fetched again.
 */
function painel_write_done(array $w, string $itemId, ?array $page = null, string $db = 'Posts'): void {
    painel_audit($w['client'], $w['action'], $itemId, 'ok');
    $synced = $page !== null && match ($db) {
        'Sugestões' => painel_cache_sync_suggestion($page),
        'Gravações' => painel_cache_sync_recording($page),
        default => painel_cache_sync_post($page),
    };
    if ($synced) return;
    try {
        $brands = painel_account_brands($w['client']);
    } catch (NotionError $e) {   // the write already happened: don't turn it into an error
        painel_log('warn', "cache: lista de marcas indisponível ({$e->kind}); só o login {$w['client']['id']} marcado para reler");
        $brands = [$w['client']];
    }
    foreach ($brands as $b) {
        painel_cache_expire("posts_{$b['id']}");
        painel_cache_expire("gravacoes_{$b['id']}");
        painel_cache_expire("sugestoes_{$b['id']}");
    }
}

/**
 * Puts a Posts page, as Notion holds it now, into the posts cache of every client in its "Cliente".
 * Also used when nothing was written but the live page differs from the cache (e.g. Bruno moved it on).
 * @return bool false if the page couldn't be read as a post (then nothing was patched)
 */
function painel_cache_sync_post(array $page): bool {
    return painel_cache_sync_rows($page, 'Posts', 'posts_', 'painel_post_row');
}

/**
 * Step 2.3: a Sugestões page just created → into the suggestions cache of its client, so "Minhas sugestões" shows it at
 * once, even while Notion's query results don't have the new page yet. @return bool false = not patched (read it again)
 */
function painel_cache_sync_suggestion(array $page): bool {
    return painel_cache_sync_rows($page, 'Sugestões', 'sugestoes_', 'painel_suggestion_row');
}

/** Step 2.4: a Gravações page just changed (remarcação) or created (pedido) → into the recordings cache of its clients. */
function painel_cache_sync_recording(array $page): bool {
    return painel_cache_sync_rows($page, 'Gravações', 'gravacoes_', 'painel_recording_row');
}

function painel_cache_sync_rows(array $page, string $db, string $prefix, callable $toRow): bool {
    try {
        $row = $toRow($page);
        $clients = ids_of(prop($page, 'Cliente', 'relation', $db));
    } catch (Throwable $e) {
        painel_log('warn', "cache: página de $db sem as propriedades esperadas (" . $e->getMessage() . '); o cache será relido');
        return false;
    }
    foreach (array_unique(array_map('painel_id', $clients)) as $cid) painel_cache_patch($prefix . $cid, [$row]);
    return true;
}

/** data/audit.log: time · login id · action · item id · result. Ids only. */
function painel_audit(array $client, string $action, string $itemId, string $result): void {
    $line = painel_now()->format('Y-m-d\TH:i:sP') . "\t{$client['id']}\t$action\t$itemId\t$result\n";
    @file_put_contents(painel_data_dir() . '/audit.log', $line, FILE_APPEND | LOCK_EX);
}
