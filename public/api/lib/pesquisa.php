<?php
// Step 6.9.6 Pesquisa da semana: what people ask, what they type and which videos beat the normal → 5 "pautas" to choose from.
//   A search is a task of type "pesquisa" (lib/tarefas.php) with ONLY brand and theme. The PC (tools/pesquisa/pesquisa.py) takes
//   it with tasks.php {"action":"pesquisa_claim"} and delivers with {"action":"pesquisa"}.
//   Pautas live in the panel's own store (table "pautas"), like the memes: Bruno's only. A chosen one becomes a draft of the
//   plan (origem "pauta:<id>") and reaches the client only when Bruno sends the plan to Notion.
//   "Repetir toda segunda": the cron job "pesquisa" (or n8n, through integracao.php) queues it once a week, from Monday 02:00.
declare(strict_types=1);
require_once __DIR__ . '/pipeline.php';   // painel_db
require_once __DIR__ . '/tarefas.php';

const PAINEL_PESQUISA_PASSOS = ['Ouvir perguntas e dores', 'Ver o que as pessoas digitam', 'Achar vídeos acima do normal', 'Escrever 5 pautas'];
const PAINEL_PESQUISA_FONTES = ['pergunta', 'busca', 'video', 'alta'];
const PAINEL_PESQUISA_MAX = 10;     // pautas per delivery
const PAINEL_PESQUISA_LIST = 40;    // shown per brand
const PAINEL_PESQUISA_HOUR = 2;     // Monday, local time

function painel_pesquisa_db(): PDO {
    $db = painel_db();
    $db->exec("CREATE TABLE IF NOT EXISTS pautas (id TEXT PRIMARY KEY, brand TEXT NOT NULL, dados TEXT NOT NULL, voto INTEGER,
        motivo TEXT NOT NULL DEFAULT '', votou TEXT NOT NULL DEFAULT '', at TEXT NOT NULL)");
    $db->exec("CREATE TABLE IF NOT EXISTS pesquisas (brand TEXT PRIMARY KEY, dados TEXT NOT NULL, at TEXT NOT NULL)");
    $db->exec("CREATE TABLE IF NOT EXISTS pesquisa_temas (brand TEXT PRIMARY KEY, tema TEXT NOT NULL, semanal INTEGER NOT NULL DEFAULT 0, semana TEXT NOT NULL DEFAULT '')");
    return $db;
}

/** The script as one note, the way it goes into the planned piece (max 500 there). Same text as nota() in tools/pesquisa/pesquisa.py. */
function painel_pauta_nota(array $d): string {
    return implode("\n", ["Gancho: {$d['gancho']}", ...$d['roteiro'], "Chamada: {$d['chamada']}"]);
}

/** Checkers shared by pautas and the report. Each throws InvalidArgumentException. @return array{0: callable, 1: callable, 2: callable} */
function painel_pesquisa_checks(): array {
    $bad = fn (string $f) => throw new InvalidArgumentException($f);
    $text = function (mixed $v, int $max) use ($bad): string {
        if (!is_string($v) || !mb_check_encoding($v, 'UTF-8')) $bad('texto');
        $v = trim(preg_replace('/[\s\x00-\x1F\x7F]+/u', ' ', $v) ?? '');
        return $v === '' || mb_strlen($v) > $max ? $bad('texto') : $v;
    };
    $list = fn (mixed $v, int $min, int $max) => is_array($v) && array_is_list($v) && count($v) >= $min && count($v) <= $max ? $v : $bad('lista');
    $source = function (mixed $s) use ($bad, $text): array {
        if (!is_array($s) || !in_array($s['tipo'] ?? null, PAINEL_PESQUISA_FONTES, true)) $bad('fonte');
        $link = $s['link'] ?? null;
        if ($link !== null && (!is_string($link) || !preg_match('~^https://www\.youtube\.com/(shorts/|watch\?v=)[A-Za-z0-9_-]{11}\z~', $link))) $bad('link');
        $n = $s['numero'] ?? null;
        return ['tipo' => $s['tipo'], 'texto' => $text($s['texto'] ?? null, 200), 'numero' => $n === null ? null : $text($n, 60), 'link' => $link];
    };
    return [$text, $list, $source];
}

/** One pauta from the PC, checked field by field. @return array{0: string, 1: string, 2: array} */
function painel_pauta_clean(mixed $p): array {
    [$text, $list, $source] = painel_pesquisa_checks();
    if (!is_array($p) || !is_string($p['id'] ?? null) || !preg_match('/^[0-9a-f]{16}\z/', $p['id'])) throw new InvalidArgumentException('id');
    if (!is_string($p['brand'] ?? null) || !preg_match('/^[0-9a-f]{32}\z/', $p['brand'])) throw new InvalidArgumentException('brand');
    if (!in_array($p['formato'] ?? null, ['reel', 'feed'], true)) throw new InvalidArgumentException('formato');
    $d = ['titulo' => $text($p['titulo'] ?? null, 120), 'formato' => $p['formato'], 'porque' => $text($p['porque'] ?? null, 300), 'gancho' => $text($p['gancho'] ?? null, 140),
        'roteiro' => array_map(fn ($x) => $text($x, 200), $list($p['roteiro'] ?? null, 2, 6)), 'chamada' => $text($p['chamada'] ?? null, 140),
        'fontes' => array_map($source, $list($p['fontes'] ?? null, 1, 5))];
    if (mb_strlen(painel_pauta_nota($d)) > 500) throw new InvalidArgumentException('nota');
    return [$p['id'], $p['brand'], $d];
}

/** What the PC found, kept for Bruno to read (the last search of each brand). */
function painel_pesquisa_report_clean(mixed $r): array {
    [$text, $list, $source] = painel_pesquisa_checks();
    if (!is_array($r) || !is_string($r['brand'] ?? null) || !preg_match('/^[0-9a-f]{32}\z/', $r['brand'])) throw new InvalidArgumentException('brand');
    return [$r['brand'], ['tema' => $text($r['tema'] ?? null, 80), 'achados' => array_map($source, $list($r['achados'] ?? null, 0, 40)),
        'avisos' => array_map(fn ($x) => $text($x, 160), $list($r['avisos'] ?? null, 0, 6))]];
}

/** The PC delivers (all or none; the same delivery twice is one) and gets Bruno's answers so far. */
function painel_pesquisa_receive(mixed $pautas, mixed $report): array {
    if (!is_array($pautas) || !array_is_list($pautas) || count($pautas) > PAINEL_PESQUISA_MAX) throw new InvalidArgumentException('pautas');
    $clean = array_map('painel_pauta_clean', $pautas);
    $rep = $report === null ? null : painel_pesquisa_report_clean($report);
    $db = painel_pesquisa_db();
    if ($clean || $rep) {
        painel_task_tx(function (PDO $db) use ($clean, $rep) {
            $st = $db->prepare('INSERT INTO pautas (id, brand, dados, at) VALUES (?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET dados = excluded.dados WHERE brand = excluded.brand');
            foreach ($clean as [$id, $brand, $d]) $st->execute([$id, $brand, json_encode($d, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), painel_db_now()]);
            if ($rep) $db->prepare('INSERT INTO pesquisas (brand, dados, at) VALUES (?, ?, ?) ON CONFLICT(brand) DO UPDATE SET dados = excluded.dados, at = excluded.at')
                ->execute([$rep[0], json_encode($rep[1], JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), painel_db_now()]);
        });
    }
    return array_map(function ($r) {
        $d = json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR);
        return ['id' => $r['id'], 'brand' => $r['brand'], 'titulo' => $d['titulo'], 'voto' => (int) $r['voto'] === 1, 'motivo' => $r['motivo']];
    }, $db->query('SELECT * FROM pautas WHERE voto IS NOT NULL ORDER BY votou DESC LIMIT 200')->fetchAll(PDO::FETCH_ASSOC));
}

function painel_pautas_used(string $brand): array {
    painel_plano_db();
    $st = painel_db()->prepare("SELECT substr(origem, 7) FROM plano WHERE brand = ? AND origem LIKE 'pauta:%'");
    $st->execute([$brand]);
    return array_flip($st->fetchAll(PDO::FETCH_COLUMN));
}

function painel_pauta_public(array $r, array $used): array {
    $d = json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR);
    return ['id' => $r['id']] + $d + ['nota' => painel_pauta_nota($d), 'voto' => $r['voto'] === null ? null : (int) $r['voto'] === 1,
        'motivo' => $r['motivo'] === '' ? null : $r['motivo'], 'usada' => isset($used[$r['id']]), 'at' => $r['at']];
}

/** Pautas Bruno liked, for the "Ou comece por uma destas" list of a new piece. */
function painel_pautas_liked(): array {
    return array_map(function ($r) {
        $d = json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR);
        return ['brand' => $r['brand'], 'origem' => 'pauta:' . $r['id'], 'titulo' => $d['titulo'], 'nota' => painel_pauta_nota($d), 'link' => painel_pauta_link($d)];
    }, painel_pesquisa_db()->query('SELECT * FROM pautas WHERE voto = 1 ORDER BY votou DESC LIMIT 100')->fetchAll(PDO::FETCH_ASSOC));
}

function painel_pauta_link(array $d): ?string {
    foreach ($d['fontes'] as $f) if ($f['link'] !== null) return $f['link'];
    return null;
}

/** GET view=pesquisa&brand=…: no Notion here, so the page can ask again every few seconds while the PC works. */
function painel_pesquisa_view(string $brand): array {
    $db = painel_pesquisa_db();
    $one = function (string $sql) use ($db, $brand) { $st = $db->prepare($sql); $st->execute([$brand]); return $st; };
    $used = painel_pautas_used($brand);
    $pautas = array_map(fn ($r) => painel_pauta_public($r, $used), $one('SELECT * FROM pautas WHERE brand = ? ORDER BY at DESC, rowid LIMIT ' . PAINEL_PESQUISA_LIST)->fetchAll(PDO::FETCH_ASSOC));
    $rep = $one('SELECT * FROM pesquisas WHERE brand = ?')->fetch(PDO::FETCH_ASSOC);
    $theme = $one('SELECT * FROM pesquisa_temas WHERE brand = ?')->fetch(PDO::FETCH_ASSOC);
    painel_tasks_db();
    $t = $one("SELECT * FROM tarefas WHERE tipo = 'pesquisa' AND brand = ? ORDER BY criado DESC, rowid DESC LIMIT 1")->fetch(PDO::FETCH_ASSOC);
    return ['brand' => $brand, 'pautas' => $pautas, 'tema' => $theme['tema'] ?? null, 'semanal' => (int) ($theme['semanal'] ?? 0) === 1,
        'relatorio' => $rep ? json_decode($rep['dados'], true, 16, JSON_THROW_ON_ERROR) + ['at' => $rep['at']] : null, 'pcLigado' => painel_pc_on(),
        'busca' => $t ? ['id' => $t['id'], 'estado' => $t['estado'], 'tema' => json_decode($t['material'], true)[0] ?? '', 'passo' => (int) $t['passo'],
            'passos' => PAINEL_PESQUISA_PASSOS, 'erro' => $t['erro'] ?: null, 'resultado' => $t['resultado'] ?: null, 'at' => $t['at']] : null];
}

/** One open search per brand: a second tap gets the one already waiting. Call it inside painel_task_tx. */
function painel_pesquisa_queue(PDO $db, string $brand, string $tema): array {
    $st = $db->prepare("SELECT * FROM tarefas WHERE tipo = 'pesquisa' AND brand = ? AND estado IN ('fila', 'rodando') LIMIT 1");
    $st->execute([$brand]);
    if ($open = $st->fetch(PDO::FETCH_ASSOC)) return painel_task_public($open);
    return painel_task_insert($db, ['tipo' => 'pesquisa', 'titulo' => "Pesquisa: $tema", 'post' => '', 'brand' => $brand, 'material' => [$tema],
        'passos' => PAINEL_PESQUISA_PASSOS, 'esperado' => 'Pautas em Planejamento → Pesquisa.']);
}

/** POST pesquisa_buscar {brand, tema, semanal}. */
function painel_pesquisa_search(array $b, array $brandKeys): array {
    if (!in_array($b['brand'] ?? null, $brandKeys, true)) painel_error('nao_encontrado');
    if (!is_bool($b['semanal'] ?? null)) painel_error('parametro_invalido');
    $tema = painel_pesquisa_theme($b['tema'] ?? null);
    painel_pesquisa_db();
    return painel_task_tx(function (PDO $db) use ($b, $tema) {
        // this week counts as done: the first automatic one is next Monday
        painel_pesquisa_theme_save($db, $b['brand'], $tema, $b['semanal']);
        return painel_pesquisa_queue($db, $b['brand'], $tema);
    });
}

/** POST pesquisa_semanal {brand, semanal}: turn the Monday repeat on / off for the theme already chosen. */
function painel_pesquisa_repeat(array $b, array $brandKeys): bool {
    if (!in_array($b['brand'] ?? null, $brandKeys, true)) painel_error('nao_encontrado');
    if (!is_bool($b['semanal'] ?? null)) painel_error('parametro_invalido');
    $st = painel_pesquisa_db()->prepare('UPDATE pesquisa_temas SET semanal = ? WHERE brand = ?');
    $st->execute([(int) $b['semanal'], $b['brand']]);
    if ($st->rowCount() !== 1) painel_error('nao_encontrado');
    return $b['semanal'];
}

function painel_pesquisa_theme(mixed $tema): string {
    $tema = trim(preg_replace('/\s+/u', ' ', painel_valid_text($tema, 80)));
    if (mb_strlen($tema) < 3) painel_error('entrada_invalida', ['field' => 'text']);
    return $tema;
}

function painel_pesquisa_theme_save(PDO $db, string $brand, string $tema, bool $weekly): void {
    $db->prepare('INSERT INTO pesquisa_temas (brand, tema, semanal, semana) VALUES (?, ?, ?, ?)
        ON CONFLICT(brand) DO UPDATE SET tema = excluded.tema, semanal = excluded.semanal, semana = excluded.semana')
        ->execute([$brand, $tema, (int) $weekly, painel_monday_of(painel_today())]);
}

/** Cron job "pesquisa" and n8n's pesquisa_semanal: this week's searches, each brand once a week, whoever calls first. */
function painel_job_pesquisa(): array {
    $now = painel_now();
    $monday = painel_monday_of($now->format('Y-m-d'));
    if ($now->format('Y-m-d') === $monday && (int) $now->format('G') < PAINEL_PESQUISA_HOUR) return ['criadas' => 0];
    $due = painel_pesquisa_db()->prepare('SELECT brand, tema FROM pesquisa_temas WHERE semanal = 1 AND semana < ?');
    $due->execute([$monday]);
    if (!($rows = $due->fetchAll(PDO::FETCH_ASSOC))) return ['criadas' => 0];
    $n = painel_task_tx(function (PDO $db) use ($rows, $monday) {
        $n = 0;
        foreach ($rows as $r) {
            $u = $db->prepare('UPDATE pesquisa_temas SET semana = ? WHERE brand = ? AND semanal = 1 AND semana < ?');
            $u->execute([$monday, $r['brand'], $monday]);
            if ($u->rowCount() !== 1) continue;
            painel_pesquisa_queue($db, $r['brand'], $r['tema']);
            $n++;
        }
        return $n;
    });
    return ['criadas' => $n];
}

/** POST pauta_voto {id, voto: true | false | null, motivo?}. null = undo. Returns the pauta, or null for an unknown id. */
function painel_pauta_vote(mixed $id, mixed $voto, mixed $motivo): ?array {
    if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id) || ($voto !== null && !is_bool($voto))) painel_error('parametro_invalido');
    $motivo = $voto === null ? '' : (painel_valid_text($motivo, 200, false) ?? '');
    $db = painel_pesquisa_db();
    $db->prepare('UPDATE pautas SET voto = ?, motivo = ?, votou = ? WHERE id = ?')
        ->execute([$voto === null ? null : ($voto ? 1 : -1), $motivo, $voto === null ? '' : painel_db_now(), $id]);
    $st = $db->prepare('SELECT * FROM pautas WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch(PDO::FETCH_ASSOC);
    return $r ? painel_pauta_public($r, painel_pautas_used($r['brand'])) : null;
}
