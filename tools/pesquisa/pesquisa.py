"""One weekly research asked for in the panel (6.9.6). pc_worker.py runs the four steps, each one in the task's own folder:

  pesquisa.py perguntas   what people ask and complain about (YouTube comments, Reddit when it answers)
  pesquisa.py buscas      what people type on Google and YouTube, and what is rising today
  pesquisa.py radar       short videos that went far beyond their channel
  pesquisa.py pautas      Claude crosses the three and writes 5 pautas; entrega.json goes to the panel

The request is pedido.json {marca, tema, votos, claude}. Each step can run again after an interruption. Claude gets text only: no
tools, no files, no internet. Every pauta must point at things really found (by id), and the numbers shown come from here, never
from its answer. The client's name is never sent anywhere.
"""
import hashlib
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent / "memes")]
import fontes  # noqa: E402
from nucleo import MemeError as PesquisaError, copia  # noqa: E402
from rotina import REGRA_DADOS, achar_claude, guardar_json, ler_json, perguntar  # noqa: E402

PAUTAS = 5
MINIMO = 3

CEREBRO = """Você planeja posts de Instagram para um comércio local brasileiro. """ + REGRA_DADOS + """
Recebe: o tema e achados reais, cada um com um id: perguntas de clientes (p), o que as pessoas digitam (b), buscas em alta (a), vídeos que passaram do normal (v). Também o que o Bruno já gostou e não gostou.
1. Junte os achados que falam da mesma dor. 2. Escolha as dores mais fortes. 3. Escreva pautas NOVAS que respondem a elas.
Cada pauta: {"titulo": "assunto, até 80 letras", "formato": "reel" ou "feed", "porque": "por que as pessoas querem isso, até 220 letras", "gancho": "primeira frase, 0 a 3 s, até 110 letras",
"roteiro": ["3 a 25 s: 2 a 5 linhas curtas, uma cena ou fala por linha"], "chamada": "convite no fim, até 100 letras", "evidencias": ["ids dos achados usados, 1 a 4"]}
- Só use ids que recebeu. Não escreva números no "porque": eles são mostrados ao lado.
- O gancho diz o problema da pessoa, sem prometer milagre nem usar "você não vai acreditar".
- Gancho + roteiro + chamada, tudo junto, até 430 letras.
- Português do Brasil falado, simples. Gravável com um celular e a equipe da loja.
- Não invente preço, promoção, endereço, prazo nem fato sobre a marca. Não cite nomes de marcas ou de pessoas. Nada de conselho médico, jurídico ou financeiro.
- Pautas diferentes entre si. Achado que não tem a ver com um comércio deste tema: ignore. O gosto do Bruno vale mais que os números."""


def tentar(avisos, nome, funcao, *args):
    try:
        return funcao(*args)
    except Exception as error:   # a source that is down is said, never fatal
        print(nome, type(error).__name__, str(error)[:200])
        avisos.append(f"{nome} não respondeu.")
        return []


def avisar(pasta, novos):
    arquivo = pasta / "avisos.json"
    antes = ler_json(arquivo) if arquivo.is_file() else []
    guardar_json(arquivo, list(dict.fromkeys([*antes, *novos])))


def passo_perguntas(pedido, pasta, f=fontes):
    avisos = []
    achados = tentar(avisos, "O YouTube", f.videos, pedido["tema"])
    if not achados and not avisos:
        avisos.append("O YouTube não trouxe vídeos em português deste tema.")
    guardar_json(pasta / "videos.json", achados)
    com = sorted((v for v in achados if v["views"] and not v["publi"]), key=lambda v: -(v["comentarios"] or 0))[:8]
    with ThreadPoolExecutor(2) as pool:
        lidos = [pool.submit(tentar, avisos, "Comentários do YouTube", f.comentarios, [v["link"] for v in com]) if com else None, pool.submit(tentar, avisos, "O Reddit", f.reddit, pedido["tema"])]
        guardar_json(pasta / "perguntas.json", f.perguntas([c for r in lidos if r for c in r.result()]))
    avisar(pasta, avisos)


def passo_buscas(pedido, pasta, f=fontes):
    avisos = []
    guardar_json(pasta / "buscas.json", tentar(avisos, "O Google", f.sugestoes, pedido["tema"]))
    guardar_json(pasta / "alta.json", tentar(avisos, "O Google Trends", f.em_alta, pedido["tema"]))
    avisar(pasta, avisos)


def passo_radar(pedido, pasta, f=fontes):
    guardar_json(pasta / "radar.json", f.radar(ler_json(pasta / "videos.json")))


def milhar(n):
    return f"{n:,}".replace(",", ".")


def achados(pasta):
    """id → what is shown in the panel as the reason: kind, text, number and link. Built from the files, never by Claude."""
    out = {}
    for n, p in enumerate(ler_json(pasta / "perguntas.json")[:20]):
        numero = " · ".join(x for x in (f"{p['vezes']} comentários parecidos" if p["vezes"] > 1 else "", f"{milhar(p['likes'])} curtidas" if p["likes"] else "") if x)
        out[f"p{n}"] = {"tipo": "pergunta", "texto": p["texto"][:200], "numero": numero or None, "link": p["link"]}
    for n, b in enumerate(ler_json(pasta / "buscas.json")[:25]):
        out[f"b{n}"] = {"tipo": "busca", "texto": b["termo"], "numero": None, "link": None}
    for n, a in enumerate(ler_json(pasta / "alta.json")):
        out[f"a{n}"] = {"tipo": "alta", "texto": a["termo"], "numero": f"{a['volume']} buscas hoje" if a["volume"] else None, "link": None}
    for n, v in enumerate(ler_json(pasta / "radar.json")):
        out[f"v{n}"] = {"tipo": "video", "texto": v["titulo"] or "Vídeo sem título", "numero": f"{milhar(v['views'])} views · {str(v['vezes']).replace('.', ',')}x os inscritos", "link": v["link"]}
    return out


def nota(p):
    """The script as one note, as it goes into the plan (max 500 there). Same text as painel_pauta_nota() in lib/pesquisa.php."""
    return "\n".join([f"Gancho: {p['gancho']}", *p["roteiro"], f"Chamada: {p['chamada']}"])


def conferir(p, reais, falas, marca):
    def texto(v, campo, maximo):
        v = " ".join(v.split()) if isinstance(v, str) else ""
        if not 1 <= len(v) <= maximo:
            raise PesquisaError(f"{campo}: de 1 a {maximo} letras.")
        return v
    if not isinstance(p, dict) or p.get("formato") not in ("reel", "feed"):
        raise PesquisaError("formato: reel ou feed.")
    ids = p.get("evidencias")
    if not isinstance(ids, list) or not 1 <= len(ids) <= 5 or any(i not in reais for i in map(str, ids)):
        raise PesquisaError("evidencias: use só os ids que recebeu, de 1 a 5.")
    if not isinstance(p.get("roteiro"), list) or not 2 <= len(p["roteiro"]) <= 6:
        raise PesquisaError("roteiro: de 2 a 6 linhas.")
    out = {"brand": marca, "titulo": texto(p.get("titulo"), "titulo", 120), "formato": p["formato"], "porque": texto(p.get("porque"), "porque", 300), "gancho": texto(p.get("gancho"), "gancho", 140),
           "roteiro": [texto(x, "roteiro", 200) for x in p["roteiro"]], "chamada": texto(p.get("chamada"), "chamada", 140), "fontes": [reais[i] for i in dict.fromkeys(map(str, ids))]}
    if len(nota(out)) > 500:
        raise PesquisaError("comprido demais: gancho + roteiro + chamada até 430 letras.")
    if any(copia(nota(out), fala) for fala in falas):
        raise PesquisaError("texto copiado de um vídeo. Escreva com outras palavras.")
    return {"id": hashlib.sha256(f"pauta\0{marca}\0{out['titulo'].lower()}".encode()).hexdigest()[:16], **out}


def passo_pautas(pedido, pasta, pergunta=perguntar):
    pronto = pasta / "entrega.json"
    if pronto.is_file():
        return
    reais, videos = achados(pasta), ler_json(pasta / "radar.json")
    avisos = ler_json(pasta / "avisos.json") if (pasta / "avisos.json").is_file() else []
    if len(reais) < 3:
        raise PesquisaError("Achei pouca coisa com este tema. " + (" ".join(avisos) or "Tente palavras mais comuns."))
    minhas = [v for v in pedido.get("votos") or [] if v.get("brand") == pedido["marca"]]
    gosto = lambda sim: [{"titulo": v["titulo"], "porque": v["motivo"]} for v in minhas if v["voto"] is sim][:20]   # noqa: E731
    dados = {"tema": pedido["tema"], "quantas": PAUTAS, "achados": [{"id": k, "tipo": a["tipo"], "texto": a["texto"], "numero": a["numero"]} for k, a in reais.items()],
             "falas_dos_videos": {f"v{n}": v["fala"][:600] for n, v in enumerate(videos) if v["fala"]}, "bruno_gostou": gosto(True), "bruno_nao_gostou": gosto(False)}
    claude = achar_claude(pedido.get("claude")) if pergunta is perguntar else ""
    boas = {}
    for _ in range(2):
        recusadas = []
        for p in pergunta(claude, CEREBRO, dados, "opus")[:PAUTAS + 3]:
            try:
                certa = conferir(p, reais, [v["fala"] for v in videos], pedido["marca"])
                boas.setdefault(certa["id"], certa)
            except PesquisaError as error:
                print(error)
                recusadas.append({"pauta": p, "problema": str(error)})
        if len(boas) >= PAUTAS or not recusadas:
            break
        dados = {**dados, "quantas": PAUTAS - len(boas), "corrija": recusadas, "ja_escritas": [b["titulo"] for b in boas.values()]}
    if len(boas) < MINIMO:
        raise PesquisaError("As pautas não ficaram boas o suficiente. Tente outro tema.")
    lista = list(boas.values())[:PAUTAS]
    mostrar = [a for k in "pavb" for i, a in reais.items() if i[0] == k][:40]
    (pasta / "resultado.txt").write_text(" ".join([f"{len(lista)} pautas novas em Planejamento.", *avisos])[:500], encoding="utf-8")
    guardar_json(pronto, {"pautas": lista, "relatorio": {"brand": pedido["marca"], "tema": pedido["tema"], "achados": mostrar, "avisos": avisos[:6]}})   # last: with it on disk the step is done


PASSOS = {"perguntas": passo_perguntas, "buscas": passo_buscas, "radar": passo_radar, "pautas": passo_pautas}


def main():
    pasta = Path.cwd()
    try:
        PASSOS[sys.argv[1]](ler_json(pasta / "pedido.json"), pasta)
    except (PesquisaError, subprocess.TimeoutExpired) as error:
        text = str(error) if isinstance(error, PesquisaError) else "O Claude demorou demais. Tente mais tarde."
        (pasta / "erro.txt").write_text(text, encoding="utf-8")
        print(text)
        return 1
    return 0


if __name__ == "__main__":
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(encoding="utf-8")
    sys.exit(main())
