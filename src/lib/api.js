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

async function call(path, { method = 'GET', body } = {}) {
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

export const api = {
  session: () => call('session.php'),
  login: (token, pin) => call('session.php', { method: 'POST', body: { token, pin } }),
  logout: () => call('logout.php', { method: 'POST' }),
  week: (start) => call(`week.php${start ? `?start=${start}` : ''}`),
  month: (ym) => call(`month.php${ym ? `?ym=${ym}` : ''}`),
  item: (id) => call(`item.php?id=${encodeURIComponent(id)}`),
  // 2.2 decision: 'aprovar' | 'ajuste' (ajuste needs a comment)
  approve: (id, decision, comment) => call('approve.php', { method: 'POST', body: { id, decision, comment } }),
  // 2.3 "Minhas sugestões": the list, and sending one { brand?, type, link?, note? }
  suggestions: () => call('suggestions.php'),
  suggest: (s) => call('suggestions.php', { method: 'POST', body: s }),
  // 2.4 recording requests: the pending list, "Sugerir gravação" { brand?, note, options }, "Pedir remarcação"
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
}
