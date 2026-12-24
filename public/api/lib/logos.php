<?php
// The brands' logos: a small copy of each connected Instagram account's own profile picture (240 px JPEG), kept in
// data/metricas/logos/<brand>.jpg by the cron job "metricas" (once a day). Instagram's links expire and are blocked on other
// sites, so the panel serves its own copy. No picture → 404 and the app draws the brand's initials.
//   admin.php?view=logo&id=<brand> (Bruno) · logo.php?id=<brand> (a client, only the brands of that login)
declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

function painel_logo_file(string $brand, string $ext = 'jpg'): string {
    return painel_data_dir() . "/metricas/logos/$brand.$ext";
}

function painel_logo_serve(mixed $brand): never {
    $file = is_string($brand) && preg_match('/^[0-9a-f]{32}\z/', $brand) ? painel_logo_file($brand) : '';
    if ($file === '' || !is_file($file)) painel_error('nao_encontrado');
    header('Content-Type: image/jpeg');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=86400');
    header('Content-Length: ' . filesize($file));
    readfile($file);
    exit;
}
