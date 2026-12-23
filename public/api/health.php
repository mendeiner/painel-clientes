<?php
// GET /painel/api/health.php -> {"ok":true,"php":"8.2.x","config":true,"fase3":{"cron":bool,"email":bool,"push":bool,"agenda":bool}}
// Reveals no paths and no secrets: only whether the config file was found and which Phase 3 settings are filled in.
// 6.0: "sqlite" = can the panel keep its own store in ONE SQLite file? Tested once (create a database in the private
// data folder, write, read back, delete it); the yes/no is kept in data/sqlite_check.json so later hits write nothing.
declare(strict_types=1);
require __DIR__ . '/lib/config.php';

require_once __DIR__ . '/lib/log.php';
require_once __DIR__ . '/lib/store.php';

function painel_sqlite_check(): array {
    $file = painel_data_dir() . '/sqlite_check.json';
    $saved = painel_json_read($file, [], false);
    if (isset($saved['ok'])) return $saved;
    $r = ['ok' => false, 'driver' => class_exists('PDO') && in_array('sqlite', PDO::getAvailableDrivers(), true)];
    if ($r['driver']) {
        $db = painel_data_dir() . '/sqlite_check_' . bin2hex(random_bytes(4)) . '.db';
        try {
            $pdo = new PDO("sqlite:$db", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
            $pdo->exec('CREATE TABLE t (k TEXT PRIMARY KEY, v TEXT)');
            $pdo->beginTransaction();
            $pdo->prepare('INSERT INTO t VALUES (?, ?)')->execute(['a', 'b']);
            $pdo->commit();
            $dup = false;
            try { $pdo->prepare('INSERT INTO t VALUES (?, ?)')->execute(['a', 'c']); } catch (PDOException $e) { $dup = true; }
            $r['ok'] = $dup && $pdo->query("SELECT v FROM t WHERE k = 'a'")->fetchColumn() === 'b';
            $r['versao'] = $pdo->query('SELECT sqlite_version()')->fetchColumn();
            $pdo = null;
        } catch (Throwable $e) {
            $r['erro'] = get_class($e);
        }
        @unlink($db);
        @unlink("$db-journal");
    }
    $r['em'] = date('c');
    try { painel_file_write($file, json_encode($r)); } catch (Throwable $e) { /* tries again next time */ }
    return $r;
}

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
    'sqlite' => $cfg !== null ? painel_sqlite_check() : null,
]);
