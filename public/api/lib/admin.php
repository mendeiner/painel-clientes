<?php
// Bruno's own access (step 3.6): the "Pedidos" page and his notifications (3.7).
//
// secrets.json "admin": {"token": "<32–64 letters/digits>", "pin": "<4 digits>"}. No "admin" = everything here is off
// (admin.php answers 404 as if it didn't exist). Bruno's link: https://brunoedita.com.br/painel/a/<token>.
//
// A separate cookie (painel_a), signed with the same hmac_key but a different payload kind ("k":"adm"), so a client
// cookie can never act as Bruno and Bruno's cookie never opens a client calendar. Changing the token or the PIN in
// secrets.json logs Bruno out everywhere (same fingerprint rule as the clients). Wrong PINs count against the same
// per-token limit as the clients' (5 per 15 min).
//
// Bruno's "login id" is 32 zeros: never a Notion id, and safe as a file name for push subscriptions and rate limits.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/session.php';
require_once __DIR__ . '/requests.php';
require_once __DIR__ . '/jobs.php';    // painel_notion_url

const PAINEL_ADMIN_ID = '00000000000000000000000000000000';
const PAINEL_ADMIN_COOKIE = 'painel_a';
const PAINEL_ADMIN_DAYS = 90;
const PAINEL_PENDING = ['Solicitada pelo cliente', 'Pedido de remarcação'];

/** Bruno as a "client" record for the shared helpers (fingerprint, rate limits, audit, push). null = admin off. */
function painel_admin(): ?array {
    $a = painel_config()['admin'] ?? null;
    if (!is_array($a)) return null;
    $token = (string) ($a['token'] ?? '');
    $pin = (string) ($a['pin'] ?? '');
    if (!preg_match('/^[A-Za-z0-9]{32,64}$/', $token) || !preg_match('/^\d{4}$/', $pin)) return null;
    return ['id' => PAINEL_ADMIN_ID, 'name' => 'Bruno', 'token' => $token, 'pin' => $pin, 'active' => true];
}

function painel_admin_or_404(): array {
    $a = painel_admin();
    if ($a === null) painel_error('nao_encontrado');
    return $a;
}

function painel_admin_set_cookie(string $value, int $expires): void {
    setcookie(PAINEL_ADMIN_COOKIE, $value, [
        'expires' => $expires, 'path' => '/painel/', 'secure' => painel_cookie_secure(), 'httponly' => true, 'samesite' => 'Lax',
    ]);
}

/** POST {action:login, token, pin}. Same 401 / 429 as the client login; the token is compared in constant time. */
function painel_admin_login(array $admin, mixed $token, mixed $pin): int {
    if (!is_string($token) || !preg_match('/^[A-Za-z0-9]{1,64}$/', $token) || !is_string($pin) || !preg_match('/^\d{4}$/', $pin)) {
        painel_error('parametro_invalido');
    }
    $file = painel_rl_file($token);
    $fh = painel_rl_lock($file);
    try {
        $rl = painel_rl_read($file);
        if ($rl['lockedUntil'] > time()) painel_locked_error($rl['lockedUntil']);
        if (hash_equals($admin['token'], $token) & hash_equals($admin['pin'], $pin)) {
            painel_rl_write($file, null);
            $exp = time() + PAINEL_ADMIN_DAYS * 86400;
            $payload = b64u_enc(json_encode(['v' => 1, 'k' => 'adm', 'e' => $exp, 'f' => painel_fingerprint($admin)]));
            painel_admin_set_cookie("$payload." . b64u_enc(hash_hmac('sha256', "adm|$payload", painel_hmac_key(), true)), $exp);
            painel_log('info', 'admin: login ok');
            return $exp;
        }
        $rl['fails'][] = time();
        if (count($rl['fails']) >= PAINEL_MAX_TRIES) {
            $rl = ['fails' => [], 'lockedUntil' => time() + PAINEL_LOCK_SECONDS];
            painel_rl_write($file, $rl);
            painel_log('warn', 'admin: 5 erros, bloqueado por 15 min');
            painel_locked_error($rl['lockedUntil']);
        }
        painel_rl_write($file, $rl);
        painel_log('info', 'admin: PIN ou link incorreto');
        painel_error('pin_invalido', ['triesLeft' => PAINEL_MAX_TRIES - count($rl['fails'])]);
    } finally {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

/** Bruno's session or 401 sem_sessao (or 404 when admin is off). @return array{0: array, 1: int} [admin, expiry] */
function painel_require_admin(): array {
    $admin = painel_admin_or_404();
    $raw = $_COOKIE[PAINEL_ADMIN_COOKIE] ?? '';
    $parts = explode('.', $raw);
    $deny = function (string $why) use ($raw): never {
        if ($raw !== '') { painel_log('info', "admin: sessão recusada: $why"); painel_admin_set_cookie('', time() - 3600); }
        painel_error('sem_sessao');
    };
    if (count($parts) !== 2) $deny('formato');
    [$payload, $sig] = $parts;
    if (!hash_equals(b64u_enc(hash_hmac('sha256', "adm|$payload", painel_hmac_key(), true)), $sig)) $deny('assinatura inválida');
    $p = json_decode((string) b64u_dec($payload), true);
    if (!is_array($p) || ($p['v'] ?? 0) !== 1 || ($p['k'] ?? '') !== 'adm' || !is_int($p['e'] ?? null) || !is_string($p['f'] ?? null)) $deny('conteúdo');
    if ($p['e'] < time()) $deny('expirada');
    if (!hash_equals(painel_fingerprint($admin), $p['f'])) $deny('PIN ou token mudou');
    return [$admin, $p['e']];
}

/** Every open request of every client, read live from Notion (not the 60 s cache), oldest first. */
function painel_admin_requests(): array {
    $filter = ['or' => array_map(fn ($s) => ['property' => P('Status'), 'select' => ['equals' => $s]], PAINEL_PENDING)];
    $pages = notion_query_all('Gravações', $filter, array_map('P', [...PROPS['Gravações'], 'Pedido do cliente']));
    $names = [];
    foreach (painel_clients()['data'] as $c) $names[$c['id']] = $c['name'];
    $out = [];
    foreach ($pages as $pg) {
        $r = painel_recording_row($pg);
        if (!in_array($r['status'], PAINEL_PENDING, true)) continue;
        $text = txt($pg, 'Pedido do cliente', 'rich_text', 'Gravações');
        $brands = array_values(array_filter(array_map(fn ($id) => $names[$id] ?? null, ids_of(prop($pg, 'Cliente', 'relation', 'Gravações')))));
        $out[] = [
            'id' => $r['id'],
            'kind' => $r['status'] === 'Pedido de remarcação' ? 'remarcacao' : 'nova',
            'brand' => $brands[0] ?? 'Sem cliente',
            'title' => $r['title'],
            'start' => $r['start'],
            'end' => $r['end'],
            'address' => $r['address'],
            'request' => $text,
            'options' => painel_parse_options($text),
            'createdAt' => $r['createdAt'],
            'notionUrl' => painel_notion_url($r['id']),
        ];
    }
    usort($out, fn ($a, $b) => strcmp((string) $a['createdAt'], (string) $b['createdAt']));
    return $out;
}

/** The fresh Gravações page $id, only if it is an open request. Otherwise 409-like answer: result "ja_respondido". */
function painel_admin_pending_page(string $id): ?array {
    if (!preg_match('/^[0-9a-f]{32}\z/', $id)) painel_error('parametro_invalido');
    try {
        $page = notion_request('GET', "/pages/$id");
    } catch (NotionError $e) {
        if (in_array($e->status, [400, 404], true)) return null;
        throw $e;
    }
    if (!empty($page['in_trash']) || !empty($page['archived'])) return null;
    $ds = painel_id(painel_config()['data_sources']['Gravações'] ?? '');
    if ($ds === '' || painel_id((string) ($page['parent']['data_source_id'] ?? '')) !== $ds) return null;
    $status = prop($page, 'Status', 'select', 'Gravações')['name'] ?? null;
    return in_array($status, PAINEL_PENDING, true) ? $page : null;
}

// ── step 3.7: a push to Bruno's phones when a client asks for a recording or a reschedule ──────────────────────────
/** Sent AFTER the client already has its answer (like the alert emails). One try: the email and the Pedidos page stay. */
function painel_admin_notify(array $msg): void {
    if (painel_admin() === null) return;
    require_once __DIR__ . '/webpush.php';
    if (painel_vapid() === null || !painel_push_subs(PAINEL_ADMIN_ID)) return;
    register_shutdown_function(function () use ($msg) {
        if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
        elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
        try {
            $r = painel_push_to_login(PAINEL_ADMIN_ID, $msg + ['url' => '/painel/admin', 'tag' => 'pedido']);
            painel_log('info', "admin: aviso de pedido → {$r['sent']} aparelho(s)");
        } catch (Throwable $e) {
            painel_log('warn', 'admin: aviso de pedido falhou: ' . get_class($e));
        }
    });
}
