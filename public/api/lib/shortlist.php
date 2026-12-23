<?php
// Internal reference review only. These decisions never approve or publish a client post.
declare(strict_types=1);

function painel_shortlist_clean(mixed $report): array {
    if (!is_array($report) || ($report['versao'] ?? null) !== 1) throw new InvalidArgumentException('relatorio');
    $text = function (mixed $value, int $max): string {
        if (!is_string($value) || trim($value) === '' || mb_strlen($value) > $max) throw new InvalidArgumentException('texto');
        return trim($value);
    };
    $theme = $text($report['tema'] ?? null, 120);
    $total = $report['total_consultado'] ?? null;
    $failures = $report['falhas'] ?? null;
    $items = $report['selecionados'] ?? null;
    if (!is_int($total) || $total < 1 || $total > 30 || !is_array($failures) || !array_is_list($failures)
        || count($failures) > $total || !is_array($items) || !array_is_list($items) || !$items || count($items) > 10
        || count($items) + count($failures) > $total) throw new InvalidArgumentException('referencias');
    $refs = [];
    $seen = [];
    foreach ($items as $item) {
        if (!is_array($item)) throw new InvalidArgumentException('referencia');
        $id = $item['id'] ?? null;
        $url = $item['url'] ?? null;
        if (!is_string($id) || !preg_match('/^[0-9]{1,30}\z/', $id) || isset($seen[$id]) || !is_string($url)
            || !preg_match('~^https://www\.tiktok\.com/@[A-Za-z0-9_.]+/video/([0-9]{1,30})\z~', $url, $match)
            || $match[1] !== $id) throw new InvalidArgumentException('url');
        $seen[$id] = true;
        $counts = [];
        foreach (['view_count', 'like_count', 'comment_count', 'repost_count'] as $key) {
            $value = $item[$key] ?? null;
            if (($key === 'view_count' && $value === null) || ($value !== null && (!is_int($value) || $value < 0))) {
                throw new InvalidArgumentException('metricas');
            }
            $counts[$key] = $value;
        }
        $collected = $item['coletado_em'] ?? null;
        if (!is_string($collected) || !preg_match('/^\d{4}-\d{2}-\d{2}T.+(?:Z|[+-]\d{2}:\d{2})\z/', $collected)) {
            throw new InvalidArgumentException('data');
        }
        try { $date = new DateTimeImmutable($collected); }
        catch (Exception) { throw new InvalidArgumentException('data'); }
        $published = $item['publicado_em'] ?? null;
        if ($published !== null && (!is_string($published) || !preg_match('/^\d{8}\z/', $published))) {
            throw new InvalidArgumentException('data');
        }
        $refs[] = ['id' => $id, 'url' => $url, 'ideia' => $text($item['ideia'] ?? null, 80),
            'adaptacao' => $text($item['adaptacao'] ?? null, 500), 'views' => $counts['view_count'],
            'likes' => $counts['like_count'], 'comments' => $counts['comment_count'], 'shares' => $counts['repost_count'],
            'coletadoEm' => $date->setTimezone(new DateTimeZone(PAINEL_TZ))->format('c'), 'publicadoEm' => $published];
    }
    return ['tema' => $theme, 'totalConsultado' => $total, 'falhas' => count($failures), 'referencias' => $refs];
}

function painel_shortlist_get(string $id): ?array {
    $st = painel_db()->prepare('SELECT relatorio, decisoes FROM tarefas_shortlists WHERE tarefa = ?');
    $st->execute([$id]);
    $row = $st->fetch(PDO::FETCH_ASSOC);
    if (!$row) return null;
    $report = json_decode($row['relatorio'], true, 32, JSON_THROW_ON_ERROR);
    $decisions = json_decode($row['decisoes'], true, 32, JSON_THROW_ON_ERROR);
    foreach ($report['referencias'] as &$ref) {
        $decision = $decisions[$ref['id']] ?? [];
        $ref['decisao'] = $decision['decisao'] ?? 'pendente';
        $ref['decididoEm'] = $decision['at'] ?? null;
    }
    unset($ref);
    return $report;
}

function painel_shortlist_review(string $id, mixed $reference, mixed $decision): ?array {
    if (!is_string($reference) || !in_array($decision, ['aprovada', 'descartada', 'pendente'], true)) {
        throw new InvalidArgumentException('decisao');
    }
    return painel_task_tx(function (PDO $db) use ($id, $reference, $decision) {
        $task = painel_task_row($db, $id);
        if ($task === null) return null;
        $report = painel_shortlist_get($id);
        if ($task['estado'] !== 'feito' || !$report) throw new TaskConflict('relatorio');
        if (!in_array($reference, array_column($report['referencias'], 'id'), true)) throw new InvalidArgumentException('referencia');
        foreach ($report['referencias'] as $ref) {
            if ($ref['id'] === $reference && $ref['decisao'] === $decision) return painel_task_public($task);
        }
        $st = $db->prepare('SELECT decisoes FROM tarefas_shortlists WHERE tarefa = ?');
        $st->execute([$id]);
        $decisions = json_decode($st->fetchColumn(), true, 32, JSON_THROW_ON_ERROR);
        if ($decision === 'pendente') unset($decisions[$reference]);
        else $decisions[$reference] = ['decisao' => $decision, 'at' => painel_db_now()];
        $db->prepare('UPDATE tarefas_shortlists SET decisoes = ? WHERE tarefa = ?')
            ->execute([json_encode((object) $decisions, JSON_UNESCAPED_UNICODE), $id]);
        return painel_task_public($task);
    });
}
