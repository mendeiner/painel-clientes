<?php
// "Postar" (Hoje → Postar): a Story or a Reel. Bruno's session only. Rules and storage: lib/envios.php.
//   GET                                      → {marcas:[{key,name,color}], envios:[Envio…]}   marcas = Instagram connected
//   POST ?op=inicio   {key, brand, tamanho, titulo?, quando|null, formato?: story|reel, legenda?, capa?: <size of the cover>}  → {id, recebido, capa, parte}    same key = resume, never a second one
//   POST ?op=parte&id=&de=<byte>   body: the raw piece, up to 1 MB  → {recebido}
//        …&capa=1 = a piece of the Reel's cover (JPG)
//   POST ?op=fim      {id}                    → {envio}   the approved post is made; the cron publishes it
//   POST ?op=horario  {id, quando|null}       → {envio}   null = now
//   POST ?op=cancelar {id}                    → {id}
//   quando: "YYYY-MM-DDTHH:MM" (São Paulo). Envio: {id, brand, titulo, formato, video, quando, estado, erro, link, post}
declare(strict_types=1);
require __DIR__ . '/lib/admin.php';
require __DIR__ . '/lib/envios.php';
require __DIR__ . '/lib/publicar.php';

/** Brand key → {name, color, notion} of the active brands whose Instagram is connected. */
function postar_brands(): array {
    $ig = painel_ig_accounts();
    $out = [];
    foreach (painel_clients()['data'] as $c) {
        if (!$c['active'] || $c['token'] === '' || $c['conta'] !== null) continue;   // the logins, each with its brands
        foreach (painel_account_brands($c) as $b) if (isset($ig[$b['id']])) $out[$b['id']] = ['name' => $b['name'], 'color' => $b['color'], 'notion' => $b['notionId']];
    }
    return $out;
}

painel_run(function () {
    painel_admin_or_404();
    $m = painel_method(['GET', 'POST']);
    if ($m === 'GET') {
        painel_require_admin();
        $brands = [];
        foreach (postar_brands() as $k => $b) $brands[] = ['key' => $k, 'name' => $b['name'], 'color' => $b['color']];
        painel_json(200, ['marcas' => $brands, 'envios' => painel_envio_list()]);
    }
    painel_require_write_origin();
    [$admin] = painel_require_admin();
    $op = $_GET['op'] ?? null;

    if ($op === 'parte') {   // no hourly limit: bounded by the size declared at the start
        [$id, $from] = [$_GET['id'] ?? null, $_GET['de'] ?? null];
        if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id) || !is_string($from) || !preg_match('/^\d{1,10}\z/', $from)) painel_error('parametro_invalido');
        $r = painel_envio_row($id) ?? painel_error('nao_encontrado');
        if ($r['estado'] === 'cancelado') painel_envio_refuse('Este envio foi cancelado.', 409);
        painel_json(200, ['recebido' => painel_envio_part($r, (int) $from, (string) file_get_contents('php://input', false, null, 0, PAINEL_ENVIO_PART + 1), ($_GET['capa'] ?? null) === '1')]);
    }

    painel_write_rate($admin, 'e', 200);
    $b = painel_json_body() ?? painel_error('parametro_invalido');
    if ($op === 'inicio') {
        $r = painel_envio_start($b, array_keys(postar_brands()));
        painel_audit($admin, 'postar_inicio', $r['id'], 'ok');
        painel_json(200, ['id' => $r['id'], 'recebido' => $r['estado'] === 'recebendo' ? painel_envio_size($r['id']) : (int) $r['tamanho'], 'capa' => $r['estado'] === 'recebendo' ? painel_envio_size($r['id'], true) : (int) $r['capa'], 'parte' => PAINEL_ENVIO_PART]);
    }
    $id = $b['id'] ?? null;
    if (!is_string($id) || !preg_match('/^[0-9a-f]{16}\z/', $id)) painel_error('parametro_invalido');
    $r = painel_envio_row($id) ?? painel_error('nao_encontrado');
    if ($op === 'fim') {
        $brand = postar_brands()[$r['brand']] ?? painel_error('nao_encontrado');
        $r = painel_envio_finish($r, $brand['name'], $brand['notion']);
    } elseif ($op === 'horario') {
        if (!array_key_exists('quando', $b)) painel_error('parametro_invalido');
        $r = painel_envio_quiet(fn () => painel_envio_move($r, $b['quando']));
    } elseif ($op === 'cancelar') {
        painel_envio_quiet(fn () => painel_envio_cancel($r));
        painel_audit($admin, 'postar_cancelar', $id, 'ok');
        painel_json(200, ['id' => $id]);
    } else {
        painel_error('parametro_invalido');
    }
    painel_audit($admin, "postar_$op", $r['post'], 'ok');
    painel_json(200, ['envio' => painel_envio_public($r)]);
});
