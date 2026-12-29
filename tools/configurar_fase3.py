#!/usr/bin/env python3
"""Configura a Fase 3 no private/secrets.json. Nunca imprime senhas nem chaves. Guia: docs/FASE3_SETUP.md.

  python tools/configurar_fase3.py status            # o que já está configurado (sim / não)
  python tools/configurar_fase3.py chaves            # cria a chave do cron e as chaves dos avisos no celular (se faltam)
  python tools/configurar_fase3.py email --de painel@brunoedita.com.br --para SEU@EMAIL
                                                     # pede a senha da caixa, manda um e-mail de teste e salva
  python tools/configurar_fase3.py google CHAVE.json ID_DA_AGENDA
                                                     # lê a chave da conta de serviço, cria e apaga um evento de teste, salva
  python tools/configurar_fase3.py copiar-cron-key   # copia a chave do cron (para colar no cron-job.org)
  python tools/configurar_fase3.py admin             # sua página "Pedidos": pede um PIN de 4 dígitos, cria o seu link
                                                     # (se ainda não existe) e o copia. --novo-link troca o link
  python tools/configurar_fase3.py copiar-link-admin # copia o seu link de novo (para abrir no celular)
  python tools/configurar_fase3.py instagram "MARCA" # 6.8: pede o token do Instagram dessa marca, confere a conta e salva.
                                                     # Liga também as regras automáticas dela. --desligar tira a conta
  python tools/configurar_fase3.py relogio-reserva   # 3.2: cria a chave do relógio reserva (GitHub) e a copia
  python tools/configurar_fase3.py stories "MARCA" --ate 12:00 --dias 2,3,4,5,6,7 [--fechado 2026-12-31:2027-01-04]
                                                     # avisa quando os stories do dia não vão estar no ar até essa hora
                                                     # (1 = segunda … 7 = domingo). --desligar tira a regra

  --sem-teste   salva sem o teste online (email / google)

Depois de mudar algo: Launcher → "Enviar segredos" (manda o secrets.json para o servidor).
Se o secrets.json ficar inválido para o deploy, a versão anterior é restaurada.
"""
import datetime
import getpass
import json
import os
import secrets as rnd
import shutil
import subprocess
import sys
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
sys.stderr.reconfigure(encoding="utf-8", errors="replace")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SECRETS = os.environ.get("PAINEL_SECRETS_FILE") or os.path.join(ROOT, "private", "secrets.json")
PHP = [os.path.join(ROOT, "tools", "php", "php.exe"), "-c", os.path.join(ROOT, "tools", "php", "php.ini")]
SMTP_HOST = "smtp-vip.kinghost.net"   # smtp.brunoedita.com.br é um apelido dele; o certificado só vale para *.kinghost.net
SITE = "https://brunoedita.com.br/painel/api/cron.php"
ADMIN_URL = "https://brunoedita.com.br/painel/a/"
WEAK_PINS = {"1234", "4321", "0123", "3210", "1212", "2580", "1122", "1004", "2000", "2026", "2027"}

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import deploy_ftp  # noqa: E402  (valida o secrets.json do mesmo jeito que o deploy)


def fail(msg):
    print(f"✗ {msg}")
    sys.exit(1)


def load():
    if not os.path.isfile(SECRETS):
        fail("private/secrets.json não existe (veja docs/NOTION_SETUP.md, Passo 5).")
    return json.load(open(SECRETS, encoding="utf-8"))


def save(data):
    """Grava e confere com a mesma validação do deploy. Se não passar, volta o arquivo anterior."""
    backup = SECRETS + ".antes"
    shutil.copyfile(SECRETS, backup)
    with open(SECRETS, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    try:
        deploy_ftp.secrets_payload(SECRETS)
    except deploy_ftp.DeployError as e:
        shutil.copyfile(backup, SECRETS)
        os.remove(backup)
        fail(f"não salvei: {e}")
    os.remove(backup)


def php(code, stdin_obj):
    """Roda PHP com o código do próprio painel (public/api/lib). A configuração vai pela entrada, nunca pela linha de comando."""
    env = dict(os.environ)
    r = subprocess.run(PHP + ["-r", code], input=json.dumps(stdin_obj), capture_output=True, text=True,
                       encoding="utf-8", errors="replace", cwd=ROOT, env=env, timeout=60)
    return r.returncode, (r.stdout + r.stderr).strip()


def opt(args, name, default=None):
    if name in args:
        i = args.index(name)
        if i + 1 >= len(args):
            fail(f"falta o valor de {name}")
        v = args[i + 1]
        del args[i:i + 2]
        return v
    return default


# ── comandos ────────────────────────────────────────────────────────────────

def cmd_status(args):
    d = load()
    ae = d.get("alert_email") or {}
    rows = [
        ("Notion (token + bancos)", bool(d.get("notion_token")) and bool((d.get("data_sources") or {}).get("Clientes"))),
        ("Chave do cron (3.2)", len(str(d.get("cron_key") or "")) >= 32),
        ("E-mail de avisos para você (3.1)", bool(ae.get("to") and ae.get("from") and (ae.get("smtp_pass") or ae.get("transport") == "mail"))),
        ("Avisos no celular / VAPID (3.3, 3.4)", bool((d.get("vapid") or {}).get("private"))),
        ("Google Agenda (3.5)", bool((d.get("google") or {}).get("private_key"))),
        (f"Instagram (6.8), {len(d.get('instagram') or {})} conta(s)", bool(d.get("instagram"))),
        ("Sua página de pedidos, link + PIN (3.6)", bool((d.get("admin") or {}).get("token"))),
    ]
    for name, ok in rows:
        print(f"  {'✓' if ok else '·'} {name}: {'sim' if ok else 'não'}")
    print("\nO servidor só usa o que foi enviado com \"Enviar segredos\". Confira lá: tools/check_live.py (linha \"Fase 3\").")


def cmd_chaves(args):
    d = load()
    added = []
    if len(str(d.get("cron_key") or "")) < 32:
        d["cron_key"] = rnd.token_urlsafe(36)
        added.append("chave do cron")
    if not (d.get("vapid") or {}).get("private"):
        code = ('require "public/api/lib/webpush.php"; $k = painel_p256_new();'
                ' echo json_encode(["public" => b64u($k["public"]), "private" => b64u($k["d"])]);')
        rc, out = php(code, {})
        if rc != 0:
            fail(f"não consegui gerar as chaves VAPID: {out[-300:]}")
        k = json.loads(out)
        d["vapid"] = {"public": k["public"], "private": k["private"], "subject": "https://brunoedita.com.br"}
        added.append("chaves dos avisos no celular (VAPID)")
    if not added:
        print("✓ As chaves já existem. Nada mudou (trocar a VAPID desligaria os avisos de todos os celulares).")
        return
    save(d)
    print("✓ Criado: " + ", ".join(added) + ". Valores não mostrados.")


EMAIL_TEST = r'''
require "public/api/lib/mail.php";
if ($ca = getenv("PAINEL_TEST_SMTP_CA")) $GLOBALS["PAINEL_TEST_SMTP_CA"] = $ca;   // só nos testes (tools/test_fase3_setup.py)
$c = json_decode(stream_get_contents(STDIN), true);
try { [$s, $t] = painel_alert_message("teste", []); painel_mail_send($c, $s, $t); echo "OK"; }
catch (Throwable $e) { echo $e->getMessage(); exit(1); }
'''


def cmd_email(args):
    skip = "--sem-teste" in args
    args = [a for a in args if a != "--sem-teste"]
    d = load()
    old = d.get("alert_email") or {}
    frm = opt(args, "--de", old.get("from"))
    to = opt(args, "--para", old.get("to"))
    host = opt(args, "--host", old.get("smtp_host") or SMTP_HOST)
    port = int(opt(args, "--porta", old.get("smtp_port") or 587))
    if args:
        fail(f"opção desconhecida: {args[0]} (nada foi feito)")
    if not frm or "@" not in frm or not to or "@" not in to:
        fail("use: email --de painel@brunoedita.com.br --para SEU@EMAIL")
    if sys.stdin.isatty():
        pw = getpass.getpass(f"Senha da caixa {frm} (não aparece na tela): ")
    else:
        pw = sys.stdin.readline().rstrip("\r\n")
    if not pw:
        fail("senha vazia (nada foi feito)")
    cfg = {"to": to, "from": frm, "from_name": old.get("from_name") or "Painel brunoedita", "transport": "smtp",
           "smtp_host": host, "smtp_port": port, "smtp_user": frm, "smtp_pass": pw}
    if not skip:
        print(f"Mandando um e-mail de teste de {frm} para {to} por {host}:{port} (TLS verificado)…")
        rc, out = php(EMAIL_TEST, cfg)
        if rc != 0 or not out.endswith("OK"):
            fail(f"o teste falhou, nada foi salvo: {out[-300:]}")
        print("✓ Enviado. Confira se chegou na CAIXA DE ENTRADA (não no spam).")
    d["alert_email"] = cfg
    save(d)
    print("✓ Salvo em private/secrets.json. Agora: Launcher → \"Enviar segredos\".")


GOOGLE_TEST = r'''
require "public/api/lib/gcal.php";
$g = json_decode(stream_get_contents(STDIN), true);
try {
    $token = painel_gcal_token($g);
    $cal = painel_google_base("calendar") . "/calendars/" . rawurlencode($g["calendar_id"]) . "/events";
    $day = new DateTimeImmutable("tomorrow");
    [$code, $ev] = painel_gcal_http("POST", $cal, ["summary" => "Teste do painel (pode apagar)",
        "start" => ["date" => $day->format("Y-m-d")], "end" => ["date" => $day->modify("+1 day")->format("Y-m-d")]], $token);
    if ($code !== 200) { echo "CRIAR $code " . ($ev["error"]["message"] ?? ""); exit(1); }
    [$code] = painel_gcal_http("DELETE", "$cal/" . rawurlencode($ev["id"]), null, $token);
    if ($code !== 204 && $code !== 200) { echo "APAGAR $code"; exit(1); }
    echo "OK";
} catch (Throwable $e) { echo $e->getMessage(); exit(1); }
'''


def cmd_google(args):
    skip = "--sem-teste" in args
    args = [a for a in args if a != "--sem-teste"]
    if len(args) != 2:
        fail("use: google CHAVE.json ID_DA_AGENDA   (nada foi feito)")
    path, cal = args
    try:
        k = json.load(open(path, encoding="utf-8"))
    except (OSError, ValueError) as e:
        fail(f"não consegui ler {path}: {type(e).__name__}")
    if k.get("type") != "service_account" or "@" not in str(k.get("client_email", "")) \
            or "PRIVATE KEY" not in str(k.get("private_key", "")):
        fail("esse arquivo não é a chave JSON de uma conta de serviço do Google (veja o guia, parte Google).")
    if not cal.strip() or " " in cal.strip():
        fail("ID da agenda inválido. Ele está em Google Agenda → Configurações da agenda → Integrar agenda.")
    g = {"client_email": k["client_email"], "private_key": k["private_key"], "calendar_id": cal.strip()}
    if not skip:
        print(f"Testando: a conta de serviço cria e apaga um evento \"Teste do painel\" em amanhã…")
        rc, out = php(GOOGLE_TEST, g)
        if rc != 0 or not out.endswith("OK"):
            hint = ""
            if "CRIAR 404" in out:
                hint = f"\n  → A agenda não foi compartilhada com {g['client_email']}, ou o ID está errado."
            elif "CRIAR 403" in out:
                hint = "\n  → Compartilhada sem permissão de escrita: escolha \"Fazer alterações nos eventos\"."
            elif "token recusado" in out:
                hint = "\n  → Chave recusada pelo Google: baixe uma chave nova da conta de serviço."
            fail(f"o teste falhou, nada foi salvo: {out[-300:]}{hint}")
        print("✓ A conta de serviço consegue escrever na sua agenda (o evento de teste já foi apagado).")
    d = load()
    d["google"] = g
    save(d)
    print("✓ Salvo em private/secrets.json. Agora: Launcher → \"Enviar segredos\".")
    print("  Pode apagar o arquivo da chave baixado (ele ficou guardado só no secrets.json).")


def cmd_copiar(args):
    d = load()
    key = str(d.get("cron_key") or "")
    if len(key) < 32:
        fail("não há chave do cron. Rode antes: python tools/configurar_fase3.py chaves")
    subprocess.run(["clip"], input=key.encode("ascii"), check=True)
    print("✓ Chave do cron copiada (não mostrada). No cron-job.org, cole no cabeçalho:")
    print(f"    Endereço: {SITE}")
    print("    Cabeçalho: X-Cron-Key = (colar)")


def ask_pin():
    if sys.stdin.isatty():
        a = getpass.getpass("PIN da sua página de pedidos, 4 dígitos (não aparece na tela): ")
        b = getpass.getpass("Repita o PIN: ")
        if a != b:
            fail("os dois PINs não batem (nada foi feito)")
        return a
    return sys.stdin.readline().strip()


def copy_admin_link(token):
    subprocess.run(["clip"], input=(ADMIN_URL + token).encode("ascii"), check=True)
    print("✓ Seu link foi copiado (não mostrado). Mande para você mesmo (ex.: WhatsApp \"Eu\") e abra no celular.")
    print("  Ele termina em /a/… Não mande para clientes: com ele + o PIN, alguém vê os pedidos de todos.")


def cmd_admin(args):
    new = "--novo-link" in args
    nocopy = "--sem-copiar" in args   # só nos testes (não mexe na área de transferência)
    args = [a for a in args if a not in ("--novo-link", "--sem-copiar")]
    if args:
        fail(f"opção desconhecida: {args[0]} (nada foi feito)")
    d = load()
    pin = ask_pin()
    if not (len(pin) == 4 and pin.isdigit() and pin.isascii()):
        fail("o PIN precisa ter 4 dígitos (nada foi feito)")
    if len(set(pin)) == 1 or pin in WEAK_PINS:
        fail("PIN fácil demais (repetido, sequência ou ano). Escolha outro (nada foi feito)")
    old = (d.get("admin") or {}).get("token") or ""
    token = old if old and not new else "".join(rnd.choice("ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789")
                                                  for _ in range(40))
    d["admin"] = {"token": token, "pin": pin}
    save(d)
    print("✓ Salvo em private/secrets.json" + (" (link novo: o antigo para de funcionar)" if old and new else "")
          + ". Agora: Launcher → \"Enviar segredos\".")
    if not nocopy:
        copy_admin_link(token)


def cmd_copiar_admin(args):
    token = (load().get("admin") or {}).get("token") or ""
    if not token:
        fail("ainda não há link. Rode antes: python tools/configurar_fase3.py admin")
    copy_admin_link(token)


def http_json(url, headers, body=None):
    req = urllib.request.Request(url, headers=headers, data=json.dumps(body).encode() if body is not None else None)
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        fail(f"{url.split('/')[2]} respondeu {e.code}" + (" (token recusado ou incompleto)" if e.code in (400, 401) else "") + ". Nada foi salvo.")
    except OSError as e:
        fail(f"sem resposta de {url.split('/')[2]} ({type(e).__name__}). Nada foi salvo.")


def brand_id(d, name):
    """O ID da marca no Notion pelo nome exato (só leitura)."""
    r = http_json(f"https://api.notion.com/v1/data_sources/{d['data_sources']['Clientes']}/query?filter_properties[]=title",
                  {"Authorization": f"Bearer {d['notion_token']}", "Notion-Version": d["notion_version"], "Content-Type": "application/json"},
                  {"page_size": 100})
    found = []
    for pg in r.get("results", []):
        title = next(("".join(x["plain_text"] for x in v["title"]) for v in pg["properties"].values() if v.get("type") == "title"), "")
        if title.strip().lower() == name.strip().lower():
            found.append(pg["id"].replace("-", ""))
    if len(found) != 1:
        fail(f"achei {len(found)} marcas com esse nome no Notion (precisa ser 1, nome exato). Nada foi salvo.")
    return found[0]


def escolher_conta(contas):
    """Um token pode abrir várias contas do mesmo BM, com nomes parecidos: Bruno sempre escolhe pelo @."""
    contas = [c for c in contas if str(c.get("id") or "").isdigit()]
    if not contas:
        fail("esse token não abre nenhuma conta do Instagram (nada foi salvo)")
    if not sys.stdin.isatty():
        fail("rode este comando no terminal, para escolher a conta (nada foi salvo)")
    print("  Contas que esse token abre:")
    for i, c in enumerate(contas, 1):
        print(f"    {i}. @{c.get('username')}")
    n = input("  Qual é a desta marca? (número, Enter = nenhuma) ").strip()
    if not n.isdigit() or not 1 <= int(n) <= len(contas):
        fail("nada foi salvo")
    return str(contas[int(n) - 1]["id"])


def cmd_instagram(args):
    off = "--desligar" in args
    marca = opt(args, "--marca-id")   # só nos testes, com --conta: nada vai para a internet
    conta = opt(args, "--conta")
    args = [a for a in args if a != "--desligar"]
    if len(args) != (0 if marca else 1) or (args and args[0].startswith("--")):
        fail('use: instagram "NOME DA MARCA" [--desligar]   (nada foi feito)')
    d = load()
    marca = marca or brand_id(d, args[0])
    accounts, rules = dict(d.get("instagram") or {}), list(d.get("pipeline_brands") or [])
    if off:
        if marca not in accounts:
            fail("essa marca não tem conta do Instagram ligada (nada foi feito)")
        del accounts[marca]
        d["instagram"] = accounts
        save(d)
        print("✓ Conta retirada. Vale depois de: Launcher → \"Enviar segredos\". As regras automáticas da marca continuam ligadas.")
        return
    token = getpass.getpass("Token do Instagram (não aparece na tela): ").strip() if sys.stdin.isatty() else sys.stdin.readline().strip()
    if len(token) < 20 or not token.isascii() or " " in token:
        fail("isso não parece um token (nada foi feito)")
    if conta is None:
        conta = escolher_conta(http_json("https://graph.facebook.com/v27.0/me/assigned_instagram_accounts?fields=id,username&limit=100",
                                         {"Authorization": f"Bearer {token}"}).get("data") or [])
    if any(m != marca and c.get("user_id") == conta for m, c in accounts.items()):
        fail("essa conta do Instagram já está ligada a outra marca (nada foi salvo)")
    accounts[marca] = {"user_id": conta, "token": token}
    d["instagram"] = accounts
    d["pipeline_brands"] = rules if marca in rules else rules + [marca]
    save(d)
    print("✓ Salvo em private/secrets.json (token não mostrado). Agora: Launcher → \"Enviar segredos\".")
    print("  A partir daí, para esta marca: post Aprovado ou Agendado com horário sai sozinho; o que passar da hora sem")
    print("  aprovação vira Atrasado; o que mudar depois de aprovado volta para Para aprovar.")


def cmd_relogio(args):
    nocopy = "--sem-copiar" in args   # só nos testes
    if [a for a in args if a != "--sem-copiar"]:
        fail("use: relogio-reserva   (nada foi feito)")
    d = load()
    if len(str(d.get("cron_key_github") or "")) < 32:
        d["cron_key_github"] = rnd.token_urlsafe(36)
        save(d)
        print("✓ Chave do relógio reserva criada (não mostrada). Agora: Launcher → \"Enviar segredos\".")
    else:
        print("✓ A chave do relógio reserva já existe. Nada mudou.")
    if not nocopy:
        subprocess.run(["clip"], input=d["cron_key_github"].encode("ascii"), check=True)
        print("✓ Copiada. No GitHub: Settings → Secrets and variables → Actions → New repository secret, nome CRON_KEY_GITHUB.")


def cmd_stories(args):
    off = "--desligar" in args
    args = [a for a in args if a != "--desligar"]
    marca = opt(args, "--marca-id")   # só nos testes: nada vai para a internet
    ate, dias, fechado = opt(args, "--ate", "12:00"), opt(args, "--dias", "1,2,3,4,5,6,7"), opt(args, "--fechado")
    if len(args) != (0 if marca else 1) or (args and args[0].startswith("--")) or not all(x.isdigit() for x in dias.split(",")):
        fail('use: stories "NOME DA MARCA" --ate 12:00 --dias 2,3,4,5,6,7 [--fechado DE:ATÉ] [--desligar]   (nada foi feito)')
    d = load()
    marca = marca or brand_id(d, args[0])
    rules = dict(d.get("stories_ate") or {})
    if off:
        rules.pop(marca, None)
    else:
        rules[marca] = {"ate": ate, "dias": sorted({int(x) for x in dias.split(",")}), "fechado": [p.split(":") for p in fechado.split(",")] if fechado else []}
    d["stories_ate"] = rules
    save(d)
    print("✓ Salvo. Agora: Launcher → \"Enviar segredos\".")


COMMANDS = {"status": cmd_status, "chaves": cmd_chaves, "email": cmd_email, "google": cmd_google,
            "copiar-cron-key": cmd_copiar, "admin": cmd_admin, "copiar-link-admin": cmd_copiar_admin,
            "instagram": cmd_instagram, "relogio-reserva": cmd_relogio, "stories": cmd_stories}

if __name__ == "__main__":
    a = sys.argv[1:]
    if not a or a[0] in ("-h", "--help", "/?"):
        print(__doc__)
        sys.exit(0)
    if a[0] not in COMMANDS:
        print(__doc__)
        fail(f"comando desconhecido: {a[0]} (nada foi feito)")
    COMMANDS[a[0]](a[1:])
