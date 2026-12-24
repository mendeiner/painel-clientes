<?php
// 6.9.5.2 + 6.9.5.5: what a CLIENT may see of the Instagram store (lib/metricas.php), always limited to this login's own brands.
//   painel_post_cover()   the cover of a published post that has no Drive picture (lists show it through capa.php)
//   painel_resultados()   GET resultados.php: the client's own numbers. Only for brands Bruno switched on (admin → Clientes),
//                         off by default. Never sent: ads split, median, what Instagram refuses, other brands.
declare(strict_types=1);
if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }
require_once __DIR__ . '/data.php';
require_once __DIR__ . '/pipeline.php';   // painel_db, painel_db_now

const PAINEL_RESULTADOS_PERIODOS = ['30', 'mes', 'mes_passado'];
const PAINEL_RESULTADOS_TOP = 3;

function painel_numeros_table(): PDO {
    $db = painel_db();
    $db->exec('CREATE TABLE IF NOT EXISTS numeros_cliente (brand TEXT PRIMARY KEY, at TEXT NOT NULL)');
    return $db;
}
/** Brands whose numbers the client may see. @return array<string, true> */
function painel_numeros_on(): array {
    return array_fill_keys(painel_numeros_table()->query('SELECT brand FROM numeros_cliente')->fetchAll(PDO::FETCH_COLUMN), true);
}
function painel_numeros_set(string $brand, bool $on): void {
    $db = painel_numeros_table();
    if ($on) $db->prepare('INSERT OR IGNORE INTO numeros_cliente (brand, at) VALUES (?, ?)')->execute([$brand, painel_db_now()]);
    else $db->prepare('DELETE FROM numeros_cliente WHERE brand = ?')->execute([$brand]);
}
/** This login's brands with numbers to show. Never throws: a store in trouble hides the page, it never stops a login. */
function painel_resultados_brands(array $login): array {
    try {
        $on = painel_numeros_on();
        if (!$on) return [];
        require_once __DIR__ . '/metricas.php';
        $on = array_intersect_key($on, painel_ig_accounts());
        return array_values(array_filter(painel_account_brands($login), fn ($b) => isset($on[$b['id']])));
    } catch (Throwable $e) {
        painel_log('warn', 'resultados: ' . $e->getMessage());
        return [];
    }
}

function painel_resultados(array $login, mixed $periodo): array {
    if (!in_array($periodo, PAINEL_RESULTADOS_PERIODOS, true)) painel_error('parametro_invalido');
    $brands = painel_resultados_brands($login);
    require_once __DIR__ . '/metricas.php';
    $r = painel_met_range($periodo);
    $pick = fn (?array $t) => $t === null ? null : array_intersect_key($t, array_flip(['posts', 'views', 'interacoes']));
    return ['periodo' => array_intersect_key($r, array_flip(['tipo', 'de', 'ate'])), 'marcas' => array_map(function ($b) use ($r, $pick) {
        $m = painel_met_brand(['key' => $b['id']], $r, 'todos');
        $key = array_filter($m['posts'], fn ($p) => $p['views'] !== null) ? 'views' : 'interacoes';
        $top = array_values(array_filter($m['posts'], fn ($p) => $p[$key] !== null));
        usort($top, fn ($x, $y) => $y[$key] <=> $x[$key]);
        return ['brand' => $b['id'], 'atualizadoEm' => $m['manualEm'] ?? $m['atualizadoEm'],
            'totais' => $pick($m['totais']) + ['seguidores' => $m['totais']['seguidores'], 'seguidoresDelta' => $m['totais']['seguidoresDelta']],
            'anterior' => $pick($m['anterior']),
            'melhores' => array_map(fn ($p) => ['id' => $p['id'], 'title' => $p['title'], 'publicado' => $p['publicado'], 'link' => $p['link'], 'capa' => $p['capa'],
                'views' => $p['views'], 'interacoes' => $p['interacoes']], array_slice($top, 0, PAINEL_RESULTADOS_TOP))];
    }, $brands)];
}

/** The Instagram id of a published post's saved cover, or null. One small query per brand and request. */
function painel_post_cover(array $p): ?string {
    static $maps = [];
    if (!is_file(painel_data_dir() . '/metricas/metricas.sqlite')) return null;
    $brand = $p['brand'];
    if (!isset($maps[$brand])) {
        $maps[$brand] = ['post' => [], 'link' => []];
        try {
            require_once __DIR__ . '/metricas.php';
            $has = [];
            foreach (painel_met_all('SELECT id, link FROM pecas WHERE brand = ? AND capa = 1', [$brand]) as $r) {
                $has[$r['id']] = true;
                if (($k = painel_met_code($r['link'])) !== null) $maps[$brand]['link'][$k] = $r['id'];
            }
            $st = painel_pub_db()->prepare('SELECT post, media FROM publish WHERE brand = ? AND media IS NOT NULL');
            $st->execute([$brand]);
            foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) if (isset($has[$r['media']])) $maps[$brand]['post'][$r['post']] = $r['media'];
        } catch (PDOException $e) {
            painel_log('warn', 'capas: ' . $e->getMessage());
        }
    }
    $id = $maps[$brand]['post'][$p['id']] ?? $maps[$brand]['link'][painel_met_code($p['publishedUrl'] ?? null) ?? ''] ?? null;
    return $id === null ? null : (string) $id;
}

/** GET capa.php: one cover, only of this login's own brands. */
function painel_client_cover(array $login, mixed $id): never {
    if (!is_string($id) || !preg_match('/^\d{5,30}\z/', $id) || !is_file(painel_data_dir() . '/metricas/metricas.sqlite')) painel_error('nao_encontrado');
    require_once __DIR__ . '/metricas.php';
    $brand = painel_met_all('SELECT brand FROM pecas WHERE id = ?', [$id])[0]['brand'] ?? null;
    if (!in_array($brand, array_column(painel_account_brands($login), 'id'), true)) painel_error('nao_encontrado');
    painel_met_cover($id);
}
