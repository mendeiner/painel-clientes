<?php
// "Postar" (Hoje → Postar), a Story or a Reel: a finished video or photo goes from Bruno's phone to the panel, and from here to
// Instagram, with every PC off. Nothing is edited here. The publishing itself stays in publicar.php (never twice, Pausar).
//   Table "envios", one row per file:  recebendo → criando (the Notion page is being made) → pronto      side: cancelado
//   The file: data/envios/<id>.bin, sent in pieces of up to 1 MB, so a weak signal resumes and no host upload limit counts.
//   A Reel may have a cover (JPG), sent the same way: data/envios/<id>-capa.bin, served by the same address + &capa=1.
//   Instagram fetches it from arquivo.php with a secret in the address. That address is the post's "Link Drive".
// One file = one post: if a lost answer ever leaves two Notion pages with the same file, only the one saved here goes out.
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/pipeline.php';

const PAINEL_ENVIO_URL = 'https://brunoedita.com.br/painel/api/arquivo.php?f=';
const PAINEL_ENVIO_PART = 1024 * 1024;
const PAINEL_ENVIO_VIDEO_MAX = 100 * 1024 * 1024;   // Instagram's limit for a Story
const PAINEL_ENVIO_REEL_MAX = 300 * 1024 * 1024;    // …and for a Reel
const PAINEL_ENVIO_IMAGE_MAX = 8 * 1024 * 1024;
const PAINEL_ENVIO_TOTAL = 1024 * 1024 * 1024;      // every file kept here, together
const PAINEL_ENVIO_DAYS_AHEAD = 60;

function painel_envio_db(): PDO {
    static $ready = false;
    $db = painel_db();
    if (!$ready) {
        $db->exec("CREATE TABLE IF NOT EXISTS envios (id TEXT PRIMARY KEY, segredo TEXT NOT NULL, chave TEXT NOT NULL UNIQUE,
            brand TEXT NOT NULL, titulo TEXT NOT NULL, tamanho INTEGER NOT NULL, tipo TEXT NOT NULL DEFAULT '',
            estado TEXT NOT NULL DEFAULT 'recebendo', pedido TEXT, due INTEGER NOT NULL DEFAULT 0, post TEXT, criado INTEGER NOT NULL)");
        $have = array_column($db->query('PRAGMA table_info(envios)')->fetchAll(PDO::FETCH_ASSOC), 'name');
        foreach (['formato' => "TEXT NOT NULL DEFAULT 'story'", 'legenda' => "TEXT NOT NULL DEFAULT ''", 'capa' => 'INTEGER NOT NULL DEFAULT 0', 'pedido_inicio' => 'TEXT'] as $col => $def) {   // capa = its size, 0 = none; pedido_inicio = the time asked when it was sent ("pedido" follows later moves)
            if (!in_array($col, $have, true)) $db->exec("ALTER TABLE envios ADD COLUMN $col $def");
        }
        $ready = true;
    }
    return $db;
}

function painel_envio_row(string $id): ?array {
    $st = painel_envio_db()->prepare('SELECT * FROM envios WHERE id = ?');
    $st->execute([$id]);
    return $st->fetch(PDO::FETCH_ASSOC) ?: null;
}

function painel_envio_file(string $id, bool $cover = false): string {
    $dir = painel_data_dir() . '/envios';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    return "$dir/$id" . ($cover ? '-capa' : '') . '.bin';
}

function painel_envio_unlink(string $id): void {
    @unlink(painel_envio_file($id));
    @unlink(painel_envio_file($id, true));
}

function painel_envio_size(string $id, bool $cover = false): int {
    $f = painel_envio_file($id, $cover);
    clearstatcache(true, $f);
    return is_file($f) ? (int) filesize($f) : 0;
}

function painel_envio_refuse(string $message, int $status = 422, array $extra = []): never {
    painel_json($status, ['error' => $status === 409 ? 'conflito' : 'entrada_invalida', 'message' => $message] + $extra);
}

/** What the first bytes say the file is. '' = nothing Instagram takes. */
function painel_envio_type(string $file): string {
    $h = (string) @file_get_contents($file, false, null, 0, 12);
    if (str_starts_with($h, "\xFF\xD8\xFF")) return 'image/jpeg';
    if (substr($h, 4, 4) !== 'ftyp') return '';
    $brand = substr($h, 8, 4);
    if (in_array($brand, ['heic', 'heix', 'hevc', 'mif1', 'msf1', 'avif'], true)) return '';   // iPhone photos, not video
    return $brand === 'qt  ' ? 'video/quicktime' : 'video/mp4';
}

/** null = now; else "YYYY-MM-DDTHH:MM" in São Paulo, from now to 60 days ahead. @return int|null timestamp */
function painel_envio_when(mixed $v): ?int {
    if ($v === null) return null;
    if (!is_string($v) || !preg_match('/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d\z/', $v, $m) || !painel_valid_date($m[1])) painel_error('parametro_invalido');
    $t = (new DateTimeImmutable($v, new DateTimeZone(PAINEL_TZ)))->getTimestamp();
    $now = painel_now()->getTimestamp();
    if ($t < $now - 60) painel_envio_refuse('Esse horário já passou. Escolha outro ou use "Agora".');
    if ($t > $now + PAINEL_ENVIO_DAYS_AHEAD * 86400) painel_envio_refuse('Escolha uma data nos próximos ' . PAINEL_ENVIO_DAYS_AHEAD . ' dias.');
    return $t;
}

/** The minute a file goes out. "Now" files of one brand go out one minute apart, in the order they were sent. */
function painel_envio_due(string $brand, string $id, ?int $asked): int {
    if ($asked !== null) return $asked;
    $now = painel_now()->getTimestamp();
    $minute = $now - $now % 60;
    $st = painel_envio_db()->prepare("SELECT MAX(due) FROM envios WHERE brand = ? AND id <> ? AND estado = 'pronto' AND pedido IS NULL AND due BETWEEN ? AND ?");
    $st->execute([$brand, $id, $minute, $minute + 1800]);
    $last = (int) $st->fetchColumn();
    return $last ? $last + 60 : $minute;
}

function painel_envio_date(int $due): string {
    return (new DateTimeImmutable("@$due"))->setTimezone(new DateTimeZone(PAINEL_TZ))->format('Y-m-d\TH:i:sP');
}

/**
 * The time each waiting post has now. It can be moved outside Postar (the post's page, Notion): then "due" and "pedido" follow it here.
 * @return ?array<string, ?string> post id => its date (null or only a day = it won't go out). null = the posts can't be read now
 */
function painel_envio_sync(): ?array {
    require_once __DIR__ . '/publicar.php';
    $db = painel_envio_db();
    $open = [];
    foreach ($db->query("SELECT * FROM envios WHERE estado = 'pronto' AND post IS NOT NULL")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if ((painel_pub_row($r['post'])['state'] ?? '') !== 'publicado' && is_file(painel_envio_file($r['id']))) $open[$r['brand']][$r['post']] = $r;
    }
    if (!$open) return [];
    $out = [];
    try {
        foreach (painel_clients()['data'] as $c) {
            foreach (isset($open[$c['id']]) ? painel_posts($c)['data'] : [] as $p) {
                $r = $open[$c['id']][$p['id']] ?? null;
                if ($r === null) continue;
                $out[$p['id']] = $p['date'];
                $t = $p['date'] !== null && strlen($p['date']) > 10 ? (int) strtotime($p['date']) : 0;
                if (!$t || $t === (int) $r['due']) continue;
                $db->prepare('UPDATE envios SET due = ?, pedido = ? WHERE id = ? AND due = ?')->execute([$t, substr(painel_envio_date($t), 0, 16), $r['id'], $r['due']]);
            }
        }
    } catch (NotionError $e) {
        painel_log('warn', "postar: horários não conferidos ({$e->kind})");
        return null;
    }
    return $out;
}

/** Old files leave: published a day ago, abandoned for a day, or a week past their time. Rows stay (the list, "never twice"). */
function painel_envio_clean(): void {
    require_once __DIR__ . '/publicar.php';
    $now = painel_now()->getTimestamp();
    $dates = painel_envio_sync();
    foreach (painel_envio_db()->query('SELECT id, estado, due, post, criado FROM envios')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $file = painel_envio_file($r['id']);
        if (!is_file($file)) continue;
        $pub = $r['post'] ? painel_pub_row($r['post']) : null;
        $old = match (true) {
            $r['estado'] === 'cancelado' => true,
            $r['estado'] !== 'pronto' => $r['criado'] < $now - 86400,
            ($pub['state'] ?? '') === 'publicado' => $r['due'] < $now - 86400,
            $dates === null => false,   // it may have a new time: better to keep it
            default => max($r['due'], (int) strtotime((string) ($dates[$r['post']] ?? ''))) < $now - 7 * 86400,
        };
        if ($old) painel_envio_unlink($r['id']);
    }
}

/** Starts one file, or resumes it (same key): what has arrived stays; title, caption, time and brand become what the screen says now. @return array the row */
function painel_envio_start(array $b, array $brands): array {
    $key = $b['key'] ?? null;
    if (!is_string($key) || !preg_match('/^[A-Za-z0-9_-]{16,64}\z/', $key)) painel_error('parametro_invalido');
    $st = painel_envio_db()->prepare('SELECT * FROM envios WHERE chave = ?');
    $st->execute([$key]);
    $old = $st->fetch(PDO::FETCH_ASSOC) ?: null;
    if ($old && $old['estado'] !== 'recebendo') {   // it is already a post (the answer got lost): never let the screen think its new choices count
        $same = $old['estado'] === 'cancelado' || (($b['brand'] ?? null) === $old['brand'] && ($b['quando'] ?? null) === $old['pedido_inicio']
            && (painel_valid_text($b['titulo'] ?? null, 80, false) ?? '') === $old['titulo']
            && ($old['formato'] !== 'reel' || (painel_valid_text($b['legenda'] ?? null, 2200, false) ?? '') === $old['legenda']));
        if (!$same) painel_envio_refuse('Este arquivo já foi enviado antes da mudança. Confira em Enviados: lá dá para mudar o horário ou cancelar.', 409);
        return $old;
    }

    $brand = $b['brand'] ?? null;
    $size = $b['tamanho'] ?? null;
    if (!is_string($brand) || !is_int($size) || $size < 1) painel_error('parametro_invalido');
    if (!in_array($brand, $brands, true)) painel_error('nao_encontrado');
    $kind = $b['formato'] ?? 'story';
    $cover = $b['capa'] ?? 0;
    if (!in_array($kind, ['story', 'reel'], true) || !is_int($cover) || $cover < 0 || ($kind === 'story' && $cover > 0)) painel_error('parametro_invalido');
    $max = $kind === 'reel' ? PAINEL_ENVIO_REEL_MAX : PAINEL_ENVIO_VIDEO_MAX;
    if ($size > $max) painel_envio_refuse('O arquivo tem ' . (int) ceil($size / 1048576) . " MB. O limite do Instagram para $kind é " . intdiv($max, 1048576) . ' MB.');
    if ($cover > PAINEL_ENVIO_IMAGE_MAX) painel_envio_refuse('A capa passa de 8 MB.');
    $caption = $kind === 'reel' ? painel_valid_text($b['legenda'] ?? null, 2200, false) ?? '' : '';
    if (preg_match_all('/#[\p{L}\p{N}_]+/u', $caption) > 30) painel_envio_refuse('O Instagram aceita até 30 hashtags.');
    painel_envio_when($b['quando'] ?? null);
    $title = painel_valid_text($b['titulo'] ?? null, 80, false) ?? '';
    if ($old) {
        if ((int) $old['tamanho'] !== $size || $old['formato'] !== $kind || (int) $old['capa'] !== $cover) painel_error('parametro_invalido');   // another file needs another key
        painel_envio_db()->prepare("UPDATE envios SET brand = ?, titulo = ?, pedido = ?, pedido_inicio = ?, legenda = ? WHERE id = ? AND estado = 'recebendo'")
            ->execute([$brand, $title, $b['quando'] ?? null, $b['quando'] ?? null, $caption, $old['id']]);
        return painel_envio_row($old['id']);
    }
    painel_envio_clean();
    $used = 0;
    foreach (painel_envio_db()->query("SELECT id, tamanho + capa AS tamanho, estado FROM envios WHERE estado <> 'cancelado'")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (is_file(painel_envio_file($r['id']))) $used += (int) $r['tamanho'];
    }
    if ($used + $size + $cover > PAINEL_ENVIO_TOTAL) painel_envio_refuse('O espaço para vídeos está cheio. Espere os agendados saírem ou cancele algum.');
    $id = bin2hex(random_bytes(8));
    painel_envio_db()->prepare('INSERT INTO envios (id, segredo, chave, brand, titulo, tamanho, pedido, pedido_inicio, criado, formato, legenda, capa) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, bin2hex(random_bytes(16)), $key, $brand, $title, $size, $b['quando'] ?? null, $b['quando'] ?? null, painel_now()->getTimestamp(), $kind, $caption, $cover]);
    return painel_envio_row($id);
}

/** One piece, at byte $from. A piece that already arrived is ignored. @return int bytes held */
function painel_envio_part(array $r, int $from, string $data, bool $cover = false): int {
    $size = (int) $r[$cover ? 'capa' : 'tamanho'];
    if ($r['estado'] !== 'recebendo') return $size;
    $len = strlen($data);
    if ($len < 1 || $len > PAINEL_ENVIO_PART || $from < 0) painel_error('parametro_invalido');
    $f = fopen(painel_envio_file($r['id'], $cover), 'c+b');
    if (!$f || !flock($f, LOCK_EX)) throw new RuntimeException('envio: arquivo não abriu');
    $have = (int) fstat($f)['size'];
    if ($from === $have) {
        if ($have + $len > $size) { fclose($f); painel_error('parametro_invalido'); }
        fseek($f, $have);
        $n = fwrite($f, $data);
        if ($n !== $len || !fflush($f)) {
            ftruncate($f, $have);
            fclose($f);
            throw new RuntimeException('envio: não gravou (disco cheio?)');
        }
        $have += $len;
    }
    fclose($f);
    return $have;
}

/** The whole file is here: check it, make the approved Notion post. Safe to repeat. @return array the row */
function painel_envio_finish(array $r, string $brandName, string $brandNotion): array {
    if ($r['estado'] === 'pronto') return $r;
    if ($r['estado'] === 'cancelado') painel_envio_refuse('Este envio foi cancelado.', 409);
    $have = painel_envio_size($r['id']);
    if ($have !== (int) $r['tamanho']) painel_envio_refuse('O arquivo ainda não chegou inteiro.', 409, ['recebido' => $have]);
    $type = painel_envio_type(painel_envio_file($r['id']));
    if ($type === '' || ($type === 'image/jpeg' && $have > PAINEL_ENVIO_IMAGE_MAX)) {
        painel_envio_cancel_row($r['id']);
        painel_envio_refuse($type === '' ? 'O Instagram não aceita este arquivo. Mande um vídeo MP4 ou MOV, ou uma foto.' : 'A foto passa de 8 MB.');
    }
    $reel = $r['formato'] === 'reel';
    if ($reel && $type === 'image/jpeg') {
        painel_envio_cancel_row($r['id']);
        painel_envio_refuse('Um Reel precisa de um vídeo MP4 ou MOV.');
    }
    if ((int) $r['capa'] > 0) {
        $got = painel_envio_size($r['id'], true);
        if ($got !== (int) $r['capa']) painel_envio_refuse('A capa ainda não chegou inteira.', 409, ['recebido' => $have, 'capa' => $got]);
        if (painel_envio_type(painel_envio_file($r['id'], true)) !== 'image/jpeg') {
            painel_envio_cancel_row($r['id']);
            painel_envio_refuse('A capa precisa ser uma imagem JPG.');
        }
    }
    $db = painel_envio_db();
    $now = painel_now()->getTimestamp();
    // "criando" older than 2 min = that PHP run died
    $lock = $db->prepare("UPDATE envios SET estado = 'criando', tipo = ?, criado = ? WHERE id = ? AND (estado = 'recebendo' OR (estado = 'criando' AND criado < ?))");
    $lock->execute([$type, $now, $r['id'], $now - 120]);
    if ($lock->rowCount() !== 1) painel_envio_refuse('Ainda estou preparando este arquivo. Espere um instante.', 409);
    try {
        $asked = $r['pedido'] === null ? null : (new DateTimeImmutable($r['pedido'], new DateTimeZone(PAINEL_TZ)))->getTimestamp();
        // the upload took longer than the time left: it goes out now
        $due = painel_envio_due($r['brand'], $r['id'], $asked !== null && $asked < $now - 60 ? null : $asked);
        $page = notion_create_page('Posts', [
            P('Título') => ['title' => notion_rich_text(($reel ? 'Reel' : 'Story') . " $brandName - " . substr(painel_envio_date($due), 8, 2) . '/' . substr(painel_envio_date($due), 5, 2) . ($r['titulo'] !== '' ? ": {$r['titulo']}" : ''))],
            P('Cliente') => ['relation' => [['id' => $brandNotion]]],
            P('Data') => ['date' => ['start' => painel_envio_date($due)]],
            P('Plataforma') => ['multi_select' => [['name' => $reel ? 'IG Reel' : 'IG Story']]],
            P('Formato') => ['select' => ['name' => $reel ? 'Reel' : 'Story']],
            P('Status') => ['select' => ['name' => 'Agendado']],
            P('Link Drive') => ['url' => PAINEL_ENVIO_URL . $r['id'] . $r['segredo']],
        ] + ($r['legenda'] !== '' ? [P('Legenda') => ['rich_text' => notion_rich_text($r['legenda'])]] : []));
    } catch (Throwable $e) {
        $db->prepare("UPDATE envios SET estado = 'recebendo' WHERE id = ?")->execute([$r['id']]);
        throw $e;
    }
    $post = painel_id((string) $page['id']);
    $db->prepare("UPDATE envios SET estado = 'pronto', post = ?, due = ? WHERE id = ?")->execute([$post, $due, $r['id']]);
    painel_envio_approve($page, $post, $r['brand']);
    return painel_envio_row($r['id']);
}

/** Bruno sent it, so it is approved exactly as Notion now holds it. */
function painel_envio_approve(array $page, string $post, string $brand): void {
    try {
        if (isset($page['properties'])) painel_approval_record($post, painel_post_row($page), 'bruno');
    } catch (Throwable $e) {   // the post is made: the job "regras" takes an Agendado post as approved
        painel_log('warn', 'postar: resposta do Notion ilegível: ' . get_class($e));
    }
    if (!isset($page['properties']) || !painel_cache_sync_post($page)) painel_cache_expire("posts_$brand");
}

function painel_envio_cancel_row(string $id): void {
    painel_envio_db()->prepare("UPDATE envios SET estado = 'cancelado' WHERE id = ?")->execute([$id]);
    painel_envio_unlink($id);
}

/** The row, if its post can still change. */
function painel_envio_open(array $r): array {
    require_once __DIR__ . '/publicar.php';
    if ($r['estado'] !== 'pronto') painel_error('nao_encontrado');
    $pub = painel_pub_row($r['post']);
    if (in_array($pub['state'] ?? '', ['publicando', 'publicado'], true)) painel_envio_refuse('Este post já saiu.', 409);
    return $r;
}

/** Runs $fn while the every-minute job is not running: it must not see a post between its new time and its new approval. */
function painel_envio_quiet(callable $fn): mixed {
    $lock = fopen(painel_data_dir() . '/cron.lock', 'c');
    $got = false;
    for ($i = 0; $lock && $i < 100 && !($got = flock($lock, LOCK_EX | LOCK_NB)); $i++) usleep(200000);   // a run takes < 20 s
    if (!$got) painel_envio_refuse('O painel está publicando agora. Tente de novo em instantes.', 409);
    try {
        return $fn();
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}
/** New time (null = now). The approval follows the new time, so the post is not held. Also "tentar de novo" after Travou. */
function painel_envio_move(array $r, mixed $when): array {
    painel_envio_open($r);
    if (!is_file(painel_envio_file($r['id']))) painel_envio_refuse('O arquivo já saiu do painel. Envie de novo.', 409);
    $asked = painel_envio_when($when);
    $due = painel_envio_due($r['brand'], $r['id'], $asked);
    $page = notion_update_page($r['post'], [P('Data') => ['date' => ['start' => painel_envio_date($due)]], P('Status') => ['select' => ['name' => 'Agendado']]]);
    painel_envio_db()->prepare('UPDATE envios SET pedido = ?, due = ? WHERE id = ?')->execute([$when, $due, $r['id']]);
    painel_envio_approve($page, $r['post'], $r['brand']);
    return painel_envio_row($r['id']);
}

/** Cancels: the approval goes first (the publisher stops at once), then the Notion page to the trash and the file. */
function painel_envio_cancel(array $r): void {
    if ($r['estado'] === 'recebendo') { painel_envio_cancel_row($r['id']); return; }
    painel_envio_open($r);
    painel_pause_set($r['post'], true);
    painel_approval_forget($r['post']);
    notion_request('PATCH', "/pages/{$r['post']}", ['in_trash' => true]);
    painel_cache_remove('posts_' . $r['brand'], $r['post']);
    painel_envio_cancel_row($r['id']);
}

/** For the screen: agendado | preparando | no_ar | falhou. */
function painel_envio_public(array $r, ?array $dates = null): array {
    require_once __DIR__ . '/publicar.php';
    $now = painel_now()->getTimestamp();
    $pub = $r['post'] ? painel_pub_row($r['post']) : null;
    [$state, $why] = match (true) {
        ($pub['state'] ?? '') === 'publicado' => ['no_ar', null],
        ($pub['state'] ?? '') === 'travou' && (int) $pub['due'] === (int) $r['due'] => ['falhou', $pub['erro']],
        $r['post'] !== null && array_key_exists($r['post'], $dates ?? []) && strlen((string) $dates[$r['post']]) <= 10 => ['falhou', 'O post está sem horário no Notion: assim não sai. Escolha um horário.'],
        $now > (int) $r['due'] + PAINEL_PUB_LATE + 360 => ['falhou', 'Não saiu na hora. Pode ter sido pausado ou mudado no Notion.'],
        (int) $r['due'] > $now + 60 => ['agendado', null],
        default => ['preparando', $pub['erro'] ?? null],
    };
    return ['id' => $r['id'], 'brand' => $r['brand'], 'titulo' => $r['titulo'], 'formato' => $r['formato'], 'video' => str_starts_with($r['tipo'], 'video/'), 'quando' => painel_envio_date((int) $r['due']),
        'estado' => $state, 'erro' => $why, 'link' => $pub['link'] ?? null, 'post' => $r['post']];
}

/** What was sent in the last 7 days and what is still to go out, by time. */
function painel_envio_list(): array {
    $dates = painel_envio_sync();
    $st = painel_envio_db()->prepare("SELECT * FROM envios WHERE estado = 'pronto' AND due > ? ORDER BY due DESC LIMIT 60");
    $st->execute([painel_now()->getTimestamp() - 7 * 86400]);
    return array_map(fn ($r) => painel_envio_public($r, $dates), $st->fetchAll(PDO::FETCH_ASSOC));
}

/** A ready file by the text in its address (id + secret). */
function painel_envio_by_code(string $code): ?array {
    if (!preg_match('/^([0-9a-f]{16})([0-9a-f]{32})\z/', $code, $m)) return null;
    $r = painel_envio_row($m[1]);
    return $r !== null && hash_equals($r['segredo'], $m[2]) && in_array($r['estado'], ['criando', 'pronto'], true) ? $r : null;
}

/**
 * For painel_ig_media: the post's file when it was sent here. null = not one of ours (a Drive link).
 * @return array{url?: string, type?: string, size?: int, capa?: string, erro?: string, tente?: bool}|null
 */
function painel_envio_media(?string $link, string $post): ?array {
    if ($link === null || !str_starts_with($link, PAINEL_ENVIO_URL)) return null;
    $r = painel_envio_by_code(substr($link, strlen(PAINEL_ENVIO_URL)));
    if ($r === null) return ['erro' => 'O arquivo enviado não existe mais no painel. Envie de novo.'];
    if ($r['post'] === null) return ['erro' => 'O arquivo ainda está sendo preparado.', 'tente' => true];
    if ($r['post'] !== $post) return ['erro' => 'Página repetida no Notion: este arquivo já tem outro post. Pode apagar esta.'];
    $size = painel_envio_size($r['id']);
    if ($size !== (int) $r['tamanho']) return ['erro' => 'O arquivo enviado não existe mais no painel. Envie de novo.'];
    $out = ['url' => $link, 'type' => $r['tipo'], 'size' => $size];
    if ((int) $r['capa'] === 0) return $out;
    if (painel_envio_size($r['id'], true) !== (int) $r['capa']) return ['erro' => 'A capa enviada não existe mais no painel. Envie de novo.'];
    return $out + ['capa' => "$link&capa=1"];
}
