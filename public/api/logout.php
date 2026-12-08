<?php
// POST /painel/api/logout.php → {"ok":true}, cookie cleared. Works with or without a session.
declare(strict_types=1);
require __DIR__ . '/lib/session.php';

painel_run(function () {
    painel_method(['POST']);
    painel_require_same_origin();
    painel_clear_cookie();
    painel_json(200, ['ok' => true]);
});
