<?php
// Match a scoped Drive metadata snapshot to the panel's Notion post rows.
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

function painel_export_code(array $post): string {
    $prefix = in_array('IG Reel', $post['platforms'], true) ? 'R' : 'P';
    return $prefix . strtoupper(substr($post['id'], -8));
}

function painel_export_leading_code(string $name): ?string {
    return preg_match('/^([A-Z0-9]{4,12})(?=$|[ ._-])/i', $name, $match) ? strtoupper($match[1]) : null;
}

function painel_export_order(array $a, array $b): int {
    return strnatcasecmp($a['name'], $b['name']) ?: strcmp($a['id'], $b['id']);
}

/**
 * Files have id, name, mimeType, size, md5Checksum, brand (resolved by the scoped folder reader),
 * and folders (path components below the brand folder). Posts have id, brand, date and platforms.
 * A match never crosses brands. Ambiguous, incomplete and duplicate Reel exports stay unassigned.
 */
function painel_match_drive_exports(array $files, array $posts): array {
    $byCode = $byDay = [];
    foreach ($posts as $post) {
        if (in_array('IG Story', $post['platforms'], true)) {
            if ($post['date']) $byDay[$post['brand']][substr($post['date'], 0, 10)][$post['id']] = $post;
        } else {
            $byCode[$post['brand']][painel_export_code($post)][$post['id']] = $post;
        }
    }
    $matched = $pending = [];
    $fileCounts = array_count_values(array_filter(array_column($files, 'id'), 'is_string'));
    foreach ($files as $file) {
        $id = $file['id'] ?? '';
        if (!is_string($id) || !preg_match('/^[A-Za-z0-9_-]+$/D', $id)) continue;
        if (($fileCounts[$id] ?? 0) > 1) {
            $pending[$id] ??= ['file' => $file, 'reason' => 'ambiguo'];
            continue;
        }
        if (!preg_match('~^(image|video)/~', $file['mimeType'] ?? '')) continue;
        if (empty($file['size']) || !preg_match('/^[a-f0-9]{32}$/iD', $file['md5Checksum'] ?? '')) {
            $pending[$id] = ['file' => $file, 'reason' => 'enviando'];
            continue;
        }
        $brand = $file['brand'];
        $folders = $file['folders'];
        $target = [];
        if (count($folders) === 2 && strcasecmp($folders[0], 'Stories') === 0) {
            $target = $byDay[$brand][$folders[1]] ?? [];
        } elseif (strcasecmp($folders[0] ?? '', 'Stories') !== 0) {
            $folderCode = painel_export_leading_code($folders ? $folders[count($folders) - 1] : '');
            $fileCode = painel_export_leading_code($file['name']);
            $target = ($byCode[$brand][$folderCode] ?? []) + ($byCode[$brand][$fileCode] ?? []);
        }
        if (count($target) !== 1) {
            $pending[$id] = ['file' => $file, 'reason' => $target ? 'ambiguo' : 'sem_post'];
            continue;
        }
        $post = reset($target);
        $reel = in_array('IG Reel', $post['platforms'], true) && !in_array('IG Story', $post['platforms'], true);
        if ($reel && !str_starts_with($file['mimeType'], 'video/')) {
            $pending[$id] = ['file' => $file, 'reason' => 'formato'];
            continue;
        }
        $matched[$post['id']]['files'][] = $file;
        $matched[$post['id']]['reel'] = $reel;
    }
    $ready = [];
    foreach ($matched as $id => $group) {
        if ($group['reel'] && count($group['files']) !== 1) {
            foreach ($group['files'] as $file) $pending[$file['id']] = ['file' => $file, 'reason' => 'ambiguo'];
            continue;
        }
        usort($group['files'], 'painel_export_order');
        $ready[$id] = $group['files'];
    }
    return ['posts' => $ready, 'pending' => array_values($pending)];
}
