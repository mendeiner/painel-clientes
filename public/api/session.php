<?php
// GET  /painel/api/session.php → who am I? (Session | 401 sem_sessao | 403 acesso_suspenso)
// POST /painel/api/session.php {"token","pin"} → log in (Session + cookie | 401 pin_invalido | 429 bloqueado)
// Contract: docs/API.md
declare(strict_types=1);
require __DIR__ . '/lib/session.php';

painel_run(function () {
    $method = painel_method(['GET', 'POST']);

    if ($method === 'GET') {
        [$client, $exp] = painel_require_session();
        painel_json(200, painel_session_body($client, $exp));
    }

    painel_require_same_origin();
    $b = painel_json_body();
    $token = $b['token'] ?? null;
    $pin = $b['pin'] ?? null;
    if (!is_string($token) || !preg_match('/^[A-Za-z0-9]{1,64}$/', $token) || !is_string($pin) || !preg_match('/^\d{4}$/', $pin)) {
        painel_error('parametro_invalido');
    }
    [$client, $exp] = painel_login($token, $pin);
    painel_json(200, painel_session_body($client, $exp));
});
