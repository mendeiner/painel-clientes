<?php
// GET /painel/api/health.php -> {"ok":true,"php":"8.2.x","config":true,"fase3":{"cron":bool,"email":bool,"push":bool,"agenda":bool}}
// Reveals no paths and no secrets: only whether the config file was found and which Phase 3 settings are filled in.
declare(strict_types=1);
require __DIR__ . '/lib/config.php';

$cfg = painel_config();
painel_json(200, [
    'ok' => true,
    'php' => PHP_VERSION,
    'config' => $cfg !== null && !empty($cfg['notion_token']),
    // Phase 3: is each setting present (not whether it works; cron.php ?job=… tests that)
    'fase3' => [
        'cron' => strlen((string) ($cfg['cron_key'] ?? '')) >= 32,
        'email' => is_array($cfg['alert_email'] ?? null),
        'push' => is_array($cfg['vapid'] ?? null),
        'agenda' => is_array($cfg['google'] ?? null),
    ],
]);
