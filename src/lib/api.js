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

async function call(path, { method = 'GET', body } = {}) {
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
      headers: method === 'GET' ? {} : { 'Content-Type': 'application/json', 'X-Painel': '1' },
      body: body ? JSON.stringify(body) : undefined,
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

export const capaUrl = (id) => `${BASE}admin.php?view=capa&id=${encodeURIComponent(id)}` // 6.9 a piece's small cover

/** 6.9 a brand's logo: Bruno's session on the admin pages (and in "Ver como cliente"), the client's own elsewhere. */
export const logoUrl = (brand) => `${BASE}${viewAs || /\/(admin|tv)(\/|$)/.test(window.location.pathname) ? 'admin.php?view=logo&' : 'logo.php?'}id=${encodeURIComponent(brand)}`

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
  adminBoard: () => call('admin.php?view=quadro'),
  adminHoje: () => call('admin.php?view=hoje'), // 6.3 Hoje + Precisa de ti
  adminItem: (id) => call(`admin.php?view=item&id=${encodeURIComponent(id)}`), // everything about one post / recording
  adminPause: (id, on) => call('admin.php', { method: 'POST', body: { action: 'pausar', id, on } }), // 6.4 Pausar / Retomar
  adminDatas: () => call('admin.php?view=datas'), // 6.5 Datas do ano (the yearly review)
  adminData: (id, decision, brands) => call('admin.php', { method: 'POST', body: { action: 'data', id, decision, brands } }),
  adminDatasSalvar: () => call('admin.php', { method: 'POST', body: { action: 'datas_salvar' } }),
  adminCalendario: () => call('admin.php?view=calendario'), // 6.5 Cronograma
  adminDesempenho: ({ periodo, de, ate, escopo }) => call(`admin.php?view=desempenho&periodo=${periodo}&escopo=${escopo}${periodo === 'livre' ? `&de=${de}&ate=${ate}` : ''}`), // 6.9
  // 6.11 Planejamento: drafts stay in the panel; only planoEnviar writes to Notion (and then the client sees them)
  adminPlanejamento: (mes) => call(`admin.php?view=planejamento${mes ? `&mes=${mes}` : ''}`),
  adminPlano: (piece) => call('admin.php', { method: 'POST', body: { action: 'plano', ...piece } }),
  adminPlanoApagar: (id) => call('admin.php', { method: 'POST', body: { action: 'plano_apagar', id } }),
  adminPlanoEnviar: (ids) => call('admin.php', { method: 'POST', body: { action: 'plano_enviar', ids } }),
  // 6.9.2 Memes: the PC searches and writes, Bruno answers yes / no. Panel only, never Notion.
  adminMemes: (brand) => call(`admin.php?view=memes&brand=${encodeURIComponent(brand)}`),
  adminMemeCapaUrl: (id) => `${BASE}admin.php?view=meme_capa&id=${encodeURIComponent(id)}`,
  adminMemesBuscar: (brand, tema, buscadores) => call('admin.php', { method: 'POST', body: { action: 'memes_buscar', brand, tema, buscadores } }),
  adminMemeVoto: (id, voto, motivo = null) => call('admin.php', { method: 'POST', body: { action: 'meme_voto', id, voto, motivo } }),
  adminTarefas: () => call('admin.php?view=tarefas'), // 6.6 the queue
  adminTarefaDetalhe: (id) => call(`admin.php?view=tarefa&id=${encodeURIComponent(id)}`),
  adminTarefa: (task) => call('admin.php', { method: 'POST', body: { action: 'tarefa', ...task } }),
  adminRetomar: (id) => call('admin.php', { method: 'POST', body: { action: 'retomar', id } }),
  adminRevisarReferencia: (id, referencia, decisao) => call('admin.php', { method: 'POST', body: { action: 'revisar_referencia', id, referencia, decisao } }),
  adminMeta: (brand, perWeek) => call('admin.php', { method: 'POST', body: { action: 'meta', brand, perWeek } }), // 6.5 posts per week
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
