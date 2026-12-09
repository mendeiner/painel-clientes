<?php
// Step 2.4, recordings waiting for Bruno.
//   GET  /painel/api/requests.php → this account's pending requests: recordings "Pedido de remarcação" (they keep their
//        date) and "Solicitada pelo cliente" (new, no date yet). Shown in the panel as "aguardando confirmação".
//   POST /painel/api/requests.php {"brand"?, "note", "options":[{date,period}]} → "Sugerir gravação": creates a Gravação
//        with Status "Solicitada pelo cliente", NO Data (it isn't scheduled until Bruno confirms), "Pedido do cliente" =
//        what to record + the 1–3 dates, Título = "Pedido de gravação · sex 12/12 (tarde) ou seg 15/12".
//        Goes through lib/write.php; a brand other than the login is checked live (Ativo + Conta).
// Bruno confirms by setting Data (with the time) and Status "Confirmada". Contract: docs/API.md.
// Same rules and texts as scripts/fixtures-data.mjs (buildRequest).
declare(strict_types=1);
require __DIR__ . '/lib/requests.php';
require __DIR__ . '/lib/mail.php';
require __DIR__ . '/lib/admin.php';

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
    $page = notion_create_page('Gravações', [
        P('Título') => ['title' => notion_rich_text('Pedido de gravação · ' . painel_options_short($options))],
        P('Cliente') => ['relation' => [['id' => $brand]]],
        P('Status') => ['select' => ['name' => 'Solicitada pelo cliente']],
        P('Pedido do cliente') => ['rich_text' => notion_rich_text($text)],
    ]);
    $id = painel_id((string) ($page['id'] ?? ''));
    painel_write_done($w, $id !== '' ? $id : '-', isset($page['properties']) ? $page : null, 'Gravações');
    if (painel_alerts_on()) {   // 3.1
        painel_alert('pedido_gravacao', ['brand' => painel_client_name($brand) ?: $w['client']['name'], 'text' => $text, 'id' => $id]);
    }

    painel_admin_notify(['title' => 'Pedido de gravação: ' . (painel_client_name($brand) ?: $w['client']['name']),
        'body' => painel_options_short($options)]);   // 3.7
    // The new request as the panel lists it. It IS created: if Notion's answer can't be read as a row, item = null.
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
