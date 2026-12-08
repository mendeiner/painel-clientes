<?php
// JSON file cache, one file per query key, 60 s TTL (the likes.php pattern: flock).
// If Notion fails, the last good copy is served with stale = true (R9).
// With no copy at all, the error goes up and the endpoint answers 502.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/log.php';
require_once __DIR__ . '/notion.php';

const PAINEL_CACHE_TTL = 60;

function painel_cache_file(string $key): string {
    $safe = preg_replace('/[^A-Za-z0-9_-]/', '', $key);
    $dir = painel_data_dir() . '/cache';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    return "$dir/$safe.json";
}

function painel_cache_read(string $file): ?array {
    $fh = @fopen($file, 'rb');
    if (!$fh) return null;
    flock($fh, LOCK_SH);
    $raw = stream_get_contents($fh);
    flock($fh, LOCK_UN);
    fclose($fh);
    $d = json_decode((string) $raw, true);
    return is_array($d) && isset($d['fetchedAt']) && array_key_exists('data', $d) ? $d : null;
}

function painel_cache_write(string $file, array $entry): void {
    $fh = @fopen($file, 'cb');
    if (!$fh) { painel_log('error', 'cache: não consegui escrever ' . basename($file)); return; }
    flock($fh, LOCK_EX);
    ftruncate($fh, 0);
    fwrite($fh, json_encode($entry, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES));
    fflush($fh);
    flock($fh, LOCK_UN);
    fclose($fh);
}

/**
 * Returns ['data' => mixed, 'fetchedAt' => unix ts, 'stale' => bool, 'source' => cache|notion|stale].
 * $fetch() must return JSON-encodable data or throw NotionError.
 */
function painel_cache(string $key, callable $fetch): array {
    $ttl = $GLOBALS['PAINEL_CACHE_TTL'] ?? PAINEL_CACHE_TTL; // test hook: dump_week.php --ttl=0
    $file = painel_cache_file($key);
    $old = painel_cache_read($file);
    if ($old && time() - $old['fetchedAt'] < $ttl) {
        painel_log('info', "cache HIT $key (" . (time() - $old['fetchedAt']) . 's)');
        return ['data' => $old['data'], 'fetchedAt' => $old['fetchedAt'], 'stale' => false, 'source' => 'cache'];
    }
    try {
        $data = $fetch();
    } catch (NotionError $e) {
        $level = $e->kind === 'schema' || $e->kind === 'config' ? 'error' : 'warn';
        if ($old) {
            painel_log($level, "cache STALE $key: Notion falhou ({$e->kind}: {$e->getMessage()}). Servindo cópia de " . date('H:i:s', $old['fetchedAt']));
            return ['data' => $old['data'], 'fetchedAt' => $old['fetchedAt'], 'stale' => true, 'source' => 'stale'];
        }
        painel_log('error', "cache MISS $key sem cópia: Notion falhou ({$e->kind}: {$e->getMessage()})");
        throw $e;
    }
    $entry = ['fetchedAt' => time(), 'data' => $data];
    painel_cache_write($file, $entry);
    painel_log('info', "cache MISS $key → gravado");
    return ['data' => $data, 'fetchedAt' => $entry['fetchedAt'], 'stale' => false, 'source' => 'notion'];
}

/** Removes cached entries (used by tests now, by write actions in Phase 2). */
function painel_cache_clear(?string $prefix = null): void {
    foreach (glob(painel_data_dir() . '/cache/*.json') ?: [] as $f) {
        if ($prefix === null || str_starts_with(basename($f), $prefix)) @unlink($f);
    }
}
