<?php
// Step 2.4, recordings waiting for Bruno.
//   GET  /painel/api/requests.php → this account's pending requests: recordings "Pedido de remarcação" (they keep their
//        date) and "Solicitada pelo cliente" (new, no date yet). Shown in the panel as "aguardando confirmação".
//   POST /painel/api/requests.php {"brand"?, "note", "options":[{date,period}]} → "Sugerir gravação": creates a Gravação
//        with Status "Solicitada pelo cliente", NO Data (it isn't scheduled until Bruno confirms), "Pedido do cliente" =
//        what to record + the 1–3 dates, Título = "Pedido de gravação · sex 12/12 (tarde) ou seg 15/12".
//        Goes through lib/write.php; a brand other than the login is checked live (Ativo + Conta).
//        Optional "key" (2.6): one random key per opened form; a repeat with the same key creates nothing and gets the
//        same answer (the page read back from Notion).
// Bruno confirms by setting Data (with the time) and Status "Confirmada". Contract: docs/API.md.
// Same rules and texts as scripts/fixtures-data.mjs (buildRequest).
declare(strict_types=1);
require_once __DIR__ . '/lib/requests.php';
require_once __DIR__ . '/lib/mail.php';
require_once __DIR__ . '/lib/admin.php';

const REQUEST_MESSAGE = 'Pedido enviado! O Bruno vai confirmar a data com você.';

function painel_request_recording(): never {
    $w = painel_write_begin('pedido_gravacao');
    $b = $w['body'];
    $brand = painel_brand_param($w);
    $note = painel_valid_text($b['note'] ?? null, PAINEL_REQUEST_TEXT_MAX);
    $options = painel_valid_options($b['options'] ?? null);
    painel_require_brand($w, $brand);

    $text = 'Gravação pedida pelo cliente em ' . painel_now_text() . ".\n"
        . "O que gravar: $note\n"
        . painel_options_block($options);
    $key = painel_send_key($w);   // 2.6: the same request repeated (bad connection) creates nothing new
    if ($key !== null && ($first = painel_send_claim($key)) !== null) {
        painel_log('info', 'pedido de gravação repetido (mesma chave): nada criado');
        painel_request_answer(painel_send_page($first), $brand);
    }
    try {
        $page = notion_create_page('Gravações', [
            P('Título') => ['title' => notion_rich_text('Pedido de gravação · ' . painel_options_short($options))],
            P('Cliente') => ['relation' => [['id' => $brand]]],
            P('Status') => ['select' => ['name' => 'Solicitada pelo cliente']],
            P('Pedido do cliente') => ['rich_text' => notion_rich_text($text)],
        ]);
    } catch (Throwable $e) {
        if ($key !== null) painel_send_release($key);   // nothing created: a repeat may try again
        throw $e;
    }
    $id = painel_id((string) ($page['id'] ?? ''));
    if ($key !== null) ($id !== '' ? painel_send_done($key, $id) : painel_send_release($key));
    painel_write_done($w, $id !== '' ? $id : '-', isset($page['properties']) ? $page : null, 'Gravações');
    if (painel_alerts_on()) {   // 3.1
        painel_alert('pedido_gravacao', ['brand' => painel_client_name($brand) ?: $w['client']['name'], 'text' => $text, 'id' => $id]);
    }

    painel_admin_notify(['title' => 'Pedido de gravação: ' . (painel_client_name($brand) ?: $w['client']['name']),
        'body' => painel_options_short($options)]);   // 3.7
    painel_request_answer($page, $brand);
}

/** 200 answer for a created request (first send or a repeat). It IS created: if $page can't be read as a row, item = null. */
function painel_request_answer(?array $page, string $brand): never {
    $item = null;
    try {
        if (isset($page['properties'])) $item = painel_request_summary(painel_recording_row($page) + ['brand' => $brand]);
    } catch (Throwable $e) {
        painel_log('warn', 'pedido de gravação criado, mas a resposta do Notion não tem as propriedades esperadas (' . $e->getMessage() . '); item = null');
    }
    painel_json(200, ['message' => REQUEST_MESSAGE, 'item' => $item]);
}

painel_run(function () {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') painel_request_recording();
    painel_method(['GET', 'POST']);
    [$client] = painel_require_session();
    painel_json(200, painel_build_requests($client));
});
