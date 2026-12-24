<?php
// GET /painel/api/logo.php?id=<brand key> → the logo (JPEG) of one of THIS login's brands, else 404.
declare(strict_types=1);
require_once __DIR__ . '/lib/session.php';
require_once __DIR__ . '/lib/logos.php';

painel_run(function () {
    painel_method(['GET']);
    [$client] = painel_require_session();
    $id = $_GET['id'] ?? null;
    if (!is_string($id) || !in_array($id, array_column(painel_account_brands($client), 'id'), true)) painel_error('nao_encontrado');
    painel_logo_serve($id);
});
