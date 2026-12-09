<?php
// GET /painel/api/manifest.php?t=<link token> → the app manifest with start_url = that client's own link (R1, step 1.8).
// The app points <link rel="manifest"> here once it knows the client's link, so the installed icon opens /c/<token>
// (PIN at most once, then the week). Chrome needs a start_url to install; the static manifest's "./" is the fallback.
// No lookup: it only echoes a well-formed token back to the browser that already has it in its address bar.
declare(strict_types=1);

$t = $_GET['t'] ?? '';
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') !== 'GET' || !is_string($t) || !preg_match('/^[A-Za-z0-9]{1,64}$/', $t)) {
    http_response_code(404);
    header('Content-Type: text/plain; charset=utf-8');
    exit("Not found\n");
}
$m = json_decode((string) file_get_contents(__DIR__ . '/../manifest.webmanifest'), true);
// Paths relative to THIS file (/painel/api/): "../" = /painel/
// ?a=1: Bruno's own link (step 3.6), the installed icon opens his "Pedidos" page
$admin = ($_GET['a'] ?? '') === '1';
$m['start_url'] = $admin ? "../a/$t" : "../c/$t";
if ($admin) { $m['name'] = 'Pedidos · brunoedita'; $m['short_name'] = 'Pedidos'; }
$m['scope'] = '../';
foreach ($m['icons'] as &$i) $i['src'] = '../' . $i['src'];
unset($i);
header('Content-Type: application/manifest+json; charset=utf-8');
header('Cache-Control: private, max-age=3600');
header('X-Content-Type-Options: nosniff');
echo json_encode($m, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_PRETTY_PRINT);
