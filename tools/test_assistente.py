"""Etapa 5.2: o guia do assistente bate com o que o painel confere no Notion.

  python tools/test_assistente.py

Não acessa o Notion. Falha (exit 1) se:
- docs/ASSISTENTE_ESQUEMA.md não é exatamente o que `notion_schema_check.py --guia` geraria agora;
- falta nota para uma propriedade do SPEC, ou sobra nota;
- um nome de banco, propriedade ou opção do SPEC não aparece no guia;
- docs/ASSISTENTE.md perdeu uma das regras, cita nomes que não existem no SPEC, ou passa do limite das instruções.
Também prova que o teste pega uma mudança (uma opção renomeada no SPEC → o guia salvo deixa de bater).
"""
import copy
import os
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, AQUI)
RAIZ = os.path.dirname(AQUI)

from notion_schema_check import SPEC, GUIA, BANCOS_FASE6, conferir_esquema  # noqa: E402
from assistente_guia import NOTAS, gerar  # noqa: E402

INSTR = os.path.join(RAIZ, "docs", "ASSISTENTE.md")
LIMITE_INSTRUCOES = 16000  # instruções de projeto (versão nova dos Projetos: até 16.000 caracteres)

ok = falhas = 0


def check(cond, nome):
    global ok, falhas
    if cond:
        ok += 1
        print("  ✓", nome)
    else:
        falhas += 1
        print("  ✗", nome)


salvo = open(GUIA, encoding="utf-8").read() if os.path.exists(GUIA) else ""
atual = gerar(SPEC)
check(salvo == atual, "ASSISTENTE_ESQUEMA.md = gerado do SPEC (senão: notion_schema_check.py --guia)")

for banco, props in SPEC.items():
    check(f"## {banco}" in salvo, f"banco {banco} no guia")
    for nome, regra in props.items():
        check(f"| `{nome}`" in salvo, f"{banco}.{nome} no guia")
        for o in regra.get("opcoes", []) + regra.get("opcoes_fase6", []):
            check(f"`{o}`" in salvo, f"{banco}.{nome}: opção {o}")

# Notas: uma por propriedade, nenhuma sobrando
try:
    gerar(SPEC, {**NOTAS, "Posts": {k: v for k, v in NOTAS["Posts"].items() if k != "Legenda"}})
    check(False, "nota faltando é recusada")
except ValueError:
    check(True, "nota faltando é recusada")
try:
    gerar(SPEC, {**NOTAS, "Posts": {**NOTAS["Posts"], "Inventada": ("bruno", "x")}})
    check(False, "nota sobrando é recusada")
except ValueError:
    check(True, "nota sobrando é recusada")

# Os 3 tokens de acesso são segredo; os campos do painel/cliente não são "bruno"
for p in ("Token", "PIN", "Código", "ICS Token"):
    check(NOTAS["Clientes"][p][0] == "segredo", f"Clientes.{p} marcado como segredo")
for b, p in (("Posts", "Aprovação"), ("Posts", "Comentário do cliente"), ("Posts", "Respondido em"),
             ("Gravações", "Pedido do cliente"), ("Gravações", "Google Event ID")):
    check(NOTAS[b][p][0] in ("cliente", "painel"), f"{b}.{p} marcado como não mexer")

# O teste pega uma mudança no SPEC
mudado = copy.deepcopy(SPEC)
mudado["Posts"]["Status"]["opcoes"][3] = "Agendada"
check(gerar(mudado) != salvo, "opção renomeada no SPEC → o guia salvo deixa de bater")

# 6.0: o que é da Fase 6 e ainda não existe no Notion = aviso (deploy segue); com --fase6 = erro
class NotionFalso:
    """Notion de mentira montado a partir do SPEC, sem nada da Fase 6 (como está hoje)."""
    def __init__(self, com_fase6=False):
        self.bancos = {}
        for i, (banco, props) in enumerate(SPEC.items()):
            if banco in BANCOS_FASE6 and not com_fase6:
                continue
            self.bancos[f"id{i}"] = (banco, props)
        self.ids = {b: i for i, (b, _) in self.bancos.items()}
        self.com_fase6 = com_fase6

    def fontes(self):
        return [{"id": i, "title": [{"plain_text": b}]} for i, (b, _) in self.bancos.items()]

    def fonte(self, fid):
        banco, props = self.bancos[fid]
        out = {}
        for nome, regra in props.items():
            if regra.get("fase") == 6 and not self.com_fase6:
                continue
            t = regra["tipo"]
            p = {"type": t, t: {}}
            if "opcoes" in regra:
                ops = regra["opcoes"] + (regra.get("opcoes_fase6", []) if self.com_fase6 else [])
                p[t] = {"options": [{"name": o} for o in ops]}
            if t == "relation":
                rel = {"data_source_id": self.ids.get(regra["alvo"], "")}
                rel.update({"type": "dual_property", "dual_property": {"synced_property_name": regra["par"]}}
                           if "par" in regra else {"type": "single_property"})
                p["relation"] = rel
            out[nome] = p
        return {"title": [{"plain_text": banco}], "properties": out}

ids, erros, avisos = conferir_esquema(NotionFalso())
check(not erros, f"Notion de hoje (sem Fase 6): 0 erros {erros or ''}")
f6 = [a for a in avisos if a.endswith("[Fase 6]")]
check(len(f6) == 1 + 7 + 2, f"Notion de hoje: 10 avisos [Fase 6] (banco, 7 opções de Status, 2 propriedades) → {len(f6)}")
ids, erros, avisos = conferir_esquema(NotionFalso(), fase6=True)
check(len(erros) == 10, f"com --fase6 os mesmos 10 viram erro → {len(erros)}")
ids, erros, avisos = conferir_esquema(NotionFalso(com_fase6=True), fase6=True)
check(not erros and not avisos, f"Notion com a Fase 6 criada: 0 erros, 0 avisos {erros + avisos or ''}")
falso = NotionFalso()
original = falso.fonte
falso.fonte = lambda fid: (lambda d: (d["properties"].pop("Legenda", None), d)[1])(original(fid))
ids, erros, avisos = conferir_esquema(falso)
check(any("Legenda" in e for e in erros), "propriedade antiga faltando continua sendo ERRO (não aviso)")

# Instruções
instr = open(INSTR, encoding="utf-8").read()
check(len(instr) <= LIMITE_INSTRUCOES, f"ASSISTENTE.md tem {len(instr)} caracteres (≤ {LIMITE_INSTRUCOES})")
for frase in ("ASSISTENTE_ESQUEMA.md", "O Notion mudou", "confirma?", "Nunca apaga", "Nunca muda a estrutura",
              "Token, PIN, ICS Token", "America/Sao_Paulo", "segunda a domingo", "sem Cliente", "Solicitada pelo cliente"):
    check(frase in instr, f"instruções contêm \"{frase}\"")
# Todo nome entre crases nas instruções existe no SPEC (propriedade ou opção) ou é um título de exemplo conhecido
conhecidos = set(SPEC)
for props in SPEC.values():
    for nome, regra in props.items():
        conhecidos.add(nome)
        conhecidos.update(regra.get("opcoes", []))
conhecidos.update({"Stories"})
desconhecidos = sorted({n for n in re.findall(r"`([^`]+)`", instr)} - conhecidos)
check(not desconhecidos, f"nomes entre crases existem no SPEC {desconhecidos or ''}")

print(f"\n{ok} ok · {falhas} falha(s)")
sys.exit(1 if falhas else 0)
