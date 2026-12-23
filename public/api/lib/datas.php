<?php
// Step 6.5 Datas do ano: the yearly review of important dates, done once with Bruno (ROADMAP 6.5).
//   The draft list (public holidays + food-brand commemorative days) lives in lib/datas-<year>.json (lib/ is never public).
//   Bruno's answer per date (manter + which brands, or pular) is the panel's own data: table "datas" in data/painel.sqlite.
//   Notion "Datas especiais" gets the kept dates only when Bruno presses "Salvar no Notion" (painel_datas_sync): one page
//   per kept date, remembered in the "notion" column, so pressing again updates the same page; a date skipped later
//   is archived in Notion.
declare(strict_types=1);
require_once __DIR__ . '/pipeline.php';   // painel_db

const PAINEL_DATAS_YEAR = 2027;
const PAINEL_DATAS_MAX_BRANDS = 30;

/** The draft list for a year: [{id, date, name, type, idea, check}], or [] when there is no file. */
function painel_datas_draft(int $year = PAINEL_DATAS_YEAR): array {
    $f = __DIR__ . "/datas-$year.json";
    if (!is_file($f)) return [];
    $j = json_decode((string) file_get_contents($f), true);
    $out = [];
    foreach ($j['dates'] ?? [] as $d) {
        $out[] = ['id' => (string) $d['id'], 'date' => (string) $d['date'], 'name' => (string) $d['name'],
            'type' => $d['type'] === 'feriado' ? 'feriado' : 'comemorativa', 'idea' => (string) ($d['idea'] ?? ''),
            'check' => !empty($d['check'])];
    }
    usort($out, fn ($a, $b) => strcmp($a['date'], $b['date']));
    return $out;
}

function painel_datas_table(): PDO {
    $db = painel_db();
    $db->exec('CREATE TABLE IF NOT EXISTS datas (year INTEGER NOT NULL, id TEXT NOT NULL, decision TEXT NOT NULL,
        brands TEXT NOT NULL, at TEXT NOT NULL, PRIMARY KEY (year, id))');
    $cols = array_column($db->query('PRAGMA table_info(datas)')->fetchAll(PDO::FETCH_ASSOC), 'name');
    if (!in_array('notion', $cols, true)) $db->exec("ALTER TABLE datas ADD COLUMN notion TEXT NOT NULL DEFAULT ''");
    if (!in_array('sig', $cols, true)) $db->exec("ALTER TABLE datas ADD COLUMN sig TEXT NOT NULL DEFAULT ''");
    return $db;
}

/** Bruno's answers for a year: id => ['decision' => manter|pular, 'brands' => [keys], 'at' => …]. */
function painel_datas_answers(int $year = PAINEL_DATAS_YEAR): array {
    $st = painel_datas_table()->prepare('SELECT id, decision, brands, at, notion, sig FROM datas WHERE year = ?');
    $st->execute([$year]);
    $out = [];
    foreach ($st->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $out[$r['id']] = ['decision' => $r['decision'], 'brands' => json_decode($r['brands'], true) ?: [], 'at' => $r['at'],
            'notion' => $r['notion'], 'sig' => $r['sig']];
    }
    return $out;
}

/** The review: the draft with Bruno's answer on each date. $brandKeys = the brands that exist now (others are dropped). */
function painel_datas_view(array $brandKeys, int $year = PAINEL_DATAS_YEAR): array {
    $ans = painel_datas_answers($year);
    $known = array_flip($brandKeys);
    $dates = [];
    foreach (painel_datas_draft($year) as $d) {
        $a = $ans[$d['id']] ?? null;
        $dates[] = $d + ['decision' => ($a['decision'] ?? '') ?: null,
            'brands' => $a ? array_values(array_filter($a['brands'], fn ($k) => isset($known[$k]))) : []];
    }
    return ['year' => $year, 'dates' => $dates, 'done' => count(array_filter($dates, fn ($d) => $d['decision'] !== null)),
        'toSave' => count(painel_datas_plan($ans, $known, $year))];
}

/** What "Salvar no Notion" would change: [[draft date, answer, op create|update|archive, sig]], unchanged dates left out. */
function painel_datas_plan(array $answers, array $knownBrands, int $year = PAINEL_DATAS_YEAR): array {
    $plan = [];
    foreach (painel_datas_draft($year) as $d) {
        $a = $answers[$d['id']] ?? null;
        $page = $a['notion'] ?? '';
        if (($a['decision'] ?? null) === 'manter') {
            $brands = array_values(array_filter($a['brands'], fn ($k) => isset($knownBrands[$k])));
            sort($brands);
            $sig = substr(hash('sha256', json_encode([$d['name'], $d['date'], $d['type'], $d['idea'], $brands])), 0, 16);
            if ($page === '' || $sig !== $a['sig']) $plan[] = [$d, ['brands' => $brands] + $a, $page === '' ? 'create' : 'update', $sig];
        } elseif ($page !== '') {
            $plan[] = [$d, $a ?? [], 'archive', ''];
        }
    }
    return $plan;
}

/** The Notion properties of one kept date ("Datas especiais": Nome · Data · Tipo · Marcas · Ideia). */
function painel_datas_props(array $d, array $notionIds): array {
    return [
        P('Nome') => ['title' => notion_rich_text($d['name'])],
        P('Data') => ['date' => ['start' => $d['date']]],
        P('Tipo') => ['select' => ['name' => $d['type'] === 'feriado' ? 'Feriado' : 'Data comemorativa']],
        P('Marcas') => ['relation' => array_map(fn ($n) => ['id' => $n], $notionIds)],
        P('Ideia') => ['rich_text' => notion_rich_text($d['idea'])],
    ];
}

/**
 * "Salvar no Notion": kept dates → Notion "Datas especiais" (create, or update the page saved before), dates no longer
 * kept → archived. $brandNotion = brand key => Clientes page id. Each date is recorded as soon as Notion answers, so a
 * failure halfway loses nothing: pressing again does only what is left. Returns counts.
 */
function painel_datas_sync(array $brandNotion, int $year = PAINEL_DATAS_YEAR): array {
    $db = painel_datas_table();
    $out = ['criadas' => 0, 'atualizadas' => 0, 'removidas' => 0, 'falhas' => 0];
    foreach (painel_datas_plan(painel_datas_answers($year), $brandNotion, $year) as [$d, $a, $op, $sig]) {
        try {
            if ($op === 'archive') {
                notion_request('PATCH', "/pages/{$a['notion']}", ['in_trash' => true]);
                $db->prepare("UPDATE datas SET notion = '', sig = '' WHERE year = ? AND id = ?")->execute([$year, $d['id']]);
                $db->prepare("DELETE FROM datas WHERE year = ? AND id = ? AND decision = ''")->execute([$year, $d['id']]);
                $out['removidas']++;
                continue;
            }
            $props = painel_datas_props($d, array_map(fn ($k) => $brandNotion[$k], $a['brands']));
            $page = $op === 'create' ? notion_create_page('Datas especiais', $props) : notion_update_page($a['notion'], $props);
            $db->prepare('UPDATE datas SET notion = ?, sig = ? WHERE year = ? AND id = ?')
                ->execute([(string) $page['id'], $sig, $year, $d['id']]);
            $out[$op === 'create' ? 'criadas' : 'atualizadas']++;
        } catch (NotionError) {
            $out['falhas']++;
        }
    }
    return $out;
}

/** Save one answer. decision null = undo. Returns the saved date row, or null for an unknown id. Validates the input. */
function painel_datas_answer(string $id, mixed $decision, mixed $brands, array $brandKeys, int $year = PAINEL_DATAS_YEAR): ?array {
    if ($decision !== null && !in_array($decision, ['manter', 'pular'], true)) throw new InvalidArgumentException('decision');
    if (!is_array($brands) || !array_is_list($brands) || count($brands) > PAINEL_DATAS_MAX_BRANDS) throw new InvalidArgumentException('brands');
    $known = array_flip($brandKeys);
    foreach ($brands as $k) if (!is_string($k) || !isset($known[$k])) throw new InvalidArgumentException('brands');
    $brands = array_values(array_unique($brands));
    if ($decision === 'manter' && !$brands) throw new InvalidArgumentException('brands');   // kept = for at least one brand
    if ($decision !== 'manter' && $brands) throw new InvalidArgumentException('brands');
    $row = null;
    foreach (painel_datas_draft($year) as $d) if ($d['id'] === $id) $row = $d;
    if ($row === null) return null;
    $db = painel_datas_table();
    if ($decision === null) {   // undo; a date already in Notion keeps its row (decision '') so the next save archives it
        $db->prepare("DELETE FROM datas WHERE year = ? AND id = ? AND notion = ''")->execute([$year, $id]);
        $db->prepare("UPDATE datas SET decision = '', brands = '[]', at = ? WHERE year = ? AND id = ?")
            ->execute([painel_db_now(), $year, $id]);
    } else {
        $db->prepare('INSERT INTO datas (year, id, decision, brands, at) VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(year, id) DO UPDATE SET decision = excluded.decision, brands = excluded.brands, at = excluded.at')
            ->execute([$year, $id, $decision, json_encode($brands), painel_db_now()]);
    }
    return $row + ['decision' => $decision, 'brands' => $brands];
}
