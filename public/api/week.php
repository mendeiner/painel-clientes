<?php
// GET /painel/api/week.php?start=YYYY-MM-DD (a Monday; default: this week, São Paulo) → Week. Contract: docs/API.md
declare(strict_types=1);
require_once __DIR__ . '/lib/session.php';

painel_run(function () {
    painel_method(['GET']);
    [$client] = painel_require_session();
    $start = $_GET['start'] ?? painel_monday_of(painel_today());
    if (!is_string($start) || !painel_valid_date($start) || !painel_is_monday($start)) painel_error('parametro_invalido');
    painel_json(200, painel_build_week(painel_client_data($client), $start));
});
