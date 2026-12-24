<?php
// 6.11 /painel/api/combinar.php — ideas and recording dates Bruno asked this account about. Contract: docs/API.md
//   GET  → {ideias:[…], enquetes:[…]}   (nothing asked = both empty)
//   POST {"tipo":"ideia","id","resposta":"aprovada"|"ajuste","comentario"?}   (ajuste needs the comment)
//   POST {"tipo":"enquete","id","opcao": n | -1,"comentario"?}                (-1 = none of these: needs the comment)
//        → {result: ok | encerrada, message, ideias, enquetes}
// The panel's own store only: nothing here writes to Notion.
declare(strict_types=1);
require_once __DIR__ . '/lib/write.php';
require_once __DIR__ . '/lib/combinar.php';
require_once __DIR__ . '/lib/admin.php';

painel_run(function () {
    if (painel_method(['GET', 'POST']) === 'GET') {
        [$client] = painel_require_session();
        painel_json(200, painel_combinar_view(array_column(painel_account_brands($client), 'id')));
    }
    $w = painel_write_begin('combinar');
    $keys = array_column(painel_account_brands($w['client']), 'id');
    $r = painel_combinar_answer($w, $keys);
    painel_audit($w['client'], 'combinar', $w['body']['id'], $r['result']);
    if (isset($r['aviso'])) painel_admin_notify(['title' => $r['aviso'][0] . ': ' . $w['client']['name'], 'body' => $r['aviso'][1]]);
    unset($r['aviso']);
    painel_json(200, $r + painel_combinar_view($keys));
});
