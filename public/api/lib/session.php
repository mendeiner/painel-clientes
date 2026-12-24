<?php
// Access: private link token + 4-digit PIN → signed session cookie (step 1.3).
//
// Cookie painel_s = base64url(payload) "." base64url(HMAC-SHA256(payload, hmac_key))
//   payload = {"v":1,"c":<client id>,"e":<expiry unix>,"f":<fingerprint>}
//   f = first 16 bytes of HMAC(hmac_key, "fp|<client id>|<Token>|<PIN>")
// So: changing the PIN (or the Token) in Notion logs out every phone, and the cookie
// reveals nothing about the PIN even though it is not encrypted.
// Unticking "Ativo" blocks access at the next cache refresh (≤ 60 s).
//
// Brute force: 5 wrong PINs within 15 min for one token STRING → 429 for 15 min, even with
// the right PIN. Counted per token string (hashed), so an unknown token behaves exactly like
// a real one, and no token is ever written to disk.
//
// Step 1.13: one login address + a 6-digit code ("Código" in Notion), no link. The code alone says who the
// client is, so wrong codes are counted for EVERYONE together (one counter, not per phone or per code):
// 10 wrong codes within 15 min → the code login pauses 15 min for everybody, and Bruno gets an alert.
// Guessing one of N codes then takes ~1,000,000 / N tries ≈ years at ≤ 960 tries a day. Phones already
// logged in are not affected. A code session's cookie has "m":"c" and its fingerprint is over the code,
// so changing the code logs those phones out; link sessions keep the old fingerprint (nobody logged out).

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/http.php';
require_once __DIR__ . '/data.php';

const PAINEL_COOKIE = 'painel_s';
const PAINEL_SESSION_DAYS = 90;
const PAINEL_MAX_TRIES = 5;
const PAINEL_LOCK_SECONDS = 900;

function painel_hmac_key(): string {
    $k = painel_config()['hmac_key'] ?? '';
    if (strlen($k) < 32) throw new NotionError('config: hmac_key ausente ou curto em secrets.json', 'config');
    return $k;
}
function b64u_enc(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64u_dec(string $s): string|false { return base64_decode(strtr($s, '-_', '+/'), true); }

function painel_fingerprint(array $client, string $method = 'l'): string {
    $what = $method === 'c' ? "fpc|{$client['id']}|" . ($client['code'] ?? '') : "fp|{$client['id']}|{$client['token']}|{$client['pin']}";
    return b64u_enc(substr(hash_hmac('sha256', $what, painel_hmac_key(), true), 0, 16));
}

function painel_cookie_secure(): bool {
    $host = strtolower(explode(':', $_SERVER['HTTP_HOST'] ?? '')[0]);
    return !in_array($host, ['localhost', '127.0.0.1'], true); // dev runs on plain http
}
function painel_set_cookie(string $value, int $expires): void {
    setcookie(PAINEL_COOKIE, $value, [
        'expires' => $expires, 'path' => '/painel/', 'secure' => painel_cookie_secure(),
        'httponly' => true, 'samesite' => 'Lax',
    ]);
}
function painel_clear_cookie(): void {
    painel_set_cookie('', time() - 3600);
}

/** @param string $method 'l' = private link + PIN, 'c' = the one login address + code (1.13) */
function painel_issue_session(array $client, string $method = 'l'): int {
    $exp = time() + PAINEL_SESSION_DAYS * 86400;
    $p = ['v' => 1, 'c' => $client['id'], 'e' => $exp, 'f' => painel_fingerprint($client, $method)];
    if ($method === 'c') $p['m'] = 'c';
    $payload = b64u_enc(json_encode($p));
    $sig = b64u_enc(hash_hmac('sha256', $payload, painel_hmac_key(), true));
    painel_set_cookie("$payload.$sig", $exp);
    return $exp;
}

/**
 * Reads and checks the cookie against the CURRENT client list.
 * Returns [client, expiry] or calls painel_error (401 sem_sessao / 403 acesso_suspenso).
 */
function painel_require_session(): array {
    // 6.2 "Ver como cliente": api/ver.php already checked Bruno's admin session and that this is a GET, then picked the
    // client. Anything but GET is refused here too (belt and braces: no write can happen as the client).
    if (isset($GLOBALS['PAINEL_VIEW_AS'])) {
        if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET') painel_error('sem_permissao');
        return [$GLOBALS['PAINEL_VIEW_AS'], time() + 3600];
    }
    $raw = $_COOKIE[PAINEL_COOKIE] ?? '';
    $parts = explode('.', $raw);
    $deny = function (string $why) use ($raw): never {
        if ($raw !== '') { painel_log('info', "sessão recusada: $why"); painel_clear_cookie(); }
        painel_error('sem_sessao');
    };
    if (count($parts) !== 2) $deny('formato');
    [$payload, $sig] = $parts;
    $expected = b64u_enc(hash_hmac('sha256', $payload, painel_hmac_key(), true));
    if (!hash_equals($expected, $sig)) $deny('assinatura inválida');
    $p = json_decode((string) b64u_dec($payload), true);
    if (!is_array($p) || ($p['v'] ?? 0) !== 1 || !is_string($p['c'] ?? null) || !is_int($p['e'] ?? null) || !is_string($p['f'] ?? null)) $deny('conteúdo');
    if ($p['e'] < time()) $deny('expirada');
    $method = ($p['m'] ?? 'l') === 'c' ? 'c' : 'l';

    $client = null;
    foreach (painel_clients()['data'] as $c) if ($c['id'] === $p['c']) $client = $c;
    if (!$client) $deny('cliente não existe mais');
    if ($method === 'c' && !preg_match('/^\d{6}$/', $client['code'] ?? '')) $deny('código apagado');
    if (!hash_equals(painel_fingerprint($client, $method), $p['f'])) $deny($method === 'c' ? 'código mudou' : 'PIN ou Token mudou');
    if (!$client['active']) {
        painel_log('info', 'sessão recusada: cliente inativo');
        painel_clear_cookie();
        painel_error('acesso_suspenso');
    }
    return [$client, $p['e']];
}

// ── brute-force limit (per token string) ───────────────────────────────────
function painel_rl_file(string $token): string {
    $dir = painel_data_dir() . '/ratelimit';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    return $dir . '/' . hash_hmac('sha256', "rl|$token", painel_hmac_key()) . '.json';
}
/** Locks one token's counter (a lock file in data/locks, 2.7). Keep the handle until the attempt is over. @return resource */
function painel_rl_lock(string $file) {
    $fh = fopen(painel_lock_file($file), 'c');
    flock($fh, LOCK_EX);
    return $fh;
}
/** Reads the state (call while holding painel_rl_lock). Not critical: damaged = start counting again. @return array{fails: int[], lockedUntil: int} */
function painel_rl_read(string $file): array {
    $d = painel_json_read($file, [], false);
    $now = time();
    $fails = array_values(array_filter((array) ($d['fails'] ?? []), fn ($t) => is_int($t) && $t > $now - PAINEL_LOCK_SECONDS));
    return ['fails' => $fails, 'lockedUntil' => (int) ($d['lockedUntil'] ?? 0)];
}
/** Writes the state whole (null = cleared). Call while holding painel_rl_lock. */
function painel_rl_write(string $file, ?array $state): void {
    painel_file_write($file, $state === null ? '' : (string) json_encode($state));
}

function painel_locked_error(int $until): never {
    $wait = max(1, $until - time());
    painel_error('bloqueado', ['retryAfter' => $wait], ["Retry-After: $wait"]);
}

/** POST session.php body → session (or 401/429). */
function painel_login(string $token, string $pin): array {
    $file = painel_rl_file($token);
    $fh = painel_rl_lock($file); // one attempt at a time per token: no racing past the limit
    try {
        $rl = painel_rl_read($file);
        if ($rl['lockedUntil'] > time()) painel_locked_error($rl['lockedUntil']);

        $match = null;
        foreach (painel_clients()['data'] as $c) {
            // compare every client in constant time, also for unknown tokens
            $ok = hash_equals($c['token'], $token) & hash_equals($c['pin'], $pin);
            if ($ok && $c['token'] !== '' && $c['active']) $match = $c;
        }
        if ($match) {
            painel_rl_write($file, null); // success clears the counter
            $exp = painel_issue_session($match);
            painel_log('info', 'login ok');
            return [$match, $exp];
        }

        $rl['fails'][] = time();
        if (count($rl['fails']) >= PAINEL_MAX_TRIES) {
            $rl = ['fails' => [], 'lockedUntil' => time() + PAINEL_LOCK_SECONDS];
            painel_rl_write($file, $rl);
            painel_log('warn', 'login: 5 erros, bloqueado por 15 min');
            painel_locked_error($rl['lockedUntil']);
        }
        painel_rl_write($file, $rl);
        painel_log('info', 'login: PIN ou link incorreto');
        painel_error('pin_invalido', ['triesLeft' => PAINEL_MAX_TRIES - count($rl['fails'])]);
    } finally {
        // painel_error() exits: PHP then releases the lock when the request ends.
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

// ── step 1.13: the one login address + 6-digit code ────────────────────────
const PAINEL_CODE_MAX_FAILS = 10;   // wrong codes within PAINEL_LOCK_SECONDS, counted for everyone together

/** The ONE counter of wrong codes (a fixed file: it says nothing about who tried). */
function painel_code_rl_file(): string {
    $dir = painel_data_dir() . '/ratelimit';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    return "$dir/codigo.json";
}

/** POST session.php {"code"} → session (or 401 codigo_invalido / 429 bloqueado). */
function painel_login_code(string $code): array {
    $file = painel_code_rl_file();
    $fh = painel_rl_lock($file);
    try {
        $rl = painel_rl_read($file);
        if ($rl['lockedUntil'] > time()) painel_locked_error($rl['lockedUntil']);

        $matches = [];
        foreach (painel_clients()['data'] as $c) {
            // compare every client in constant time; a client without a code never matches
            $ok = hash_equals(str_pad((string) ($c['code'] ?? ''), 6, "\0"), $code);
            if ($ok && preg_match('/^\d{6}$/', $c['code'] ?? '')) $matches[] = $c;
        }
        if (count($matches) > 1) {
            // Two clients with the same code: nobody gets in with it (it would be a coin toss). Bruno must fix Notion.
            painel_log('error', 'login: o mesmo código está em ' . count($matches) . ' clientes. Dê um código diferente a cada um (gerar_acesso.py).');
            $matches = [];
        }
        $match = $matches[0] ?? null;
        if ($match && !$match['active']) {
            painel_log('info', 'login por código: cliente inativo');
            painel_error('acesso_suspenso');   // a right code: not counted as a guess
        }
        if ($match) {
            $exp = painel_issue_session($match, 'c');
            painel_log('info', 'login ok (código)');
            return [$match, $exp];   // success does NOT clear the shared counter: a guesser can't reset it by logging in
        }

        $rl['fails'][] = time();
        if (count($rl['fails']) >= PAINEL_CODE_MAX_FAILS) {
            $n = count($rl['fails']);
            $rl = ['fails' => [], 'lockedUntil' => time() + PAINEL_LOCK_SECONDS];
            painel_rl_write($file, $rl);
            painel_log('warn', "login por código: $n erros em 15 min, pausado por 15 min (para todos)");
            painel_code_locked_alert($n);
            painel_locked_error($rl['lockedUntil']);
        }
        painel_rl_write($file, $rl);
        painel_log('info', 'login: código incorreto');
        painel_error('codigo_invalido');
    } finally {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

/** Tells Bruno (email if set up, and a push to his phone if he turned them on). Never stops the answer. */
function painel_code_locked_alert(int $fails): void {
    try {
        require_once __DIR__ . '/mail.php';
        painel_alert('login_bloqueado', ['fails' => $fails]);
    } catch (Throwable $e) {
        painel_log('warn', 'login: alerta por e-mail falhou: ' . get_class($e));
    }
    try {
        require_once __DIR__ . '/admin.php';
        painel_admin_notify(['title' => 'Painel: muitos códigos errados', 'body' => "$fails códigos errados em 15 min. O login por código ficou pausado 15 min.", 'tag' => 'login-bloqueado']);
    } catch (Throwable $e) {
        painel_log('warn', 'login: aviso no celular falhou: ' . get_class($e));
    }
}

/** The Session object of docs/API.md. */
function painel_session_body(array $client, int $exp): array {
    require_once __DIR__ . '/resultados.php';
    $q = 'brunoedita.com.br/painel/api/ics.php?t=' . $client['icsToken'];
    return [
        'client' => ['name' => $client['name'], 'logoUrl' => $client['logoUrl']],
        'brands' => array_map(fn ($b) => ['key' => $b['id'], 'name' => $b['name'], 'color' => $b['color']], painel_account_brands($client)),
        'calendar' => ['httpsUrl' => "https://$q", 'webcalUrl' => "webcal://$q"],
        'numeros' => painel_resultados_brands($client) !== [],   // 6.9.5.5: show the "Resultados" page?
        'expiresAt' => (new DateTimeImmutable("@$exp"))->setTimezone(new DateTimeZone(PAINEL_TZ))->format('Y-m-d\TH:i:sP'),
    ];
}
