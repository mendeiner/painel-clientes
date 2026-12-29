<?php
// Notion pages → the shapes in docs/API.md.
// These rules are a PORT of scripts/fixtures-data.mjs. The fixtures are the golden output:
// if one changes, the other must change too (tools/dump_week.php --compare checks it).

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/cache.php';

const POST_STATUS_CODE = [
    'Gravação' => 'gravacao', 'Em produção' => 'em_producao', 'Para aprovar' => 'para_aprovar',
    'Agendado' => 'agendado', 'Publicado' => 'publicado',
    // 6.4: the Phase 6 statuses, as the client sees them (Ideia / Planejado: no label, as an empty Status)
    'Aprovado' => 'aprovado', 'Bloqueado' => 'ajuste_pedido', 'Atrasado' => 'em_producao', 'Travou' => 'em_producao',
    'Medido' => 'publicado',
];
const RECORDING_STATUS_CODE = [
    'Confirmada' => 'confirmada', 'A confirmar' => 'a_confirmar',
    'Solicitada pelo cliente' => 'solicitada_cliente', 'Pedido de remarcação' => 'pedido_remarcacao',
];
// Brand colors (Clientes."Cor"), step 1.5a. Same list and order as scripts/fixtures-data.mjs COLOR_HEX.
const BRAND_COLOR = ['Azul' => '#2F6FED', 'Verde' => '#17A673', 'Roxo' => '#7B4FD6', 'Laranja' => '#F08A24', 'Amarelo' => '#D9A400', 'Ciano' => '#0FA3B1'];
const PLATFORM_CODE = ['IG Reel' => 'ig_reel', 'IG Feed' => 'ig_feed', 'IG Story' => 'ig_story', 'TikTok' => 'tiktok'];
// Step 2.3 (Sugestões). Same lists as scripts/fixtures-data.mjs.
const SUGGESTION_TYPE_CODE = ['Reel' => 'reel', 'Trend/Áudio' => 'trend_audio', 'Estilo' => 'estilo', 'Ideia' => 'ideia'];
const SUGGESTION_STATUS_CODE = [
    'Recebida' => 'recebida', 'Em análise' => 'em_analise', 'Vai virar post' => 'vai_virar_post', 'Não desta vez' => 'nao_desta_vez',
];

const PROPS = [
    'Clientes' => ['Nome', 'Token', 'PIN', 'Código', 'ICS Token', 'Logo', 'Ativo', 'Conta', 'Cor'],
    'Posts' => ['Título', 'Cliente', 'Data', 'Plataforma', 'Status', 'Legenda', 'Hashtags', 'Link Drive', 'Link publicado', 'Gravação', 'Stories', 'Stories postados',
        'Aprovação', 'Comentário do cliente', 'Respondido em'],
    'Gravações' => ['Título', 'Cliente', 'Data', 'Endereço', 'Checklist', 'Status'],
    'Sugestões' => ['Título', 'Cliente', 'Link', 'Tipo', 'Nota', 'Status', 'Post gerado', 'Criado em'],
];

// Test hook (tools/dump_week.php --sim-rename=Legenda): the code asks for a different name,
// which is exactly what Notion looks like after Bruno renames that property.
function P(string $name): string {
    return $GLOBALS['PAINEL_PROP_RENAME'][$name] ?? $name;
}

// ── property readers (each checks the Notion type) ─────────────────────────
function prop(array $page, string $name, string $type, string $db): mixed {
    $p = $page['properties'][P($name)] ?? null;
    if (!is_array($p) || ($p['type'] ?? '') !== $type) {
        throw new NotionError("ESQUEMA: \"$name\" em $db deveria ser do tipo $type (veio " . ($p['type'] ?? 'nada') . ').', 'schema');
    }
    return $p[$type];
}
function txt(array $page, string $name, string $type, string $db): ?string {
    $v = prop($page, $name, $type, $db);
    $s = is_array($v) ? implode('', array_map(fn ($t) => $t['plain_text'] ?? '', $v)) : (string) $v;
    $s = trim($s);
    return $s === '' ? null : $s;
}
function ids_of(array $relation): array {
    return array_map(fn ($r) => str_replace('-', '', $r['id']), $relation);
}
function painel_id(string $notionId): string {
    return strtolower(str_replace('-', '', $notionId));
}
/** Notion date value → São Paulo local: 'Y-m-d' (all day) or 'Y-m-d\TH:i:s-03:00'. */
function painel_local(?string $s): ?string {
    if ($s === null || $s === '') return null;
    if (strlen($s) === 10) return $s;
    $d = new DateTimeImmutable($s);
    return $d->setTimezone(new DateTimeZone(PAINEL_TZ))->format('Y-m-d\TH:i:sP');
}
function https_or_null(?string $u): ?string {
    return $u !== null && preg_match('~^https://\S+$~', $u) ? $u : null;
}

/** Recognize Drive share URLs without making a network request. */
function painel_drive_media(?string $url): ?array {
    if ($url === null || str_contains($url, '\\')) return null;
    $parts = parse_url($url);
    if ($parts === false || ($parts['scheme'] ?? '') !== 'https' || strtolower($parts['host'] ?? '') !== 'drive.google.com'
        || isset($parts['user']) || isset($parts['pass']) || isset($parts['port'])) return null;

    $path = $parts['path'] ?? '';
    parse_str($parts['query'] ?? '', $query);
    $kind = 'file';
    if (preg_match('~^/drive/(?:u/[0-9]+/)?folders/([A-Za-z0-9_-]+)/?$~D', $path, $match)) {
        $kind = 'folder';
        $id = $match[1];
    } elseif (preg_match('~^/file/(?:u/[0-9]+/)?d/([A-Za-z0-9_-]+)(?:/(?:view|preview|edit))?/?$~D', $path, $match)) {
        $id = $match[1];
    } elseif (in_array($path, ['/open', '/uc'], true)) {
        $id = $query['id'] ?? null;
    } else {
        return null;
    }
    if (!is_string($id) || !preg_match('~^[A-Za-z0-9_-]+$~D', $id)) return null;
    $resourceKey = $query['resourcekey'] ?? null;
    if (!is_string($resourceKey) || !preg_match('~^[A-Za-z0-9_-]+$~D', $resourceKey)) $resourceKey = null;
    return ['kind' => $kind, 'id' => $id, 'resourceKey' => $resourceKey];
}

// ── loaders (cached 60 s each) ──────────────────────────────────────────────
/** All clients, WITH secrets (token, PIN, code, ICS token). Server-side only: never send this list. */
function painel_clients(): array {
    return painel_cache('clientes', function () {
        $out = [];
        foreach (notion_query_all('Clientes', null, array_map('P', PROPS['Clientes'])) as $pg) {
            $out[] = [
                'id' => painel_id($pg['id']),
                'notionId' => $pg['id'],
                'name' => txt($pg, 'Nome', 'title', 'Clientes') ?? '',
                'token' => txt($pg, 'Token', 'rich_text', 'Clientes') ?? '',
                'pin' => txt($pg, 'PIN', 'rich_text', 'Clientes') ?? '',
                'code' => txt($pg, 'Código', 'rich_text', 'Clientes') ?? '',   // 1.13: 6-digit code for the one login address
                'icsToken' => txt($pg, 'ICS Token', 'rich_text', 'Clientes') ?? '',
                'logoUrl' => https_or_null(txt($pg, 'Logo', 'url', 'Clientes')),
                'active' => (bool) prop($pg, 'Ativo', 'checkbox', 'Clientes'),
                'conta' => ids_of(prop($pg, 'Conta', 'relation', 'Clientes'))[0] ?? null, // the login this brand belongs to
                'cor' => prop($pg, 'Cor', 'select', 'Clientes')['name'] ?? null,
            ];
        }
        return $out;
    });
}

/** One client's posts, internal shape (Notion labels still), as ['data'=>[...], meta...]. */
function painel_posts(array $client): array {
    return painel_cache('posts_' . $client['id'], function () use ($client) {
        $filter = ['property' => P('Cliente'), 'relation' => ['contains' => $client['notionId']]];
        $out = [];
        foreach (notion_query_all('Posts', $filter, array_map('P', PROPS['Posts'])) as $pg) {
            $clients = ids_of(prop($pg, 'Cliente', 'relation', 'Posts'));
            if (!in_array($client['id'], $clients, true)) continue; // belt and braces: the filter already did this
            $out[] = painel_post_row($pg);
        }
        return $out;
    });
}

/** One Posts page (from a query, GET or PATCH response) → the cached internal row. */
function painel_post_row(array $pg): array {
    $date = prop($pg, 'Data', 'date', 'Posts');
    $status = prop($pg, 'Status', 'select', 'Posts');
    $rec = ids_of(prop($pg, 'Gravação', 'relation', 'Posts'));
    return [
        'id' => painel_id($pg['id']),
        'title' => txt($pg, 'Título', 'title', 'Posts') ?? '(sem título)',
        'date' => painel_local($date['start'] ?? null),
        'status' => $status['name'] ?? null,
        'platforms' => array_map(fn ($o) => $o['name'], prop($pg, 'Plataforma', 'multi_select', 'Posts')),
        'caption' => txt($pg, 'Legenda', 'rich_text', 'Posts'),
        'hashtags' => txt($pg, 'Hashtags', 'rich_text', 'Posts'),
        'driveUrl' => https_or_null(txt($pg, 'Link Drive', 'url', 'Posts')),
        'publishedUrl' => https_or_null(txt($pg, 'Link publicado', 'url', 'Posts')),
        'recording' => $rec[0] ?? null,
        'storiesTotal' => prop($pg, 'Stories', 'number', 'Posts'),
        'storiesPosted' => prop($pg, 'Stories postados', 'number', 'Posts'),
        'approval' => prop($pg, 'Aprovação', 'select', 'Posts')['name'] ?? null,
        'clientComment' => txt($pg, 'Comentário do cliente', 'rich_text', 'Posts'),
        'answeredAt' => painel_local(prop($pg, 'Respondido em', 'date', 'Posts')['start'] ?? null),
    ];
}

/** One client's recordings, internal shape. Linked posts come from Posts.Gravação (no 25-item relation limit). */
function painel_recordings(array $client): array {
    return painel_cache('gravacoes_' . $client['id'], function () use ($client) {
        $filter = ['property' => P('Cliente'), 'relation' => ['contains' => $client['notionId']]];
        $out = [];
        foreach (notion_query_all('Gravações', $filter, array_map('P', PROPS['Gravações'])) as $pg) {
            if (!in_array($client['id'], ids_of(prop($pg, 'Cliente', 'relation', 'Gravações')), true)) continue;
            $out[] = painel_recording_row($pg);
        }
        return $out;
    });
}

/** One Gravações page (from a query, GET, PATCH or POST /pages answer) → the cached internal row. */
function painel_recording_row(array $pg): array {
    $date = prop($pg, 'Data', 'date', 'Gravações');
    $status = prop($pg, 'Status', 'select', 'Gravações');
    return [
        'id' => painel_id($pg['id']),
        'title' => txt($pg, 'Título', 'title', 'Gravações') ?? '(sem título)',
        'start' => painel_local($date['start'] ?? null),
        'end' => painel_local($date['end'] ?? null),
        'status' => $status['name'] ?? null,
        'address' => txt($pg, 'Endereço', 'rich_text', 'Gravações'),
        'checklist' => txt($pg, 'Checklist', 'rich_text', 'Gravações') ?? '',
        // 2.4: page creation time (top level of every page object), only to order the pending requests
        'createdAt' => is_string($pg['created_time'] ?? null) ? painel_local($pg['created_time']) : null,
    ];
}

/** One client's suggestions (step 2.3), internal shape (Notion labels still). */
function painel_suggestions(array $client): array {
    return painel_cache('sugestoes_' . $client['id'], function () use ($client) {
        $filter = ['property' => P('Cliente'), 'relation' => ['contains' => $client['notionId']]];
        $out = [];
        foreach (notion_query_all('Sugestões', $filter, array_map('P', PROPS['Sugestões'])) as $pg) {
            if (!in_array($client['id'], ids_of(prop($pg, 'Cliente', 'relation', 'Sugestões')), true)) continue;
            $out[] = painel_suggestion_row($pg);
        }
        return $out;
    });
}

/** One Sugestões page (from a query or the POST /pages answer) → the cached internal row. */
function painel_suggestion_row(array $pg): array {
    return [
        'id' => painel_id($pg['id']),
        'title' => txt($pg, 'Título', 'title', 'Sugestões') ?? '(sem título)',
        'type' => prop($pg, 'Tipo', 'select', 'Sugestões')['name'] ?? null,
        'status' => prop($pg, 'Status', 'select', 'Sugestões')['name'] ?? null,
        'link' => https_or_null(txt($pg, 'Link', 'url', 'Sugestões')),
        'note' => txt($pg, 'Nota', 'rich_text', 'Sugestões'),
        'post' => ids_of(prop($pg, 'Post gerado', 'relation', 'Sugestões'))[0] ?? null,
        'createdAt' => painel_local(prop($pg, 'Criado em', 'created_time', 'Sugestões')),
    ];
}

/**
 * The brands one LOGIN sees (step 1.5a): the login itself first, then every ACTIVE client whose
 * Conta is this login, by name. Only one level: a brand's own brands are not pulled in.
 * Each has 'color' (hex); an empty Cor gets the first color nobody in the account uses.
 */
function painel_account_brands(array $login): array {
    $others = array_values(array_filter(painel_clients()['data'],
        fn ($c) => $c['active'] && $c['conta'] === $login['id'] && $c['id'] !== $login['id']));
    usort($others, fn ($a, $b) => strcmp($a['name'], $b['name']));
    $list = array_merge([$login], $others);
    $used = array_filter(array_map(fn ($c) => isset(BRAND_COLOR[$c['cor'] ?? '']) ? $c['cor'] : null, $list));
    $free = array_values(array_diff(array_keys(BRAND_COLOR), $used));
    foreach ($list as &$c) {
        $c['color'] = BRAND_COLOR[$c['cor'] ?? ''] ?? BRAND_COLOR[array_shift($free) ?? 'Azul'];
    }
    return $list;
}

/** Posts + recordings of every brand of one login (each tagged with 'brand'), plus the combined meta. */
function painel_client_data(array $login): array {
    $posts = $recordings = $seen = [];
    $fetched = PHP_INT_MAX;
    $stale = false;
    foreach (painel_account_brands($login) as $brand) {
        $p = painel_posts($brand);
        $r = painel_recordings($brand);
        // A page linked to two brands of the same account shows once, under the first brand.
        foreach ($p['data'] as $x) if (!isset($seen[$x['id']])) { $seen[$x['id']] = 1; $posts[] = $x + ['brand' => $brand['id']]; }
        foreach ($r['data'] as $x) if (!isset($seen[$x['id']])) { $seen[$x['id']] = 1; $recordings[] = $x + ['brand' => $brand['id']]; }
        $fetched = min($fetched, $p['fetchedAt'], $r['fetchedAt']);
        $stale = $stale || $p['stale'] || $r['stale'];
    }
    return [
        'posts' => $posts,
        'recordings' => $recordings,
        'meta' => [
            'updatedAt' => (new DateTimeImmutable('@' . $fetched))
                ->setTimezone(new DateTimeZone(PAINEL_TZ))->format('Y-m-d\TH:i:sP'),
            'stale' => $stale,
        ],
    ];
}

// ── contract shapes ─────────────────────────────────────────────────────────
/** 2.2: a "Para aprovar" post the client answered shows the answer as its status (same as fixtures-data.mjs postStatus). */
function painel_post_status(array $p): ?string {
    $code = POST_STATUS_CODE[$p['status'] ?? ''] ?? null;
    if ($code !== 'para_aprovar') return $code;
    return match ($p['approval'] ?? null) { 'Aprovado' => 'aprovado', 'Ajuste pedido' => 'ajuste_pedido', default => $code };
}
/** The client's own answer, only while answered (aprovado / ajuste_pedido). */
function painel_post_answer(array $p): ?array {
    if (!in_array(painel_post_status($p), ['aprovado', 'ajuste_pedido'], true)) return null;
    $at = $p['answeredAt'] ?? null;
    return ['comment' => $p['clientComment'] ?? null, 'at' => ($at !== null && strlen($at) > 10) ? $at : null];
}
function painel_post_summary(array $p): array {
    $platforms = [];
    foreach ($p['platforms'] as $label) {
        if (isset(PLATFORM_CODE[$label])) $platforms[] = PLATFORM_CODE[$label];
        else painel_log('warn', "plataforma desconhecida \"$label\" ignorada (post {$p['id']})");
    }
    $status = painel_post_status($p);
    $thumb = painel_thumb($p['driveUrl'] ?? null);
    $cover = null;
    if ($thumb === null && $status === 'publicado') {   // 6.9.5.2: no Drive picture → the Instagram cover the panel keeps
        require_once __DIR__ . '/resultados.php';
        $cover = painel_post_cover($p);
    }
    return [
        'kind' => 'post', 'id' => $p['id'], 'brand' => $p['brand'], 'title' => $p['title'], 'start' => $p['date'],
        'allDay' => strlen($p['date']) === 10,
        'status' => $status, 'platforms' => $platforms,
        'stories' => painel_stories($p),
        'thumb' => $thumb, 'capa' => $cover,
    ];
}
/** 6.9.5: the picture lists show. Only a single file has one (never a folder); the app asks Drive for it. */
function painel_thumb(?string $url): ?array {
    $m = painel_drive_media($url);
    return ($m['kind'] ?? null) === 'file' ? ['id' => $m['id'], 'resourceKey' => $m['resourceKey']] : null;
}
/** Notion "Stories" ≥ 1 → {total, posted} (posted clamped to 0…total). Otherwise null (a normal post). */
function painel_stories(array $p): ?array {
    $total = (int) floor((float) ($p['storiesTotal'] ?? 0));
    if ($total < 1) return null;
    return ['total' => $total, 'posted' => min($total, max(0, (int) floor((float) ($p['storiesPosted'] ?? 0))))];
}
function painel_recording_summary(array $r): array {
    return [
        'kind' => 'recording', 'id' => $r['id'], 'brand' => $r['brand'], 'title' => $r['title'], 'start' => $r['start'], 'end' => $r['end'],
        'allDay' => strlen($r['start']) === 10,
        'status' => RECORDING_STATUS_CODE[$r['status'] ?? ''] ?? null, 'address' => $r['address'],
    ];
}

// ── dates ───────────────────────────────────────────────────────────────────
function painel_add_days(string $ymd, int $n): string {
    return (new DateTimeImmutable($ymd . ' 00:00:00', new DateTimeZone('UTC')))->modify("$n day")->format('Y-m-d');
}
function painel_is_monday(string $ymd): bool {
    return (new DateTimeImmutable($ymd, new DateTimeZone('UTC')))->format('N') === '1';
}
function painel_monday_of(string $ymd): string {
    $n = (int) (new DateTimeImmutable($ymd, new DateTimeZone('UTC')))->format('N');
    return painel_add_days($ymd, 1 - $n);
}
function painel_today(): string {
    return painel_now()->format('Y-m-d');
}
/** Days an item occupies. Ending exactly at 00:00 does not occupy the next day. */
function painel_days_of(string $start, ?string $end): array {
    $first = substr($start, 0, 10);
    if ($end === null) return [$first];
    $last = substr($end, 0, 10);
    if (strlen($end) > 10 && substr($end, 11, 8) === '00:00:00' && $last > $first) $last = painel_add_days($last, -1);
    $out = [];
    for ($d = $first; $d <= $last; $d = painel_add_days($d, 1)) $out[] = $d;
    return $out;
}

function painel_sort_items(array &$items): void {
    usort($items, fn ($a, $b) => ((int) $b['allDay'] - (int) $a['allDay']) ?: (strcmp($a['start'], $b['start']) ?: strcmp($a['title'], $b['title'])));
}

/** date => summaries[], only this client's items with a date. */
function painel_items_by_day(array $data): array {
    $map = [];
    foreach ($data['posts'] as $p) {
        if ($p['date']) $map[substr($p['date'], 0, 10)][] = painel_post_summary($p);
    }
    foreach ($data['recordings'] as $r) {
        if (!$r['start']) continue;
        foreach (painel_days_of($r['start'], $r['end']) as $d) $map[$d][] = painel_recording_summary($r);
    }
    foreach ($map as &$list) painel_sort_items($list);
    return $map;
}

function painel_build_week(array $data, string $start): array {
    $map = painel_items_by_day($data);
    $days = [];
    for ($i = 0; $i < 7; $i++) {
        $d = painel_add_days($start, $i);
        $days[] = ['date' => $d, 'items' => $map[$d] ?? []];
    }
    return ['start' => $start, 'end' => painel_add_days($start, 6), 'today' => painel_today(), 'days' => $days, 'meta' => $data['meta']];
}

function painel_build_month(array $data, string $ym): array {
    $map = painel_items_by_day($data);
    ksort($map);
    $days = [];
    foreach ($map as $d => $items) {
        if (str_starts_with((string) $d, $ym)) $days[] = ['date' => (string) $d, 'items' => $items];
    }
    return ['month' => $ym, 'today' => painel_today(), 'days' => $days, 'meta' => $data['meta']];
}

/**
 * One item of THIS client, or null (→ 404). $data only ever holds the session client's
 * posts and recordings, so another client's id or a post with no Cliente cannot be found.
 */
function painel_build_item(array $data, string $id): ?array {
    foreach ($data['posts'] as $p) {
        if ($p['id'] !== $id || !$p['date']) continue;
        $rec = null;
        foreach ($data['recordings'] as $r) {
            if ($r['id'] === $p['recording'] && $r['start']) $rec = painel_recording_summary($r);
        }
        // sent with Postar: the panel's own address, only for Instagram, and the file leaves a day after it goes out
        $video = str_contains((string) $p['driveUrl'], '/painel/api/arquivo.php?') ? null : $p['driveUrl'];
        return [
            'kind' => 'post',
            'item' => painel_post_summary($p) + [
                'caption' => $p['caption'], 'hashtags' => $p['hashtags'], 'driveUrl' => $video,
                'drive' => painel_drive_media($video),
                'publishedUrl' => $p['publishedUrl'], 'recording' => $rec,
                'answer' => painel_post_answer($p),
            ],
            'meta' => $data['meta'],
        ];
    }
    foreach ($data['recordings'] as $r) {
        if ($r['id'] !== $id || !$r['start']) continue;
        $timed = strlen($r['start']) > 10 && $r['end'] !== null && strlen($r['end']) > 10;
        $posts = [];
        foreach ($data['posts'] as $p) {
            if ($p['recording'] === $r['id'] && $p['date']) $posts[] = painel_post_summary($p);
        }
        painel_sort_items($posts);
        return [
            'kind' => 'recording',
            'item' => painel_recording_summary($r) + [
                'durationMinutes' => $timed ? max(1, (int) round((strtotime($r['end']) - strtotime($r['start'])) / 60)) : null,
                'checklist' => array_values(array_filter(array_map('trim', explode("\n", $r['checklist'])), fn ($s) => $s !== '')),
                'posts' => $posts,
            ],
            'meta' => $data['meta'],
        ];
    }
    return null;
}

// ── suggestions (step 2.3) ──────────────────────────────────────────────────
/**
 * Internal row (+ 'brand') → the contract's Suggestion. $postsById = this account's dated posts: "Post gerado" is shown
 * only when it points at one of them (another client's post, or one with no Data, stays hidden: post = null).
 */
function painel_suggestion_summary(array $s, array $postsById): array {
    $type = SUGGESTION_TYPE_CODE[$s['type'] ?? ''] ?? null;
    if ($s['type'] !== null && $type === null) painel_log('warn', "tipo de sugestão desconhecido \"{$s['type']}\" (sugestão {$s['id']})");
    $p = $s['post'] !== null ? ($postsById[painel_id($s['post'])] ?? null) : null;
    return [
        'id' => $s['id'], 'brand' => $s['brand'], 'title' => $s['title'], 'type' => $type,
        'status' => SUGGESTION_STATUS_CODE[$s['status'] ?? ''] ?? null,
        'link' => $s['link'], 'note' => $s['note'], 'createdAt' => $s['createdAt'],
        'post' => $p ? painel_post_summary($p) : null,
    ];
}

/** This account's dated posts by id (the only posts a suggestion may link to). */
function painel_posts_by_id(array $data): array {
    $out = [];
    foreach ($data['posts'] as $p) if ($p['date']) $out[$p['id']] = $p;
    return $out;
}

/** GET suggestions.php: every brand's suggestions, newest first, plus the combined meta. */
function painel_build_suggestions(array $login): array {
    $data = painel_client_data($login);
    $posts = painel_posts_by_id($data);
    $items = $seen = [];
    $fetched = strtotime($data['meta']['updatedAt']);
    $stale = $data['meta']['stale'];
    foreach (painel_account_brands($login) as $brand) {
        $s = painel_suggestions($brand);
        foreach ($s['data'] as $x) {
            if (isset($seen[$x['id']])) continue; // linked to two brands of the account: shown once, under the first
            $seen[$x['id']] = 1;
            $items[] = painel_suggestion_summary($x + ['brand' => $brand['id']], $posts);
        }
        $fetched = min($fetched, $s['fetchedAt']);
        $stale = $stale || $s['stale'];
    }
    usort($items, fn ($a, $b) => strcmp((string) $b['createdAt'], (string) $a['createdAt']) ?: strcmp($a['id'], $b['id']));
    return [
        'items' => $items,
        'meta' => [
            'updatedAt' => (new DateTimeImmutable('@' . $fetched))->setTimezone(new DateTimeZone(PAINEL_TZ))->format('Y-m-d\TH:i:sP'),
            'stale' => $stale,
        ],
    ];
}

// ── recording requests (step 2.4) ───────────────────────────────────────────
const RECORDING_PENDING = ['Pedido de remarcação', 'Solicitada pelo cliente'];

/** Internal recording row (+ 'brand') → the contract's RecordingRequest (start may be null: a new request has no Data). */
function painel_request_summary(array $r): array {
    return [
        'id' => $r['id'], 'brand' => $r['brand'], 'title' => $r['title'],
        'status' => RECORDING_STATUS_CODE[$r['status'] ?? ''] ?? null,
        'start' => $r['start'], 'allDay' => $r['start'] !== null && strlen($r['start']) === 10,
    ];
}

/**
 * GET requests.php: this account's recordings waiting for Bruno (Status "Pedido de remarcação" or "Solicitada pelo
 * cliente"), with or without Data. The ones with a date first (soonest first), then the new ones (newest first).
 */
function painel_build_requests(array $login): array {
    $data = painel_client_data($login);
    $items = [];
    foreach ($data['recordings'] as $r) {
        if (in_array($r['status'], RECORDING_PENDING, true)) $items[] = $r;
    }
    usort($items, fn ($a, $b) => (($a['start'] === null) <=> ($b['start'] === null))
        ?: strcmp((string) $a['start'], (string) $b['start'])
        ?: strcmp((string) ($b['createdAt'] ?? ''), (string) ($a['createdAt'] ?? ''))
        ?: strcmp($a['id'], $b['id']));
    return ['items' => array_map('painel_request_summary', $items), 'meta' => $data['meta']];
}

/** Valid YYYY-MM-DD between 2000 and 2100? */
function painel_valid_date(string $s): bool {
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $s, $m)) return false;
    return checkdate((int) $m[2], (int) $m[3], (int) $m[1]) && $m[1] >= 2000 && $m[1] <= 2100;
}
