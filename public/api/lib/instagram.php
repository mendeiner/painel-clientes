<?php
// Step 6.8: the calls to Instagram (Instagram API with Unified Login, the only one Meta gives new apps) and the look at the
// final file on Google Drive. No Facebook Page needed.
//   secrets.json "instagram": {"<brand page id, 32 hex>": {"user_id": "…", "token": "…"}}
//   The token (business system user) doesn't expire, but it stops if the client removes the app or moves the account to
//   another portfolio: the panel asks once a day whether it still works, for Saúde (6.3).
// Tokens go in headers / bodies and are never logged. Every call has a timeout. The video never passes through KingHost:
// Instagram fetches it from Drive; here only its type and size are read (1 byte).
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/pipeline.php';
require_once __DIR__ . '/envios.php';

const PAINEL_IG_VERSION = 'v27.0';
const PAINEL_IG_IMAGE_MAX = 8 * 1024 * 1024;
const PAINEL_IG_REEL_MAX = 300 * 1024 * 1024;
const PAINEL_IG_STORY_MAX = 100 * 1024 * 1024;

/**
 * A call that didn't work.
 *   fora     = Instagram or the network is down, too many calls, or the token was refused (counts for the circuit breaker)
 *   recusado = Instagram answered "no" to this post
 *   unknown  = no clear answer: the call may have worked
 *   denied   = the token was refused: it needs a new one
 * getCode() = Instagram's own error number (0 = none).
 */
final class InstagramError extends RuntimeException {
    public function __construct(string $msg, public readonly string $kind, public readonly bool $unknown = false, public readonly bool $denied = false, int $number = 0) { parent::__construct($msg, $number); }
}

function painel_ig_base(): string {
    // Test hook, ONLY under PHP's built-in server (tools/test_publicar.py)
    if (PHP_SAPI === 'cli-server' && ($t = getenv('PAINEL_TEST_INSTAGRAM'))) return $t;
    return 'https://graph.facebook.com';
}

function painel_ig_db(): PDO {
    static $ready = false;
    $db = painel_db();
    if (!$ready) {
        $db->exec('CREATE TABLE IF NOT EXISTS ig_accounts (brand TEXT PRIMARY KEY, seed TEXT NOT NULL, since INTEGER NOT NULL,
            checked INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 1,
            fails INTEGER NOT NULL DEFAULT 0, pause_until INTEGER NOT NULL DEFAULT 0, told INTEGER NOT NULL DEFAULT 0)');
        $ready = true;
    }
    return $db;
}

/**
 * The brands the panel may publish for: in "instagram" AND in "pipeline_brands" (the approval rules must be on too).
 * "since" = when the panel first saw the account: a post due before that is never published.
 * @return array<string, array> brand id => {brand, user, token, since, checked, ok, fails, pause_until, told}
 */
function painel_ig_accounts(): array {
    $cfg = painel_config()['instagram'] ?? null;
    if (!is_array($cfg)) return [];
    $out = [];
    foreach ($cfg as $brand => $a) {
        $brand = painel_id((string) $brand);
        if (!is_array($a) || !in_array($brand, painel_pipeline_brands(), true)) continue;
        $user = (string) ($a['user_id'] ?? '');
        $token = (string) ($a['token'] ?? '');
        if (!preg_match('/^\d{5,30}\z/', $user) || strlen($token) < 20) continue;
        $seed = hash('sha256', "$user|$token");
        $db = painel_ig_db();
        $row = painel_ig_row($brand);
        if ($row === null) {
            $db->prepare('INSERT INTO ig_accounts (brand, seed, since) VALUES (?, ?, ?)')
                ->execute([$brand, $seed, painel_now()->getTimestamp()]);
        } elseif ($row['seed'] !== $seed) {   // Bruno put a new token: use it, and close the breaker at once
            $db->prepare('UPDATE ig_accounts SET seed = ?, checked = 0, ok = 1, fails = 0, pause_until = 0, told = 0 WHERE brand = ?')
                ->execute([$seed, $brand]);
        }
        $row = painel_ig_row($brand);
        $out[$brand] = ['brand' => $brand, 'user' => $user, 'token' => $token]
            + array_map('intval', array_intersect_key($row, array_flip(['since', 'checked', 'ok', 'fails', 'pause_until', 'told'])));
    }
    return $out;
}

function painel_ig_row(string $brand): ?array {
    $st = painel_ig_db()->prepare('SELECT * FROM ig_accounts WHERE brand = ?');
    $st->execute([$brand]);
    return $st->fetch(PDO::FETCH_ASSOC) ?: null;
}

/** One call. @throws InstagramError */
function painel_ig_call(array $acc, string $method, string $path, array $params = []): array {
    $url = painel_ig_base() . '/' . ltrim($path, '/');
    if ($method === 'GET' && $params) $url .= '?' . http_build_query($params);
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method, CURLOPT_RETURNTRANSFER => true, CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 12,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $acc['token']],
    ]);
    if ($method === 'POST') curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($params));
    $raw = curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    if ($raw === false || $code === 0) throw new InstagramError('O Instagram não respondeu.', 'fora', true);
    $b = json_decode((string) $raw, true);
    if ($code === 200 && is_array($b)) return $b;
    $n = (int) ($b['error']['code'] ?? 0);
    painel_log('warn', "instagram $method " . preg_replace('/\d{5,}/', '#', $path) . " → $code (erro $n)");
    if ($n === 190 || $code === 401) throw new InstagramError('O Instagram recusou o acesso: o token foi cancelado ou perdeu a permissão.', 'fora', false, true);
    if ($code >= 500 || $code === 200) throw new InstagramError('O Instagram está com problemas.', 'fora', true);
    if ($code === 429 || in_array($n, [4, 17, 32, 613], true)) throw new InstagramError('O Instagram pediu para esperar (limite de chamadas).', 'fora');
    $why = $b['error']['error_user_msg'] ?? $b['error']['message'] ?? '';
    throw new InstagramError('O Instagram recusou o post' . (is_string($why) && $why !== '' ? ': ' . mb_substr($why, 0, 160) : '.'), 'recusado', number: $n);
}

/** Asks each account once a day whether its token still works (every hour while it doesn't) and tells Saúde (6.3). */
function painel_ig_check(array $accounts): void {
    $now = painel_now()->getTimestamp();
    $bad = 0;
    foreach ($accounts as $brand => $a) {
        $ok = $a['ok'];
        if ($a['pause_until'] <= $now && $a['checked'] <= $now - ($ok ? 86400 : 3600) && painel_job_time_left() > 7) {
            try {
                painel_ig_call($a, 'GET', PAINEL_IG_VERSION . "/{$a['user']}", ['fields' => 'username']);
                $ok = 1;
            } catch (InstagramError $e) {   // only a clear "no" counts: Instagram being down says nothing about the token
                if ($e->denied || $e->kind === 'recusado') $ok = 0;
            }
            painel_ig_db()->prepare('UPDATE ig_accounts SET checked = ?, ok = ? WHERE brand = ?')->execute([$now, $ok, $brand]);
        }
        if (!$ok) $bad++;
    }
    $dir = painel_data_dir() . '/saude';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    painel_file_write("$dir/instagram.json", (string) json_encode(['contas' => count($accounts), 'recusadas' => $bad]));
}

/** The address Instagram fetches the raw file from. (drive.google.com/uc answers a warning page for large files.) */
function painel_drive_raw_url(array $drive): string {
    $base = PHP_SAPI === 'cli-server' && ($t = getenv('PAINEL_TEST_DRIVE')) ? $t : 'https://drive.usercontent.google.com';
    return "$base/download?id={$drive['id']}&export=download&confirm=t" . ($drive['resourceKey'] ? "&resourcekey={$drive['resourceKey']}" : '');
}

/** Type and size of the file on Drive, reading 1 byte. type '' = not the file itself (not public, or deleted). null = Drive didn't answer. */
function painel_drive_look(string $url): ?array {
    $size = 0;
    $ch = curl_init($url);
    curl_setopt_array($ch, [
        CURLOPT_RETURNTRANSFER => false, CURLOPT_FOLLOWLOCATION => false, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => ['Range: bytes=0-0'],
        CURLOPT_WRITEFUNCTION => fn ($ch, string $d) => strlen($d) > 65536 ? 0 : strlen($d),
        CURLOPT_HEADERFUNCTION => function ($ch, string $h) use (&$size) {
            if (preg_match('~^Content-Range:\s*bytes\s+\d+-\d+/(\d+)~i', $h, $m)) $size = (int) $m[1];
            return strlen($h);
        },
    ]);
    curl_exec($ch);
    $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
    $type = strtolower(trim(explode(';', (string) curl_getinfo($ch, CURLINFO_CONTENT_TYPE))[0]));
    if ($code === 0 || $code === 429 || $code >= 500) return null;
    return $code === 206 && $size > 0 ? ['type' => $type, 'size' => $size] : ['type' => '', 'size' => 0];
}

/**
 * What Instagram needs for this post, or the reason it can't go out. Checked 15 min before the time, so Bruno can fix it.
 * @return array{params?: array, erro?: string, tente?: bool} tente = Drive didn't answer: try again
 */
function painel_ig_media(array $post): array {
    $ig = array_values(array_intersect(['IG Reel', 'IG Feed', 'IG Story'], $post['platforms']));
    if ($ig === ['IG Reel', 'IG Feed']) $ig = ['IG Reel'];   // a Reel also shows in the feed
    if (count($ig) !== 1) return ['erro' => 'O post tem mais de um formato do Instagram. Deixe um só na Plataforma.'];
    $kind = $ig[0];
    $sent = painel_envio_media($post['driveUrl'], $post['id']);   // "Postar": the file is in the panel, not on Drive
    if (isset($sent['erro'])) return $sent;
    $drive = $sent === null ? painel_drive_media($post['driveUrl']) : null;
    if ($sent === null && $drive === null) return ['erro' => 'Falta o link do arquivo no Link Drive.'];
    if (($drive['kind'] ?? '') === 'folder') return ['erro' => 'Link Drive é uma pasta. Cole o link do arquivo.'];
    $caption = trim(implode("\n\n", array_filter([$post['caption'], $post['hashtags']])));
    if ($kind !== 'IG Story') {
        if (mb_strlen($caption) > 2200) return ['erro' => 'Legenda + hashtags passam de 2200 caracteres.'];
        if (preg_match_all('/#[\p{L}\p{N}_]+/u', $caption) > 30) return ['erro' => 'O Instagram aceita até 30 hashtags.'];
    }
    $url = $sent['url'] ?? painel_drive_raw_url($drive);
    $f = $sent ?? painel_drive_look($url);
    if ($f === null) return ['erro' => 'O Google Drive não respondeu.', 'tente' => true];
    if ($f['type'] === '' || $f['type'] === 'text/html') return ['erro' => 'O arquivo não está público no Drive (ou foi apagado).'];
    $video = in_array($f['type'], ['video/mp4', 'video/quicktime'], true);
    $mb = (int) ceil($f['size'] / 1048576);
    if ($kind === 'IG Reel' && !$video) return ['erro' => 'Um Reel precisa de um vídeo MP4 ou MOV.'];
    if ($kind === 'IG Feed' && $video) return ['erro' => 'Vídeo no feed sai como Reel. Mude a Plataforma para IG Reel.'];
    if (!$video && $f['type'] !== 'image/jpeg') return ['erro' => 'O Instagram só aceita imagem JPG. Exporte de novo em JPG.'];
    $max = !$video ? PAINEL_IG_IMAGE_MAX : ($kind === 'IG Reel' ? PAINEL_IG_REEL_MAX : PAINEL_IG_STORY_MAX);
    if ($f['size'] > $max) return ['erro' => "O arquivo tem $mb MB e o limite do Instagram é " . intdiv($max, 1048576) . ' MB.'];
    $params = [$video ? 'video_url' : 'image_url' => $url];
    if ($kind === 'IG Reel') $params += ['media_type' => 'REELS', 'share_to_feed' => 'true'] + (isset($sent['capa']) ? ['cover_url' => $sent['capa']] : []);
    if ($kind === 'IG Story') $params += ['media_type' => 'STORIES'];
    elseif ($caption !== '') $params['caption'] = $caption;
    return ['params' => $params];
}
