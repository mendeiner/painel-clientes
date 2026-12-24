<?php
// Email alerts to Bruno (step 3.1): every client action (approval, change request, suggestion, recording request,
// reschedule) sends Bruno an email with a link straight to the Notion page.
//
//   painel_alert('ajuste', ['brand' => …, 'title' => …, 'comment' => …, 'id' => <page id>])
//
// How it is sent: the alert is written to data/outbox/ (private folder) and sent right AFTER the client already got
// its answer (fastcgi_finish_request), so a slow mail server never slows the panel. If sending fails, the file stays
// in the outbox and the cron job "email" tries again every minute (up to PAINEL_MAIL_MAX_TRIES, then outbox/falhou/).
//
// Settings: secrets.json "alert_email" (no settings = alerts off, nothing queued):
//   {"to": "<Bruno's address>", "from": "<a mailbox of brunoedita.com.br>", "from_name": "Painel brunoedita",
//    "smtp_host": "…", "smtp_port": 587, "smtp_user": "<that mailbox>", "smtp_pass": "<its password>"}
//   or "transport": "mail" to use PHP's mail() instead of SMTP.
// SMTP: port 465 = TLS from the start; any other port must offer STARTTLS (the password never goes in clear text).
// The certificate is always verified. Nothing in the logs ever holds the password or the email text.

declare(strict_types=1);

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) { http_response_code(404); exit; }

require_once __DIR__ . '/jobs.php';

const PAINEL_MAIL_MAX_TRIES = 300;         // × 1 min of cron ≈ 5 hours
const PAINEL_MAIL_CLAIM_STALE = 600;       // a send that crashed: its file goes back to the queue after 10 min

function painel_alert_config(): ?array {
    $c = painel_config()['alert_email'] ?? null;
    if (!is_array($c) || !filter_var($c['to'] ?? '', FILTER_VALIDATE_EMAIL) || !filter_var($c['from'] ?? '', FILTER_VALIDATE_EMAIL)) return null;
    if (($c['transport'] ?? 'smtp') === 'mail') return $c;
    if (empty($c['smtp_host']) || empty($c['smtp_user']) || !isset($c['smtp_pass']) || $c['smtp_pass'] === '') return null;
    return $c;
}

// ── alert texts ─────────────────────────────────────────────────────────────
/** @return array{0: string, 1: string} subject, plain text body */
function painel_alert_message(string $kind, array $f): array {
    $brand = trim((string) ($f['brand'] ?? '')) ?: 'Cliente';
    $title = trim((string) ($f['title'] ?? ''));
    $link = isset($f['id']) && $f['id'] !== '' ? "\n\nAbrir no Notion: " . painel_notion_url((string) $f['id']) : '';
    [$subject, $text] = match ($kind) {
        'aprovar' => ["Aprovado: $title ($brand)",
            "$brand aprovou o post \"$title\"" . painel_alert_when($f) . '.'
            . (!empty($f['comment']) ? "\n\nComentário: {$f['comment']}" : '')],
        'ajuste' => ["Ajuste pedido: $title ($brand)",
            "$brand pediu ajuste no post \"$title\"" . painel_alert_when($f) . ".\n\nComentário: " . ($f['comment'] ?? '')],
        'bloqueado' => ["NÃO PODE SEGUIR: $title ($brand)",
            "$brand marcou o post \"$title\"" . painel_alert_when($f) . " como \"Não pode ser publicado assim\".\n"
            . "O post foi para Bloqueado no Notion e não será publicado.\n\nComentário: " . ($f['comment'] ?? '')],
        'sugestao' => ["Nova sugestão de $brand: $title",
            "$brand mandou uma sugestão (" . ($f['type'] ?? 'Sugestão') . ").\n\n"
            . (!empty($f['link']) ? "Link: {$f['link']}\n" : '') . (!empty($f['note']) ? "Ideia: {$f['note']}\n" : '')],
        'pedido_gravacao' => ["Pedido de gravação: $brand",
            "$brand pediu uma gravação.\n\n" . ($f['text'] ?? '')
            . "\n\nNo Notion: confirme a Data e mude o Status para Confirmada (ou A confirmar)."],
        'remarcacao' => ["Remarcação pedida: $title ($brand)",
            "$brand pediu para remarcar \"$title\".\n\n" . ($f['text'] ?? '')
            . "\n\nNo Notion: troque a Data e volte o Status para Confirmada. Se não der, só volte o Status."],
        'teste' => ['Teste do painel: e-mail funcionando',
            'Este é um e-mail de teste do painel de clientes (' . painel_now()->format('d/m/Y H:i') . ').'
            . "\nSe ele chegou na caixa de entrada (e não no spam), os avisos estão prontos."],
        'login_bloqueado' => ['Painel: muitas tentativas de código erradas',
            'O login por código do painel recebeu ' . ($f['fails'] ?? 'muitos') . ' códigos errados em 15 minutos e ficou pausado por 15 minutos.'
            . "\n\nQuem já está logado não é afetado. Se isso se repetir, alguém pode estar tentando adivinhar códigos: peça ao Claude para conferir."],
        'dado_danificado' => ["Painel: arquivo de dados danificado ($title)",
            "O arquivo \"$title\" do painel não pôde ser lido. Uma cópia foi guardada como \"$title.ruim\".\n\n"
            . "O que depende dele ficou parado (nada é enviado duas vezes). Peça ao Claude para conferir e consertar."],
        default => throw new InvalidArgumentException("alerta desconhecido: $kind"),
    };
    $text = rtrim($text) . $link . "\n\n—\nPainel de clientes · brunoedita.com.br/painel\n";
    return [preg_replace('/\s+/u', ' ', $subject) ?? $subject, $text];
}

function painel_alert_when(array $f): string {
    $start = $f['start'] ?? null;
    if (!is_string($start) || $start === '') return '';
    require_once __DIR__ . '/requests.php';
    return ', de ' . painel_when_text($start);
}

// ── queue ───────────────────────────────────────────────────────────────────
function painel_outbox_dir(): string {
    $dir = painel_data_dir() . '/outbox';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    return $dir;
}

/** Queues an alert and sends it once the client has its answer. Never throws: a failed alert must not fail the action. */
/**
 * $opts (4.1, the client's 1-minute "Desfazer"): 'ref' => 'aprovacao:<post id>' names the alert so painel_alert_cancel()
 * can take it back; 'delay' => seconds it waits in the outbox before it may be sent (the cron sends it after that).
 */
function painel_alert(string $kind, array $fields, array $opts = []): void {
    require_once __DIR__ . '/fluxos.php';
    painel_evento($kind, (string) ($fields['id'] ?? ''), (string) ($opts['ref'] ?? ''), (int) ($opts['delay'] ?? 0));   // 6.9.8: n8n reads these; works without e-mail too
    try {
        if (painel_alert_config() === null) return;
        [$subject, $text] = painel_alert_message($kind, $fields);
        $file = painel_outbox_dir() . '/' . sprintf('%.6f', microtime(true)) . '_' . bin2hex(random_bytes(4)) . '.json';
        $m = ['kind' => $kind, 'subject' => $subject, 'text' => $text, 'tries' => 0, 'created' => time()];
        if (isset($opts['ref'])) $m['ref'] = (string) $opts['ref'];
        if (!empty($opts['delay'])) $m['notBefore'] = time() + (int) $opts['delay'];
        painel_file_write($file, json_encode($m, JSON_UNESCAPED_UNICODE));   // 2.7: whole or nothing
        if (empty($GLOBALS['PAINEL_ALERT_FLUSH'])) {
            $GLOBALS['PAINEL_ALERT_FLUSH'] = true;
            register_shutdown_function('painel_alert_after_response');
        }
    } catch (Throwable $e) {
        painel_log('error', "alerta $kind não entrou na fila: " . get_class($e) . ': ' . $e->getMessage());
    }
}

/**
 * Takes back a waiting alert named $ref (4.1 "Desfazer"). Claimed like a send (atomic rename), so it can never be sent
 * AND cancelled. @return bool true if one was found and removed (false = none waiting: already sent, being sent, or none).
 */
function painel_alert_cancel(string $ref): bool {
    require_once __DIR__ . '/fluxos.php';
    painel_evento_cancel($ref);
    $found = false;
    foreach (glob(painel_outbox_dir() . '/*.json') ?: [] as $file) {
        $m = json_decode((string) @file_get_contents($file), true);
        if (!is_array($m) || ($m['ref'] ?? null) !== $ref) continue;
        $claim = $file . '.cancela' . getmypid();
        if (!@rename($file, $claim)) continue;          // a send took it first
        @unlink($claim);
        $found = true;
        painel_log('info', "alerta {$m['kind']} cancelado pelo cliente (desfazer)");
    }
    return $found;
}

function painel_alert_after_response(): void {
    if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();      // PHP-FPM: the client already has its answer
    elseif (function_exists('litespeed_finish_request')) litespeed_finish_request();
    try {
        painel_outbox_flush(5, 15.0);
    } catch (Throwable $e) {
        painel_log('error', 'alerta: envio falhou: ' . get_class($e) . ': ' . $e->getMessage());
    }
}

/**
 * Sends what is in the outbox, oldest first. Each file is CLAIMED by renaming it (atomic), so two requests flushing at
 * the same time never send the same email twice. @return array{enviados: int, pendentes: int, desistiu: int}
 */
function painel_outbox_flush(int $max, float $seconds): array {
    $cfg = painel_alert_config();
    $dir = painel_outbox_dir();
    $out = ['enviados' => 0, 'pendentes' => 0, 'desistiu' => 0];
    if ($cfg === null) return $out;
    $until = microtime(true) + $seconds;
    $files = glob("$dir/*.json") ?: [];
    sort($files);
    foreach ($files as $file) {
        if ($max <= 0 || microtime(true) > $until) { $out['pendentes']++; continue; }
        $peek = json_decode((string) @file_get_contents($file), true);
        if (is_array($peek) && (int) ($peek['notBefore'] ?? 0) > time()) { $out['pendentes']++; continue; }   // still undoable
        $claim = $file . '.envio' . getmypid() . '_' . bin2hex(random_bytes(3));
        if (!@rename($file, $claim)) continue;          // another request took it
        $m = json_decode((string) @file_get_contents($claim), true);
        if (!is_array($m) || !isset($m['subject'], $m['text'])) { @unlink($claim); continue; }
        $max--;
        try {
            painel_mail_send($cfg, (string) $m['subject'], (string) $m['text']);
            @unlink($claim);
            $out['enviados']++;
            painel_log('info', "alerta {$m['kind']} enviado");
        } catch (Throwable $e) {
            $m['tries'] = (int) ($m['tries'] ?? 0) + 1;
            painel_log('warn', "alerta {$m['kind']}: tentativa {$m['tries']} falhou: " . $e->getMessage());
            if ($m['tries'] >= PAINEL_MAIL_MAX_TRIES) {
                @mkdir("$dir/falhou", 0775, true);
                try {
                    painel_file_write("$dir/falhou/" . basename($file), json_encode($m, JSON_UNESCAPED_UNICODE));
                    @unlink($claim);
                } catch (Throwable $w) {
                    painel_log('error', 'outbox/falhou: ' . $w->getMessage());   // the claim stays; recovered later
                }
                $out['desistiu']++;
                painel_log('error', "alerta {$m['kind']}: desistiu depois de {$m['tries']} tentativas (outbox/falhou)");
            } else {
                try {
                    painel_file_write($file, json_encode($m, JSON_UNESCAPED_UNICODE));   // back in the queue, whole
                    @unlink($claim);
                } catch (Throwable $w) {
                    painel_log('error', 'outbox: ' . $w->getMessage());   // the claim stays; recovered later
                }
                $out['pendentes']++;
            }
        }
    }
    return $out;
}

/** Cron job "email": puts crashed sends back in the queue and sends what is waiting. ?teste=1 sends a test email. */
function painel_job_email(): array|string {
    if (painel_alert_config() === null) return 'desligado';
    $dir = painel_outbox_dir();
    foreach (glob("$dir/*.json.envio*") ?: [] as $claim) {
        if (filemtime($claim) < time() - PAINEL_MAIL_CLAIM_STALE) @rename($claim, preg_replace('/\.envio[^\/\\\\]*$/', '', $claim));
    }
    if (($_GET['teste'] ?? '') === '1') painel_alert('teste', []);
    return painel_outbox_flush(20, max(1.0, painel_job_time_left() - 1));
}

// ── transport ───────────────────────────────────────────────────────────────
function painel_mail_send(array $c, string $subject, string $text): void {
    $msgId = bin2hex(random_bytes(12)) . '@' . (explode('@', $c['from'])[1] ?? 'localhost');
    $fromName = painel_mime_header((string) ($c['from_name'] ?? 'Painel brunoedita'));
    $headers = [
        'Date: ' . painel_now()->format(DATE_RFC2822),
        "From: $fromName <{$c['from']}>",
        "To: <{$c['to']}>",
        'Subject: ' . painel_mime_header($subject),
        "Message-ID: <$msgId>",
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=UTF-8',
        'Content-Transfer-Encoding: base64',
        'Auto-Submitted: auto-generated',
        'X-Auto-Response-Suppress: All',
    ];
    $body = rtrim(chunk_split(base64_encode(str_replace("\n", "\r\n", str_replace("\r\n", "\n", $text))), 76, "\r\n"));
    if (($c['transport'] ?? 'smtp') === 'mail') {
        $extra = implode("\r\n", array_filter($headers, fn ($h) => !preg_match('/^(To|Subject):/', $h)));
        if (!mail($c['to'], painel_mime_header($subject), $body, $extra, '-f' . $c['from'])) {
            throw new RuntimeException('mail(): o servidor recusou');
        }
        return;
    }
    painel_smtp_send($c, implode("\r\n", $headers) . "\r\n\r\n" . $body . "\r\n");
}

/** RFC 2047 for non-ASCII header text (UTF-8, base64 words ≤ 75 chars). */
function painel_mime_header(string $s): string {
    if (!preg_match('/[^\x20-\x7E]/', $s)) return $s;
    $words = [];
    foreach (mb_str_split($s, 12) as $part) $words[] = '=?UTF-8?B?' . base64_encode($part) . '?=';
    return implode("\r\n ", $words);
}

/** Minimal SMTP client: TLS (465) or STARTTLS, AUTH LOGIN, one recipient. Throws RuntimeException (never with secrets). */
function painel_smtp_send(array $c, string $data): void {
    $host = (string) $c['smtp_host'];
    $port = (int) ($c['smtp_port'] ?? 587);
    $tls = ['verify_peer' => true, 'verify_peer_name' => true, 'peer_name' => (string) ($c['smtp_tls_name'] ?? $host)];
    if (!empty($GLOBALS['PAINEL_TEST_SMTP_CA'])) $tls['cafile'] = $GLOBALS['PAINEL_TEST_SMTP_CA'];   // tests only
    $ctx = stream_context_create(['ssl' => $tls]);
    $s = @stream_socket_client(($port === 465 ? 'ssl://' : 'tcp://') . "$host:$port", $errno, $errstr, 10, STREAM_CLIENT_CONNECT, $ctx);
    if (!$s) throw new RuntimeException("smtp: não conectou em $host:$port ($errno $errstr)");
    stream_set_timeout($s, 15);
    $step = function (?string $line, array $ok, string $label) use ($s): string {
        if ($line !== null) fwrite($s, $line . "\r\n");
        $reply = '';
        while (($l = fgets($s, 2048)) !== false) {
            $reply .= $l;
            if (strlen($l) < 4 || $l[3] !== '-') break;
        }
        if (!in_array((int) substr($reply, 0, 3), $ok, true)) {
            throw new RuntimeException("smtp: $label → " . trim(preg_replace('/\s+/', ' ', $reply) ?: 'sem resposta'));
        }
        return $reply;
    };
    try {
        $step(null, [220], 'saudação');
        $me = 'brunoedita.com.br';
        $ehlo = $step("EHLO $me", [250], 'EHLO');
        if ($port !== 465) {
            if (!preg_match('/^250[ -]STARTTLS/mi', $ehlo)) throw new RuntimeException('smtp: o servidor não oferece STARTTLS (a senha não vai sem criptografia)');
            $step('STARTTLS', [220], 'STARTTLS');
            if (!@stream_socket_enable_crypto($s, true, STREAM_CRYPTO_METHOD_TLSv1_2_CLIENT | STREAM_CRYPTO_METHOD_TLSv1_3_CLIENT)) {
                throw new RuntimeException('smtp: TLS falhou (certificado não confere com ' . $tls['peer_name'] . '?)');
            }
            $step("EHLO $me", [250], 'EHLO');
        }
        $step('AUTH LOGIN', [334], 'AUTH');
        $step(base64_encode((string) $c['smtp_user']), [334], 'usuário');
        $step(base64_encode((string) $c['smtp_pass']), [235], 'senha');
        $step("MAIL FROM:<{$c['from']}>", [250], 'MAIL FROM');
        $step("RCPT TO:<{$c['to']}>", [250, 251], 'RCPT TO');
        $step('DATA', [354], 'DATA');
        // Body is base64 and headers never start with ".", so no dot-stuffing is needed; still done for safety.
        $step(preg_replace('/^\./m', '..', rtrim($data, "\r\n")) . "\r\n.", [250], 'mensagem');
        @fwrite($s, "QUIT\r\n");
    } finally {
        fclose($s);
    }
}

// ── fields for the alerts, read from the Notion page the action just touched ─
/** Only when alerts are on: building the fields may read the client list (cached). */
function painel_alerts_on(): bool {
    try {
        return painel_alert_config() !== null;
    } catch (Throwable $e) {
        return false;
    }
}

function painel_page_title(array $page): string {
    foreach ($page['properties'] ?? [] as $p) {
        if (($p['type'] ?? '') === 'title') return trim(implode('', array_map(fn ($t) => $t['plain_text'] ?? ($t['text']['content'] ?? ''), $p['title'] ?? [])));
    }
    return '';
}

/** Name of the page's first "Cliente" (the brand); the login's name when it can't be read. */
function painel_page_brand(array $page, array $login): string {
    $rel = $page['properties'][P('Cliente')]['relation'] ?? [];
    $id = is_array($rel) && $rel ? ids_of($rel)[0] : $login['id'];
    return painel_client_name($id) ?: ($login['name'] ?? '');
}
