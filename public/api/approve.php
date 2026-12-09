<?php
// POST /painel/api/approve.php {"id","decision":"aprovar"|"ajuste","comment"} → the client answers a post "Para aprovar" (step 2.2).
// Goes through lib/write.php (session, origin, 30/h, ownership read live from Notion).
// Writes Posts."Aprovação" (Aprovado | Ajuste pedido), "Comentário do cliente", "Respondido em". Never changes "Status":
// Bruno moves the post on. To ask again (new version), he sets "Aprovação" back to Pendente (or empties it).
// Answering twice, or a post that is no longer "Para aprovar": 200 with a clear message and nothing written.
// Contract: docs/API.md. Same texts as scripts/fixtures-data.mjs APPROVE_MESSAGES.
declare(strict_types=1);
require __DIR__ . '/lib/write.php';
require __DIR__ . '/lib/mail.php';

const APPROVE_MESSAGES = [
    'aprovar' => 'Aprovado! O Bruno já recebeu sua resposta.',
    'ajuste' => 'Pedido de ajuste enviado ao Bruno.',
    'ja_respondido' => 'Este post já foi respondido.',
    'fora_de_aprovacao' => 'Este post não está mais esperando aprovação.',
];

painel_run(function () {
    $w = painel_write_begin('aprovacao');
    $b = $w['body'];
    $decision = $b['decision'] ?? null;
    if ($decision !== 'aprovar' && $decision !== 'ajuste') painel_error('parametro_invalido');
    $id = is_string($b['id'] ?? null) ? $b['id'] : '';
    // A change request needs a comment; an approval may carry one.
    $comment = painel_valid_text($b['comment'] ?? null, 1000, $decision === 'ajuste');
    $page = painel_owned_page($w, 'Posts', $id);

    $props = $page['properties'] ?? [];
    $status = $props[P('Status')]['select']['name'] ?? null;
    $answer = $props[P('Aprovação')]['select']['name'] ?? null;
    $result = $status !== 'Para aprovar' ? 'fora_de_aprovacao'
        : (in_array($answer, ['Aprovado', 'Ajuste pedido'], true) ? 'ja_respondido' : 'ok');

    if ($result === 'ok') {
        $updated = notion_update_page($id, [
            P('Aprovação') => ['select' => ['name' => $decision === 'aprovar' ? 'Aprovado' : 'Ajuste pedido']],
            P('Comentário do cliente') => ['rich_text' => notion_rich_text($comment)],
            P('Respondido em') => ['date' => ['start' => painel_now()->format('Y-m-d\TH:i:sP')]],
        ]);
        $w['action'] = $decision === 'aprovar' ? 'aprovar' : 'ajuste';
        // Notion answers the PATCH with the whole page: that goes into the cache as is.
        painel_write_done($w, $id, isset($updated['properties']) ? $updated : null);
        if (painel_alerts_on()) {   // 3.1: email to Bruno, sent after the client has its answer
            painel_alert($w['action'], ['brand' => painel_page_brand($page, $w['client']), 'title' => painel_page_title($page),
                'start' => painel_local($props[P('Data')]['date']['start'] ?? null), 'comment' => $comment, 'id' => $id]);
        }
    } else {
        painel_audit($w['client'], 'aprovacao', $id, $result);
        // The live page differs from what the client saw (answered elsewhere, or Bruno moved it on): show it now.
        painel_cache_sync_post($page);
    }

    // The post as the client now sees it. The write already happened: if Notion fails here, item = null, not 502.
    $item = null;
    try {
        foreach (painel_client_data($w['client'])['posts'] as $p) {
            if ($p['id'] === $id && $p['date']) $item = painel_post_summary($p);
        }
    } catch (NotionError $e) {
        painel_log('warn', "aprovação: resposta gravada, mas a releitura falhou ({$e->kind}); item = null");
    }
    painel_json(200, ['result' => $result, 'message' => APPROVE_MESSAGES[$result === 'ok' ? $decision : $result], 'item' => $item]);
});
