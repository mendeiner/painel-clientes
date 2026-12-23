<?php
// GET /painel/api/avisos.php → the bell (step 4.1): {today, pending:[PostSummary + late…], news:[{kind, at, detail, item}…],
// meta}. pending = posts waiting for this client's answer (lib/avisos.php painel_post_pending); news = the last 30 days of
// data/eventos.json, each item read from Notion now. Contract: docs/API.md
declare(strict_types=1);
require_once __DIR__ . '/lib/session.php';
require_once __DIR__ . '/lib/avisos.php';

painel_run(function () {
    painel_method(['GET']);
    [$client] = painel_require_session();
    painel_json(200, painel_build_avisos($client));
});
