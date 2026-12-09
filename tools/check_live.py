#!/usr/bin/env python3
"""Confere o site no ar (só leituras HTTP, nada é gravado no servidor).

  python tools/check_live.py --antes   # ANTES do deploy: guarda a "foto" do portfolio em private/data/portfolio_antes.json
  python tools/check_live.py           # DEPOIS: confere o painel, os bloqueios e compara o portfolio com a foto
"""
import hashlib
import json
import os
import sys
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


def get(url, follow=True):
    opener = urllib.request.build_opener() if follow else urllib.request.build_opener(NoRedirect)
    req = urllib.request.Request(url, headers=UA)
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


def main():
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

    print("Bloqueios (R3)")
    for p in ["/painel/api/_data/", "/painel/api/_data/cache/x.json", "/painel/api/lib/config.php", "/painel/api/lib/requests.php",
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
