<?php
// Step 6.11 Planejamento: next month's pieces, brand by brand (admin.php ?view=planejamento).
//   A piece is PRIVATE while it is planned: it lives in the panel's own store (table "plano" in data/painel.sqlite),
//   because a Notion post with a Cliente is visible to that client at once. It becomes a Notion post (Status Planejado)
//   only when Bruno presses "Mandar para o Notion" (painel_plano_send); its row stays, with the page id, so a second press
//   never creates it twice and its idea is not offered again.
//   Each brand's week asks for 1 Reel + 1 Meme + 1 Feed (Stories apart). A week (Mon–Sun) belongs to the month of its
//   Thursday, so every week is in exactly one month. Posts already in Notion fill the slots too.
declare(strict_types=1);
require_once __DIR__ . '/pipeline.php';    // painel_db
require_once __DIR__ . '/datas.php';
require_once __DIR__ . '/tarefas.php';     // + shortlist
require_once __DIR__ . '/conflitos.php';
require_once __DIR__ . '/metricas.php';
require_once __DIR__ . '/memes.php';       // 6.9.2 the ideas Bruno liked
require_once __DIR__ . '/pesquisa.php';    // 6.9.6 the pautas Bruno liked
require_once __DIR__ . '/referencias.php'; // 6.9.2.7.4 saved links + 6.9.2.2 profiles
require_once __DIR__ . '/ideias.php';      // 6.9.2.9 videos to swipe + the bank

/** key => [Notion Posts.Formato, Notion Posts.Plataforma] */
const PAINEL_PLANO_FORMATOS = ['reel' => ['Reel', 'IG Reel'], 'meme' => ['Meme', 'IG Reel'], 'feed' => ['Feed', 'IG Feed']];
const PAINEL_PLANO_SEND_MAX = 10;     // pieces per request (the app sends a longer list in several)
const PAINEL_PLANO_LOCK = 120;        // s: a send with no answer after this is treated as dead
const PAINEL_PLANO_MONTHS = 12;       // how far ahead a piece can be planned

function painel_plano_db(): PDO {
    $db = painel_db();
    $db->exec("CREATE TABLE IF NOT EXISTS plano (id TEXT PRIMARY KEY, brand TEXT NOT NULL, semana TEXT NOT NULL, formato TEXT NOT NULL,
        ideia TEXT NOT NULL, dia TEXT NOT NULL DEFAULT '', hora TEXT NOT NULL DEFAULT '', link TEXT NOT NULL DEFAULT '', nota TEXT NOT NULL DEFAULT '',
        material INTEGER, origem TEXT NOT NULL DEFAULT '', post TEXT NOT NULL DEFAULT '', enviando INTEGER NOT NULL DEFAULT 0,
        tentou INTEGER NOT NULL DEFAULT 0, at TEXT NOT NULL)");
    // 6.11 what the client was asked about this draft (lib/combinar.php); '' = private, as always
    // 6.9.2.10 gravacao = the recording where it will be filmed (lib/gravar.php); '' = not decided
    $have = array_column($db->query('PRAGMA table_info(plano)')->fetchAll(PDO::FETCH_ASSOC), 'name');
    foreach (array_diff(['cliente', 'cliente_texto', 'cliente_nota', 'cliente_at', 'gravacao'], $have) as $c) {
        try { $db->exec("ALTER TABLE plano ADD COLUMN $c TEXT NOT NULL DEFAULT ''"); } catch (PDOException $e) { if (!str_contains($e->getMessage(), 'duplicate column')) throw $e; }
    }
    return $db;
}

/** The Mondays of a month's weeks: every week whose Thursday is in it. */
function painel_plano_weeks(string $mes): array {
    $out = [];
    for ($d = "$mes-01"; substr($d, 0, 7) === $mes; $d = painel_add_days($d, 1)) {
        if ((new DateTimeImmutable($d))->format('N') === '4') $out[] = painel_add_days($d, -3);
    }
    return $out;
}

/** Post id => format key of every piece sent from here. */
function painel_plano_sent(): array {
    return array_column(painel_plano_db()->query("SELECT post, formato FROM plano WHERE post != ''")->fetchAll(PDO::FETCH_ASSOC), 'formato', 'post');
}

/**
 * Post id => Notion's Formato, for one client. Read apart from painel_posts on purpose: the clients' calendar must keep
 * working if that column is ever renamed. Without it the format is read from the title / platform.
 */
function painel_plano_formats(array $client): array {
    try {
        return painel_cache('formatos_' . $client['id'], function () use ($client) {
            $out = [];
            foreach (notion_query_all('Posts', ['property' => P('Cliente'), 'relation' => ['contains' => $client['notionId']]], [P('Formato')]) as $pg) {
                $f = $pg['properties'][P('Formato')]['select']['name'] ?? null;
                if ($f !== null) $out[] = ['id' => painel_id($pg['id']), 'format' => $f];
            }
            return $out;
        })['data'];
    } catch (NotionError $e) {
        painel_log('warn', "plano: Formato indisponível ({$e->kind})");
        return [];
    }
}

/** A Notion post's slot: Formato when Bruno filled it in, else read from the title / platform. '' = other, null = Stories. */
function painel_plano_format(array $p): ?string {
    if (($p['format'] ?? null) === 'Story') return null;
    foreach (PAINEL_PLANO_FORMATOS as $k => [$name]) if (($p['format'] ?? null) === $name) return $k;
    if (preg_match('/\bmeme\b/iu', $p['title'])) return 'meme';
    if (in_array('IG Reel', $p['platforms'], true) || in_array('TikTok', $p['platforms'], true)) return 'reel';
    if (in_array('IG Feed', $p['platforms'], true)) return 'feed';
    return $p['storiesTotal'] !== null || $p['platforms'] === ['IG Story'] ? null : '';
}

function painel_plano_piece(array $r): array {
    $n = fn (string $k) => $r[$k] === '' ? null : $r[$k];
    return ['id' => $r['id'], 'brand' => $r['brand'], 'semana' => $r['semana'], 'formato' => $r['formato'], 'ideia' => $r['ideia'], 'dia' => $n('dia'),
        'hora' => $n('hora'), 'link' => $n('link'), 'nota' => $n('nota'), 'material' => $r['material'] === null ? null : (int) $r['material'] === 1, 'origem' => $n('origem'),
        'cliente' => $n('cliente'), 'clienteTexto' => $n('cliente_texto'), 'clienteNota' => $n('cliente_nota'), 'gravacao' => $n('gravacao')];
}

function painel_plano_when(array $r): ?string {
    if (!$r['dia']) return null;
    return $r['hora'] ? (new DateTimeImmutable("{$r['dia']} {$r['hora']}", new DateTimeZone(PAINEL_TZ)))->format('Y-m-d\TH:i:sP') : $r['dia'];
}

/** Ideas waiting for a slot: memes Bruno liked (6.9.2), approved meme references (6.7) and the clients' open suggestions, minus those already used. */
function painel_plano_ideas(array $suggestions, array $used): array {
    $out = [];
    $add = function (?string $brand, string $origem, string $title, ?string $note, ?string $link) use (&$out, $used) {
        foreach ($used as [$b, $o]) if ($o === $origem && ($brand === null || $b === $brand)) return;
        $out[] = ['brand' => $brand, 'origem' => $origem, 'titulo' => mb_substr($title, 0, 120), 'nota' => $note === null ? null : mb_substr($note, 0, 500), 'link' => $link];
    };
    foreach ([...painel_pautas_liked(), ...painel_memes_liked()] as $i) $add($i['brand'], $i['origem'], $i['titulo'], $i['nota'], $i['link']);
    $keys = array_map('strval', array_keys($suggestions));
    foreach (painel_guardados($keys, []) as $g) $add($g['brand'], 'link:' . $g['id'], painel_guardado_titulo($g), $g['nota'], $g['link']);
    foreach ($suggestions as $brand => $list) {
        foreach ($list as $s) {
            if ($s['post'] !== null || !in_array($s['status'], ['Recebida', 'Em análise', 'Vai virar post'], true)) continue;
            $add((string) $brand, 'cliente:' . $s['id'], $s['title'], $s['note'], $s['link']);
        }
    }
    $tasks = painel_tasks_db()->query("SELECT t.id, t.brand FROM tarefas t JOIN tarefas_shortlists s ON s.tarefa = t.id
        WHERE t.estado = 'feito' ORDER BY t.at DESC LIMIT 60")->fetchAll(PDO::FETCH_ASSOC);
    foreach ($tasks as $t) {
        foreach (painel_shortlist_get($t['id'])['referencias'] ?? [] as $ref) {
            if ($ref['decisao'] === 'aprovada') $add($t['brand'] === '' ? null : $t['brand'], 'meme:' . $ref['id'], $ref['ideia'], $ref['adaptacao'], $ref['url']);
        }
    }
    return $out;
}

/** Each connected brand's 3 most viewed posts of the last 30 days. */
function painel_plano_best(array $brands): array {
    $on = painel_ig_accounts();
    $out = [];
    foreach ($brands as $b) {
        if (!isset($on[$b['key']])) continue;
        $posts = array_filter(painel_met_brand($b, painel_met_range('30'), 'todos')['posts'], fn ($p) => $p['views'] !== null);
        usort($posts, fn ($x, $y) => $y['views'] <=> $x['views']);
        foreach (array_slice($posts, 0, 3) as $p) {
            $out[] = ['brand' => $b['key'], 'id' => $p['id'], 'title' => $p['title'], 'tipo' => $p['tipo'], 'views' => $p['views'], 'acima' => $p['acima'], 'link' => $p['link']];
        }
    }
    return $out;
}

/** The whole month. $suggestions = brand key => painel_suggestions rows. $formats = post id => Notion's Formato. */
function painel_plano_view(string $mes, array $posts, array $recs, array $brands, array $suggestions, array $formats): array {
    $now = painel_now();
    $weeks = painel_plano_weeks($mes);
    [$from, $to] = [$weeks[0], painel_add_days(end($weeks), 7)];   // [from, to)
    $in = fn (?string $d) => $d !== null && substr($d, 0, 10) >= $from && substr($d, 0, 10) < $to;
    $keys = array_flip(array_column($brands, 'key'));

    $rows = array_values(array_filter(painel_plano_db()->query('SELECT * FROM plano ORDER BY semana, dia, hora, at')->fetchAll(PDO::FETCH_ASSOC),
        fn ($r) => isset($keys[$r['brand']])));
    $pieces = array_values(array_map('painel_plano_piece', array_filter($rows, fn ($r) => $r['post'] === '' && in_array($r['semana'], $weeks, true))));

    $made = [];
    $sent = painel_plano_sent();
    foreach ($posts as $p) {
        if (!$in($p['date'])) continue;
        $f = isset($formats[$p['id']]) ? painel_plano_format(['format' => $formats[$p['id']]] + $p) : $sent[$p['id']] ?? painel_plano_format($p);
        if ($f === null) continue;
        $made[] = ['id' => $p['id'], 'brand' => $p['brand'], 'semana' => painel_monday_of(substr($p['date'], 0, 10)), 'formato' => $f === '' ? null : $f,
            'title' => $p['title'], 'start' => $p['date'], 'status' => $p['status'], 'foto' => painel_post_foto($p)];
    }
    usort($made, fn ($a, $b) => strcmp($a['start'], $b['start']));

    $days = [];
    foreach ($recs as $r) {
        if (!$r['start'] || substr($r['end'] ?? $r['start'], 0, 10) < $from || substr($r['start'], 0, 10) >= $to) continue;
        $days[] = ['id' => $r['id'], 'brand' => $r['brand'], 'title' => $r['title'], 'start' => $r['start'], 'status' => $r['status']];
    }
    usort($days, fn ($a, $b) => strcmp($a['start'], $b['start']));
    $ahead = array_map(fn ($r) => ['id' => $r['id'], 'brand' => $r['brand'], 'title' => $r['title'], 'start' => $r['start']], array_values(array_filter($recs, 'painel_plano_rec_ahead')));
    usort($ahead, fn ($a, $b) => strcmp($a['start'], $b['start']));

    $answers = painel_datas_answers();
    $dates = [];
    $open = 0;
    foreach (painel_datas_draft() as $d) {
        if (!$in($d['date'])) continue;
        $a = $answers[$d['id']] ?? null;
        if (!($a['decision'] ?? null)) { $open++; continue; }
        $for = array_values(array_filter($a['brands'], fn ($k) => isset($keys[$k])));
        if ($a['decision'] === 'manter' && $for) $dates[] = ['id' => $d['id'], 'date' => $d['date'], 'name' => $d['name'], 'idea' => $d['idea'], 'brands' => $for];
    }

    // two posts of one brand less than 1 h apart, drafts included
    $all = array_map(fn ($p) => ['id' => $p['id'], 'brand' => $p['brand'], 'date' => $p['date']], $posts);
    foreach ($rows as $r) if ($r['post'] === '') $all[] = ['id' => $r['id'], 'brand' => $r['brand'], 'date' => painel_plano_when($r)];
    $clash = [];
    foreach (painel_conflicts_same_time($all, $now, 31 * (PAINEL_PLANO_MONTHS + 1)) as $c) { $clash[$c['a']['id']] = true; $clash[$c['b']['id']] = true; }

    $used = array_values(array_map(fn ($r) => [$r['brand'], $r['origem']], array_filter($rows, fn ($r) => $r['origem'] !== '')));
    $usedKeys = array_flip(array_map(fn ($u) => "$u[0]|$u[1]", $used));
    $brandKeys = array_map('strval', array_keys($keys));
    return ['mes' => $mes, 'today' => $now->format('Y-m-d'), 'weeks' => $weeks, 'brands' => $brands, 'pieces' => $pieces, 'posts' => $made, 'recordings' => $days, 'gravacoes' => $ahead,
        'dates' => $dates, 'datesOpen' => $open, 'ideas' => painel_plano_ideas($suggestions, $used), 'used' => array_map(fn ($u) => "$u[0]|$u[1]", $used),
        'best' => painel_plano_best($brands), 'clash' => array_map('strval', array_keys($clash)),
        'guardados' => painel_guardados($brandKeys, $usedKeys), 'perfis' => painel_perfis($brandKeys), 'enquetes' => painel_enquetes($brandKeys)];
}

/** Creates or changes one piece. The app makes the id, so the same save sent twice is one piece. null = it can't be changed any more. */
function painel_plano_save(array $b, array $brandKeys, array $recs = []): ?array {
    $id = $b['id'] ?? null;
    if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
    if (!is_string($b['formato'] ?? null) || !isset(PAINEL_PLANO_FORMATOS[$b['formato']])) painel_error('parametro_invalido');
    if (!in_array($b['brand'] ?? null, $brandKeys, true)) painel_error('nao_encontrado');
    $origem = $b['origem'] ?? null;
    if ($origem !== null && (!is_string($origem) || !preg_match('/^(data:[a-z0-9-]{1,40}|meme:[0-9]{1,30}|(?:ideia|pauta|link|video):[0-9a-f]{16}|cliente:[0-9a-f]{32})\z/', $origem))) painel_error('parametro_invalido');
    $gravacao = $b['gravacao'] ?? null;   // absent = keep the one it has
    if ($gravacao !== null && (!is_string($gravacao) || !preg_match('/^[0-9a-f]{32}\z/', $gravacao))) painel_error('parametro_invalido');
    $was = $gravacao === null ? null : painel_plano_row($id);
    if ($gravacao !== null && !($was && $was['gravacao'] === $gravacao && $was['brand'] === $b['brand'])   // the one it already has may be over by now
        && !array_filter($recs, fn ($r) => $r['id'] === $gravacao && $r['brand'] === $b['brand'] && painel_plano_rec_ahead($r))) painel_error('nao_encontrado');
    $material = $b['material'] ?? null;
    if ($material !== null && !is_bool($material)) painel_error('parametro_invalido');
    $ideia = preg_replace('/\s+/u', ' ', painel_valid_text($b['ideia'] ?? null, 120));   // it becomes the post's title: one line
    $nota = painel_valid_text($b['nota'] ?? null, 500, false);
    $link = painel_valid_link($b['link'] ?? null, false);

    $today = painel_today();
    $bad = fn (string $f) => painel_error('entrada_invalida', ['field' => $f]);
    $dia = ($b['dia'] ?? '') === '' ? null : $b['dia'];
    if ($dia !== null && (!is_string($dia) || !painel_valid_date($dia) || $dia < $today)) $bad('date');
    $semana = $dia !== null ? painel_monday_of($dia) : ($b['semana'] ?? null);   // the day decides the week
    if (!is_string($semana) || !painel_valid_date($semana) || !painel_is_monday($semana)) $bad('date');
    if (painel_add_days($semana, 6) < $today || $semana > painel_add_days($today, 31 * PAINEL_PLANO_MONTHS)) $bad('date');
    $hora = ($b['hora'] ?? '') === '' ? null : $b['hora'];
    if ($hora !== null && ($dia === null || !is_string($hora) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d\z/', $hora))) $bad('time');

    $db = painel_plano_db();
    $st = $db->prepare("INSERT INTO plano (id, brand, semana, formato, ideia, dia, hora, link, nota, material, origem, at, gravacao) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET brand = excluded.brand, semana = excluded.semana, formato = excluded.formato, ideia = excluded.ideia, dia = excluded.dia, hora = excluded.hora,
            link = excluded.link, nota = excluded.nota, material = excluded.material, origem = excluded.origem, at = excluded.at,
            gravacao = " . (array_key_exists('gravacao', $b) ? 'excluded.gravacao' : "CASE WHEN brand = excluded.brand THEN gravacao ELSE '' END") . ",
            cliente = CASE WHEN ideia = excluded.ideia AND brand = excluded.brand THEN cliente ELSE '' END
        WHERE post = '' AND enviando < " . (time() - PAINEL_PLANO_LOCK));
    $st->execute([$id, $b['brand'], $semana, $b['formato'], $ideia, $dia ?? '', $hora ?? '', $link ?? '', $nota ?? '',
        $material === null ? null : (int) $material, $origem ?? '', painel_db_now(), $gravacao ?? '']);
    return $st->rowCount() === 1 ? painel_plano_piece(painel_plano_row($id)) : null;
}

/** A recording that has a date, wasn't cancelled and isn't over (its last day still counts). */
function painel_plano_rec_ahead(array $r): bool {
    return (bool) $r['start'] && ($r['status'] ?? '') !== 'Cancelada' && substr($r['end'] ?? $r['start'], 0, 10) >= painel_today();
}

function painel_plano_row(string $id): ?array {
    $st = painel_plano_db()->prepare('SELECT * FROM plano WHERE id = ?');
    $st->execute([$id]);
    return $st->fetch(PDO::FETCH_ASSOC) ?: null;
}

/** Deletes a draft (never one that is already a Notion post, or on its way there). false = it can't be deleted. */
function painel_plano_delete(string $id): bool {
    painel_plano_db()->prepare("DELETE FROM plano WHERE id = ? AND post = '' AND enviando < ?")->execute([$id, time() - PAINEL_PLANO_LOCK]);
    return painel_plano_row($id) === null;
}

/** The Notion post of one piece: properties + what only Bruno reads (reference, note, material), in the page itself. */
function painel_plano_props(array $r, string $clientPage, ?array $recIds = null): array {
    [$formato, $plataforma] = PAINEL_PLANO_FORMATOS[$r['formato']];
    return [
        P('Título') => ['title' => notion_rich_text($r['ideia'])],
        P('Cliente') => ['relation' => [['id' => $clientPage]]],
        P('Data') => ['date' => ['start' => painel_plano_when($r)]],
        P('Status') => ['select' => ['name' => 'Planejado']],
        P('Formato') => ['select' => ['name' => $formato]],
        P('Plataforma') => ['multi_select' => [['name' => $plataforma]]],
    ] + ($r['gravacao'] !== '' && ($recIds === null || in_array($r['gravacao'], $recIds, true)) ? [P('Gravação') => ['relation' => [['id' => $r['gravacao']]]]] : []);   // one deleted in Notion must not hold the post back
}

function painel_plano_children(array $r): array {
    $lines = [];
    if ($r['link'] !== '') $lines[] = "Referência: {$r['link']}";
    if ($r['material'] !== null) $lines[] = 'Material disponível: ' . ((int) $r['material'] === 1 ? 'sim' : 'não');
    if ($r['nota'] !== '') $lines[] = $r['nota'];
    return array_map(fn ($s) => ['object' => 'block', 'type' => 'paragraph', 'paragraph' => ['rich_text' => notion_rich_text($s)]], $lines);
}

/** A post an earlier, unanswered try may have left in Notion: same client, title and date, not another piece's. Throws if Notion can't be read. */
function painel_plano_find(array $r, string $clientPage): ?array {
    $mine = array_column(painel_plano_db()->query("SELECT post FROM plano WHERE post != ''")->fetchAll(PDO::FETCH_ASSOC), 'post');
    foreach (notion_query_all('Posts', ['property' => P('Cliente'), 'relation' => ['contains' => $clientPage]], array_map('P', PROPS['Posts'])) as $pg) {
        $p = painel_post_row($pg);
        if ($p['title'] === $r['ideia'] && $p['date'] === painel_plano_when($r) && !in_array($p['id'], $mine, true)) return $pg;
    }
    return null;
}

/**
 * 6.9.3.4: the piece came from a client's suggestion → that suggestion becomes "Vai virar post", linked to the post, so the client
 * stops reading "Recebida". Same words Bruno already uses in Notion, and only on Bruno's "Mandar". The post is already made: a
 * failure here is only logged.
 */
function painel_plano_suggestion_used(array $r, string $post): void {
    if (!preg_match('/^cliente:([0-9a-f]{32})\z/', $r['origem'], $m)) return;
    try {
        $page = notion_update_page($m[1], [P('Status') => ['select' => ['name' => 'Vai virar post']], P('Post gerado') => ['relation' => [['id' => $post]]]]);
        if (!isset($page['properties']) || !painel_cache_sync_suggestion($page)) painel_cache_expire('sugestoes_' . $r['brand']);
    } catch (Throwable $e) {
        painel_log('warn', 'plano: a sugestão usada não mudou de status: ' . get_class($e));
    }
}

/**
 * Bruno's "Mandar para o Notion": each ready piece (day from today on) becomes a Posts page with Status Planejado.
 * One piece at a time, its page id kept as soon as Notion answers: a failure halfway loses nothing and creates nothing twice.
 * @param array<string,string> $brandNotion brand key => Clientes page id
 * @param ?array $recIds recordings that still exist (null = not checked)
 * @return array{enviadas: int, falhas: int, puladas: int}
 */
function painel_plano_send(array $ids, array $brandNotion, ?array $recIds = null): array {
    $db = painel_plano_db();
    $out = ['enviadas' => 0, 'falhas' => 0, 'puladas' => 0];
    $down = false;
    @set_time_limit(120);
    foreach ($ids as $id) {
        if ($down) { $out['falhas']++; continue; }   // Notion isn't answering: don't make Bruno wait for each one
        $r = painel_plano_row($id);
        if ($r === null || $r['post'] !== '' || $r['dia'] === '' || $r['dia'] < painel_today() || !isset($brandNotion[$r['brand']])) { $out['puladas']++; continue; }
        $claim = $db->prepare("UPDATE plano SET enviando = ?, tentou = tentou + 1 WHERE id = ? AND post = '' AND enviando < ?");
        $claim->execute([time(), $id, time() - PAINEL_PLANO_LOCK]);
        if ($claim->rowCount() !== 1) { $out['puladas']++; continue; }   // a second press while the first is still running
        $r = painel_plano_row($id);   // as it is now that nobody else can change it
        try {
            $page = (int) $r['tentou'] > 1 ? painel_plano_find($r, $brandNotion[$r['brand']]) : null;
            $page ??= notion_create_page('Posts', painel_plano_props($r, $brandNotion[$r['brand']], $recIds), painel_plano_children($r));
        } catch (NotionError $e) {
            painel_log('warn', "plano: $id não foi para o Notion ({$e->kind} {$e->status})");
            $db->prepare('UPDATE plano SET enviando = 0 WHERE id = ?')->execute([$id]);
            $out['falhas']++;
            $down = $e->kind === 'network' || $e->status >= 500 || $e->status === 429;
            continue;
        }
        $db->prepare('UPDATE plano SET post = ?, enviando = 0, at = ? WHERE id = ?')->execute([painel_id((string) $page['id']), painel_db_now(), $id]);
        if (!isset($page['properties']) || !painel_cache_sync_post($page)) painel_cache_expire('posts_' . $r['brand']);
        $out['enviadas']++;
        painel_plano_suggestion_used($r, painel_id((string) $page['id']));
    }
    return $out;
}
