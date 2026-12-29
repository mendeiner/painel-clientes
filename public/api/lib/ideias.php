<?php
// Step 6.9.2.9 Ideias: videos to swipe, and one bank of ideas for every brand (admin.php ?view=ideias and ?view=banco).
//   Bruno asks for a kind of search (theme, hashtag, creator, sound, similar, Explorar, YouTube); the PC does it (tools/memes/achar.py,
//   no login, no Claude) and the videos wait here to be judged. Liked = in the bank. A video belongs to no brand: Bruno chooses the
//   brand when planning. Bruno writes the ideas; nothing here writes text.
//   Like the memes: a search is a task (kind "videos") that carries ONLY a kind from the fixed list and a name, word or number. The PC
//   builds every address itself. All of it is the panel's own store, Bruno's only: no client endpoint reads it, nothing goes to Notion.
declare(strict_types=1);
require_once __DIR__ . '/pipeline.php';   // painel_db
require_once __DIR__ . '/tarefas.php';
require_once __DIR__ . '/pesquisa.php';
require_once __DIR__ . '/referencias.php';

/** campo = what Bruno types; the first ones are what they use most. */
const PAINEL_VIDEO_TIPOS = [
    'tema' => ['nome' => 'Tema', 'sobre' => 'Um assunto ou situação', 'campo' => 'Ex.: garçom e cliente'],
    'alta' => ['nome' => 'Em alta', 'sobre' => 'O que está bombando no TikTok agora', 'campo' => null],
    'criador' => ['nome' => 'Criador', 'sobre' => 'Os vídeos mais fortes de um perfil', 'campo' => '@nome ou link do perfil'],
    'parecidos' => ['nome' => 'Parecidos', 'sobre' => 'Mais vídeos como este', 'campo' => 'Link de um vídeo do TikTok'],
    'hashtag' => ['nome' => 'Hashtag', 'sobre' => 'Os vídeos de uma hashtag', 'campo' => '#humorpizzaria'],
    'som' => ['nome' => 'Som', 'sobre' => 'Outros vídeos com o mesmo som', 'campo' => 'Link de um vídeo do TikTok'],
    'youtube' => ['nome' => 'YouTube', 'sobre' => 'Shorts sobre um assunto', 'campo' => 'Ex.: garçom e cliente'],
];
/** TikTok's own Explorar tabs. Same keys as CATEGORIAS in tools/memes/achar.py. */
const PAINEL_VIDEO_CATEGORIAS = ['comedia' => 'Comédia', 'relacionamento' => 'Casal', 'comida' => 'Comida', 'familia' => 'Família', 'vida' => 'Dia a dia', 'animais' => 'Animais', 'beleza' => 'Beleza', 'roupa' => 'Roupa', 'carros' => 'Carros'];
/** The first ready searches: food places and local shops, 1 meme a week each. [tipo, alvo, runs every day] */
const PAINEL_VIDEO_PRONTAS = [['alta', 'comedia', 1], ['tema', 'garçom e cliente humor', 1], ['tema', 'atendente e cliente engraçado', 1], ['alta', 'relacionamento', 0], ['tema', 'humor pizzaria', 0],
    ['tema', 'patrão e funcionário humor', 0], ['tema', 'humor de casal comida', 0], ['alta', 'comida', 0], ['tema', 'humor loja de roupa', 0]];
const PAINEL_VIDEO_PASSOS = ['Procurar e medir os vídeos'];
const PAINEL_VIDEO_DELIVERY = 8;     // videos per call (their covers are the size)
const PAINEL_VIDEO_DECK = 60;        // cards sent to the page
const PAINEL_VIDEO_WAITING = 300;    // unjudged videos kept
const PAINEL_VIDEO_DAYS = 45;        // an unjudged video older than this goes away
const PAINEL_VIDEO_OPEN = 5;         // searches waiting at once
const PAINEL_VIDEO_AUTO_FULL = 40;   // with this many waiting, the daily searches rest
const PAINEL_VIDEO_AUTO_HOUR = 6;
const PAINEL_PRONTAS_MAX = 30;
const PAINEL_CAPA_MAX = 90000;       // base64

function painel_ideias_db(): PDO {
    $db = painel_db();
    $db->exec("CREATE TABLE IF NOT EXISTS videos_ideias (id TEXT PRIMARY KEY, dados TEXT NOT NULL, capa TEXT NOT NULL DEFAULT '', veio TEXT NOT NULL, voto INTEGER,
        nota TEXT NOT NULL DEFAULT '', votou TEXT NOT NULL DEFAULT '', at TEXT NOT NULL)");
    $db->exec("CREATE TABLE IF NOT EXISTS capas_links (link TEXT PRIMARY KEY, capa TEXT NOT NULL DEFAULT '', tentou INTEGER NOT NULL DEFAULT 1, at TEXT NOT NULL)");
    if (!$db->query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'buscas_prontas'")->fetchColumn()) {
        $db->exec('BEGIN IMMEDIATE');
        try {
            $db->exec("CREATE TABLE IF NOT EXISTS buscas_prontas (id TEXT PRIMARY KEY, tipo TEXT NOT NULL, alvo TEXT NOT NULL, auto INTEGER NOT NULL DEFAULT 0,
                dia TEXT NOT NULL DEFAULT '', at TEXT NOT NULL, UNIQUE (tipo, alvo))");
            $st = $db->prepare('INSERT OR IGNORE INTO buscas_prontas (id, tipo, alvo, auto, at) VALUES (?, ?, ?, ?, ?)');
            foreach (PAINEL_VIDEO_PRONTAS as [$tipo, $alvo, $auto]) $st->execute([bin2hex(random_bytes(8)), $tipo, $alvo, $auto, painel_db_now()]);
            $db->exec('COMMIT');
        } catch (Throwable $e) {
            $db->exec('ROLLBACK');
            throw $e;
        }
    }
    return $db;
}

// ── what to look for ─────────────────────────────────────────────────────────────────────────────────────────────────
/** What Bruno typed → the word, name or number the PC gets. 422 with the field when it can't be used. */
function painel_video_alvo(mixed $tipo, mixed $alvo): string {
    if (!is_string($tipo) || !isset(PAINEL_VIDEO_TIPOS[$tipo])) painel_error('parametro_invalido');
    $bad = fn () => painel_error('entrada_invalida', ['field' => in_array($tipo, ['criador', 'parecidos', 'som'], true) ? 'link' : 'text']);
    if (!is_string($alvo) || !mb_check_encoding($alvo, 'UTF-8') || mb_strlen($alvo) > 500) $bad();
    $alvo = trim(preg_replace('/[\s\x00-\x1F\x7F]+/u', ' ', $alvo) ?? '');
    switch ($tipo) {
        case 'alta':
            return isset(PAINEL_VIDEO_CATEGORIAS[$alvo]) ? $alvo : painel_error('parametro_invalido');
        case 'tema':
        case 'youtube':
            return mb_strlen($alvo) >= 3 && mb_strlen($alvo) <= 80 ? $alvo : $bad();
        case 'hashtag':
            $t = mb_strtolower(str_replace([' ', '#'], '', $alvo));
            return preg_match('/^[\p{L}\p{N}_]{2,60}\z/u', $t) ? $t : $bad();
        case 'criador':
            if (preg_match('/^@?([A-Za-z0-9_.]{2,24})\z/', $alvo, $m)) return 'tiktok ' . strtolower($m[1]);
            $p = painel_perfil_parse(preg_match('~^https?://~i', $alvo) ? $alvo : "https://$alvo");
            return $p !== null && $p[0] !== 'instagram' ? "$p[0] $p[1]" : $bad();
        default:   // parecidos, som: the name and number inside the link, or the short link's code (what the phone's Share gives)
            if (preg_match('~^(?:[A-Za-z0-9_.]{2,24} \d{10,30}|curto [A-Za-z0-9]{5,20})\z~', $alvo)) return $alvo;
            if (preg_match('~^(?:https?://)?(?:www\.|m\.)?tiktok\.com/@([A-Za-z0-9_.]{2,24})/video/(\d{10,30})(?:[/?#]|\z)~', $alvo, $m)) return "$m[1] $m[2]";
            if (preg_match('~^(?:https?://)?(?:(?:vm|vt)\.tiktok\.com|(?:www\.)?tiktok\.com/t)/([A-Za-z0-9]{5,20})(?:[/?#]|\z)~', $alvo, $m)) return "curto $m[1]";
            return $bad();
    }
}

/** How a search is called on the screen. */
function painel_video_rotulo(string $tipo, string $alvo): string {
    $nome = explode(' ', $alvo)[0];
    return match ($tipo) {
        'alta' => 'Em alta: ' . (PAINEL_VIDEO_CATEGORIAS[$alvo] ?? $alvo),
        'hashtag' => "#$alvo",
        'criador' => str_starts_with($alvo, 'tiktok ') ? '@' . substr($alvo, 7) : substr($alvo, 8),
        'parecidos' => $nome === 'curto' ? 'Parecidos com um vídeo' : "Parecidos com @$nome",
        'som' => $nome === 'curto' ? 'Som de um vídeo' : "Som de @$nome",
        'youtube' => "YouTube: $alvo",
        default => $alvo,
    };
}

function painel_videos_queue(PDO $db, string $tipo, string $alvo): array {
    return painel_task_insert($db, ['tipo' => 'videos', 'titulo' => 'Buscar vídeos: ' . mb_substr(painel_video_rotulo($tipo, $alvo), 0, 100), 'post' => '', 'brand' => '',
        'material' => [$tipo, $alvo], 'passos' => PAINEL_VIDEO_PASSOS, 'esperado' => 'Vídeos para escolher em Ideias.']);
}

/** POST videos_buscar {tipo, alvo}. The same search twice = the one already waiting. */
function painel_videos_search(mixed $tipo, mixed $alvo): array {
    $alvo = painel_video_alvo($tipo, $alvo);
    painel_ideias_db();
    return painel_task_tx(function (PDO $db) use ($tipo, $alvo) {
        $open = $db->query("SELECT * FROM tarefas WHERE tipo = 'videos' AND estado IN ('fila', 'rodando') ORDER BY criado, rowid")->fetchAll(PDO::FETCH_ASSOC);
        foreach ($open as $r) if (json_decode($r['material'], true) === [$tipo, $alvo]) return painel_task_public($r);
        if (count($open) >= PAINEL_VIDEO_OPEN) painel_json(409, ['error' => 'conflito', 'message' => 'Já são ' . PAINEL_VIDEO_OPEN . ' buscas na fila. Espere uma terminar.']);
        return painel_videos_queue($db, $tipo, $alvo);
    });
}

function painel_prontas(): array {
    return array_map(fn ($r) => ['id' => $r['id'], 'tipo' => $r['tipo'], 'alvo' => $r['alvo'], 'nome' => painel_video_rotulo($r['tipo'], $r['alvo']), 'auto' => (int) $r['auto'] === 1],
        painel_ideias_db()->query('SELECT * FROM buscas_prontas ORDER BY auto DESC, rowid')->fetchAll(PDO::FETCH_ASSOC));
}

/** POST busca_pronta {tipo, alvo, auto}: keeps a search, or changes whether it runs every day. */
function painel_pronta_save(array $b): array {
    $alvo = painel_video_alvo($b['tipo'] ?? null, $b['alvo'] ?? null);
    if (!is_bool($b['auto'] ?? null)) painel_error('parametro_invalido');
    $db = painel_ideias_db();
    $st = $db->prepare('SELECT COUNT(*) FROM buscas_prontas WHERE NOT (tipo = ? AND alvo = ?)');
    $st->execute([$b['tipo'], $alvo]);
    if ((int) $st->fetchColumn() >= PAINEL_PRONTAS_MAX) painel_json(409, ['error' => 'conflito', 'message' => 'O limite é de ' . PAINEL_PRONTAS_MAX . ' buscas prontas. Apague alguma.']);
    $db->prepare('INSERT INTO buscas_prontas (id, tipo, alvo, auto, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(tipo, alvo) DO UPDATE SET auto = excluded.auto')
        ->execute([bin2hex(random_bytes(8)), $b['tipo'], $alvo, (int) $b['auto'], painel_db_now()]);
    return painel_prontas();
}

function painel_pronta_delete(mixed $id): array {
    if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
    painel_ideias_db()->prepare('DELETE FROM buscas_prontas WHERE id = ?')->execute([$id]);
    return painel_prontas();
}

/** Cron job "videos": from 06:00, each daily search once a day, unless there is already plenty to judge. */
function painel_job_videos(): array {
    $now = painel_now();
    if ((int) $now->format('G') < PAINEL_VIDEO_AUTO_HOUR) return ['criadas' => 0];
    $db = painel_ideias_db();
    $today = $now->format('Y-m-d');
    $due = $db->prepare('SELECT * FROM buscas_prontas WHERE auto = 1 AND dia < ? ORDER BY dia, rowid');
    $due->execute([$today]);
    if (!($rows = $due->fetchAll(PDO::FETCH_ASSOC))) return ['criadas' => 0];
    if ((int) $db->query('SELECT COUNT(*) FROM videos_ideias WHERE voto IS NULL')->fetchColumn() >= PAINEL_VIDEO_AUTO_FULL) return ['criadas' => 0];
    return ['criadas' => painel_task_tx(function (PDO $db) use ($rows, $today) {
        $open = (int) $db->query("SELECT COUNT(*) FROM tarefas WHERE tipo = 'videos' AND estado IN ('fila', 'rodando')")->fetchColumn();
        $n = 0;
        foreach ($rows as $r) {
            if ($open + $n >= PAINEL_VIDEO_OPEN) break;   // the others in a later minute
            $u = $db->prepare('UPDATE buscas_prontas SET dia = ? WHERE id = ? AND auto = 1 AND dia < ?');
            $u->execute([$today, $r['id'], $today]);
            if ($u->rowCount() !== 1) continue;
            painel_videos_queue($db, $r['tipo'], $r['alvo']);
            $n++;
        }
        return $n;
    })];
}

// ── from the PC ──────────────────────────────────────────────────────────────────────────────────────────────────────
const PAINEL_VIDEO_LINK = '~^https://www\.(tiktok\.com/@[A-Za-z0-9_.]+/video/\d{1,30}|youtube\.com/shorts/[A-Za-z0-9_-]{11})\z~';

/** The same video always gets the same id. */
function painel_video_id(string $link): string {
    return substr(hash('sha256', $link), 0, 16);
}

function painel_capa_ok(mixed $capa): bool {
    return is_string($capa) && $capa !== '' && strlen($capa) <= PAINEL_CAPA_MAX && str_starts_with((string) base64_decode($capa, true), "\xFF\xD8\xFF");
}

/** One video, checked field by field. @return array{0: string, 1: array, 2: string} id, data, cover */
function painel_video_clean(mixed $v): array {
    $bad = fn (string $f) => throw new InvalidArgumentException($f);
    if (!is_array($v) || !is_string($v['link'] ?? null) || !preg_match(PAINEL_VIDEO_LINK, $v['link'])) $bad('link');
    $text = function (mixed $t, int $max) use ($bad): string {
        if (!is_string($t) || !mb_check_encoding($t, 'UTF-8')) $bad('texto');
        return mb_substr(trim(preg_replace('/[\s\x00-\x1F\x7F]+/u', ' ', $t) ?? ''), 0, $max);
    };
    $int = fn (mixed $n) => $n === null || (is_int($n) && $n >= 0) ? $n : $bad('numero');
    $vezes = $v['vezes'] ?? null;
    if ($vezes !== null && (!is_int($vezes) && !is_float($vezes) || $vezes < 0)) $bad('vezes');
    $top = $v['top'] ?? null;
    if ($top !== null) {
        if (!is_array($top) || !array_is_list($top) || count($top) > 5) $bad('top');
        $top = array_map(fn ($c) => is_array($c) ? ['texto' => $text($c['texto'] ?? null, 300), 'curtidas' => $int($c['curtidas'] ?? null) ?? 0] : $bad('top'), $top);
        $top = array_values(array_filter($top, fn ($c) => $c['texto'] !== ''));
    }
    $capa = $v['capa'] ?? null;
    if ($capa !== null && !painel_capa_ok($capa)) $bad('capa');
    $autor = $text($v['autor'] ?? null, 60);
    if ($autor === '') $bad('autor');
    return [painel_video_id($v['link']), ['link' => $v['link'], 'autor' => $autor, 'titulo' => $text($v['titulo'] ?? null, 300), 'duracao' => $int($v['duracao'] ?? null),
        'publicado' => $int($v['publicado'] ?? null), 'views' => $int($v['views'] ?? null), 'envios' => $int($v['envios'] ?? null), 'vezes' => $vezes === null ? null : round((float) $vezes, 1),
        'normal' => $int($v['normal'] ?? null), 'top' => $top], $capa ?? ''];
}

/** All or none. A video seen before keeps Bruno's answer: only its numbers change. Returns how many are new. */
function painel_videos_receive(mixed $videos, mixed $veio): int {
    if (!is_array($videos) || !array_is_list($videos) || count($videos) > PAINEL_VIDEO_DELIVERY) throw new InvalidArgumentException('videos');
    if (!is_array($veio) || !is_string($veio['tipo'] ?? null) || !isset(PAINEL_VIDEO_TIPOS[$veio['tipo']]) || !is_string($veio['alvo'] ?? null) || mb_strlen($veio['alvo']) > 80) throw new InvalidArgumentException('veio');
    $clean = array_map('painel_video_clean', $videos);
    painel_ideias_db();
    return painel_task_tx(function (PDO $db) use ($clean, $veio) {
        $new = $db->prepare('INSERT OR IGNORE INTO videos_ideias (id, dados, capa, veio, at) VALUES (?, ?, ?, ?, ?)');
        $old = $db->prepare("UPDATE videos_ideias SET dados = ?, capa = CASE WHEN capa = '' AND voto IS NOT -1 THEN ? ELSE capa END WHERE id = ?");
        $n = 0;
        foreach ($clean as [$id, $d, $capa]) {
            $dados = json_encode($d, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
            $new->execute([$id, $dados, $capa, "{$veio['tipo']} {$veio['alvo']}", painel_db_now()]);
            if ($new->rowCount() === 1) $n++;
            else $old->execute([$dados, $capa, $id]);
        }
        $db->prepare('DELETE FROM videos_ideias WHERE voto IS NULL AND at < ?')->execute([painel_now()->modify('-' . PAINEL_VIDEO_DAYS . ' days')->format('Y-m-d\TH:i:sP')]);
        $db->exec('DELETE FROM videos_ideias WHERE voto IS NULL AND rowid NOT IN (SELECT rowid FROM videos_ideias WHERE voto IS NULL ORDER BY at DESC, rowid DESC LIMIT ' . PAINEL_VIDEO_WAITING . ')');
        return $n;
    });
}

/** Saved links and liked pautas whose thumbnail nobody looked for yet (3 tries). Only networks that answer without a login. */
function painel_capas_faltam(): array {
    painel_ref_db();
    painel_pesquisa_db();
    $db = painel_ideias_db();
    $links = $db->query('SELECT link FROM guardados ORDER BY at DESC')->fetchAll(PDO::FETCH_COLUMN);
    foreach ($db->query('SELECT dados FROM pautas WHERE voto IS NOT -1 ORDER BY at DESC LIMIT 60')->fetchAll(PDO::FETCH_COLUMN) as $d) $links[] = painel_pauta_link(json_decode($d, true, 16, JSON_THROW_ON_ERROR));
    require_once __DIR__ . '/plano.php';
    // the reference of a piece planned from today on, also after it became a post (its page and Precisa de você show it)
    $st = painel_plano_db()->prepare("SELECT link FROM plano WHERE link != '' AND semana >= ? ORDER BY semana LIMIT 60");
    $st->execute([painel_add_days(painel_today(), -7)]);
    array_unshift($links, ...$st->fetchAll(PDO::FETCH_COLUMN));
    $done = array_flip($db->query("SELECT link FROM capas_links WHERE capa != '' OR tentou >= 3")->fetchAll(PDO::FETCH_COLUMN));
    $links = array_filter(array_unique(array_filter($links)), fn ($l) => !isset($done[$l]) && in_array(painel_ref_rede($l), ['tiktok', 'youtube'], true));
    return array_slice(array_values($links), 0, PAINEL_VIDEO_DELIVERY);
}

function painel_capas_receive(mixed $capas): int {
    if (!is_array($capas) || !array_is_list($capas) || count($capas) > PAINEL_VIDEO_DELIVERY) throw new InvalidArgumentException('capas');
    foreach ($capas as $c) if (!is_array($c) || !is_string($c['link'] ?? null) || strlen($c['link']) > 500 || (($c['capa'] ?? null) !== null && !painel_capa_ok($c['capa']))) throw new InvalidArgumentException('capa');
    $st = painel_ideias_db()->prepare("INSERT INTO capas_links (link, capa, at) VALUES (?, ?, ?) ON CONFLICT(link) DO UPDATE SET tentou = tentou + 1, at = excluded.at,
        capa = CASE excluded.capa WHEN '' THEN capa ELSE excluded.capa END");
    foreach ($capas as $c) $st->execute([$c['link'], $c['capa'] ?? '', painel_db_now()]);
    return count($capas);
}

// ── the screens ──────────────────────────────────────────────────────────────────────────────────────────────────────
/** The thumbnail (base64 JPEG) of a planned piece: where its idea came from, else the one kept for its reference link. */
function painel_plano_capa(array $r): ?string {
    $st = null;
    if (preg_match('/^(video|ideia):([0-9a-f]{16})\z/', $r['origem'], $m)) {
        $st = $m[1] === 'video' ? painel_ideias_db()->prepare('SELECT capa FROM videos_ideias WHERE id = ?') : painel_memes_db()->prepare('SELECT capa FROM meme_ideias WHERE id = ?');
        $st->execute([$m[2]]);
    }
    $capa = $st ? $st->fetchColumn() : false;
    if (!$capa && $r['link'] !== '') {
        $st = painel_ideias_db()->prepare('SELECT capa FROM capas_links WHERE link = ?');
        $st->execute([$r['link']]);
        $capa = $st->fetchColumn();
    }
    return $capa ?: null;
}

/** Post id => {origem: "plano:<id>", link, capa} for the posts that were planned in the panel with a reference. */
function painel_plano_refs(): array {
    static $refs = null;
    if ($refs !== null) return $refs;
    $refs = [];
    foreach (painel_plano_db()->query("SELECT id, post, link, origem FROM plano WHERE post != ''")->fetchAll(PDO::FETCH_ASSOC) as $r) $refs[$r['post']] = $r;
    return $refs;
}

function painel_post_referencia(string $post): ?array {
    $r = painel_plano_refs()[$post] ?? null;
    if ($r === null) return null;
    $capa = painel_plano_capa($r) !== null;
    return $r['link'] === '' && !$capa ? null : ['origem' => "plano:{$r['id']}", 'link' => $r['link'] === '' ? null : $r['link'], 'capa' => $capa];
}

/** The small picture of a post on the admin's lists: its Drive file, else its Instagram cover, else its reference's thumbnail. */
function painel_post_foto(array $p): array {
    $thumb = painel_thumb($p['driveUrl'] ?? null);
    $capa = $ref = null;
    if ($thumb === null) {
        require_once __DIR__ . '/resultados.php';
        $capa = painel_post_cover($p);
        if ($capa === null && ($r = painel_post_referencia($p['id'])) !== null && $r['capa']) $ref = $r['origem'];
    }
    return ['id' => $p['id'], 'thumb' => $thumb, 'capa' => $capa, 'ref' => $ref];
}

/** GET view=ideia_capa&o=video|link|pauta|ideia|plano:<id>: the thumbnail (Bruno's session). */
function painel_ideia_capa(mixed $o): never {
    if (!is_string($o) || !preg_match('/^(video|link|pauta|ideia|plano):([0-9a-f]{16})\z/', $o, $m)) painel_error('parametro_invalido');
    if ($m[1] === 'ideia') painel_meme_capa($m[2]);
    $db = painel_ideias_db();
    $one = function (string $sql, string $v) use ($db) { $st = $db->prepare($sql); $st->execute([$v]); return $st->fetchColumn(); };
    if ($m[1] === 'plano') {
        $r = painel_plano_row($m[2]);
        $capa = $r === null ? false : painel_plano_capa($r);
    } elseif ($m[1] === 'video') {
        $capa = $one('SELECT capa FROM videos_ideias WHERE id = ?', $m[2]);
    } else {
        painel_ref_db();
        painel_pesquisa_db();
        $link = $one($m[1] === 'link' ? 'SELECT link FROM guardados WHERE id = ?' : 'SELECT dados FROM pautas WHERE id = ?', $m[2]);
        if ($link !== false && $m[1] === 'pauta') $link = painel_pauta_link(json_decode($link, true, 16, JSON_THROW_ON_ERROR));
        $capa = $link ? $one('SELECT capa FROM capas_links WHERE link = ?', $link) : false;
    }
    if (!$capa) painel_error('nao_encontrado');
    header('Content-Type: image/jpeg');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=604800');
    echo base64_decode($capa);
    exit;
}

/** One shape for the swipe cards. de: video (belongs to no brand) | pauta (written for one brand). */
function painel_video_public(array $r): array {
    $d = json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR);
    [$tipo, $alvo] = explode(' ', $r['veio'], 2);
    return ['id' => $r['id'], 'de' => 'video', 'brand' => null, 'texto' => null] + $d + ['rede' => painel_ref_rede($d['link']), 'capa' => $r['capa'] !== '', 'veio' => painel_video_rotulo($tipo, $alvo),
        'voto' => $r['voto'] === null ? null : (int) $r['voto'] === 1, 'nota' => $r['nota'] === '' ? null : $r['nota']];
}

/** -1…1 per search and per creator, from Bruno's answers. Few answers weigh little. @return array{0: array, 1: array} */
function painel_videos_gosto(): array {
    $veio = $autor = [];
    foreach (painel_ideias_db()->query('SELECT dados, veio, voto FROM videos_ideias WHERE voto IS NOT NULL ORDER BY votou DESC LIMIT 1000')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $veio[$r['veio']][] = (int) $r['voto'];
        $autor[mb_strtolower(json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR)['autor'])][] = (int) $r['voto'];
    }
    $rate = fn (array $v) => array_sum($v) / (count($v) + 2);
    return [array_map($rate, $veio), array_map($rate, $autor)];
}

/** GET view=ideias: no Notion here, so the page can ask again every few seconds while the PC works. */
function painel_ideias_view(array $brands): array {
    $db = painel_ideias_db();
    $keys = array_column($brands, 'key');
    [$veio, $autor] = painel_videos_gosto();
    $rows = $db->query("SELECT id, dados, substr(capa, 1, 1) capa, veio, voto, nota, at FROM videos_ideias WHERE voto IS NULL ORDER BY at DESC, rowid LIMIT " . PAINEL_VIDEO_WAITING)->fetchAll(PDO::FETCH_ASSOC);
    $cards = [];
    foreach ($rows as $r) {
        $p = painel_video_public($r);
        $times = min(32, max(1, $p['vezes'] ?? 3));   // unknown counts as an average good one
        $cards[] = [log($times, 2) + 4 * ($veio[$r['veio']] ?? 0) + 5 * ($autor[mb_strtolower($p['autor'])] ?? 0), $p];
    }
    usort($cards, fn ($a, $b) => $b[0] <=> $a[0]);
    $cards = array_column($cards, 1);

    $pautas = [];
    painel_pesquisa_db();
    $capas = array_flip($db->query("SELECT link FROM capas_links WHERE capa != ''")->fetchAll(PDO::FETCH_COLUMN));
    foreach ($db->query('SELECT * FROM pautas WHERE voto IS NULL ORDER BY at DESC, rowid LIMIT 40')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!in_array($r['brand'], $keys, true)) continue;
        $d = json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR);
        $link = painel_pauta_link($d);
        $pautas[] = ['id' => $r['id'], 'de' => 'pauta', 'brand' => $r['brand'], 'texto' => $d['gancho'], 'link' => $link, 'autor' => null, 'titulo' => $d['titulo'], 'duracao' => null, 'publicado' => null, 'views' => null,
            'envios' => null, 'vezes' => null, 'normal' => null, 'top' => null, 'rede' => $link === null ? null : painel_ref_rede($link), 'capa' => $link !== null && isset($capas[$link]), 'veio' => 'Pesquisa da semana', 'voto' => null, 'nota' => null];
    }
    $waiting = count($cards) + count($pautas);
    $deck = [];
    while (($cards || $pautas) && count($deck) < PAINEL_VIDEO_DECK) $deck = [...$deck, ...array_splice($cards, 0, 5), ...array_splice($pautas, 0, 1)];   // a pauta now and then

    $buscas = [];
    $st = painel_tasks_db()->query("SELECT * FROM tarefas WHERE tipo = 'videos' ORDER BY (estado IN ('rodando', 'fila')) DESC, CASE WHEN estado IN ('rodando', 'fila') THEN rowid END, at DESC, rowid DESC LIMIT " . (PAINEL_VIDEO_OPEN + 1));
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $t) {
        $open = in_array($t['estado'], ['fila', 'rodando'], true);
        if (!$open && $buscas) break;   // the open ones, or only the last one that ended
        $buscas[] = ['id' => $t['id'], 'estado' => $t['estado'], 'nome' => painel_video_rotulo(...json_decode($t['material'], true)), 'erro' => $t['erro'] ?: null, 'resultado' => $t['resultado'] ?: null, 'at' => $t['at']];
        if (!$open) break;
    }
    $tipos = [];
    foreach (PAINEL_VIDEO_TIPOS as $id => $t) $tipos[] = ['id' => $id] + $t;
    $cats = [];
    foreach (PAINEL_VIDEO_CATEGORIAS as $id => $nome) $cats[] = ['id' => $id, 'nome' => $nome];
    return ['baralho' => array_slice($deck, 0, PAINEL_VIDEO_DECK), 'esperando' => $waiting, 'buscas' => $buscas, 'prontas' => painel_prontas(), 'tipos' => $tipos, 'categorias' => $cats, 'pcLigado' => painel_pc_on(),
        'gostou' => (int) $db->query('SELECT COUNT(*) FROM videos_ideias WHERE voto = 1')->fetchColumn(), 'brands' => $brands];
}

/** POST video_voto {id, voto: true | false | null, nota?}. A video Bruno didn't like gives its picture back (space), but never comes again. */
function painel_video_vote(mixed $id, mixed $voto, mixed $nota): ?array {
    if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id) || ($voto !== null && !is_bool($voto))) painel_error('parametro_invalido');
    $nota = $voto === true ? (painel_valid_text($nota, 300, false) ?? '') : '';
    $db = painel_ideias_db();
    $db->prepare('UPDATE videos_ideias SET voto = ?, nota = ?, votou = ? WHERE id = ?')->execute([$voto === null ? null : ($voto ? 1 : -1), $nota, $voto === null ? '' : painel_db_now(), $id]);
    $db->prepare("UPDATE videos_ideias SET capa = '' WHERE voto = -1 AND id != ? AND capa != ''")->execute([$id]);   // the last one keeps it: Desfazer
    $st = $db->prepare('SELECT * FROM videos_ideias WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch(PDO::FETCH_ASSOC);
    return $r ? painel_video_public($r) : null;
}

/** Every idea ready to be used, newest first; the ones already in a plan at the end, saying where. A client's idea is only that client's. */
function painel_banco(array $brands, array $suggestions): array {
    $keys = array_column($brands, 'key');
    painel_plano_db();
    painel_ref_db();
    painel_pesquisa_db();
    painel_memes_db();
    $db = painel_ideias_db();
    $usos = [];
    foreach ($db->query("SELECT origem, brand, semana FROM plano WHERE origem != '' ORDER BY semana")->fetchAll(PDO::FETCH_ASSOC) as $r) if (in_array($r['brand'], $keys, true)) $usos[$r['origem']][] = ['brand' => $r['brand'], 'semana' => $r['semana']];
    $capas = array_flip($db->query("SELECT link FROM capas_links WHERE capa != ''")->fetchAll(PDO::FETCH_COLUMN));
    $itens = [];
    $add = function (string $de, string $origem, ?string $brand, string $titulo, ?string $nota, ?string $link, bool $capa, string $at, array $d = []) use (&$itens, $usos) {
        $itens[] = ['origem' => $origem, 'de' => $de, 'brand' => $brand, 'titulo' => mb_substr($titulo, 0, 120), 'nota' => $nota === null ? null : mb_substr($nota, 0, 500), 'link' => $link,
            'rede' => $link === null ? null : painel_ref_rede($link), 'capa' => $capa, 'autor' => $d['autor'] ?? null, 'views' => $d['views'] ?? null, 'vezes' => $d['vezes'] ?? null, 'top' => $d['top'] ?? null, 'at' => $at, 'usos' => $usos[$origem] ?? []];
    };
    foreach ($db->query("SELECT id, dados, substr(capa, 1, 1) capa, nota, votou FROM videos_ideias WHERE voto = 1 ORDER BY votou DESC, rowid DESC LIMIT 400")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $d = json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR);
        $add('video', "video:{$r['id']}", null, painel_video_titulo($d), $r['nota'] ?: null, $d['link'], $r['capa'] !== '', $r['votou'], $d);
    }
    foreach ($db->query('SELECT * FROM guardados ORDER BY at DESC, rowid DESC')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if ($r['brand'] !== '' && !in_array($r['brand'], $keys, true)) continue;
        $g = painel_guardado_public($r, []);
        $add('link', "link:{$r['id']}", $g['brand'], painel_guardado_titulo($g), $g['nota'], $g['link'], isset($capas[$g['link']]), $r['at']);
    }
    foreach ($db->query('SELECT * FROM pautas WHERE voto = 1 ORDER BY votou DESC LIMIT 100')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!in_array($r['brand'], $keys, true)) continue;
        $d = json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR);
        $link = painel_pauta_link($d);
        $add('pauta', "pauta:{$r['id']}", $r['brand'], $d['titulo'], painel_pauta_nota($d), $link, $link !== null && isset($capas[$link]), $r['votou']);
    }
    foreach ($db->query("SELECT id, brand, dados, substr(capa, 1, 1) capa, votou FROM meme_ideias WHERE voto = 1 ORDER BY votou DESC LIMIT 100")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if (!in_array($r['brand'], $keys, true)) continue;
        $d = json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR);
        $add('meme', "ideia:{$r['id']}", $r['brand'], $d['gancho'], painel_meme_nota($d), $d['refs'][0]['link'], $r['capa'] !== '', $r['votou'], ['views' => $d['refs'][0]['views']]);
    }
    foreach ($suggestions as $brand => $list) {
        foreach ($list as $s) {
            if ($s['post'] !== null || !in_array($s['status'], ['Recebida', 'Em análise', 'Vai virar post'], true)) continue;
            $add('cliente', 'cliente:' . $s['id'], (string) $brand, $s['title'], $s['note'], $s['link'], false, '');
        }
    }
    usort($itens, fn ($a, $b) => [(int) (bool) $a['usos'], $b['at']] <=> [(int) (bool) $b['usos'], $a['at']]);
    return ['itens' => array_map(fn ($i) => ['at' => $i['at'] ?: null] + $i, $itens), 'brands' => $brands];
}

/** A video's caption without hashtags and names; many have nothing else. */
function painel_video_titulo(array $d): string {
    $t = trim(preg_replace('/\s+/u', ' ', preg_replace('/[#@][^\s#@]+/u', ' ', $d['titulo'])));
    return mb_strlen($t) >= 3 ? $t : "Vídeo de @{$d['autor']}";
}
