<?php
// POST /painel/api/approve.php {"id","decision":"aprovar"|"ajuste"|"desfazer","comment","blocked"?} → the client answers a post
// "Para aprovar" (step 2.2), or takes the answer back within 1 minute (4.1, "Desfazer").
// Goes through lib/write.php (session, origin, 30/h, ownership read live from Notion).
// Writes Posts."Aprovação" (Aprovado | Ajuste pedido), "Comentário do cliente", "Respondido em". Never changes "Status":
// Bruno moves the post on (or, if it was already scheduled before it changed, the cron job "regras" puts it back). To ask again (new version), he sets "Aprovação" back to Pendente (or empties it).
// Answering twice, or a post that is no longer "Para aprovar": 200 with a clear message and nothing written.
// Bruno's email (3.1) waits PAINEL_UNDO_HOLD seconds in the outbox, so an undone answer never reaches him.
// "desfazer": only while "Respondido em" is at most PAINEL_UNDO_SECONDS old AND the email is still waiting (or alerts are
// off) → Aprovação, Comentário do cliente and Respondido em are emptied: the post waits for an answer again.
// 6.4: "ajuste" + blocked:true = "Não pode ser publicado assim" → also Status = Bloqueado (never published), a push to
// Bruno right away and the email (kind "bloqueado"). "aprovar" records the approval fingerprint (lib/pipeline.php);
// "desfazer" forgets it, and a Bloqueado set by that answer goes back to Para aprovar.
// Contract: docs/API.md. Same texts as scripts/fixtures-data.mjs APPROVE_MESSAGES.
declare(strict_types=1);
require __DIR__ . '/lib/write.php';
require __DIR__ . '/lib/mail.php';
require __DIR__ . '/lib/pipeline.php';
require __DIR__ . '/lib/admin.php';   // painel_admin_notify (6.4: Bloqueado)

const APPROVE_MESSAGES = [
    'aprovar' => 'Aprovado! Sua resposta vai para o Bruno.',
    'ajuste' => 'Pedido de ajuste enviado ao Bruno.',
    'bloqueado' => 'Pedido enviado. Este post não será publicado assim: o Bruno já foi avisado.',
    'desfeito' => 'Resposta desfeita. O post continua esperando sua aprovação.',
    'ja_respondido' => 'Este post já foi respondido.',
    'fora_de_aprovacao' => 'Este post não está mais esperando aprovação.',
    'prazo_encerrado' => 'Não dá mais para desfazer. Fale com o Bruno no WhatsApp.',
];
const PAINEL_UNDO_SECONDS = 70;   // the app shows 60 s; 10 s more for a slow connection
const PAINEL_UNDO_HOLD = 80;      // Bruno's email waits this long (always longer than the undo window)

painel_run(function () {
    $w = painel_write_begin('aprovacao');
    $b = $w['body'];
    $decision = $b['decision'] ?? null;
    if (!in_array($decision, ['aprovar', 'ajuste', 'desfazer'], true)) painel_error('parametro_invalido');
    $id = is_string($b['id'] ?? null) ? $b['id'] : '';
    // A change request needs a comment; an approval may carry one; an undo ignores it.
    $comment = $decision === 'desfazer' ? null : painel_valid_text($b['comment'] ?? null, 1000, $decision === 'ajuste');
    $blocked = $b['blocked'] ?? false;
    if (!is_bool($blocked) || ($blocked && $decision !== 'ajuste')) painel_error('parametro_invalido');
    $page = painel_owned_page($w, 'Posts', $id);

    $props = $page['properties'] ?? [];
    $status = $props[P('Status')]['select']['name'] ?? null;
    $answer = $props[P('Aprovação')]['select']['name'] ?? null;
    $answered = in_array($answer, ['Aprovado', 'Ajuste pedido'], true);

    if ($decision === 'desfazer') {
        $at = strtotime((string) ($props[P('Respondido em')]['date']['start'] ?? ''));
        $result = !in_array($status, ['Para aprovar', 'Bloqueado'], true) || !$answered ? 'fora_de_aprovacao'
            : (($at === false || time() - $at > PAINEL_UNDO_SECONDS) ? 'prazo_encerrado' : 'ok');
        // Bruno's email must still be waiting: take it back first (if it already went, the answer stands)
        // (called also without e-mail: it takes n8n's hidden event back too)
        if ($result === 'ok' && !painel_alert_cancel('aprovacao:' . painel_id($id)) && painel_alerts_on()) $result = 'prazo_encerrado';
        if ($result === 'ok') {
            $undo = [
                P('Aprovação') => ['select' => null],
                P('Comentário do cliente') => ['rich_text' => []],
                P('Respondido em') => ['date' => null],
            ];
            if ($status === 'Bloqueado') $undo[P('Status')] = ['select' => ['name' => 'Para aprovar']];
            $updated = notion_update_page($id, $undo);
            painel_approval_forget($id);
            $w['action'] = 'desfazer';
            painel_write_done($w, $id, isset($updated['properties']) ? $updated : null);
        } else {
            painel_audit($w['client'], 'desfazer', $id, $result);
            painel_cache_sync_post($page);
        }
        approve_reply($w, $id, $result === 'ok' ? 'desfeito' : $result);
    }

    $result = $status !== 'Para aprovar' ? 'fora_de_aprovacao' : ($answered ? 'ja_respondido' : 'ok');

    if ($result === 'ok') {
        $props2 = [
            P('Aprovação') => ['select' => ['name' => $decision === 'aprovar' ? 'Aprovado' : 'Ajuste pedido']],
            P('Comentário do cliente') => ['rich_text' => notion_rich_text($comment)],
            P('Respondido em') => ['date' => ['start' => painel_now()->format('Y-m-d\TH:i:sP')]],
        ];
        if ($blocked) $props2[P('Status')] = ['select' => ['name' => 'Bloqueado']];
        $updated = notion_update_page($id, $props2);
        $w['action'] = $decision === 'aprovar' ? 'aprovar' : ($blocked ? 'bloqueado' : 'ajuste');
        if ($decision === 'aprovar') painel_approval_record($id, painel_post_row(isset($updated['properties']) ? $updated : $page), 'cliente');
        // Notion answers the PATCH with the whole page: that goes into the cache as is.
        painel_write_done($w, $id, isset($updated['properties']) ? $updated : null);
        // 3.1: email to Bruno, sent after the client has its answer; also n8n's event (6.9.8)
        painel_alert($w['action'], ['brand' => painel_page_brand($page, $w['client']), 'title' => painel_page_title($page),
            'start' => painel_local($props[P('Data')]['date']['start'] ?? null), 'comment' => $comment, 'id' => $id],
            ['ref' => 'aprovacao:' . painel_id($id), 'delay' => PAINEL_UNDO_HOLD]);
        if ($blocked) {   // 6.4: Bruno must know NOW (the email still waits for the undo minute)
            painel_admin_notify(['title' => 'Não pode seguir: ' . painel_page_title($page),
                'body' => painel_page_brand($page, $w['client']) . ': ' . mb_substr((string) $comment, 0, 120), 'url' => '/painel/admin/precisa', 'tag' => 'bloqueado']);
        }
    } else {
        painel_audit($w['client'], 'aprovacao', $id, $result);
        // The live page differs from what the client saw (answered elsewhere, or Bruno moved it on): show it now.
        painel_cache_sync_post($page);
    }

    approve_reply($w, $id, $result === 'ok' ? ($blocked ? 'bloqueado' : $decision) : $result, $result === 'ok' ? 'ok' : $result);
});

/** The post as the client now sees it. The write already happened: if Notion fails here, item = null, not 502. */
function approve_reply(array $w, string $id, string $message, ?string $result = null): never {
    $item = null;
    try {
        foreach (painel_client_data($w['client'])['posts'] as $p) {
            if ($p['id'] === painel_id($id) && $p['date']) $item = painel_post_summary($p);
        }
    } catch (NotionError $e) {
        painel_log('warn', "aprovação: resposta gravada, mas a releitura falhou ({$e->kind}); item = null");
    }
    $result ??= $message === 'desfeito' ? 'ok' : $message;
    painel_json(200, ['result' => $result, 'message' => APPROVE_MESSAGES[$message], 'item' => $item]);
}
