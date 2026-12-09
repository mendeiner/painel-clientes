<?php
// Bruno's "Pedidos" page (step 3.6) and his phone notifications (3.7). Off (404) without "admin" in secrets.json.
//   GET  → {"requests":[AdminRequest…], "push":{"enabled","publicKey"}, "expiresAt"}      (Bruno's session, else 401)
//   POST {"action":"login","token","pin"}           → {"ok":true}  + cookie painel_a     (401 pin_invalido / 429)
//   POST {"action":"logout"}                        → {"ok":true}
//   POST {"action":"confirmar","id","date","time"?,"minutes"?,"address"?}
//        → Data = date (+ time, + duration), Status = Confirmada, Endereço if sent. Works for both kinds of request.
//   POST {"action":"manter","id"}    → reschedule request answered "keep the date": Status = Confirmada, Data unchanged.
//   POST {"action":"recusar","id"}   → new request declined: the page goes to Notion's trash (recoverable 30 days).
//   POST {"action":"push_subscribe","subscription"} / {"action":"push_unsubscribe","endpoint"} / {"action":"push_test"}
// Every answer to a request returns {"result":"ok"|"ja_respondido","message","requests":[…]}. "ja_respondido" = it is no
// longer an open request (answered in Notion, trashed, unknown id): nothing written.
// POSTs: X-Painel + same-origin Origin; actions after login: Bruno's session + 30 per hour; audit log with ids only.
declare(strict_types=1);
require __DIR__ . '/lib/admin.php';
require __DIR__ . '/lib/webpush.php';

const ADMIN_MESSAGES = [
    'confirmar' => 'Gravação confirmada. O cliente já vê a data no painel.',
    'manter' => 'Data mantida. O cliente já vê a gravação confirmada.',
    'recusar' => 'Pedido recusado e movido para a lixeira do Notion. Avise o cliente pelo WhatsApp.',
    'ja_respondido' => 'Este pedido já foi respondido (ou não existe mais).',
];
const ADMIN_PUSH_TEST = ['title' => 'Avisos ativados', 'body' => 'Você vai receber aqui os pedidos dos clientes.', 'url' => '/painel/admin', 'tag' => 'teste'];

function admin_list_without(string $id): array {
    return array_values(array_filter(painel_admin_requests(), fn ($r) => $r['id'] !== $id));   // Notion's query can lag
}

function admin_answer(array $admin, string $action, string $id, ?array $page, array $props = [], bool $trash = false): never {
    if ($page === null) {
        painel_audit($admin, "admin_$action", $id, 'ja_respondido');
        painel_json(200, ['result' => 'ja_respondido', 'message' => ADMIN_MESSAGES['ja_respondido'], 'requests' => admin_list_without($id)]);
    }
    $clients = ids_of(prop($page, 'Cliente', 'relation', 'Gravações'));
    if ($trash) {
        notion_request('PATCH', "/pages/$id", ['in_trash' => true]);
        foreach ($clients as $cid) painel_cache_remove('gravacoes_' . painel_id($cid), $id);
    } else {
        $updated = notion_update_page($id, $props);
        if (!isset($updated['properties']) || !painel_cache_sync_recording($updated)) {
            foreach ($clients as $cid) painel_cache_expire('gravacoes_' . painel_id($cid));
        }
    }
    painel_audit($admin, "admin_$action", $id, 'ok');
    painel_json(200, ['result' => 'ok', 'message' => ADMIN_MESSAGES[$action], 'requests' => admin_list_without($id)]);
}

/** {date, time?, minutes?} → Notion date value. 422 field "date" / "time" when invalid. */
function admin_date(array $b): array {
    $date = $b['date'] ?? null;
    if (!is_string($date) || !painel_valid_date($date)) painel_error('entrada_invalida', ['field' => 'date']);
    $time = $b['time'] ?? null;
    if ($time === null || $time === '') return ['start' => $date, 'end' => null];
    if (!is_string($time) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d\z/', $time)) painel_error('entrada_invalida', ['field' => 'time']);
    $start = new DateTimeImmutable("$date $time", new DateTimeZone(PAINEL_TZ));
    $minutes = $b['minutes'] ?? null;
    if ($minutes !== null && (!is_int($minutes) || $minutes < 15 || $minutes > 720)) painel_error('entrada_invalida', ['field' => 'time']);
    return ['start' => $start->format('Y-m-d\TH:i:sP'), 'end' => $minutes ? $start->modify("+$minutes minutes")->format('Y-m-d\TH:i:sP') : null];
}

painel_run(function () {
    $admin = painel_admin_or_404();
    $m = painel_method(['GET', 'POST']);
    if ($m === 'GET') {
        [, $exp] = painel_require_admin();
        $v = painel_vapid();
        painel_json(200, [
            'requests' => painel_admin_requests(),
            'push' => ['enabled' => $v !== null, 'publicKey' => $v ? b64u($v['public']) : null],
            'expiresAt' => (new DateTimeImmutable("@$exp"))->setTimezone(new DateTimeZone(PAINEL_TZ))->format('Y-m-d\TH:i:sP'),
        ]);
    }

    painel_require_write_origin();
    $b = painel_json_body(PAINEL_WRITE_MAX_BODY);
    if ($b === null) painel_error('parametro_invalido');
    $action = $b['action'] ?? null;
    if ($action === 'login') {
        painel_admin_login($admin, $b['token'] ?? null, $b['pin'] ?? null);
        painel_json(200, ['ok' => true]);
    }
    if ($action === 'logout') {
        painel_admin_set_cookie('', time() - 3600);
        painel_json(200, ['ok' => true]);
    }

    [$admin] = painel_require_admin();
    painel_write_rate($admin);
    $id = is_string($b['id'] ?? null) ? $b['id'] : '';
    switch ($action) {
        case 'confirmar':
            $data = admin_date($b);
            $props = [P('Status') => ['select' => ['name' => 'Confirmada']], P('Data') => ['date' => $data]];
            if (array_key_exists('address', $b) && $b['address'] !== null) {
                $props[P('Endereço')] = ['rich_text' => notion_rich_text(painel_valid_text($b['address'], 300, false))];
            }
            admin_answer($admin, 'confirmar', $id, painel_admin_pending_page($id), $props);
        case 'manter':
            $page = painel_admin_pending_page($id);
            $isReschedule = $page && (prop($page, 'Status', 'select', 'Gravações')['name'] ?? '') === 'Pedido de remarcação';
            admin_answer($admin, 'manter', $id, $isReschedule ? $page : null, [P('Status') => ['select' => ['name' => 'Confirmada']]]);
        case 'recusar':
            $page = painel_admin_pending_page($id);
            $isNew = $page && (prop($page, 'Status', 'select', 'Gravações')['name'] ?? '') === 'Solicitada pelo cliente';
            admin_answer($admin, 'recusar', $id, $isNew ? $page : null, [], true);
        case 'push_subscribe':
            if (painel_vapid() === null) painel_error('nao_encontrado');
            $sub = painel_push_valid_sub($b['subscription'] ?? null);
            if ($sub === null) painel_error('parametro_invalido');
            painel_push_subscribe(PAINEL_ADMIN_ID, $sub);
            painel_audit($admin, 'push_ativar', '-', 'ok');
            painel_json(200, ['ok' => true]);
        case 'push_unsubscribe':
            $endpoint = $b['endpoint'] ?? null;
            if (!is_string($endpoint) || strlen($endpoint) > 1000) painel_error('parametro_invalido');
            painel_push_unsubscribe(PAINEL_ADMIN_ID, $endpoint);
            painel_audit($admin, 'push_desativar', '-', 'ok');
            painel_json(200, ['ok' => true]);
        case 'push_test':
            if (painel_vapid() === null) painel_error('nao_encontrado');
            $r = painel_push_to_login(PAINEL_ADMIN_ID, ADMIN_PUSH_TEST);
            painel_audit($admin, 'push_teste', '-', $r['sent'] ? 'ok' : 'nenhum');
            painel_json(200, ['sent' => $r['sent']]);
    }
    painel_error('parametro_invalido');
});
