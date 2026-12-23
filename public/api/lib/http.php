<?php
// Shared HTTP helpers: error bodies (identical to src/fixtures/errors), method and origin checks.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/log.php';

// Same texts as scripts/fixtures-data.mjs ERRORS (the contract's fixtures).
const PAINEL_ERRORS = [
    'parametro_invalido' => [400, 'Pedido inválido. Confira a data e tente de novo.'],
    'sem_sessao' => [401, 'Sua sessão expirou. Abra o seu link e digite o PIN de novo.'],
    'pin_invalido' => [401, 'Link ou PIN incorreto.'],
    'codigo_invalido' => [401, 'Código incorreto.'],   // 1.13: one login address + 6-digit code
    'acesso_suspenso' => [403, 'Este acesso está desativado. Fale com o Bruno no WhatsApp.'],
    'origem_invalida' => [403, 'Pedido recusado.'],
    'sem_permissao' => [403, 'Você não pode alterar este item.'],
    'nao_encontrado' => [404, 'Não encontramos este item.'],
    'metodo_invalido' => [405, 'Método não permitido.'],
    'entrada_invalida' => [422, 'Confira o que você escreveu e tente de novo.'],
    'bloqueado' => [429, 'Muitas tentativas. Tente de novo em 15 minutos.'],
    'limite_acoes' => [429, 'Muitas ações em pouco tempo. Tente de novo mais tarde.'],
    'erro_interno' => [500, 'Algo deu errado do nosso lado. Tente de novo em instantes.'],
    'notion_indisponivel' => [502, 'Não foi possível carregar os dados agora. Tente de novo em instantes.'],
];

function painel_error(string $code, array $extra = [], array $headers = []): never {
    [$status, $message] = PAINEL_ERRORS[$code];
    foreach ($headers as $h) header($h);
    painel_json($status, ['error' => $code, 'message' => $message] + $extra);
}

/** @param string[] $allowed */
function painel_method(array $allowed): string {
    $m = $_SERVER['REQUEST_METHOD'] ?? 'GET';
    if (!in_array($m, $allowed, true)) {
        painel_error('metodo_invalido', [], ['Allow: ' . implode(', ', $allowed)]);
    }
    return $m;
}

/** Writes (POST): custom header + same-origin Origin (when the browser sends one). */
function painel_require_same_origin(): void {
    if (($_SERVER['HTTP_X_PAINEL'] ?? '') !== '1') painel_error('origem_invalida');
    $origin = $_SERVER['HTTP_ORIGIN'] ?? '';
    if ($origin !== '') {
        $o = parse_url($origin);
        $host = ($o['host'] ?? '') . (isset($o['port']) ? ':' . $o['port'] : '');
        if (strcasecmp($host, $_SERVER['HTTP_HOST'] ?? '') !== 0) painel_error('origem_invalida');
    }
}

/** Writes to Notion (Phase 2): like painel_require_same_origin, but the Origin header is REQUIRED. */
function painel_require_write_origin(): void {
    if (($_SERVER['HTTP_ORIGIN'] ?? '') === '') painel_error('origem_invalida');
    painel_require_same_origin();
}

function painel_json_body(int $max = 4096): ?array {
    $raw = file_get_contents('php://input');
    if ($raw === false || strlen($raw) > $max) return null;
    $d = json_decode($raw, true);
    return is_array($d) ? $d : null;
}

/** Turns an unexpected failure into the contract's 500/502 (details only in the log). */
function painel_run(callable $fn): void {
    try {
        $fn();
    } catch (NotionError $e) {
        painel_log($e->kind === 'config' ? 'error' : 'warn', 'endpoint ' . basename($_SERVER['SCRIPT_NAME'] ?? '') . ": {$e->kind}: {$e->getMessage()}");
        painel_error($e->kind === 'config' ? 'erro_interno' : 'notion_indisponivel');
    } catch (Throwable $e) {
        painel_log('error', 'endpoint ' . basename($_SERVER['SCRIPT_NAME'] ?? '') . ': ' . get_class($e) . ': ' . $e->getMessage() . ' @' . basename($e->getFile()) . ':' . $e->getLine());
        painel_error('erro_interno');
    }
}
