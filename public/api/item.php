<?php
// GET /painel/api/item.php?id=<32 hex> → post or recording of THIS client, else 404. Contract: docs/API.md
declare(strict_types=1);
require_once __DIR__ . '/lib/session.php';

painel_run(function () {
    painel_method(['GET']);
    [$client] = painel_require_session();
    $id = $_GET['id'] ?? '';
    if (!is_string($id) || !preg_match('/^[0-9a-f]{32}\z/', $id)) painel_error('parametro_invalido');
    $item = painel_build_item(painel_client_data($client), $id);
    if ($item === null) painel_error('nao_encontrado');
    painel_json(200, $item);
});
