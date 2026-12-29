<?php
// Step 6.9.2 Memes in Planejamento: Bruno asks for a search, the PC does it (tools/memes/rotina.py), the ideas come back here.
//   A search is a task of type "memes" in the Tarefas queue (lib/tarefas.php). It carries ONLY brand, theme and searchers from
//   a fixed list: never a command, a path or an address. The PC takes it with tasks.php {"action":"memes_claim"}.
//   Ideas live in the panel's own store (table "meme_ideias", data/painel.sqlite). They are Bruno's only: no client endpoint
//   reads them. Bruno's yes / no goes back to the PC with the next search, and weighs more than the numbers.
declare(strict_types=1);
require_once __DIR__ . '/pipeline.php';   // painel_db
require_once __DIR__ . '/tarefas.php';

/** motivo null = it works. The others stay in the list so Bruno sees what is missing. */
const PAINEL_MEME_BUSCADORES = [
    'yt-dlp' => ['nome' => 'YouTube', 'sobre' => 'Procura vídeos pelo tema', 'motivo' => null],
    'tiktok-pagina' => ['nome' => 'TikTok', 'sobre' => 'Vê os criadores que você gosta', 'motivo' => null],
    'instaloader' => ['nome' => 'Instaloader', 'sobre' => 'Instagram', 'motivo' => 'O Instagram não responde sem login'],
    'openoutlier' => ['nome' => 'OpenOutlier', 'sobre' => 'Vê os perfis do YouTube da marca', 'motivo' => null],
    'outlyr' => ['nome' => 'Outlyr', 'sobre' => 'YouTube', 'motivo' => 'Falta a chave gratuita do YouTube'],
];
/** How the references are put in order. The first one is the default and is not written in the task. */
const PAINEL_MEME_ORDENS = [
    'equilibrado' => ['nome' => 'Equilibrado', 'sobre' => 'Seu gosto, a piada e os números'],
    'mesma-regua' => ['nome' => 'Acima do normal', 'sobre' => 'Quanto passou do normal do perfil'],
    'top-recentes' => ['nome' => 'Só recentes', 'sobre' => 'Últimos 15 dias, os mais vistos'],
];
const PAINEL_MEME_TIPOS = ['atendimento', 'absurdo', 'trabalho', 'virada', 'discurso', 'medo', 'pessoa', 'lista', 'casal', 'oficio'];
const PAINEL_MEME_PASSOS = ['Procurar vídeos', 'Ouvir e entender as piadas', 'Escrever ideias novas'];
const PAINEL_MEME_MAX = 20;        // ideas per delivery
const PAINEL_MEME_LIST = 60;       // ideas shown per brand

function painel_memes_db(): PDO {
    $db = painel_db();
    $db->exec("CREATE TABLE IF NOT EXISTS meme_ideias (id TEXT PRIMARY KEY, brand TEXT NOT NULL, dados TEXT NOT NULL, voto INTEGER,
        motivo TEXT NOT NULL DEFAULT '', votou TEXT NOT NULL DEFAULT '', at TEXT NOT NULL, capa TEXT NOT NULL DEFAULT '')");
    if (!in_array('capa', array_column($db->query('PRAGMA table_info(meme_ideias)')->fetchAll(), 'name'), true)) {
        $db->exec("ALTER TABLE meme_ideias ADD COLUMN capa TEXT NOT NULL DEFAULT ''");
    }
    return $db;
}

/** The script as one note, the way it goes into the planned piece (max 500 there). Same text as nota() in tools/memes/nucleo.py. */
function painel_meme_nota(array $d): string {
    return implode("\n", [...$d['falas'], "Virada: {$d['virada']}", "{$d['segundos']} s. Precisa: {$d['precisa']}"]);
}

/** One idea from the PC, checked field by field. Throws InvalidArgumentException. @return array{0: string, 1: string, 2: array, 3: string} */
function painel_meme_clean(mixed $i): array {
    $bad = fn (string $f) => throw new InvalidArgumentException($f);
    if (!is_array($i)) $bad('ideia');
    $text = function (mixed $v, int $max) use ($bad): string {
        if (!is_string($v) || !mb_check_encoding($v, 'UTF-8')) $bad('texto');
        $v = trim(preg_replace('/[\s\x00-\x1F\x7F]+/u', ' ', $v) ?? '');
        return $v === '' || mb_strlen($v) > $max ? $bad('texto') : $v;
    };
    $list = fn (mixed $v, int $min, int $max) => is_array($v) && array_is_list($v) && count($v) >= $min && count($v) <= $max ? $v : $bad('lista');
    $count = fn (mixed $v) => $v === null || (is_int($v) && $v >= 0) ? $v : $bad('numero');
    if (!is_string($i['id'] ?? null) || !preg_match('/^[0-9a-f]{16}\z/', $i['id'])) $bad('id');
    if (!is_string($i['brand'] ?? null) || !preg_match('/^[0-9a-f]{32}\z/', $i['brand'])) $bad('brand');
    if (!in_array($i['tipo'] ?? null, PAINEL_MEME_TIPOS, true)) $bad('tipo');
    if (!is_string($i['buscador'] ?? null) || !isset(PAINEL_MEME_BUSCADORES[$i['buscador']])) $bad('buscador');
    if (!is_int($i['segundos'] ?? null) || $i['segundos'] < 5 || $i['segundos'] > 60) $bad('segundos');
    $refs = [];
    foreach ($list($i['refs'] ?? null, 1, 3) as $r) {
        if (!is_array($r) || !is_string($r['link'] ?? null)
            || !preg_match('~^https://www\.(tiktok\.com/@[A-Za-z0-9_.]+/video/\d{1,30}|youtube\.com/shorts/[A-Za-z0-9_-]{11})\z~', $r['link'])) $bad('link');
        $refs[] = ['link' => $r['link'], 'views' => $count($r['views'] ?? null), 'porque' => array_map(fn ($p) => $text($p, 80), $list($r['porque'] ?? null, 0, 4))];
    }
    $d = ['tipo' => $i['tipo'], 'gancho' => $text($i['gancho'] ?? null, 80), 'falas' => array_map(fn ($f) => $text($f, 240), $list($i['falas'] ?? null, 2, 12)),
        'virada' => $text($i['virada'] ?? null, 240), 'segundos' => $i['segundos'], 'precisa' => $text($i['precisa'] ?? null, 200), 'buscador' => $i['buscador'], 'refs' => $refs];
    if (mb_strlen(painel_meme_nota($d)) > 500) $bad('nota');
    $capa = $i['capa'] ?? '';   // the first reference's picture, a small JPEG
    if (!is_string($capa) || strlen($capa) > 40000 || ($capa !== '' && !str_starts_with((string) base64_decode($capa, true), "\xFF\xD8\xFF"))) $bad('capa');
    return [$i['id'], $i['brand'], $d, $capa];
}

/** GET view=meme_capa&id=…: the picture itself (Bruno's session). Never changes for one idea, so the phone keeps it. */
function painel_meme_capa(mixed $id): never {
    if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
    $st = painel_memes_db()->prepare("SELECT capa FROM meme_ideias WHERE id = ? AND capa != ''");
    $st->execute([$id]);
    $capa = $st->fetchColumn();
    if ($capa === false) painel_error('nao_encontrado');
    header('Content-Type: image/jpeg');
    header('X-Content-Type-Options: nosniff');
    header('Cache-Control: private, max-age=604800');
    echo base64_decode($capa);
    exit;
}

/** The PC delivers ideas (all or none; the same delivery twice is one) and gets every answer Bruno gave so far. */
function painel_memes_receive(mixed $ideias): array {
    if (!is_array($ideias) || !array_is_list($ideias) || count($ideias) > PAINEL_MEME_MAX) throw new InvalidArgumentException('ideias');
    $clean = array_map('painel_meme_clean', $ideias);
    $db = painel_memes_db();
    if ($clean) {
        painel_task_tx(function (PDO $db) use ($clean) {
            $st = $db->prepare("INSERT INTO meme_ideias (id, brand, dados, at, capa) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET dados = excluded.dados,
                capa = CASE excluded.capa WHEN '' THEN capa ELSE excluded.capa END WHERE brand = excluded.brand");
            foreach ($clean as [$id, $brand, $d, $capa]) $st->execute([$id, $brand, json_encode($d, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), painel_db_now(), $capa]);
        });
    }
    return array_map(fn ($r) => ['id' => $r['id'], 'voto' => (int) $r['voto'] === 1, 'motivo' => $r['motivo']],
        $db->query('SELECT id, voto, motivo FROM meme_ideias WHERE voto IS NOT NULL ORDER BY votou DESC LIMIT 500')->fetchAll(PDO::FETCH_ASSOC));
}

/** Idea ids of one brand that are already a piece of the plan. */
function painel_memes_used(string $brand): array {
    painel_plano_db();
    $st = painel_db()->prepare("SELECT substr(origem, 7) FROM plano WHERE brand = ? AND origem LIKE 'ideia:%'");
    $st->execute([$brand]);
    return array_flip($st->fetchAll(PDO::FETCH_COLUMN));
}

/** The searcher that found it is only told after Bruno's answer, so its name doesn't influence the answer. */
function painel_meme_public(array $r, array $used): array {
    $d = json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR);
    $voto = $r['voto'] === null ? null : (int) $r['voto'] === 1;
    return ['id' => $r['id'], 'tipo' => $d['tipo'], 'gancho' => $d['gancho'], 'falas' => $d['falas'], 'virada' => $d['virada'], 'segundos' => $d['segundos'],
        'precisa' => $d['precisa'], 'nota' => painel_meme_nota($d), 'refs' => $d['refs'], 'voto' => $voto, 'motivo' => $r['motivo'] === '' ? null : $r['motivo'],
        'buscador' => $voto === null ? null : $d['buscador'], 'usada' => isset($used[$r['id']]), 'capa' => $r['capa'] !== ''];
}

/** Ideas Bruno liked, for the "Ou comece por uma destas" list of a new piece. */
function painel_memes_liked(): array {
    return array_map(function ($r) {
        $d = json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR);
        return ['brand' => $r['brand'], 'origem' => 'ideia:' . $r['id'], 'titulo' => $d['gancho'], 'nota' => painel_meme_nota($d), 'link' => $d['refs'][0]['link']];
    }, painel_memes_db()->query('SELECT * FROM meme_ideias WHERE voto = 1 ORDER BY votou DESC LIMIT 100')->fetchAll(PDO::FETCH_ASSOC));
}

/** How often Bruno liked what each searcher brought, all brands together. Only judged ideas count, so it tells nothing about the others. */
function painel_memes_placar(): array {
    $n = [];
    foreach (painel_memes_db()->query('SELECT dados, voto FROM meme_ideias WHERE voto IS NOT NULL')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $b = json_decode($r['dados'], true, 16, JSON_THROW_ON_ERROR)['buscador'];
        $n[$b] ??= ['gostou' => 0, 'total' => 0];
        $n[$b]['total']++;
        if ((int) $r['voto'] === 1) $n[$b]['gostou']++;
    }
    $out = [];
    foreach (PAINEL_MEME_BUSCADORES as $id => $b) if (isset($n[$id])) $out[] = ['id' => $id, 'nome' => $b['nome']] + $n[$id];
    return $out;
}

/** GET view=memes&brand=…: no Notion here, so the page can ask again every few seconds while the PC works. */
function painel_memes_view(string $brand): array {
    $st = painel_memes_db()->prepare('SELECT * FROM meme_ideias WHERE brand = ? ORDER BY at DESC, rowid LIMIT ' . PAINEL_MEME_LIST);
    $st->execute([$brand]);
    $used = painel_memes_used($brand);
    $ideias = array_map(fn ($r) => painel_meme_public($r, $used), $st->fetchAll(PDO::FETCH_ASSOC));
    $st = painel_tasks_db()->prepare("SELECT * FROM tarefas WHERE tipo = 'memes' AND brand = ? ORDER BY criado DESC, rowid DESC LIMIT 1");
    $st->execute([$brand]);
    $t = $st->fetch(PDO::FETCH_ASSOC);
    $buscadores = [];
    foreach (PAINEL_MEME_BUSCADORES as $id => $b) $buscadores[] = ['id' => $id] + $b;
    $ordens = [];
    foreach (PAINEL_MEME_ORDENS as $id => $o) $ordens[] = ['id' => $id] + $o;
    return ['brand' => $brand, 'ideias' => $ideias, 'buscadores' => $buscadores, 'ordens' => $ordens, 'placar' => painel_memes_placar(), 'pcLigado' => painel_pc_on(),
        'busca' => $t ? ['id' => $t['id'], 'estado' => $t['estado'], 'tema' => json_decode($t['material'], true)[0] ?? '', 'passo' => (int) $t['passo'],
            'passos' => PAINEL_MEME_PASSOS, 'erro' => $t['erro'] ?: null, 'resultado' => $t['resultado'] ?: null, 'at' => $t['at']] : null];
}

/** POST memes_buscar {brand, tema, buscadores, ordem?}. One open search per brand: a second tap gets the one already waiting. */
function painel_memes_search(array $b, array $brandKeys): array {
    if (!in_array($b['brand'] ?? null, $brandKeys, true)) painel_error('nao_encontrado');
    $list = $b['buscadores'] ?? null;
    if (!is_array($list) || !array_is_list($list) || !$list || count($list) > count(PAINEL_MEME_BUSCADORES)) painel_error('parametro_invalido');
    foreach ($list as $x) if (!is_string($x) || !isset(PAINEL_MEME_BUSCADORES[$x]) || PAINEL_MEME_BUSCADORES[$x]['motivo'] !== null) painel_error('parametro_invalido');
    $ordem = $b['ordem'] ?? 'equilibrado';
    if (!is_string($ordem) || !isset(PAINEL_MEME_ORDENS[$ordem])) painel_error('parametro_invalido');
    $extra = $ordem === 'equilibrado' ? [] : ["ordem:$ordem"];
    $tema = trim(preg_replace('/\s+/u', ' ', painel_valid_text($b['tema'] ?? null, 80)));
    if (mb_strlen($tema) < 3) painel_error('entrada_invalida', ['field' => 'text']);
    return painel_task_tx(function (PDO $db) use ($b, $tema, $list, $extra) {
        $st = $db->prepare("SELECT * FROM tarefas WHERE tipo = 'memes' AND brand = ? AND estado IN ('fila', 'rodando') LIMIT 1");
        $st->execute([$b['brand']]);
        if ($open = $st->fetch(PDO::FETCH_ASSOC)) return painel_task_public($open);
        return painel_task_insert($db, ['tipo' => 'memes', 'titulo' => "Buscar memes: $tema", 'post' => '', 'brand' => $b['brand'],
            'material' => [$tema, ...array_values(array_unique($list)), ...$extra], 'passos' => PAINEL_MEME_PASSOS, 'esperado' => 'Ideias em Planejamento → Memes.']);
    });
}

/** POST meme_voto {id, voto: true | false | null, motivo?}. null = undo. Returns the idea, or null for an unknown id. */
function painel_meme_vote(mixed $id, mixed $voto, mixed $motivo): ?array {
    if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id) || ($voto !== null && !is_bool($voto))) painel_error('parametro_invalido');
    $motivo = $voto === null ? '' : (painel_valid_text($motivo, 200, false) ?? '');
    $db = painel_memes_db();
    $db->prepare('UPDATE meme_ideias SET voto = ?, motivo = ?, votou = ? WHERE id = ?')
        ->execute([$voto === null ? null : ($voto ? 1 : -1), $motivo, $voto === null ? '' : painel_db_now(), $id]);
    $st = $db->prepare('SELECT * FROM meme_ideias WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch(PDO::FETCH_ASSOC);
    return $r ? painel_meme_public($r, painel_memes_used($r['brand'])) : null;
}
