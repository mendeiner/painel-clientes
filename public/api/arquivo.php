<?php
// The file of one "Postar", for Instagram to fetch: arquivo.php?f=<id + secret>, its cover with &capa=1 (lib/envios.php). No session: the
// 128-bit secret is the key, like a Drive "anyone with the link". Anything else: an empty 404. Answers ranges.
declare(strict_types=1);
require __DIR__ . '/lib/envios.php';

function arquivo_not_found(): never {
    http_response_code(404);
    header('Cache-Control: no-store');
    exit;
}

$m = $_SERVER['REQUEST_METHOD'] ?? 'GET';
$r = in_array($m, ['GET', 'HEAD'], true) && is_string($_GET['f'] ?? null) ? painel_envio_by_code($_GET['f']) : null;
$cover = ($_GET['capa'] ?? null) === '1';
$file = $r !== null ? painel_envio_file($r['id'], $cover) : '';
if ($r === null || !is_file($file)) arquivo_not_found();

$size = (int) filesize($file);
[$from, $to] = [0, $size - 1];
header('Accept-Ranges: bytes');
if (preg_match('/^bytes=(\d*)-(\d*)\z/', $_SERVER['HTTP_RANGE'] ?? '', $g) && $g[1] . $g[2] !== '') {
    if ($g[1] === '') $from = max(0, $size - (int) $g[2]);
    else {
        $from = (int) $g[1];
        if ($g[2] !== '') $to = min($to, (int) $g[2]);
    }
    if ($from > $to) {
        http_response_code(416);
        header("Content-Range: bytes */$size");
        exit;
    }
    http_response_code(206);
    header("Content-Range: bytes $from-$to/$size");
}
header('Content-Type: ' . ($cover ? 'image/jpeg' : $r['tipo']));
header('Content-Length: ' . ($to - $from + 1));
header('Cache-Control: private, no-store');
header('X-Content-Type-Options: nosniff');
header('X-Robots-Tag: noindex');
if ($m === 'HEAD') exit;

@set_time_limit(300);
while (ob_get_level() > 0) ob_end_clean();
$f = fopen($file, 'rb');
fseek($f, $from);
for ($left = $to - $from + 1; $left > 0 && !feof($f) && !connection_aborted(); $left -= strlen($d)) {
    $d = (string) fread($f, min(262144, $left));
    if ($d === '') break;
    echo $d;
    flush();
}
fclose($f);
