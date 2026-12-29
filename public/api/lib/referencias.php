<?php
// Step 6.9.2 in Planejamento, the panel's own store only (never Notion, never a client's screen):
//   guardados (6.9.2.7.4)  a link Bruno found alone, with its brand and a short note. It waits in Planejamento, is offered as an
//                          idea for a week (origem "link:<id>"), and stays listed as "no plano" once it became a draft.
//   perfis (6.9.2.2)       the profiles the PC reads ahead every day, per brand: paste a link, pause, remove.
declare(strict_types=1);
require_once __DIR__ . '/pipeline.php';   // painel_db

const PAINEL_GUARDADOS_MAX = 200;   // per brand
const PAINEL_PERFIS_MAX = 20;       // per brand: the PC reads a few per run

function painel_ref_db(): PDO {
    $db = painel_db();
    $db->exec("CREATE TABLE IF NOT EXISTS guardados (id TEXT PRIMARY KEY, brand TEXT NOT NULL, link TEXT NOT NULL, nota TEXT NOT NULL DEFAULT '',
        at TEXT NOT NULL, UNIQUE (brand, link))");
    $db->exec("CREATE TABLE IF NOT EXISTS perfis (id TEXT PRIMARY KEY, brand TEXT NOT NULL, rede TEXT NOT NULL, nome TEXT NOT NULL, ativo INTEGER NOT NULL DEFAULT 1,
        lido TEXT NOT NULL DEFAULT '', videos INTEGER, erro TEXT NOT NULL DEFAULT '', at TEXT NOT NULL, UNIQUE (brand, rede, nome))");
    return $db;
}

/** instagram | tiktok | youtube | pinterest | drive | outro */
function painel_ref_rede(string $link): string {
    $host = strtolower((string) parse_url($link, PHP_URL_HOST));
    foreach (['instagram.com' => 'instagram', 'tiktok.com' => 'tiktok', 'youtube.com' => 'youtube', 'youtu.be' => 'youtube', 'pinterest' => 'pinterest', 'pin.it' => 'pinterest', 'google.com' => 'drive'] as $h => $rede) {
        if (str_contains($host, $h)) return $rede;
    }
    return 'outro';
}

/** The same video pasted twice is one link: tracking parts (?igsh=…, ?si=…) go away; YouTube keeps only v=. */
function painel_ref_link(string $link): string {
    $u = parse_url($link);
    parse_str($u['query'] ?? '', $q);
    $keep = painel_ref_rede($link) === 'youtube' && is_string($q['v'] ?? null) ? '?v=' . rawurlencode($q['v']) : '';
    if (painel_ref_rede($link) === 'drive') $keep = isset($u['query']) ? '?' . $u['query'] : '';   // resourcekey matters there
    return 'https://' . strtolower($u['host']) . rtrim($u['path'] ?? '', '/') . $keep;
}

/** POST guardar {brand, link, nota?}: the same link again only changes the note. brand null = for every brand (the Ideias page, 6.9.2.9). */
function painel_guardar(array $b, array $brandKeys): array {
    if (array_key_exists('brand', $b) && $b['brand'] === null) $b['brand'] = '';
    elseif (!in_array($b['brand'] ?? null, $brandKeys, true)) painel_error('nao_encontrado');
    $link = painel_ref_link(painel_valid_link($b['link'] ?? null));
    $nota = painel_valid_text($b['nota'] ?? null, 300, false) ?? '';
    $db = painel_ref_db();
    $st = $db->prepare('SELECT COUNT(*) FROM guardados WHERE brand = ?');
    $st->execute([$b['brand']]);
    if ((int) $st->fetchColumn() >= PAINEL_GUARDADOS_MAX) painel_json(409, ['error' => 'conflito', 'message' => 'Já são ' . PAINEL_GUARDADOS_MAX . ' links guardados nesta marca. Apague alguns.']);
    $db->prepare('INSERT INTO guardados (id, brand, link, nota, at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(brand, link) DO UPDATE SET nota = excluded.nota')->execute([bin2hex(random_bytes(8)), $b['brand'], $link, $nota, painel_db_now()]);
    $st = $db->prepare('SELECT * FROM guardados WHERE brand = ? AND link = ?');
    $st->execute([$b['brand'], $link]);
    return painel_guardado_public($st->fetch(PDO::FETCH_ASSOC), []);
}

/** $used = ["<brand>|link:<id>" => …] */
function painel_guardado_public(array $r, array $used): array {
    return ['id' => $r['id'], 'brand' => $r['brand'] === '' ? null : $r['brand'], 'link' => $r['link'], 'rede' => painel_ref_rede($r['link']), 'nota' => $r['nota'] === '' ? null : $r['nota'],
        'at' => $r['at'], 'usada' => isset($used["{$r['brand']}|link:{$r['id']}"])];
}

function painel_guardados(array $brandKeys, array $used): array {
    $rows = painel_ref_db()->query('SELECT * FROM guardados ORDER BY at DESC, rowid DESC')->fetchAll(PDO::FETCH_ASSOC);
    return array_values(array_map(fn ($r) => painel_guardado_public($r, $used), array_filter($rows, fn ($r) => in_array($r['brand'], $brandKeys, true))));
}

/** What a saved link is called in a list: Bruno's note, or where it is from. */
function painel_guardado_titulo(array $g): string {
    $rede = ['instagram' => 'Instagram', 'tiktok' => 'TikTok', 'youtube' => 'YouTube', 'pinterest' => 'Pinterest', 'drive' => 'Drive', 'outro' => 'link'][$g['rede']];
    return $g['nota'] !== null ? mb_substr(preg_replace('/\s+/u', ' ', $g['nota']), 0, 120) : "Referência do $rede";
}

/** [rede, nome] from a pasted profile link, or null (a video, another site, a page that is no profile). */
function painel_perfil_parse(string $link): ?array {
    $u = parse_url(trim($link));
    $host = preg_replace('/^(www|m)\./', '', strtolower($u['host'] ?? ''));
    $path = rawurldecode(rtrim($u['path'] ?? '', '/'));
    if ($host === 'youtube.com' && preg_match('~^/(@[\w.\-]{3,30}|channel/UC[\w-]{22})(/(shorts|videos|featured))?\z~u', $path, $m)) return ['youtube', str_starts_with($m[1], '@') ? mb_strtolower($m[1]) : $m[1]];
    if ($host === 'tiktok.com' && preg_match('~^/@([A-Za-z0-9_.]{2,24})\z~', $path, $m)) return ['tiktok', strtolower($m[1])];
    if ($host === 'instagram.com' && preg_match('~^/([A-Za-z0-9_.]{1,30})(/reels)?\z~', $path, $m)
        && !in_array(strtolower($m[1]), ['p', 'reel', 'reels', 'tv', 'stories', 'explore', 'accounts', 'direct'], true)) return ['instagram', strtolower($m[1])];
    return null;
}

function painel_perfil_link(array $r): string {
    return match ($r['rede']) {
        'youtube' => 'https://www.youtube.com/' . $r['nome'],
        'tiktok' => 'https://www.tiktok.com/@' . $r['nome'],
        default => 'https://www.instagram.com/' . $r['nome'] . '/',
    };
}

function painel_perfil_public(array $r): array {
    return ['id' => $r['id'], 'brand' => $r['brand'], 'rede' => $r['rede'], 'nome' => $r['nome'], 'link' => painel_perfil_link($r), 'ativo' => (int) $r['ativo'] === 1,
        'lido' => $r['lido'] === '' ? null : $r['lido'], 'videos' => $r['videos'] === null ? null : (int) $r['videos'], 'erro' => $r['erro'] === '' ? null : $r['erro']];
}

function painel_perfis(array $brandKeys): array {
    $rows = painel_ref_db()->query('SELECT * FROM perfis ORDER BY rede, nome')->fetchAll(PDO::FETCH_ASSOC);
    return array_values(array_map('painel_perfil_public', array_filter($rows, fn ($r) => in_array($r['brand'], $brandKeys, true))));
}

/** POST perfil {brand, link}: adds it (again = the one already there, switched on). */
function painel_perfil_add(array $b, array $brandKeys): array {
    if (!in_array($b['brand'] ?? null, $brandKeys, true)) painel_error('nao_encontrado');
    $p = painel_perfil_parse(painel_valid_link($b['link'] ?? null));
    if ($p === null) painel_error('entrada_invalida', ['field' => 'link']);
    $db = painel_ref_db();
    $st = $db->prepare('SELECT COUNT(*) FROM perfis WHERE brand = ? AND NOT (rede = ? AND nome = ?)');
    $st->execute([$b['brand'], ...$p]);
    if ((int) $st->fetchColumn() >= PAINEL_PERFIS_MAX) painel_json(409, ['error' => 'conflito', 'message' => 'O limite é de ' . PAINEL_PERFIS_MAX . ' perfis por marca.']);
    $db->prepare('INSERT INTO perfis (id, brand, rede, nome, at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(brand, rede, nome) DO UPDATE SET ativo = 1')
        ->execute([bin2hex(random_bytes(8)), $b['brand'], ...$p, painel_db_now()]);
    $st = $db->prepare('SELECT * FROM perfis WHERE brand = ? AND rede = ? AND nome = ?');
    $st->execute([$b['brand'], ...$p]);
    return painel_perfil_public($st->fetch(PDO::FETCH_ASSOC));
}

function painel_perfil_ativo(string $id, bool $on): ?array {
    $db = painel_ref_db();
    $db->prepare('UPDATE perfis SET ativo = ? WHERE id = ?')->execute([(int) $on, $id]);
    $st = $db->prepare('SELECT * FROM perfis WHERE id = ?');
    $st->execute([$id]);
    $r = $st->fetch(PDO::FETCH_ASSOC);
    return $r ? painel_perfil_public($r) : null;
}

/** POST guardar_apagar / perfil_apagar. */
function painel_ref_delete(string $table, string $id): void {
    painel_ref_db()->prepare('DELETE FROM ' . ($table === 'perfis' ? 'perfis' : 'guardados') . ' WHERE id = ?')->execute([$id]);
}

// ── the PC's side (tasks.php "perfis" / "perfis_lidos") ──────────────────────────────────────────────────────────────
/** Every profile that is on, once per network and name (two brands may follow the same one). With a brand (a meme search): only its own. */
function painel_perfis_pc(mixed $brand = null): array {
    if ($brand !== null && (!is_string($brand) || !preg_match('/^[0-9a-f]{32}\z/', $brand))) throw new InvalidArgumentException('brand');
    $st = painel_ref_db()->prepare('SELECT DISTINCT rede, nome FROM perfis WHERE ativo = 1' . ($brand === null ? '' : ' AND brand = ?') . ' ORDER BY rede, nome');
    $st->execute($brand === null ? [] : [$brand]);
    return $st->fetchAll(PDO::FETCH_ASSOC);
}

/** [{rede, nome, videos: n | null, erro?}]. A failed read keeps the last good date. */
function painel_perfis_lidos(mixed $list): int {
    if (!is_array($list) || !array_is_list($list) || count($list) > 200) throw new InvalidArgumentException('lista');
    foreach ($list as $x) {
        if (!is_array($x) || !in_array($x['rede'] ?? null, ['youtube', 'tiktok', 'instagram'], true) || !is_string($x['nome'] ?? null)
            || !(is_int($x['videos'] ?? null) && $x['videos'] >= 0 || ($x['videos'] ?? null) === null) || !is_string($x['erro'] ?? '') || mb_strlen($x['erro'] ?? '') > 200) throw new InvalidArgumentException('perfil');
    }
    $db = painel_ref_db();
    $n = 0;
    foreach ($list as $x) {
        $st = $x['videos'] !== null
            ? $db->prepare("UPDATE perfis SET lido = ?, videos = ?, erro = '' WHERE rede = ? AND nome = ?")
            : $db->prepare('UPDATE perfis SET erro = ? WHERE rede = ? AND nome = ?');
        $st->execute($x['videos'] !== null ? [painel_db_now(), $x['videos'], $x['rede'], $x['nome']] : [($x['erro'] ?? '') ?: 'Sem resposta', $x['rede'], $x['nome']]);
        $n += $st->rowCount();
    }
    return $n;
}
