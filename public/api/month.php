<?php
// GET /painel/api/month.php?ym=YYYY-MM (default: this month, São Paulo) → Month. Contract: docs/API.md
declare(strict_types=1);
require_once __DIR__ . '/lib/session.php';

painel_run(function () {
    painel_method(['GET']);
    [$client] = painel_require_session();
    $ym = $_GET['ym'] ?? substr(painel_today(), 0, 7);
    if (!is_string($ym) || !preg_match('/^\d{4}-\d{2}$/', $ym) || !painel_valid_date("$ym-01")) painel_error('parametro_invalido');
    painel_json(200, painel_build_month(painel_client_data($client), $ym));
});
