<?php
// 6.9.2.11 Página do cliente: everything the panel already knows about ONE brand, on one page (admin.php ?view=cliente&brand=<key>).
//   Only reads. Each block uses the same rule as the tab it opens: weeks = Precisa de você's quota (dated posts against the weekly
//   target), etapas = the board, falta = Revisão semanal, gravações = Dia de gravação, ideias = the bank, resultados = Desempenho.
declare(strict_types=1);
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }
require_once __DIR__ . '/revisao.php';
require_once __DIR__ . '/gravar.php';
require_once __DIR__ . '/ideias.php';
require_once __DIR__ . '/metricas.php';
require_once __DIR__ . '/resultados.php';
require_once __DIR__ . '/instagram.php';

const PAINEL_CLIENTE_POSTS = 8;
const PAINEL_CLIENTE_GRAVACOES = 5;
const PAINEL_CLIENTE_IDEIAS = 6;
const PAINEL_CLIENTE_MELHORES = 3;

/**
 * @param array $conta   the login this brand belongs to (admin_accounts row)
 * @param array $columns the board's columns (admin_board), every brand
 * @param list<array> $suggestions this brand's suggestions
 */
function painel_cliente_view(string $key, array $conta, array $brands, array $posts, array $recs, array $columns, array $suggestions): array {
    $brand = array_values(array_filter($brands, fn ($b) => $b['key'] === $key))[0];
    $today = painel_today();
    $mine = array_values(array_filter($posts, fn ($p) => $p['brand'] === $key));
    $meta = painel_metas()[$key] ?? 0;

    $st = painel_plano_db()->prepare("SELECT semana, COUNT(*) FROM plano WHERE brand = ? AND post = '' GROUP BY semana");
    $st->execute([$key]);
    $drafts = $st->fetchAll(PDO::FETCH_KEY_PAIR);
    $weeks = [];
    for ($i = 0; $i < PAINEL_QUOTA_WEEKS; $i++) {
        $w = painel_add_days(painel_monday_of($today), 7 * $i);
        $end = painel_add_days($w, 7);
        $weeks[] = ['semana' => $w, 'rascunhos' => (int) ($drafts[$w] ?? 0),
            'posts' => count(array_filter($mine, fn ($p) => $p['date'] !== null && ($d = substr($p['date'], 0, 10)) >= $w && $d < $end))];
    }

    $stages = array_map(fn ($c) => ['status' => $c['status'], 'n' => count(array_filter($c['items'], fn ($i) => $i['brand'] === $key))], $columns);

    $next = array_values(array_filter($mine, fn ($p) => $p['date'] !== null && substr($p['date'], 0, 10) >= $today));
    usort($next, fn ($a, $b) => strcmp($a['date'], $b['date']));
    $paused = painel_paused_ids();
    $rows = array_map(fn ($p) => ['id' => $p['id'], 'title' => $p['title'], 'start' => $p['date'], 'platforms' => $p['platforms'], 'status' => $p['status'], 'approval' => $p['approval'],
        'paused' => isset($paused[$p['id']]), 'foto' => painel_post_foto($p), 'falta' => painel_revisao_missing($p)], array_slice($next, 0, PAINEL_CLIENTE_POSTS));

    $ahead = array_values(array_filter($recs, fn ($r) => $r['brand'] === $key && painel_plano_rec_ahead($r)));
    usort($ahead, fn ($a, $b) => strcmp($a['start'], $b['start']));
    $shoots = array_map(function ($r) use ($posts) {
        $i = painel_gravar_itens($r, $posts);
        return ['id' => $r['id'], 'title' => $r['title'], 'start' => $r['start'], 'end' => $r['end'], 'status' => $r['status'],
            'itens' => count($i), 'feitos' => count(array_filter($i, fn ($x) => $x['feito']))];
    }, array_slice($ahead, 0, PAINEL_CLIENTE_GRAVACOES));

    // the bank: what is only this client's first, then the liked videos that fit any client and weren't used yet
    $bank = painel_banco([$brand], [$key => $suggestions])['itens'];
    $own = array_values(array_filter($bank, fn ($i) => $i['brand'] === $key && !$i['usos']));
    $usedAnywhere = array_flip(painel_plano_db()->query("SELECT DISTINCT origem FROM plano WHERE origem != ''")->fetchAll(PDO::FETCH_COLUMN));
    $free = array_values(array_filter($bank, fn ($i) => $i['brand'] === null && !isset($usedAnywhere[$i['origem']])));

    $results = null;
    $on = painel_ig_accounts();
    if (isset($on[$key])) {
        $r = painel_met_range('30');
        $m = painel_met_brand($brand, $r, 'todos');
        $links = painel_met_links($key);
        $known = array_flip(array_column($mine, 'id'));
        $pick = fn (?array $t) => $t === null ? null : array_intersect_key($t, array_flip(['posts', 'views', 'interacoes']));
        $by = array_filter($m['posts'], fn ($p) => $p['views'] !== null) ? 'views' : 'interacoes';
        $top = array_values(array_filter($m['posts'], fn ($p) => $p[$by] !== null));
        usort($top, fn ($a, $b) => $b[$by] <=> $a[$by]);
        $results = ['de' => $r['de'], 'ate' => $r['ate'], 'totais' => $pick($m['totais']) + ['seguidores' => $m['totais']['seguidores'], 'seguidoresDelta' => $m['totais']['seguidoresDelta']],
            'anterior' => $pick($m['anterior']), 'melhores' => array_map(function ($p) use ($links, $known) {
                $post = painel_met_link($links, $p['id'], $p['link'])['id'] ?? null;   // the same post's page in the panel
                return ['id' => $p['id'], 'title' => $p['title'], 'publicado' => $p['publicado'], 'link' => $p['link'], 'capa' => $p['capa'], 'views' => $p['views'], 'interacoes' => $p['interacoes'],
                    'post' => $post !== null && isset($known[$post]) ? $post : null];
            }, array_slice($top, 0, PAINEL_CLIENTE_MELHORES))];
    }

    return ['today' => $today, 'brand' => $brand, 'brands' => $brands,
        'conta' => ['id' => $conta['id'], 'name' => $conta['name']],
        'ajustes' => ['perWeek' => $meta, 'conectada' => isset($on[$key]), 'numeros' => isset(painel_numeros_on()[$key])],
        'semanas' => $weeks, 'etapas' => $stages, 'proximos' => $rows, 'proximosTotal' => count($next),
        'gravacoes' => $shoots, 'gravacoesTotal' => count($ahead),
        'ideias' => ['dele' => count($own), 'livres' => count($free), 'itens' => array_slice([...$own, ...$free], 0, PAINEL_CLIENTE_IDEIAS)],
        'resultados' => $results];
}
