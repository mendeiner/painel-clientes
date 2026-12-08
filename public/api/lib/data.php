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
];
const RECORDING_STATUS_CODE = [
    'Confirmada' => 'confirmada', 'A confirmar' => 'a_confirmar',
    'Solicitada pelo cliente' => 'solicitada_cliente', 'Pedido de remarcação' => 'pedido_remarcacao',
];
const PLATFORM_CODE = ['IG Reel' => 'ig_reel', 'IG Feed' => 'ig_feed', 'IG Story' => 'ig_story', 'TikTok' => 'tiktok'];

const PROPS = [
    'Clientes' => ['Nome', 'Token', 'PIN', 'ICS Token', 'Logo', 'Ativo'],
    'Posts' => ['Título', 'Cliente', 'Data', 'Plataforma', 'Status', 'Legenda', 'Hashtags', 'Link Drive', 'Link publicado', 'Gravação'],
    'Gravações' => ['Título', 'Cliente', 'Data', 'Endereço', 'Checklist', 'Status'],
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

// ── loaders (cached 60 s each) ──────────────────────────────────────────────
/** All clients, WITH secrets (token, PIN, ICS token). Server-side only: never send this list. */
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
                'icsToken' => txt($pg, 'ICS Token', 'rich_text', 'Clientes') ?? '',
                'logoUrl' => https_or_null(txt($pg, 'Logo', 'url', 'Clientes')),
                'active' => (bool) prop($pg, 'Ativo', 'checkbox', 'Clientes'),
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
            $date = prop($pg, 'Data', 'date', 'Posts');
            $status = prop($pg, 'Status', 'select', 'Posts');
            $rec = ids_of(prop($pg, 'Gravação', 'relation', 'Posts'));
            $out[] = [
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
            ];
        }
        return $out;
    });
}

/** One client's recordings, internal shape. Linked posts come from Posts.Gravação (no 25-item relation limit). */
function painel_recordings(array $client): array {
    return painel_cache('gravacoes_' . $client['id'], function () use ($client) {
        $filter = ['property' => P('Cliente'), 'relation' => ['contains' => $client['notionId']]];
        $out = [];
        foreach (notion_query_all('Gravações', $filter, array_map('P', PROPS['Gravações'])) as $pg) {
            if (!in_array($client['id'], ids_of(prop($pg, 'Cliente', 'relation', 'Gravações')), true)) continue;
            $date = prop($pg, 'Data', 'date', 'Gravações');
            $status = prop($pg, 'Status', 'select', 'Gravações');
            $out[] = [
                'id' => painel_id($pg['id']),
                'title' => txt($pg, 'Título', 'title', 'Gravações') ?? '(sem título)',
                'start' => painel_local($date['start'] ?? null),
                'end' => painel_local($date['end'] ?? null),
                'status' => $status['name'] ?? null,
                'address' => txt($pg, 'Endereço', 'rich_text', 'Gravações'),
                'checklist' => txt($pg, 'Checklist', 'rich_text', 'Gravações') ?? '',
            ];
        }
        return $out;
    });
}

/** Posts + recordings of one client, plus the combined meta. */
function painel_client_data(array $client): array {
    $p = painel_posts($client);
    $r = painel_recordings($client);
    return [
        'posts' => $p['data'],
        'recordings' => $r['data'],
        'meta' => [
            'updatedAt' => (new DateTimeImmutable('@' . min($p['fetchedAt'], $r['fetchedAt'])))
                ->setTimezone(new DateTimeZone(PAINEL_TZ))->format('Y-m-d\TH:i:sP'),
            'stale' => $p['stale'] || $r['stale'],
        ],
    ];
}

// ── contract shapes ─────────────────────────────────────────────────────────
function painel_post_summary(array $p): array {
    $platforms = [];
    foreach ($p['platforms'] as $label) {
        if (isset(PLATFORM_CODE[$label])) $platforms[] = PLATFORM_CODE[$label];
        else painel_log('warn', "plataforma desconhecida \"$label\" ignorada (post {$p['id']})");
    }
    return [
        'kind' => 'post', 'id' => $p['id'], 'title' => $p['title'], 'start' => $p['date'],
        'allDay' => strlen($p['date']) === 10,
        'status' => POST_STATUS_CODE[$p['status'] ?? ''] ?? null, 'platforms' => $platforms,
    ];
}
function painel_recording_summary(array $r): array {
    return [
        'kind' => 'recording', 'id' => $r['id'], 'title' => $r['title'], 'start' => $r['start'], 'end' => $r['end'],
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
        return [
            'kind' => 'post',
            'item' => painel_post_summary($p) + [
                'caption' => $p['caption'], 'hashtags' => $p['hashtags'], 'driveUrl' => $p['driveUrl'],
                'publishedUrl' => $p['publishedUrl'], 'recording' => $rec,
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

/** Valid YYYY-MM-DD between 2000 and 2100? */
function painel_valid_date(string $s): bool {
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $s, $m)) return false;
    return checkdate((int) $m[2], (int) $m[3], (int) $m[1]) && $m[1] >= 2000 && $m[1] <= 2100;
}
