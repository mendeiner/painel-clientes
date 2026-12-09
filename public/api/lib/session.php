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

function painel_fingerprint(array $client): string {
    return b64u_enc(substr(hash_hmac('sha256', "fp|{$client['id']}|{$client['token']}|{$client['pin']}", painel_hmac_key(), true), 0, 16));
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

function painel_issue_session(array $client): int {
    $exp = time() + PAINEL_SESSION_DAYS * 86400;
    $payload = b64u_enc(json_encode(['v' => 1, 'c' => $client['id'], 'e' => $exp, 'f' => painel_fingerprint($client)]));
    $sig = b64u_enc(hash_hmac('sha256', $payload, painel_hmac_key(), true));
    painel_set_cookie("$payload.$sig", $exp);
    return $exp;
}

/**
 * Reads and checks the cookie against the CURRENT client list.
 * Returns [client, expiry] or calls painel_error (401 sem_sessao / 403 acesso_suspenso).
 */
function painel_require_session(): array {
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

    $client = null;
    foreach (painel_clients()['data'] as $c) if ($c['id'] === $p['c']) $client = $c;
    if (!$client) $deny('cliente não existe mais');
    if (!hash_equals(painel_fingerprint($client), $p['f'])) $deny('PIN ou Token mudou');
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
/** Reads the state through the already-locked handle. @return array{fails: int[], lockedUntil: int} */
function painel_rl_read($fh): array {
    rewind($fh);
    $d = json_decode((string) stream_get_contents($fh), true);
    $now = time();
    $fails = array_values(array_filter((array) ($d['fails'] ?? []), fn ($t) => is_int($t) && $t > $now - PAINEL_LOCK_SECONDS));
    return ['fails' => $fails, 'lockedUntil' => (int) ($d['lockedUntil'] ?? 0)];
}
function painel_rl_write($fh, ?array $state): void {
    ftruncate($fh, 0);
    rewind($fh);
    if ($state !== null) fwrite($fh, json_encode($state));
    fflush($fh);
}

function painel_locked_error(int $until): never {
    $wait = max(1, $until - time());
    painel_error('bloqueado', ['retryAfter' => $wait], ["Retry-After: $wait"]);
}

/** POST session.php body → session (or 401/429). */
function painel_login(string $token, string $pin): array {
    $file = painel_rl_file($token);
    $fh = fopen($file, 'c+');
    flock($fh, LOCK_EX); // one attempt at a time per token: no racing past the limit
    try {
        $rl = painel_rl_read($fh);
        if ($rl['lockedUntil'] > time()) painel_locked_error($rl['lockedUntil']);

        $match = null;
        foreach (painel_clients()['data'] as $c) {
            // compare every client in constant time, also for unknown tokens
            $ok = hash_equals($c['token'], $token) & hash_equals($c['pin'], $pin);
            if ($ok && $c['token'] !== '' && $c['active']) $match = $c;
        }
        if ($match) {
            painel_rl_write($fh, null); // success clears the counter
            $exp = painel_issue_session($match);
            painel_log('info', 'login ok');
            return [$match, $exp];
        }

        $rl['fails'][] = time();
        if (count($rl['fails']) >= PAINEL_MAX_TRIES) {
            $rl = ['fails' => [], 'lockedUntil' => time() + PAINEL_LOCK_SECONDS];
            painel_rl_write($fh, $rl);
            painel_log('warn', 'login: 5 erros, bloqueado por 15 min');
            painel_locked_error($rl['lockedUntil']);
        }
        painel_rl_write($fh, $rl);
        painel_log('info', 'login: PIN ou link incorreto');
        painel_error('pin_invalido', ['triesLeft' => PAINEL_MAX_TRIES - count($rl['fails'])]);
    } finally {
        // painel_error() exits: PHP then releases the lock when the request ends.
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

/** The Session object of docs/API.md. */
function painel_session_body(array $client, int $exp): array {
    $q = 'brunoedita.com.br/painel/api/ics.php?t=' . $client['icsToken'];
    return [
        'client' => ['name' => $client['name'], 'logoUrl' => $client['logoUrl']],
        'brands' => array_map(fn ($b) => ['key' => $b['id'], 'name' => $b['name'], 'color' => $b['color']], painel_account_brands($client)),
        'calendar' => ['httpsUrl' => "https://$q", 'webcalUrl' => "webcal://$q"],
        'expiresAt' => (new DateTimeImmutable("@$exp"))->setTimezone(new DateTimeZone(PAINEL_TZ))->format('Y-m-d\TH:i:sP'),
    ];
}
