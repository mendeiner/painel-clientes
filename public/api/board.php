<?php
// GET /painel/api/board.php → the Andamento board (step 4.1): {today, columns:[{status, items:[PostSummary…]}],
// recordings:[RecordingSummary…] (next 14 days), meta}. Posts dated from 30 days ago on; stories rows stay out.
// Columns in order: gravacao, em_producao, para_aprovar (also the answered ones: aprovado / ajuste_pedido), agendado,
// publicado (newest first). Contract: docs/API.md
declare(strict_types=1);
require_once __DIR__ . '/lib/session.php';
require_once __DIR__ . '/lib/avisos.php';

painel_run(function () {
    painel_method(['GET']);
    [$client] = painel_require_session();
    painel_json(200, painel_build_board($client));
});
