"""Memes, from the search to the month's plan. An agent can run it alone: read AGENTE.md first.

  memes.py buscadores                                   the searchers and whether each one works here
  memes.py buscar yt-dlp tema "humor restaurante"       search by theme (YouTube)
  memes.py buscar yt-dlp perfil https://www.tiktok.com/@nome
  memes.py buscar tiktok-pagina links links.txt         read the numbers and the speech of these videos
  memes.py falas -n 12                                  read the speech of the most watched TikToks found by profile
  memes.py fila -n 10                                   videos still to be read, as JSON
  memes.py analisar leitura.json                        save what the agent understood of each joke
  memes.py gosto tt:123 sim "motivo"                    Bruno's answer (a video, or ideia:4)
  memes.py ranking --ordem equilibrado                  best references
  memes.py ganchos                                      ways to open a video
  memes.py ideias marca ideias.json                     save new ideas (checked)
  memes.py plano marca 2027-01                          one meme a week, saved as a private draft
  memes.py exportar marca <chave da marca no painel> ideias.json   the brand's ideas, ready for pc_worker.py --memes-enviar
  memes.py placar                                       which searcher does better
"""
import argparse
import json
import re
import sys
from pathlib import Path

import nucleo as n

ROOT = Path(__file__).resolve().parents[2]


def show(data):
    print(json.dumps(data, ensure_ascii=False, indent=1))


def load(path):
    try:
        return json.loads(Path(path).read_text(encoding="utf-8-sig"))
    except (OSError, ValueError) as error:
        raise n.MemeError(f"Não consegui ler {path}: {error}") from None


def pagina(plan):
    lines = [f"# Memes de {plan['mes']}: {plan['marca']}", "", "Rascunho. Nada foi para o painel, para o Notion nem para o cliente.", ""]
    for p in plan["pecas"]:
        r = p["roteiro"]
        lines += [f"## Semana de {p['semana'][8:]}/{p['semana'][5:7]}: {r['gancho']}", "", f"*{n.TIPOS[r['tipo']]} · {r['segundos']} s · {p['ideia_id']}*", "",
                  *[f"{i}. {f}" for i, f in enumerate(r["falas"], 1)], "", f"**Virada:** {r['virada']}", "", f"**Precisa:** {r['precisa']}", "",
                  f"**O jeito da piada veio de:** {p['link']}", ""]
    if plan["semanas_vazias"]:
        lines += ["**Semanas sem ideia:** " + ", ".join(plan["semanas_vazias"]), ""]
    if plan["reservas"]:
        lines += ["## Reservas", "", *[f"- {r['gancho']} ({r['ideia_id']})" for r in plan["reservas"]], ""]
    return "\n".join(lines)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--pasta", type=Path, default=ROOT / "private" / "memes", help="Onde ficam o banco e os planos.")
    sub = parser.add_subparsers(dest="acao", required=True)
    for name in ("buscadores", "ganchos", "placar"):
        sub.add_parser(name)
    p = sub.add_parser("buscar")
    p.add_argument("buscador")
    p.add_argument("tipo", choices=["tema", "perfil", "link", "links"])
    p.add_argument("alvo")
    p.add_argument("-n", type=int, default=12, choices=range(1, 101), metavar="1-100")
    p = sub.add_parser("falas")
    p.add_argument("-n", type=int, default=12, choices=range(1, 31), metavar="1-30")
    p = sub.add_parser("fila")
    p.add_argument("-n", type=int, default=10)
    sub.add_parser("analisar").add_argument("arquivo")
    p = sub.add_parser("gosto")
    p.add_argument("id")
    p.add_argument("voto", choices=["sim", "nao"])
    p.add_argument("porque", nargs="?", default="")
    p = sub.add_parser("ranking")
    p.add_argument("--ordem", choices=n.RANKINGS, default="equilibrado")
    p.add_argument("-n", type=int, default=15)
    p = sub.add_parser("ideias")
    p.add_argument("marca")
    p.add_argument("arquivo")
    p = sub.add_parser("plano")
    p.add_argument("marca")
    p.add_argument("mes")
    p = sub.add_parser("exportar")
    p.add_argument("marca")
    p.add_argument("chave")
    p.add_argument("arquivo")
    a = parser.parse_args()
    try:
        db = n.abrir(a.pasta / "memes.sqlite")
        if a.acao == "buscadores":
            show({k: {x: v[x] for x in ("nome", "estado", "motivo", "redes", "alvos", "sobre") if x in v} for k, v in n.buscadores().items()})
        elif a.acao == "ganchos":
            show(n.ganchos())
        elif a.acao == "placar":
            show(n.placar(db))
        elif a.acao == "buscar":
            target, kind = a.alvo, a.tipo
            if kind == "links":
                kind, target = "link", [x.strip() for x in Path(a.alvo).read_text(encoding="utf-8-sig").splitlines() if x.strip()]
            videos, failed, error = n.buscar(db, a.buscador, kind, target, a.n) if a.buscador in n.buscadores() else n.carregar(a.buscador)
            if error:
                raise n.MemeError(f"Sem resposta: {error}")
            show({"lidos": len(videos), "com_fala": sum(bool(v["fala"]) for v in videos), "falhas": failed})
        elif a.acao == "falas":
            links = n.sem_fala(db, a.n)
            videos, failed, error = n.buscar(db, "tiktok-pagina", "link", links, a.n) if links else ([], [], "")
            if error:
                raise n.MemeError(f"Sem resposta: {error}")
            show({"lidos": len(videos), "com_fala": sum(bool(v["fala"]) for v in videos), "falhas": failed})
        elif a.acao == "fila":
            show(n.fila(db, a.n))
        elif a.acao == "analisar":
            show({"guardados": n.analisar(db, load(a.arquivo))})
        elif a.acao == "gosto":
            n.votar(db, a.id, a.voto == "sim", a.porque)
            show({"gosto_por_tipo": n.gosto_por_tipo(db)})
        elif a.acao == "ranking":
            show(n.ordenar(db, a.ordem, a.n))
        elif a.acao == "ideias":
            show({"guardadas": n.criar_ideias(db, a.marca, load(a.arquivo))})
        elif a.acao == "exportar":
            if not re.fullmatch(r"[0-9a-f]{32}", a.chave):
                raise n.MemeError("A chave da marca tem 32 letras e números.")
            with db:   # from now on these ideas belong to the panel's brand, so its answers find them
                db.execute("UPDATE OR IGNORE ideias SET marca = ? WHERE marca = ?", (a.chave, a.marca))
            import rotina
            ideas = rotina.juntar_capas(n.exportar(db, a.chave), {v["id"]: v for v in n.todos(db)})
            Path(a.arquivo).write_text(json.dumps(ideas, ensure_ascii=False, indent=1), encoding="utf-8")
            show({"ideias": len(ideas), "arquivo": a.arquivo})
        elif a.acao == "plano":
            plan = n.planejar(db, n.texto(a.marca, "marca", 60), a.mes)
            slug = "".join(c if c.isalnum() else "-" for c in a.marca.lower())
            folder = a.pasta / "planos"
            folder.mkdir(parents=True, exist_ok=True)
            (folder / f"{a.mes}-{slug}.json").write_text(json.dumps(plan, ensure_ascii=False, indent=1), encoding="utf-8")
            (folder / f"{a.mes}-{slug}.md").write_text(pagina(plan), encoding="utf-8")
            show({"arquivo": str(folder / f"{a.mes}-{slug}.md"), "pecas": len(plan["pecas"]), "semanas_vazias": plan["semanas_vazias"], "reservas": len(plan["reservas"])})
    except (n.MemeError, OSError) as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
    sys.exit(main())
