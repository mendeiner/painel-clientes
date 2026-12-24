<?php
// GET /painel/api/capa.php?id=<Instagram id> → the small cover (JPEG) of one of THIS login's own posts, else 404 (6.9.5.2).
declare(strict_types=1);
require_once __DIR__ . '/lib/session.php';
require_once __DIR__ . '/lib/resultados.php';

painel_run(function () {
    painel_method(['GET']);
    [$client] = painel_require_session();
    painel_client_cover($client, $_GET['id'] ?? null);
});
