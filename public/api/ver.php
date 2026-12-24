<?php
// Step 6.2 "Ver como cliente": Bruno sees a client's own screens, READ-ONLY.
//   GET /painel/api/ver.php?c=<login id>&ep=<session|week|month|board|avisos|item|suggestions|requests|resultados>&<that endpoint's query>
// Needs Bruno's admin session (cookie painel_a). Only GET; only the client endpoints listed (none of them writes on GET);
// the client must be a login account (has a Token). Inside, painel_require_session() returns that client and refuses
// anything but GET. Answers are exactly the client endpoint's answers. 404 when admin is off, 401 without his session.
declare(strict_types=1);
require __DIR__ . '/lib/admin.php';

const PAINEL_VIEW_EPS = ['session', 'week', 'month', 'board', 'avisos', 'item', 'suggestions', 'requests', 'resultados', 'combinar'];

painel_run(function () {
    painel_admin_or_404();
    painel_method(['GET']);
    painel_require_admin();
    $ep = $_GET['ep'] ?? '';
    $id = $_GET['c'] ?? '';
    if (!is_string($ep) || !in_array($ep, PAINEL_VIEW_EPS, true) || !is_string($id) || !preg_match('/^[0-9a-f]{32}\z/', $id)) {
        painel_error('parametro_invalido');
    }
    $client = null;
    foreach (painel_clients()['data'] as $c) {
        if ($c['id'] === $id && $c['token'] !== '' && $c['conta'] === null) $client = $c;
    }
    if ($client === null) painel_error('nao_encontrado');
    if (!$client['active']) painel_error('acesso_suspenso');
    header('Cache-Control: no-store');
    $GLOBALS['PAINEL_VIEW_AS'] = $client;
    require __DIR__ . "/$ep.php";
});
