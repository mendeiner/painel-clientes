// Thin client for the panel API (contract: docs/API.md).
// Every failure becomes an ApiError with the contract's code + PT-BR message.

import { setOfflineSince } from './pwa'

const BASE = `${import.meta.env.BASE_URL}api/`

export class ApiError extends Error {
  constructor(status, body = {}) {
    super(body.message || 'Não foi possível falar com o servidor. Confira sua internet.')
    this.status = status // 0 = no connection
    this.code = body.error || (status === 0 ? 'sem_conexao' : 'erro_interno')
    this.triesLeft = body.triesLeft
    this.retryAfter = body.retryAfter
    this.field = body.field
  }
}

// 6.2 "Ver como cliente": inside the admin's frame (/painel/semana?ver=<login id>) the app shows that client's screens
// READ-ONLY. Every GET goes through api/ver.php (Bruno's admin session); anything else is refused right here, before any
// request leaves the phone (the server refuses it too). The frame keeps the mode across reloads in window.name.
const VER_RE = /^[0-9a-f]{32}$/
let viewAs = null
try {
  const q = new URLSearchParams(window.location.search).get('ver')
  const fromName = (window.name || '').startsWith('painel-ver:') ? window.name.slice(11) : null
  viewAs = VER_RE.test(q || '') ? q : VER_RE.test(fromName || '') ? fromName : null
  if (viewAs && window.self !== window.top) window.name = `painel-ver:${viewAs}`
  else if (viewAs) viewAs = null // only ever inside the admin's frame
} catch { viewAs = null }
export const viewingAs = () => viewAs
const READ_ONLY = { error: 'sem_permissao', message: 'Você está vendo como o cliente: aqui nada pode ser alterado.' }

async function call(path, { method = 'GET', body, raw } = {}) {
  if (viewAs) {
    if (method !== 'GET') throw new ApiError(403, READ_ONLY)
    const [file, query = ''] = path.split('?')
    const ep = file.replace(/\.php$/, '')
    path = `ver.php?c=${viewAs}&ep=${encodeURIComponent(ep)}${query ? `&${query}` : ''}`
  }
  let res
  try {
    res = await fetch(BASE + path, {
      method,
      credentials: 'same-origin',
      cache: 'no-store',
      headers: method === 'GET' ? {} : { 'Content-Type': raw ? 'application/octet-stream' : 'application/json', 'X-Painel': '1' },
      body: raw ?? (body ? JSON.stringify(body) : undefined),
    })
  } catch {
    throw new ApiError(0)
  }
  let data = null
  try { data = await res.json() } catch { /* empty or not JSON */ }
  if (!res.ok) throw new ApiError(res.status, data || {})
  if (method === 'GET') setOfflineSince(res.headers.get('X-Painel-Offline')) // set by public/sw.js when offline
  return data
}

// 6.9 a piece's small cover: Bruno's session on the admin pages (and in "Ver como cliente"), the client's own elsewhere (6.9.5.2)
const asAdmin = () => viewAs || /\/(admin|tv)(\/|$)/.test(window.location.pathname)
export const capaUrl = (id) => `${BASE}${asAdmin() ? 'admin.php?view=capa&' : 'capa.php?'}id=${encodeURIComponent(id)}`

/** 6.9 a brand's logo: Bruno's session on the admin pages (and in "Ver como cliente"), the client's own elsewhere. */
export const logoUrl = (brand) => `${BASE}${asAdmin() ? 'admin.php?view=logo&' : 'logo.php?'}id=${encodeURIComponent(brand)}`

export const api = {
  session: () => call('session.php'),
  login: (token, pin) => call('session.php', { method: 'POST', body: { token, pin } }),
  loginCode: (code) => call('session.php', { method: 'POST', body: { code } }), // 1.13: the one login address
  logout: () => call('logout.php', { method: 'POST' }),
  week: (start) => call(`week.php${start ? `?start=${start}` : ''}`),
  month: (ym) => call(`month.php${ym ? `?ym=${ym}` : ''}`),
  item: (id) => call(`item.php?id=${encodeURIComponent(id)}`),
  // 4.1 the Andamento board and the bell
  board: () => call('board.php'),
  avisos: () => call('avisos.php'),
  // Stories on air (last 24 h) and who saw them; one login per person (preview: scripts/stories-mock.mjs)
  stories: () => call('stories.php'),
  storyVisto: (id) => call('stories.php', { method: 'POST', body: { id } }),
  adminStories: () => call('admin.php?view=stories'),
  adminStoryVisto: (id) => call('admin.php', { method: 'POST', body: { action: 'story_visto', id } }),
  adminPessoas: (conta) => call(`admin.php?view=pessoas&id=${conta}`),
  adminPessoa: (action, body) => call('admin.php', { method: 'POST', body: { action, ...body } }),
  resultados: (periodo) => call(`resultados.php?periodo=${periodo}`), // 6.9.5.5 the client's own Instagram numbers
  // 2.2 decision: 'aprovar' | 'ajuste' (ajuste needs a comment) | 'desfazer' (4.1, within a minute of the answer)
  // 6.4: blocked = "Não pode ser publicado assim" (only with decision ajuste)
  approve: (id, decision, comment, blocked) => call('approve.php', { method: 'POST', body: { id, decision, comment, ...(blocked ? { blocked: true } : {}) } }),
  // 2.3 "Minhas sugestões": the list, and sending one { brand?, type, link?, note?, key? } (key: 2.6, see newSendKey)
  suggestions: () => call('suggestions.php'),
  suggest: (s) => call('suggestions.php', { method: 'POST', body: s }),
  // 2.4 recording requests: the pending list, "Sugerir gravação" { brand?, note, options, key? }, "Pedir remarcação"
  requests: () => call('requests.php'),
  request: (r) => call('requests.php', { method: 'POST', body: r }),
  reschedule: (id, reason, options) => call('reschedule.php', { method: 'POST', body: { id, reason, options } }),
  // 6.11 what Bruno asked this client: ideas and recording dates; an answer gives the lists back
  combinar: () => call('combinar.php'),
  combinarResponder: (body) => call('combinar.php', { method: 'POST', body }),
  // 3.3 push on this phone: status {enabled, publicKey}, subscribe / unsubscribe, a test push to this login's phones
  pushStatus: () => call('push.php'),
  pushSubscribe: (subscription) => call('push.php', { method: 'POST', body: { action: 'subscribe', subscription } }),
  pushUnsubscribe: (endpoint) => call('push.php', { method: 'POST', body: { action: 'unsubscribe', endpoint } }),
  pushTest: () => call('push.php', { method: 'POST', body: { action: 'test' } }),
  // 3.6 / 3.7 Bruno's "Pedidos" page: {requests, push:{enabled, publicKey}, expiresAt}, login, answers, his phone's avisos
  admin: () => call('admin.php'),
  adminLogin: (token, pin) => call('admin.php', { method: 'POST', body: { action: 'login', token, pin } }),
  adminLogout: () => call('admin.php', { method: 'POST', body: { action: 'logout' } }),
  adminAnswer: (action, id, extra = {}) => call('admin.php', { method: 'POST', body: { action, id, ...extra } }),
  adminPushSubscribe: (subscription) => call('admin.php', { method: 'POST', body: { action: 'push_subscribe', subscription } }),
  adminPushUnsubscribe: (endpoint) => call('admin.php', { method: 'POST', body: { action: 'push_unsubscribe', endpoint } }),
  adminPushTest: () => call('admin.php', { method: 'POST', body: { action: 'push_test' } }),
  // 6.2 the admin: login accounts + brands, the board by Notion Status, the board's status change
  adminClients: () => call('admin.php?view=clientes'),
  adminCliente: (brand) => call(`admin.php?view=cliente&brand=${encodeURIComponent(brand)}`), // 6.9.2.11 one client's page
  adminBoard: () => call('admin.php?view=quadro'),
  adminHoje: () => call('admin.php?view=hoje'), // 6.3 Hoje + Precisa de você
  adminItem: (id) => call(`admin.php?view=item&id=${encodeURIComponent(id)}`), // everything about one post / recording
  adminPause: (id, on) => call('admin.php', { method: 'POST', body: { action: 'pausar', id, on } }), // 6.4 Pausar / Retomar
  adminDatas: () => call('admin.php?view=datas'), // 6.5 Datas do ano (the yearly review)
  adminData: (id, decision, brands) => call('admin.php', { method: 'POST', body: { action: 'data', id, decision, brands } }),
  adminDatasSalvar: () => call('admin.php', { method: 'POST', body: { action: 'datas_salvar' } }),
  adminCalendario: () => call('admin.php?view=calendario'), // 6.5 Cronograma
  adminDesempenho: ({ periodo, de, ate, escopo }) => call(`admin.php?view=desempenho&periodo=${periodo}&escopo=${escopo}${periodo === 'livre' ? `&de=${de}&ate=${ate}` : ''}`), // 6.9
  // 6.11 Planejamento: drafts stay in the panel; only planoEnviar writes to Notion (and then the client sees them)
  adminPlanejamento: (mes) => call(`admin.php?view=planejamento${mes ? `&mes=${mes}` : ''}`),
  adminGravarEscolher: (id, por, tirar) => call('admin.php', { method: 'POST', body: { action: 'gravar_escolher', id, por, tirar } }), // 6.9.2.10
  adminGravado: (gravacao, id, on) => call('admin.php', { method: 'POST', body: { action: 'gravado', gravacao, id, on } }),
  adminPlano: (piece) => call('admin.php', { method: 'POST', body: { action: 'plano', ...piece } }),
  adminPlanoApagar: (id) => call('admin.php', { method: 'POST', body: { action: 'plano_apagar', id } }),
  // 6.11 ask the client about a draft (on = false takes it back) / about the recording's date; "marcar" writes Gravações
  adminPlanoCliente: (id, on, texto = null) => call('admin.php', { method: 'POST', body: { action: 'plano_cliente', id, on, texto } }),
  adminEnquete: (e) => call('admin.php', { method: 'POST', body: { action: 'enquete', ...e } }),
  adminEnqueteCancelar: (id) => call('admin.php', { method: 'POST', body: { action: 'enquete_cancelar', id } }),
  adminEnqueteMarcar: (id) => call('admin.php', { method: 'POST', body: { action: 'enquete_marcar', id } }),
  // 6.9.2 links Bruno saves, profiles the PC reads ahead. Panel only.
  adminGuardar: (brand, link, nota) => call('admin.php', { method: 'POST', body: { action: 'guardar', brand, link, nota } }),
  adminGuardarApagar: (id) => call('admin.php', { method: 'POST', body: { action: 'guardar_apagar', id } }),
  adminPerfil: (brand, link) => call('admin.php', { method: 'POST', body: { action: 'perfil', brand, link } }),
  adminPerfilAtivo: (id, on) => call('admin.php', { method: 'POST', body: { action: 'perfil_ativo', id, on } }),
  adminPerfilApagar: (id) => call('admin.php', { method: 'POST', body: { action: 'perfil_apagar', id } }),
  // 6.10 Revisão semanal
  adminRevisao: (semana) => call(`admin.php?view=revisao${semana ? `&semana=${semana}` : ''}`),
  adminRevisaoFeita: (brand, semana, on) => call('admin.php', { method: 'POST', body: { action: 'revisao_feita', brand, semana, on } }),
  adminRevisaoOrdem: (marcas) => call('admin.php', { method: 'POST', body: { action: 'revisao_ordem', marcas } }),
  // 6.9.3.5 only the changed fields, with what Bruno saw before
  adminEditar: (id, antes, novo) => call('admin.php', { method: 'POST', body: { action: 'editar', id, antes, novo } }),
  // Bruno's time for an approved post + Status Agendado (antes = the date on the screen)
  adminAgendar: (id, antes, date) => call('admin.php', { method: 'POST', body: { action: 'agendar', id, antes, date } }),
  adminPlanoEnviar: (ids) => call('admin.php', { method: 'POST', body: { action: 'plano_enviar', ids } }),
  // 6.9.2 Memes: the PC searches and writes, Bruno answers yes / no. Panel only, never Notion.
  adminMemes: (brand) => call(`admin.php?view=memes&brand=${encodeURIComponent(brand)}`),
  adminMemeCapaUrl: (id) => `${BASE}admin.php?view=meme_capa&id=${encodeURIComponent(id)}`,
  adminMemesBuscar: (brand, tema, buscadores, ordem) => call('admin.php', { method: 'POST', body: { action: 'memes_buscar', brand, tema, buscadores, ordem } }),
  adminMemeVoto: (id, voto, motivo = null) => call('admin.php', { method: 'POST', body: { action: 'meme_voto', id, voto, motivo } }),
  // 6.9.2.9 Ideias: videos to swipe, the shared bank, every kind of search. Panel only, never Notion.
  adminIdeias: () => call('admin.php?view=ideias'),
  adminBanco: () => call('admin.php?view=banco'),
  adminIdeiaCapaUrl: (origem) => `${BASE}admin.php?view=ideia_capa&o=${encodeURIComponent(origem)}`,
  adminVideosBuscar: (tipo, alvo) => call('admin.php', { method: 'POST', body: { action: 'videos_buscar', tipo, alvo } }),
  adminVideoVoto: (id, voto, nota = null) => call('admin.php', { method: 'POST', body: { action: 'video_voto', id, voto, nota } }),
  adminBuscaPronta: (tipo, alvo, auto) => call('admin.php', { method: 'POST', body: { action: 'busca_pronta', tipo, alvo, auto } }),
  adminBuscaProntaApagar: (id) => call('admin.php', { method: 'POST', body: { action: 'busca_pronta_apagar', id } }),
  // 6.9.6 Pesquisa da semana: the PC reads what people ask and writes pautas. Panel only, never Notion.
  adminPesquisa: (brand) => call(`admin.php?view=pesquisa&brand=${encodeURIComponent(brand)}`),
  adminPesquisaBuscar: (brand, tema, semanal) => call('admin.php', { method: 'POST', body: { action: 'pesquisa_buscar', brand, tema, semanal } }),
  adminPesquisaSemanal: (brand, semanal) => call('admin.php', { method: 'POST', body: { action: 'pesquisa_semanal', brand, semanal } }),
  adminPautaVoto: (id, voto, motivo = null) => call('admin.php', { method: 'POST', body: { action: 'pauta_voto', id, voto, motivo } }),
  adminFluxos: () => call('admin.php?view=fluxos'), // 6.9.7 live state of the Fluxograma
  // 6.9.9 Meus fluxos: the flows Bruno builds out of ready pieces
  adminReceitas: () => call('admin.php?view=receitas'),
  adminReceita: ({ id, brand, nome, ligado, quando, passos }) => call('admin.php', { method: 'POST', body: { action: 'receita', id, brand, nome, ligado, quando, passos } }),
  adminReceitaLigar: (id, on) => call('admin.php', { method: 'POST', body: { action: 'receita_ligar', id, on } }),
  adminReceitaApagar: (id) => call('admin.php', { method: 'POST', body: { action: 'receita_apagar', id } }),
  adminReceitaRodar: (id, vez) => call('admin.php', { method: 'POST', body: { action: 'receita_rodar', id, vez } }),
  // Postar (Story or Reel): brands with Instagram + what was sent; op = inicio | fim | horario | cancelar; the file itself goes in pieces
  adminPostar: () => call('postar.php'),
  adminPostarOp: (op, body) => call(`postar.php?op=${op}`, { method: 'POST', body }),
  adminPostarParte: (id, de, piece, capa) => call(`postar.php?op=parte&id=${id}&de=${de}${capa ? '&capa=1' : ''}`, { method: 'POST', raw: piece }),
  adminTarefaDetalhe: (id) => call(`admin.php?view=tarefa&id=${encodeURIComponent(id)}`),
  adminTarefa: (task) => call('admin.php', { method: 'POST', body: { action: 'tarefa', ...task } }),
  adminTarefaFeito: (id) => call('admin.php', { method: 'POST', body: { action: 'tarefa_feito', id } }), // 6.9.3.2 Bruno did it by hand
  adminRetomar: (id) => call('admin.php', { method: 'POST', body: { action: 'retomar', id } }),
  adminRevisarReferencia: (id, referencia, decisao) => call('admin.php', { method: 'POST', body: { action: 'revisar_referencia', id, referencia, decisao } }),
  adminMeta: (brand, perWeek) => call('admin.php', { method: 'POST', body: { action: 'meta', brand, perWeek } }), // 6.5 posts per week
  adminNumeros: (brand, on) => call('admin.php', { method: 'POST', body: { action: 'numeros', brand, on } }), // 6.9.5.5 may the client see them?
  adminStatus: (id, status) => call('admin.php', { method: 'POST', body: { action: 'status', id, status } }),
}

// 2.6: one random key per opened form, sent with every try. If the answer is lost (bad connection) and the client taps
// again, the server sees the same key and creates nothing new: it answers like the first time.
export function newSendKey() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID().replace(/-/g, '')
  const b = new Uint8Array(16)
  crypto.getRandomValues(b)
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}
