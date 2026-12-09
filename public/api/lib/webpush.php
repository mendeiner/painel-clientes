<?php
// Web push to clients (step 3.3), with no library: PHP's openssl does the P-256 keys, ECDH, ES256 and AES-128-GCM.
//
//   painel_push_to_login($loginId, ['title' => …, 'body' => …, 'url' => '/painel/semana', 'tag' => …])
//
// Payload encryption: RFC 8291 (aes128gcm, RFC 8188). Server identity: VAPID (RFC 8292), JWT signed with ES256.
// Settings: secrets.json "vapid": {"public": <65-byte P-256 point, base64url>, "private": <32-byte d, base64url>,
// "subject": "mailto:…"}. No settings = push is off (push.php says enabled:false, the app hides the button).
//
// Subscriptions: data/push/<login id>.json, one list per LOGIN (an account with several brands gets its brands' news
// on the same phones). Only push-service hosts in PAINEL_PUSH_HOSTS are ever called: a client can't make the server
// send requests anywhere else. A subscription the push service says is gone (404 / 410) is removed.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/jobs.php';

const PAINEL_PUSH_HOSTS = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'];
const PAINEL_PUSH_HOST_SUFFIXES = ['.push.apple.com', '.notify.windows.com', '.push.services.mozilla.com'];
const PAINEL_PUSH_MAX_PER_LOGIN = 10;
const PAINEL_PUSH_TTL = 86400;   // the push service keeps an undelivered message for 1 day
// DER prefix of a P-256 SubjectPublicKeyInfo (the 65-byte point follows)
const PAINEL_P256_SPKI = '3059301306072a8648ce3d020106082a8648ce3d030107034200';

function b64u(string $s): string { return rtrim(strtr(base64_encode($s), '+/', '-_'), '='); }
function b64u_raw(string $s): string|false { return base64_decode(strtr($s, '-_', '+/') . str_repeat('=', (4 - strlen($s) % 4) % 4), true); }

function painel_vapid(): ?array {
    $v = painel_config()['vapid'] ?? null;
    if (!is_array($v)) return null;
    $pub = b64u_raw((string) ($v['public'] ?? ''));
    $d = b64u_raw((string) ($v['private'] ?? ''));
    if ($pub === false || strlen($pub) !== 65 || $pub[0] !== "\x04" || $d === false || strlen($d) !== 32) return null;
    if (!preg_match('~^(mailto:|https://)~', (string) ($v['subject'] ?? ''))) return null;
    return ['public' => $pub, 'd' => $d, 'subject' => $v['subject']];
}

// ── P-256 keys as PEM, from raw bytes ───────────────────────────────────────
function painel_p256_public_pem(string $point): string {
    return "-----BEGIN PUBLIC KEY-----\n" . chunk_split(base64_encode(hex2bin(PAINEL_P256_SPKI) . $point), 64, "\n") . "-----END PUBLIC KEY-----\n";
}

/** SEC 1 ECPrivateKey (RFC 5915) for P-256, from d (32 bytes) and the public point (65 bytes). */
function painel_p256_private_pem(string $d, string $point): string {
    $der = "\x30\x77\x02\x01\x01\x04\x20" . $d . "\xa0\x0a\x06\x08\x2a\x86\x48\xce\x3d\x03\x01\x07" . "\xa1\x44\x03\x42\x00" . $point;
    return "-----BEGIN EC PRIVATE KEY-----\n" . chunk_split(base64_encode($der), 64, "\n") . "-----END EC PRIVATE KEY-----\n";
}

/** A new P-256 key pair: ['d' => 32 bytes, 'public' => 65 bytes]. */
function painel_p256_new(): array {
    $opt = ['curve_name' => 'prime256v1', 'private_key_type' => OPENSSL_KEYTYPE_EC];
    $k = openssl_pkey_new($opt);
    if ($k === false && is_file($cnf = dirname(PHP_BINARY) . '/extras/ssl/openssl.cnf')) {
        $k = openssl_pkey_new($opt + ['config' => $cnf]);   // Windows PHP (local tests) doesn't find its openssl.cnf alone
    }
    if ($k === false) throw new RuntimeException('push: openssl não gerou a chave EC');
    $ec = openssl_pkey_get_details($k)['ec'];
    $pad = fn ($b) => str_pad($b, 32, "\0", STR_PAD_LEFT);
    return ['d' => $pad($ec['d']), 'public' => "\x04" . $pad($ec['x']) . $pad($ec['y'])];
}

/** DER ECDSA signature → the 64-byte r‖s that JWT ES256 wants. */
function painel_ecdsa_raw(string $der): string {
    $pos = 2;
    if ((ord($der[1]) & 0x80) !== 0) $pos += ord($der[1]) & 0x7f;
    $out = '';
    for ($i = 0; $i < 2; $i++) {
        $len = ord($der[$pos + 1]);
        $int = substr($der, $pos + 2, $len);
        $out .= str_pad(ltrim($int, "\0"), 32, "\0", STR_PAD_LEFT);
        $pos += 2 + $len;
    }
    return $out;
}

// ── RFC 8291 ────────────────────────────────────────────────────────────────
/**
 * Encrypts $plain for one subscription. $salt and $as (the sender's one-time key pair) are only passed by the test
 * vector check; normally both are new for every message.
 */
function painel_push_encrypt(string $plain, string $uaPublic, string $auth, ?string $salt = null, ?array $as = null): string {
    $as ??= painel_p256_new();
    $salt ??= random_bytes(16);
    $secret = openssl_pkey_derive(painel_p256_public_pem($uaPublic), painel_p256_private_pem($as['d'], $as['public']), 32);
    if ($secret === false || strlen($secret) !== 32) throw new RuntimeException('push: ECDH falhou (chave do aparelho inválida?)');
    $ikm = hash_hkdf('sha256', $secret, 32, "WebPush: info\0" . $uaPublic . $as['public'], $auth);
    $cek = hash_hkdf('sha256', $ikm, 16, "Content-Encoding: aes128gcm\0", $salt);
    $nonce = hash_hkdf('sha256', $ikm, 12, "Content-Encoding: nonce\0", $salt);
    $tag = '';
    $cipher = openssl_encrypt($plain . "\x02", 'aes-128-gcm', $cek, OPENSSL_RAW_DATA, $nonce, $tag, '', 16);
    if ($cipher === false) throw new RuntimeException('push: AES-GCM falhou');
    return $salt . pack('N', 4096) . chr(65) . $as['public'] . $cipher . $tag;
}

/** VAPID "Authorization" header for one push service origin. */
function painel_vapid_header(array $vapid, string $endpoint): string {
    $u = parse_url($endpoint);
    $aud = $u['scheme'] . '://' . $u['host'] . (isset($u['port']) ? ':' . $u['port'] : '');
    $input = b64u(json_encode(['typ' => 'JWT', 'alg' => 'ES256'])) . '.'
        . b64u(json_encode(['aud' => $aud, 'exp' => time() + 12 * 3600, 'sub' => $vapid['subject']], JSON_UNESCAPED_SLASHES));
    $der = '';
    if (!openssl_sign($input, $der, painel_p256_private_pem($vapid['d'], $vapid['public']), OPENSSL_ALGO_SHA256)) {
        throw new RuntimeException('push: assinatura VAPID falhou');
    }
    return 'vapid t=' . $input . '.' . b64u(painel_ecdsa_raw($der)) . ', k=' . b64u($vapid['public']);
}

// ── subscriptions ───────────────────────────────────────────────────────────
function painel_push_host_ok(string $endpoint): bool {
    $u = parse_url($endpoint);
    if (!$u || ($u['scheme'] ?? '') !== 'https' || isset($u['user']) || isset($u['pass'])) {
        // tests only (PHP's built-in server): a local fake push service
        $test = PHP_SAPI === 'cli-server' ? (string) getenv('PAINEL_TEST_PUSH_ORIGIN') : '';
        return $test !== '' && str_starts_with($endpoint, $test . '/');
    }
    $host = strtolower($u['host'] ?? '');
    if (isset($u['port']) && $u['port'] !== 443) return false;
    if (in_array($host, PAINEL_PUSH_HOSTS, true)) return true;
    foreach (PAINEL_PUSH_HOST_SUFFIXES as $s) if (str_ends_with($host, $s)) return true;
    return false;
}

/** A browser's PushSubscription JSON → the stored shape, or null if anything is off. */
function painel_push_valid_sub(mixed $s): ?array {
    if (!is_array($s) || !is_string($s['endpoint'] ?? null) || !is_array($s['keys'] ?? null)) return null;
    $endpoint = $s['endpoint'];
    if (strlen($endpoint) > 1000 || !painel_push_host_ok($endpoint)) return null;
    $p256 = b64u_raw((string) ($s['keys']['p256dh'] ?? ''));
    $auth = b64u_raw((string) ($s['keys']['auth'] ?? ''));
    if ($p256 === false || strlen($p256) !== 65 || $p256[0] !== "\x04" || $auth === false || strlen($auth) !== 16) return null;
    return ['endpoint' => $endpoint, 'p256dh' => b64u($p256), 'auth' => b64u($auth)];
}

function painel_push_file(string $loginId): string {
    $dir = painel_data_dir() . '/push';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    return "$dir/" . preg_replace('/[^0-9a-f]/', '', $loginId) . '.json';
}

/** Read-modify-write of one login's list under a lock. $fn gets the list and returns the new one. */
function painel_push_edit(string $loginId, callable $fn): array {
    $fh = fopen(painel_push_file($loginId), 'c+');
    flock($fh, LOCK_EX);
    try {
        $list = json_decode((string) stream_get_contents($fh), true);
        $list = $fn(is_array($list) ? $list : []);
        ftruncate($fh, 0);
        rewind($fh);
        fwrite($fh, json_encode(array_values($list), JSON_UNESCAPED_SLASHES));
        fflush($fh);
        return $list;
    } finally {
        flock($fh, LOCK_UN);
        fclose($fh);
    }
}

function painel_push_subs(string $loginId): array {
    $f = painel_push_file($loginId);
    $list = is_file($f) ? json_decode((string) file_get_contents($f), true) : [];
    return is_array($list) ? $list : [];
}

/** Logins that have at least one subscription (for the cron rules). */
function painel_push_logins(): array {
    $out = [];
    foreach (glob(painel_data_dir() . '/push/*.json') ?: [] as $f) {
        $list = json_decode((string) file_get_contents($f), true);
        if (is_array($list) && $list) $out[] = basename($f, '.json');
    }
    return $out;
}

function painel_push_subscribe(string $loginId, array $sub): void {
    painel_push_edit($loginId, function (array $list) use ($sub) {
        $list = array_values(array_filter($list, fn ($x) => ($x['endpoint'] ?? '') !== $sub['endpoint']));
        $list[] = $sub + ['since' => painel_now()->format('Y-m-d\TH:i:sP')];
        return array_slice($list, -PAINEL_PUSH_MAX_PER_LOGIN);   // the oldest phone goes first
    });
}

function painel_push_unsubscribe(string $loginId, string $endpoint): void {
    painel_push_edit($loginId, fn (array $list) => array_values(array_filter($list, fn ($x) => ($x['endpoint'] ?? '') !== $endpoint)));
}

// ── sending ─────────────────────────────────────────────────────────────────
/** One push to one subscription. @return int the push service's HTTP status (0 = no connection) */
function painel_push_send(array $vapid, array $sub, string $payload): int {
    if (!painel_push_host_ok($sub['endpoint'])) return 0;
    $body = painel_push_encrypt($payload, b64u_raw($sub['p256dh']), b64u_raw($sub['auth']));
    $ch = curl_init($sub['endpoint']);
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => $body,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_CONNECTTIMEOUT => 5,
        CURLOPT_TIMEOUT => 8,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS | (PHP_SAPI === 'cli-server' ? CURLPROTO_HTTP : 0),
        CURLOPT_HTTPHEADER => [
            'Authorization: ' . painel_vapid_header($vapid, $sub['endpoint']),
            'Content-Encoding: aes128gcm',
            'Content-Type: application/octet-stream',
            'TTL: ' . PAINEL_PUSH_TTL,
            // high: every panel push is a message the client should see now. With 'normal', Android (Doze) and iOS
            // (low power) may hold it while the phone is idle; seen live 2026-12-09 (test push arrived, Notion's didn't).
            'Urgency: high',
        ],
    ]);
    curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    curl_close($ch);
    return $code;
}

/**
 * Sends $msg to every phone of one login. Gone subscriptions (404 / 410) are removed.
 * @return array{sent: int, gone: int, failed: int}
 */
function painel_push_to_login(string $loginId, array $msg): array {
    $out = ['sent' => 0, 'gone' => 0, 'failed' => 0];
    $vapid = painel_vapid();
    if ($vapid === null) return $out;
    $payload = json_encode(['title' => $msg['title'], 'body' => $msg['body'] ?? '', 'url' => $msg['url'] ?? '/painel/',
        'tag' => $msg['tag'] ?? null], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    $gone = [];
    foreach (painel_push_subs($loginId) as $sub) {
        try {
            $code = painel_push_send($vapid, $sub, $payload);
        } catch (Throwable $e) {
            painel_log('warn', 'push: ' . $e->getMessage());
            $code = 0;
        }
        if ($code >= 200 && $code < 300) $out['sent']++;
        elseif ($code === 404 || $code === 410) { $gone[] = $sub['endpoint']; $out['gone']++; }
        else $out['failed']++;
    }
    if ($gone) {
        painel_push_edit($loginId, fn (array $list) => array_values(array_filter($list, fn ($x) => !in_array($x['endpoint'] ?? '', $gone, true))));
        painel_log('info', 'push: ' . count($gone) . " aparelho(s) do login $loginId saíram (inscrição expirada)");
    }
    return $out;
}
