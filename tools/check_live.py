#!/usr/bin/env python3
"""Confere o site no ar (só leituras HTTP, nada é gravado no servidor).

  python tools/check_live.py --antes   # ANTES do deploy: guarda a "foto" do portfolio em private/data/portfolio_antes.json
  python tools/check_live.py           # DEPOIS: confere o painel, os bloqueios e compara o portfolio com a foto

Fase 3 (estes RODAM trabalhos no servidor, como a visita do cron-job.org; a chave vem do private/secrets.json e nunca
aparece na tela):
  python tools/check_live.py --cron          # uma visita completa ao cron.php + chave errada → 404 + duas visitas juntas
  python tools/check_live.py --teste-email   # só o trabalho "email", com o e-mail de teste para você
  python tools/check_live.py --teste-push    # um aviso "Teste do painel" para TODOS os celulares inscritos
"""
import hashlib
import json
import os
import sys
import threading
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SNAP = os.path.join(ROOT, "private", "data", "portfolio_antes.json")
SITE = "https://brunoedita.com.br"
PORTFOLIO = ["/", "/work/melissa", "/contact"]
UA = {"User-Agent": "painel-check/1.0"}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k):
        return None


def get(url, follow=True, headers=None):
    opener = urllib.request.build_opener() if follow else urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(url, headers={**UA, **(headers or {})})
    try:
        with opener.open(req, timeout=20) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers or {}), e.read() or b""


def snapshot():
    out = {}
    for p in PORTFOLIO:
        st, h, body = get(SITE + p)
        out[p] = {"status": st, "sha256": hashlib.sha256(body).hexdigest(), "bytes": len(body)}
    return out


ok = fail = 0


def check(name, cond, extra=""):
    global ok, fail
    ok, fail = (ok + 1, fail) if cond else (ok, fail + 1)
    print(f"  {'✓' if cond else '✗'} {name}" + ("" if cond else f"  → {extra}"))


def cron_key():
    p = os.path.join(ROOT, "private", "secrets.json")
    key = str(json.load(open(p, encoding="utf-8")).get("cron_key") or "") if os.path.isfile(p) else ""
    if len(key) < 32:
        print("✗ Sem cron_key no private/secrets.json (python tools/configurar_fase3.py chaves).")
        sys.exit(1)
    return key


def cron(query=""):
    st, h, body = get(SITE + "/painel/api/cron.php" + query, headers={"X-Cron-Key": cron_key()})
    try:
        return st, json.loads(body)
    except Exception:
        return st, {"_corpo": body[:80].decode("utf-8", "replace")}


def cron_mode():
    if "--teste-push" in sys.argv:
        print("Fase 3: aviso de teste pelo servidor (todos os celulares inscritos)")
        st, j = cron("?job=avisos&teste=1")
        r = (j.get("jobs") or {}).get("avisos")
        check("cron.php?job=avisos&teste=1 → 200", st == 200 and isinstance(r, dict) and r.get("teste") is True, f"{st} {j}")
        print(f"  · resultado: {r}  (logins com celular, sent = aceitos pelo serviço de push, gone = inscrições vencidas removidas)")
    elif "--teste-email" in sys.argv:
        print("Fase 3: e-mail de teste pelo servidor")
        st, j = cron("?job=email&teste=1")
        check("cron.php?job=email&teste=1 → 200", st == 200 and j.get("ok"), f"{st} {j}")
        print(f"  · resultado: {j.get('jobs')}  (desligado = falta alert_email no servidor: \"Enviar segredos\")")
        print("  · Confira sua caixa de entrada: \"Teste do painel: e-mail funcionando\" (e se NÃO caiu no spam).")
    else:
        print("Fase 3: cron.php")
        st, h, body = get(SITE + "/painel/api/cron.php", headers={"X-Cron-Key": "x" * 40})
        check("chave errada → 404 vazio", st == 404 and body.strip() == b"", f"{st} {body[:60]!r}")
        st, j = cron()
        check("chave certa → 200 {ok: true}", st == 200 and j.get("ok") is True, f"{st} {j}")
        print(f"  · trabalhos: {j.get('jobs')} · {j.get('ms')} ms")
        check("a resposta não tem dados de clientes (só números e estados)",
              all(isinstance(v, (int, str, bool, dict)) for v in (j.get("jobs") or {}).values())
              and all(isinstance(x, (int, bool)) for v in (j.get("jobs") or {}).values() if isinstance(v, dict) for x in v.values()), j)
        out = [None, None]

        def visit(i):
            out[i] = cron()
        ts = [threading.Thread(target=visit, args=(i,)) for i in (0, 1)]
        for t in ts:
            t.start()
        for t in ts:
            t.join()
        skipped = sum(1 for r in out if r and r[1].get("skipped") == "em_andamento")
        print(f"  · duas visitas juntas: {skipped} pulada(s) pela trava"
              + ("" if skipped else " (a primeira terminou antes da segunda chegar; o teste local cobre a trava)"))
        check("duas visitas juntas → as duas respondem 200", all(r and r[0] == 200 for r in out), out)
    print(f"\n{ok} ok · {fail} falhas")
    return 1 if fail else 0


def main():
    if "--cron" in sys.argv or "--teste-email" in sys.argv or "--teste-push" in sys.argv:
        return cron_mode()
    if "--antes" in sys.argv:
        snap = snapshot()
        os.makedirs(os.path.dirname(SNAP), exist_ok=True)
        json.dump(snap, open(SNAP, "w", encoding="utf-8"), indent=2)
        for p, v in snap.items():
            print(f"  {p}: {v['status']} · {v['bytes']} bytes · {v['sha256'][:12]}")
        print(f"Foto do portfolio guardada em {os.path.relpath(SNAP, ROOT)}")
        return 0

    print("Painel")
    st, h, home = get(SITE + "/painel/")
    check("/painel/ → 200 com o app do painel", st == 200 and b"/painel/manifest.webmanifest" in home, st)
    for p in ["/painel/semana", "/painel/mes", "/painel/conta", "/painel/c/QualquerCoisa123"]:
        st, h, body = get(SITE + p)
        check(f"{p} (recarregar) → app do painel, não o portfolio (R2)", st == 200 and body == home, st)
    st, h, body = get(SITE + "/painel/manifest.webmanifest")
    check("manifest.webmanifest → 200", st == 200 and b"brunoedita" in body, st)
    st, h, body = get(SITE + "/painel/sw.js")
    check("sw.js → 200", st == 200 and b"painel-shell" in body, st)
    st, h, body = get(SITE + "/painel/api/health.php")
    try:
        hj = json.loads(body)
    except Exception:
        hj = {}
    check("api/health.php → ok, PHP 8, segredos encontrados", st == 200 and hj.get("ok") and hj.get("config")
          and str(hj.get("php", "")).startswith("8."), f"{st} {body[:120]!r}")
    st, h, body = get(SITE + "/painel/api/session.php")
    check("api/session.php sem login → 401", st == 401, st)
    st, h, body = get(SITE + "/painel/api/suggestions.php")
    check("api/suggestions.php sem login → 401 (2.3)", st == 401, st)
    st, h, body = get(SITE + "/painel/api/requests.php")
    check("api/requests.php sem login → 401 (2.4)", st == 401, st)
    st, h, body = get(SITE + "/painel/api/reschedule.php")
    check("api/reschedule.php GET → 405 (2.4: só POST)", st == 405, st)
    st, h, body = get(SITE + "/painel/api/push.php")
    check("api/push.php sem login → 401 (3.3)", st == 401, st)
    st, h, body = get(SITE + "/painel/api/cron.php")
    check("api/cron.php sem a chave → 404 vazio (3.2)", st == 404 and body.strip() == b"", f"{st} {body[:60]!r}")
    print(f"  · Fase 3 configurada no servidor: {hj.get('fase3')}")

    print("Bloqueios (R3)")
    for p in ["/painel/api/_data/", "/painel/api/_data/cache/x.json", "/painel/api/lib/config.php", "/painel/api/lib/requests.php", "/painel/api/lib/mail.php",
              "/painel/api/lib/", "/painel/painel_deploy_manifest.json"]:
        st, h, body = get(SITE + p, follow=False)
        check(f"{p} → 403", st == 403, st)
    for p in ["/painel_private/secrets.json", "/painel/secrets.json", "/painel/api/secrets.json"]:
        st, h, body = get(SITE + p)
        check(f"{p} não mostra segredos", b"notion_token" not in body and b"hmac_key" not in body, st)
    st, h, body = get("http://brunoedita.com.br/painel/semana", follow=False)
    loc = h.get("Location", "")
    check("http://…/painel/semana → 301 para https://", st in (301, 308) and loc == SITE + "/painel/semana", f"{st} {loc}")

    print("Portfolio igual a antes")
    if not os.path.isfile(SNAP):
        check("foto de antes existe (rode --antes antes do deploy)", False, SNAP)
    else:
        before = json.load(open(SNAP, encoding="utf-8"))
        now = snapshot()
        for p in PORTFOLIO:
            b, n = before.get(p, {}), now[p]
            check(f"{p}: {n['status']}, mesmo conteúdo", b == n, f"antes {b} · agora {n}")

    print(f"\n{ok} ok · {fail} falhas")
    return 1 if fail else 0


if __name__ == "__main__":
    sys.exit(main())
