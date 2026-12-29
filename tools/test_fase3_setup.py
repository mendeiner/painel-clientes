#!/usr/bin/env python3
"""Testa tools/configurar_fase3.py num secrets.json TEMPORÁRIO (o real nunca é tocado) e com o SMTP falso.

  python tools/test_fase3_setup.py

Não testa: "copiar-cron-key" com chave (mexeria na área de transferência) e o teste online do Google (precisa da conta
real; o código do Google em si é testado por tools/test_gcal.py com um Google falso).
"""
import hashlib
import json
import os
import subprocess
import sys
import tempfile

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
from fake_smtp import FakeSMTP, text_of  # noqa: E402

FALHAS = []
REAL = os.path.join(ROOT, "private", "secrets.json")


def ok(name, cond, extra=""):
    print(f"  {'✓' if cond else '✗'} {name}" + (f"  ({extra})" if extra and not cond else ""))
    if not cond:
        FALHAS.append(name)


def digest(p):
    return hashlib.sha256(open(p, "rb").read()).hexdigest() if os.path.isfile(p) else None


def run(secrets, *args, stdin="", env=None):
    e = dict(os.environ, PAINEL_SECRETS_FILE=secrets, **(env or {}))
    r = subprocess.run([sys.executable, os.path.join(HERE, "configurar_fase3.py"), *args], input=stdin,
                       capture_output=True, text=True, encoding="utf-8", errors="replace", env=e, timeout=90)
    return r.returncode, r.stdout + r.stderr


def main():
    real_before = digest(REAL)
    tmp = tempfile.mkdtemp(prefix="painel_fase3_")
    sec = os.path.join(tmp, "secrets.json")
    base = {"notion_token": "ntn_teste", "notion_version": "2026-12-01",
            "data_sources": {"Clientes": "a" * 32, "Posts": "b" * 32, "Gravações": "c" * 32, "Sugestões": "d" * 32},
            "hmac_key": "h" * 40}
    json.dump(base, open(sec, "w", encoding="utf-8"))

    print("status / chaves")
    rc, out = run(sec, "status")
    ok("status: tudo da Fase 3 'não' num arquivo novo", rc == 0 and out.count(": não") == 6, out)
    rc, out = run(sec, "chaves")
    d = json.load(open(sec, encoding="utf-8"))
    ok("chaves: cria cron_key (32+) e vapid", rc == 0 and len(d.get("cron_key", "")) >= 32
       and len(d.get("vapid", {}).get("public", "")) == 87 and len(d["vapid"].get("private", "")) == 43, out)
    ok("chaves: nenhum valor aparece na saída", d["cron_key"] not in out and d["vapid"]["private"] not in out)
    h = digest(sec)
    rc, out = run(sec, "chaves")
    ok("chaves de novo: não troca nada (VAPID nova desligaria os celulares)", rc == 0 and digest(sec) == h, out)

    # a pública tem que ser a metade pública da privada: assina com a privada, confere com a pública (PHP do painel)
    code = ('require "public/api/lib/webpush.php"; $v = json_decode(stream_get_contents(STDIN), true)["vapid"];'
            ' $pub = b64u_raw($v["public"]); $d = b64u_raw($v["private"]);'
            ' openssl_sign("x", $sig, painel_p256_private_pem($d, $pub), OPENSSL_ALGO_SHA256);'
            ' echo openssl_verify("x", $sig, painel_p256_public_pem($pub), OPENSSL_ALGO_SHA256) === 1 ? "OK" : "X";')
    r = subprocess.run([os.path.join(HERE, "php", "php.exe"), "-c", os.path.join(HERE, "php", "php.ini"), "-r", code],
                       input=json.dumps(d), capture_output=True, text=True, cwd=ROOT)
    ok("a VAPID criada é um par válido (assina com a privada, confere com a pública)", r.stdout.strip().endswith("OK"),
       r.stdout + r.stderr)

    print("e-mail (SMTP falso com TLS)")
    smtp = FakeSMTP(tmp)
    env = {"PAINEL_TEST_SMTP_CA": smtp.cert}
    common = ["email", "--de", smtp.user, "--para", "bruno@teste.invalid", "--host", "localhost", "--porta", str(smtp.port)]
    h = digest(sec)
    rc, out = run(sec, *common, stdin="senha-errada\n", env=env)
    ok("senha errada: falha e não salva", rc != 0 and digest(sec) == h and not smtp.take(), out)
    ok("senha errada: a senha não aparece na saída", "senha-errada" not in out)
    rc, out = run(sec, *common, stdin=smtp.password + "\n", env=env)
    msgs = smtp.take()
    d = json.load(open(sec, encoding="utf-8"))
    ok("senha certa: manda 1 e-mail de teste", rc == 0 and len(msgs) == 1, out)
    if msgs:
        subj, body = text_of(msgs[0]["msg"])
        ok("o e-mail é o de teste, para o endereço certo, com TLS antes do login",
           subj == "Teste do painel: e-mail funcionando" and msgs[0]["to"] == ["bruno@teste.invalid"] and msgs[0]["tls_at_auth"],
           f"{subj} {msgs[0]['to']}")
    ae = d.get("alert_email", {})
    ok("salva alert_email com host, porta, usuário = remetente",
       ae.get("smtp_host") == "localhost" and ae.get("smtp_port") == smtp.port and ae.get("smtp_user") == smtp.user
       and ae.get("smtp_pass") == smtp.password and ae.get("to") == "bruno@teste.invalid", json.dumps({k: v for k, v in ae.items() if k != "smtp_pass"}))
    ok("a senha não aparece na saída", smtp.password not in out)
    h = digest(sec)
    rc, out = run(sec, "email", "--de", smtp.user, stdin="x\n")
    ok("email com o destino salvo e senha errada: nada é salvo", digest(sec) == h, out)
    rc, out = run(sec, "email", "--de", smtp.user, "--para", "b@t.invalid", "--porta", "1", "--lixo", "x", stdin="x\n")
    ok("opção desconhecida: nada é feito", rc != 0 and "nada foi feito" in out and digest(sec) == h, out)
    rc, out = run(sec, "email", "--de", "sem-arroba", "--para", "b@t.invalid", stdin="x\n")
    ok("remetente inválido: nada é feito", rc != 0 and digest(sec) == h, out)

    print("Google (sem o teste online)")
    key = os.path.join(tmp, "chave.json")
    json.dump({"type": "service_account", "client_email": "painel@projeto-teste.iam.gserviceaccount.com",
               "private_key": "-----BEGIN PRIVATE KEY-----\nAAAA\n-----END PRIVATE KEY-----\n", "private_key_id": "x"},
              open(key, "w", encoding="utf-8"))
    rc, out = run(sec, "google", key, "agenda-teste@group.calendar.google.com", "--sem-teste")
    g = json.load(open(sec, encoding="utf-8")).get("google", {})
    ok("salva só client_email, private_key e calendar_id", rc == 0 and set(g) == {"client_email", "private_key", "calendar_id"}
       and g["calendar_id"] == "agenda-teste@group.calendar.google.com", out)
    ok("a chave privada não aparece na saída", "BEGIN PRIVATE KEY" not in out)
    h = digest(sec)
    bad = os.path.join(tmp, "outra.json")
    json.dump({"type": "authorized_user", "client_id": "x"}, open(bad, "w", encoding="utf-8"))
    rc, out = run(sec, "google", bad, "agenda", "--sem-teste")
    ok("arquivo que não é conta de serviço: recusado, nada muda", rc != 0 and digest(sec) == h, out)
    rc, out = run(sec, "google", key, "--sem-teste")
    ok("faltando o ID da agenda: nada muda", rc != 0 and digest(sec) == h, out)

    print("status, guardas")
    rc, out = run(sec, "status")
    ok("status: as 4 partes da Fase 3 'sim', sem valores", rc == 0 and out.count(": sim") == 5
       and d["cron_key"] not in out and smtp.password not in out, out)
    rc, out = run(sec, "apagar-tudo")
    ok("comando desconhecido: nada é feito", rc != 0 and "nada foi feito" in out and digest(sec) == h, out)
    rc, out = run(sec, "--help")
    ok("--help só mostra a ajuda", rc == 0 and "configurar_fase3.py status" in out and digest(sec) == h)
    broken = json.load(open(sec, encoding="utf-8"))
    broken["lixo"] = 1
    json.dump(broken, open(sec, "w", encoding="utf-8"))
    h = digest(sec)
    rc, out = run(sec, "google", key, "agenda-2", "--sem-teste")
    ok("se o arquivo final não passa na validação do deploy, o anterior volta", rc != 0 and "não salvei" in out
       and digest(sec) == h and not os.path.exists(sec + ".antes"), out)
    nokey = os.path.join(tmp, "sem_cron.json")
    json.dump(base, open(nokey, "w", encoding="utf-8"))
    rc, out = run(nokey, "copiar-cron-key")
    ok("copiar-cron-key sem chave: avisa e não copia", rc != 0 and "chaves" in out, out)

    print("admin (3.6)")
    rc, out = run(nokey, "copiar-link-admin")
    ok("copiar-link-admin sem link: avisa e não copia", rc != 0 and "admin" in out, out)
    for bad, why in [("12a4", "não numérico"), ("123", "3 dígitos"), ("7777", "repetido"), ("1234", "sequência")]:
        h = digest(nokey)
        rc, out = run(nokey, "admin", "--sem-copiar", stdin=bad + "\n")
        ok(f"admin recusa PIN {why}: nada muda", rc != 0 and "nada foi feito" in out and digest(nokey) == h, out)
    rc, out = run(nokey, "admin", "--sem-copiar", stdin="8351\n")
    d = json.load(open(nokey, encoding="utf-8"))
    tok = (d.get("admin") or {}).get("token", "")
    ok("admin: cria token de 40 letras/números e salva o PIN", rc == 0 and len(tok) == 40 and tok.isalnum()
       and d["admin"]["pin"] == "8351", out)
    ok("admin: nem o token nem o PIN aparecem na saída", tok not in out and "8351" not in out, out)
    rc, out = run(nokey, "admin", "--sem-copiar", stdin="9462\n")
    d = json.load(open(nokey, encoding="utf-8"))
    ok("admin de novo: troca só o PIN, o link continua", rc == 0 and d["admin"]["token"] == tok and d["admin"]["pin"] == "9462", out)
    rc, out = run(nokey, "admin", "--novo-link", "--sem-copiar", stdin="9462\n")
    d = json.load(open(nokey, encoding="utf-8"))
    ok("admin --novo-link: link novo, avisa que o antigo para", rc == 0 and d["admin"]["token"] != tok and "antigo" in out, out)
    rc, out = run(nokey, "status")
    ok("status mostra a página de pedidos 'sim'", rc == 0 and "pedidos, link + PIN (3.6): sim" in out, out)

    print("Instagram (6.8)")
    marca, tk = "a" * 32, "tokenfalso" * 6
    base_ig = ["instagram", "--marca-id", marca, "--conta", "17840000000000001"]
    h = digest(nokey)
    rc, out = run(nokey, *base_ig, stdin="curto\n")
    ok("token curto: nada muda", rc != 0 and digest(nokey) == h, out)
    rc, out = run(nokey, *base_ig, "--lixo", stdin=tk + "\n")
    ok("opção desconhecida: nada muda", rc != 0 and digest(nokey) == h, out)
    rc, out = run(nokey, *base_ig, stdin=tk + "\n")
    d = json.load(open(nokey, encoding="utf-8"))
    ok("salva a conta e liga as regras da marca, sem mostrar o token", rc == 0 and d["instagram"][marca]["token"] == tk
       and d["pipeline_brands"] == [marca] and tk not in out, out)
    rc, out = run(nokey, *base_ig, stdin=tk + "\n")
    ok("de novo: a marca não se repete", json.load(open(nokey, encoding="utf-8"))["pipeline_brands"] == [marca], out)
    h = digest(nokey)
    rc, out = run(nokey, "instagram", "--marca-id", "b" * 32, "--conta", "17840000000000001", stdin=tk + "\n")
    ok("a mesma conta em outra marca: nada muda", rc != 0 and digest(nokey) == h and "outra marca" in out, out)
    rc, out = run(nokey, "instagram", "--marca-id", marca, "--desligar")
    d = json.load(open(nokey, encoding="utf-8"))
    ok("--desligar: tira só a conta", rc == 0 and d["instagram"] == {} and d["pipeline_brands"] == [marca], out)

    print("Relógio reserva + stories")
    rc, out = run(nokey, "relogio-reserva", "--sem-copiar")
    d = json.load(open(nokey, encoding="utf-8"))
    k = d.get("cron_key_github", "")
    ok("cria a chave do relógio reserva, sem mostrar", rc == 0 and len(k) >= 32 and k != d.get("cron_key") and k not in out, out)
    rc, out = run(nokey, "relogio-reserva", "--sem-copiar")
    ok("de novo: a mesma chave", rc == 0 and json.load(open(nokey, encoding="utf-8"))["cron_key_github"] == k, out)
    rc, out = run(nokey, "stories", "--marca-id", marca, "--ate", "12:00", "--dias", "7,2,3", "--fechado", "2026-12-31:2027-01-04")
    ok("stories: salva a regra", rc == 0 and json.load(open(nokey, encoding="utf-8"))["stories_ate"] == {marca: {"ate": "12:00", "dias": [2, 3, 7], "fechado": [["2026-12-31", "2027-01-04"]]}}, out)
    h = digest(nokey)
    rc, out = run(nokey, "stories", "--marca-id", marca, "--ate", "25:00")
    ok("stories com hora errada: nada muda", rc != 0 and digest(nokey) == h, out)
    rc, out = run(nokey, "stories", "--marca-id", marca, "--desligar")
    ok("stories --desligar: tira a regra", rc == 0 and json.load(open(nokey, encoding="utf-8"))["stories_ate"] == {}, out)

    import configurar_fase3 as C
    guarda = sys.stdin, C.__dict__.get("input")
    class Tty:
        isatty = staticmethod(lambda: True)
    contas = [{"id": "111111", "username": "teste_um"}, {"id": "222222", "username": "teste_dois"}]
    def escolhe(resposta, lista):
        sys.stdin, C.input = Tty(), lambda *_: resposta
        try:
            return C.escolher_conta(lista)
        except SystemExit:
            return None
        finally:
            sys.stdin = guarda[0]
            del C.input
    ok("várias contas no token: vale a escolhida; Enter, 0, 3 ou nenhuma conta → nada",
       escolhe("2", contas) == "222222" and [escolhe(x, contas) for x in ("", "0", "3", "s")] == [None] * 4 and escolhe("1", []) is None)

    ok("o private/secrets.json real não foi tocado", digest(REAL) == real_before)
    print(f"\n{'OK' if not FALHAS else 'FALHOU'}: {len(FALHAS)} falha(s)")
    sys.exit(1 if FALHAS else 0)


if __name__ == "__main__":
    main()
