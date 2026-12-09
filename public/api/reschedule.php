<?php
// POST /painel/api/reschedule.php {"id","reason","options":[{date,period}]} → "Pedir remarcação" (step 2.4).
// Goes through lib/write.php (session, origin, 30/h, ownership read live from Notion).
// Writes Gravações "Status" = Pedido de remarcação and "Pedido do cliente" (reason + the 1–3 dates the client can do).
// The recording's Data is NEVER changed: Bruno confirms a new date, then sets Status back to Confirmada.
// Already asked, or a recording that can't be moved from the panel: 200 with a clear message and nothing written.
// Contract: docs/API.md. Same texts as scripts/fixtures-data.mjs RESCHEDULE_MESSAGES.
declare(strict_types=1);
require __DIR__ . '/lib/requests.php';
require __DIR__ . '/lib/mail.php';
require __DIR__ . '/lib/admin.php';

const RESCHEDULE_MESSAGES = [
    'ok' => 'Pedido de remarcação enviado ao Bruno. A data só muda quando ele confirmar.',
    'ja_pedido' => 'Você já pediu a remarcação desta gravação. O Bruno vai responder.',
    'nao_remarcavel' => 'Esta gravação não pode ser remarcada pelo painel. Fale com o Bruno no WhatsApp.',
];

/** ok | ja_pedido | nao_remarcavel. Only a "Confirmada" / "A confirmar" recording that hasn't started can be moved. */
function painel_reschedule_state(array $r): string {
    if ($r['status'] === 'Pedido de remarcação') return 'ja_pedido';
    if (!in_array($r['status'], ['Confirmada', 'A confirmar'], true) || $r['start'] === null) return 'nao_remarcavel';
    $started = strlen($r['start']) === 10 ? $r['start'] < painel_today() : strtotime($r['start']) <= painel_now()->getTimestamp();
    return $started ? 'nao_remarcavel' : 'ok';
}

painel_run(function () {
    $w = painel_write_begin('remarcacao');
    $b = $w['body'];
    $id = is_string($b['id'] ?? null) ? $b['id'] : '';
    $reason = painel_valid_text($b['reason'] ?? null, PAINEL_REQUEST_TEXT_MAX);
    $options = painel_valid_options($b['options'] ?? null);
    $page = painel_owned_page($w, 'Gravações', $id);
    $row = painel_recording_row($page);
    $result = painel_reschedule_state($row);

    if ($result === 'ok') {
        $text = 'Remarcação pedida pelo cliente em ' . painel_now_text() . ".\n"
            . 'Data marcada: ' . painel_when_text($row['start']) . "\n"
            . "Motivo: $reason\n"
            . painel_options_block($options);
        $updated = notion_update_page($id, [
            P('Status') => ['select' => ['name' => 'Pedido de remarcação']],
            P('Pedido do cliente') => ['rich_text' => notion_rich_text($text)],
        ]);
        painel_write_done($w, $id, isset($updated['properties']) ? $updated : null, 'Gravações');
        if (painel_alerts_on()) {   // 3.1
            painel_alert('remarcacao', ['brand' => painel_page_brand($page, $w['client']), 'title' => $row['title'], 'text' => $text, 'id' => $id]);
        }
        painel_admin_notify(['title' => 'Remarcação pedida: ' . painel_page_brand($page, $w['client']),
            'body' => $row['title'] . ' · ' . painel_options_short($options)]);   // 3.7
    } else {
        painel_audit($w['client'], 'remarcacao', $id, $result);
        painel_cache_sync_recording($page); // the live page differs from what the client saw: show it now
    }

    // The recording as the client now sees it. The write already happened: if Notion fails here, item = null, not 502.
    $item = null;
    try {
        foreach (painel_client_data($w['client'])['recordings'] as $r) {
            if ($r['id'] === $id && $r['start']) $item = painel_recording_summary($r);
        }
    } catch (NotionError $e) {
        painel_log('warn', "remarcação: pedido gravado, mas a releitura falhou ({$e->kind}); item = null");
    }
    painel_json(200, ['result' => $result, 'message' => RESCHEDULE_MESSAGES[$result], 'item' => $item]);
});
