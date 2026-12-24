<?php
// Step 6.11 "Combinar": what Bruno asks a client before anything exists in Notion. Panel's own store only.
//   Ideas     a draft of the plan (table "plano") shown to its client only after Bruno's "Perguntar ao cliente". The client sees the
//             title, the format, the week and the text Bruno wrote for them. Never the note, the link or the other drafts.
//             plano.cliente: '' (private) → enviada → aprovada | ajuste. A new title takes it back to private.
//   Enquetes  2–6 dates and times for a recording, checked against the recordings and Bruno's agenda. The client picks one, or none.
//             Nothing is booked: Bruno presses "Marcar", which checks again and only then writes Gravações.
declare(strict_types=1);
require_once __DIR__ . '/plano.php';

const PAINEL_ENQUETE_MAX = 6;
const PAINEL_ENQUETE_DAYS = 120;        // how far ahead a date can be
const PAINEL_COMBINAR_TEXT_MAX = 500;
const PAINEL_COMBINAR_KEEP_DAYS = 14;   // an answered one stays on the client's screen this long

function painel_combinar_db(): PDO {
    $db = painel_plano_db();
    $db->exec("CREATE TABLE IF NOT EXISTS enquetes (id TEXT PRIMARY KEY, brand TEXT NOT NULL, titulo TEXT NOT NULL, minutos INTEGER NOT NULL, endereco TEXT NOT NULL DEFAULT '',
        opcoes TEXT NOT NULL, estado TEXT NOT NULL DEFAULT 'aberta', escolha INTEGER, comentario TEXT NOT NULL DEFAULT '', gravacao TEXT NOT NULL DEFAULT '',
        at TEXT NOT NULL, respondida TEXT NOT NULL DEFAULT '')");
    return $db;
}

function painel_combinar_since(): string {
    return painel_now()->modify('-' . PAINEL_COMBINAR_KEEP_DAYS . ' days')->format('Y-m-d\TH:i:sP');
}

// ── ideas ────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** POST plano_cliente {id, on, texto?}: show this draft to its client, or take it back. null = it can't be any more. */
function painel_ideia_send(string $id, bool $on, ?string $texto): ?array {
    $db = painel_combinar_db();
    $st = $on
        ? $db->prepare("UPDATE plano SET cliente = 'enviada', cliente_texto = ?, cliente_nota = '', cliente_at = ? WHERE id = ? AND post = '' AND semana >= ?")
        : $db->prepare("UPDATE plano SET cliente = '', cliente_nota = '', cliente_at = '' WHERE id = ? AND post = ''");
    $st->execute($on ? [$texto ?? '', painel_db_now(), $id, painel_monday_of(painel_today())] : [$id]);
    return $st->rowCount() === 1 ? painel_plano_piece(painel_plano_row($id)) : null;
}

function painel_ideia_public(array $r): array {
    return ['id' => $r['id'], 'brand' => $r['brand'], 'titulo' => $r['ideia'], 'formato' => $r['formato'], 'semana' => $r['semana'], 'dia' => $r['dia'] === '' ? null : $r['dia'],
        'texto' => $r['cliente_texto'] === '' ? null : $r['cliente_texto'], 'estado' => $r['cliente'], 'comentario' => $r['cliente_nota'] === '' ? null : $r['cliente_nota']];
}

// ── polls ────────────────────────────────────────────────────────────────────────────────────────────────────────────
function painel_enquete_row(string $id): ?array {
    $st = painel_combinar_db()->prepare('SELECT * FROM enquetes WHERE id = ?');
    $st->execute([$id]);
    return $st->fetch(PDO::FETCH_ASSOC) ?: null;
}

function painel_enquete_public(array $r): array {
    return ['id' => $r['id'], 'brand' => $r['brand'], 'titulo' => $r['titulo'], 'minutos' => (int) $r['minutos'], 'endereco' => $r['endereco'] === '' ? null : $r['endereco'],
        'opcoes' => json_decode($r['opcoes'], true), 'estado' => $r['estado'], 'escolha' => $r['escolha'] === null ? null : (int) $r['escolha'],
        'comentario' => $r['comentario'] === '' ? null : $r['comentario'], 'at' => $r['at']];
}

/** What is already at that time: a recording's or an agenda event's title, or null. $spanOf = admin_rec_span. */
function painel_time_taken(string $start, int $minutes, array $recs, array $busy, callable $spanOf): ?string {
    $a = strtotime($start);
    $b = $a + 60 * $minutes;
    foreach ($recs as $r) if (($r['status'] ?? '') !== 'Cancelada' && ($s = $spanOf($r)) && $s[0] < $b && $a < $s[1]) return $r['title'];
    foreach ($busy as $e) if (($s = $spanOf($e)) && $s[0] < $b && $a < $s[1]) return $e['title'];
    return null;
}

/** POST enquete {brand, titulo, minutos, endereco?, opcoes: ["YYYY-MM-DDTHH:MM"…]}. $taken(start, minutes): ?string. */
function painel_enquete_create(array $b, array $brandKeys, callable $taken): array {
    if (!in_array($b['brand'] ?? null, $brandKeys, true)) painel_error('nao_encontrado');
    $titulo = preg_replace('/\s+/u', ' ', painel_valid_text($b['titulo'] ?? null, 80));
    $endereco = painel_valid_text($b['endereco'] ?? null, 300, false) ?? '';
    $min = $b['minutos'] ?? null;
    if (!is_int($min) || $min < 15 || $min > 720) painel_error('entrada_invalida', ['field' => 'time']);
    $list = $b['opcoes'] ?? null;
    if (!is_array($list) || !array_is_list($list) || count($list) < 2 || count($list) > PAINEL_ENQUETE_MAX) painel_error('entrada_invalida', ['field' => 'options']);
    $limit = painel_now()->modify('+' . PAINEL_ENQUETE_DAYS . ' days');
    $out = [];
    foreach ($list as $o) {
        if (!is_string($o) || !preg_match('/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):[0-5]\d\z/', $o, $m) || !painel_valid_date($m[1])) painel_error('entrada_invalida', ['field' => 'options']);
        $t = new DateTimeImmutable($o, new DateTimeZone(PAINEL_TZ));
        if ($t <= painel_now() || $t > $limit) painel_error('entrada_invalida', ['field' => 'date']);
        $out[] = $t->format('Y-m-d\TH:i:sP');
    }
    $out = array_values(array_unique($out));
    sort($out);
    if (count($out) < 2) painel_error('entrada_invalida', ['field' => 'options']);
    foreach ($out as $o) {
        if ($what = $taken($o, $min)) painel_json(409, ['error' => 'conflito', 'message' => (new DateTimeImmutable($o))->format('d/m \à\s H:i') . " choca com \"$what\". Troque esse horário."]);
    }
    $id = bin2hex(random_bytes(8));
    $db = painel_combinar_db();
    $db->prepare("UPDATE enquetes SET estado = 'cancelada' WHERE brand = ? AND estado = 'aberta'")->execute([$b['brand']]);   // one open question per brand
    $db->prepare('INSERT INTO enquetes (id, brand, titulo, minutos, endereco, opcoes, at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        ->execute([$id, $b['brand'], $titulo, $min, $endereco, json_encode($out), painel_db_now()]);
    return painel_enquete_public(painel_enquete_row($id));
}

function painel_enquete_state(string $id, string $estado, string $gravacao = ''): void {
    painel_combinar_db()->prepare('UPDATE enquetes SET estado = ?, gravacao = ? WHERE id = ?')->execute([$estado, $gravacao, $id]);
}

/** Open and answered ones of these brands (the admin's list). */
function painel_enquetes(array $brandKeys): array {
    $rows = painel_combinar_db()->query("SELECT * FROM enquetes WHERE estado IN ('aberta', 'respondida') ORDER BY at DESC")->fetchAll(PDO::FETCH_ASSOC);
    return array_values(array_map('painel_enquete_public', array_filter($rows, fn ($r) => in_array($r['brand'], $brandKeys, true))));
}

// ── the client ───────────────────────────────────────────────────────────────────────────────────────────────────────
/** GET combinar.php: what waits for this account, and its own answers of the last days. */
function painel_combinar_view(array $brandKeys): array {
    $db = painel_combinar_db();
    $since = painel_combinar_since();
    $mine = fn ($r) => in_array($r['brand'], $brandKeys, true);
    $ideias = $db->query("SELECT * FROM plano WHERE post = '' AND cliente != '' ORDER BY semana, dia, at")->fetchAll(PDO::FETCH_ASSOC);
    $polls = $db->query("SELECT * FROM enquetes WHERE estado IN ('aberta', 'respondida') ORDER BY at")->fetchAll(PDO::FETCH_ASSOC);
    $week = painel_monday_of(painel_today());
    $future = fn ($r) => max(json_decode($r['opcoes'], true)) > painel_now()->format('Y-m-d\TH:i:sP');
    return [
        'ideias' => array_values(array_map('painel_ideia_public', array_filter($ideias, fn ($r) => $mine($r) && $r['semana'] >= $week && ($r['cliente'] === 'enviada' || $r['cliente_at'] >= $since)))),
        'enquetes' => array_values(array_map('painel_enquete_public', array_filter($polls, fn ($r) => $mine($r) && $future($r) && ($r['estado'] === 'aberta' || $r['respondida'] >= $since)))),
    ];
}

/** The client's answer. Only their own brands' (else 403 like any other write). Answering again changes it, until Bruno acts on it. */
function painel_combinar_answer(array $w, array $brandKeys): array {
    $b = $w['body'];
    $id = $b['id'] ?? null;
    $tipo = $b['tipo'] ?? null;
    if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id) || !in_array($tipo, ['ideia', 'enquete'], true)) painel_error('parametro_invalido');
    $db = painel_combinar_db();
    $r = $tipo === 'ideia' ? painel_plano_row($id) : painel_enquete_row($id);
    if ($r === null || !in_array($r['brand'], $brandKeys, true) || ($tipo === 'ideia' && $r['cliente'] === '')) painel_write_denied($w, "$tipo $id");
    $closed = ['result' => 'encerrada', 'message' => 'O Bruno já seguiu com isso. Se mudou alguma coisa, fale com ele no WhatsApp.'];
    if ($tipo === 'ideia') {
        $resposta = $b['resposta'] ?? null;
        if (!in_array($resposta, ['aprovada', 'ajuste'], true)) painel_error('parametro_invalido');
        $text = painel_valid_text($b['comentario'] ?? null, PAINEL_COMBINAR_TEXT_MAX, $resposta === 'ajuste') ?? '';
        $st = $db->prepare("UPDATE plano SET cliente = ?, cliente_nota = ?, cliente_at = ? WHERE id = ? AND post = '' AND cliente != '' AND enviando < ?");
        $st->execute([$resposta, $text, painel_db_now(), $id, time() - PAINEL_PLANO_LOCK]);
        if ($st->rowCount() !== 1) return $closed;
        return ['result' => 'ok', 'message' => $resposta === 'aprovada' ? 'Ideia aprovada. O Bruno já ficou sabendo.' : 'Pedido enviado. O Bruno vai trazer outra versão.',
            'aviso' => [$resposta === 'aprovada' ? 'Ideia aprovada' : 'Ideia: pediram mudança', $r['ideia']]];
    }
    $n = $b['opcao'] ?? null;   // an index, or -1 = none of these
    $options = json_decode($r['opcoes'], true);
    if (!is_int($n) || $n < -1 || $n >= count($options)) painel_error('parametro_invalido');
    $text = painel_valid_text($b['comentario'] ?? null, PAINEL_COMBINAR_TEXT_MAX, $n === -1) ?? '';
    if ($n >= 0 && strtotime($options[$n]) <= painel_now()->getTimestamp()) painel_error('entrada_invalida', ['field' => 'date']);
    $st = $db->prepare("UPDATE enquetes SET estado = 'respondida', escolha = ?, comentario = ?, respondida = ? WHERE id = ? AND estado IN ('aberta', 'respondida')");
    $st->execute([$n, $text, painel_db_now(), $id]);
    if ($st->rowCount() !== 1) return $closed;
    return ['result' => 'ok', 'message' => $n === -1 ? 'Resposta enviada. O Bruno vai mandar outros horários.' : 'Horário escolhido. A gravação só fica marcada quando o Bruno confirmar.',
        'aviso' => [$n === -1 ? 'Nenhum horário serviu' : 'Horário de gravação escolhido', $r['titulo'] . ($n >= 0 ? ' · ' . (new DateTimeImmutable($options[$n]))->format('d/m H:i') : '')]];
}

/** Rows for "Precisa de você": [kind, id, title, detail, brand, when]. */
function painel_combinar_needs(): array {
    $db = painel_combinar_db();
    $out = [];
    foreach ($db->query("SELECT * FROM plano WHERE post = '' AND cliente = 'ajuste' ORDER BY semana")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        if ($r['semana'] >= painel_monday_of(painel_today())) $out[] = ['ideia', $r['id'], $r['ideia'], 'O cliente quer mudar a ideia: ' . mb_substr($r['cliente_nota'], 0, 140), $r['brand'], $r['semana']];
    }
    foreach ($db->query("SELECT * FROM enquetes WHERE estado = 'respondida' ORDER BY respondida")->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $n = (int) $r['escolha'];
        $out[] = ['enquete', $r['id'], $r['titulo'], $n >= 0 ? 'O cliente escolheu ' . (new DateTimeImmutable(json_decode($r['opcoes'], true)[$n]))->format('d/m \à\s H:i') . '. Falta marcar.'
            : 'Nenhum horário serviu: ' . mb_substr($r['comentario'], 0, 140), $r['brand'], $n >= 0 ? json_decode($r['opcoes'], true)[$n] : null];
    }
    return $out;
}
