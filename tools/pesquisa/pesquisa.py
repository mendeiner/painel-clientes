"""One weekly research asked for in the panel (6.9.6). pc_worker.py runs the four steps, each one in the task's own folder:

  pesquisa.py perguntas   what people ask and complain about (YouTube comments, Reddit when it answers)
  pesquisa.py buscas      what people type on Google and YouTube, and what is rising today
  pesquisa.py radar       short videos that went far beyond their channel
  pesquisa.py pautas      Claude crosses the three and writes 5 pautas; entrega.json goes to the panel

The request is pedido.json {marca, tema, votos, claude, casa}. "casa" is what this brand really published and planned, without its name:
the searches go after its own subjects (assuntos.json), videos of anything else are left out, and every pauta points at a line of it.
Each step can run again after an interruption. Claude gets text only: no
tools, no files, no internet. Every pauta must point at things really found (by id), and the numbers shown come from here, never
from its answer. The client's name is never sent anywhere.
"""
import hashlib
import json
import re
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
ASSUNTOS = 5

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
- Um reel parte de um vídeo (v) que serve para o tema: use a ideia dele adaptada para a loja, sem copiar, e ponha o id nas evidencias. O Bruno vai assistir a esse vídeo. Só cite um vídeo se a pauta realmente vem dele.
- Pautas diferentes entre si. Achado que não tem a ver com um comércio deste tema, ou que fala de programa de TV, novela, jogo ou desenho: ignore. Nunca imite um programa de TV. O gosto do Bruno vale mais que os números."""


CASA = """
Você também recebe "casa": o que ESTE comércio publicou, está produzindo ou planejou (ids m), "hoje" e "ja_sugeridas". Isso manda mais que os achados:
- Só escreva sobre prato, produto, serviço ou situação que aparece em "casa". Achado de outra coisa (outro prato, outro tipo de comida ou de loja): ignore, mesmo com números altos.
- Cada pauta ganha mais um campo: "casa": ["ids m que provam que o comércio faz isso, 1 a 3"].
- Traga um ângulo que ainda não foi feito. Não repita um post publicado, planejado nem uma pauta de "ja_sugeridas".
- Olhe "hoje": nada de data que já passou.
- Não cite nomes de pessoas que apareçam ali."""

ESCOLHER = """Você escolhe o que pesquisar para um comércio local brasileiro. """ + REGRA_DADOS + """
Recebe "casa": o que ele publicou, está produzindo ou planejou, cada linha com um id; o tema pedido; e a data de hoje.
Escolha até 5 assuntos concretos que ESTE comércio faz e que muita gente procura no YouTube: um prato, um produto, uma técnica, uma ocasião.
Cada um: {"termo": "1 a 3 palavras, como as pessoas digitam", "casa": ["ids das linhas onde ele aparece"]}
- Use as palavras que estão nas linhas. Não acrescente nada que não esteja nelas.
- Prefira o que é próprio da casa e o que está em produção ou planejado. Assuntos bem diferentes entre si, e mais perto do tema quando ele ajudar.
- Nada genérico (comida, restaurante, almoço), nada de data que já passou, nenhum nome de pessoa, marca ou cidade."""


def linhas(pedido):
    """id → one line of what the brand does."""
    casa = pedido.get("casa") or {}
    return {f"m{n}": c for n, c in enumerate(casa.get("linhas") or []) if isinstance(c, dict) and str(c.get("texto") or "").strip()}


def raizes(texto):
    return {p[:5] for p in fontes.palavras(texto)}


def nomeia(termo, texto):
    """Every word of the subject is in the text (hashtags don't count: anyone borrows them)."""
    pedidas = raizes(termo) - {"meme", "memes", "video"}
    return bool(pedidas) and pedidas <= raizes(re.sub(r"#\S+", " ", texto))


def assuntos(pedido, pasta, pergunta):
    """What to search for besides the theme: words really found in the brand's own posts."""
    arquivo, casa = pasta / "assuntos.json", linhas(pedido)
    if arquivo.is_file():
        return ler_json(arquivo)
    certos = []
    if casa:
        claude = achar_claude(pedido.get("claude")) if pergunta is perguntar else ""
        dados = {"tema": pedido["tema"], "hoje": pedido["casa"].get("hoje"), "casa": [{"id": k, **c} for k, c in casa.items()]}
        for a in pergunta(claude, ESCOLHER, dados, "sonnet"):
            termo = " ".join(str(a.get("termo") or "").lower().split()) if isinstance(a, dict) else ""
            ids = [str(i) for i in a.get("casa") or []] if termo and isinstance(a.get("casa"), list) else []
            if re.fullmatch(r"[^\W_]+([ -][^\W_]+){0,3}", termo) and len(termo) <= 40 and any(i in casa and nomeia(termo, casa[i]["texto"]) for i in ids) and termo not in certos:
                certos.append(termo)
    guardar_json(arquivo, certos[:ASSUNTOS])
    return certos[:ASSUNTOS]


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


def passo_perguntas(pedido, pasta, f=fontes, pergunta=perguntar):
    avisos, extras, casa = [], assuntos(pedido, pasta, pergunta), linhas(pedido)
    if casa and not extras:
        avisos.append("Os posts desta marca ainda dizem pouco sobre o que ela faz.")
    achados, com = {}, []
    for termo in [*extras, pedido["tema"]]:
        lista = tentar(avisos, "O YouTube", f.videos, termo, *([14] if extras else []))
        if casa:   # a video of another dish or shop is no use, however many views it has
            lista = [v for v in lista if nomeia(termo, f"{v['titulo']} {v['fala']}" if termo in extras else v["titulo"]) or any(nomeia(a, v["titulo"]) for a in extras)]
        lista = [v for v in lista if v["link"] not in achados]
        achados.update((v["link"], v) for v in lista)
        com += sorted((v for v in lista if v["views"] and not v["publi"]), key=lambda v: -(v["comentarios"] or 0))[:2 if extras else 8]
    if not achados and not avisos:
        avisos.append("O YouTube não trouxe vídeos em português deste tema.")
    guardar_json(pasta / "videos.json", list(achados.values()))
    with ThreadPoolExecutor(2) as pool:
        lidos = [pool.submit(tentar, avisos, "Comentários do YouTube", f.comentarios, [v["link"] for v in com]) if com else None, pool.submit(tentar, avisos, "O Reddit", f.reddit, pedido["tema"])]
        guardar_json(pasta / "perguntas.json", f.perguntas([c for r in lidos if r for c in r.result()]))
    avisar(pasta, avisos)


def passo_buscas(pedido, pasta, f=fontes):
    avisos = []
    temas = [*(ler_json(pasta / "assuntos.json") if (pasta / "assuntos.json").is_file() else []), pedido["tema"]]
    listas = [tentar(avisos, "O Google", f.sugestoes, t) for t in temas]
    vez = [lista[n] for n in range(40) for lista in listas if n < len(lista)]   # one of each subject at a time
    guardar_json(pasta / "buscas.json", list({b["termo"]: b for b in reversed(vez)}.values())[::-1])
    guardar_json(pasta / "alta.json", tentar(avisos, "O Google Trends", f.em_alta, " ".join(temas)))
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


def da_casa(linha):
    dia = str(linha.get("dia") or "")
    quando = f" em {dia[8:10]}/{dia[5:7]}" if re.fullmatch(r"\d{4}-\d\d-\d\d", dia) and linha.get("estado") == "publicado" else ""
    texto = linha["texto"]
    return {"tipo": "casa", "texto": texto if len(texto) <= 90 else texto[:89].rsplit(" ", 1)[0] + "…", "numero": f"{linha.get('estado')}{quando}", "link": None}


def conferir(p, reais, falas, marca, casa=None, ja=()):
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
    prova = [str(i) for i in p["casa"]] if isinstance(p.get("casa"), list) else []
    if casa and (not 1 <= len(prova) <= 3 or any(i not in casa for i in prova)):
        raise PesquisaError("casa: aponte de 1 a 3 linhas de \"casa\" que mostram que o comércio faz isso. Se nenhuma mostra, troque de assunto.")
    if casa and not (raizes(" ".join([str(p.get("titulo")), str(p.get("gancho")), *map(str, p.get("roteiro") or [])])) & set().union(*(raizes(casa[i]["texto"]) for i in prova))):
        raise PesquisaError("casa: a linha apontada não fala deste assunto.")
    if str(p.get("titulo")).strip().lower() in ja:
        raise PesquisaError("titulo: esta pauta já foi sugerida.")
    if not isinstance(p.get("roteiro"), list) or not 2 <= len(p["roteiro"]) <= 6:
        raise PesquisaError("roteiro: de 2 a 6 linhas.")
    out = {"brand": marca, "titulo": texto(p.get("titulo"), "titulo", 120), "formato": p["formato"], "porque": texto(p.get("porque"), "porque", 300), "gancho": texto(p.get("gancho"), "gancho", 140),
           "roteiro": [texto(x, "roteiro", 200) for x in p["roteiro"]], "chamada": texto(p.get("chamada"), "chamada", 140), "fontes": [*([da_casa(casa[prova[0]])] if casa else []), *(reais[i] for i in dict.fromkeys(map(str, ids)))]}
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
    casa, instrucao = linhas(pedido), CEREBRO
    ja = {str(t).strip().lower() for t in (pedido.get("casa") or {}).get("ja") or []}
    if casa:
        instrucao += CASA
        dados.update(hoje=pedido["casa"].get("hoje"), casa=[{"id": k, **c} for k, c in casa.items()], ja_sugeridas=pedido["casa"].get("ja") or [])
    claude = achar_claude(pedido.get("claude")) if pergunta is perguntar else ""
    boas, sem_video = {}, {}
    for volta in range(2):
        recusadas = []
        for p in pergunta(claude, instrucao, dados, "opus")[:PAUTAS + 3]:
            try:
                certa = conferir(p, reais, [v["fala"] for v in videos], pedido["marca"], casa, ja)
                if volta == 0 and len(videos) >= MINIMO and certa["formato"] == "reel" and not any(f["tipo"] == "video" for f in certa["fontes"]):
                    sem_video[certa["id"]] = certa   # kept: it is used when the second round doesn't bring five
                    raise PesquisaError("reel sem vídeo: parta de um dos vídeos (v) que sirva para o tema.")
                boas.setdefault(certa["id"], certa)
            except PesquisaError as error:
                print(error)
                recusadas.append({"pauta": p, "problema": str(error)})
        if len(boas) >= PAUTAS or not recusadas:
            break
        dados = {**dados, "quantas": PAUTAS - len(boas), "corrija": recusadas, "ja_escritas": [b["titulo"] for b in boas.values()]}
    for k, p in sem_video.items():
        if len(boas) < PAUTAS:
            boas.setdefault(k, p)
    if len(boas) < MINIMO:
        raise PesquisaError("As pautas não ficaram boas o suficiente. Tente outro tema.")
    lista = sorted(list(boas.values())[:PAUTAS], key=lambda p: not any(f["tipo"] == "video" for f in p["fontes"]))   # the ones with a clip to watch come first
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
