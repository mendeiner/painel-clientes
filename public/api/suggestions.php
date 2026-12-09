<?php
// Step 2.3, the client's suggestions ("Minhas sugestões").
//   GET  /painel/api/suggestions.php → every brand's suggestions, newest first.
//   POST /painel/api/suggestions.php {"brand"?, "type", "link"?, "note"?} → creates a Sugestões page in Notion for that
//        brand (default: the login itself) with Status "Recebida". A link or a note is required (or both).
//        Goes through lib/write.php (session, origin, 30/h per login, audit.log). A brand other than the login is
//        checked LIVE in Notion (Ativo + Conta = this login), like every write.
// Bruno only changes Status (and links "Post gerado") in Notion. Contract: docs/API.md.
// Same rules and texts as scripts/fixtures-data.mjs (buildSuggest, suggestionTitle).
declare(strict_types=1);
require __DIR__ . '/lib/write.php';
require __DIR__ . '/lib/mail.php';

const SUGGEST_MESSAGE = 'Sugestão enviada! O Bruno vai dar uma olhada.';
const SUGGEST_NOTE_MAX = 1000;
const SUGGEST_TITLE_MAX = 80;
const SUGGEST_LINK_NAMES = [
    'instagram.com' => 'Link do Instagram', 'tiktok.com' => 'Link do TikTok', 'youtube.com' => 'Link do YouTube',
    'youtu.be' => 'Link do YouTube', 'pinterest.com' => 'Link do Pinterest', 'pin.it' => 'Link do Pinterest',
    'drive.google.com' => 'Arquivo do Google Drive',
];

/** Notion "Título": the note's first line (≤ 80 characters, else cut with "…"), or what the link is. */
function painel_suggestion_title(?string $note, ?string $link): string {
    foreach (explode("\n", (string) $note) as $line) {
        $line = trim(preg_replace('/\s+/u', ' ', $line) ?? '');
        if ($line === '') continue;
        return mb_strlen($line) > SUGGEST_TITLE_MAX ? rtrim(mb_substr($line, 0, SUGGEST_TITLE_MAX - 1)) . '…' : $line;
    }
    $host = strtolower((string) parse_url((string) $link, PHP_URL_HOST));
    foreach (SUGGEST_LINK_NAMES as $h => $name) {
        if ($host === $h || str_ends_with($host, ".$h")) return $name;
    }
    return 'Sugestão';
}

function painel_suggest(): never {
    $w = painel_write_begin('sugestao');
    $b = $w['body'];
    $code = $b['type'] ?? null;
    $type = is_string($code) ? array_search($code, SUGGESTION_TYPE_CODE, true) : false;   // code → Notion label
    if ($type === false) painel_error('parametro_invalido');
    $brand = painel_brand_param($w);
    $link = painel_valid_link($b['link'] ?? null, false);
    $note = painel_valid_text($b['note'] ?? null, SUGGEST_NOTE_MAX, false);
    if ($link === null && $note === null) painel_error('entrada_invalida', ['field' => 'text']);
    painel_require_brand($w, $brand);

    $props = [
        P('Título') => ['title' => notion_rich_text(painel_suggestion_title($note, $link))],
        P('Cliente') => ['relation' => [['id' => $brand]]],
        P('Tipo') => ['select' => ['name' => $type]],
        P('Status') => ['select' => ['name' => 'Recebida']],
    ];
    if ($link !== null) $props[P('Link')] = ['url' => $link];
    if ($note !== null) $props[P('Nota')] = ['rich_text' => notion_rich_text($note)];
    $page = notion_create_page('Sugestões', $props);
    $id = painel_id((string) ($page['id'] ?? ''));
    painel_write_done($w, $id !== '' ? $id : '-', isset($page['properties']) ? $page : null, 'Sugestões');
    if (painel_alerts_on()) {   // 3.1
        painel_alert('sugestao', ['brand' => painel_client_name($brand) ?: $w['client']['name'], 'type' => $type,
            'title' => painel_suggestion_title($note, $link), 'link' => $link, 'note' => $note, 'id' => $id]);
    }

    // The new suggestion as the list shows it. It IS created: if Notion's answer can't be read as a row, item = null.
    $item = null;
    try {
        if (isset($page['properties'])) $item = painel_suggestion_summary(painel_suggestion_row($page) + ['brand' => $brand], []);
    } catch (Throwable $e) {
        painel_log('warn', 'sugestão criada, mas a resposta do Notion não tem as propriedades esperadas (' . $e->getMessage() . '); item = null');
    }
    painel_json(200, ['message' => SUGGEST_MESSAGE, 'item' => $item]);
}

painel_run(function () {
    if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') painel_suggest();
    painel_method(['GET', 'POST']);
    [$client] = painel_require_session();
    painel_json(200, painel_build_suggestions($client));
});
