<?php
// Notion API client (read side). Version pinned in secrets.json (2026-12-01, Decision log 0.3).
//  - POST /v1/data_sources/{id}/query, following pagination
//  - asks for the properties it needs with filter_properties[] (lists only return the title otherwise)
//  - 10 s timeout, retries ONCE on 429 using Retry-After
//  - every request is logged (method, path, status, ms), never the token or the body

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/log.php';

final class NotionError extends RuntimeException {
    /** kind: config | network | http | schema */
    public function __construct(string $message, public readonly string $kind, public readonly int $status = 0) {
        parent::__construct($message);
    }
}

function notion_request(string $method, string $path, ?array $body = null, string $query = ''): array {
    $cfg = painel_config();
    if (!$cfg || empty($cfg['notion_token'])) {
        throw new NotionError('config: notion_token ausente em secrets.json', 'config');
    }
    // Test hook (tools/dump_week.php --sim-offline): point at an address that refuses connections.
    $base = $GLOBALS['PAINEL_NOTION_BASE'] ?? 'https://api.notion.com/v1';
    $url = $base . $path . ($query !== '' ? '?' . $query : '');

    for ($attempt = 1; ; $attempt++) {
        $retryAfter = 1;
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_CUSTOMREQUEST => $method,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_CONNECTTIMEOUT => 5,
            CURLOPT_TIMEOUT => 10,
            CURLOPT_HTTPHEADER => [
                'Authorization: Bearer ' . $cfg['notion_token'],
                'Notion-Version: ' . ($cfg['notion_version'] ?? '2026-12-01'),
                'Content-Type: application/json',
            ],
            CURLOPT_HEADERFUNCTION => function ($ch, string $h) use (&$retryAfter) {
                if (stripos($h, 'Retry-After:') === 0) {
                    $retryAfter = (int) trim(substr($h, 12));
                }
                return strlen($h);
            },
        ]);
        if ($body !== null) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($body, JSON_UNESCAPED_UNICODE));
        }
        $t0 = microtime(true);
        $raw = curl_exec($ch);
        $code = (int) curl_getinfo($ch, CURLINFO_RESPONSE_CODE);
        $err = curl_error($ch);
        curl_close($ch);
        $ms = (int) round((microtime(true) - $t0) * 1000);
        // Log the data source path with the id shortened: enough to debug, nothing more.
        $logPath = preg_replace('~/([0-9a-f]{8})[0-9a-f-]{28}~', '/$1…', $path);
        painel_log('info', sprintf('notion %s %s → %s (%d ms)', $method, $logPath, $raw === false ? 'falha de rede' : $code, $ms));

        if ($raw === false) {
            throw new NotionError("rede: $err", 'network');
        }
        if ($code === 429 && $attempt === 1) {
            $wait = min(max($retryAfter, 1), 10);
            painel_log('warn', "notion 429: nova tentativa em {$wait}s");
            sleep($wait);
            continue;
        }
        $data = json_decode((string) $raw, true);
        if ($code < 200 || $code >= 300) {
            $detail = is_array($data) ? (($data['code'] ?? '') . ': ' . mb_substr((string) ($data['message'] ?? ''), 0, 300)) : '';
            throw new NotionError("HTTP $code $detail", 'http', $code);
        }
        if (!is_array($data)) {
            throw new NotionError('resposta do Notion não é JSON', 'http', $code);
        }
        return $data;
    }
}

/**
 * All pages of a data source matching $filter, with exactly the properties in $props.
 * $db is the key in secrets.json data_sources (Clientes, Posts, Gravações).
 * Throws NotionError('schema') if a requested property is missing from a result:
 * that is what a property renamed in Notion looks like (R5).
 */
function notion_query_all(string $db, ?array $filter, array $props): array {
    $id = painel_config()['data_sources'][$db] ?? '';
    if ($id === '') {
        throw new NotionError("config: data_sources.$db ausente em secrets.json", 'config');
    }
    $qs = implode('&', array_map(fn ($p) => 'filter_properties[]=' . rawurlencode($p), $props));
    $out = [];
    $cursor = null;
    do {
        $body = ['page_size' => 100, 'result_type' => 'page'];
        if ($filter) $body['filter'] = $filter;
        if ($cursor) $body['start_cursor'] = $cursor;
        try {
            $r = notion_request('POST', "/data_sources/$id/query", $body, $qs);
        } catch (NotionError $e) {
            // Notion refuses the whole query when a requested property no longer exists
            // (400 validation_error "filter_properties contains an invalid attribute: X").
            // Same for a filter on a property that no longer exists ("Could not find property …").
            if ($e->status === 400 && preg_match('/filter_properties|find property|property .* does not exist/i', $e->getMessage())) {
                throw new NotionError("ESQUEMA: o banco $db não tem mais uma propriedade que o painel usa. Foi renomeada ou apagada no Notion? Rode tools/notion_schema_check.py. Notion disse: " . $e->getMessage(), 'schema', 400);
            }
            throw $e;
        }
        foreach ($r['results'] ?? [] as $page) {
            if (!empty($page['in_trash']) || !empty($page['archived'])) continue;
            foreach ($props as $p) {
                if (!array_key_exists($p, $page['properties'] ?? [])) {
                    throw new NotionError("ESQUEMA: a propriedade \"$p\" não veio do banco $db. Foi renomeada ou apagada no Notion? Rode tools/notion_schema_check.py.", 'schema');
                }
            }
            $out[] = $page;
        }
        $cursor = !empty($r['has_more']) ? ($r['next_cursor'] ?? null) : null;
    } while ($cursor);
    return $out;
}
