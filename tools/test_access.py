"""Testes da etapa 1.3 (link + PIN + sessão) contra o PHP local.

Uso:  python tools/test_access.py

- Sobe um PHP próprio na porta 8799 (public/) e derruba no fim.
- Lê Token/PIN de "Teste" e "Teste B" no Notion (nunca imprime).
- Para os testes "PIN mudou" e "Ativo desmarcado", ALTERA o cliente fictício "Teste" no Notion
  e SEMPRE restaura o valor original no fim (mesmo se um teste falhar).
- Apaga private/data/cache e private/data/ratelimit entre os passos (simula o fim do ciclo de 60 s / 15 min).
Sai com código 1 se algum teste falhar.
"""
import base64
import hashlib
import hmac
import http.client
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(RAIZ, "private", "data")
PORTA = 8799
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

cfg = json.load(open(os.path.join(RAIZ, "private", "secrets.json"), encoding="utf-8"))
H = {"Authorization": f"Bearer {cfg['notion_token']}", "Notion-Version": cfg.get("notion_version", "2026-12-01"),
     "Content-Type": "application/json"}


def notion(metodo, caminho, corpo=None):
    r = urllib.request.Request("https://api.notion.com/v1" + caminho, method=metodo, headers=H,
                               data=json.dumps(corpo).encode() if corpo is not None else None)
    with urllib.request.urlopen(r, timeout=20) as resp:
        return json.load(resp)


def texto(p):
    return "".join(x.get("plain_text", "") for x in p.get(p["type"]) or []) if p["type"] in ("title", "rich_text") else p.get(p["type"])


def clientes():
    ds = cfg["data_sources"]["Clientes"]
    out = {}
    for pg in notion("POST", f"/data_sources/{ds}/query", {"page_size": 100})["results"]:
        pr = notion("GET", f"/pages/{pg['id']}")["properties"]
        out[texto(pr["Nome"])] = {"page": pg["id"], "id": pg["id"].replace("-", ""), "token": texto(pr["Token"]),
                                  "pin": texto(pr["PIN"]), "ics": texto(pr["ICS Token"]), "ativo": pr["Ativo"]["checkbox"]}
    return out


def set_pin(page, pin):
    notion("PATCH", f"/pages/{page}", {"properties": {"PIN": {"rich_text": [{"text": {"content": pin}}]}}})


def set_ativo(page, v):
    notion("PATCH", f"/pages/{page}", {"properties": {"Ativo": {"checkbox": v}}})


def limpar(*pastas):
    # Empties the folders but keeps them: on Windows a deleted folder that someone still watches stays
    # "delete pending" and PHP can no longer write in it.
    for p in pastas:
        d = os.path.join(DATA, p)
        for f in (os.listdir(d) if os.path.isdir(d) else []):
            try:
                os.remove(os.path.join(d, f))
            except OSError:
                pass


def req(metodo, caminho, corpo=None, cookie=None, headers=None, host=None):
    c = http.client.HTTPConnection("127.0.0.1", PORTA, timeout=30)
    h = {"Content-Type": "application/json"}
    if host:
        h["Host"] = host
    if cookie is not None:
        h["Cookie"] = f"painel_s={cookie}"
    h.update(headers or {})
    c.request(metodo, "/api/" + caminho, body=json.dumps(corpo) if corpo is not None else None, headers=h)
    r = c.getresponse()
    raw = r.read().decode("utf-8")
    sc = r.getheader("Set-Cookie") or ""
    val = sc.split(";")[0].split("=", 1)[1] if sc.startswith("painel_s=") else None
    try:
        body = json.loads(raw)
    except json.JSONDecodeError:
        body = raw
    return r.status, body, val, sc, dict(r.getheaders())


def login(tok, pin, **kw):
    return req("POST", "session.php", {"token": tok, "pin": pin}, headers={"X-Painel": "1"}, **kw)


falhas = []


def ok(cond, nome, extra=""):
    print(("  ✓ " if cond else "  ✗ ") + nome + (f"  [{extra}]" if extra and not cond else ""))
    if not cond:
        falhas.append(nome)


def b64(s):
    return base64.urlsafe_b64encode(s).rstrip(b"=").decode()


def assinar(payload_dict):
    p = b64(json.dumps(payload_dict, separators=(",", ":")).encode())
    sig = b64(hmac.new(cfg["hmac_key"].encode(), p.encode(), hashlib.sha256).digest())
    return f"{p}.{sig}"


def main():
    cl = clientes()
    T, TB = cl["Teste"], cl["Teste B"]
    assert T["ativo"] and TB["ativo"], "Teste e Teste B precisam estar Ativos antes do teste"
    pin_orig = T["pin"]
    pin_errado = "0000" if T["pin"] != "0000" else "1111"
    php = subprocess.Popen([os.path.join(RAIZ, "tools", "php", "php.exe"), "-c", os.path.join(RAIZ, "tools", "php", "php.ini"),
                            "-S", f"127.0.0.1:{PORTA}", "-t", os.path.join(RAIZ, "public")],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        limpar("cache", "ratelimit")
        print("1. PIN certo")
        st, body, ck, sc, _ = login(T["token"], T["pin"])
        ok(st == 200 and ck, "token certo + PIN certo → 200 + cookie", f"{st} {body}")
        ok(body.get("client", {}).get("name") == "Teste", "Session.client.name = Teste")
        ok(set(body) == {"client", "brands", "calendar", "expiresAt"} and set(body["client"]) == {"name", "logoUrl"}, "Session só tem os campos do contrato")
        ok([b["name"] for b in body.get("brands", [])] == ["Teste", "Teste Café", "Teste Loja"], "Session.brands = Teste, Teste Café, Teste Loja", json.dumps(body.get("brands"), ensure_ascii=False))
        ok(all(x.lower() in sc.lower() for x in ("HttpOnly", "SameSite=Lax", "Path=/painel/")), "cookie HttpOnly + SameSite=Lax + Path=/painel/", sc)
        ok(T["token"] not in json.dumps(body) and T["pin"] not in json.dumps(body), "resposta não contém o Token nem o PIN")
        st, body, *_ = req("GET", "session.php", cookie=ck)
        ok(st == 200 and body["client"]["name"] == "Teste", "GET session.php com o cookie → Teste")
        st, _, _, sc2, _ = login(T["token"], T["pin"], host="brunoedita.com.br")
        ok(st == 200 and "secure" in sc2.lower(), "no domínio real o cookie leva Secure", sc2)
        cookie_t = ck

        print("2. Erros de PIN e bloqueio")
        limpar("ratelimit")
        st1, b1, *_ = login(T["token"], pin_errado)
        st2, b2, *_ = login("TokenQueNaoExiste00000000000000x", pin_errado)
        ok(st1 == 401 and b1.get("triesLeft") == 4, "PIN errado → 401 pin_invalido, triesLeft 4", f"{st1} {b1}")
        ok((st1, b1) == (st2, b2), "token desconhecido → resposta IDÊNTICA ao PIN errado", f"{b1} vs {b2}")
        for _ in range(3):
            login(T["token"], pin_errado)
        st, b, _, _, hd = login(T["token"], pin_errado)
        ok(st == 429 and b.get("error") == "bloqueado", "5º PIN errado → 429 bloqueado", f"{st} {b}")
        ok(800 <= int(hd.get("Retry-After", 0)) <= 900 and b.get("retryAfter") == int(hd.get("Retry-After", 0)), "Retry-After ≈ 900 s (15 min)", str(hd.get("Retry-After")))
        st, b, ck, *_ = login(T["token"], T["pin"])
        ok(st == 429 and ck is None, "bloqueado: até o PIN CERTO → 429, sem cookie", f"{st}")
        st, b, *_ = login(TB["token"], TB["pin"])
        ok(st == 200, "o bloqueio é só desse token (Teste B entra normalmente)")
        # simula 15 min passados: move o lockedUntil para o passado
        for f in os.listdir(os.path.join(DATA, "ratelimit")):
            p = os.path.join(DATA, "ratelimit", f)
            d = json.load(open(p)) if os.path.getsize(p) else {}
            if d.get("lockedUntil"):
                d["lockedUntil"] = int(time.time()) - 1
                json.dump(d, open(p, "w"))
        st, *_ = login(T["token"], T["pin"])
        ok(st == 200, "depois de 15 min → PIN certo entra de novo")

        print("3. Cookie adulterado / forjado / expirado")
        st, b, *_ = req("GET", "session.php")
        ok(st == 401 and b.get("error") == "sem_sessao", "sem cookie → 401 sem_sessao")
        payload, sig = cookie_t.split(".")
        i = len(payload) // 2
        trocado = payload[:i] + ("A" if payload[i] != "A" else "B") + payload[i + 1:]
        st, b, ck, sc, _ = req("GET", "session.php", cookie=f"{trocado}.{sig}")
        ok(st == 401 and b.get("error") == "sem_sessao", "1 byte trocado no conteúdo → 401", f"{st}")
        ok("painel_s=;" in sc or "painel_s=deleted" in sc, "cookie ruim é apagado", sc)
        st, *_ = req("GET", "session.php", cookie=f"{payload}.{sig[:-1]}{'A' if sig[-1] != 'A' else 'B'}")
        ok(st == 401, "1 byte trocado na assinatura → 401")
        _, _, ck_b, *_ = login(TB["token"], TB["pin"])
        st, b, *_ = req("GET", "session.php", cookie=ck_b)
        ok(st == 200 and b["client"]["name"] == "Teste B", "cookie do Teste B → sessão do Teste B (nunca do Teste)")
        pb, sb = ck_b.split(".")
        dados = json.loads(base64.urlsafe_b64decode(pb + "=" * (-len(pb) % 4)))
        dados["c"] = T["id"]
        st, *_ = req("GET", "session.php", cookie=f"{b64(json.dumps(dados, separators=(',', ':')).encode())}.{sb}")
        ok(st == 401, "cookie do Teste B com o id trocado para Teste → 401")
        dados_t = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        ok("pin" not in json.dumps(dados_t).lower() and T["pin"] not in json.dumps(dados_t) and T["token"] not in json.dumps(dados_t),
           "o cookie (decodificado) não contém PIN nem Token")
        exp = dict(dados_t, e=int(time.time()) - 10)
        st, *_ = req("GET", "session.php", cookie=assinar(exp))
        ok(st == 401, "cookie com assinatura válida mas expirado → 401")

        print("4. PIN mudou no Notion")
        novo = "9071" if pin_orig != "9071" else "9072"
        set_pin(T["page"], novo)
        limpar("cache")
        st, b, *_ = req("GET", "session.php", cookie=cookie_t)
        ok(st == 401 and b.get("error") == "sem_sessao", "PIN trocado → cookie antigo recusado (401)", f"{st} {b}")
        st, *_ = login(T["token"], pin_orig)
        ok(st == 401, "PIN antigo não entra mais")
        st, *_ = login(T["token"], novo)
        ok(st == 200, "PIN novo entra")
        set_pin(T["page"], pin_orig)
        limpar("cache", "ratelimit")

        print("5. Ativo desmarcado")
        _, _, cookie_t, *_ = login(T["token"], pin_orig)
        set_ativo(T["page"], False)
        limpar("cache")
        st, b, _, sc, _ = req("GET", "session.php", cookie=cookie_t)
        ok(st == 403 and b.get("error") == "acesso_suspenso", "Ativo desmarcado → 403 acesso_suspenso", f"{st} {b}")
        ok("painel_s=;" in sc or "painel_s=deleted" in sc, "e o cookie é apagado", sc)
        limpar("ratelimit")
        st1, b1, *_ = login(T["token"], pin_orig)
        st2, b2, *_ = login("TokenQueNaoExiste00000000000000y", pin_orig)
        ok(st1 == 401 and (st1, b1) == (st2, b2), "login de cliente inativo = igual a PIN errado", f"{b1} vs {b2}")
        set_ativo(T["page"], True)
        limpar("cache", "ratelimit")
        st, *_ = login(T["token"], pin_orig)
        ok(st == 200, "Ativo marcado de novo → entra")

        print("5b. Marca da conta desmarcada (1.5a)")
        LOJA = clientes()["Teste Loja"]
        set_ativo(LOJA["page"], False)
        limpar("cache")
        st, b, *_ = req("GET", "session.php", cookie=cookie_t)
        ok(st == 200 and [x["name"] for x in b["brands"]] == ["Teste", "Teste Café"], "Teste Loja inativa → some das marcas do Teste", json.dumps(b.get("brands"), ensure_ascii=False))
        st, w, *_ = req("GET", "week.php?start=2026-12-07", cookie=cookie_t)
        ok(st == 200 and not any(x["title"].startswith("Teste Loja") for d in w["days"] for x in d["items"]), "…e os posts dela somem da semana")
        set_ativo(LOJA["page"], True)
        limpar("cache")
        st, w, *_ = req("GET", "week.php?start=2026-12-07", cookie=cookie_t)
        ok(st == 200 and sum(x["title"].startswith("Teste Loja") for d in w["days"] for x in d["items"]) == 3, "Teste Loja ativa de novo → seus 3 itens voltam")

        print("6. Origem, método e corpo")
        st, b, *_ = req("POST", "session.php", {"token": T["token"], "pin": pin_orig})
        ok(st == 403 and b.get("error") == "origem_invalida", "POST sem X-Painel → 403 origem_invalida")
        st, *_ = req("POST", "session.php", {"token": T["token"], "pin": pin_orig}, headers={"X-Painel": "1", "Origin": "https://evil.example"})
        ok(st == 403, "POST de outra origem → 403")
        st, *_ = req("POST", "session.php", {"token": T["token"], "pin": pin_orig}, headers={"X-Painel": "1", "Origin": f"http://127.0.0.1:{PORTA}"})
        ok(st == 200, "POST da mesma origem → 200")
        st, b, *_ = req("POST", "session.php", {"token": T["token"], "pin": "12a4"}, headers={"X-Painel": "1"})
        ok(st == 400 and b.get("error") == "parametro_invalido", "PIN fora do formato → 400")
        st, b, _, _, hd = req("PUT", "session.php")
        ok(st == 405 and "POST" in hd.get("Allow", ""), "PUT → 405 com Allow")
        st, b, _, sc, _ = req("POST", "logout.php", headers={"X-Painel": "1"}, cookie=cookie_t)
        ok(st == 200 and b == {"ok": True} and ("painel_s=;" in sc or "painel_s=deleted" in sc), "logout → {ok:true} e cookie apagado")
        st, *_ = req("GET", "logout.php")
        ok(st == 405, "GET logout → 405")

        print("7. Nada de segredo no log")
        log = open(os.path.join(DATA, "painel.log"), encoding="utf-8").read()
        ok(T["token"] not in log and TB["token"] not in log and f"PIN {pin_orig}" not in log and cfg["hmac_key"] not in log,
           "o log não contém tokens, PINs nem a chave HMAC")
    finally:
        # restaura SEMPRE o Teste no Notion
        atual = clientes()["Teste"]
        if atual["pin"] != pin_orig:
            set_pin(T["page"], pin_orig)
        if not atual["ativo"]:
            set_ativo(T["page"], True)
        loja = clientes().get("Teste Loja")
        if loja and not loja["ativo"]:
            set_ativo(loja["page"], True)
        fim = clientes()["Teste"]
        print(f"\nTeste restaurado no Notion: PIN original={'sim' if fim['pin'] == pin_orig else 'NÃO'}, Ativo={fim['ativo']}")
        limpar("cache", "ratelimit")
        php.terminate()

    print(f"\n{len(falhas)} falha(s)." if falhas else "\n✓ Todos os testes de acesso passaram.")
    sys.exit(1 if falhas else 0)


if __name__ == "__main__":
    main()
