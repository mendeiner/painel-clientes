"""Testes da etapa 1.4 (week / month / item) contra o PHP local e o Notion real.

Uso:  python tools/test_endpoints.py

- Sobe um PHP próprio (porta 8799), entra como "Teste" e "Teste B".
- Salva as respostas reais no formato de src/fixtures e roda scripts/check-contract.mjs --dir sobre elas.
- Compara com as fixtures (golden): ids, meta e today ignorados.
- Isolamento: Teste nunca vê Teste B (e vice-versa) nem o post sem Cliente, em nenhum endpoint.
- Casos de borda REAIS no Notion, só com dados fictícios, desfeitos no fim (mesmo se falhar):
    * cria um post do Teste no domingo 13/12 às 23:30 (no Notion vira 14/12 02:30 UTC)
    * liga o post do Teste B à gravação do Teste
"""
import json
import re
import os
import shutil
import subprocess
import sys
import tempfile
import time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_access as ta  # noqa: E402  (helpers: notion, req, login, limpar, cfg)

RAIZ = ta.RAIZ
FIX = os.path.join(RAIZ, "src", "fixtures")
falhas = []


def ok(cond, nome, extra=""):
    print(("  ✓ " if cond else "  ✗ ") + nome + (f"  [{extra}]" if extra and not cond else ""))
    if not cond:
        falhas.append(nome)


def get(caminho, ck):
    st, body, *_ = ta.req("GET", caminho, cookie=ck)
    return st, body


def norm(d, marcas=None):
    """Ids → <id>; brand → brand NAME (marcas = {key: name} from that login's session)."""
    d = json.loads(json.dumps(d))
    d.pop("meta", None)
    d.pop("today", None)
    marcas = marcas or {}

    def walk(x):
        if isinstance(x, dict):
            return {k: ("<id>" if k == "id" else marcas.get(v, "<marca?>") if k == "brand" else walk(v)) for k, v in x.items()}
        if isinstance(x, list):
            return [walk(v) for v in x]
        return x
    return walk(d)


def ids_in(x, out=None):
    out = set() if out is None else out
    if isinstance(x, dict):
        for k, v in x.items():
            if k == "id":
                out.add(v)
            ids_in(v, out)
    elif isinstance(x, list):
        for v in x:
            ids_in(v, out)
    return out


def posts_notion():
    ds = ta.cfg["data_sources"]["Posts"]
    r = ta.notion("POST", f"/data_sources/{ds}/query?filter_properties[]=T%C3%ADtulo", {"page_size": 100})
    return {ta.texto(p["properties"]["Título"]): p["id"] for p in r["results"]}


def gravacoes_notion():
    ds = ta.cfg["data_sources"]["Gravações"]
    r = ta.notion("POST", f"/data_sources/{ds}/query?filter_properties[]=T%C3%ADtulo", {"page_size": 100})
    return {ta.texto(p["properties"]["Título"]): p["id"] for p in r["results"]}


def lixeira(page_id):
    try:
        ta.notion("PATCH", f"/pages/{page_id}", {"in_trash": True})
    except Exception:
        ta.notion("PATCH", f"/pages/{page_id}", {"archived": True})


def norm_ics(raw):
    """ids → <id>, DTSTAMP (= when the data was read) dropped."""
    raw = re.sub(r"UID:[0-9a-f]{32}@", "UID:<id>@", raw)
    return "\r\n".join(l for l in raw.split("\r\n") if not l.startswith("DTSTAMP:"))


def ics(token, metodo="GET"):
    return ta.req(metodo, f"ics.php?t={token}")


def marcas_de(sess):
    return {b["key"]: b["name"] for b in sess["brands"]}


def fx(*rel):
    return json.load(open(os.path.join(FIX, *rel), encoding="utf-8"))


def main():
    cl = ta.clientes()
    T, TB, CAFE = cl["Teste"], cl["Teste B"], cl["Teste Café"]
    FXM = marcas_de(fx("session.json"))
    FXM_B = marcas_de(fx("teste-b", "session.json"))
    FXM_C = marcas_de(fx("teste-cafe", "session.json"))
    posts = posts_notion()
    gravs = gravacoes_notion()
    id_sem_cliente = posts["Ideia interna"].replace("-", "")
    id_post_b = posts["Teste B: post"].replace("-", "")
    page_post_b = posts["Teste B: post"]
    page_grav_semana = gravs["Teste: gravação da semana"]
    saida = tempfile.mkdtemp(prefix="painel_live_")
    temp_post = None

    php = subprocess.Popen([os.path.join(RAIZ, "tools", "php", "php.exe"), "-c", os.path.join(RAIZ, "tools", "php", "php.ini"),
                            "-S", f"127.0.0.1:{ta.PORTA}", "-t", os.path.join(RAIZ, "public")],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)

    def salvar_txt(rel, text):
        p = os.path.join(saida, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        open(p, "w", encoding="utf-8", newline="").write(text)

    def salvar(rel, data):
        p = os.path.join(saida, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        json.dump(data, open(p, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

    try:
        ta.limpar("cache", "ratelimit")
        _, sess, ck, *_ = ta.login(T["token"], T["pin"])
        _, sess_b, ck_b, *_ = ta.login(TB["token"], TB["pin"])
        _, sess_c, ck_c, *_ = ta.login(CAFE["token"], CAFE["pin"])
        salvar("session.json", sess)
        salvar("teste-b/session.json", sess_b)
        salvar("teste-cafe/session.json", sess_c)
        M, M_B, M_C = marcas_de(sess), marcas_de(sess_b), marcas_de(sess_c)

        print("0. Marcas por login (1.5a)")
        for nome, se, f in [("Teste", sess, "session.json"), ("Teste B", sess_b, "teste-b/session.json"), ("Teste Café", sess_c, "teste-cafe/session.json")]:
            esperado = [(b["name"], b["color"]) for b in fx(*f.split("/"))["brands"]]
            ok([(b["name"], b["color"]) for b in se["brands"]] == esperado, f"{nome}: marcas e cores = fixture", json.dumps(se["brands"], ensure_ascii=False))
        ok(sess["brands"][0]["key"] == T["id"] and set(M) == {T["id"], cl["Teste Loja"]["id"], CAFE["id"]}, "Teste: chaves = Teste, Teste Loja, Teste Café (ids reais)")

        print("1. Respostas do Teste = fixtures (golden)")
        teste_ids = set()
        for w in ["2026-12-07", "2026-12-14", "2026-06-08", "2027-01-11"]:
            st, b = get(f"week.php?start={w}", ck)
            salvar(f"week/{w}.json", b)
            teste_ids |= ids_in(b)
            ok(st == 200 and norm(b, M) == norm(fx("week", f"{w}.json"), FXM), f"week {w} = fixture", f"{st}")
        for m in ["2026-12", "2026-06", "2027-01"]:
            st, b = get(f"month.php?ym={m}", ck)
            salvar(f"month/{m}.json", b)
            teste_ids |= ids_in(b)
            ok(st == 200 and norm(b, M) == norm(fx("month", f"{m}.json"), FXM), f"month {m} = fixture", f"{st}")
        fx_items = {}
        for f in os.listdir(os.path.join(FIX, "item")):
            d = json.load(open(os.path.join(FIX, "item", f), encoding="utf-8"))
            fx_items[d["item"]["title"]] = d
        iguais, abertos = 0, 0
        for iid in sorted(teste_ids):
            st, b = get(f"item.php?id={iid}", ck)
            salvar(f"item/{iid}.json", b)
            abertos += st == 200
            titulo = b.get("item", {}).get("title")
            if titulo not in fx_items:
                continue  # dia cheio: coberto pela week; a fixture guarda só uma amostra
            if st == 200 and norm(b, M) == norm(fx_items[titulo], FXM):
                iguais += 1
            else:
                ok(False, f"item {titulo} = fixture", f"{st}")
        ok(abertos == len(teste_ids), f"todos os {len(teste_ids)} itens da conta do Teste abrem (200)", str(abertos))
        ok(iguais == len(fx_items), f"{iguais}/{len(fx_items)} itens do Teste = fixtures")
        st, b = get("week.php?start=2026-12-07", ck_b)
        salvar("teste-b/week/2026-12-07.json", b)
        ok(st == 200 and norm(b, M_B) == norm(fx("teste-b", "week", "2026-12-07.json"), FXM_B), "week do Teste B = fixture (ele + Teste B Filial)")
        st, b = get("week.php?start=2026-12-07", ck_c)
        salvar("teste-cafe/week/2026-12-07.json", b)
        cafe_ids = ids_in(b)
        ok(st == 200 and norm(b, M_C) == norm(fx("teste-cafe", "week", "2026-12-07.json"), FXM_C), "week do login Teste Café = fixture (só ela)")
        # 2.4: pedidos esperando o Bruno (tools/seed_teste_marcas.py cria os mesmos das fixtures)
        st, b = get("requests.php", ck)
        salvar("requests.json", b)
        ok(st == 200 and norm(b, M) == norm(fx("requests.json"), FXM), "requests do Teste = fixture (remarcação com data, pedido sem data)", f"{st}")
        st, b = get("requests.php", ck_b)
        salvar("teste-b/requests.json", b)
        ok(st == 200 and norm(b, M_B) == norm(fx("teste-b", "requests.json"), FXM_B), "requests do Teste B = fixture (só o dele)", f"{st}")
        st, b = get("week.php", ck)
        ok(st == 200 and b["start"] <= b["today"] <= b["end"] and b["start"] == ta_monday(b["today"]), "week sem start = semana atual (seg–dom com hoje)", f"{b.get('start')} {b.get('today')}")
        st, b = get("month.php", ck)
        ok(st == 200 and b["month"] == b["today"][:7], "month sem ym = mês atual")

        print("2. Isolamento")
        for nome, ck_x, alvo in [("Teste → post do Teste B", ck, id_post_b), ("Teste → post SEM Cliente", ck, id_sem_cliente),
                                 ("Teste B → post SEM Cliente", ck_b, id_sem_cliente)]:
            st, b = get(f"item.php?id={alvo}", ck_x)
            ok(st == 404 and b.get("error") == "nao_encontrado", f"item.php {nome} → 404", f"{st}")
        st_u, b_u = get("item.php?id=" + "f" * 32, ck)
        st_o, b_o = get(f"item.php?id={id_post_b}", ck)
        ok((st_u, b_u) == (st_o, b_o), "id de outro cliente = resposta idêntica a id inexistente")
        vazou = [i for i in teste_ids if get(f"item.php?id={i}", ck_b)[0] != 404]
        ok(not vazou, f"Teste B → todos os {len(teste_ids)} itens do Teste → 404", str(len(vazou)))
        todos = json.dumps([json.load(open(os.path.join(dp, f), encoding="utf-8")) for dp, _, fs in os.walk(saida) for f in fs if "teste-b" not in dp and f != "session.json"])
        ok(id_post_b not in todos and id_sem_cliente not in todos and "Ideia interna" not in todos and "Teste B" not in todos and "Teste C:" not in todos,
           "nenhuma resposta do Teste contém Teste B, Teste B Filial, Teste C ou o post sem Cliente")
        id_c = posts["Teste C: post"].replace("-", "")
        id_filial = posts["Teste B Filial: post"].replace("-", "")
        ok(get(f"item.php?id={id_c}", ck)[0] == 404 and get(f"item.php?id={id_filial}", ck)[0] == 404, "Teste → post da Teste C / Teste B Filial → 404")
        ok(get(f"item.php?id={id_filial}", ck_b)[0] == 200, "Teste B → post da Teste B Filial (marca dele) → 200")
        loja_ids = {i for i in teste_ids if i not in cafe_ids}
        vaz_c = [i for i in loja_ids if get(f"item.php?id={i}", ck_c)[0] != 404]
        ok(not vaz_c, f"login Teste Café → {len(loja_ids)} itens do Teste / Teste Loja → 404", str(len(vaz_c)))
        _, bb = get("week.php?start=2026-12-07", ck_b)
        ok(not (ids_in(bb) & teste_ids), "week do Teste B não tem itens da conta do Teste")
        for m in ["2026-12", "2026-06", "2027-01"]:
            _, b = get(f"month.php?ym={m}", ck_b)
            ok(not (ids_in(b) & teste_ids), f"month {m} do Teste B não tem itens do Teste")

        print("3. Regras de dia")
        _, w = get("week.php?start=2026-12-07", ck)
        dia = {d["date"]: d["items"] for d in w["days"]}
        so_dia = [x for x in dia["2026-12-12"] if x["title"] == "Teste: só o dia"]
        ok(so_dia and so_dia[0]["allDay"] and so_dia[0]["start"] == "2026-12-12", "post sem hora → allDay, start = data")
        ok(any(x["title"] == "Teste: virada" for x in dia["2026-12-11"]) and any(x["title"] == "Teste: virada" for x in dia["2026-12-12"]),
           "gravação 22:00–01:00 aparece em 11 e 12/12")
        _, g = get(f"item.php?id={gravs['Teste: gravação da semana'].replace('-', '')}", ck)
        ok(g["item"]["durationMinutes"] == 180 and len(g["item"]["checklist"]) == 3 and len(g["item"]["posts"]) == 2,
           "gravação: 180 min, checklist 3 itens, 2 posts ligados")

        print("4. Parâmetros e erros")
        casos = [("week.php?start=2026-12-08", 400, "start não é segunda"), ("week.php?start=2026-02-30", 400, "data impossível"),
                 ("week.php?start=abc", 400, "start lixo"), ("month.php?ym=2026-13", 400, "mês 13"), ("month.php?ym=26-1", 400, "ym lixo"),
                 ("item.php?id=xyz", 400, "id fora do formato"), ("item.php", 400, "sem id")]
        for path, esperado, nome in casos:
            st, b = get(path, ck)
            ok(st == esperado and b.get("error") == "parametro_invalido", f"{nome} → {esperado}", f"{st} {b}")
            salvar("errors/400.json", b)
        for path in ["week.php", "month.php", f"item.php?id={id_post_b}"]:
            st, b = get(path, None)
            ok(st == 401 and b.get("error") == "sem_sessao", f"{path.split('?')[0]} sem cookie → 401")
            salvar("errors/401.json", b)
        st, b, _, _, hd = ta.req("POST", "week.php", {}, cookie=ck, headers={"X-Painel": "1"})
        ok(st == 405 and hd.get("Allow") == "GET", "POST week.php → 405 Allow: GET")
        salvar("errors/405.json", b)
        st, b = get(f"item.php?id={id_post_b}", ck)
        salvar("errors/404.json", b)

        print("5. Casos de borda reais no Notion (dados fictícios, desfeitos no fim)")
        ds = ta.cfg["data_sources"]["Posts"]
        temp_post = ta.notion("POST", "/pages", {
            "parent": {"type": "data_source_id", "data_source_id": ds},
            "properties": {
                "Título": {"title": [{"text": {"content": "Teste: domingo 23h30 (temporário)"}}]},
                "Cliente": {"relation": [{"id": T["page"]}]},
                "Data": {"date": {"start": "2026-12-13T23:30:00-03:00"}},
                "Status": {"select": {"name": "Agendado"}},
                "Plataforma": {"multi_select": [{"name": "IG Reel"}]},
            }})["id"]
        ta.notion("PATCH", f"/pages/{page_post_b}", {"properties": {"Gravação": {"relation": [{"id": page_grav_semana}]}}})
        ta.limpar("cache")
        _, w = get("week.php?start=2026-12-07", ck)
        _, w2 = get("week.php?start=2026-12-14", ck)
        dom = [x for d in w["days"] if d["date"] == "2026-12-13" for x in d["items"] if "domingo" in x["title"]]
        ok(len(dom) == 1 and dom[0]["start"] == "2026-12-13T23:30:00-03:00", "post domingo 23:30 → semana 07–13, dia 13, -03:00", json.dumps(dom))
        ok(not any("domingo" in x["title"] for d in w2["days"] for x in d["items"]), "…e NÃO na semana seguinte (14/12)")
        _, g = get(f"item.php?id={gravs['Teste: gravação da semana'].replace('-', '')}", ck)
        ok(len(g["item"]["posts"]) == 2 and id_post_b not in json.dumps(g), "gravação do Teste ligada a post do Teste B → mostra só os 2 posts do Teste")
        _, pb = get(f"item.php?id={id_post_b}", ck_b)
        ok(pb["item"]["recording"] is None, "post do Teste B ligado à gravação do Teste → recording = null para o Teste B")
        salvar("item/live-temp-post-b.json", pb)

        page_st = posts["Teste Loja: stories"]
        id_st = page_st.replace("-", "")
        _, it = get(f"item.php?id={id_st}", ck)
        ok(it["item"]["stories"] == {"total": 2, "posted": 1} and it["item"]["allDay"], "linha de stories da Teste Loja → {total 2, posted 1}, dia todo")
        ta.notion("PATCH", f"/pages/{page_st}", {"properties": {"Stories postados": {"number": 5}}})
        ta.limpar("cache")
        _, it = get(f"item.php?id={id_st}", ck)
        ok(it["item"]["stories"] == {"total": 2, "posted": 2}, "Stories postados 5 de 2 → mostra 2/2 (nunca passa do total)", json.dumps(it["item"]["stories"]))
        ta.notion("PATCH", f"/pages/{page_st}", {"properties": {"Stories": {"number": None}, "Stories postados": {"number": 1}}})
        ta.limpar("cache")
        _, it = get(f"item.php?id={id_st}", ck)
        ok(it["item"]["stories"] is None, "Stories vazio → stories = null (vira um post comum)")

        print("5b. Calendário (ics.php), sem cookie")
        st, raw, _, _, hd = ics(T["ics"])
        salvar_txt("ics/teste.ics", raw)
        fx_ics = open(os.path.join(FIX, "ics", "teste.ics"), encoding="utf-8", newline="").read()
        ok(st == 200 and hd.get("Content-Type", "").startswith("text/calendar"), "ICS do Teste → 200 text/calendar", f"{st} {hd.get('Content-Type')}")
        ok(norm_ics(raw) == norm_ics(fx_ics), "ICS do Teste = fixture (ids e DTSTAMP ignorados)")
        ok("SUMMARY:Teste Loja · Gravação na loja" in raw and "DTEND;VALUE=DATE:20261217" in raw, "gravação da Teste Loja: prefixo da marca + dia inteiro (DTEND exclusivo)")
        ok(not any(t in raw for t in posts) and "Teste B" not in raw and "Teste C" not in raw, "ICS do Teste sem posts e sem Teste B / Teste C")
        st, raw_c, *_ = ics(CAFE["ics"])
        salvar_txt("ics/teste-cafe.ics", raw_c)
        ok(st == 200 and norm_ics(raw_c) == norm_ics(open(os.path.join(FIX, "ics", "teste-cafe.ics"), encoding="utf-8", newline="").read()),
           "ICS do login Teste Café = fixture (só ela: calendário vazio, válido)")
        st, raw_b, *_ = ics(TB["ics"])
        ok(st == 200 and "Teste:" not in raw_b and "Teste Loja" not in raw_b, "ICS do Teste B sem nada da conta do Teste")
        r404 = [ics("X" * 32)[:2], ics("curto")[:2], ics("")[:2]]
        ok(all(x == (404, "Not found\n") for x in r404), "token desconhecido / formato errado / vazio → 404 texto igual", str(r404))
        st, _, _, _, hd = ics(T["ics"], "POST")
        ok(st == 405 and "GET" in hd.get("Allow", ""), "POST ics.php → 405")
        ta.set_ativo(CAFE["page"], False)
        ta.limpar("cache")
        ok(ics(CAFE["ics"])[:2] == (404, "Not found\n"), "cliente inativo → o mesmo 404 de token desconhecido")
        ta.set_ativo(CAFE["page"], True)
        page_virada = gravs["Teste: virada"]
        ta.notion("PATCH", f"/pages/{page_virada}", {"properties": {"Endereço": {"rich_text": [{"text": {"content": "Rua Editada; 789, Teste"}}]}}})
        ta.limpar("cache")
        _, raw2, *_ = ics(T["ics"])
        ok(r"LOCATION:Rua Editada\; 789\, Teste" in raw2, "edição no Notion aparece no ICS (com ; e , escapados)")
    finally:
        if "page_virada" in locals():
            ta.notion("PATCH", f"/pages/{page_virada}", {"properties": {"Endereço": {"rich_text": [{"text": {"content": "Av. Exemplo, 456 - Vila Velha - ES"}}]}}})
        if "CAFE" in locals() and not ta.clientes()["Teste Café"]["ativo"]:
            ta.set_ativo(CAFE["page"], True)
        if "page_st" in locals():
            ta.notion("PATCH", f"/pages/{page_st}", {"properties": {"Stories": {"number": 2}, "Stories postados": {"number": 1}}})
        if temp_post:
            lixeira(temp_post)
        ta.notion("PATCH", f"/pages/{page_post_b}", {"properties": {"Gravação": {"relation": []}}})
        ta.limpar("cache", "ratelimit")
        restante = posts_notion()
        print(f"\nNotion restaurado: post temporário removido={'sim' if not any('temporário' in t for t in restante) else 'NÃO'}")
        php.terminate()

    print("6. Contrato (scripts/check-contract.mjs --dir) sobre as respostas reais")
    r = subprocess.run(["node", os.path.join(RAIZ, "scripts", "check-contract.mjs"), f"--dir={saida}"], capture_output=True, text=True, encoding="utf-8")
    print("  " + r.stdout.strip().replace("\n", "\n  "))
    ok(r.returncode == 0, "todas as respostas reais batem com docs/API.md")
    shutil.rmtree(saida, ignore_errors=True)

    print(f"\n{len(falhas)} falha(s)." if falhas else "\n✓ Todos os testes dos endpoints passaram.")
    sys.exit(1 if falhas else 0)


def ta_monday(ymd):
    import datetime
    d = datetime.date.fromisoformat(ymd)
    return (d - datetime.timedelta(days=d.weekday())).isoformat()


if __name__ == "__main__":
    main()
