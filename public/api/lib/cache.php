<?php
// JSON file cache, one file per query key, 60 s TTL. Written whole through store.php (2.7).
// If Notion fails, the last good copy is served with stale = true (R9).
// With no copy at all, the error goes up and the endpoint answers 502.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/log.php';
require_once __DIR__ . '/store.php';
require_once __DIR__ . '/notion.php';

const PAINEL_CACHE_TTL = 60;

function painel_cache_file(string $key): string {
    $safe = preg_replace('/[^A-Za-z0-9_-]/', '', $key);
    $dir = painel_data_dir() . '/cache';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    return "$dir/$safe.json";
}

/**
 * An entry: ['fetchedAt' => unix ts, 'data' => …] plus, after a client write (Phase 2):
 *   'patched'   => [rowId => row]  rows the panel itself just wrote (or read live); laid over every fresh fetch for
 *                                   PAINEL_CACHE_TTL seconds, so neither Notion's query lag nor a read that started
 *                                   before the write can bring the old row back.
 *   'patchedAt' => float           when the last patch was made.
 *   'expiredAt' => float           a write without rows: the entry must be fetched again, and a fetch that STARTED
 *                                   before this moment is not saved (it may hold the pre-write data).
 *   'dataAt'    => unix ts         set with expiredAt: when the kept copy was really read (fetchedAt becomes 0 to force a
 *                                   new read). A stale answer reports this time, not 1970.
 * An entry may have no 'data' (only a marker): then there is no stale copy to fall back on.
 */
function painel_cache_read(string $file): ?array {
    // 2.7: no lock needed to read; a write swaps the whole file in. Not critical: damaged = no copy, fetch again.
    $d = painel_json_read($file, [], false);
    return isset($d['fetchedAt']) ? $d : null;
}

/** Read-modify-write of one entry under one exclusive lock. $fn(?array $current): ?array (null = leave as is). */
function painel_cache_locked(string $file, callable $fn): ?array {
    try {
        return painel_json_update($file, function (array &$d) use ($fn): ?array {
            $new = $fn(isset($d['fetchedAt']) ? $d : null);
            if ($new !== null) $d = $new;
            return $new;
        }, false, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    } catch (Throwable $e) {
        painel_log('error', 'cache: não consegui escrever ' . basename($file) . ': ' . $e->getMessage());
        return null;
    }
}

/** Rows (each with 'id') laid over a cached list: same id replaced, new id added. */
function painel_cache_apply(array $data, array $rows): array {
    $at = [];
    foreach ($data as $i => $r) if (is_array($r) && isset($r['id'])) $at[$r['id']] = $i;
    foreach ($rows as $r) {
        if (isset($at[$r['id']])) $data[$at[$r['id']]] = $r;
        else $data[] = $r;
    }
    return array_values($data);
}

/** After a write: put these rows (what Notion holds now) into the cached list $key. */
function painel_cache_patch(string $key, array $rows): void {
    painel_cache_locked(painel_cache_file($key), function (?array $cur) use ($rows) {
        $cur ??= ['fetchedAt' => 0];
        $now = microtime(true);
        $patched = $now - (float) ($cur['patchedAt'] ?? 0) < PAINEL_CACHE_TTL ? (array) ($cur['patched'] ?? []) : [];
        foreach ($rows as $r) $patched[$r['id']] = $r;
        $cur['patched'] = $patched;
        $cur['patchedAt'] = $now;
        if (array_key_exists('data', $cur) && is_array($cur['data'])) $cur['data'] = painel_cache_apply($cur['data'], $rows);
        return $cur;
    });
}

/** Step 3.6: a page Bruno just trashed → out of the cached list $key AND out of the rows kept over fresh fetches. */
function painel_cache_remove(string $key, string $id): void {
    painel_cache_locked(painel_cache_file($key), function (?array $cur) use ($id) {
        if ($cur === null) return null;
        if (isset($cur['patched']) && is_array($cur['patched'])) unset($cur['patched'][$id]);
        if (isset($cur['data']) && is_array($cur['data'])) {
            $cur['data'] = array_values(array_filter($cur['data'], fn ($r) => !is_array($r) || ($r['id'] ?? null) !== $id));
        }
        return $cur;
    });
}

/** After a write with no rows to patch: fetch again next time, keep the old copy as the stale fallback (R9). */
function painel_cache_expire(string $key): void {
    painel_cache_expire_file(painel_cache_file($key));
}

/** Notion says a page changed (step 3.9 webhook) but not whose it is: every entry is read again, old copies kept as fallback. */
function painel_cache_expire_all(): void {
    foreach (glob(painel_data_dir() . '/cache/*.json') ?: [] as $f) painel_cache_expire_file($f);
}

function painel_cache_expire_file(string $file): void {
    painel_cache_locked($file, function (?array $cur) {
        $cur ??= [];
        if (!empty($cur['fetchedAt'])) $cur['dataAt'] = $cur['fetchedAt']; // a second expire keeps the first time
        $cur['fetchedAt'] = 0;
        $cur['expiredAt'] = microtime(true);
        return $cur;
    });
}

/**
 * Returns ['data' => mixed, 'fetchedAt' => unix ts, 'stale' => bool, 'source' => cache|notion|stale].
 * $fetch() must return JSON-encodable data or throw NotionError.
 */
function painel_cache(string $key, callable $fetch): array {
    $ttl = $GLOBALS['PAINEL_CACHE_TTL'] ?? PAINEL_CACHE_TTL; // test hook: dump_week.php --ttl=0
    $file = painel_cache_file($key);
    $old = painel_cache_read($file);
    if ($old && !array_key_exists('data', $old)) $old = null;   // a marker only: no copy to serve
    if ($old && time() - $old['fetchedAt'] < $ttl) {
        painel_log('info', "cache HIT $key (" . (time() - $old['fetchedAt']) . 's)');
        return ['data' => $old['data'], 'fetchedAt' => $old['fetchedAt'], 'stale' => false, 'source' => 'cache'];
    }
    // 6.9.3.6: a page that asked for it gets the last copy now; Notion is read after the answer. Never after a write (expiredAt).
    if ($old && !isset($old['expiredAt']) && time() - $old['fetchedAt'] < (int) ($GLOBALS['PAINEL_CACHE_SWR'] ?? 0)) {
        painel_cache_later($key, $fetch);
        return ['data' => $old['data'], 'fetchedAt' => $old['fetchedAt'], 'stale' => false, 'source' => 'cache'];
    }
    $started = microtime(true);
    try {
        $data = $fetch();
    } catch (NotionError $e) {
        $level = $e->kind === 'schema' || $e->kind === 'config' ? 'error' : 'warn';
        if ($old) {
            $at = (int) ($old['dataAt'] ?? $old['fetchedAt']); // after an expire, fetchedAt is 0: report when it was read
            painel_log($level, "cache STALE $key: Notion falhou ({$e->kind}: {$e->getMessage()}). Servindo cópia de " . date('H:i:s', $at));
            return ['data' => $old['data'], 'fetchedAt' => $at, 'stale' => true, 'source' => 'stale'];
        }
        painel_log('error', "cache MISS $key sem cópia: Notion falhou ({$e->kind}: {$e->getMessage()})");
        throw $e;
    }
    $entry = ['fetchedAt' => time(), 'data' => $data];
    $saved = true;
    painel_cache_locked($file, function (?array $cur) use (&$entry, $started, &$saved) {
        $patched = (array) ($cur['patched'] ?? []);
        if ($patched && microtime(true) - (float) ($cur['patchedAt'] ?? 0) < PAINEL_CACHE_TTL) {
            $entry['data'] = painel_cache_apply($entry['data'], array_values($patched));
            $entry['patched'] = $patched;
            $entry['patchedAt'] = $cur['patchedAt'];
        }
        // A write landed while we were fetching: this copy may predate it. Serve it once, don't keep it.
        if ((float) ($cur['expiredAt'] ?? 0) > $started) { $saved = false; return null; }
        return $entry;
    });
    painel_log('info', "cache MISS $key → " . ($saved ? 'gravado' : 'não gravado (uma escrita chegou durante a leitura)'));
    return ['data' => $entry['data'], 'fetchedAt' => $entry['fetchedAt'], 'stale' => false, 'source' => 'notion'];
}

/** Read $key again once the browser has its answer. */
function painel_cache_later(string $key, callable $fetch): void {
    if (!isset($GLOBALS['PAINEL_CACHE_LATER'])) {
        $GLOBALS['PAINEL_CACHE_LATER'] = [];
        register_shutdown_function(function () {
            if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
            elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
            $GLOBALS['PAINEL_CACHE_SWR'] = 0;
            foreach ($GLOBALS['PAINEL_CACHE_LATER'] as $k => $f) {
                try { painel_cache($k, $f); } catch (Throwable $e) { painel_log('warn', "cache: releitura de $k falhou: " . get_class($e)); }
            }
        });
    }
    $GLOBALS['PAINEL_CACHE_LATER'][$key] = $fetch;
}

function painel_cache_later_count(): int { return count($GLOBALS['PAINEL_CACHE_LATER'] ?? []); }

/** Removes cached entries (tests). Writes use painel_cache_patch / painel_cache_expire, which keep the stale copy. */
function painel_cache_clear(?string $prefix = null): void {
    foreach (glob(painel_data_dir() . '/cache/*.json') ?: [] as $f) {
        if ($prefix === null || str_starts_with(basename($f), $prefix)) @unlink($f);
    }
}
