"""Ações do cliente (2.2 aprovar · 2.3 sugerir · 2.4 pedir gravação / remarcação) contra o PHP local e o Notion REAL.

  python tools/seed_teste.py             # antes: dados fictícios
  python tools/test_live_writes.py
  python tools/seed_teste.py --remover   # depois: o Notion volta a ter só os dados reais

Os testes com Notion falso (test_approve / test_suggest / test_requests) provam as regras; este prova que o Notion
DE VERDADE aceita o que o PHP grava (nomes de propriedades, opções de select, datas) e devolve o que ele espera.
Só mexe em páginas do Teste / Teste B. Não desfaz nada: o seed_teste.py --remover leva tudo para a lixeira.
"""
import json
import os
import subprocess
import sys
import tempfile
import time
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import seed_teste as seed  # noqa: E402
import test_access as ta  # noqa: E402

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
RAIZ = ta.RAIZ
BOA = {"X-Painel": "1", "Origin": f"http://127.0.0.1:{ta.PORTA}"}
falhas = []
NOTA = "Teste ao vivo: bastidores da vitrine"
MOTIVO = "Teste ao vivo: viagem"
COMENTARIO = "Teste ao vivo: trocar a música"


def ok(cond, nome, extra=""):
    print(("  ✓ " if cond else "  ✗ ") + nome + (f"  [{extra}]" if extra and not cond else ""))
    if not cond:
        falhas.append(nome)


def props(page_id):
    return ta.notion("GET", f"/pages/{page_id}")["properties"]


def sel(p, nome):
    return (p[nome].get("select") or {}).get("name")


def data(p):
    return p["Data"].get("date")


def h(page_id):
    return page_id.replace("-", "")


def main():
    if any(a in ("-h", "--help") for a in sys.argv[1:]):
        print(__doc__.strip())
        return 0
    cl = ta.clientes()
    if "Teste" not in cl or "Teste B" not in cl:
        print("✗ Sem dados de teste no Notion. Rode antes: python tools/seed_teste.py")
        return 2
    T, TB = cl["Teste"], cl["Teste B"]
    loja = cl["Teste Loja"]
    pag = seed.paginas_teste({c["page"] for n, c in cl.items() if n.startswith("Teste")})
    posts = {seed.titulo(p): p["id"] for p in pag["Posts"]}
    gravs = {seed.titulo(p): p["id"] for p in pag["Gravações"]}
    hoje = (datetime.now(timezone.utc) - timedelta(hours=3)).date()
    dia = lambda n: (hoje + timedelta(days=n)).isoformat()  # noqa: E731
    saida = tempfile.mkdtemp(prefix="painel_live_writes_")

    def salvar(rel, d):
        p = os.path.join(saida, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        json.dump(d, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

    php = subprocess.Popen([os.path.join(RAIZ, "tools", "php", "php.exe"), "-c", os.path.join(RAIZ, "tools", "php", "php.ini"),
                            "-S", f"127.0.0.1:{ta.PORTA}", "-t", os.path.join(RAIZ, "public")],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    audit = os.path.join(ta.DATA, "audit.log")
    audit_antes = os.path.getsize(audit) if os.path.isfile(audit) else 0
    try:
        ta.limpar("cache", "ratelimit")
        _, _, ck, *_ = ta.login(T["token"], T["pin"])
        _, _, ck_b, *_ = ta.login(TB["token"], TB["pin"])

        def post(caminho, corpo, cookie=ck):
            st, b, *_ = ta.req("POST", caminho, corpo, cookie=cookie, headers=BOA)
            return st, b

        print("2.2 Aprovar post (Notion: Aprovação, Respondido em; Status continua)")
        alvo = posts["Teste: para aprovar"]
        st, b = post("approve.php", {"id": h(alvo), "decision": "aprovar"})
        salvar("approve/ok-aprovar.json", b)
        p = props(alvo)
        ok(st == 200 and b.get("result") == "ok" and b["item"]["status"] == "aprovado", "aprovar → 200 ok, status aprovado", f"{st} {b}")
        ok(sel(p, "Aprovação") == "Aprovado" and sel(p, "Status") == "Para aprovar", "Notion: Aprovação = Aprovado, Status = Para aprovar",
           f"{sel(p, 'Aprovação')} / {sel(p, 'Status')}")
        ok((p["Respondido em"].get("date") or {}).get("start", "")[:10] == hoje.isoformat(), "Notion: Respondido em = hoje",
           str(p["Respondido em"].get("date")))
        st, b = post("approve.php", {"id": h(alvo), "decision": "ajuste", "comment": "x"})
        ok(st == 200 and b.get("result") == "ja_respondido" and sel(props(alvo), "Aprovação") == "Aprovado",
           "2ª resposta → ja_respondido, Notion não muda", f"{st} {b.get('result')}")
        alvo = posts["Teste Loja: post do dia"]
        st, b = post("approve.php", {"id": h(alvo), "decision": "ajuste", "comment": COMENTARIO})
        salvar("approve/ok-ajuste.json", b)
        p = props(alvo)
        ok(st == 200 and b.get("result") == "ok" and b["item"]["status"] == "ajuste_pedido", "ajuste na marca Teste Loja → ok", f"{st} {b}")
        ok(sel(p, "Aprovação") == "Ajuste pedido" and ta.texto(p["Comentário do cliente"]) == COMENTARIO,
           "Notion: Aprovação = Ajuste pedido + comentário", sel(p, "Aprovação"))
        st, b = get_item(h(alvo), ck)
        ok(st == 200 and b["item"].get("answer", {}).get("comment") == COMENTARIO, "item.php mostra o comentário logo depois", f"{st}")
        st, b = post("approve.php", {"id": h(posts["Teste B: post"]), "decision": "aprovar"})
        ok(st == 403 and b.get("error") == "sem_permissao", "Teste aprova post do Teste B → 403 sem_permissao", f"{st} {b}")
        st, b = post("approve.php", {"id": h(posts["Teste: em produção"]), "decision": "aprovar"})
        ok(st == 200 and b.get("result") == "fora_de_aprovacao", "post Em produção → fora_de_aprovacao", f"{st} {b.get('result')}")

        print("2.3 Sugestão (Notion: nova página em Sugestões)")
        st, b = post("suggestions.php", {"type": "ideia", "note": NOTA})
        salvar("suggestions/created-ideia.json", b)
        ok(st == 200 and b.get("item"), "sugestão → 200 com item", f"{st} {b}")
        if b.get("item"):
            p = props(b["item"]["id"])
            ok(seed.rel_ids({"properties": p}) == {T["page"]}, "Notion: Cliente = Teste")
            ok(sel(p, "Tipo") == "Ideia" and sel(p, "Status") == "Recebida" and ta.texto(p["Nota"]) == NOTA,
               "Notion: Tipo Ideia, Status Recebida, Nota = texto", f"{sel(p, 'Tipo')} {sel(p, 'Status')}")
            ok(ta.texto(p["Título"]) == NOTA, "Notion: Título = 1ª linha da ideia", ta.texto(p["Título"]))
            st2, lista = ta.req("GET", "suggestions.php", cookie=ck)[:2]
            ok(st2 == 200 and any(x["id"] == b["item"]["id"] for x in lista["items"]), "GET suggestions.php já lista a nova")
        st, b = post("suggestions.php", {"type": "reel", "link": "https://www.instagram.com/reel/TESTE-AO-VIVO/", "brand": loja["id"]})
        salvar("suggestions/created.json", b)
        ok(st == 200 and b.get("item") and seed.rel_ids({"properties": props(b["item"]["id"])}) == {loja["page"]},
           "sugestão com brand = Teste Loja → Cliente = Teste Loja", f"{st}")
        st, b = post("suggestions.php", {"type": "reel", "link": "https://www.instagram.com/reel/X/", "brand": T["id"]}, cookie=ck_b)
        ok(st == 403 and b.get("error") == "sem_permissao", "Teste B manda sugestão na marca do Teste → 403", f"{st} {b}")

        print("2.4 Sugerir gravação (Notion: Gravação SEM Data)")
        st, b = post("requests.php", {"note": NOTA, "options": [{"date": dia(3), "period": "tarde"}, {"date": dia(4)}]})
        salvar("requests/created.json", b)
        ok(st == 200 and b.get("item") and b["item"]["status"] == "solicitada_cliente" and b["item"]["start"] is None,
           "pedido → 200, solicitada_cliente, sem data", f"{st} {b}")
        if b.get("item"):
            p = props(b["item"]["id"])
            ok(sel(p, "Status") == "Solicitada pelo cliente" and data(p) is None, "Notion: Status Solicitada pelo cliente, Data vazia",
               f"{sel(p, 'Status')} {data(p)}")
            pedido = ta.texto(p["Pedido do cliente"])
            ok(NOTA in pedido and "tarde" in pedido, "Notion: Pedido do cliente tem o texto e as datas", pedido[:60])
            ok(ta.texto(p["Título"]).startswith("Pedido de gravação · "), "Notion: Título 'Pedido de gravação · …'", ta.texto(p["Título"]))
            st2, lista = ta.req("GET", "requests.php", cookie=ck)[:2]
            ok(st2 == 200 and any(x["id"] == b["item"]["id"] for x in lista["items"]), "GET requests.php já lista o pedido")
            st2, sem = ta.req("GET", f"item.php?id={b['item']['id']}", cookie=ck)[:2]
            ok(st2 == 404, "pedido sem data não abre no item.php (não está no calendário)", str(st2))
        st, b = post("requests.php", {"note": NOTA, "options": [{"date": dia(-1)}]})
        ok(st == 422 and b.get("field") == "date", "data no passado → 422 field date", f"{st} {b}")

        print("2.4 Pedir remarcação (Notion: Status muda, Data NÃO)")
        alvo = gravs["Teste: virada"]
        antes = data(props(alvo))
        st, b = post("reschedule.php", {"id": h(alvo), "reason": MOTIVO, "options": [{"date": dia(5), "period": "manha"}]})
        salvar("reschedule/ok.json", b)
        p = props(alvo)
        ok(st == 200 and b.get("result") == "ok" and b["item"]["status"] == "pedido_remarcacao", "remarcação → ok", f"{st} {b}")
        ok(sel(p, "Status") == "Pedido de remarcação", "Notion: Status = Pedido de remarcação", sel(p, "Status"))
        ok(data(p) == antes, "Notion: Data igual a antes", f"{antes} → {data(p)}")
        ok(MOTIVO in ta.texto(p["Pedido do cliente"]), "Notion: Pedido do cliente tem o motivo")
        st, b = post("reschedule.php", {"id": h(alvo), "reason": MOTIVO, "options": [{"date": dia(5)}]})
        salvar("reschedule/ja-pedido.json", b)
        ok(st == 200 and b.get("result") == "ja_pedido", "2ª vez → ja_pedido", f"{st} {b.get('result')}")
        st, b = post("reschedule.php", {"id": h(gravs["Teste: virada"]), "reason": MOTIVO, "options": [{"date": dia(5)}]}, cookie=ck_b)
        ok(st == 403 and b.get("error") == "sem_permissao", "Teste B pede remarcação da gravação do Teste → 403", f"{st} {b}")
        st, b = post("reschedule.php", {"id": h(posts["Teste: em produção"]), "reason": MOTIVO, "options": [{"date": dia(5)}]})
        ok(st == 403, "id de post em reschedule.php → 403", str(st))

        print("Depois")
        novo = open(audit, encoding="utf-8").read()[audit_antes:] if os.path.isfile(audit) else ""
        ok(novo.count("\tok\n") >= 6, "audit.log ganhou as linhas das ações", str(novo.count("\tok\n")))
        ok(not any(x in novo for x in (NOTA, MOTIVO, COMENTARIO, "TESTE-AO-VIVO")), "audit.log sem o texto do cliente")
        r = subprocess.run(["node", os.path.join(RAIZ, "scripts", "check-contract.mjs"), f"--dir={saida}"],
                           capture_output=True, text=True, encoding="utf-8")
        ok(r.returncode == 0, "respostas reais batem com o contrato (docs/API.md)", (r.stdout + r.stderr)[-300:])
    finally:
        php.terminate()
    print("\n✓ Todas as ações funcionam no Notion de verdade." if not falhas else f"\n✗ {len(falhas)} falha(s).")
    print("Agora: python tools/seed_teste.py --remover")
    return 1 if falhas else 0


def get_item(iid, ck):
    st, b, *_ = ta.req("GET", f"item.php?id={iid}", cookie=ck)
    return st, b


if __name__ == "__main__":
    sys.exit(main())
