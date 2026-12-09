"""Step 3.2: the panel's timer on cron-job.org, through its REST API (https://docs.cron-job.org/rest-api.html).

  python tools/cronjob_org.py listar              # the account's jobs (title, url, on/off, last status)
  python tools/cronjob_org.py criar [--min 15]    # creates the panel job (or updates it if it already exists)
  python tools/cronjob_org.py historico           # the panel job's last runs

Keys come only from files and are never printed: the API key from private/cronjob_api_key.txt, the panel's cron key
from private/secrets.json ("cron_key"). The job: GET https://brunoedita.com.br/painel/api/cron.php with header
X-Cron-Key, every N minutes (São Paulo), cron-job.org emails Bruno when it fails.
"""
import json
import os
import sys
import urllib.error
import urllib.request

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api.cron-job.org"
URL = "https://brunoedita.com.br/painel/api/cron.php"
TITLE = "Painel de Clientes (cron.php)"


def api_key():
    p = os.path.join(ROOT, "private", "cronjob_api_key.txt")
    k = open(p, encoding="utf-8").read().strip() if os.path.isfile(p) else ""
    if not k:
        sys.exit("✗ Falta private/cronjob_api_key.txt")
    return k


def cron_key():
    k = str(json.load(open(os.path.join(ROOT, "private", "secrets.json"), encoding="utf-8")).get("cron_key") or "")
    if len(k) < 32:
        sys.exit("✗ Sem cron_key no private/secrets.json")
    return k


def call(method, path, body=None):
    req = urllib.request.Request(API + path, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"Authorization": "Bearer " + api_key(), "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            raw = r.read()
            return r.status, json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        return e.code, {"erro": e.read().decode("utf-8", "replace")[:300]}


def jobs():
    st, b = call("GET", "/jobs")
    if st != 200:
        sys.exit(f"✗ cron-job.org respondeu {st}: {b}")
    return b.get("jobs", [])


def job_body(minutes):
    return {"job": {
        "url": URL, "title": TITLE, "enabled": True, "saveResponses": True, "requestTimeout": 30,
        "requestMethod": 0,  # GET
        "schedule": {"timezone": "America/Sao_Paulo", "expiresAt": 0, "hours": [-1], "mdays": [-1], "months": [-1],
                     "wdays": [-1], "minutes": list(range(0, 60, minutes))},
        "extendedData": {"headers": {"X-Cron-Key": cron_key()}},
        "notification": {"onFailure": True, "onSuccess": False, "onDisable": True},
    }}


def main(argv):
    cmd = argv[0] if argv else ""
    if cmd == "listar":
        for j in jobs():
            print(f"- {j.get('jobId')} · {j.get('title')!r} · {j.get('url')} · ligado={j.get('enabled')} · "
                  f"último status={j.get('lastStatus')} · minutos={j.get('schedule', {}).get('minutes')}")
        return 0
    if cmd == "criar":
        minutes = int(argv[argv.index("--min") + 1]) if "--min" in argv else 15
        if minutes not in (1, 2, 3, 5, 10, 15, 20, 30):
            sys.exit("✗ --min deve dividir 60 (1, 2, 3, 5, 10, 15, 20, 30)")
        mine = [j for j in jobs() if j.get("url") == URL]
        if mine:
            st, b = call("PATCH", f"/jobs/{mine[0]['jobId']}", job_body(minutes))
            print(f"{'✓' if st == 200 else '✗'} job {mine[0]['jobId']} atualizado (a cada {minutes} min): {st} {b if st != 200 else ''}")
        else:
            st, b = call("PUT", "/jobs", job_body(minutes))
            print(f"{'✓' if st == 200 else '✗'} job criado (a cada {minutes} min): {st} {b}")
        return 0 if st == 200 else 1
    if cmd == "historico":
        mine = [j for j in jobs() if j.get("url") == URL]
        if not mine:
            sys.exit("✗ O job do painel ainda não existe")
        st, b = call("GET", f"/jobs/{mine[0]['jobId']}/history")
        for h in (b.get("history") or [])[:10]:
            print(f"- {h.get('date')} · HTTP {h.get('httpStatus')} · {h.get('duration')} ms · status {h.get('status')}")
        return 0
    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
