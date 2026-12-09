"""Step 3.9: set up and check the Notion webhook (webhook.php on the live server).

  python tools/notion_webhook.py abrir     # opens a 30-min window for Notion's verification token
  python tools/notion_webhook.py token     # copies the token Notion sent to the clipboard (never printed)
  python tools/notion_webhook.py estado    # configured? last event, last run (no client data)

Uses the cron key from private/secrets.json (header X-Cron-Key, never printed). Guide: docs/FASE3_SETUP.md, Passo 9.
"""
import json
import os
import subprocess
import sys
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = os.environ.get("PAINEL_WEBHOOK_URL", "https://brunoedita.com.br/painel/api/webhook.php")


def cron_key():
    k = str(json.load(open(os.path.join(ROOT, "private", "secrets.json"), encoding="utf-8")).get("cron_key") or "")
    if len(k) < 32:
        sys.exit("✗ Sem cron_key no private/secrets.json")
    return k


def get(acao):
    req = urllib.request.Request(f"{URL}?acao={acao}", headers={"X-Cron-Key": cron_key(), "User-Agent": "painel-tools"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        return e.code, {}


def main(argv):
    cmd = argv[0] if argv else ""
    if cmd == "abrir":
        st, b = get("abrir")
        if st != 200:
            print(f"✗ {st}: o webhook.php está publicado? (deploy)")
            return 1
        print(f"✓ Janela aberta até {b['abertaAte']}. Agora crie a assinatura no Notion (Passo 9) com a URL:\n  {URL}")
        return 0
    if cmd == "token":
        st, b = get("token")
        if st != 200 or not b.get("token"):
            print("✗ O Notion ainda não mandou o token. No Notion: Verify → Resend token (com a janela aberta).")
            return 1
        subprocess.run(["clip"], input=b["token"].encode("utf-16-le"), check=True)
        print("✓ Token copiado. No Notion: Verify → cole (Ctrl+V) → Verify subscription.")
        return 0
    if cmd == "estado":
        st, b = get("estado")
        print(json.dumps(b, ensure_ascii=False, indent=2) if st == 200 else f"✗ {st}")
        return 0 if st == 200 else 1
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
