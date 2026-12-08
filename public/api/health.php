<?php
// GET /painel/api/health.php -> {"ok":true,"php":"8.2.x","config":true}
// Reveals no paths and no secrets: only whether the config file was found.
declare(strict_types=1);
require __DIR__ . '/lib/config.php';

$cfg = painel_config();
painel_json(200, [
    'ok' => true,
    'php' => PHP_VERSION,
    'config' => $cfg !== null && !empty($cfg['notion_token']),
]);
