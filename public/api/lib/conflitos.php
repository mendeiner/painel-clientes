<?php
// Step 6.5 conflicts (ROADMAP 6.5), shown as "conflito" / "cota" rows in Precisa de você:
//   publishing: two posts of the SAME brand less than 1 h apart; a brand's week short of / over its target
//               ("posts por semana", set by Bruno on Clientes; 0 = no target) — this week and the next 3;
//   production: a recording that overlaps one of Bruno's own Google Calendar events (gcal_busy.json, read by the agenda
//               job; empty while the agenda is off). Recording × recording was already in 6.3.
// Pure functions (rows in, conflicts out) + the per-brand weekly target in data/painel.sqlite (table "metas").
declare(strict_types=1);
require_once __DIR__ . '/pipeline.php';   // painel_db

const PAINEL_SAME_TIME_MIN = 60;      // two posts of one brand closer than this = a clash
const PAINEL_QUOTA_WEEKS = 4;         // this week + 3
const PAINEL_QUOTA_MAX = 21;          // posts per week a target can ask for

function painel_metas_table(): PDO {
    $db = painel_db();
    $db->exec('CREATE TABLE IF NOT EXISTS metas (brand TEXT PRIMARY KEY, per_week INTEGER NOT NULL, at TEXT NOT NULL)');
    return $db;
}

/** brand key => posts per week (only targets > 0). */
function painel_metas(): array {
    $out = [];
    foreach (painel_metas_table()->query('SELECT brand, per_week FROM metas WHERE per_week > 0')->fetchAll(PDO::FETCH_ASSOC) as $r) {
        $out[$r['brand']] = (int) $r['per_week'];
    }
    return $out;
}

function painel_meta_set(string $brand, int $perWeek): void {
    $db = painel_metas_table();
    if ($perWeek === 0) { $db->prepare('DELETE FROM metas WHERE brand = ?')->execute([$brand]); return; }
    $db->prepare('INSERT INTO metas (brand, per_week, at) VALUES (?, ?, ?) ON CONFLICT(brand) DO UPDATE SET per_week = excluded.per_week, at = excluded.at')
        ->execute([$brand, $perWeek, painel_db_now()]);
}

/** A post / event time → timestamp ('Y-m-d' = that day at 00:00 local). */
function painel_ts(string $when): int {
    return (strlen($when) === 10 ? new DateTimeImmutable($when, new DateTimeZone(PAINEL_TZ)) : new DateTimeImmutable($when))->getTimestamp();
}

function painel_at_local(int $ts): DateTimeImmutable {
    return (new DateTimeImmutable("@$ts"))->setTimezone(new DateTimeZone(PAINEL_TZ));
}

/**
 * Two posts of the same brand less than 1 h apart (both with a time), from today 00:00 to $days ahead.
 * @return list<array{a: array, b: array, at: int}>
 */
function painel_conflicts_same_time(array $posts, DateTimeImmutable $now, int $days = 30): array {
    $from = $now->setTime(0, 0)->getTimestamp();
    $to = $now->setTime(0, 0)->modify("+$days days")->getTimestamp();
    $by = [];
    foreach ($posts as $p) {
        if (!is_string($p['date'] ?? null) || strlen($p['date']) <= 10 || !$p['brand']) continue;
        $t = painel_ts($p['date']);
        if ($t >= $from && $t < $to) $by[$p['brand']][] = [$t, $p];
    }
    $out = [];
    foreach ($by as $list) {
        usort($list, fn ($x, $y) => $x[0] <=> $y[0]);
        for ($i = 1; $i < count($list); $i++) {
            if ($list[$i][0] - $list[$i - 1][0] < PAINEL_SAME_TIME_MIN * 60) $out[] = ['a' => $list[$i - 1][1], 'b' => $list[$i][1], 'at' => $list[$i][0]];
        }
    }
    usort($out, fn ($x, $y) => $x['at'] <=> $y['at']);
    return $out;
}

/**
 * Weeks (Mon–Sun) where a brand with a target has fewer or more dated posts than the target: this week + 3.
 * @return list<array{brand: string, monday: string, count: int, target: int}>
 */
function painel_conflicts_quota(array $posts, array $metas, DateTimeImmutable $now): array {
    $monday = $now->setTime(0, 0)->modify('-' . ((int) $now->format('N') - 1) . ' days');
    $weeks = [];
    for ($w = 0; $w < PAINEL_QUOTA_WEEKS; $w++) $weeks[] = $monday->modify('+' . (7 * $w) . ' days')->format('Y-m-d');
    $count = [];
    foreach ($posts as $p) {
        if (!is_string($p['date'] ?? null) || !isset($metas[$p['brand'] ?? ''])) continue;
        $d = new DateTimeImmutable(substr($p['date'], 0, 10), new DateTimeZone(PAINEL_TZ));
        $m = $d->modify('-' . ((int) $d->format('N') - 1) . ' days')->format('Y-m-d');
        $count[$p['brand']][$m] = ($count[$p['brand']][$m] ?? 0) + 1;
    }
    $out = [];
    foreach ($weeks as $m) {
        foreach ($metas as $brand => $target) {
            $n = $count[$brand][$m] ?? 0;
            if ($n !== $target) $out[] = ['brand' => $brand, 'monday' => $m, 'count' => $n, 'target' => $target];
        }
    }
    return $out;
}

/**
 * Recordings that overlap one of Bruno's own calendar events (from today 00:00, $days ahead).
 * $spanOf = fn(recording) => [start, end) timestamps or null (admin_rec_span).
 * @return list<array{rec: array, event: array, at: int}>
 */
function painel_conflicts_agenda(array $recs, array $busy, callable $spanOf, DateTimeImmutable $now, int $days = 30): array {
    $from = $now->setTime(0, 0)->getTimestamp();
    $to = $now->setTime(0, 0)->modify("+$days days")->getTimestamp();
    $out = [];
    foreach ($recs as $r) {
        $sp = $spanOf($r);
        if (!$sp || $sp[1] <= $from || $sp[0] >= $to) continue;
        foreach ($busy as $e) {
            $a = painel_ts($e['start']);
            $b = painel_ts($e['end']);
            if ($a < $sp[1] && $sp[0] < $b) $out[] = ['rec' => $r, 'event' => $e, 'at' => max($a, $sp[0])];
        }
    }
    usort($out, fn ($x, $y) => $x['at'] <=> $y['at']);
    return $out;
}
