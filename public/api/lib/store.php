<?php
// Step 2.7: safe writes for the panel's data files (private data/ folder).
//
//   painel_json_update($file, fn (array &$d) => …)   read-modify-write under a lock; written only if $d changed
//   painel_json_read($file)                          read without a lock (a write never leaves a half file to read)
//   painel_file_write($file, $bytes)                 write a whole file safely (temporary file + swap)
//
// Why: the old pattern emptied the file and then wrote it. A disk-full or a PHP kill in between left an EMPTY file, and an
// empty or unreadable sent.json was read as "nothing sent yet" → every reminder went out again. There is no backup of
// these files (Bruno 2026-12-21), so this is their protection.
//
// Rules
// - A write goes to "<file>.tmp-<random>" in the same folder and is then renamed over the file: readers see the whole
//   old file or the whole new one, never a part.
// - The lock is a separate file in data/locks/ (named by a hash of the path): after a rename, a lock on the data file
//   itself would point at the old copy, and keeping locks apart leaves the data folders holding only data.
// - A missing or 0-byte file = "nothing there yet" (old code created empty files on purpose before writing).
// - A file with bytes that are not a JSON object/list is DAMAGED:
//     critical (default): a copy goes to "<file>.ruim" (once), the log + one e-mail to Bruno, and PainelDadoDanificado is
//                         thrown, so nothing that depends on it runs until Bruno fixes it (never "read as empty").
//     not critical (cache, rate-limit counters, tokens): logged and started again from empty.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/log.php';

final class PainelDadoDanificado extends RuntimeException {}

/** Writes $data to $file whole or not at all. Throws if it can't (the old file is then left as it was). */
function painel_file_write(string $file, string $data): void {
    $tmp = $file . '.tmp-' . bin2hex(random_bytes(4));
    $n = @file_put_contents($tmp, $data);
    if ($n !== strlen($data)) {
        @unlink($tmp);
        throw new RuntimeException('não consegui gravar ' . basename($file) . ' (disco cheio?)');
    }
    // On Windows (local tests) a reader holding the file open makes rename fail for a moment: try a few times.
    for ($i = 0; $i < 25; $i++) {
        if (@rename($tmp, $file)) return;
        usleep(20000);
    }
    @unlink($tmp);
    throw new RuntimeException('não consegui trocar ' . basename($file));
}

/** Reads a JSON data file. Missing or empty → $default. Damaged → see the rules on top. */
function painel_json_read(string $file, array $default = [], bool $critical = true): array {
    if (!is_file($file)) return $default;
    $raw = @file_get_contents($file);
    if ($raw === false) throw new RuntimeException('não consegui ler ' . basename($file));
    if ($raw === '') return $default;
    $d = json_decode($raw, true);
    if (is_array($d)) return $d;
    if (!$critical) {
        painel_log('warn', 'dado danificado, recomeçado do zero: ' . basename($file));
        return $default;
    }
    painel_data_damaged($file);
}

/**
 * Runs $fn(array &$d) with $file locked and writes $d back if it changed. @return mixed what $fn returned.
 * $fn may end the request (painel_error): the lock is released when PHP ends it, and nothing is written.
 */
function painel_json_update(string $file, callable $fn, bool $critical = true, int $flags = 0, array $default = []): mixed {
    $lock = @fopen(painel_lock_file($file), 'c');
    if (!$lock) throw new RuntimeException('não consegui travar ' . basename($file));
    flock($lock, LOCK_EX);
    try {
        $d = painel_json_read($file, $default, $critical);
        $before = $d;
        $out = $fn($d);
        if ($d !== $before) {
            $json = json_encode($d, $flags);
            if ($json === false) throw new RuntimeException('não consegui montar ' . basename($file));
            painel_file_write($file, $json);
        }
        return $out;
    } finally {
        flock($lock, LOCK_UN);
        fclose($lock);
    }
}

/** The lock file for a data file: data/locks/<sha1 of its path>.lock. */
function painel_lock_file(string $file): string {
    $dir = painel_data_dir() . '/locks';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    return "$dir/" . sha1($file) . '.lock';
}

/** A critical file can't be read: keep a copy, tell Bruno once, stop. */
function painel_data_damaged(string $file): never {
    $name = basename($file);
    $copy = "$file.ruim";
    $first = !is_file($copy);
    if ($first) @copy($file, $copy);
    painel_log('error', "dado danificado: $name (cópia em $name.ruim). O que depende dele fica parado até consertar.");
    if ($first) {
        try {
            require_once __DIR__ . '/mail.php';
            painel_alert('dado_danificado', ['title' => $name]);
        } catch (Throwable $e) {
            painel_log('error', 'alerta de dado danificado falhou: ' . $e->getMessage());
        }
    }
    throw new PainelDadoDanificado("dado danificado: $name");
}
