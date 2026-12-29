<?php
// Step 6.9.2.10 Dia de gravação: what is filmed in one recording, and what is already filmed. Bruno's only (admin.php).
//   A draft of the plan (table "plano") is tied to a recording by plano.gravacao, in the panel's store only.
//   A post already in Notion is tied by Notion's own relation Posts.Gravação. When it was once a draft, its reference link,
//   note and thumbnail are read back from that draft (plano.post = the page made from it).
//   Filmed: a draft → plano.material = 1. A post → a mark in "gravados" (its Notion status never changes here).
declare(strict_types=1);
require_once __DIR__ . '/plano.php';

/** Notion statuses that only come after filming: such a post counts as filmed until Bruno says otherwise. */
const PAINEL_GRAVAR_DEPOIS = ['Em produção', 'Para aprovar', 'Aprovado', 'Agendado', 'Publicado', 'Medido'];
const PAINEL_GRAVAR_MAX = 60;   // drafts per request

function painel_gravar_db(): PDO {
    $db = painel_plano_db();
    $db->exec('CREATE TABLE IF NOT EXISTS gravados (post TEXT PRIMARY KEY, feito INTEGER NOT NULL, at TEXT NOT NULL)');
    return $db;
}

/** post id => true / false, Bruno's marks. */
function painel_gravar_marks(): array {
    return array_map(fn ($v) => (int) $v === 1, painel_gravar_db()->query('SELECT post, feito FROM gravados')->fetchAll(PDO::FETCH_KEY_PAIR));
}

/** Everything to film in this recording, drafts and posts together, in the order they will go out. */
function painel_gravar_itens(array $rec, array $posts): array {
    $db = painel_gravar_db();
    $n = fn (string $v) => $v === '' ? null : $v;
    $out = [];
    $st = $db->prepare("SELECT * FROM plano WHERE gravacao = ? AND brand = ? AND post = ''");
    $st->execute([$rec['id'], $rec['brand']]);
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $out[] = ['id' => $r['id'], 'de' => 'rascunho', 'titulo' => $r['ideia'], 'formato' => $r['formato'], 'semana' => $r['semana'], 'quando' => painel_plano_when($r), 'nota' => $n($r['nota']),
            'link' => $n($r['link']), 'origem' => $n($r['origem']), 'status' => null, 'feito' => (int) $r['material'] === 1];
    }
    $made = array_column($db->query("SELECT * FROM plano WHERE post != ''")->fetchAll(PDO::FETCH_ASSOC), null, 'post');
    $marks = painel_gravar_marks();
    $posts = array_filter($posts, fn ($p) => $p['recording'] === $rec['id']);
    $formats = [];
    if ($posts) foreach (painel_clients()['data'] as $c) if ($c['id'] === $rec['brand']) $formats = array_column(painel_plano_formats($c), 'format', 'id');
    foreach ($posts as $p) {
        $f = painel_plano_format(['format' => $formats[$p['id']] ?? null] + $p);
        if ($f === null) continue;   // Stories are not filmed as a piece
        $r = $made[$p['id']] ?? null;
        $out[] = ['id' => $p['id'], 'de' => 'post', 'titulo' => $p['title'], 'formato' => $r['formato'] ?? $n($f), 'semana' => $p['date'] === null ? null : painel_monday_of(substr($p['date'], 0, 10)),
            'quando' => $p['date'], 'nota' => $r ? $n($r['nota']) : null, 'link' => $r ? $n($r['link']) : null, 'origem' => $r ? $n($r['origem']) : null, 'status' => $p['status'],
            'feito' => $marks[$p['id']] ?? (($r && (int) $r['material'] === 1) || in_array($p['status'], PAINEL_GRAVAR_DEPOIS, true))];
    }
    usort($out, fn ($a, $b) => [$a['quando'] ?? $a['semana'] ?? '9999', $a['titulo'], $a['id']] <=> [$b['quando'] ?? $b['semana'] ?? '9999', $b['titulo'], $b['id']]);
    return $out;
}

/** This brand's drafts that can still be chosen: the ones without material first. Already here ones are included, marked. */
function painel_gravar_escolha(array $rec, array $recs): array {
    $others = array_column($recs, null, 'id');
    $st = painel_gravar_db()->prepare("SELECT * FROM plano WHERE brand = ? AND post = '' AND (semana >= ? OR gravacao = ?) ORDER BY COALESCE(material, 0), semana, dia, at");
    $st->execute([$rec['brand'], painel_monday_of(painel_today()), $rec['id']]);
    return array_map(function ($r) use ($rec, $others) {
        $o = $r['gravacao'] !== $rec['id'] ? $others[$r['gravacao']] ?? null : null;
        return ['id' => $r['id'], 'titulo' => $r['ideia'], 'formato' => $r['formato'], 'semana' => $r['semana'], 'origem' => $r['origem'] === '' ? null : $r['origem'],
            'temMaterial' => (int) $r['material'] === 1, 'aqui' => $r['gravacao'] === $rec['id'], 'outra' => $o && $o['start'] ? $o['start'] : null];
    }, $st->fetchAll(PDO::FETCH_ASSOC));
}

/**
 * Ties drafts to this recording / takes them out. Another brand's or an unknown draft is left alone.
 * @return list<string> titles left as they were because they are on their way to Notion, or already there
 */
function painel_gravar_escolher(array $rec, mixed $por, mixed $tirar): array {
    foreach ([$por, $tirar] as $l) {
        if (!is_array($l) || !array_is_list($l) || count($l) > PAINEL_GRAVAR_MAX) painel_error('parametro_invalido');
        foreach ($l as $id) if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
    }
    $db = painel_gravar_db();
    $db->beginTransaction();
    $in = $db->prepare("UPDATE plano SET gravacao = ? WHERE id = ? AND brand = ? AND post = '' AND enviando < ?");
    $off = $db->prepare("UPDATE plano SET gravacao = '' WHERE id = ? AND gravacao = ? AND post = '' AND enviando < ?");
    $free = time() - PAINEL_PLANO_LOCK;   // the same lock painel_plano_send takes
    $left = [];
    foreach ($por as $id) {
        $in->execute([$rec['id'], $id, $rec['brand'], $free]);
        if ($in->rowCount() !== 1 && ($r = painel_plano_row($id)) && $r['brand'] === $rec['brand'] && $r['gravacao'] !== $rec['id']) $left[] = $r['ideia'];
    }
    foreach ($tirar as $id) {
        $off->execute([$id, $rec['id'], $free]);
        if ($off->rowCount() !== 1 && ($r = painel_plano_row($id)) && $r['gravacao'] === $rec['id']) $left[] = $r['ideia'];
    }
    $db->commit();
    return $left;
}

/** "Gravado ✓" / undo. $id = a draft (16) or a post (32) of this recording. false = it is not in this recording (any more). */
function painel_gravar_mark(array $rec, string $id, bool $on, array $posts): bool {
    $db = painel_gravar_db();
    if (strlen($id) === 16) {
        $st = $db->prepare("UPDATE plano SET material = ? WHERE id = ? AND gravacao = ? AND post = ''");
        $st->execute([(int) $on, $id, $rec['id']]);
        if ($st->rowCount() === 1) return true;
        $r = painel_plano_row($id);   // sent to Notion while the phone was filming with the draft on screen
        if (!$r || $r['post'] === '' || $r['gravacao'] !== $rec['id']) return false;
        $id = $r['post'];
    } elseif (!array_filter($posts, fn ($p) => $p['id'] === $id && $p['recording'] === $rec['id'])) {
        return false;
    }
    $db->prepare('INSERT INTO gravados (post, feito, at) VALUES (?, ?, ?) ON CONFLICT(post) DO UPDATE SET feito = excluded.feito, at = excluded.at')->execute([$id, (int) $on, painel_db_now()]);
    return true;
}
