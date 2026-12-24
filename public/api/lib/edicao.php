<?php
// Step 6.9.3.5 "Editar post" on the admin's post page: title, caption, date and time, video link → Notion.
//   {action:"editar", id, antes:{…}, novo:{…}}: both hold the same fields, only the changed ones. "antes" is what Bruno saw: if
//   Notion has something else by now, nothing is written and the app shows the fresh version (409).
//   A new video or date on an approved post sends it back to "Para aprovar" (the 6.4 fingerprint rule, here at once).
//   A post that already went out keeps its date and video.
declare(strict_types=1);
require_once __DIR__ . '/pipeline.php';

const PAINEL_EDIT_FIELDS = ['title', 'caption', 'date', 'driveUrl'];

/** The clean value of one field, or 422. */
function painel_edit_value(string $k, mixed $v): ?string {
    if ($k === 'title') return preg_replace('/\s+/u', ' ', painel_valid_text($v, 200));
    if ($k === 'caption') return painel_valid_text($v, 2200, false);   // Instagram's own limit
    if ($k === 'driveUrl') return painel_valid_link($v, false);
    if ($v === null || $v === '') return null;
    if (!is_string($v) || !preg_match('/^(\d{4}-\d{2}-\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d)?\z/', $v, $m) || !painel_valid_date($m[1])) painel_error('entrada_invalida', ['field' => 'date']);
    return strlen($v) === 10 ? $v : (new DateTimeImmutable($v, new DateTimeZone(PAINEL_TZ)))->format('Y-m-d\TH:i:sP');
}

/** @return array{0: string, 1: ?array}  result: ok | igual | conflito | publicado | nao_encontrado, the post as it is now */
function painel_edit_post(string $id, mixed $antes, mixed $novo): array {
    if (!preg_match('/^[0-9a-f]{32}\z/', $id) || !is_array($antes) || !is_array($novo) || !$novo || array_diff(array_keys($novo), PAINEL_EDIT_FIELDS)
        || array_diff_key($novo, $antes)) painel_error('parametro_invalido');
    $want = [];
    foreach ($novo as $k => $v) $want[$k] = painel_edit_value($k, $v);
    try {
        $page = notion_request('GET', "/pages/$id");
    } catch (NotionError $e) {
        if (!in_array($e->status, [400, 404], true)) throw $e;
        $page = null;
    }
    $ds = painel_id(painel_config()['data_sources']['Posts'] ?? '');
    if ($page === null || !empty($page['in_trash']) || painel_id($page['parent']['data_source_id'] ?? '') !== $ds) return ['nao_encontrado', null];
    $live = painel_post_row($page);
    foreach ($want as $k => $v) {
        if (($antes[$k] ?? null) !== $live[$k]) {
            painel_cache_sync_post($page);   // show the fresh version now
            return ['conflito', $live];
        }
    }
    $want = array_filter($want, fn ($v, $k) => $v !== $live[$k], ARRAY_FILTER_USE_BOTH);
    if (!$want) return ['igual', $live];
    $moves = array_key_exists('date', $want) || array_key_exists('driveUrl', $want);
    if ($moves && in_array($live['status'], ['Publicado', 'Medido'], true)) return ['publicado', $live];
    $props = [];
    foreach ($want as $k => $v) {
        $props += match ($k) {
            'title' => [P('Título') => ['title' => notion_rich_text($v)]],
            'caption' => [P('Legenda') => ['rich_text' => notion_rich_text($v)]],
            'date' => [P('Data') => ['date' => $v === null ? null : ['start' => $v]]],
            'driveUrl' => [P('Link Drive') => ['url' => $v]],
        };
    }
    $back = $moves && painel_edit_reopens($live);
    if ($back) $props += [P('Status') => ['select' => ['name' => 'Para aprovar']], P('Aprovação') => ['select' => null], P('Respondido em') => ['date' => null]];
    $updated = notion_update_page($id, $props);
    if ($back) painel_approval_forget($id);
    if (isset($updated['properties'])) painel_cache_sync_post($updated);
    else foreach (ids_of(prop($page, 'Cliente', 'relation', 'Posts')) as $cid) painel_cache_expire('posts_' . painel_id($cid));
    return [$back ? 'reaberto' : 'ok', isset($updated['properties']) ? painel_post_row($updated) : $want + $live];
}

/** Approved by the client or by Bruno: a new video or date needs a new approval. */
function painel_edit_reopens(array $p): bool {
    return in_array($p['status'], PAINEL_APPROVED_STATUS, true) || ($p['status'] === 'Para aprovar' && $p['approval'] === 'Aprovado');
}
