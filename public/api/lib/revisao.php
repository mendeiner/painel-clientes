<?php
// Step 6.10 Revisão semanal: Bruno goes brand by brand through one week (default: the next one).
//   Everything is read from what the panel already has. The store keeps only the order of the brands (Bruno's; a new brand goes to
//   the end by itself) and which week of which brand was reviewed.
declare(strict_types=1);
require_once __DIR__ . '/plano.php';

function painel_revisao_db(): PDO {
    $db = painel_plano_db();
    $db->exec('CREATE TABLE IF NOT EXISTS revisao_ordem (brand TEXT PRIMARY KEY, pos INTEGER NOT NULL)');
    $db->exec('CREATE TABLE IF NOT EXISTS revisao_feita (brand TEXT NOT NULL, semana TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (brand, semana))');
    return $db;
}

/** The brands in Bruno's order. One he never placed comes last, by name. */
function painel_revisao_sort(array $brands): array {
    $pos = array_map('intval', painel_revisao_db()->query('SELECT brand, pos FROM revisao_ordem')->fetchAll(PDO::FETCH_KEY_PAIR));
    usort($brands, fn ($a, $b) => [$pos[$a['key']] ?? PHP_INT_MAX, $a['name']] <=> [$pos[$b['key']] ?? PHP_INT_MAX, $b['name']]);
    return $brands;
}

/** POST revisao_ordem {marcas: [keys]}: every active brand once. */
function painel_revisao_order_set(mixed $keys, array $brandKeys): void {
    if (!is_array($keys) || !array_is_list($keys) || count($keys) !== count($brandKeys) || array_diff($brandKeys, $keys)) painel_error('parametro_invalido');
    painel_task_tx(function (PDO $db) use ($keys) {
        painel_revisao_db();
        $db->exec('DELETE FROM revisao_ordem');
        $st = $db->prepare('INSERT INTO revisao_ordem (brand, pos) VALUES (?, ?)');
        foreach ($keys as $i => $k) $st->execute([$k, $i]);
    });
}

/** POST revisao_feita {brand, semana, on}. */
function painel_revisao_done(string $brand, string $semana, bool $on): void {
    $db = painel_revisao_db();
    if ($on) $db->prepare('INSERT INTO revisao_feita (brand, semana, at) VALUES (?, ?, ?) ON CONFLICT(brand, semana) DO UPDATE SET at = excluded.at')->execute([$brand, $semana, painel_db_now()]);
    else $db->prepare('DELETE FROM revisao_feita WHERE brand = ? AND semana = ?')->execute([$brand, $semana]);
}

/** What still keeps a post from going out, in the order Bruno would do it. */
function painel_revisao_missing(array $p): array {
    if (in_array($p['status'], ['Publicado', 'Medido'], true)) return [];
    $story = painel_stories($p) !== null || $p['platforms'] === ['IG Story'];
    $out = [];
    if ($p['driveUrl'] === null) $out[] = $p['platforms'] === ['IG Feed'] ? 'arte' : 'vídeo';
    if (!$story && $p['caption'] === null) $out[] = 'legenda';
    if (strlen($p['date']) === 10) $out[] = 'horário';
    if (!in_array($p['status'], PAINEL_APPROVED_STATUS, true) && $p['approval'] !== 'Aprovado') $out[] = 'aprovação';
    return $out;
}

/** $needs = the admin's "Precisa de você" rows (what clashes comes from there, so both pages say the same). */
function painel_revisao_view(string $semana, array $posts, array $recs, array $brands, array $needs): array {
    $end = painel_add_days($semana, 7);
    $in = fn (?string $d) => $d !== null && substr($d, 0, 10) >= $semana && substr($d, 0, 10) < $end;
    $db = painel_revisao_db();
    $st = $db->prepare('SELECT brand, at FROM revisao_feita WHERE semana = ?');
    $st->execute([$semana]);
    $done = $st->fetchAll(PDO::FETCH_KEY_PAIR);
    $st = $db->prepare("SELECT * FROM plano WHERE semana = ? AND post = '' ORDER BY dia, hora, at");
    $st->execute([$semana]);
    $drafts = $st->fetchAll(PDO::FETCH_ASSOC);
    $paused = painel_paused_ids();
    $on = painel_ig_accounts();
    $metas = painel_metas();
    $last = painel_met_range('livre', painel_add_days(painel_monday_of(painel_today()), -7), painel_add_days(painel_monday_of(painel_today()), -1));
    usort($posts, fn ($a, $b) => strcmp((string) $a['date'], (string) $b['date']));
    $out = [];
    foreach (painel_revisao_sort($brands) as $b) {
        $k = $b['key'];
        $mine = array_values(array_filter($posts, fn ($p) => $p['brand'] === $k && $in($p['date'])));
        $results = null;
        if ($last !== null && isset($on[$k])) {
            $m = painel_met_brand($b, $last, 'todos');
            $best = array_filter($m['posts'], fn ($p) => $p['views'] !== null);
            usort($best, fn ($x, $y) => $y['views'] <=> $x['views']);
            $t = $m['totais'];
            $results = ['de' => $last['de'], 'ate' => $last['ate'], 'posts' => count($m['posts']), 'views' => $t['views'] ?? null, 'interacoes' => $t['interacoes'] ?? null,
                'melhor' => $best ? ['title' => $best[0]['title'], 'views' => $best[0]['views'], 'link' => $best[0]['link']] : null];
        }
        $out[] = $b + [
            'feita' => $done[$k] ?? null,
            'meta' => $metas[$k] ?? 0,
            'pecas' => array_map(fn ($p) => ['id' => $p['id'], 'title' => $p['title'], 'start' => $p['date'], 'platforms' => $p['platforms'], 'status' => $p['status'], 'approval' => $p['approval'],
                'paused' => isset($paused[$p['id']]), 'driveUrl' => $p['driveUrl'], 'falta' => painel_revisao_missing($p)], $mine),
            'rascunhos' => array_values(array_map('painel_plano_piece', array_filter($drafts, fn ($r) => $r['brand'] === $k))),
            'gravacoes' => array_values(array_map(fn ($r) => ['id' => $r['id'], 'title' => $r['title'], 'start' => $r['start'], 'status' => $r['status']],
                array_filter($recs, fn ($r) => $r['brand'] === $k && $in($r['start'])))),
            'conflitos' => array_values(array_map(fn ($n) => ['title' => $n['title'], 'detail' => $n['detail']],
                array_filter($needs, fn ($n) => $n['brand'] === $k && in_array($n['kind'], ['conflito', 'cota'], true) && $n['when'] !== null && $in($n['when'])))),
            'resultados' => $results,
        ];
    }
    return ['semana' => $semana, 'today' => painel_today(), 'marcas' => $out];
}
