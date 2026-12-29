<?php
// Step 6.9.9 "Meus fluxos": the flows Bruno builds in the Fluxograma page. One flow = Quando (one start) + a list of pieces.
//   Pieces come from the fixed list below and nothing else: the web sends a piece's name and at most one short text, never a
//   command, a path or an address. No piece publishes, approves, writes to Notion or talks to a client.
//   A "se_…" piece that answers no stops the flow there. The cron job "receitas" runs them; "Rodar agora" runs one by hand.
//   Each run is claimed first (UNIQUE receita + chave), so the same hour, event or tap never runs twice.
declare(strict_types=1);
require_once __DIR__ . '/plano.php';
require_once __DIR__ . '/fluxos.php';
require_once __DIR__ . '/admin.php';
require_once __DIR__ . '/webpush.php';
require_once __DIR__ . '/write.php';

/** Start => the events that set it off (lib/fluxos.php). "hora" and "mao" have none. "bloqueado" = a change asked for with "não pode seguir". */
const PAINEL_RECEITA_QUANDO = ['hora' => [], 'ajuste' => ['ajuste', 'bloqueado'], 'aprovar' => ['aprovar'], 'sugestao' => ['sugestao'],
    'gravacao' => ['pedido_gravacao', 'remarcacao'], 'mao' => []];
/** Piece => longest text it takes (0 = none). */
const PAINEL_RECEITA_PECAS = ['se_pc' => 0, 'se_livre' => 0, 'se_falta' => 0, 'memes' => 80, 'pesquisa' => 80, 'plano' => 0, 'tarefa' => 120, 'avisar' => 120, 'resumo' => 0];
const PAINEL_RECEITA_MAX = 30;         // flows in all
const PAINEL_RECEITA_PASSOS = 8;       // pieces in one flow
const PAINEL_RECEITA_POR_DIA = 20;     // automatic runs of one flow per day
const PAINEL_RECEITA_ATRASO = 10800;   // s: an hour missed by more than this (server stopped) waits for the next one
const PAINEL_RECEITA_GUARDA = 50;      // runs kept per flow

function painel_receitas_db(): PDO {
    $db = painel_db();
    $db->exec("CREATE TABLE IF NOT EXISTS receitas (id TEXT PRIMARY KEY, brand TEXT NOT NULL, nome TEXT NOT NULL, ligado INTEGER NOT NULL DEFAULT 0,
        quando TEXT NOT NULL, passos TEXT NOT NULL, desde INTEGER NOT NULL DEFAULT 0, marco INTEGER NOT NULL DEFAULT 0, criado TEXT NOT NULL, at TEXT NOT NULL)");
    $db->exec("CREATE TABLE IF NOT EXISTS receitas_vezes (n INTEGER PRIMARY KEY AUTOINCREMENT, receita TEXT NOT NULL, chave TEXT NOT NULL, mao INTEGER NOT NULL,
        estado TEXT NOT NULL, passos TEXT NOT NULL DEFAULT '[]', ts INTEGER NOT NULL, at TEXT NOT NULL, UNIQUE (receita, chave))");
    return $db;
}

/** Active brand key => its client row. */
function painel_receitas_marcas(): array {
    $out = [];
    foreach (painel_clients()['data'] as $c) {
        if ($c['token'] === '' || $c['conta'] !== null || !$c['active']) continue;
        foreach (painel_account_brands($c) as $b) $out[$b['id']] = $b;
    }
    return $out;
}

function painel_receita_row(mixed $id): ?array {
    if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
    $st = painel_receitas_db()->prepare('SELECT * FROM receitas WHERE id = ?');
    $st->execute([$id]);
    return $st->fetch(PDO::FETCH_ASSOC) ?: null;
}

/** The next time a flow with an hour runs. null = it has none, or it is off. */
function painel_receita_proxima(array $r): ?string {
    $q = json_decode($r['quando'], true);
    if ($q['tipo'] !== 'hora' || (int) $r['ligado'] !== 1) return null;
    $now = painel_now();
    for ($i = 0; $i <= 7; $i++) {
        $d = new DateTimeImmutable($now->modify("+$i days")->format('Y-m-d') . ' ' . $q['hora'], new DateTimeZone(PAINEL_TZ));
        if ($d > $now && in_array((int) $d->format('N'), $q['dias'], true)) return $d->format('Y-m-d\TH:i:sP');
    }
    return null;
}

function painel_receita_public(array $r): array {
    $st = painel_receitas_db()->prepare('SELECT * FROM receitas_vezes WHERE receita = ? ORDER BY n DESC LIMIT 3');
    $st->execute([$r['id']]);
    $vezes = array_map(fn ($v) => ['at' => $v['at'], 'mao' => (int) $v['mao'] === 1,
        'estado' => $v['estado'] === 'rodando' && painel_task_ts() - (int) $v['ts'] > 300 ? 'erro' : $v['estado'],   // cut in the middle
        'passos' => json_decode($v['passos'], true) ?: []], $st->fetchAll(PDO::FETCH_ASSOC));
    return ['id' => $r['id'], 'brand' => $r['brand'], 'nome' => $r['nome'], 'ligado' => (int) $r['ligado'] === 1, 'quando' => json_decode($r['quando'], true),
        'passos' => json_decode($r['passos'], true), 'proxima' => painel_receita_proxima($r), 'vezes' => $vezes];
}

/** GET view=receitas. A flow of a brand that is no longer active is left out (and never runs). */
function painel_receitas_view(array $brands): array {
    $keys = array_column($brands, 'key');
    $rows = array_filter(painel_receitas_db()->query('SELECT * FROM receitas ORDER BY criado, rowid')->fetchAll(PDO::FETCH_ASSOC), fn ($r) => in_array($r['brand'], $keys, true));
    return ['receitas' => array_values(array_map('painel_receita_public', $rows)), 'marcas' => $brands,
        'celular' => painel_vapid() !== null && painel_push_subs(PAINEL_ADMIN_ID) !== []];
}

function painel_receita_quando(mixed $q): array {
    $tipo = is_array($q) ? ($q['tipo'] ?? null) : null;
    if (!is_string($tipo) || !isset(PAINEL_RECEITA_QUANDO[$tipo])) painel_error('parametro_invalido');
    if ($tipo !== 'hora') return ['tipo' => $tipo, 'dias' => [], 'hora' => null];
    $dias = $q['dias'] ?? null;
    if (!is_array($dias) || !array_is_list($dias) || !$dias || count($dias) > 7) painel_error('entrada_invalida', ['field' => 'date']);
    foreach ($dias as $d) if (!is_int($d) || $d < 1 || $d > 7) painel_error('entrada_invalida', ['field' => 'date']);
    if (!is_string($q['hora'] ?? null) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d\z/', $q['hora'])) painel_error('entrada_invalida', ['field' => 'time']);
    $dias = array_values(array_unique($dias));
    sort($dias);
    return ['tipo' => 'hora', 'dias' => $dias, 'hora' => $q['hora']];
}

function painel_receita_passos(mixed $list): array {
    if (!is_array($list) || !array_is_list($list) || !$list || count($list) > PAINEL_RECEITA_PASSOS) painel_error('parametro_invalido');
    $out = [];
    $does = false;
    foreach ($list as $p) {
        $peca = is_array($p) ? ($p['peca'] ?? null) : null;
        if (!is_string($peca) || !isset(PAINEL_RECEITA_PECAS[$peca])) painel_error('parametro_invalido');
        $max = PAINEL_RECEITA_PECAS[$peca];
        $texto = $max ? trim(preg_replace('/\s+/u', ' ', painel_valid_text($p['texto'] ?? null, $max))) : null;
        if ($max && mb_strlen($texto) < 3) painel_error('entrada_invalida', ['field' => 'text']);
        $does = $does || !str_starts_with($peca, 'se_');
        $out[] = ['peca' => $peca, 'texto' => $texto];
    }
    if (!$does) painel_error('parametro_invalido');   // only questions: it would never do anything
    return $out;
}

/** POST receita {id, brand, nome, ligado, quando, passos}. The app makes the id: the same save sent twice is one flow. */
function painel_receita_save(array $b, array $brandKeys): array {
    $old = painel_receita_row($b['id'] ?? null);
    if (!in_array($b['brand'] ?? null, $brandKeys, true)) painel_error('nao_encontrado');
    if (!is_bool($b['ligado'] ?? null)) painel_error('parametro_invalido');
    $nome = trim(preg_replace('/\s+/u', ' ', painel_valid_text($b['nome'] ?? null, 60)));
    $quando = json_encode(painel_receita_quando($b['quando'] ?? null));
    $passos = json_encode(painel_receita_passos($b['passos'] ?? null), JSON_UNESCAPED_UNICODE);
    $db = painel_receitas_db();
    if ($old === null && (int) $db->query('SELECT COUNT(*) FROM receitas')->fetchColumn() >= PAINEL_RECEITA_MAX) painel_error('limite_acoes');
    // it starts counting from now: neither an hour already gone nor an old event sets it off
    $fresh = $old === null || (int) $old['ligado'] !== 1 || $old['quando'] !== $quando || $old['brand'] !== $b['brand'];
    $db->prepare('INSERT INTO receitas (id, brand, nome, ligado, quando, passos, desde, marco, criado, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET brand = excluded.brand, nome = excluded.nome, ligado = excluded.ligado, quando = excluded.quando, passos = excluded.passos,
            desde = excluded.desde, marco = excluded.marco, at = excluded.at')
        ->execute([$b['id'], $b['brand'], $nome, (int) $b['ligado'], $quando, $passos, $fresh ? painel_task_ts() : (int) $old['desde'],
            $fresh ? painel_receita_marco() : (int) $old['marco'], $old['criado'] ?? painel_db_now(), painel_db_now()]);
    return painel_receita_public(painel_receita_row($b['id']));
}

function painel_receita_marco(): int {
    return (int) painel_eventos_db()->query('SELECT COALESCE(MAX(n), 0) FROM eventos_saida')->fetchColumn();
}

/** POST receita_ligar {id, on}. */
function painel_receita_on(mixed $id, mixed $on): array {
    if (!is_bool($on)) painel_error('parametro_invalido');
    $r = painel_receita_row($id) ?? painel_error('nao_encontrado');
    if ((int) $r['ligado'] !== (int) $on) {
        painel_receitas_db()->prepare('UPDATE receitas SET ligado = ?, desde = ?, marco = ?, at = ? WHERE id = ?')
            ->execute([(int) $on, painel_task_ts(), painel_receita_marco(), painel_db_now(), $id]);
    }
    return painel_receita_public(painel_receita_row($id));
}

/** POST receita_apagar {id}: the flow and its history. What it already created stays. */
function painel_receita_delete(mixed $id): void {
    painel_receita_row($id);
    $db = painel_receitas_db();
    $db->prepare('DELETE FROM receitas_vezes WHERE receita = ?')->execute([$id]);
    $db->prepare('DELETE FROM receitas WHERE id = ?')->execute([$id]);
}

/** POST receita_rodar {id, vez}: vez = the tap's own key. It runs even when switched off. */
function painel_receita_now(array $b, array $brandKeys): array {
    if (!is_string($b['vez'] ?? null) || !preg_match('/^[0-9a-f]{16}\z/', $b['vez'])) painel_error('parametro_invalido');
    $r = painel_receita_row($b['id'] ?? null);
    if ($r === null || !in_array($r['brand'], $brandKeys, true)) painel_error('nao_encontrado');
    painel_receita_run($r, "mao:{$b['vez']}", painel_receitas_marcas()[$r['brand']], true);
    return painel_receita_public($r);
}

/** The formats the brand still misses in a week, drafts and Notion posts counted. */
function painel_receita_falta(array $client, string $semana): array {
    $st = painel_plano_db()->prepare("SELECT formato FROM plano WHERE brand = ? AND semana = ? AND post = ''");
    $st->execute([$client['id'], $semana]);
    $have = array_flip($st->fetchAll(PDO::FETCH_COLUMN));
    $formats = array_column(painel_plano_formats($client), 'format', 'id');
    $sent = painel_plano_sent();
    foreach (painel_posts($client)['data'] as $p) {
        if ($p['date'] === null || painel_monday_of(substr($p['date'], 0, 10)) !== $semana) continue;
        $f = isset($formats[$p['id']]) ? painel_plano_format(['format' => $formats[$p['id']]] + $p) : $sent[$p['id']] ?? painel_plano_format($p);
        if ($f) $have[$f] = 1;
    }
    return array_values(array_diff(array_keys(PAINEL_PLANO_FORMATOS), array_keys($have)));
}

/** Liked ideas not in the plan yet → private drafts in next week's empty slots. Each format takes only what was written for it. */
function painel_receita_plano(array $client, string $chave): array {
    $semana = painel_add_days(painel_monday_of(painel_today()), 7);
    $falta = painel_receita_falta($client, $semana);
    if (!$falta) return [true, 'A próxima semana já está completa.'];
    $brand = $client['id'];
    $used = [painel_memes_used($brand), painel_pautas_used($brand)];
    $pautas = array_column(painel_pesquisa_view($brand)['pautas'], 'formato', 'id');
    $ideas = [];
    foreach ([[painel_memes_liked(), 0], [painel_pautas_liked(), 1]] as [$list, $k]) {
        foreach ($list as $i) {
            $id = substr($i['origem'], 6);
            if ($i['brand'] !== $brand || isset($used[$k][$id])) continue;
            $f = $k === 0 ? 'meme' : ($pautas[$id] ?? null);
            if ($f !== null) $ideas[$f] ??= $i;
        }
    }
    $n = 0;
    foreach ($falta as $f) {
        if (!isset($ideas[$f])) continue;
        $i = $ideas[$f];
        painel_plano_save(['id' => substr(hash('sha256', "$chave|$f"), 0, 16), 'brand' => $brand, 'formato' => $f, 'semana' => $semana, 'ideia' => mb_substr($i['titulo'], 0, 120),
            'nota' => mb_substr($i['nota'], 0, 500), 'link' => $i['link'], 'origem' => $i['origem']], [$brand]);
        $n++;
    }
    if (!$n) return [false, 'Não há ideia com Gostei livre para as vagas.'];
    return [true, $n === 1 ? '1 rascunho na próxima semana.' : "$n rascunhos na próxima semana."];
}

function painel_receita_push(string $title, string $body, string $url): array {
    if (painel_vapid() === null || !painel_push_subs(PAINEL_ADMIN_ID)) return [false, 'Nenhum celular com avisos ligados.'];
    $r = painel_push_to_login(PAINEL_ADMIN_ID, ['title' => $title, 'body' => $body, 'url' => $url, 'tag' => null]);
    return $r['sent'] ? [true, 'Aviso enviado.'] : [false, 'O aviso não chegou ao celular.'];
}

/** One piece. @return array{0: bool, 1: string} went on, and what happened */
function painel_receita_peca(array $p, array $client, string $chave, string $post): array {
    $brand = $client['id'];
    $open = function (string $table) use ($brand): int {
        $st = painel_db()->prepare("SELECT COUNT(*) FROM $table WHERE brand = ? AND voto IS NULL");
        $st->execute([$brand]);
        return (int) $st->fetchColumn();
    };
    $plan = "/painel/admin/planejamento?marca=$brand";
    switch ($p['peca']) {
        case 'se_pc':
            return painel_pc_on() ? [true, 'Computador ligado.'] : [false, 'O computador está desligado.'];
        case 'se_livre':
        case 'resumo':
            painel_memes_db();
            painel_pesquisa_db();
            $n = $open('meme_ideias') + $open('pautas');
            $ideas = $n === 1 ? '1 ideia espera você' : "$n ideias esperam você";
            if ($p['peca'] === 'se_livre') return $n ? [false, "$ideas."] : [true, 'Nenhuma ideia esperando.'];
            $falta = count(painel_receita_falta($client, painel_add_days(painel_monday_of(painel_today()), 7)));
            return painel_receita_push("Resumo: {$client['name']}", ($n ? $ideas : 'Nenhuma ideia esperando') . '. '
                . ($falta ? ($falta === 1 ? 'Falta 1 peça' : "Faltam $falta peças") . ' na próxima semana.' : 'Próxima semana completa.'), $plan);
        case 'se_falta':
            $n = count(painel_receita_falta($client, painel_add_days(painel_monday_of(painel_today()), 7)));
            return $n ? [true, $n === 1 ? 'Falta 1 peça na próxima semana.' : "Faltam $n peças na próxima semana."] : [false, 'A próxima semana já está completa.'];
        case 'memes':
            $on = array_keys(array_filter(PAINEL_MEME_BUSCADORES, fn ($x) => $x['motivo'] === null));
            painel_memes_search(['brand' => $brand, 'tema' => $p['texto'], 'buscadores' => $on], [$brand]);
            return [true, 'Busca de memes na fila.'];
        case 'pesquisa':
            painel_pesquisa_db();
            painel_task_tx(fn (PDO $db) => painel_pesquisa_queue($db, $brand, $p['texto']));
            return [true, 'Pesquisa na fila.'];
        case 'plano':
            return painel_receita_plano($client, $chave);
        case 'tarefa':
            painel_task_create(['tipo' => 'outro', 'manual' => true, 'title' => $p['texto'], 'brand' => $brand, 'post' => $post, 'passos' => [$p['texto']]]);
            return [true, 'Tarefa criada.'];
        case 'avisar':
            return painel_receita_push($client['name'], $p['texto'], $post !== '' ? "/painel/admin/item/$post" : $plan);
    }
    throw new LogicException($p['peca']);
}

/** Claims the run, then does the pieces in order. false = this hour / event / tap had already run. */
function painel_receita_run(array $r, string $chave, array $client, bool $mao, string $post = ''): bool {
    $db = painel_receitas_db();
    $st = $db->prepare("INSERT OR IGNORE INTO receitas_vezes (receita, chave, mao, estado, ts, at) VALUES (?, ?, ?, 'rodando', ?, ?)");
    $st->execute([$r['id'], $chave, (int) $mao, painel_task_ts(), painel_db_now()]);
    if ($st->rowCount() !== 1) return false;
    $done = [];
    $estado = 'feito';
    foreach (json_decode($r['passos'], true) as $p) {
        $se = str_starts_with($p['peca'], 'se_');
        $broke = false;
        try {
            [$ok, $texto] = painel_receita_peca($p, $client, "{$r['id']}|$chave", $post);
        } catch (Throwable $e) {
            painel_log('warn', "receita {$r['id']} {$p['peca']}: " . get_class($e) . ': ' . $e->getMessage());
            [$ok, $texto] = [false, 'Não deu certo agora.'];
            $broke = true;
        }
        $done[] = ['peca' => $p['peca'], 'ok' => $ok, 'texto' => $texto];
        if ($ok) continue;
        if ($se) {   // the answer was no, or nobody knows: it ends here, what the question guards never runs
            $estado = $broke ? 'erro' : ($estado === 'feito' ? 'parou' : $estado);
            break;
        }
        $estado = 'erro';   // one piece that failed doesn't hold back the others
    }
    $db->prepare('UPDATE receitas_vezes SET estado = ?, passos = ? WHERE receita = ? AND chave = ?')->execute([$estado, json_encode($done, JSON_UNESCAPED_UNICODE), $r['id'], $chave]);
    $db->prepare('DELETE FROM receitas_vezes WHERE receita = ? AND n NOT IN (SELECT n FROM receitas_vezes WHERE receita = ? ORDER BY n DESC LIMIT ' . PAINEL_RECEITA_GUARDA . ')')->execute([$r['id'], $r['id']]);
    return true;
}

/** Brand and, when it is a post, the post of an event's item. null = no active brand has it. */
function painel_receita_item(string $item, array $marcas): ?array {
    foreach ($marcas as $key => $c) {
        if (in_array($item, array_column(painel_posts($c)['data'], 'id'), true)) return [(string) $key, $item];
        if (in_array($item, array_column(painel_recordings($c)['data'], 'id'), true) || in_array($item, array_column(painel_suggestions($c)['data'], 'id'), true)) return [(string) $key, ''];
    }
    return null;
}

/** Cron job "receitas", every minute. Counts only. */
function painel_job_receitas(): array {
    $db = painel_receitas_db();
    $rows = $db->query('SELECT * FROM receitas WHERE ligado = 1 ORDER BY criado')->fetchAll(PDO::FETCH_ASSOC);
    $n = 0;
    if (!$rows) return ['rodaram' => 0];
    $marcas = painel_receitas_marcas();
    $now = painel_now();
    $today = $now->setTime(0, 0)->getTimestamp();
    $auto = $db->prepare('SELECT COUNT(*) FROM receitas_vezes WHERE receita = ? AND mao = 0 AND ts >= ?');
    $full = function (string $id) use ($auto, $today): bool {
        $auto->execute([$id, $today]);
        return (int) $auto->fetchColumn() >= PAINEL_RECEITA_POR_DIA;
    };
    foreach ($rows as $r) {
        if (!isset($marcas[$r['brand']])) continue;
        if (painel_job_time_left() < 5) break;   // the rest goes in the next minute
        $q = json_decode($r['quando'], true);
        if ($q['tipo'] === 'hora') {
            $at = new DateTimeImmutable($now->format('Y-m-d') . ' ' . $q['hora'], new DateTimeZone(PAINEL_TZ));
            $late = $now->getTimestamp() - $at->getTimestamp();
            if (!in_array((int) $now->format('N'), $q['dias'], true) || $late < 0 || $late > PAINEL_RECEITA_ATRASO || $at->getTimestamp() < (int) $r['desde']) continue;
            if (painel_receita_run($r, 'hora:' . $at->format('Y-m-d\TH:i'), $marcas[$r['brand']], false)) $n++;
            continue;
        }
        $kinds = PAINEL_RECEITA_QUANDO[$q['tipo']];
        if (!$kinds) continue;
        foreach (painel_eventos_after((int) $r['marco']) as $e) {
            if (painel_job_time_left() < 5) break;
            if (in_array($e['tipo'], $kinds, true)) {
                $it = painel_receita_item($e['item'], $marcas);   // Notion down → this job fails here and the event waits for the next minute
                if ($it !== null && $it[0] === $r['brand'] && !$full($r['id']) && painel_receita_run($r, "evento:{$e['n']}", $marcas[$r['brand']], false, $it[1])) $n++;
            }
            $db->prepare('UPDATE receitas SET marco = ? WHERE id = ? AND marco < ?')->execute([$e['n'], $r['id'], $e['n']]);
        }
    }
    return ['rodaram' => $n];
}
