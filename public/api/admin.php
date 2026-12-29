<?php
// Bruno's "Pedidos" page (step 3.6) and his phone notifications (3.7). Off (404) without "admin" in secrets.json.
//   GET  → {"requests":[AdminRequest…], "push":{"enabled","publicKey"}, "expiresAt"}      (Bruno's session, else 401)
//   POST {"action":"login","token","pin"}           → {"ok":true}  + cookie painel_a     (401 pin_invalido / 429)
//   POST {"action":"logout"}                        → {"ok":true}
//   POST {"action":"confirmar","id","date","time"?,"minutes"?,"address"?}
//        → Data = date (+ time, + duration), Status = Confirmada, Endereço if sent. Works for both kinds of request.
//   POST {"action":"manter","id"}    → reschedule request answered "keep the date": Status = Confirmada, Data unchanged.
//   POST {"action":"recusar","id"}   → new request declined: the page goes to Notion's trash (recoverable 30 days).
//   POST {"action":"push_subscribe","subscription"} / {"action":"push_unsubscribe","endpoint"} / {"action":"push_test"}
//   6.2: GET ?view=clientes → {"clients":[{id,name,active,brands:[{key,name,color}]}]}   (login accounts; no secrets)
//        GET ?view=quadro   → {"columns":[{status,items:[{id,title,brand,start,platforms,status,approval}]}],"brands":[…]}
//   6.3: GET ?view=hoje → {today, banner:{posts,todo}, kpis, posts, recordings, tasks, needs, saude, brands}: what goes out
//        today and what Bruno has to do (needs = the "Precisa de você" rows; banner.todo = needs + tasks, always).
//   6.4: POST {"action":"pausar","id","on":bool} → Pausar in the panel's store (read again right before publishing).
//        Status → Aprovado / Agendado = Bruno's approval (fingerprint recorded); back before approval = forgotten.
//        Board and hoje items carry "paused"; "mudou" rows = changed after approval (back to Para aprovar).
//        POST {"action":"status","id","status"} → Posts.Status = one of ADMIN_STATUSES (the board's drag), after a confirm
//        in the app. {"result":"ok","message","item"}; unknown / not a post → nao_encontrado.
//   6.6: GET ?view=tarefas → {"tasks":[Task…],"count":{fila,rodando,precisa,feito,travou}}
//        POST {"action":"tarefa", tipo, title, passos:[…], material?, esperado?, post?, brand?} → {"result":"ok","task"}
//        POST {"action":"retomar","id"} → Travou / Precisa back to the queue, fresh attempts, from the last checkpoint.
//   6.9: GET ?view=desempenho&periodo=7|30|90|semana|mes|mes_passado|livre(&de&ate)&escopo=todos|organico|anuncios
//        → {periodo, escopo, marcas:[…]} (lib/metricas.php) · GET ?view=capa&id=<media id> → the piece's small cover (JPEG)
//        GET ?view=logo&id=<brand> → the brand's logo (JPEG, lib/logos.php; 404 = none)
//        GET ?view=cliente&brand=<key> → one client's page: weeks, stages, next posts, recordings, ideas, results (lib/cliente.php, 6.9.2.11)
//        GET ?view=item&id=<post or recording> → {kind, item, brand}: everything about it, for the admin's own page (/admin/item/:id)
//   6.9.2: GET ?view=memes&brand=<key> → {brand, ideias, buscadores, busca, pcLigado} (lib/memes.php; never touches Notion) · ?view=meme_capa&id=<idea> → JPEG
//        POST {"action":"memes_buscar", brand, tema, buscadores:[…], ordem?} → {"result":"ok","task"} · {"action":"meme_voto", id, voto, motivo?}
//   6.9.2.9: GET ?view=ideias (deck to swipe, searches; never touches Notion) · ?view=banco (liked + saved + clients' ideas) · ?view=ideia_capa&o=<origem> → JPEG
//        POST videos_buscar {tipo, alvo} · video_voto {id, voto, nota?} · busca_pronta {tipo, alvo, auto} · busca_pronta_apagar {id} (lib/ideias.php)
//   6.9.2.10: ?view=item of a recording carries itens (what to film) + escolha (drafts to choose from) · POST gravar_escolher {id, por, tirar} · gravado {gravacao, id, on} (lib/gravar.php)
//   6.9.6: GET ?view=pesquisa&brand=<key> · POST pesquisa_buscar {brand, tema, semanal} / pesquisa_semanal {brand, semanal} / pauta_voto {id, voto, motivo?} (lib/pesquisa.php)
//   6.9.7: GET ?view=fluxos → the live state of the Fluxograma page (lib/fluxos.php)
//   6.9.9: GET ?view=receitas · POST receita {id, brand, nome, ligado, quando, passos} / receita_ligar {id, on} / receita_apagar {id} / receita_rodar {id, vez} (lib/receitas.php)
//   6.9.2: POST guardar {brand, link, nota?} / guardar_apagar {id} · perfil {brand, link} / perfil_ativo {id, on} / perfil_apagar {id} (lib/referencias.php)
//   6.9.3: POST tarefa_feito {id} (a task nobody but Bruno does) · editar {id, antes, novo} · agendar {id, antes, date} (lib/edicao.php)
//   6.10:  GET ?view=revisao&semana=<Monday> · POST revisao_ordem {marcas} / revisao_feita {brand, semana, on} (lib/revisao.php)
//   6.11:  POST plano_cliente {id, on, texto?} · enquete {brand, titulo, minutos, endereco?, opcoes} / enquete_cancelar {id} / enquete_marcar {id} (lib/combinar.php)
// Every answer to a request returns {"result":"ok"|"ja_respondido","message","requests":[…]}. "ja_respondido" = it is no
// longer an open request (answered in Notion, trashed, unknown id): nothing written.
// POSTs: X-Painel + same-origin Origin; actions after login: Bruno's session + 30 per hour; audit log with ids only.
declare(strict_types=1);
require __DIR__ . '/lib/admin.php';
require __DIR__ . '/lib/webpush.php';
require __DIR__ . '/lib/avisos.php';
require __DIR__ . '/lib/saude.php';
require __DIR__ . '/lib/pipeline.php';
require __DIR__ . '/lib/publicar.php';    // 6.8: why a post didn't go out
require __DIR__ . '/lib/stories.php';     // the day's Stories, live by a fixed hour
require __DIR__ . '/lib/metricas.php';    // 6.9 Desempenho
require __DIR__ . '/lib/datas.php';
require __DIR__ . '/lib/tarefas.php';     // 6.6 Tarefas queue
require __DIR__ . '/lib/conflitos.php';   // 6.5 conflicts
require __DIR__ . '/lib/plano.php';       // 6.11 Planejamento (+ 6.9.2 memes, 6.9.6 pesquisa)
require __DIR__ . '/lib/gravar.php';      // 6.9.2.10 Dia de gravação
require __DIR__ . '/lib/fluxos.php';      // 6.9.7 Fluxograma
require __DIR__ . '/lib/receitas.php';    // 6.9.9 Meus fluxos
require __DIR__ . '/lib/combinar.php';    // 6.11 ideas and dates asked to the client
require __DIR__ . '/lib/revisao.php';     // 6.10 Revisão semanal
require __DIR__ . '/lib/edicao.php';      // 6.9.3.5 Editar post
require __DIR__ . '/lib/cliente.php';     // 6.9.2.11 Página do cliente

const ADMIN_MESSAGES = [
    'confirmar' => 'Gravação confirmada. O cliente já vê a data no painel.',
    'manter' => 'Data mantida. O cliente já vê a gravação confirmada.',
    'recusar' => 'Pedido recusado e movido para a lixeira do Notion. Avise o cliente pelo WhatsApp.',
    'ja_respondido' => 'Este pedido já foi respondido (ou não existe mais).',
];
// 6.2 the admin board: Notion's Posts.Status in pipeline order (6.0), then the side states, then "no status".
const ADMIN_STATUSES = ['Ideia', 'Planejado', 'Gravação', 'Em produção', 'Para aprovar', 'Aprovado', 'Agendado', 'Publicado',
    'Medido', 'Atrasado', 'Bloqueado', 'Travou'];
const ADMIN_PUBLISHED_DAYS = 30;   // like the client board: Publicado / Medido show the last 30 days

/** Every login account with its brands (no token, PIN or code). */
function admin_accounts(): array {
    $out = [];
    foreach (painel_clients()['data'] as $c) {
        if ($c['token'] === '' || $c['conta'] !== null) continue;
        $out[] = ['id' => $c['id'], 'name' => $c['name'], 'active' => $c['active'],
            'brands' => array_map(fn ($b) => ['key' => $b['id'], 'name' => $b['name'], 'color' => $b['color']], painel_account_brands($c))];
    }
    usort($out, fn ($a, $b) => strcmp($a['name'], $b['name']));
    return $out;
}

/** 6.9.2.11 GET view=cliente&brand=<key>: one client's page. */
function admin_cliente(string $brand): array {
    [$posts, $recs, $brands] = admin_all();
    $conta = array_values(array_filter(admin_accounts(), fn ($a) => $a['active'] && in_array($brand, array_column($a['brands'], 'key'), true)))[0];
    $suggestions = [];
    foreach (painel_clients()['data'] as $c) if ($c['id'] === $brand) $suggestions = painel_suggestions($c)['data'];
    return painel_cliente_view($brand, $conta, $brands, $posts, $recs, admin_board()['columns'], $suggestions);
}

/** The admin board: every active account's posts by Status. */
function admin_board(): array {
    $cols = array_fill_keys([...ADMIN_STATUSES, ''], []);
    $brands = [];
    $cut = (new DateTimeImmutable('now', new DateTimeZone(PAINEL_TZ)))->modify('-' . ADMIN_PUBLISHED_DAYS . ' days')->format('Y-m-d');
    $paused = painel_paused_ids();
    foreach (admin_accounts() as $acc) {
        if (!$acc['active']) continue;
        array_push($brands, ...$acc['brands']);
        $login = null;
        foreach (painel_clients()['data'] as $c) if ($c['id'] === $acc['id']) $login = $c;
        foreach (painel_client_data($login)['posts'] as $p) {
            $st = in_array($p['status'], ADMIN_STATUSES, true) ? $p['status'] : '';
            if (in_array($st, ['Publicado', 'Medido'], true) && ($p['date'] === null || substr($p['date'], 0, 10) < $cut)) continue;
            $cols[$st][] = ['id' => $p['id'], 'title' => $p['title'], 'brand' => $p['brand'], 'start' => $p['date'],
                'platforms' => $p['platforms'], 'status' => $p['status'], 'approval' => $p['approval'], 'paused' => isset($paused[$p['id']])];
        }
    }
    $out = [];
    foreach ($cols as $st => $items) {
        usort($items, fn ($a, $b) => strcmp($a['start'] ?? '9999', $b['start'] ?? '9999'));
        $out[] = ['status' => $st === '' ? null : $st, 'items' => $items];
    }
    return ['columns' => $out, 'brands' => $brands];
}

/** view=item: one post (also one with no date) or recording of any active account, with Notion's own labels. null = 404. */
function admin_item(mixed $id): ?array {
    if (!is_string($id) || !preg_match('/^[0-9a-f]{32}\z/', $id)) return null;
    [$posts, $recs, $brands] = admin_all();
    $brandOf = fn ($x) => array_values(array_filter($brands, fn ($b) => $b['key'] === $x['brand']))[0];
    foreach ($posts as $p) {
        if ($p['id'] !== $id) continue;
        $rec = null;
        foreach ($recs as $r) if ($r['id'] === $p['recording']) $rec = ['id' => $r['id'], 'title' => $r['title'], 'start' => $r['start']];
        return ['kind' => 'post', 'brand' => $brandOf($p), 'item' => [
            'id' => $id, 'title' => $p['title'], 'brand' => $p['brand'], 'start' => $p['date'], 'platforms' => $p['platforms'], 'status' => $p['status'],
            'approval' => $p['approval'], 'approved' => painel_post_approved($p), 'paused' => isset(painel_paused_ids()[$id]), 'comment' => $p['clientComment'], 'answeredAt' => $p['answeredAt'],
            'caption' => $p['caption'], 'hashtags' => $p['hashtags'], 'driveUrl' => $p['driveUrl'], 'drive' => painel_drive_media($p['driveUrl']),
            'publishedUrl' => $p['publishedUrl'], 'recording' => $rec, 'foto' => painel_post_foto($p), 'referencia' => painel_post_referencia($id),
            'notionUrl' => painel_notion_url($id)]];
    }
    foreach ($recs as $r) {
        if ($r['id'] !== $id) continue;
        return ['kind' => 'recording', 'brand' => $brandOf($r), 'item' => [
            'id' => $id, 'title' => $r['title'], 'brand' => $r['brand'], 'start' => $r['start'], 'end' => $r['end'], 'status' => $r['status'], 'address' => $r['address'],
            'checklist' => array_values(array_filter(array_map('trim', explode("\n", $r['checklist'])), fn ($s) => $s !== '')),
            'itens' => painel_gravar_itens($r, $posts), 'escolha' => painel_plano_rec_ahead($r) ? painel_gravar_escolha($r, $recs) : null, 'notionUrl' => painel_notion_url($id)]];   // 6.9.2.10; escolha null = it is over
    }
    return null;
}

/** 6.9.2.10 POST gravar_escolher {id, por:[drafts], tirar:[drafts]} / gravado {gravacao, id, on}: the panel's store only, never Notion. */
function admin_gravar(array $admin, string $action, array $b): never {
    $rid = $b[$action === 'gravado' ? 'gravacao' : 'id'] ?? null;
    if (!is_string($rid) || !preg_match('/^[0-9a-f]{32}\z/', $rid)) painel_error('parametro_invalido');
    [$posts, $recs] = admin_all();
    $rec = array_values(array_filter($recs, fn ($r) => $r['id'] === $rid))[0] ?? painel_error('nao_encontrado');
    if ($action === 'gravar_escolher') {
        if (!painel_plano_rec_ahead($rec)) painel_json(409, ['error' => 'conflito', 'message' => 'Esta gravação já passou.']);
        $presas = painel_gravar_escolher($rec, $b['por'] ?? null, $b['tirar'] ?? null);
        painel_audit($admin, 'admin_gravar_escolher', $rid, 'ok');
        painel_json(200, ['result' => 'ok', 'itens' => painel_gravar_itens($rec, $posts), 'escolha' => painel_gravar_escolha($rec, $recs), 'presas' => $presas]);
    }
    $id = $b['id'] ?? null;
    if (!is_string($id) || !preg_match('/^([0-9a-f]{16}|[0-9a-f]{32})\z/', $id) || !is_bool($b['on'] ?? null)) painel_error('parametro_invalido');
    if (!painel_gravar_mark($rec, $id, $b['on'], $posts)) painel_error('nao_encontrado');
    painel_audit($admin, 'admin_gravado', $id, $b['on'] ? 'sim' : 'nao');
    painel_json(200, ['result' => 'ok', 'item' => ['id' => $id, 'feito' => $b['on']]]);
}

/** view=clientes: the accounts, each brand with its weekly target (6.5; 0 = none). */
function admin_clients_with_metas(): array {
    require_once __DIR__ . '/lib/resultados.php';
    require_once __DIR__ . '/lib/instagram.php';
    [$metas, $shown, $ig] = [painel_metas(), painel_numeros_on(), painel_ig_accounts()];
    return array_map(function ($c) use ($metas, $shown, $ig) {
        $c['brands'] = array_map(fn ($b) => $b + ['perWeek' => $metas[$b['key']] ?? 0, 'conectada' => isset($ig[$b['key']]), 'numeros' => isset($shown[$b['key']])], $c['brands']);
        return $c;
    }, admin_accounts());
}

/** POST numeros {brand, on}: may the client see this brand's Instagram numbers? (6.9.5.5, panel store only). */
function admin_numeros(array $admin, mixed $brand, mixed $on): never {
    if (!is_string($brand) || !preg_match('/^[0-9a-f]{32}\z/', $brand) || !is_bool($on)) painel_error('parametro_invalido');
    if (!in_array($brand, array_column(admin_active_brands(), 'key'), true)) painel_error('nao_encontrado');
    require_once __DIR__ . '/lib/resultados.php';
    painel_numeros_set($brand, $on);
    painel_audit($admin, 'admin_numeros', $brand, $on ? 'on' : 'off');
    painel_json(200, ['result' => 'ok', 'item' => ['brand' => $brand, 'numeros' => $on]]);
}
/** POST meta {brand, perWeek 0…21}: a brand's posts-per-week target (panel store only). */
function admin_meta(array $admin, mixed $brand, mixed $perWeek): never {
    if (!is_string($brand) || !preg_match('/^[0-9a-f]{32}\z/', $brand) || !is_int($perWeek) || $perWeek < 0 || $perWeek > PAINEL_QUOTA_MAX) painel_error('parametro_invalido');
    if (!in_array($brand, array_column(admin_active_brands(), 'key'), true)) painel_error('nao_encontrado');
    painel_meta_set($brand, $perWeek);
    painel_audit($admin, 'admin_meta', $brand, (string) $perWeek);
    painel_json(200, ['result' => 'ok', 'item' => ['brand' => $brand, 'perWeek' => $perWeek]]);
}

// 6.5 the admin's calendar (Cronograma): every brand's posts, recordings and kept special dates, Bruno's own agenda
// events, and what clashes — from the Monday 4 weeks back to 12 weeks ahead. The phone shows one week (or day) a screen.
const ADMIN_CAL_WEEKS_BACK = 4;
const ADMIN_CAL_WEEKS_AHEAD = 12;

function admin_calendario(): array {
    [$posts, $recs, $brands] = admin_all();
    $now = painel_now();
    $monday = $now->setTime(0, 0)->modify('-' . ((int) $now->format('N') - 1) . ' days');
    $from = $monday->modify('-' . (7 * ADMIN_CAL_WEEKS_BACK) . ' days');
    $to = $monday->modify('+' . (7 * ADMIN_CAL_WEEKS_AHEAD) . ' days');   // exclusive
    [$f, $t] = [$from->format('Y-m-d'), $to->format('Y-m-d')];
    $in = fn (?string $d) => $d !== null && substr($d, 0, 10) >= $f && substr($d, 0, 10) < $t;
    $paused = painel_paused_ids();
    $items = [];
    foreach ($posts as $p) {
        if (!$in($p['date'])) continue;
        $items[] = ['type' => 'post', 'id' => $p['id'], 'title' => $p['title'], 'brands' => [$p['brand']], 'start' => $p['date'], 'end' => null,
            'status' => $p['status'], 'paused' => isset($paused[$p['id']]), 'platforms' => $p['platforms'], 'approval' => $p['approval'],
            'hasCaption' => $p['caption'] !== null, 'stories' => painel_stories($p)];   // 6.13: what is still missing, for the TV
    }
    foreach ($recs as $r) {
        if (!$r['start'] || substr($r['end'] ?? $r['start'], 0, 10) < $f || substr($r['start'], 0, 10) >= $t) continue;
        $items[] = ['type' => 'gravacao', 'id' => $r['id'], 'title' => $r['title'], 'brands' => [$r['brand']], 'start' => $r['start'], 'end' => $r['end'],
            'status' => $r['status'], 'paused' => false];
    }
    $draft = array_column(painel_datas_draft(), null, 'id');
    foreach (painel_datas_answers() as $id => $a) {
        $d = $draft[$id] ?? null;
        if ($d === null || $a['decision'] !== 'manter' || !$in($d['date'])) continue;
        $items[] = ['type' => 'data', 'id' => $id, 'title' => $d['name'], 'brands' => $a['brands'], 'start' => $d['date'], 'end' => null, 'status' => null, 'paused' => false];
    }
    $busy = painel_json_read(painel_data_dir() . '/gcal_busy.json', [], false)['events'] ?? [];
    foreach ($busy as $i => $e) {
        if (!$in($e['start'])) continue;
        $items[] = ['type' => 'agenda', 'id' => 'agenda-' . $i, 'title' => $e['title'], 'brands' => [], 'start' => $e['start'], 'end' => $e['end'], 'status' => null, 'paused' => false];
    }
    usort($items, fn ($a, $b) => strcmp($a['start'], $b['start']) ?: strcmp($a['type'], $b['type']));
    // what clashes (same rules as Precisa de você, over the whole window)
    $clash = [];
    $days = (int) $now->setTime(0, 0)->diff($to)->days;
    foreach (painel_conflicts_same_time($posts, $now, $days) as $c) { $clash[$c['a']['id']] = true; $clash[$c['b']['id']] = true; }
    foreach (painel_conflicts_agenda($recs, $busy, 'admin_rec_span', $now, $days) as $c) $clash[$c['rec']['id']] = true;
    $spans = [];
    foreach ($recs as $r) if (($sp = admin_rec_span($r)) && $sp[1] > $now->setTime(0, 0)->getTimestamp()) $spans[] = [$r['id'], $sp];
    foreach ($spans as $i => [$ia, $a]) foreach (array_slice($spans, $i + 1) as [$ib, $b]) if ($ia !== $ib && $a[0] < $b[1] && $b[0] < $a[1]) { $clash[$ia] = true; $clash[$ib] = true; }
    return ['today' => $now->format('Y-m-d'), 'from' => $f, 'to' => $t, 'items' => $items, 'clash' => array_keys($clash),
        'metas' => (object) painel_metas(), 'brands' => $brands];
}

const ADMIN_DATAS_WRITE_LIMIT = 300;   // answers per hour (37 dates + changes of mind; Notion's 30/h budget is apart)

/** The active brands (key, name, color), for the Datas do ano review. */
function admin_active_brands(): array {
    $brands = [];
    foreach (admin_accounts() as $acc) if ($acc['active']) array_push($brands, ...$acc['brands']);
    return $brands;
}

/** GET view=datas: the year's draft dates with Bruno's answers. */
function admin_datas(): array {
    $brands = admin_active_brands();
    return painel_datas_view(array_column($brands, 'key')) + ['brands' => $brands];
}

/** POST data {id, decision: manter|pular|null, brands: [keys]}: one answer of the yearly review (panel store only). */
function admin_data_answer(array $admin, mixed $id, mixed $decision, mixed $brands): never {
    if (!is_string($id) || !preg_match('/^[a-z0-9-]{1,40}\z/', $id)) painel_error('parametro_invalido');
    $keys = array_column(admin_active_brands(), 'key');
    try {
        $row = painel_datas_answer($id, $decision, $brands ?? [], $keys);
    } catch (InvalidArgumentException) {
        painel_error('parametro_invalido');
    }
    if ($row === null) painel_error('nao_encontrado');
    painel_audit($admin, 'admin_data', $id, $decision ?? 'desfazer');
    $v = painel_datas_view($keys);
    painel_json(200, ['result' => 'ok', 'item' => $row, 'done' => $v['done'], 'total' => count($v['dates']), 'toSave' => $v['toSave']]);
}

/** Active brand key => its Clientes page id in Notion. */
function admin_brand_notion(): array {
    $brandNotion = [];
    foreach (admin_accounts() as $acc) {
        if (!$acc['active']) continue;
        foreach (painel_clients()['data'] as $c) {
            foreach ($acc['brands'] as $b) if ($b['key'] === $c['id']) $brandNotion[$c['id']] = $c['notionId'];
        }
    }
    return $brandNotion;
}

/** GET view=planejamento&mes=YYYY-MM (default: next month). */
function admin_planejamento(mixed $mes): array {
    $first = painel_now()->modify('first day of this month');
    $mes ??= $first->modify('+1 month')->format('Y-m');
    if (!is_string($mes) || !preg_match('/^20\d\d-(0[1-9]|1[0-2])\z/', $mes) || $mes < $first->modify('-12 months')->format('Y-m')
        || $mes > $first->modify('+' . PAINEL_PLANO_MONTHS . ' months')->format('Y-m')) painel_error('parametro_invalido');
    [$posts, $recs, $brands] = admin_all();
    $suggestions = $formats = [];
    $keys = array_column($brands, 'key');
    foreach (painel_clients()['data'] as $c) {
        if (!in_array($c['id'], $keys, true)) continue;
        $suggestions[$c['id']] = painel_suggestions($c)['data'];
        $formats += array_column(painel_plano_formats($c), 'format', 'id');
    }
    return painel_plano_view($mes, $posts, $recs, $brands, $suggestions, $formats) + ['atualizando' => painel_cache_later_count() > 0];
}

/** What Bruno already has at a given time (recordings of every brand + Bruno's agenda), for the recording polls. */
function admin_time_taken(): callable {
    [, $recs] = admin_all();
    $busy = painel_json_read(painel_data_dir() . '/gcal_busy.json', [], false)['events'] ?? [];
    return fn (string $start, int $minutes) => painel_time_taken($start, $minutes, $recs, $busy, 'admin_rec_span');
}

/** The login that sees this brand; null when it is gone. */
function admin_brand_login(string $brand): ?string {
    foreach (admin_accounts() as $acc) if ($acc['active'] && in_array($brand, array_column($acc['brands'], 'key'), true)) return $acc['id'];
    return null;
}

/** 6.11: a push to the client's phone about something Bruno just asked. Never stops the action. */
function admin_ask_push(string $brand, string $title, string $body, string $tag): void {
    try {
        $login = admin_brand_login($brand);
        if ($login !== null && painel_vapid() !== null) painel_push_to_login($login, ['title' => $title, 'body' => $body, 'url' => '/painel/semana', 'tag' => $tag]);
    } catch (Throwable $e) {
        painel_log('warn', 'combinar: aviso ao cliente falhou: ' . get_class($e));
    }
}

/** 6.9.2 / 6.10 / 6.11 small writes: the panel's own store only. */
function admin_store_write(array $admin, string $action, array $b): never {
    $keys = array_column(admin_active_brands(), 'key');
    $id = is_string($b['id'] ?? null) && preg_match('/^[0-9a-f]{16}\z/', $b['id']) ? $b['id'] : null;
    $on = $b['on'] ?? null;
    $done = function (array $body, string $what) use ($admin, $action): never {
        painel_audit($admin, "admin_$action", $what, 'ok');
        painel_json(200, ['result' => 'ok'] + $body);
    };
    switch ($action) {
        case 'guardar':
            $g = painel_guardar($b, $keys);
            $done(['item' => $g], $g['id']);
        case 'perfil':
            $p = painel_perfil_add($b, $keys);
            $done(['item' => $p], $p['id']);
        case 'revisao_ordem':
            painel_revisao_order_set($b['marcas'] ?? null, $keys);
            $done([], '-');
        case 'revisao_feita':
            $s = $b['semana'] ?? null;
            if (!in_array($b['brand'] ?? null, $keys, true) || !is_string($s) || !painel_valid_date($s) || !painel_is_monday($s) || !is_bool($on)) painel_error('parametro_invalido');
            painel_revisao_done($b['brand'], $s, $on);
            $done([], $b['brand']);
        case 'enquete':
            $e = painel_enquete_create($b, $keys, admin_time_taken());
            admin_ask_push($e['brand'], 'Escolha o dia da gravação', $e['titulo'], 'enquete');
            $done(['item' => $e], $e['id']);
    }
    if ($id === null) painel_error('parametro_invalido');
    if ($action === 'guardar_apagar' || $action === 'perfil_apagar') {
        painel_ref_delete($action === 'perfil_apagar' ? 'perfis' : 'guardados', $id);
        $done(['id' => $id], $id);
    }
    if ($action === 'enquete_cancelar') {
        $r = painel_enquete_row($id) ?? painel_error('nao_encontrado');
        if (!in_array($r['estado'], ['aberta', 'respondida'], true)) painel_json(409, ['error' => 'conflito', 'message' => 'Esta pergunta já foi encerrada.']);
        painel_enquete_state($id, 'cancelada');
        $done(['id' => $id], $id);
    }
    if (!is_bool($on)) painel_error('parametro_invalido');
    if ($action === 'perfil_ativo') {
        $p = painel_perfil_ativo($id, $on) ?? painel_error('nao_encontrado');
        $done(['item' => $p], $id);
    }
    $was = painel_plano_row($id) ?? painel_error('nao_encontrado');   // plano_cliente
    $piece = painel_ideia_send($id, $on, painel_valid_text($b['texto'] ?? null, PAINEL_COMBINAR_TEXT_MAX, false));
    if ($piece === null) painel_json(409, ['error' => 'conflito', 'message' => 'Esta peça já foi para o Notion ou a semana passou. Atualize a página.']);
    if ($on && $was['cliente'] !== 'enviada') admin_ask_push($piece['brand'], 'Uma ideia para você ver', $piece['ideia'], 'ideia');
    $done(['item' => $piece], $id);
}

/** 6.11 POST enquete_marcar {id}: Bruno books the time the client picked → Gravações, Status Confirmada. */
function admin_poll_book(array $admin, mixed $id): never {
    if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
    $r = painel_enquete_row($id) ?? painel_error('nao_encontrado');
    $gone = ['error' => 'conflito', 'message' => 'Esta pergunta não está mais esperando você marcar.'];
    if ($r['estado'] !== 'respondida' || (int) $r['escolha'] < 0) painel_json(409, $gone);
    $client = admin_brand_notion()[$r['brand']] ?? painel_error('nao_encontrado');
    $start = json_decode($r['opcoes'], true)[(int) $r['escolha']];
    if (strtotime($start) <= painel_now()->getTimestamp()) painel_json(409, ['error' => 'conflito', 'message' => 'Esse horário já passou. Pergunte de novo.']);
    if ($what = admin_time_taken()($start, (int) $r['minutos'])) painel_json(409, ['error' => 'conflito', 'message' => "Agora esse horário choca com \"$what\". Pergunte de novo."]);
    $lock = painel_db()->prepare("UPDATE enquetes SET estado = 'marcando' WHERE id = ? AND estado = 'respondida'");
    $lock->execute([$id]);
    if ($lock->rowCount() !== 1) painel_json(409, $gone);   // a second tap
    try {
        $page = notion_create_page('Gravações', [
            P('Título') => ['title' => notion_rich_text($r['titulo'])],
            P('Cliente') => ['relation' => [['id' => $client]]],
            P('Data') => ['date' => ['start' => $start, 'end' => (new DateTimeImmutable($start))->modify("+{$r['minutos']} minutes")->format('Y-m-d\TH:i:sP')]],
            P('Status') => ['select' => ['name' => 'Confirmada']],
        ] + ($r['endereco'] !== '' ? [P('Endereço') => ['rich_text' => notion_rich_text($r['endereco'])]] : []));
    } catch (Throwable $e) {
        painel_enquete_state($id, 'respondida');
        throw $e;
    }
    painel_enquete_state($id, 'marcada', painel_id((string) $page['id']));
    if (!isset($page['properties']) || !painel_cache_sync_recording($page)) painel_cache_expire('gravacoes_' . $r['brand']);
    painel_audit($admin, 'admin_enquete_marcar', $id, 'ok');
    painel_json(200, ['result' => 'ok', 'message' => 'Gravação marcada. O cliente já vê a data no painel.', 'id' => painel_id((string) $page['id'])]);
}

/** 6.9.3.5 POST editar. */
function admin_edit(array $admin, string $id, array $b): never {
    [$result, $p] = painel_edit_post($id, $b['antes'] ?? null, $b['novo'] ?? null);
    painel_audit($admin, 'admin_editar', $id !== '' ? $id : '-', $result);
    if ($result === 'nao_encontrado') painel_error('nao_encontrado');
    if ($result === 'conflito') painel_json(409, ['error' => 'conflito', 'message' => 'Alguém mudou este post no Notion. Mostrei a versão nova: confira e edite de novo.']);
    if ($result === 'publicado') painel_json(409, ['error' => 'conflito', 'message' => 'Este post já saiu. A data e o vídeo não mudam mais.']);
    if ($result === 'sem_hora') painel_json(422, ['error' => 'entrada_invalida', 'message' => 'Este post está na agenda e precisa de dia e horário para sair. Para tirar da agenda, mude o Status.']);
    if ($result === 'passou') painel_json(422, ['error' => 'entrada_invalida', 'message' => 'Esse horário já passou. Escolha outro.']);
    painel_json(200, ['result' => 'ok', 'reaberto' => $result === 'reaberto', 'message' => match ($result) {
        'igual' => 'Nada mudou.', 'reaberto' => 'Salvo. Como mudou o vídeo, o post voltou para aprovação. Se já estava agendado, volta para a agenda sozinho quando for aprovado.', default => 'Salvo. O Notion já está atualizado.'},
        'item' => admin_edit_item($p)]);
}

function admin_edit_item(array $p): array {
    return ['id' => $p['id'], 'title' => $p['title'], 'caption' => $p['caption'], 'start' => $p['date'], 'driveUrl' => $p['driveUrl'],
        'drive' => painel_drive_media($p['driveUrl']), 'status' => $p['status'], 'approval' => $p['approval'], 'approved' => painel_post_approved($p)];
}

/** POST agendar {id, antes, date}: Bruno's time + Status Agendado, only once the post is approved. */
function admin_schedule(array $admin, string $id, array $b): never {
    if (!array_key_exists('antes', $b)) painel_error('parametro_invalido');
    [$result, $p] = painel_schedule_post($id, $b['antes'], $b['date'] ?? null);
    painel_audit($admin, 'admin_agendar', $id, $result);
    if ($result === 'nao_encontrado') painel_error('nao_encontrado');
    if ($result === 'passou') painel_json(422, ['error' => 'entrada_invalida', 'message' => 'Esse horário já passou. Escolha outro.', 'field' => 'date']);
    if ($result !== 'ok') painel_json(409, ['error' => 'conflito', 'message' => match ($result) {
        'publicado' => 'Este post já saiu. A data não muda mais.', 'sem_aprovacao' => 'Este post ainda não está aprovado. Nada foi agendado.',
        default => 'Alguém mudou este post no Notion. Mostrei a versão nova: confira e agende de novo.'}]);
    $when = (new DateTimeImmutable($p['date']))->setTimezone(new DateTimeZone(PAINEL_TZ));
    painel_json(200, ['result' => 'ok', 'reaberto' => false, 'message' => 'Agendado para ' . $when->format('d/m') . ' às ' . $when->format('H:i') . '. O Notion já está atualizado.',
        'item' => admin_edit_item($p)]);
}

/** 6.10 GET view=revisao&semana=<Monday> (default: next week). */
function admin_revisao(mixed $semana): array {
    $next = painel_add_days(painel_monday_of(painel_today()), 7);
    $semana ??= $next;
    if (!is_string($semana) || !painel_valid_date($semana) || !painel_is_monday($semana) || abs(strtotime($semana) - strtotime($next)) > 92 * 86400) painel_error('parametro_invalido');
    [$posts, $recs, $brands] = admin_all();
    return painel_revisao_view($semana, $posts, $recs, $brands, admin_hoje()['needs']);
}

/** POST plano (create / change a draft), plano_apagar: the panel's store only. */
function admin_plano(array $admin, string $action, array $b): never {
    $gone = ['error' => 'conflito', 'message' => 'Esta peça já foi para o Notion. Atualize a página.'];
    if ($action === 'plano_apagar') {
        $id = $b['id'] ?? null;
        if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
        if (!painel_plano_delete($id)) painel_json(409, $gone);
        painel_audit($admin, 'admin_plano_apagar', $id, 'ok');
        painel_json(200, ['result' => 'ok', 'id' => $id]);
    }
    $item = painel_plano_save($b, array_column(admin_active_brands(), 'key'), ($b['gravacao'] ?? null) === null ? [] : admin_all()[1]);
    if ($item === null) painel_json(409, $gone);
    painel_audit($admin, 'admin_plano', $item['id'], 'ok');
    painel_json(200, ['result' => 'ok', 'item' => $item]);
}

/** 6.9.2 / 6.9.6 GET view=memes | pesquisa &brand=<key>. */
function admin_brand_view(mixed $brand, callable $view): array {
    if (!is_string($brand) || !preg_match('/^[0-9a-f]{32}\z/', $brand)) painel_error('parametro_invalido');
    if (!in_array($brand, array_column(admin_active_brands(), 'key'), true)) painel_error('nao_encontrado');
    return $view($brand);
}

/** 6.9.6 POST pesquisa_buscar / pesquisa_semanal / pauta_voto: the panel's store only. */
function admin_pesquisa_write(array $admin, string $action, array $b): never {
    $keys = array_column(admin_active_brands(), 'key');
    if ($action === 'pesquisa_buscar') {
        $t = painel_pesquisa_search($b, $keys);
        painel_audit($admin, 'admin_pesquisa_buscar', $t['id'], 'ok');
        painel_json(200, ['result' => 'ok', 'task' => $t]);
    }
    if ($action === 'pesquisa_semanal') {
        $on = painel_pesquisa_repeat($b, $keys);
        painel_audit($admin, 'admin_pesquisa_semanal', $b['brand'], $on ? 'sim' : 'nao');
        painel_json(200, ['result' => 'ok', 'semanal' => $on]);
    }
    $item = painel_pauta_vote($b['id'] ?? null, $b['voto'] ?? null, $b['motivo'] ?? null);
    if ($item === null) painel_error('nao_encontrado');
    painel_audit($admin, 'admin_pauta_voto', $item['id'], $item['voto'] === null ? 'desfazer' : ($item['voto'] ? 'sim' : 'nao'));
    painel_json(200, ['result' => 'ok', 'item' => $item]);
}

/** 6.9.9 POST receita…: the panel's store, its queue and Bruno's own phone. */
function admin_receitas_write(array $admin, string $action, array $b): never {
    $keys = array_column(admin_active_brands(), 'key');
    if ($action === 'receita_apagar') {
        painel_receita_delete($b['id'] ?? null);
        painel_audit($admin, "admin_$action", $b['id'], 'ok');
        painel_json(200, ['result' => 'ok', 'id' => $b['id']]);
    }
    $item = match ($action) {
        'receita' => painel_receita_save($b, $keys),
        'receita_ligar' => painel_receita_on($b['id'] ?? null, $b['on'] ?? null),
        'receita_rodar' => painel_receita_now($b, $keys),
    };
    painel_audit($admin, "admin_$action", $item['id'], $action === 'receita_rodar' ? $item['vezes'][0]['estado'] : ($item['ligado'] ? 'ligado' : 'desligado'));
    painel_json(200, ['result' => 'ok', 'item' => $item]);
}

/** 6.9.2.9 GET view=banco: everything Bruno liked or saved, and what the clients asked for. */
function admin_banco(): array {
    $brands = admin_active_brands();
    $keys = array_column($brands, 'key');
    $suggestions = [];
    foreach (painel_clients()['data'] as $c) if (in_array($c['id'], $keys, true)) $suggestions[$c['id']] = painel_suggestions($c)['data'];
    return painel_banco($brands, $suggestions);
}

/** 6.9.2.9 POST videos_buscar / video_voto / busca_pronta / busca_pronta_apagar: the panel's store only. */
function admin_ideias_write(array $admin, string $action, array $b): never {
    if ($action === 'videos_buscar') {
        $t = painel_videos_search($b['tipo'] ?? null, $b['alvo'] ?? null);
        painel_audit($admin, 'admin_videos_buscar', $t['id'], 'ok');
        painel_json(200, ['result' => 'ok', 'task' => $t]);
    }
    if ($action === 'video_voto') {
        $item = painel_video_vote($b['id'] ?? null, $b['voto'] ?? null, $b['nota'] ?? null) ?? painel_error('nao_encontrado');
        painel_audit($admin, 'admin_video_voto', $item['id'], $item['voto'] === null ? 'desfazer' : ($item['voto'] ? 'sim' : 'nao'));
        painel_json(200, ['result' => 'ok', 'item' => $item]);
    }
    $prontas = $action === 'busca_pronta' ? painel_pronta_save($b) : painel_pronta_delete($b['id'] ?? null);
    painel_audit($admin, "admin_$action", '-', 'ok');
    painel_json(200, ['result' => 'ok', 'prontas' => $prontas]);
}

/** 6.9.2 POST memes_buscar / meme_voto: the panel's store only. */
function admin_memes_write(array $admin, string $action, array $b): never {
    if ($action === 'memes_buscar') {
        $t = painel_memes_search($b, array_column(admin_active_brands(), 'key'));
        painel_audit($admin, 'admin_memes_buscar', $t['id'], 'ok');
        painel_json(200, ['result' => 'ok', 'task' => $t]);
    }
    $item = painel_meme_vote($b['id'] ?? null, $b['voto'] ?? null, $b['motivo'] ?? null);
    if ($item === null) painel_error('nao_encontrado');
    painel_audit($admin, 'admin_meme_voto', $item['id'], $item['voto'] === null ? 'desfazer' : ($item['voto'] ? 'sim' : 'nao'));
    painel_json(200, ['result' => 'ok', 'item' => $item]);
}

/** POST plano_enviar {ids}: Bruno's "Mandar para o Notion". From here on the clients see these posts. */
function admin_plano_send(array $admin, mixed $ids): never {
    if (!is_array($ids) || !array_is_list($ids) || !$ids || count($ids) > PAINEL_PLANO_SEND_MAX) painel_error('parametro_invalido');
    foreach ($ids as $id) if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
    $ids = array_values(array_unique($ids));
    $tied = array_filter($ids, fn ($id) => (painel_plano_row($id)['gravacao'] ?? '') !== '');
    $r = painel_plano_send($ids, admin_brand_notion(), $tied ? array_column(admin_all()[1], 'id') : null);
    painel_audit($admin, 'admin_plano_enviar', '-', $r['falhas'] ? 'parcial' : 'ok');
    painel_json(200, ['result' => $r['falhas'] ? 'parcial' : 'ok'] + $r);
}

/** POST datas_salvar: Bruno's "Salvar no Notion" on the review's summary. Kept dates → Notion "Datas especiais". */
function admin_datas_save(array $admin): never {
    $brandNotion = admin_brand_notion();
    $r = painel_datas_sync($brandNotion);
    painel_audit($admin, 'admin_datas_salvar', (string) PAINEL_DATAS_YEAR, $r['falhas'] ? 'parcial' : 'ok');
    $v = painel_datas_view(array_keys($brandNotion));
    painel_json(200, ['result' => $r['falhas'] ? 'parcial' : 'ok'] + $r + ['toSave' => $v['toSave']]);
}

/** 6.6 POST tarefa (create) / retomar. Panel store only. */
function admin_task(array $admin, string $action, array $b): never {
    try {
        if ($action === 'tarefa') {
            $t = painel_task_create($b);
        } else {
            $id = $b['id'] ?? null;
            if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
            $t = $action === 'revisar_referencia'
                ? painel_shortlist_review($id, $b['referencia'] ?? null, $b['decisao'] ?? null)
                : ($action === 'tarefa_feito' ? painel_task_mine_done($id) : painel_task_retomar($id));
            if ($t === null) painel_error('nao_encontrado');
        }
    } catch (InvalidArgumentException) {
        painel_error('parametro_invalido');
    } catch (TaskConflict) {
        painel_json(409, ['error' => 'conflito', 'message' => 'Esta tarefa não está disponível para essa ação.']);
    }
    painel_audit($admin, 'admin_' . $action, $t['id'], 'ok');
    painel_json(200, ['result' => 'ok', 'task' => $t]);
}

const ADMIN_KPIS = ['Para aprovar', 'Em produção', 'Agendado', 'Atrasado'];
const ADMIN_CONFLICT_DAYS = 30;

/** Every active account's posts + recordings (each with its brand key) and the brands. */
function admin_all(): array {
    $posts = $recs = $brands = [];
    foreach (admin_accounts() as $acc) {
        if (!$acc['active']) continue;
        array_push($brands, ...$acc['brands']);
        foreach (painel_clients()['data'] as $c) {
            if ($c['id'] !== $acc['id']) continue;
            $d = painel_client_data($c);
            array_push($posts, ...$d['posts']);
            array_push($recs, ...$d['recordings']);
        }
    }
    return [$posts, $recs, $brands];
}

/** [start, end) of a recording as timestamps: a date-only one takes its whole days; no end = 2 h. */
function admin_rec_span(array $r): ?array {
    if (!$r['start']) return null;
    $tz = new DateTimeZone(PAINEL_TZ);
    if (strlen($r['start']) === 10) {
        $a = new DateTimeImmutable($r['start'], $tz);
        $b = (new DateTimeImmutable($r['end'] && strlen($r['end']) >= 10 ? substr($r['end'], 0, 10) : $r['start'], $tz))->modify('+1 day');
        return [$a->getTimestamp(), $b->getTimestamp()];
    }
    $a = new DateTimeImmutable($r['start']);
    $b = $r['end'] ? new DateTimeImmutable($r['end']) : $a->modify('+2 hours');
    return [$a->getTimestamp(), max($b->getTimestamp(), $a->getTimestamp() + 60)];
}

/**
 * How soon Bruno must act on a Precisa de você row (Bruno 2026-12-22: "preciso saber das prioridades").
 *   urgente: Saúde red, a stuck task, a post the client blocked; a change / adjustment / conflict / reschedule ≤ 48 h away
 *   hoje:    late posts, the other client requests, changes / adjustments / conflicts ≤ 7 days away
 *   depois:  changes / adjustments / conflicts further away
 */
function admin_priority(string $kind, ?string $when, DateTimeImmutable $now): string {
    if (in_array($kind, ['saude', 'travou', 'bloqueado', 'stories'], true)) return 'urgente';
    if ($kind === 'atrasado') return 'hoje';
    if ($when === null) return 'hoje';
    $t = strlen($when) === 10 ? new DateTimeImmutable($when, new DateTimeZone(PAINEL_TZ)) : new DateTimeImmutable($when);
    $h = ($t->getTimestamp() - $now->getTimestamp()) / 3600;
    if ($h <= 48) return 'urgente';
    if (in_array($kind, ['pedido', 'enquete'], true) || $h <= 7 * 24) return 'hoje';
    return 'depois';
}

/** The admin's Hoje + Precisa de você (6.3). */
function admin_hoje(): array {
    [$posts, $recs, $brands] = admin_all();
    $now = painel_now();
    $today = $now->format('Y-m-d');
    $brandName = array_column($brands, 'name', 'key');
    $paused = painel_paused_ids();
    $row = fn ($p) => ['id' => $p['id'], 'title' => $p['title'], 'brand' => $p['brand'], 'start' => $p['date'],
        'platforms' => $p['platforms'], 'status' => $p['status'], 'approval' => $p['approval'], 'paused' => isset($paused[$p['id']])];

    $todayPosts = array_values(array_map($row, array_filter($posts, fn ($p) => $p['date'] !== null && substr($p['date'], 0, 10) === $today)));
    usort($todayPosts, fn ($a, $b) => strcmp($a['start'], $b['start']));
    $todayRecs = [];
    foreach ($recs as $r) {
        if (!$r['start']) continue;
        $from = substr($r['start'], 0, 10);
        $to = $r['end'] ? substr($r['end'], 0, 10) : $from;
        if ($from <= $today && $today <= $to) $todayRecs[] = ['id' => $r['id'], 'title' => $r['title'], 'brand' => $r['brand'],
            'start' => $r['start'], 'end' => $r['end'], 'status' => $r['status']];
    }
    usort($todayRecs, fn ($a, $b) => strcmp($a['start'], $b['start']));

    $needs = [];
    $need = function (string $kind, string $key, string $title, string $detail, ?string $brand = null, ?string $notion = null, ?string $to = null, ?string $when = null) use (&$needs, $now) {
        $needs[] = ['kind' => $kind, 'key' => $key, 'title' => $title, 'detail' => $detail, 'brand' => $brand, 'notionUrl' => $notion, 'to' => $to,
            'when' => $when, 'priority' => admin_priority($kind, $when, $now)];
    };
    $saude = painel_saude();
    foreach ($saude['checks'] as $c) {
        if ($c['state'] === 'vermelho' && $c['key'] !== 'tarefas') $need('saude', $c['key'], PAINEL_SAUDE_LABEL[$c['key']], $c['detail']);
    }
    $queue = array_column(painel_tasks_list()['tasks'], null, 'id');
    foreach ($saude['travou'] as $t) $need('travou', 'travou:' . $t['id'], $t['title'], isset($queue[$t['id']]['erro']) ? 'Parou: ' . $queue[$t['id']]['erro'] : 'Tarefa travou.');
    foreach (painel_tasks_precisa() as $t) $need('travou', 'precisa:' . $t['id'], $t['titulo'], 'Pergunta: ' . $t['erro']);

    // date conflicts: two recordings (any brands) at the same time, today … +30 days
    $limit = $now->setTime(0, 0)->modify('+' . ADMIN_CONFLICT_DAYS . ' days')->getTimestamp();
    $spans = [];
    foreach ($recs as $r) {
        $sp = admin_rec_span($r);
        if ($sp && $sp[1] > $now->setTime(0, 0)->getTimestamp() && $sp[0] < $limit) $spans[] = [$r, $sp];
    }
    usort($spans, fn ($a, $b) => $a[1][0] <=> $b[1][0]);
    for ($i = 0; $i < count($spans); $i++) {
        for ($j = $i + 1; $j < count($spans) && $spans[$j][1][0] < $spans[$i][1][1]; $j++) {
            [$a] = $spans[$i];
            [$b] = $spans[$j];
            if ($a['id'] === $b['id']) continue;
            $when = (new DateTimeImmutable('@' . max($spans[$i][1][0], $spans[$j][1][0])))->setTimezone(new DateTimeZone(PAINEL_TZ));
            $need('conflito', "conflito:{$a['id']}:{$b['id']}", "{$a['title']} × {$b['title']}",
                'Duas gravações ao mesmo tempo · ' . $when->format('d/m') . (strlen($a['start']) > 10 && strlen($b['start']) > 10 ? ' ' . $when->format('H:i') : ''),
                $a['brand'], painel_notion_url($a['id']), null, $when->format('Y-m-d\TH:i:sP'));
        }
    }
    // 6.5: two posts of one brand < 1 h apart; a week short of / over the brand's target; a recording × Bruno's agenda
    $hm = fn (int $ts) => painel_at_local($ts)->format('d/m H:i');
    foreach (painel_conflicts_same_time($posts, $now) as $c) {
        $need('conflito', "conflito:{$c['a']['id']}:{$c['b']['id']}", "{$c['a']['title']} × {$c['b']['title']}",
            'Dois posts de ' . ($brandName[$c['a']['brand']] ?? 'uma marca') . ' quase no mesmo horário · ' . $hm($c['at']),
            $c['a']['brand'], painel_notion_url($c['a']['id']), null, painel_at_local($c['at'])->format('Y-m-d\TH:i:sP'));
    }
    $metas = painel_metas();
    foreach (painel_conflicts_quota($posts, $metas, $now) as $q) {
        $diff = $q['count'] - $q['target'];
        $wk = (new DateTimeImmutable($q['monday']))->format('d/m');
        $need('cota', "cota:{$q['brand']}:{$q['monday']}", ($brandName[$q['brand']] ?? 'Marca') . " · semana de $wk",
            "{$q['count']} de {$q['target']} posts · " . ($diff < 0 ? 'faltam ' . -$diff : abs($diff) . ' a mais'),
            $q['brand'], null, "/admin/planejamento?marca={$q['brand']}&mes=" . substr(painel_add_days($q['monday'], 3), 0, 7) . "&semana={$q['monday']}", $q['monday']);
    }
    $busy = painel_json_read(painel_data_dir() . '/gcal_busy.json', [], false)['events'] ?? [];
    foreach (painel_conflicts_agenda($recs, $busy, 'admin_rec_span', $now) as $c) {
        $need('conflito', 'agenda:' . $c['rec']['id'] . ':' . substr(sha1($c['event']['start'] . $c['event']['title']), 0, 8),
            "{$c['rec']['title']} × {$c['event']['title']}", 'Choca com a sua agenda · ' . $hm($c['at']),
            $c['rec']['brand'], painel_notion_url($c['rec']['id']), null, painel_at_local($c['at'])->format('Y-m-d\TH:i:sP'));
    }

    $byId = array_column($posts, null, 'id');
    foreach (painel_pub_stuck() as $id => $why) {   // 6.8: until Bruno moves it out of Travou
        $p = $byId[$id] ?? null;
        if ($p !== null && $p['status'] === 'Travou') $need('travou', "publicar:$id", $p['title'], $why ?: 'Não foi publicado.', $p['brand'], painel_notion_url($id), '/admin/quadro?status=Travou', $p['date']);
    }
    foreach (painel_stories_rows() as $s) {   // Stories that must be live by a fixed hour (lib/stories.php)
        if (isset($brandName[$s['brand']])) $need('stories', "stories:{$s['brand']}:{$s['dia']}", 'Stories de ' . ($s['dia'] === $today ? 'hoje' : 'amanhã'), $s['detalhe'], $s['brand'], null, "/admin/calendario?dia={$s['dia']}");
    }
    foreach (painel_changed_rows() as $ch) {
        $p = $byId[$ch['post']] ?? null;
        if ($p === null) continue;
        $need('mudou', "mudou:{$p['id']}", $p['title'], "Mudou {$ch['what']} depois de aprovado: precisa aprovar de novo", $p['brand'], painel_notion_url($p['id']), null, $p['date']);
    }
    $byStatus = fn ($st) => array_filter($posts, fn ($p) => $p['status'] === $st);
    foreach ($byStatus('Atrasado') as $p) $need('atrasado', "atrasado:{$p['id']}", $p['title'], 'Atrasado', $p['brand'], painel_notion_url($p['id']), '/admin/quadro?status=Atrasado', $p['date']);
    foreach ($byStatus('Bloqueado') as $p) $need('bloqueado', "bloqueado:{$p['id']}", $p['title'], 'Bloqueado', $p['brand'], painel_notion_url($p['id']), '/admin/quadro?status=Bloqueado', $p['date']);
    $soon = $now->modify('+2 days')->getTimestamp();
    foreach (array_filter($posts, fn ($p) => in_array($p['status'], PAINEL_APPROVED_STATUS, true) && strlen((string) $p['date']) === 10) as $p) {   // the time was cleared in Notion
        if ($p['date'] >= $today && strtotime($p['date']) < $soon && painel_post_auto(['date' => "{$p['date']}T00:00"] + $p, (string) $p['brand'])) {
            $need('agendar', "agendar:{$p['id']}", $p['title'], 'Aprovado, mas sem horário: assim não sai', $p['brand'], painel_notion_url($p['id']), null, $p['date']);
        }
    }
    foreach ($byStatus('Para aprovar') as $p) {
        if ($p['approval'] === 'Aprovado' && painel_reopen_get($p['id']) === null && painel_post_auto($p, (string) $p['brand'])
            && ($t = strtotime($p['date'])) > $now->getTimestamp() && $t < $soon) {
            $need('agendar', "agendar:{$p['id']}", $p['title'], 'Aprovado, mas sem agendar: assim não sai', $p['brand'], painel_notion_url($p['id']), null, $p['date']);
        }
        if ($p['approval'] === 'Ajuste pedido') $need('ajuste', "ajuste:{$p['id']}", $p['title'], 'O cliente pediu ajuste', $p['brand'], painel_notion_url($p['id']), null, $p['date']);
    }
    foreach (painel_combinar_needs() as [$kind, $id, $title, $detail, $b, $when]) {   // 6.11: the client answered an idea or a date
        if (isset($brandName[$b])) $need($kind, "$kind:$id", $title, $detail, $b, null, '/admin/planejamento?marca=' . $b, $when);
    }
    foreach (painel_admin_requests() as $r) {
        $need('pedido', "pedido:{$r['id']}", $r['title'], ($r['kind'] === 'remarcacao' ? 'Remarcação pedida' : 'Gravação pedida') . ' · ' . $r['brand'],
            array_search($r['brand'], $brandName, true) ?: null, $r['notionUrl'], '/admin/precisa#pedidos', $r['start']);
    }

    // 6.4 (Bruno): priority order — urgente, hoje, depois; inside each, undated first (system problems, requests), then
    // the soonest; kind order kept
    $rank = ['urgente' => 0, 'hoje' => 1, 'depois' => 2];
    $i = 0;
    foreach ($needs as &$n) $n['_i'] = $i++;
    unset($n);
    usort($needs, fn ($a, $b) => [$rank[$a['priority']], $a['when'] === null ? 0 : 1, (string) $a['when'], $a['_i']]
        <=> [$rank[$b['priority']], $b['when'] === null ? 0 : 1, (string) $b['when'], $b['_i']]);
    foreach ($needs as &$n) {   // the pictures of the posts a row is about; a weekly goal: that week's posts + how many are missing
        unset($n['_i']);
        [$kind, $a, $b] = explode(':', $n['key']) + ['', '', ''];
        $of = $n['kind'] === 'cota'
            ? array_filter($posts, fn ($p) => $p['brand'] === $a && $p['date'] !== null && ($d = substr($p['date'], 0, 10)) >= $b && $d <= painel_add_days($b, 6))
            : array_filter([$byId[$a] ?? null, $kind === 'conflito' ? $byId[$b] ?? null : null]);
        usort($of, fn ($x, $y) => strcmp((string) $x['date'], (string) $y['date']));
        $n['fotos'] = array_map('painel_post_foto', array_slice($of, 0, 4));
        $n['vagas'] = $n['kind'] === 'cota' ? max(0, ($metas[$a] ?? 0) - count($of)) : 0;
        // the row's own buttons: Retomar, and "Já fiz à mão" when it isn't a search
        $q = $n['kind'] === 'travou' && in_array($kind, ['travou', 'precisa'], true) ? $queue[$a] ?? null : null;
        $n['tarefa'] = $q ? ['id' => $q['id'], 'mao' => !in_array($q['tipo'], PAINEL_TASK_KINDS, true)] : null;
    }
    unset($n);
    $board = admin_board();
    $count = array_column(array_map(fn ($c) => [$c['status'], count($c['items'])], $board['columns']), 1, 0);
    $kpis = array_map(fn ($st) => ['status' => $st, 'count' => $count[$st] ?? 0], ADMIN_KPIS);
    $tasks = painel_tasks_mine($queue);   // only Bruno's own: the computer's show in Fluxograma, and here in needs when they stop
    return [
        'today' => $today,
        'banner' => ['posts' => count($todayPosts), 'todo' => count($needs) + count($tasks),
            'urgent' => count(array_filter($needs, fn ($n) => $n['priority'] === 'urgente'))],
        'kpis' => $kpis,
        'posts' => $todayPosts,
        'recordings' => $todayRecs,
        'tasks' => $tasks,
        'needs' => $needs,
        'saude' => $saude['checks'],
        'brands' => $brands,
    ];
}

/** POST pausar: Pausar on / off for one post (any client's). Only the panel's store: Notion is not touched. */
function admin_pause(array $admin, string $id, mixed $on): never {
    if (!preg_match('/^[0-9a-f]{32}\z/', $id) || !is_bool($on)) painel_error('parametro_invalido');
    [$posts] = admin_all();
    $p = null;
    foreach ($posts as $x) if ($x['id'] === $id) $p = $x;
    if ($p === null) painel_error('nao_encontrado');
    painel_pause_set($id, $on);
    painel_audit($admin, $on ? 'admin_pausar' : 'admin_retomar', $id, 'ok');
    painel_json(200, ['result' => 'ok', 'message' => $on ? 'Pausado: este post não será publicado até você retomar.' : 'Retomado: o post volta a seguir a agenda.',
        'item' => ['id' => $id, 'paused' => $on]]);
}

/** POST status: one Posts page, any client (Bruno's own write, like editing in Notion). */
function admin_set_status(array $admin, string $id, mixed $status): never {
    if (!preg_match('/^[0-9a-f]{32}\z/', $id) || !is_string($status) || !in_array($status, ADMIN_STATUSES, true)) {
        painel_error('parametro_invalido');
    }
    try {
        $page = notion_request('GET', "/pages/$id");
    } catch (NotionError $e) {
        if (!in_array($e->status, [400, 404], true)) throw $e;
        $page = null;
    }
    $ds = painel_id(painel_config()['data_sources']['Posts'] ?? '');
    if ($page === null || !empty($page['in_trash']) || painel_id($page['parent']['data_source_id'] ?? '') !== $ds) {
        painel_audit($admin, 'admin_status', $id, 'nao_encontrado');
        painel_error('nao_encontrado');
    }
    $updated = notion_update_page($id, [P('Status') => ['select' => ['name' => $status]]]);
    foreach (ids_of(prop($page, 'Cliente', 'relation', 'Posts')) as $cid) painel_cache_expire('posts_' . painel_id($cid));
    // 6.4: Bruno's approval alone is enough; moving it back before approval takes the approval away
    $live = painel_post_row(isset($updated['properties']) ? $updated : $page);
    if (in_array($status, PAINEL_APPROVED_STATUS, true)) painel_approval_record($id, ['date' => $live['date'], 'driveUrl' => $live['driveUrl']], 'bruno');
    elseif (in_array($status, PAINEL_BEFORE_APPROVAL, true)) painel_approval_forget($id);
    painel_reopen_forget($id);   // Bruno chose a Status: nothing to bring back
    painel_audit($admin, 'admin_status', $id, 'ok');
    $row = isset($updated['properties']) ? painel_post_row($updated) : null;
    painel_json(200, ['result' => 'ok', 'message' => "Status: $status. O Notion já está atualizado.",
        'item' => ['id' => $id, 'status' => $row['status'] ?? $status, 'approved' => painel_post_approved($row ?? ['status' => $status] + $live)]]);
}

const ADMIN_PUSH_TEST = ['title' => 'Avisos ativados', 'body' => 'Você vai receber aqui os pedidos dos clientes.', 'url' => '/painel/admin', 'tag' => 'teste'];

function admin_list_without(string $id): array {
    return array_values(array_filter(painel_admin_requests(), fn ($r) => $r['id'] !== $id));   // Notion's query can lag
}

function admin_answer(array $admin, string $action, string $id, ?array $page, array $props = [], bool $trash = false): never {
    if ($page === null) {
        painel_audit($admin, "admin_$action", $id, 'ja_respondido');
        painel_json(200, ['result' => 'ja_respondido', 'message' => ADMIN_MESSAGES['ja_respondido'], 'requests' => admin_list_without($id)]);
    }
    $clients = ids_of(prop($page, 'Cliente', 'relation', 'Gravações'));
    if ($trash) {
        notion_request('PATCH', "/pages/$id", ['in_trash' => true]);
        foreach ($clients as $cid) painel_cache_remove('gravacoes_' . painel_id($cid), $id);
    } else {
        $updated = notion_update_page($id, $props);
        if (!isset($updated['properties']) || !painel_cache_sync_recording($updated)) {
            foreach ($clients as $cid) painel_cache_expire('gravacoes_' . painel_id($cid));
        }
        painel_events_answered($id, $action, $updated);   // 4.1: "O Bruno confirmou…" in the client's bell
    }
    painel_audit($admin, "admin_$action", $id, 'ok');
    painel_json(200, ['result' => 'ok', 'message' => ADMIN_MESSAGES[$action], 'requests' => admin_list_without($id)]);
}

/** {date, time?, minutes?} → Notion date value. 422 field "date" / "time" when invalid. */
function admin_date(array $b): array {
    $date = $b['date'] ?? null;
    if (!is_string($date) || !painel_valid_date($date)) painel_error('entrada_invalida', ['field' => 'date']);
    $time = $b['time'] ?? null;
    if ($time === null || $time === '') return ['start' => $date, 'end' => null];
    if (!is_string($time) || !preg_match('/^([01]\d|2[0-3]):[0-5]\d\z/', $time)) painel_error('entrada_invalida', ['field' => 'time']);
    $start = new DateTimeImmutable("$date $time", new DateTimeZone(PAINEL_TZ));
    $minutes = $b['minutes'] ?? null;
    if ($minutes !== null && (!is_int($minutes) || $minutes < 15 || $minutes > 720)) painel_error('entrada_invalida', ['field' => 'time']);
    return ['start' => $start->format('Y-m-d\TH:i:sP'), 'end' => $minutes ? $start->modify("+$minutes minutes")->format('Y-m-d\TH:i:sP') : null];
}

painel_run(function () {
    $admin = painel_admin_or_404();
    $m = painel_method(['GET', 'POST']);
    if ($m === 'GET') {
        [, $exp] = painel_require_admin();
        $view = $_GET['view'] ?? null;
        if ($view === 'clientes') painel_json(200, ['clients' => admin_clients_with_metas()]);
        if ($view === 'cliente') painel_json(200, admin_brand_view($_GET['brand'] ?? null, 'admin_cliente'));
        if ($view === 'quadro') painel_json(200, admin_board());
        if ($view === 'hoje') painel_json(200, admin_hoje());
        if ($view === 'datas') painel_json(200, admin_datas());
        if ($view === 'calendario') painel_json(200, admin_calendario());
        if ($view === 'planejamento') {
            $GLOBALS['PAINEL_CACHE_SWR'] = 86400;   // 6.9.3.6: show the last copy at once, read Notion after the answer
            painel_json(200, admin_planejamento($_GET['mes'] ?? null));
        }
        if ($view === 'revisao') painel_json(200, admin_revisao($_GET['semana'] ?? null));
        if ($view === 'meme_capa') painel_meme_capa($_GET['id'] ?? null);
        if ($view === 'memes') painel_json(200, admin_brand_view($_GET['brand'] ?? null, 'painel_memes_view'));
        if ($view === 'ideias') painel_json(200, painel_ideias_view(admin_active_brands()));   // 6.9.2.9
        if ($view === 'banco') {
            $GLOBALS['PAINEL_CACHE_SWR'] = 86400;
            painel_json(200, admin_banco());
        }
        if ($view === 'ideia_capa') painel_ideia_capa($_GET['o'] ?? null);
        if ($view === 'pesquisa') painel_json(200, admin_brand_view($_GET['brand'] ?? null, 'painel_pesquisa_view'));
        if ($view === 'fluxos') painel_json(200, painel_fluxos());
        if ($view === 'receitas') painel_json(200, painel_receitas_view(admin_active_brands()));
        if ($view === 'tarefas') painel_json(200, painel_tasks_list());
        if ($view === 'desempenho') painel_json(200, painel_met_view(admin_active_brands(), $_GET));
        if ($view === 'capa') painel_met_cover($_GET['id'] ?? null);
        if ($view === 'logo') painel_logo_serve($_GET['id'] ?? null);
        if ($view === 'item') {
            $item = admin_item($_GET['id'] ?? null);
            if ($item === null) painel_error('nao_encontrado');
            painel_json(200, $item);
        }
        if ($view === 'tarefa') {
            $id = $_GET['id'] ?? null;
            if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
            $row = painel_task_row(painel_tasks_db(), $id);
            if ($row === null) painel_error('nao_encontrado');
            painel_json(200, ['result' => 'ok', 'task' => painel_task_public($row)]);
        }
        if ($view !== null) painel_error('parametro_invalido');
        $v = painel_vapid();
        painel_json(200, [
            'requests' => painel_admin_requests(),
            'push' => ['enabled' => $v !== null, 'publicKey' => $v ? b64u($v['public']) : null],
            'expiresAt' => (new DateTimeImmutable("@$exp"))->setTimezone(new DateTimeZone(PAINEL_TZ))->format('Y-m-d\TH:i:sP'),
        ]);
    }

    painel_require_write_origin();
    $b = painel_json_body(PAINEL_WRITE_MAX_BODY);
    if ($b === null) painel_error('parametro_invalido');
    $action = $b['action'] ?? null;
    if ($action === 'login') {
        painel_admin_login($admin, $b['token'] ?? null, $b['pin'] ?? null);
        painel_json(200, ['ok' => true]);
    }
    if ($action === 'logout') {
        painel_admin_set_cookie('', time() - 3600);
        painel_json(200, ['ok' => true]);
    }

    [$admin] = painel_require_admin();
    if ($action === 'revisar_referencia') {
        painel_write_rate($admin, 'r', 300); // reversible internal decisions; separate from Notion write budget
        admin_task($admin, $action, $b);
    }
    if ($action === 'data' || $action === 'meta' || $action === 'numeros') {   // 6.5: the panel's own store only (never Notion) → its own, larger budget
        painel_write_rate($admin, 'd', ADMIN_DATAS_WRITE_LIMIT);
        if ($action === 'numeros') admin_numeros($admin, $b['brand'] ?? null, $b['on'] ?? null);
        if ($action === 'meta') admin_meta($admin, $b['brand'] ?? null, $b['perWeek'] ?? null);
        admin_data_answer($admin, $b['id'] ?? null, $b['decision'] ?? null, $b['brands'] ?? []);
    }
    if ($action === 'plano' || $action === 'plano_apagar') {   // 6.11 drafts: the panel's store only
        painel_write_rate($admin, 'd', ADMIN_DATAS_WRITE_LIMIT);
        admin_plano($admin, $action, $b);
    }
    if ($action === 'gravar_escolher' || $action === 'gravado') {   // 6.9.2.10: the panel's store only
        painel_write_rate($admin, 'd', ADMIN_DATAS_WRITE_LIMIT);
        admin_gravar($admin, $action, $b);
    }
    if ($action === 'meme_voto' || $action === 'memes_buscar') {   // 6.9.2: the panel's store only
        painel_write_rate($admin, $action === 'meme_voto' ? 'd' : 'm', $action === 'meme_voto' ? ADMIN_DATAS_WRITE_LIMIT : 20);
        admin_memes_write($admin, $action, $b);
    }
    if (in_array($action, ['videos_buscar', 'video_voto', 'busca_pronta', 'busca_pronta_apagar'], true)) {   // 6.9.2.9: the panel's store only
        painel_write_rate($admin, $action === 'videos_buscar' ? 'v' : 'd', $action === 'videos_buscar' ? 60 : ADMIN_DATAS_WRITE_LIMIT);
        admin_ideias_write($admin, $action, $b);
    }
    if (in_array($action, ['pesquisa_buscar', 'pesquisa_semanal', 'pauta_voto'], true)) {   // 6.9.6: the panel's store only
        painel_write_rate($admin, $action === 'pesquisa_buscar' ? 'm' : 'd', $action === 'pesquisa_buscar' ? 20 : ADMIN_DATAS_WRITE_LIMIT);
        admin_pesquisa_write($admin, $action, $b);
    }
    if (in_array($action, ['receita', 'receita_ligar', 'receita_apagar', 'receita_rodar'], true)) {   // 6.9.9
        painel_write_rate($admin, $action === 'receita_rodar' ? 'm' : 'd', $action === 'receita_rodar' ? 20 : ADMIN_DATAS_WRITE_LIMIT);
        admin_receitas_write($admin, $action, $b);
    }
    if (in_array($action, ['guardar', 'guardar_apagar', 'perfil', 'perfil_ativo', 'perfil_apagar', 'revisao_ordem', 'revisao_feita', 'plano_cliente', 'enquete', 'enquete_cancelar'], true)) {
        painel_write_rate($admin, 'd', ADMIN_DATAS_WRITE_LIMIT);   // the panel's store only
        admin_store_write($admin, $action, $b);
    }
    if ($action === 'tarefa_feito') {
        painel_write_rate($admin, 'd', ADMIN_DATAS_WRITE_LIMIT);
        admin_task($admin, $action, $b);
    }
    painel_write_rate($admin);
    if ($action === 'enquete_marcar') admin_poll_book($admin, $b['id'] ?? null);
    if ($action === 'plano_enviar') admin_plano_send($admin, $b['ids'] ?? null);
    if ($action === 'datas_salvar') admin_datas_save($admin);
    if (in_array($action, ['tarefa', 'retomar'], true)) admin_task($admin, $action, $b);
    $id = is_string($b['id'] ?? null) ? $b['id'] : '';
    switch ($action) {
        case 'status':
            admin_set_status($admin, $id, $b['status'] ?? null);
        case 'editar':
            admin_edit($admin, $id, $b);
        case 'agendar':
            admin_schedule($admin, $id, $b);
        case 'pausar':
            admin_pause($admin, $id, $b['on'] ?? null);
        case 'confirmar':
            $data = admin_date($b);
            $props = [P('Status') => ['select' => ['name' => 'Confirmada']], P('Data') => ['date' => $data]];
            if (array_key_exists('address', $b) && $b['address'] !== null) {
                $props[P('Endereço')] = ['rich_text' => notion_rich_text(painel_valid_text($b['address'], 300, false))];
            }
            admin_answer($admin, 'confirmar', $id, painel_admin_pending_page($id), $props);
        case 'manter':
            $page = painel_admin_pending_page($id);
            $isReschedule = $page && (prop($page, 'Status', 'select', 'Gravações')['name'] ?? '') === 'Pedido de remarcação';
            admin_answer($admin, 'manter', $id, $isReschedule ? $page : null, [P('Status') => ['select' => ['name' => 'Confirmada']]]);
        case 'recusar':
            $page = painel_admin_pending_page($id);
            $isNew = $page && (prop($page, 'Status', 'select', 'Gravações')['name'] ?? '') === 'Solicitada pelo cliente';
            admin_answer($admin, 'recusar', $id, $isNew ? $page : null, [], true);
        case 'push_subscribe':
            if (painel_vapid() === null) painel_error('nao_encontrado');
            $sub = painel_push_valid_sub($b['subscription'] ?? null);
            if ($sub === null) painel_error('parametro_invalido');
            painel_push_subscribe(PAINEL_ADMIN_ID, $sub);
            painel_audit($admin, 'push_ativar', '-', 'ok');
            painel_json(200, ['ok' => true]);
        case 'push_unsubscribe':
            $endpoint = $b['endpoint'] ?? null;
            if (!is_string($endpoint) || strlen($endpoint) > 1000) painel_error('parametro_invalido');
            painel_push_unsubscribe(PAINEL_ADMIN_ID, $endpoint);
            painel_audit($admin, 'push_desativar', '-', 'ok');
            painel_json(200, ['ok' => true]);
        case 'push_test':
            if (painel_vapid() === null) painel_error('nao_encontrado');
            $r = painel_push_to_login(PAINEL_ADMIN_ID, ADMIN_PUSH_TEST);
            painel_audit($admin, 'push_teste', '-', $r['sent'] ? 'ok' : 'nenhum');
            painel_json(200, ['sent' => $r['sent']]);
    }
    painel_error('parametro_invalido');
});
