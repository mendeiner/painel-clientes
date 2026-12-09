<?php
// Push notifications on the client's phone (step 3.3).
//   GET  → {"enabled": bool, "publicKey": "<VAPID public key, base64url>" | null}
//   POST {"action":"subscribe","subscription":{endpoint, keys:{p256dh, auth}}} → {"ok": true}
//   POST {"action":"unsubscribe","endpoint":"…"}                              → {"ok": true}
//   POST {"action":"test"} → a test push to this login's phones                → {"sent": n}
// POSTs go through the Phase 2 write rules (session, X-Painel + Origin, 30 per hour). The app only asks the browser for
// permission after a tap on "Ativar avisos" (never on load). Contract: docs/API.md.
declare(strict_types=1);
require __DIR__ . '/lib/write.php';
require __DIR__ . '/lib/webpush.php';

const PUSH_TEST = ['title' => 'Avisos ativados', 'body' => 'É assim que os avisos do painel vão aparecer.', 'url' => '/painel/conta', 'tag' => 'teste'];

painel_run(function () {
    $m = painel_method(['GET', 'POST']);
    if ($m === 'GET') {
        painel_require_session();
        $v = painel_vapid();
        painel_json(200, ['enabled' => $v !== null, 'publicKey' => $v ? b64u($v['public']) : null]);
    }
    $w = painel_write_begin('push');
    if (painel_vapid() === null) painel_error('nao_encontrado');
    $login = $w['client']['id'];
    $action = $w['body']['action'] ?? null;
    if ($action === 'subscribe') {
        $sub = painel_push_valid_sub($w['body']['subscription'] ?? null);
        if ($sub === null) painel_error('parametro_invalido');
        painel_push_subscribe($login, $sub);
        painel_audit($w['client'], 'push_ativar', '-', 'ok');
        painel_json(200, ['ok' => true]);
    }
    if ($action === 'unsubscribe') {
        $endpoint = $w['body']['endpoint'] ?? null;
        if (!is_string($endpoint) || strlen($endpoint) > 1000) painel_error('parametro_invalido');
        painel_push_unsubscribe($login, $endpoint);
        painel_audit($w['client'], 'push_desativar', '-', 'ok');
        painel_json(200, ['ok' => true]);
    }
    if ($action === 'test') {
        $r = painel_push_to_login($login, PUSH_TEST);
        painel_audit($w['client'], 'push_teste', '-', $r['sent'] ? 'ok' : 'nenhum');
        painel_json(200, ['sent' => $r['sent']]);
    }
    painel_error('parametro_invalido');
});
