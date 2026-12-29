<?php
// Step 6.9.3.5 "Editar post" on the admin's post page: title, caption, date and time, video link → Notion.
//   {action:"editar", id, antes:{…}, novo:{…}}: both hold the same fields, only the changed ones. "antes" is what Bruno saw: if
//   Notion has something else by now, nothing is written and the app shows the fresh version (409).
//   A new video on an approved post sends it back to "Para aprovar" (the 6.4 fingerprint rule, here at once). A new date or
//   time does not: the client approves the post, Bruno chooses when it goes out (2026-12-28).
//   A post the panel publishes by itself must keep a time still to come while it is Aprovado / Agendado: without it nobody would post it.
//   {action:"agendar", id, antes: <date Bruno saw>, date}: date + Status Agendado in one write, only for an approved post.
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

/** The live Posts page, or null when it isn't one (any more). */
function painel_edit_page(string $id): ?array {
    try {
        $page = notion_request('GET', "/pages/$id");
    } catch (NotionError $e) {
        if (!in_array($e->status, [400, 404], true)) throw $e;
        return null;
    }
    $ds = painel_id(painel_config()['data_sources']['Posts'] ?? '');
    return empty($page['in_trash']) && painel_id($page['parent']['data_source_id'] ?? '') === $ds ? $page : null;
}

/** Bruno's "Agendar". @return array{0: string, 1: ?array}  ok | conflito | publicado | sem_aprovacao | passou | nao_encontrado, the post now */
function painel_schedule_post(string $id, mixed $antes, mixed $date): array {
    if (!preg_match('/^[0-9a-f]{32}\z/', $id) || ($antes !== null && !is_string($antes))) painel_error('parametro_invalido');
    $want = painel_edit_value('date', $date);
    if ($want === null || strlen($want) === 10) painel_error('entrada_invalida', ['field' => 'date']);   // it needs a time to go out
    $page = painel_edit_page($id);
    if ($page === null) return ['nao_encontrado', null];
    $live = painel_post_row($page);
    $no = in_array($live['status'], ['Publicado', 'Medido'], true) || $live['publishedUrl'] !== null ? 'publicado'
        : ($live['date'] !== $antes ? 'conflito' : (!painel_post_approved($live) ? 'sem_aprovacao' : null));
    if ($no !== null) {
        painel_cache_sync_post($page);   // show the fresh version now
        return [$no, $live];
    }
    if (strtotime($want) <= painel_now()->getTimestamp()) return ['passou', $live];
    $updated = notion_update_page($id, [P('Data') => ['date' => ['start' => $want]], P('Status') => ['select' => ['name' => 'Agendado']]]);
    if (painel_approval_get($id) === null) painel_approval_record($id, $live, 'notion');   // approved in Notion, not seen by the rules yet
    painel_reopen_forget($id);
    if (isset($updated['properties'])) painel_cache_sync_post($updated);
    else foreach (ids_of(prop($page, 'Cliente', 'relation', 'Posts')) as $cid) painel_cache_expire('posts_' . painel_id($cid));
    return ['ok', isset($updated['properties']) ? painel_post_row($updated) : ['date' => $want, 'status' => 'Agendado'] + $live];
}

/** @return array{0: string, 1: ?array}  result: ok | igual | conflito | publicado | sem_hora | passou | nao_encontrado, the post as it is now */
function painel_edit_post(string $id, mixed $antes, mixed $novo): array {
    if (!preg_match('/^[0-9a-f]{32}\z/', $id) || !is_array($antes) || !is_array($novo) || !$novo || array_diff(array_keys($novo), PAINEL_EDIT_FIELDS)
        || array_diff_key($novo, $antes)) painel_error('parametro_invalido');
    $want = [];
    foreach ($novo as $k => $v) $want[$k] = painel_edit_value($k, $v);
    $page = painel_edit_page($id);
    if ($page === null) return ['nao_encontrado', null];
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
    if (array_key_exists('date', $want) && in_array($live['status'], PAINEL_APPROVED_STATUS, true) && !array_key_exists('driveUrl', $want)) {   // a new video takes it off the schedule anyway
        $auto = array_filter(ids_of(prop($page, 'Cliente', 'relation', 'Posts')), fn ($cid) => painel_post_auto($live, painel_id($cid)));
        if ($auto && strlen((string) $want['date']) <= 10) return ['sem_hora', $live];
        if ($auto && strtotime($want['date']) <= painel_now()->getTimestamp()) return ['passou', $live];
    }
    $props = [];
    foreach ($want as $k => $v) {
        $props += match ($k) {
            'title' => [P('Título') => ['title' => notion_rich_text($v)]],
            'caption' => [P('Legenda') => ['rich_text' => notion_rich_text($v)]],
            'date' => [P('Data') => ['date' => $v === null ? null : ['start' => $v]]],
            'driveUrl' => [P('Link Drive') => ['url' => $v]],
        };
    }
    $back = array_key_exists('driveUrl', $want) && painel_edit_reopens($live);
    if ($back) $props += [P('Status') => ['select' => ['name' => 'Para aprovar']], P('Aprovação') => ['select' => null], P('Respondido em') => ['date' => null]];
    $updated = notion_update_page($id, $props);
    if ($back) {
        painel_approval_forget($id);
        painel_reopen_remember($id, $live['status']);   // approved again → the rules put this Status back
    }
    if (isset($updated['properties'])) painel_cache_sync_post($updated);
    else foreach (ids_of(prop($page, 'Cliente', 'relation', 'Posts')) as $cid) painel_cache_expire('posts_' . painel_id($cid));
    return [$back ? 'reaberto' : 'ok', isset($updated['properties']) ? painel_post_row($updated) : $want + $live];
}

/** Approved by the client or by Bruno: a new video needs a new approval. */
function painel_edit_reopens(array $p): bool {
    return in_array($p['status'], PAINEL_APPROVED_STATUS, true) || ($p['status'] === 'Para aprovar' && $p['approval'] === 'Aprovado');
}
