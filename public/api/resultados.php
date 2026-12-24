<?php
// GET /painel/api/resultados.php?periodo=30|mes|mes_passado → this login's own Instagram numbers (6.9.5.5). Contract: docs/API.md
// Only the brands Bruno switched on; none → {periodo, marcas: []}.
declare(strict_types=1);
require_once __DIR__ . '/lib/session.php';
require_once __DIR__ . '/lib/resultados.php';

painel_run(function () {
    painel_method(['GET']);
    [$client] = painel_require_session();
    painel_json(200, painel_resultados($client, $_GET['periodo'] ?? '30'));
});
