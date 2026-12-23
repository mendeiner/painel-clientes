<?php
// Read only. Input: the mapped local export root and a private JSON manifest containing brand folders and posts.
declare(strict_types=1);

require_once __DIR__ . '/../public/api/lib/drive_exports.php';

function conferir_export_folder(string $root, string $brand, string $path, array $folders): Generator {
    foreach (new DirectoryIterator($path) as $entry) {
        if ($entry->isDot() || str_starts_with($entry->getFilename(), '.') || $entry->isLink()) continue;
        $target = realpath($entry->getPathname());
        if ($target === false || !str_starts_with($target, $root . DIRECTORY_SEPARATOR)) continue;
        $name = $entry->getFilename();
        if ($entry->isDir()) {
            if ($target === $path . DIRECTORY_SEPARATOR . $name) {
                yield from conferir_export_folder($root, $brand, $target, [...$folders, $name]);
            }
            continue;
        }
        $extension = strtolower(pathinfo($name, PATHINFO_EXTENSION));
        $mime = match ($extension) {
            'mp4' => 'video/mp4', 'mov' => 'video/quicktime', 'webm' => 'video/webm',
            'jpg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp',
            default => null,
        };
        if ($mime === null || !$entry->isFile()) continue;
        $before = stat($target);
        $checksum = @hash_file('md5', $target);
        clearstatcache(true, $target);
        $after = @stat($target);
        $stable = $before && $after && $before['size'] === $after['size'] && $before['mtime'] === $after['mtime'];
        yield [
            'id' => hash('sha256', $brand . '/' . implode('/', [...$folders, $name])),
            'brand' => $brand, 'folders' => $folders, 'name' => $name, 'mimeType' => $mime,
            'size' => $after['size'] ?? 0, 'md5Checksum' => $stable && $checksum ? $checksum : null,
        ];
    }
}

if ($argc !== 3) {
    fwrite(STDERR, "Uso: php tools/conferir_exports.php <raiz> <manifesto-local.json>\n");
    exit(2);
}
try {
    $root = realpath($argv[1]);
    if ($root === false || !is_dir($root)) throw new InvalidArgumentException('Raiz de exports indisponível.');
    $manifest = json_decode((string) file_get_contents($argv[2]), true, 512, JSON_THROW_ON_ERROR);
    if (!is_array($manifest['brands'] ?? null) || !is_array($manifest['posts'] ?? null)) {
        throw new InvalidArgumentException('O manifesto precisa conter brands e posts.');
    }
    $files = [];
    foreach ($manifest['brands'] as $brand => $folder) {
        if (!is_string($folder) || $folder === '' || $folder === '.' || $folder === '..' || strpbrk($folder, '/\\:') !== false) {
            throw new InvalidArgumentException('Cada marca precisa apontar para uma pasta diretamente na raiz.');
        }
        $path = $root . DIRECTORY_SEPARATOR . $folder;
        if (realpath($path) !== $path || !is_dir($path)) throw new InvalidArgumentException('Uma pasta de marca não está na raiz.');
        foreach (conferir_export_folder($root, (string) $brand, $path, []) as $file) $files[] = $file;
    }
    echo json_encode(painel_match_drive_exports($files, $manifest['posts']), JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), PHP_EOL;
} catch (Throwable $error) {
    fwrite(STDERR, $error->getMessage() . PHP_EOL);
    exit(1);
}
