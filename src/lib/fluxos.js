// 6.9.7 The flows drawn in /admin/fluxograma. A flow = { id, nome, sobre, nodes: [{id, nome, sub?, tipo, estado?, to?}], edges: [[from, to, label?]] }.
//   The panel's own flows are written here; the n8n ones are read from the files that n8n itself imports (n8n/*.json), so the
//   drawing is always the real workflow. estado: ok | rodando | espera | erro | desligado | null (nothing to say).
import vigia from '../../n8n/vigia.json'
import respostas from '../../n8n/respostas-dos-clientes.json'
import semana from '../../n8n/pesquisa-da-semana.json'
import tarefas from '../../n8n/tarefas-do-n8n.json'

export const ESTADO = { ok: 'Pronto', rodando: 'Rodando', espera: 'Na fila', erro: 'Parou', precisa: 'Espera você', desligado: 'Desligado' }
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
const engine = (e) => (e.ok ? 'ok' : e.at ? 'erro' : 'desligado')

/** Where a step of the PC's task is. */
function step(task, i) {
  if (!task) return null
  if (task.estado === 'feito' || i < task.passo) return 'ok'
  if (i > task.passo) return null
  return { rodando: 'rodando', fila: 'espera', precisa: 'precisa', travou: 'erro' }[task.estado]
}

const END = [
  { id: 'plano', nome: 'Plano do mês', sub: 'rascunho, só você vê', tipo: 'painel', to: '/admin/planejamento' },
  { id: 'notion', nome: 'Notion', sub: 'você toca em Mandar', tipo: 'fora' },
  { id: 'cliente', nome: 'Painel do cliente', sub: 'ele vê e aprova', tipo: 'cliente', to: '/admin/clientes' },
]
const chain = (...ids) => ids.slice(1).map((id, i) => [ids[i], id])

function geral(s) {
  const wait = s.esperando.memes + s.esperando.pautas
  return { id: 'geral', nome: 'Visão geral', sobre: 'Como uma ideia vira post, do pedido até o número.',
    nodes: [
      { id: 'voce', nome: 'Você pede', sub: 'no Planejamento', tipo: 'voce', to: '/admin/planejamento' },
      { id: 'segunda', nome: 'Toda segunda', sub: '02:00, sozinho', tipo: 'hora' },
      { id: 'fila', nome: 'Fila de tarefas', sub: 'no servidor', tipo: 'painel', to: '/admin/tarefas' },
      { id: 'memes', nome: 'Buscar memes', sub: 'computador', tipo: 'pc', estado: s.pc.ok ? step(s.tarefas.memes, s.tarefas.memes?.passo) : engine(s.pc), to: '/admin/fluxograma?fluxo=memes' },
      { id: 'pesquisa', nome: 'Pesquisa', sub: 'computador', tipo: 'pc', estado: s.pc.ok ? step(s.tarefas.pesquisa, s.tarefas.pesquisa?.passo) : engine(s.pc), to: '/admin/fluxograma?fluxo=pesquisa' },
      { id: 'escolha', nome: 'Você escolhe', sub: wait ? plural(wait, 'ideia esperando', 'ideias esperando') : 'nada esperando', tipo: 'voce', estado: wait ? 'precisa' : 'ok', to: '/admin/planejamento' },
      ...END,
      { id: 'publicar', nome: 'Publicar', sub: 'na hora marcada', tipo: 'painel', estado: engine(s.cron), to: '/admin/calendario' },
      { id: 'numeros', nome: 'Resultados', sub: 'voltam para o plano', tipo: 'painel', to: '/admin/desempenho' },
    ],
    edges: [['voce', 'fila'], ['segunda', 'fila'], ['fila', 'memes'], ['fila', 'pesquisa'], ['memes', 'escolha'], ['pesquisa', 'escolha'], ...chain('escolha', 'plano', 'notion', 'cliente', 'publicar', 'numeros')] }
}

function memes(s) {
  const t = s.tarefas.memes
  return { id: 'memes', nome: 'Memes', sobre: 'Procura vídeos, entende a piada e escreve ideias novas.', tarefa: t,
    nodes: [
      { id: 'voce', nome: 'Você pede', sub: 'tema e buscador', tipo: 'voce', to: '/admin/planejamento' },
      { id: 'p1', nome: 'Procurar vídeos', sub: 'YouTube e TikTok', tipo: 'pc', estado: step(t, 0) },
      { id: 'p2', nome: 'Entender as piadas', sub: 'Claude lê as falas', tipo: 'ia', estado: step(t, 1) },
      { id: 'p3', nome: 'Escrever ideias', sub: 'Claude, com o seu gosto', tipo: 'ia', estado: step(t, 2) },
      { id: 'sim', nome: 'Você escolhe', sub: s.esperando.memes ? plural(s.esperando.memes, 'ideia esperando', 'ideias esperando') : 'Gostei ou Não gostei', tipo: 'voce', estado: s.esperando.memes ? 'precisa' : null, to: '/admin/planejamento' },
      ...END,
    ],
    edges: chain('voce', 'p1', 'p2', 'p3', 'sim', 'plano', 'notion', 'cliente') }
}

function pesquisa(s) {
  const t = s.tarefas.pesquisa
  return { id: 'pesquisa', nome: 'Pesquisa', sobre: 'Lê o que as pessoas perguntam e digitam, e escreve 5 pautas com a prova ao lado.', tarefa: t,
    nodes: [
      { id: 'voce', nome: 'Você pede', sub: 'um tema', tipo: 'voce', to: '/admin/planejamento' },
      { id: 'segunda', nome: 'Toda segunda', sub: '02:00, sozinho', tipo: 'hora' },
      { id: 'p1', nome: 'Perguntas e dores', sub: 'comentários do YouTube', tipo: 'pc', estado: step(t, 0) },
      { id: 'p2', nome: 'O que digitam', sub: 'Google e YouTube', tipo: 'pc', estado: step(t, 1) },
      { id: 'p3', nome: 'Vídeos acima do normal', sub: '1,5x os inscritos', tipo: 'pc', estado: step(t, 2) },
      { id: 'p4', nome: 'Escrever 5 pautas', sub: 'Claude cruza tudo', tipo: 'ia', estado: step(t, 3) },
      { id: 'sim', nome: 'Você escolhe', sub: s.esperando.pautas ? plural(s.esperando.pautas, 'pauta esperando', 'pautas esperando') : 'Gostei ou Não gostei', tipo: 'voce', estado: s.esperando.pautas ? 'precisa' : null, to: '/admin/planejamento' },
      ...END,
    ],
    edges: [['voce', 'p1'], ['segunda', 'p1'], ...chain('p1', 'p2', 'p3', 'p4', 'sim', 'plano', 'notion', 'cliente')] }
}

const publicar = (s) => ({ id: 'publicar', nome: 'Publicar e medir', sobre: 'Do sim do cliente até o número na tela.',
  nodes: [
    { id: 'cliente', nome: 'Cliente aprova', sub: 'no painel dele', tipo: 'cliente', to: '/admin/precisa' },
    { id: 'ajuste', nome: 'Pede ajuste', sub: 'vira tarefa sua', tipo: 'cliente', to: '/admin/precisa' },
    { id: 'relogio', nome: 'Relógio do servidor', sub: 'a cada minuto', tipo: 'hora', estado: engine(s.cron) },
    { id: 'confere', nome: 'Confere tudo', sub: 'mudou? pausado?', tipo: 'painel' },
    { id: 'insta', nome: 'Instagram', sub: 'uma vez só', tipo: 'fora' },
    { id: 'numeros', nome: 'Lê os números', sub: 'todo dia', tipo: 'painel' },
    { id: 'desempenho', nome: 'Desempenho', sub: 'toda segunda no celular', tipo: 'painel', to: '/admin/desempenho' },
  ],
  edges: [['cliente', 'relogio'], ['cliente', 'ajuste'], ...chain('relogio', 'confere', 'insta', 'numeros', 'desempenho')] })

// ── n8n ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const N8N_TIPO = { 'n8n-nodes-base.scheduleTrigger': ['hora', 'começa sozinho'], 'n8n-nodes-base.httpRequest': ['painel', 'fala com o painel'], 'n8n-nodes-base.if': ['escolha', 'sim ou não'],
  'n8n-nodes-base.code': ['n8n', 'n8n'], 'n8n-nodes-base.wait': ['hora', 'espera'], 'n8n-nodes-base.noOp': ['fim', 'fim'] }
// what each workflow says to the panel first: its last call tells if it is alive (and how late it may be, in minutes)
const N8N = [[semana, 'pesquisa-da-semana', 'pesquisa_semanal', 8 * 1440, 'Garante a pesquisa de segunda e avisa se parar.'], [respostas, 'respostas-dos-clientes', 'eventos', 20, 'Pedido de ajuste vira tarefa na hora.'],
  [vigia, 'vigia', 'saude', 60, 'Avisa seu celular mesmo se o servidor parar de se checar.'], [tarefas, 'tarefas-do-n8n', 'tarefa_pegar', 30, 'Faz as tarefas do tipo n8n.']]

export function fromN8n(w) {
  const id = Object.fromEntries(w.nodes.map((n) => [n.name, n.id]))
  const edges = Object.entries(w.connections).flatMap(([from, c]) => c.main.flatMap((outs, i) => outs.map((o) => [id[from], id[o.node], c.main.length > 1 ? (i === 0 ? 'sim' : 'não') : undefined])))
  return { nodes: w.nodes.map((n) => ({ id: n.id, nome: n.name, tipo: N8N_TIPO[n.type]?.[0] ?? 'n8n', sub: N8N_TIPO[n.type]?.[1] ?? 'n8n' })), edges }
}

function n8n(s, now) {
  return N8N.map(([w, id, acao, max, sobre]) => {
    const last = s.n8n.acoes.find((a) => a.acao === acao)?.at ?? null
    const estado = !last ? 'desligado' : now - Date.parse(last) < max * 60000 ? 'ok' : 'erro'
    const f = fromN8n(w)
    return { id, nome: w.name.replace('Painel · ', ''), sobre, n8n: true, visto: last, nodes: f.nodes.map((n, i) => (i ? n : { ...n, estado })), edges: f.edges }
  })
}

export const fluxos = (s, now = Date.now()) => [geral(s), memes(s), pesquisa(s), publicar(s), ...n8n(s, now)]

/** Rows of a flow, top to bottom: a step sits one row below the last step that leads to it. */
export function rows({ nodes, edges }) {
  const level = Object.fromEntries(nodes.map((n) => [n.id, 0]))
  for (let i = 0; i < nodes.length; i++) for (const [a, b] of edges) if (level[b] < level[a] + 1 && level[a] + 1 < nodes.length) level[b] = level[a] + 1
  const out = []
  for (const n of nodes) (out[level[n.id]] ??= []).push(n)
  return out.filter(Boolean)
}
