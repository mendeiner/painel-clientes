// FAKE copy of the "Teste" / "Teste B" data from step 0.3, plus the rules that turn it
// into API responses. Used to generate src/fixtures (npm run fixtures) and by the mock
// API (npm run dev:mock). The PHP in steps 1.2–1.4 must produce the SAME output for the
// same data: the fixtures are its reference ("golden") files.
//
// PUBLIC REPO: only fake ids, fake tokens and the "Teste" names live here.

import { readFileSync } from 'node:fs'

export const MOCK_TODAY = '2026-12-08' // a Tuesday; the 0.3 test week is 2026-12-07 … 13
export const MOCK_UPDATED_AT = '2026-12-08T10:00:00-03:00'
export const MOCK_LINK_TOKEN = 'MockLinkTokenTeste00000000000000' // /painel/c/<this> in dev:mock
export const MOCK_PIN = '1234'
export const MOCK_CODE = '482915' // 1.13: Teste's 6-digit code on the one login address (fake)
export const MOCK_CODE_CAFE = '730264' // Teste Café's (fake)
export const MOCK_LINK_TOKEN_CAFE = 'MockLinkTokenTesteCafe0000000000' // own login of the brand Teste Café (1.5a)
export const MOCK_ICS_TOKEN = 'MockIcsTokenTeste000000000000000'
export const BASE = 'https://brunoedita.com.br/painel'
// 3.3: public half of a throwaway VAPID key (mock + fixtures only; the real key lives in secrets.json)
export const MOCK_VAPID_PUBLIC = 'BKhSQvVRdilV4pFa3ABWaJZg754oIdBmFD4_n3XB_vJfBHcgVMRIeXuSqXzCPmKp0eoAI4hnjUtpRnuUDcNAlbI'

const id = (suffix) => suffix.padStart(32, '0')

// Notion option label → API code (the API never exposes Notion's labels)
export const POST_STATUS_CODE = {
  'Gravação': 'gravacao', 'Em produção': 'em_producao', 'Para aprovar': 'para_aprovar',
  'Agendado': 'agendado', 'Publicado': 'publicado',
  // 6.4: the Phase 6 statuses as the client sees them (same as lib/data.php)
  'Aprovado': 'aprovado', 'Bloqueado': 'ajuste_pedido', 'Atrasado': 'em_producao', 'Travou': 'em_producao', 'Medido': 'publicado',
}
export const RECORDING_STATUS_CODE = {
  'Confirmada': 'confirmada', 'A confirmar': 'a_confirmar',
  'Solicitada pelo cliente': 'solicitada_cliente', 'Pedido de remarcação': 'pedido_remarcacao',
}
export const PLATFORM_CODE = { 'IG Reel': 'ig_reel', 'IG Feed': 'ig_feed', 'IG Story': 'ig_story', 'TikTok': 'tiktok' }

// ── the data, shaped like the Notion properties (already mapped to local time) ──
// conta = the login this brand belongs to (Notion Clientes.Conta, step 1.5a). cor = Notion Clientes.Cor.
export const CLIENTS = [
  { id: id('d101'), name: 'Teste', active: true, logoUrl: null, icsToken: MOCK_ICS_TOKEN, conta: null, cor: 'Azul' },
  { id: id('d102'), name: 'Teste B', active: true, logoUrl: null, icsToken: 'MockIcsTokenTesteB00000000000000', conta: null, cor: null },
  { id: id('d103'), name: 'Teste Loja', active: true, logoUrl: null, icsToken: null, conta: id('d101'), cor: 'Verde' },
  { id: id('d104'), name: 'Teste Café', active: true, logoUrl: null, icsToken: 'MockIcsTokenTesteCafe00000000000', conta: id('d101'), cor: 'Laranja' },
  { id: id('d105'), name: 'Teste C', active: true, logoUrl: null, icsToken: null, conta: null, cor: null },
  { id: id('d106'), name: 'Teste B Filial', active: true, logoUrl: null, icsToken: null, conta: id('d102'), cor: null },
]
const T = CLIENTS[0].id
const TB = CLIENTS[1].id
const LOJA = CLIENTS[2].id
const CAFE = CLIENTS[3].id

// Brand colors (Notion "Cor" → hex). Empty Cor = next unused color, in this order.
export const COLOR_HEX = { Azul: '#2F6FED', Verde: '#17A673', Roxo: '#7B4FD6', Laranja: '#F08A24', Amarelo: '#D9A400', Ciano: '#0FA3B1' }

/** The brands one login sees: itself first, then its active brands (Conta = it) by name. */
export function accountBrands(clientId) {
  const self = CLIENTS.find((c) => c.id === clientId)
  const others = CLIENTS.filter((c) => c.conta === clientId && c.active)
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const list = [self, ...others]
  const used = new Set(list.map((c) => c.cor).filter(Boolean))
  const free = Object.keys(COLOR_HEX).filter((k) => !used.has(k))
  return list.map((c) => ({ key: c.id, name: c.name, color: COLOR_HEX[c.cor] || COLOR_HEX[free.shift() || 'Azul'] }))
}
const accountIds = (clientId) => new Set(accountBrands(clientId).map((b) => b.key))

export const POSTS = [
  { id: id('a101'), client: T, title: 'Teste: em produção', date: '2026-12-10T18:00:00-03:00', status: 'Em produção',
    platforms: ['IG Reel'], caption: 'Bastidores da nova coleção. Cada peça começa com uma escolha.',
    hashtags: '#colecaoverao #bastidores #modaautoral', driveUrl: null, publishedUrl: null, recording: id('c101') },
  { id: id('a102'), client: T, title: 'Teste: para aprovar', date: '2026-12-11T12:00:00-03:00', status: 'Para aprovar',
    platforms: ['IG Feed', 'TikTok'], caption: 'Três looks, uma tarde.', hashtags: '#lookdodia #verao2027',
    driveUrl: 'https://drive.google.com/file/d/EXEMPLO-TESTE/view', publishedUrl: null, recording: id('c101') },
  { id: id('a103'), client: T, title: 'Teste: publicado', date: '2026-12-07T19:30:00-03:00', status: 'Publicado',
    platforms: ['IG Story'], caption: null, hashtags: null, driveUrl: null,
    publishedUrl: 'https://www.instagram.com/p/EXEMPLO-TESTE/', recording: null },
  { id: id('a104'), client: T, title: 'Teste: só o dia', date: '2026-12-12', status: 'Agendado',
    platforms: ['TikTok'], caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: null },
  { id: id('a105'), client: T, title: 'Teste: antigo', date: '2026-06-10T18:00:00-03:00', status: 'Publicado',
    platforms: ['IG Reel'], caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: null },
  // 2.2: answered approvals (Notion Status stays "Para aprovar"; "Aprovação" holds the client's answer)
  { id: id('a107'), client: T, title: 'Teste: aprovado', date: '2026-12-13T10:00:00-03:00', status: 'Para aprovar',
    approval: 'Aprovado', clientComment: null, answeredAt: '2026-12-08T09:12:00-03:00',
    platforms: ['IG Reel'], caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: null },
  { id: id('a108'), client: T, title: 'Teste: ajuste pedido', date: '2026-12-13T16:00:00-03:00', status: 'Para aprovar',
    approval: 'Ajuste pedido', clientComment: 'Trocar a música do começo, por favor.', answeredAt: '2026-12-08T09:30:00-03:00',
    platforms: ['IG Reel'], caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: null },
  { id: id('a106'), client: T, title: 'Teste: mês que vem', date: '2027-01-15T18:00:00-03:00', status: 'Gravação',
    platforms: ['IG Reel'], caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: null },
  // must NEVER appear anywhere (no Cliente)
  { id: id('a1ff'), client: null, title: 'Ideia interna', date: '2026-12-10', status: 'Em produção',
    platforms: ['IG Reel'], caption: 'SEM CLIENTE: nunca pode aparecer no painel.', hashtags: null,
    driveUrl: null, publishedUrl: null, recording: null },
  // Teste B: used for isolation tests
  { id: id('b101'), client: TB, title: 'Teste B: post', date: '2026-12-10T10:00:00-03:00', status: 'Agendado',
    platforms: ['IG Reel'], caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: null },
  // 1.5a: an unlinked brand and a brand of Teste B (never visible to Teste)
  { id: id('f101'), client: CLIENTS[4].id, title: 'Teste C: post', date: '2026-12-10T10:00:00-03:00', status: 'Agendado',
    platforms: ['IG Reel'], caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: null },
  { id: id('f201'), client: CLIENTS[5].id, title: 'Teste B Filial: post', date: '2026-12-10T10:00:00-03:00', status: 'Agendado',
    platforms: ['IG Reel'], caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: null },
  // 1.5a heavy day (tools/seed_teste.py puts all of this in Notion): for each of Teste's 3 brands ONE stories row
  // (Notion "Stories" = 2, "Stories postados" = 2 / 1 / 0) + 1 post + 1 reel
  ...[[T, 'Teste', 1, 2], [LOJA, 'Teste Loja', 2, 1], [CAFE, 'Teste Café', 3, 0]].flatMap(([client, name, b, posted]) => [
    { id: id(`e${b}01`), client, title: `${name}: stories`, date: '2026-12-10', status: null, platforms: ['IG Story'],
      storiesTotal: 2, storiesPosted: posted,
      caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: null },
    { id: id(`e${b}11`), client, title: `${name}: post do dia`, date: '2026-12-10T12:00:00-03:00',
      status: name === 'Teste Loja' ? 'Para aprovar' : 'Agendado', platforms: ['IG Feed'],
      caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: null },
    { id: id(`e${b}12`), client, title: `${name}: reel do dia`, date: '2026-12-10T19:00:00-03:00',
      status: 'Em produção', platforms: ['IG Reel'], caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: null },
  ]),
]

export const RECORDINGS = [
  { id: id('c101'), client: T, title: 'Teste: gravação da semana', start: '2026-12-09T14:00:00-03:00',
    end: '2026-12-09T17:00:00-03:00', status: 'Confirmada', address: 'Rua Exemplo, 123 - Centro, Farroupilha - RS',
    checklist: 'Separar 3 looks da coleção\nProdutos limpos e etiquetas retiradas\nEspaço organizado 30 min antes',
    posts: [id('a101'), id('a102')] },
  { id: id('c102'), client: T, title: 'Teste: virada', start: '2026-12-11T22:00:00-03:00',
    end: '2026-12-12T01:00:00-03:00', status: 'A confirmar', address: 'Av. Exemplo, 456 - Vila Velha - ES',
    checklist: '', posts: [] },
  // 1.7: an all-day, two-day recording of another brand, with a title that does not name the brand
  { id: id('c201'), client: LOJA, title: 'Gravação na loja', start: '2026-12-15', end: '2026-12-16', status: 'A confirmar',
    address: null, checklist: '', posts: [] },
  // 2.4: a reschedule already asked (keeps its date until Bruno confirms a new one) and a new request (no Data yet).
  // createdAt = Notion's created_time (only used to order the requests without a date).
  { id: id('c103'), client: T, title: 'Teste: estúdio', start: '2026-12-17T09:00:00-03:00', end: '2026-12-17T11:00:00-03:00',
    status: 'Pedido de remarcação', address: 'Rua Exemplo, 123 - Centro, Farroupilha - RS', checklist: '', posts: [],
    createdAt: '2026-11-30T10:00:00-03:00',
    request: 'Remarcação pedida pelo cliente em 30/11/2026 às 10:00.\nData marcada: quinta, 17/12/2026 às 09:00\nMotivo: Viagem marcada nesse dia.\nDatas possíveis:\n• segunda, 14/12/2026 – tarde\n• sexta, 18/12/2026 – qualquer horário' },
  { id: id('c104'), client: T, title: 'Pedido de gravação · sex 18/12 (tarde) ou seg 21/12', start: null, end: null,
    status: 'Solicitada pelo cliente', address: null, checklist: '', posts: [], createdAt: '2026-12-07T16:20:00-03:00',
    request: 'Gravação pedida pelo cliente em 07/12/2026 às 16:20.\nO que gravar: Lançamento da coleção de verão.\nDatas possíveis:\n• sexta, 18/12/2026 – tarde\n• segunda, 21/12/2026 – qualquer horário' },
  { id: id('c301'), client: TB, title: 'Pedido de gravação · qua 16/12', start: null, end: null,
    status: 'Solicitada pelo cliente', address: null, checklist: '', posts: [], createdAt: '2026-12-06T11:00:00-03:00',
    request: 'Gravação pedida pelo cliente em 06/12/2026 às 11:00.\nO que gravar: Vitrine de Natal.\nDatas possíveis:\n• quarta, 16/12/2026 – manhã' },
]

// 2.3: Sugestões (Notion labels; createdAt = "Criado em" already in São Paulo time)
export const SUGGESTION_TYPE_CODE = { 'Reel': 'reel', 'Trend/Áudio': 'trend_audio', 'Estilo': 'estilo', 'Ideia': 'ideia' }
export const SUGGESTION_STATUS_CODE = { 'Recebida': 'recebida', 'Em análise': 'em_analise', 'Vai virar post': 'vai_virar_post', 'Não desta vez': 'nao_desta_vez' }
export const SUGGESTIONS = [
  { id: id('5101'), client: T, title: 'Link do Instagram', type: 'Reel', status: 'Recebida',
    link: 'https://www.instagram.com/reel/EXEMPLO-TESTE/', note: null, post: null, createdAt: '2026-12-08T09:40:00-03:00' },
  { id: id('5102'), client: T, title: 'Bastidores da costura em câmera lenta', type: 'Ideia', status: 'Em análise', link: null,
    note: 'Bastidores da costura em câmera lenta\nCom aquela música calma do último reel.', post: null, createdAt: '2026-12-05T15:10:00-03:00' },
  { id: id('5103'), client: T, title: 'Esse áudio está em todo lugar', type: 'Trend/Áudio', status: 'Vai virar post',
    link: 'https://www.tiktok.com/@exemplo/video/0000000000', note: 'Esse áudio está em todo lugar', post: id('a102'),
    createdAt: '2026-12-01T11:00:00-03:00' },
  { id: id('5104'), client: T, title: 'Link do Pinterest', type: 'Estilo', status: 'Não desta vez',
    link: 'https://pin.it/EXEMPLO', note: null, post: null, createdAt: '2026-11-20T18:30:00-03:00' },
  // "Post gerado" pointing at ANOTHER client's post: must come out as post = null
  { id: id('5105'), client: T, title: 'Reel de referência', type: 'Reel', status: 'Vai virar post',
    link: 'https://www.instagram.com/reel/EXEMPLO-2/', note: 'Reel de referência', post: id('b101'), createdAt: '2026-11-18T10:00:00-03:00' },
  { id: id('5201'), client: LOJA, title: 'Vitrine de Natal', type: 'Ideia', status: 'Recebida', link: null,
    note: 'Vitrine de Natal\nMostrar a montagem em timelapse.', post: null, createdAt: '2026-12-07T18:20:00-03:00' },
  { id: id('5301'), client: TB, title: 'Teste B: sugestão', type: 'Reel', status: 'Recebida',
    link: 'https://www.instagram.com/reel/EXEMPLO-B/', note: null, post: null, createdAt: '2026-12-06T10:00:00-03:00' },
]

// ── date helpers (all dates are São Paulo local, offset -03:00) ─────────────
const pad = (n) => String(n).padStart(2, '0')
const ymd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
const parseDay = (s) => new Date(`${s}T00:00:00Z`)
export const addDays = (s, n) => { const d = parseDay(s); d.setUTCDate(d.getUTCDate() + n); return ymd(d) }
export const isMonday = (s) => parseDay(s).getUTCDay() === 1
export const mondayOf = (s) => addDays(s, -((parseDay(s).getUTCDay() + 6) % 7))
const isAllDay = (s) => s.length === 10
const minutesBetween = (a, b) => Math.round((new Date(b) - new Date(a)) / 60000)

// Days an item occupies. A recording ending exactly at 00:00 does not occupy the next day.
function daysOf(start, end) {
  const first = start.slice(0, 10)
  if (!end) return [first]
  let last = end.slice(0, 10)
  if (!isAllDay(end) && end.slice(11, 19) === '00:00:00' && last > first) last = addDays(last, -1)
  const out = []
  for (let d = first; d <= last; d = addDays(d, 1)) out.push(d)
  return out
}

// ── mapping to the contract ─────────────────────────────────────────────────
const nn = (v) => (v == null || String(v).trim() === '' ? null : v)

// 2.2: a "Para aprovar" post the client already answered shows the answer as its status.
// "Pendente" or empty = still waiting. Bruno sets it back to Pendente (or empty) when he sends a new version.
export function postStatus(p) {
  const code = POST_STATUS_CODE[p.status] ?? null
  if (code !== 'para_aprovar') return code
  return p.approval === 'Aprovado' ? 'aprovado' : p.approval === 'Ajuste pedido' ? 'ajuste_pedido' : code
}
export function postSummary(p) {
  return {
    kind: 'post', id: p.id, brand: p.client, title: p.title, start: p.date, allDay: isAllDay(p.date),
    status: postStatus(p), platforms: p.platforms.map((x) => PLATFORM_CODE[x]),
    stories: storiesOf(p),
    thumb: thumbOf(p.driveUrl),
    capa: !thumbOf(p.driveUrl) && postStatus(p) === 'publicado' ? CAPAS.get(p.id) ?? null : null,
  }
}
// 6.9.5.2: posts whose Instagram cover the panel "keeps" (Notion id → Instagram id)
export const CAPAS = new Map([[id('a103'), '17900000000001'], [id('b101'), '17900000000002']])
// 6.9.5: only a single Drive file has a picture (same as lib/data.php painel_thumb)
function thumbOf(link) {
  const m = driveMedia(link)
  return m?.kind === 'file' ? { id: m.id, resourceKey: m.resourceKey } : null
}
// Notion "Stories" ≥ 1 → this row stands for that many stories of the day. "Stories postados" is clamped to 0…total.
function storiesOf(p) {
  const total = Math.floor(p.storiesTotal ?? 0)
  if (total < 1) return null
  return { total, posted: Math.min(total, Math.max(0, Math.floor(p.storiesPosted ?? 0))) }
}
export function recordingSummary(r) {
  return {
    kind: 'recording', id: r.id, brand: r.client, title: r.title, start: r.start, end: r.end ?? null, allDay: isAllDay(r.start),
    status: RECORDING_STATUS_CODE[r.status] ?? null, address: nn(r.address),
  }
}

// Plain code-point order (same as PHP strcmp on UTF-8), so PHP and the fixtures agree exactly.
const cmp = (x, y) => (x < y ? -1 : x > y ? 1 : 0)
const sortItems = (a, b) => (b.allDay - a.allDay) || cmp(a.start, b.start) || cmp(a.title, b.title)

// Everything visible to one LOGIN (itself + its brands), as (date, summary) pairs. Posts with no
// Cliente, or items of anyone outside the account, are filtered out HERE and nowhere else.
function itemsByDay(clientId) {
  const acc = accountIds(clientId)
  const map = new Map()
  const add = (d, s) => { if (!map.has(d)) map.set(d, []); map.get(d).push(s) }
  for (const p of POSTS) if (acc.has(p.client) && p.date) add(p.date.slice(0, 10), postSummary(p))
  for (const r of RECORDINGS) if (acc.has(r.client) && r.start) for (const d of daysOf(r.start, r.end)) add(d, recordingSummary(r))
  for (const list of map.values()) list.sort(sortItems)
  return map
}

const meta = (stale = false) => ({ updatedAt: MOCK_UPDATED_AT, stale })

export function buildWeek(clientId, start, today = MOCK_TODAY) {
  const map = itemsByDay(clientId)
  const days = Array.from({ length: 7 }, (_, i) => { const d = addDays(start, i); return { date: d, items: map.get(d) ?? [] } })
  return { start, end: addDays(start, 6), today, days, meta: meta() }
}

export function buildMonth(clientId, ym, today = MOCK_TODAY) {
  const map = itemsByDay(clientId)
  const days = [...map.keys()].filter((d) => d.startsWith(ym)).sort().map((d) => ({ date: d, items: map.get(d) }))
  return { month: ym, today, days, meta: meta() }
}

/** The client's own answer (2.2), only while the post is answered (aprovado / ajuste_pedido). */
export function postAnswer(p) {
  const s = postStatus(p)
  if (s !== 'aprovado' && s !== 'ajuste_pedido') return null
  // Same rule as data.php painel_post_answer: a date-only value (no time) is not a datetime → null
  return { comment: nn(p.clientComment), at: p.answeredAt && p.answeredAt.length > 10 ? p.answeredAt : null }
}

function driveMedia(link) {
  if (!link || link.includes('\\')) return null
  const url = new URL(link)
  if (url.origin !== 'https://drive.google.com' || url.username || url.password || url.host.includes(':')) return null
  const folder = url.pathname.match(/^\/drive\/(?:u\/[0-9]+\/)?folders\/([A-Za-z0-9_-]+)\/?$/)
  const file = url.pathname.match(/^\/file\/(?:u\/[0-9]+\/)?d\/([A-Za-z0-9_-]+)(?:\/(?:view|preview|edit))?\/?$/)
  const id = folder?.[1] ?? file?.[1] ?? (['/open', '/uc'].includes(url.pathname) ? url.searchParams.get('id') : null)
  if (!id || !/^[A-Za-z0-9_-]+$/.test(id)) return null
  const key = url.searchParams.get('resourcekey')
  return { kind: folder ? 'folder' : 'file', id, resourceKey: key && /^[A-Za-z0-9_-]+$/.test(key) ? key : null }
}

// null = 404 (unknown id, no Cliente, or another client's item: all look the same)
export function buildItem(clientId, itemId) {
  const acc = accountIds(clientId)
  const p = POSTS.find((x) => x.id === itemId && acc.has(x.client) && x.date)
  if (p) {
    const r = RECORDINGS.find((x) => x.id === p.recording && acc.has(x.client))
    return {
      kind: 'post',
      item: {
        ...postSummary(p), caption: nn(p.caption), hashtags: nn(p.hashtags), driveUrl: nn(p.driveUrl),
        drive: driveMedia(p.driveUrl),
        publishedUrl: nn(p.publishedUrl), recording: r ? recordingSummary(r) : null,
        answer: postAnswer(p),
      },
      meta: meta(),
    }
  }
  const r = RECORDINGS.find((x) => x.id === itemId && acc.has(x.client) && x.start)
  if (r) {
    return {
      kind: 'recording',
      item: {
        ...recordingSummary(r),
        durationMinutes: r.end && !isAllDay(r.start) ? minutesBetween(r.start, r.end) : null,
        checklist: (r.checklist || '').split('\n').map((s) => s.trim()).filter(Boolean),
        posts: POSTS.filter((p) => r.posts.includes(p.id) && acc.has(p.client) && p.date)
          .map(postSummary).sort(sortItems),
      },
      meta: meta(),
    }
  }
  return null
}

export function buildSession(clientId) {
  const c = CLIENTS.find((x) => x.id === clientId)
  const q = `brunoedita.com.br/painel/api/ics.php?t=${c.icsToken}`
  return {
    client: { name: c.name, logoUrl: c.logoUrl },
    brands: accountBrands(clientId),
    calendar: { httpsUrl: `https://${q}`, webcalUrl: `webcal://${q}` },
    numeros: accountBrands(clientId).some((b) => NUMEROS.has(b.key)),
    expiresAt: '2027-03-08T10:00:00-03:00', // login time + 90 days
  }
}

// ── POST approve.php (2.2) ─────────────────────────────────────────────────
// Same texts as public/api/approve.php.
export const APPROVE_MESSAGES = {
  aprovar: 'Aprovado! Sua resposta vai para o Bruno.',
  ajuste: 'Pedido de ajuste enviado ao Bruno.',
  bloqueado: 'Pedido enviado. Este post não será publicado assim: o Bruno já foi avisado.',
  desfeito: 'Resposta desfeita. O post continua esperando sua aprovação.',
  ja_respondido: 'Este post já foi respondido.',
  fora_de_aprovacao: 'Este post não está mais esperando aprovação.',
  prazo_encerrado: 'Não dá mais para desfazer. Fale com o Bruno no WhatsApp.',
}
export const UNDO_SECONDS = 70 // approve.php PAINEL_UNDO_SECONDS (the app shows 60)
/**
 * Answer a post. null = 403 sem_permissao (not this account's). `apply` writes into POSTS (the mock does;
 * the fixture generator works on a copy). decision: 'aprovar' | 'ajuste' | 'desfazer' (4.1, within UNDO_SECONDS).
 */
export function buildApprove(clientId, postId, decision, comment, { apply = false, now = '2026-12-08T10:05:00-03:00', blocked = false } = {}) {
  const acc = accountIds(clientId)
  const p = POSTS.find((x) => x.id === postId && acc.has(x.client))
  if (!p) return null
  const answered = p.approval === 'Aprovado' || p.approval === 'Ajuste pedido'
  if (decision === 'desfazer') { // the mock has no email to take back
    const late = !p.answeredAt || (new Date(now) - new Date(p.answeredAt)) / 1000 > UNDO_SECONDS
    const result = !['Para aprovar', 'Bloqueado'].includes(p.status) || !answered ? 'fora_de_aprovacao' : late ? 'prazo_encerrado' : 'ok'
    const q = apply ? p : { ...p }
    if (result === 'ok') { q.approval = null; q.clientComment = null; q.answeredAt = null; if (q.status === 'Bloqueado') q.status = 'Para aprovar' }
    return { result, message: APPROVE_MESSAGES[result === 'ok' ? 'desfeito' : result], item: q.date ? postSummary(q) : null }
  }
  const out = (result, q) => ({ result, message: APPROVE_MESSAGES[result === 'ok' ? (blocked ? 'bloqueado' : decision) : result], item: q.date ? postSummary(q) : null })
  if (p.status !== 'Para aprovar') return out('fora_de_aprovacao', p)
  if (answered) return out('ja_respondido', p)
  const q = apply ? p : { ...p }
  q.approval = decision === 'aprovar' ? 'Aprovado' : 'Ajuste pedido'
  q.clientComment = comment || null
  q.answeredAt = now
  if (blocked) q.status = 'Bloqueado' // 6.4 "Não pode ser publicado assim"
  return out('ok', q)
}

// ── suggestions (2.3): GET / POST suggestions.php ───────────────────────────
// Same rules and texts as public/api/suggestions.php + lib/data.php + lib/write.php.
export const SUGGEST_MESSAGE = 'Sugestão enviada! O Bruno vai dar uma olhada.'
export const SUGGEST_NOTE_MAX = 1000
const SUGGEST_TITLE_MAX = 80
const LINK_HOSTS = ['instagram.com', 'tiktok.com', 'youtube.com', 'youtu.be', 'pinterest.com', 'pin.it', 'drive.google.com']
const LINK_NAMES = {
  'instagram.com': 'Link do Instagram', 'tiktok.com': 'Link do TikTok', 'youtube.com': 'Link do YouTube', 'youtu.be': 'Link do YouTube',
  'pinterest.com': 'Link do Pinterest', 'pin.it': 'Link do Pinterest', 'drive.google.com': 'Arquivo do Google Drive',
}
const onHost = (host, h) => host === h || host.endsWith(`.${h}`)

/** Notion "Título": the note's first line (≤ 80 characters, else cut with "…"), or what the link is. */
export function suggestionTitle(note, link) {
  for (const raw of (note || '').split('\n')) {
    const line = raw.replace(/\s+/g, ' ').trim()
    if (!line) continue
    const cps = [...line] // characters, not UTF-16 units (= PHP mb_strlen)
    return cps.length > SUGGEST_TITLE_MAX ? cps.slice(0, SUGGEST_TITLE_MAX - 1).join('').trimEnd() + '…' : line
  }
  let host = ''
  try { host = new URL(link).hostname.toLowerCase() } catch { /* no link */ }
  const h = Object.keys(LINK_NAMES).find((k) => onHost(host, k))
  return h ? LINK_NAMES[h] : 'Sugestão'
}

/** painel_valid_link (not required): null = empty, false = refused (422 link), else the https link. */
function cleanLink(v) {
  if (v == null || v === '') return null
  if (typeof v !== 'string') return false
  let s = v.trim()
  if (/^http:\/\//i.test(s)) s = 'https://' + s.slice(7)
  if (s.length > 500 || !/^https:\/\/[^\s<>"]+$/i.test(s) || s.includes('\\')) return false
  let u
  try { u = new URL(s) } catch { return false }
  if (u.username || u.password || u.port) return false
  const host = u.hostname.toLowerCase()
  return LINK_HOSTS.some((h) => onHost(host, h)) ? s : false
}
/** painel_valid_text (≤ max characters): null = empty, false = refused (422 text). A required text treats null as refused. */
function cleanNote(v, max = SUGGEST_NOTE_MAX) {
  if (v == null) return null
  if (typeof v !== 'string') return false
  // eslint-disable-next-line no-control-regex
  const s = v.replace(/\r\n/g, '\n').trim().replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
  if (!s) return null
  return [...s].length > max ? false : s
}

/** One suggestion as the API sends it. posts = this account's dated posts (Map id → post). */
export function suggestionSummary(s, posts) {
  const p = s.post ? posts.get(s.post) : null
  return {
    id: s.id, brand: s.client, title: s.title, type: SUGGESTION_TYPE_CODE[s.type] ?? null,
    status: SUGGESTION_STATUS_CODE[s.status] ?? null, link: nn(s.link), note: nn(s.note), createdAt: s.createdAt,
    post: p ? postSummary(p) : null,
  }
}

export function buildSuggestions(clientId) {
  const acc = accountIds(clientId)
  const posts = new Map(POSTS.filter((p) => acc.has(p.client) && p.date).map((p) => [p.id, p]))
  const items = SUGGESTIONS.filter((s) => acc.has(s.client)).map((s) => suggestionSummary(s, posts))
    .sort((a, b) => cmp(b.createdAt, a.createdAt) || cmp(a.id, b.id))
  return { items, meta: meta() }
}

/**
 * POST suggestions.php → { status, body }. `apply` adds the suggestion to SUGGESTIONS (the mock does; the fixture
 * generator doesn't). body: { brand?, type, link?, note? }.
 */
export function buildSuggest(clientId, body, { apply = false, now = '2026-12-08T10:05:00-03:00', newId = id('5f01') } = {}) {
  const type = Object.keys(SUGGESTION_TYPE_CODE).find((k) => SUGGESTION_TYPE_CODE[k] === body?.type)
  const brand = body?.brand ?? clientId
  if (!type || typeof brand !== 'string' || !/^[0-9a-f]{32}$/.test(brand)) return { status: 400, body: ERRORS[400] }
  const link = cleanLink(body.link)
  if (link === false) return { status: 422, body: { ...ERRORS[422], field: 'link' } }
  const note = cleanNote(body.note)
  if (note === false || (!link && !note)) return { status: 422, body: { ...ERRORS[422], field: 'text' } }
  if (!accountIds(clientId).has(brand)) return { status: 403, body: ERRORS['403-permissao'] }
  const s = { id: newId, client: brand, title: suggestionTitle(note, link), type, status: 'Recebida', link, note, post: null, createdAt: now }
  if (apply) SUGGESTIONS.push(s)
  return { status: 200, body: { message: SUGGEST_MESSAGE, item: suggestionSummary(s, new Map()) } }
}

// ── recording requests (2.4): GET / POST requests.php, POST reschedule.php ──
// Same rules and texts as public/api/requests.php, reschedule.php and lib/requests.php.
export const REQUEST_MESSAGE = 'Pedido enviado! O Bruno vai confirmar a data com você.'
export const RESCHEDULE_MESSAGES = {
  ok: 'Pedido de remarcação enviado ao Bruno. A data só muda quando ele confirmar.',
  ja_pedido: 'Você já pediu a remarcação desta gravação. O Bruno vai responder.',
  nao_remarcavel: 'Esta gravação não pode ser remarcada pelo painel. Fale com o Bruno no WhatsApp.',
}
export const PERIODS = { manha: 'manhã', tarde: 'tarde', noite: 'noite' }
export const OPTIONS_MAX = 3
export const OPTIONS_DAYS = 366
export const REQUEST_TEXT_MAX = 1000
const PENDING = ['Pedido de remarcação', 'Solicitada pelo cliente']
const WEEKDAYS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'] // by getUTCDay()
const weekday = (s) => WEEKDAYS[parseDay(s).getUTCDay()]
const ddmm = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`

/** painel_valid_date: a real YYYY-MM-DD between 2000 and 2100. */
function validDate(s) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s)
  if (!m || +m[1] < 2000 || +m[1] > 2100) return false
  return ymd(new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))) === s
}

/** painel_valid_options: 1–3 options, each a real day from today up to 366 days ahead; repeats count once. false = 422 date. */
export function cleanOptions(v, today = MOCK_TODAY) {
  if (!Array.isArray(v) || v.length < 1 || v.length > OPTIONS_MAX) return false
  const last = addDays(today, OPTIONS_DAYS)
  const out = new Map()
  for (const o of v) {
    if (!o || typeof o !== 'object') return false
    const { date } = o
    const period = o.period === '' || o.period == null ? null : o.period
    if (typeof date !== 'string' || !validDate(date) || date < today || date > last) return false
    if (period !== null && !(typeof period === 'string' && Object.hasOwn(PERIODS, period))) return false
    if (!out.has(`${date}|${period ?? ''}`)) out.set(`${date}|${period ?? ''}`, { date, period })
  }
  return [...out.values()]
}

/** "sex 18/12 (tarde) ou seg 21/12": the title of a new request. */
export function optionsShort(options) {
  const parts = options.map((o) => `${weekday(o.date).slice(0, 3)} ${ddmm(o.date)}${o.period ? ` (${PERIODS[o.period]})` : ''}`)
  const last = parts.pop()
  return parts.length ? `${parts.join(', ')} ou ${last}` : last
}

/** A recording waiting for Bruno, as requests.php lists it (start null = a new request, not scheduled yet). */
export function requestSummary(r) {
  return {
    id: r.id, brand: r.client, title: r.title, status: RECORDING_STATUS_CODE[r.status] ?? null,
    start: r.start ?? null, allDay: r.start != null && isAllDay(r.start),
  }
}

/** GET requests.php: dated first (soonest first), then the new ones (newest first). */
export function buildRequests(clientId) {
  const acc = accountIds(clientId)
  const items = RECORDINGS.filter((r) => acc.has(r.client) && PENDING.includes(r.status))
    .sort((a, b) => ((a.start == null) - (b.start == null)) || cmp(a.start ?? '', b.start ?? '')
      || cmp(b.createdAt ?? '', a.createdAt ?? '') || cmp(a.id, b.id))
    .map(requestSummary)
  return { items, meta: meta() }
}

/**
 * POST requests.php ("Sugerir gravação") → { status, body }. body: { brand?, note, options }. `apply` adds the new
 * recording to RECORDINGS (the mock does; the fixture generator doesn't). It has NO date until Bruno confirms.
 */
export function buildRequest(clientId, body, { apply = false, now = '2026-12-08T10:05:00-03:00', today = MOCK_TODAY, newId = id('cf01') } = {}) {
  const brand = body?.brand ?? clientId
  if (typeof brand !== 'string' || !/^[0-9a-f]{32}$/.test(brand)) return { status: 400, body: ERRORS[400] }
  const note = cleanNote(body.note, REQUEST_TEXT_MAX)
  if (!note) return { status: 422, body: { ...ERRORS[422], field: 'text' } }
  const options = cleanOptions(body.options, today)
  if (!options) return { status: 422, body: { ...ERRORS[422], field: 'date' } }
  if (!accountIds(clientId).has(brand)) return { status: 403, body: ERRORS['403-permissao'] }
  const r = { id: newId, client: brand, title: `Pedido de gravação · ${optionsShort(options)}`, start: null, end: null,
    status: 'Solicitada pelo cliente', address: null, checklist: '', posts: [], createdAt: now,
    request: `Gravação pedida pelo cliente.\nO que gravar: ${note}\n${optionsBlock(options)}` }   // 3.6 (internal, never sent to the client)
  if (apply) RECORDINGS.push(r)
  return { status: 200, body: { message: REQUEST_MESSAGE, item: requestSummary(r) } }
}

/** ok | ja_pedido | nao_remarcavel (reschedule.php painel_reschedule_state). */
function rescheduleState(r, today, now) {
  if (r.status === 'Pedido de remarcação') return 'ja_pedido'
  if (!['Confirmada', 'A confirmar'].includes(r.status) || !r.start) return 'nao_remarcavel'
  const started = isAllDay(r.start) ? r.start < today : new Date(r.start) <= new Date(now)
  return started ? 'nao_remarcavel' : 'ok'
}

/**
 * POST reschedule.php ("Pedir remarcação") → { status, body }. body: { id, reason, options }. The date never changes:
 * only the status becomes pedido_remarcacao. `apply` changes RECORDINGS (the mock does).
 */
export function buildReschedule(clientId, body, { apply = false, now = '2026-12-08T10:05:00-03:00', today = MOCK_TODAY } = {}) {
  const reason = cleanNote(body?.reason, REQUEST_TEXT_MAX)
  if (!reason) return { status: 422, body: { ...ERRORS[422], field: 'text' } }
  if (!cleanOptions(body.options, today)) return { status: 422, body: { ...ERRORS[422], field: 'date' } }
  if (typeof body.id !== 'string' || !/^[0-9a-f]{32}$/.test(body.id)) return { status: 400, body: ERRORS[400] }
  const acc = accountIds(clientId)
  const r = RECORDINGS.find((x) => x.id === body.id && acc.has(x.client))
  if (!r) return { status: 403, body: ERRORS['403-permissao'] }
  const result = rescheduleState(r, today, now)
  const q = result === 'ok' ? Object.assign(apply ? r : { ...r }, { status: 'Pedido de remarcação',
    request: `Remarcação pedida pelo cliente.\nMotivo: ${reason}\n${optionsBlock(cleanOptions(body.options, today))}` }) : r
  return { status: 200, body: { result, message: RESCHEDULE_MESSAGES[result], item: q.start ? recordingSummary(q) : null } }
}

// ── 4.1: Andamento board (board.php) and the bell (avisos.php). Same rules as public/api/lib/avisos.php. ──────────
export const PENDING_LATE_DAYS = 7
export const NEWS_DAYS = 30
export const BOARD_COLUMNS = ['gravacao', 'em_producao', 'para_aprovar', 'agendado', 'publicado']
const BOARD_PAST_DAYS = 30
const BOARD_RECORDING_DAYS = 14

/** The ONE "waiting for this client's answer" rule (bell, banner, push "aprovar"). Stories stay out. */
export function postPending(p, today = MOCK_TODAY) {
  if (p.status !== 'Para aprovar' || p.approval === 'Aprovado' || p.approval === 'Ajuste pedido') return false
  if (storiesOf(p) || !p.date) return false
  return p.date.slice(0, 10) >= addDays(today, -PENDING_LATE_DAYS)
}

export function buildBoard(clientId, today = MOCK_TODAY) {
  const acc = accountIds(clientId)
  const stories = new Map()
  for (const p of POSTS) {
    const st = acc.has(p.client) && p.date && storiesOf(p)
    const d = p.date?.slice(0, 10)
    if (!st || d < mondayOf(today) || d > addDays(mondayOf(today), 6)) continue
    const s = stories.get(p.client) ?? stories.set(p.client, { brand: p.client, total: 0, posted: 0 }).get(p.client)
    s.total += st.total
    s.posted += st.posted
  }
  const from = addDays(today, -BOARD_PAST_DAYS)
  const cols = Object.fromEntries(BOARD_COLUMNS.map((c) => [c, []]))
  for (const p of POSTS) {
    if (!acc.has(p.client) || !p.date || storiesOf(p) || p.date.slice(0, 10) < from) continue
    const s = postSummary(p)
    const col = s.status === 'aprovado' || s.status === 'ajuste_pedido' ? 'para_aprovar' : s.status
    if (!cols[col]) continue
    cols[col].push(s.status === 'para_aprovar' ? { ...s, late: p.date.slice(0, 10) < today } : s)
  }
  const columns = BOARD_COLUMNS.map((status) => ({
    status,
    items: cols[status].sort((a, b) => (status === 'publicado' ? cmp(b.start, a.start) : cmp(a.start, b.start)) || cmp(a.id, b.id)),
  }))
  const until = addDays(today, BOARD_RECORDING_DAYS - 1)
  const recordings = RECORDINGS
    .filter((r) => acc.has(r.client) && r.start && ['Confirmada', 'A confirmar', 'Pedido de remarcação'].includes(r.status))
    .filter((r) => { const d = daysOf(r.start, r.end); return d[d.length - 1] >= today && d[0] <= until })
    .map(recordingSummary)
    .sort((a, b) => cmp(a.start.slice(0, 10), b.start.slice(0, 10)) || (b.allDay - a.allDay) || cmp(a.start, b.start))
  return { today, columns, stories: [...stories.values()], recordings, meta: meta() }
}

// What data/eventos.json would hold for the fake data (detail = "confirmar" / "manter", or a suggestion's status)
export const MOCK_EVENTS = [
  { at: '2026-12-08T08:00:00-03:00', kind: 'lembrete', id: id('c102') },
  { at: '2026-12-07T19:40:00-03:00', kind: 'publicado', id: id('a103') },
  { at: '2026-12-06T15:20:00-03:00', kind: 'agendada', id: id('c201') },
  { at: '2026-12-05T10:00:00-03:00', kind: 'respondido', id: id('c101'), detail: 'confirmar' },
  { at: '2026-12-02T09:31:00-03:00', kind: 'remarcada', id: id('c101') },
  { at: '2026-12-02T09:30:00-03:00', kind: 'sugestao', id: id('5103'), detail: 'vai_virar_post' },
  { at: '2026-10-01T09:00:00-03:00', kind: 'publicado', id: id('a105') }, // older than 30 days: never shown
  { at: '2026-12-06T10:00:00-03:00', kind: 'publicado', id: id('b101') }, // Teste B's: never shown to Teste
]

export function buildAvisos(clientId, today = MOCK_TODAY, events = MOCK_EVENTS) {
  const acc = accountIds(clientId)
  const pending = POSTS.filter((p) => acc.has(p.client) && postPending(p, today))
    .map((p) => ({ ...postSummary(p), late: p.date.slice(0, 10) < today }))
    .sort((a, b) => cmp(a.start, b.start) || cmp(a.id, b.id))
  const cut = addDays(today, -NEWS_DAYS)
  const news = []
  for (const e of events) {
    if (e.at.slice(0, 10) < cut) continue
    let item = null
    if (['agendada', 'remarcada', 'lembrete', 'respondido'].includes(e.kind)) {
      const r = RECORDINGS.find((x) => x.id === e.id && acc.has(x.client) && x.start)
      if (r) item = recordingSummary(r)
    } else if (e.kind === 'publicado') {
      const p = POSTS.find((x) => x.id === e.id && acc.has(x.client) && x.date)
      if (p) item = { ...postSummary(p), publishedUrl: nn(p.publishedUrl) }
    } else if (e.kind === 'sugestao') {
      const s = SUGGESTIONS.find((x) => x.id === e.id && acc.has(x.client))
      if (s) item = { kind: 'suggestion', id: s.id, brand: s.client, title: s.title, status: SUGGESTION_STATUS_CODE[s.status] ?? null }
    }
    if (item) news.push({ kind: e.kind, at: e.at, detail: e.detail ?? null, item })
  }
  news.sort((a, b) => cmp(b.at, a.at) || cmp(a.item.id, b.item.id))
  return { today, pending, news, meta: meta() }
}

// ── errors (same body shape everywhere)─────────────────────────────────────
export const ERRORS = {
  400: { error: 'parametro_invalido', message: 'Pedido inválido. Confira a data e tente de novo.' },
  401: { error: 'sem_sessao', message: 'Sua sessão expirou. Abra o seu link e digite o PIN de novo.' },
  '401-pin': { error: 'pin_invalido', message: 'Link ou PIN incorreto.', triesLeft: 3 },
  '401-codigo': { error: 'codigo_invalido', message: 'Código incorreto.' },
  403: { error: 'acesso_suspenso', message: 'Este acesso está desativado. Fale com o Bruno no WhatsApp.' },
  '403-origem': { error: 'origem_invalida', message: 'Pedido recusado.' },
  '403-permissao': { error: 'sem_permissao', message: 'Você não pode alterar este item.' },
  404: { error: 'nao_encontrado', message: 'Não encontramos este item.' },
  405: { error: 'metodo_invalido', message: 'Método não permitido.' },
  422: { error: 'entrada_invalida', message: 'Confira o que você escreveu e tente de novo.', field: 'link' },
  429: { error: 'bloqueado', message: 'Muitas tentativas. Tente de novo em 15 minutos.', retryAfter: 900 },
  '429-limite': { error: 'limite_acoes', message: 'Muitas ações em pouco tempo. Tente de novo mais tarde.', retryAfter: 1800 },
  500: { error: 'erro_interno', message: 'Algo deu errado do nosso lado. Tente de novo em instantes.' },
  502: { error: 'notion_indisponivel', message: 'Não foi possível carregar os dados agora. Tente de novo em instantes.' },
}

// ── ICS (recordings only) ───────────────────────────────────────────────────
const icsEsc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n')
const icsUtc = (s) => new Date(s).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
function fold(line) {
  // RFC 5545: lines longer than 75 octets are folded (CRLF + space)
  const bytes = Buffer.from(line, 'utf8')
  if (bytes.length <= 75) return line
  const parts = []
  let cur = ''
  for (const ch of line) {
    const lim = parts.length ? 74 : 75
    if (Buffer.byteLength(cur + ch, 'utf8') > lim) { parts.push(cur); cur = '' }
    cur += ch
  }
  parts.push(cur)
  return parts.join('\r\n ')
}

export function buildIcs(icsToken) {
  const c = CLIENTS.find((x) => x.icsToken && x.icsToken === icsToken && x.active)
  if (!c) return null
  const brands = accountBrands(c.id)
  const acc = new Set(brands.map((b) => b.key))
  const nameOf = Object.fromEntries(brands.map((b) => [b.key, b.name]))
  const multi = brands.length > 1
  const L = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//brunoedita//painel//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    'X-WR-CALNAME:brunoedita · gravações', 'X-WR-TIMEZONE:America/Sao_Paulo', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H',
    'X-PUBLISHED-TTL:PT1H',
    // São Paulo has no DST since 2019. Events use UTC; this block also keeps a calendar with no events valid
    // (RFC 5545 needs at least one component).
    'BEGIN:VTIMEZONE', 'TZID:America/Sao_Paulo', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:-0300', 'TZOFFSETTO:-0300', 'TZNAME:-03', 'END:STANDARD', 'END:VTIMEZONE',
  ]
  const recs = RECORDINGS.filter((x) => acc.has(x.client) && x.start)
    .sort((a, b) => cmp(a.start, b.start) || cmp(a.id, b.id))
  for (const r of recs) {
    const all = isAllDay(r.start)
    const checklist = (r.checklist || '').split('\n').map((s) => s.trim()).filter(Boolean)
    L.push('BEGIN:VEVENT', `UID:${r.id}@brunoedita.com.br`, `DTSTAMP:${icsUtc(MOCK_UPDATED_AT)}`)
    if (all) {
      L.push(`DTSTART;VALUE=DATE:${r.start.replace(/-/g, '')}`)
      L.push(`DTEND;VALUE=DATE:${addDays(r.end || r.start, 1).replace(/-/g, '')}`)
    } else {
      L.push(`DTSTART:${icsUtc(r.start)}`)
      L.push(`DTEND:${icsUtc(r.end || new Date(new Date(r.start).getTime() + 3600e3).toISOString())}`)
    }
    // Several brands: "<brand> · <title>", unless the title already starts with the brand's name.
    const brand = nameOf[r.client] || ''
    L.push(`SUMMARY:${icsEsc(multi && brand && !r.title.startsWith(brand) ? `${brand} · ${r.title}` : r.title)}`)
    if (nn(r.address)) L.push(`LOCATION:${icsEsc(r.address)}`)
    if (checklist.length) L.push(`DESCRIPTION:${icsEsc('Checklist:\n' + checklist.map((x) => '• ' + x).join('\n'))}`)
    L.push(`STATUS:${r.status === 'Confirmada' ? 'CONFIRMED' : 'TENTATIVE'}`, 'END:VEVENT')
  }
  L.push('END:VCALENDAR')
  return L.map(fold).join('\r\n') + '\r\n'
}

// ── 3.6 Bruno's "Pedidos" page (admin.php). Same rules as public/api/lib/admin.php and requests.php. ─────────────────
const LONG_DAY = (s) => weekday(s)
/** painel_options_block: "Datas possíveis:\n• sexta, 18/12/2026 – tarde" */
export function optionsBlock(options) {
  return 'Datas possíveis:\n' + options.map((o) => `• ${LONG_DAY(o.date)}, ${ddmm(o.date)}/${o.date.slice(0, 4)} – ${o.period ? PERIODS[o.period] : 'qualquer horário'}`).join('\n')
}
const PERIOD_FROM_LABEL = { 'manhã': 'manha', tarde: 'tarde', noite: 'noite', 'qualquer horário': null }
/** painel_parse_options: the dates of the LAST "Datas possíveis:" block. */
export function parseOptions(text) {
  if (!text) return []
  const at = text.lastIndexOf('Datas possíveis:')
  if (at < 0) return []
  const out = new Map()
  for (const line of text.slice(at).split(/\r?\n/)) {
    const m = /^•\s*\S+,\s*(\d{2})\/(\d{2})\/(\d{4})\s*[–-]\s*(manhã|tarde|noite|qualquer horário)\s*$/u.exec(line.trim())
    if (!m) continue
    const date = `${m[3]}-${m[2]}-${m[1]}`
    if (validDate(date)) out.set(`${date}|${m[4]}`, { date, period: PERIOD_FROM_LABEL[m[4]] })
  }
  return [...out.values()]
}

export const ADMIN_MESSAGES = {
  confirmar: 'Gravação confirmada. O cliente já vê a data no painel.',
  manter: 'Data mantida. O cliente já vê a gravação confirmada.',
  recusar: 'Pedido recusado e movido para a lixeira do Notion. Avise o cliente pelo WhatsApp.',
  ja_respondido: 'Este pedido já foi respondido (ou não existe mais).',
}

function adminRequest(r) {
  const brand = CLIENTS.find((c) => c.id === r.client)?.name ?? 'Sem cliente'
  return {
    id: r.id, kind: r.status === 'Pedido de remarcação' ? 'remarcacao' : 'nova', brand, title: r.title,
    start: r.start ?? null, end: r.end ?? null, address: r.address ?? null, request: r.request ?? null,
    options: parseOptions(r.request), createdAt: r.createdAt ?? null, notionUrl: `https://www.notion.so/${r.id}`,
  }
}

/** GET admin.php: every open request of every client, oldest first. */
export function buildAdmin({ publicKey = MOCK_VAPID_PUBLIC, expiresAt = '2027-03-08T10:05:00-03:00' } = {}) {
  const requests = RECORDINGS.filter((r) => PENDING.includes(r.status))
    .sort((a, b) => cmp(a.createdAt ?? '', b.createdAt ?? ''))
    .map(adminRequest)
  return { requests, push: { enabled: publicKey != null, publicKey }, expiresAt }
}

/** POST admin.php confirmar / manter / recusar → { status, body }. `apply` changes RECORDINGS (the mock does). */
export function buildAdminAnswer(body, { apply = false } = {}) {
  const action = body?.action
  if (!['confirmar', 'manter', 'recusar'].includes(action)) return { status: 400, body: ERRORS[400] }
  let data = null
  if (action === 'confirmar') {
    if (typeof body.date !== 'string' || !validDate(body.date)) return { status: 422, body: { ...ERRORS[422], field: 'date' } }
    const time = body.time ?? null
    if (time === null || time === '') data = { start: body.date, end: null }
    else {
      if (typeof time !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return { status: 422, body: { ...ERRORS[422], field: 'time' } }
      const m = body.minutes ?? null
      if (m !== null && (!Number.isInteger(m) || m < 15 || m > 720)) return { status: 422, body: { ...ERRORS[422], field: 'time' } }
      const start = `${body.date}T${time}:00-03:00`
      const end = m ? new Date(new Date(start).getTime() + m * 60e3 - 3 * 3600e3).toISOString().slice(0, 19) + '-03:00' : null
      data = { start, end }
    }
  }
  if (typeof body.id !== 'string' || !/^[0-9a-f]{32}$/.test(body.id)) return { status: 400, body: ERRORS[400] }
  const r = RECORDINGS.find((x) => x.id === body.id && PENDING.includes(x.status))
  const fits = r && (action === 'confirmar' || (action === 'manter' ? r.status === 'Pedido de remarcação' : r.status === 'Solicitada pelo cliente'))
  const rest = () => buildAdmin().requests.filter((x) => x.id !== body.id)
  if (!fits) return { status: 200, body: { result: 'ja_respondido', message: ADMIN_MESSAGES.ja_respondido, requests: rest() } }
  if (apply) {
    if (action === 'recusar') RECORDINGS.splice(RECORDINGS.indexOf(r), 1)
    else {
      r.status = 'Confirmada'
      if (data) Object.assign(r, data)
      if (action === 'confirmar' && body.address != null) r.address = String(body.address).trim() || null
    }
  }
  return { status: 200, body: { result: 'ok', message: ADMIN_MESSAGES[action], requests: rest() } }
}

// ── 6.2 admin: client list, the board of every account's posts by Notion Status, the board's status change ──────
// Same rules as public/api/admin.php (?view=clientes, ?view=quadro, action "status").
export const ADMIN_STATUSES = ['Ideia', 'Planejado', 'Gravação', 'Em produção', 'Para aprovar', 'Aprovado', 'Agendado', 'Publicado',
  'Medido', 'Atrasado', 'Bloqueado', 'Travou']
const ADMIN_PUBLISHED_DAYS = 30
const adminAccounts = () => CLIENTS.filter((c) => c.conta === null && c.icsToken)
  .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))

// 6.5 weekly targets (posts per week, per brand; admin.php keeps them in painel.sqlite). Teste starts with 3.
export const METAS = new Map([['0000000000000000000000000000d101', 3]])
export const NUMEROS = new Set() // 6.9.5.5: brands whose numbers the client may see. Off until Bruno switches them on
export function buildAdminClients(metas = METAS) {
  const connected = new Set(adminAccounts().filter((c) => c.active).flatMap((c) => accountBrands(c.id).map((b) => b.key)).slice(0, 3)) // as in desempenho-data.mjs
  return { clients: adminAccounts().map((c) => ({ id: c.id, name: c.name, active: c.active,
    brands: accountBrands(c.id).map((b) => ({ ...b, perWeek: metas.get(b.key) ?? 0, conectada: connected.has(b.key), numeros: NUMEROS.has(b.key) })) })) }
}
/** POST admin.php {action:"numeros", brand, on} (6.9.5.5). */
export function buildAdminNumeros(body, { apply = false } = {}) {
  if (!/^[0-9a-f]{32}$/.test(body?.brand ?? '') || typeof body.on !== 'boolean') return { status: 400, body: ERRORS[400] }
  if (!adminAccounts().filter((c) => c.active).flatMap((c) => accountBrands(c.id)).some((b) => b.key === body.brand)) return { status: 404, body: ERRORS[404] }
  if (apply) { if (body.on) NUMEROS.add(body.brand); else NUMEROS.delete(body.brand) }
  return { status: 200, body: { result: 'ok', item: { brand: body.brand, numeros: body.on } } }
}
/** GET resultados.php: from the same fake numbers as the admin's Desempenho. */
export function buildResultados(clientId, periodo = '30') {
  if (!['30', 'mes', 'mes_passado'].includes(periodo)) return { status: 400, body: ERRORS[400] }
  const d = buildAdminDesempenho({ periodo }).body
  const pick = (t) => t && { posts: t.posts, views: t.views, interacoes: t.interacoes }
  const marcas = accountBrands(clientId).filter((b) => NUMEROS.has(b.key)).flatMap((b) => {
    const m = d.marcas.find((x) => x.key === b.key)
    if (!m?.conectada) return []
    return [{ brand: b.key, atualizadoEm: m.atualizadoEm, totais: { ...pick(m.totais), seguidores: m.totais.seguidores, seguidoresDelta: m.totais.seguidoresDelta }, anterior: pick(m.anterior),
      melhores: [...m.posts].sort((x, y) => y.views - x.views).slice(0, 3).map((p, i) => ({ id: p.id, title: p.title, publicado: p.publicado, link: p.link, capa: i < 2, views: p.views, interacoes: p.interacoes })) }]
  })
  const { tipo, de, ate } = d.periodo
  return { status: 200, body: { periodo: { tipo, de, ate }, marcas } }
}
/** POST admin.php {action:"meta", brand, perWeek}. */
export function buildAdminMeta(body, { apply = false } = {}) {
  const pw = body?.perWeek
  if (typeof body?.brand !== 'string' || !/^[0-9a-f]{32}$/.test(body.brand) || !Number.isInteger(pw) || pw < 0 || pw > 21) return { status: 400, body: ERRORS[400] }
  const keys = adminAccounts().filter((c) => c.active).flatMap((c) => accountBrands(c.id).map((b) => b.key))
  if (!keys.includes(body.brand)) return { status: 404, body: ERRORS[404] }
  if (apply) { if (pw) METAS.set(body.brand, pw); else METAS.delete(body.brand) }
  return { status: 200, body: { result: 'ok', item: { brand: body.brand, perWeek: pw } } }
}

export function buildAdminBoard(today = MOCK_TODAY) {
  const cols = new Map([...ADMIN_STATUSES, ''].map((s) => [s, []]))
  const brands = []
  const cut = addDays(today, -ADMIN_PUBLISHED_DAYS)
  for (const acc of adminAccounts().filter((c) => c.active)) {
    const mine = accountBrands(acc.id)
    brands.push(...mine)
    const keys = new Set(mine.map((b) => b.key))
    for (const p of POSTS) {
      if (!keys.has(p.client)) continue
      const st = ADMIN_STATUSES.includes(p.status) ? p.status : ''
      if ((st === 'Publicado' || st === 'Medido') && (!p.date || p.date.slice(0, 10) < cut)) continue
      cols.get(st).push({ id: p.id, title: p.title, brand: p.client, start: p.date ?? null, platforms: p.platforms,
        status: p.status ?? null, approval: p.approval ?? null, paused: PAUSED.has(p.id) })
    }
  }
  const columns = [...cols].map(([s, items]) => ({ status: s || null, items: items.sort((a, b) => cmp(a.start ?? '9999', b.start ?? '9999')) }))
  return { columns, brands }
}

/** Same rule as painel_post_approved (lib/pipeline.php), without the panel's own store. */
const postApproved = (p) => ['Aprovado', 'Agendado'].includes(p.status) || (['Para aprovar', 'Atrasado', 'Travou'].includes(p.status) && p.approval === 'Aprovado')

/** admin.php ?view=item: one post / recording of any active account (Notion labels). null = 404. */
// posts planned in the panel keep the reference of their idea (lib/ideias.php painel_post_referencia)
export const REFS = new Map([[id('a101'), { origem: 'plano:00000000000000c9', link: 'https://www.tiktok.com/@teste/video/7300000000000000001', capa: true }]])
export function postFoto(p) {
  const thumb = thumbOf(p.driveUrl)
  const capa = thumb ? null : CAPAS.get(p.id) ?? null
  return { id: p.id, thumb, capa, ref: !thumb && !capa && REFS.get(p.id)?.capa ? REFS.get(p.id).origem : null }
}
export function buildAdminItem(itemId) {
  const brands = adminAccounts().filter((c) => c.active).flatMap((c) => accountBrands(c.id))
  const brandOf = (x) => brands.find((b) => b.key === x.client)
  const notionUrl = `https://www.notion.so/${itemId}`
  const p = POSTS.find((x) => x.id === itemId && brandOf(x))
  const lines = (s) => (s || '').split('\n').map((x) => x.trim()).filter(Boolean)
  if (p) {
    const r = RECORDINGS.find((x) => x.id === p.recording)
    return { kind: 'post', brand: brandOf(p), item: { id: p.id, title: p.title, brand: p.client, start: p.date ?? null, platforms: p.platforms, status: p.status ?? null,
      approval: p.approval ?? null, approved: postApproved(p), paused: PAUSED.has(p.id), comment: nn(p.clientComment), answeredAt: p.answeredAt ?? null, caption: nn(p.caption), hashtags: nn(p.hashtags),
      driveUrl: nn(p.driveUrl), drive: driveMedia(p.driveUrl), publishedUrl: nn(p.publishedUrl), recording: r ? { id: r.id, title: r.title, start: r.start ?? null } : null,
      foto: postFoto(p), referencia: REFS.get(p.id) ?? null, notionUrl } }
  }
  const r = RECORDINGS.find((x) => x.id === itemId && brandOf(x))
  if (!r) return null
  return { kind: 'recording', brand: brandOf(r), item: { id: r.id, title: r.title, brand: r.client, start: r.start ?? null, end: r.end ?? null, status: r.status ?? null,
    address: nn(r.address), checklist: lines(r.checklist), notionUrl } } // + what to film: scripts/gravar-data.mjs
}

// 6.4 Pausar (the panel's store in admin.php; here a Set). "Teste: post do dia" starts paused so the preview shows one.
export const PAUSED = new Set([id('e111')])
export function buildAdminPause(body, { apply = false } = {}) {
  if (typeof body?.id !== 'string' || !/^[0-9a-f]{32}$/.test(body.id) || typeof body.on !== 'boolean') return { status: 400, body: ERRORS[400] }
  if (!POSTS.some((p) => p.id === body.id && p.client)) return { status: 404, body: ERRORS[404] }
  if (apply) { if (body.on) PAUSED.add(body.id); else PAUSED.delete(body.id) }
  return { status: 200, body: { result: 'ok', message: body.on ? 'Pausado: este post não será publicado até você retomar.' : 'Retomado: o post volta a seguir a agenda.', item: { id: body.id, paused: body.on } } }
}

// 6.5 Datas do ano: the SAME draft file the PHP reads (public/api/lib/datas-2027.json); answers in a Map (PHP: SQLite).
const DATAS_DRAFT = JSON.parse(readFileSync(new URL('../public/api/lib/datas-2027.json', import.meta.url), 'utf8'))
export const DATAS_ANSWERS = new Map() // id → { decision, brands }
const datasBrands = () => adminAccounts().filter((c) => c.active).flatMap((c) => accountBrands(c.id))
function datasRows(answers) {
  return DATAS_DRAFT.dates.map((d) => ({ id: d.id, date: d.date, name: d.name, type: d.type === 'feriado' ? 'feriado' : 'comemorativa',
    idea: d.idea ?? '', check: Boolean(d.check), decision: answers.get(d.id)?.decision ?? null, brands: answers.get(d.id)?.brands ?? [] }))
    .sort((a, b) => cmp(a.date, b.date))
}
// "Salvar no Notion" (PHP: column "notion" + "sig" in table datas). Here: id → signature of what Notion holds.
export const DATAS_SAVED = new Map()
const datasSig = (d, a) => JSON.stringify([d.name, d.date, d.type, d.idea ?? '', [...a.brands].sort()])
function datasPlan(answers, saved) {
  const plan = []
  for (const d of DATAS_DRAFT.dates) {
    const a = answers.get(d.id)
    if (a?.decision === 'manter') { if (saved.get(d.id) !== datasSig(d, a)) plan.push([d.id, saved.has(d.id) ? 'update' : 'create', datasSig(d, a)]) }
    else if (saved.has(d.id)) plan.push([d.id, 'archive'])
  }
  return plan
}
export function buildAdminDatas(answers = DATAS_ANSWERS, saved = DATAS_SAVED) {
  const dates = datasRows(answers)
  return { year: DATAS_DRAFT.year, dates, done: dates.filter((d) => d.decision !== null).length,
    toSave: datasPlan(answers, saved).length, brands: datasBrands() }
}
/** POST admin.php {action:"datas_salvar"}: same counts as painel_datas_sync. */
export function buildAdminDatasSalvar({ apply = false, answers = DATAS_ANSWERS, saved = DATAS_SAVED } = {}) {
  const next = apply ? saved : new Map(saved)
  const r = { criadas: 0, atualizadas: 0, removidas: 0, falhas: 0 }
  for (const [id, op, sig] of datasPlan(answers, next)) {
    if (op === 'archive') { next.delete(id); r.removidas++ } else { next.set(id, sig); r[op === 'create' ? 'criadas' : 'atualizadas']++ }
  }
  return { status: 200, body: { result: 'ok', ...r, toSave: datasPlan(answers, next).length } }
}
/** POST admin.php {action:"data", id, decision, brands}. apply: keep the answer (mock server); fixtures use a copy. */
export function buildAdminData(body, { apply = false, answers = DATAS_ANSWERS } = {}) {
  const bad = { status: 400, body: ERRORS[400] }
  const keys = new Set(datasBrands().map((b) => b.key))
  const brands = body?.brands ?? []
  if (typeof body?.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(body.id)) return bad
  if (body.decision !== null && body.decision !== undefined && !['manter', 'pular'].includes(body.decision)) return bad
  if (!Array.isArray(brands) || brands.length > 30 || brands.some((k) => typeof k !== 'string' || !keys.has(k))) return bad
  const decision = body.decision ?? null
  const uniq = [...new Set(brands)]
  if ((decision === 'manter') !== (uniq.length > 0)) return bad
  const row = DATAS_DRAFT.dates.find((d) => d.id === body.id)
  if (!row) return { status: 404, body: ERRORS[404] }
  const next = apply ? answers : new Map(answers)
  if (decision === null) next.delete(body.id); else next.set(body.id, { decision, brands: uniq })
  const rows = datasRows(next)
  return { status: 200, body: { result: 'ok', item: rows.find((d) => d.id === body.id), done: rows.filter((d) => d.decision !== null).length, total: rows.length,
    toSave: datasPlan(next, DATAS_SAVED).length } }
}

// 6.6 Tarefas: the queue (PHP: table "tarefas"). One of each state so the preview shows every card.
const TASK_TIPOS = ['outro', 'n8n']
const tk = (n) => `00000000000000${String(n).padStart(2, '0')}`.slice(-16)
const at = (d, hm) => `${d}T${hm}:00-03:00`
const T_DAY = MOCK_TODAY
function mockTask(o) {
  const passos = o.passos ?? ['Abrir o projeto', 'Renderizar', 'Exportar para a pasta']
  return { id: o.id, tipo: o.tipo ?? 'outro', title: o.title, post: o.post ?? null, brand: o.brand ?? null, material: o.material ?? [],
    passos, esperado: o.esperado ?? '', estado: o.estado, tentativa: o.tentativa ?? 0, maxTentativas: 3, passo: o.passo ?? 0,
    erro: o.erro ?? null, resultado: o.resultado ?? null, log: o.log ?? [{ at: at(T_DAY, '08:00'), passo: 0, texto: 'Criada.' }],
    ate: o.ate ?? null, manual: o.manual ?? false, espera: o.espera ?? null, criado: o.criado ?? at(T_DAY, '08:00'), at: o.at ?? at(T_DAY, '09:00') }
}
export const MOCK_TASKS = [
  mockTask({ id: tk(1), title: 'Teste: trilha do Reel da pizza', brand: id('d101'), estado: 'precisa', tentativa: 1, passo: 1, erro: 'Qual música usar? A da última semana saiu do ar.',
    log: [{ at: at(T_DAY, '08:00'), passo: 0, texto: 'Criada.' }, { at: at(T_DAY, '08:05'), passo: 0, texto: 'Tentativa 1 começou.' }, { at: at(T_DAY, '08:07'), passo: 1, texto: 'Projeto aberto.' }, { at: at(T_DAY, '08:08'), passo: 1, texto: 'Precisa de você: Qual música usar? A da última semana saiu do ar.' }] }),
  mockTask({ id: tk(2), title: 'Teste: render do Reel do dia', brand: id('d101'), estado: 'travou', tentativa: 3, passo: 1, erro: 'Disco cheio: faltam 4 GB em G:.',
    material: ['G:/Projetos/Teste/reel-do-dia.drp'], esperado: 'MP4 1080×1920 na pasta de exportação',
    log: [{ at: at(T_DAY, '07:00'), passo: 0, texto: 'Criada.' }, { at: at(T_DAY, '07:01'), passo: 1, texto: 'Projeto aberto.' }, { at: at(T_DAY, '07:40'), passo: 1, texto: 'Falhou: Disco cheio: faltam 4 GB em G:. Travou depois de 3 tentativas.' }] }),
  mockTask({ id: tk(3), title: 'Teste B: exportar o carrossel', tipo: 'exportar', brand: id('d102'), estado: 'rodando', tentativa: 1, passo: 2, passos: ['Abrir o arquivo', 'Exportar 5 imagens', 'Conferir tamanhos', 'Copiar para o Drive'], ate: at(T_DAY, '09:20') }),
  mockTask({ id: tk(4), title: 'Teste: medir os posts da semana', tipo: 'medir', brand: id('d101'), estado: 'fila', passos: ['Ler os números', 'Guardar'] }),
  mockTask({ id: tk(5), title: 'Teste B: publicar a Story', tipo: 'publicar', brand: id('d102'), estado: 'fila', tentativa: 1, erro: 'Instagram não respondeu.', espera: at(T_DAY, '09:12'), passos: ['Abrir o link', 'Publicar'] }),
  mockTask({ id: tk(7), title: 'Teste: comprar fita para a mesa', tipo: 'outro', manual: true, brand: id('d101'), estado: 'fila', passos: ['Comprar', 'Deixar no estúdio'] }),
  mockTask({ id: tk(6), title: 'Teste: render da semana passada', brand: id('d101'), estado: 'feito', tentativa: 1, resultado: 'G:/Exports/Teste/semana.mp4', at: at('2026-12-07', '18:30') }),
]
let taskSeq = 20
MOCK_TASKS[6].shortlist = {
  tema: 'buffet e cozinha', totalConsultado: 3, falhas: 1,
  referencias: [1, 2].map((n) => ({
    id: `100000000000000000${n}`, url: `https://www.tiktok.com/@teste/video/100000000000000000${n}`,
    ideia: n === 1 ? 'O almoço começou' : 'A sobremesa chegou',
    adaptacao: 'Proposta: a equipe apresenta o buffet de um jeito divertido. Revisar a referência antes de gravar.',
    views: n === 1 ? 1200000 : 85000, likes: n === 1 ? 45000 : null, comments: 50, shares: 100,
    coletadoEm: at(T_DAY, '09:00'), publicadoEm: '20261120', decisao: 'pendente', decididoEm: null,
  })),
}
const taskCount = () => Object.fromEntries(['fila', 'rodando', 'precisa', 'feito', 'travou'].map((k) => [k, MOCK_TASKS.filter((t) => t.estado === k).length]))
export function buildAdminTarefas() {
  const rank = { precisa: 0, travou: 1, rodando: 2, fila: 3, feito: 4 }
  return { tasks: [...MOCK_TASKS].sort((a, b) => rank[a.estado] - rank[b.estado]), count: taskCount() }
}
export function buildAdminReview(body, { apply = false } = {}) {
  const bad = { status: 400, body: ERRORS[400] }
  if (typeof body?.id !== 'string' || !/^[0-9a-f]{16}$/.test(body.id) || !['pendente', 'aprovada', 'descartada'].includes(body.decisao)) return bad
  const task = MOCK_TASKS.find((task) => task.id === body.id)
  if (!task) return { status: 404, body: ERRORS[404] }
  if (!task.shortlist || task.estado !== 'feito') return { status: 409, body: { error: 'conflito', message: 'Relatório indisponível.' } }
  const copy = structuredClone(task)
  const reference = copy.shortlist.referencias.find((ref) => ref.id === body.referencia)
  if (!reference) return bad
  reference.decisao = body.decisao
  reference.decididoEm = body.decisao === 'pendente' ? null : at(T_DAY, '09:00')
  if (apply) MOCK_TASKS.splice(MOCK_TASKS.indexOf(task), 1, copy)
  return { status: 200, body: { result: 'ok', task: copy } }
}
/** POST tarefa: same checks as painel_task_clean. */
export function buildAdminTarefa(body, { apply = false } = {}) {
  const bad = { status: 400, body: ERRORS[400] }
  const okText = (v, max) => typeof v === 'string' && v.trim() && v.trim().length <= max
  const passos = body?.passos, material = body?.material ?? []
  if (!TASK_TIPOS.includes(body?.tipo) || !okText(body?.title, 120)) return bad
  if (!Array.isArray(passos) || !passos.length || passos.length > 20 || !passos.every((x) => okText(x, 200))) return bad
  if (!Array.isArray(material) || material.length > 10 || !material.every((x) => okText(x, 500))) return bad
  if (body.brand != null && !/^[0-9a-f]{32}$/.test(body.brand)) return bad
  const t = mockTask({ id: tk(taskSeq++), tipo: body.tipo, manual: body.manual === true, title: body.title.trim(), brand: body.brand ?? null, estado: 'fila', passos: passos.map((x) => x.trim()),
    material: material.map((x) => x.trim()), esperado: (body.esperado ?? '').trim(), criado: at(T_DAY, '09:00') })
  if (apply) MOCK_TASKS.push(t)
  return { status: 200, body: { result: 'ok', task: t } }
}
/** POST retomar: Travou / Precisa → fila, fresh attempts, from the last checkpoint. */
export function buildAdminRetomar(body, { apply = false } = {}) {
  if (typeof body?.id !== 'string' || !/^[0-9a-f]{16}$/.test(body.id)) return { status: 400, body: ERRORS[400] }
  const t = MOCK_TASKS.find((x) => x.id === body.id)
  if (!t) return { status: 404, body: ERRORS[404] }
  if (!['travou', 'precisa'].includes(t.estado)) return { status: 409, body: { error: 'conflito', message: 'Só dá para retomar uma tarefa que travou ou que precisa de você.' } }
  const n = { ...t, estado: 'fila', tentativa: 0, espera: null, log: [...t.log, { at: at(T_DAY, '09:00'), passo: t.passo, texto: `Retomada pelo Bruno: continua do passo ${t.passo + 1}.` }] }
  if (apply) MOCK_TASKS.splice(MOCK_TASKS.indexOf(t), 1, n)
  return { status: 200, body: { result: 'ok', task: n } }
}

// 6.5 the admin's calendar: same shape and rules as admin.php ?view=calendario (Monday 4 weeks back … 12 weeks ahead).
export const MOCK_BUSY = [{ start: '2026-12-17T10:00:00-03:00', end: '2026-12-17T11:30:00-03:00', title: 'Dentista' }]
const tsOf = (d) => new Date(d.length === 10 ? `${d}T00:00:00-03:00` : d).getTime()
export function buildAdminCalendario({ today = MOCK_TODAY, answers = DATAS_ANSWERS, metas = METAS, busy = MOCK_BUSY } = {}) {
  const t = new Date(`${today}T12:00:00-03:00`)
  const monday = addDays(today, -((t.getUTCDay() + 6) % 7))
  const from = addDays(monday, -28)
  const to = addDays(monday, 84)
  const inWin = (d) => d && d.slice(0, 10) >= from && d.slice(0, 10) < to
  const board = buildAdminBoard(today)
  const keys = new Set(board.brands.map((b) => b.key))
  const items = []
  const posts = POSTS.filter((p) => keys.has(p.client) && p.date)
  for (const p of posts.filter((p) => inWin(p.date))) items.push({ type: 'post', id: p.id, title: p.title, brands: [p.client], start: p.date, end: null, status: p.status ?? null, paused: PAUSED.has(p.id),
    platforms: p.platforms, approval: p.approval ?? null, hasCaption: Boolean(nn(p.caption)), stories: p.storiesTotal >= 1 ? { total: p.storiesTotal, posted: Math.min(p.storiesTotal, Math.max(0, p.storiesPosted ?? 0)) } : null })
  const recs = RECORDINGS.filter((r) => keys.has(r.client) && r.start)
  for (const r of recs.filter((r) => (r.end ?? r.start).slice(0, 10) >= from && r.start.slice(0, 10) < to)) items.push({ type: 'gravacao', id: r.id, title: r.title, brands: [r.client], start: r.start, end: r.end ?? null, status: r.status ?? null, paused: false })
  for (const d of DATAS_DRAFT.dates) {
    const a = answers.get(d.id)
    if (a?.decision === 'manter' && inWin(d.date)) items.push({ type: 'data', id: d.id, title: d.name, brands: a.brands, start: d.date, end: null, status: null, paused: false })
  }
  busy.forEach((e, i) => { if (inWin(e.start)) items.push({ type: 'agenda', id: `agenda-${i}`, title: e.title, brands: [], start: e.start, end: e.end, status: null, paused: false }) })
  items.sort((a, b) => cmp(a.start, b.start) || cmp(a.type, b.type))
  // clashes from today on: same brand < 1 h apart (both timed); recording × recording; recording × agenda
  const start0 = tsOf(today)
  const clash = new Set()
  const timed = posts.filter((p) => p.date.length > 10 && tsOf(p.date) >= start0).sort((a, b) => tsOf(a.date) - tsOf(b.date))
  for (let i = 1; i < timed.length; i++) for (let j = 0; j < i; j++) {
    if (timed[i].client === timed[j].client && tsOf(timed[i].date) - tsOf(timed[j].date) < 3600e3) { clash.add(timed[i].id); clash.add(timed[j].id) }
  }
  const span = (r) => { const a = tsOf(r.start); return [a, r.end ? tsOf(r.end.length === 10 ? addDays(r.end, 1) : r.end) : r.start.length === 10 ? a + 864e5 : a + 72e5] }
  const live = recs.filter((r) => span(r)[1] > start0)
  live.forEach((r, i) => {
    const [a1, b1] = span(r)
    live.slice(i + 1).forEach((q) => { const [a2, b2] = span(q); if (a1 < b2 && a2 < b1) { clash.add(r.id); clash.add(q.id) } })
    busy.forEach((e) => { if (a1 < tsOf(e.end) && tsOf(e.start) < b1) clash.add(r.id) })
  })
  return { today, from, to, items, clash: [...clash], metas: Object.fromEntries(metas), brands: board.brands }
}

// 6.11 Planejamento (PHP: lib/plano.php, table "plano"). `post` = already sent to Notion.
const PLANO_NOTION = { reel: ['Reel', 'IG Reel'], meme: ['Meme', 'IG Reel'], feed: ['Feed', 'IG Feed'] }
const pc = (n, o) => ({ id: `00000000000000a${n}`, brand: T, link: null, nota: null, material: null, origem: null, dia: null, hora: null, cliente: null, clienteTexto: null, clienteNota: null, gravacao: null, post: null, ...o, semana: o.semana ?? mondayOf(o.dia) })
export const PLANO = [
  pc(1, { formato: 'reel', ideia: 'Bastidores da coleção de verão', dia: '2027-01-06', hora: '18:00', material: true, nota: 'Abrir com a costura em câmera lenta.' }),
  pc(2, { formato: 'meme', ideia: 'Quando o cliente pede só mais uma foto', semana: '2027-01-04', material: false, link: 'https://www.tiktok.com/@teste/video/2000000031', nota: 'Fazer no balcão, com a cliente de costas.', gravacao: id('c101') }),
  pc(3, { formato: 'feed', ideia: 'Três looks para voltar das férias', dia: '2027-01-19', hora: '12:00' }),
  pc(4, { formato: 'reel', ideia: 'Um dia com a costureira', semana: '2027-01-18', nota: 'Pedir para a costureira levar o avental azul.', cliente: 'enviada', gravacao: id('c101'),
    clienteTexto: 'A gente acompanha a costureira do primeiro corte até a peça pronta. Fica bom para vocês?' }),
  // 6.9.2.10 already a post in Notion, linked there to the recording: its reference comes from this row
  pc(5, { formato: 'reel', ideia: 'Teste: em produção', dia: '2026-12-10', hora: '18:00', link: 'https://www.tiktok.com/@teste/video/2000000032', nota: 'Começar pelo espelho.', origem: 'link:00000000000000f2', post: id('a101') }),
]
// 6.9.2 saved links and profiles, 6.11 questions about the recording's date (their answers: scripts/combinar-data.mjs)
export const GUARDADOS = [
  { id: '00000000000000f1', brand: T, link: 'https://www.instagram.com/reel/EXEMPLO-REF', rede: 'instagram', nota: 'O corte no espelho, com as nossas peças.', at: '2026-12-06T21:14:00-03:00', usada: false },
  { id: '00000000000000f2', brand: T, link: 'https://www.tiktok.com/@teste/video/1', rede: 'tiktok', nota: null, at: '2026-12-02T18:00:00-03:00', usada: true },
]
export const PERFIS = [
  { id: '00000000000000f5', brand: T, rede: 'youtube', nome: '@testecanal', link: 'https://www.youtube.com/@testecanal', ativo: true, lido: '2026-12-08T07:10:00-03:00', videos: 24, erro: null },
  { id: '00000000000000f6', brand: T, rede: 'tiktok', nome: 'teste.moda', link: 'https://www.tiktok.com/@teste.moda', ativo: false, lido: '2026-12-05T07:10:00-03:00', videos: 12, erro: null },
  { id: '00000000000000f7', brand: T, rede: 'instagram', nome: 'teste_loja', link: 'https://www.instagram.com/teste_loja/', ativo: true, lido: null, videos: null, erro: 'O Instagram não respondeu sem login.' },
]
export const ENQUETES = [
  { id: '00000000000000f9', brand: T, titulo: 'Gravação de janeiro', minutos: 120, endereco: 'Rua Exemplo, 123', opcoes: ['2026-12-21T09:00:00-03:00', '2026-12-22T14:00:00-03:00', '2026-12-23T10:30:00-03:00'],
    estado: 'aberta', escolha: null, comentario: null, at: '2026-12-08T09:00:00-03:00' },
]
const planoWeeks = (mes) => { const out = []; for (let d = `${mes}-01`; d.startsWith(mes); d = addDays(d, 1)) if (parseDay(d).getUTCDay() === 4) out.push(addDays(d, -3)); return out }
export const planoFormat = (p) => (p.format && p.format !== 'Story' ? p.format.toLowerCase() : /\bmeme\b/i.test(p.title) ? 'meme'
  : p.platforms.includes('IG Reel') || p.platforms.includes('TikTok') ? 'reel' : p.platforms.includes('IG Feed') ? 'feed'
    : p.storiesTotal != null || p.platforms.join() === 'IG Story' ? undefined : null)
export const planoWhen = (r) => (r.dia ? (r.hora ? `${r.dia}T${r.hora}:00-03:00` : r.dia) : null)
export const recAhead = (r) => Boolean(r.start) && r.status !== 'Cancelada' && (r.end ?? r.start).slice(0, 10) >= MOCK_TODAY
export const planoPublic = ({ post: _post, ...r }) => r // eslint-disable-line no-unused-vars
export function buildAdminPlanejamento({ mes = null, today = MOCK_TODAY, plano = PLANO, answers = DATAS_ANSWERS } = {}) {
  mes ??= `${addDays(`${today.slice(0, 7)}-28`, 5).slice(0, 7)}`
  if (!/^20\d\d-(0[1-9]|1[0-2])$/.test(mes)) return { status: 400, body: ERRORS[400] }
  const weeks = planoWeeks(mes)
  const from = weeks[0]
  const to = addDays(weeks.at(-1), 7)
  const inWin = (d) => d && d.slice(0, 10) >= from && d.slice(0, 10) < to
  const brands = datasBrands()
  const keys = new Set(brands.map((b) => b.key))
  const drafts = plano.filter((r) => !r.post)
  const used = plano.filter((r) => r.origem).map((r) => `${r.brand}|${r.origem}`)
  const dates = DATAS_DRAFT.dates.filter((d) => inWin(d.date))
  const ideas = [
    ...GUARDADOS.filter((g) => !g.usada).map((g) => ({ brand: g.brand, origem: `link:${g.id}`, titulo: g.nota ?? 'Referência', nota: null, link: g.link })),
    ...PAUTAS.filter((p) => p.voto === true).map((p) => ({ brand: p.brand, origem: `pauta:${p.id}`, titulo: p.titulo, nota: pautaNota(p), link: p.fontes.find((f) => f.link)?.link ?? null })),
    ...MEMES.filter((m) => m.voto === true).map((m) => ({ brand: m.brand, origem: `ideia:${m.id}`, titulo: m.gancho, nota: memeNota(m), link: m.refs[0].link })),
    ...SUGGESTIONS.filter((s) => keys.has(s.client) && !s.post && ['Recebida', 'Em análise', 'Vai virar post'].includes(s.status))
      .map((s) => ({ brand: s.client, origem: `cliente:${s.id}`, titulo: s.title, nota: s.note, link: s.link })),
    ...MOCK_TASKS.filter((t) => t.estado === 'feito' && t.shortlist).flatMap((t) => t.shortlist.referencias.filter((r) => r.decisao === 'aprovada')
      .map((r) => ({ brand: t.brand, origem: `meme:${r.id}`, titulo: r.ideia, nota: r.adaptacao, link: r.url }))),
  ].filter((i) => !used.some((u) => (i.brand === null ? u.endsWith(`|${i.origem}`) : u === `${i.brand}|${i.origem}`)))
  const timed = [...POSTS.filter((p) => keys.has(p.client)).map((p) => ({ id: p.id, brand: p.client, at: p.date })), ...drafts.map((r) => ({ id: r.id, brand: r.brand, at: planoWhen(r) }))]
    .filter((x) => x.at?.length > 10 && x.at.slice(0, 10) >= today)
  const clash = new Set()
  timed.forEach((a, i) => timed.slice(i + 1).forEach((b) => { if (a.brand === b.brand && Math.abs(tsOf(a.at) - tsOf(b.at)) < 3600e3) { clash.add(a.id); clash.add(b.id) } }))
  return { status: 200, body: {
    mes, today, weeks, brands,
    pieces: drafts.filter((r) => weeks.includes(r.semana)).sort((a, b) => cmp(`${a.semana}${a.dia ?? ''}`, `${b.semana}${b.dia ?? ''}`)).map(planoPublic),
    posts: POSTS.filter((p) => keys.has(p.client) && inWin(p.date) && planoFormat(p) !== undefined).sort((a, b) => cmp(a.date, b.date))
      .map((p) => ({ id: p.id, brand: p.client, semana: mondayOf(p.date.slice(0, 10)), formato: planoFormat(p), title: p.title, start: p.date, status: p.status ?? null, foto: postFoto(p) })),
    recordings: RECORDINGS.filter((r) => keys.has(r.client) && r.start && (r.end ?? r.start).slice(0, 10) >= from && r.start.slice(0, 10) < to)
      .map((r) => ({ id: r.id, brand: r.client, title: r.title, start: r.start, status: r.status ?? null })),
    gravacoes: RECORDINGS.filter((r) => keys.has(r.client) && recAhead(r)).sort((a, b) => cmp(a.start, b.start)).map((r) => ({ id: r.id, brand: r.client, title: r.title, start: r.start })),
    dates: dates.filter((d) => answers.get(d.id)?.decision === 'manter').map((d) => ({ id: d.id, date: d.date, name: d.name, idea: d.idea ?? '', brands: answers.get(d.id).brands })),
    datesOpen: dates.filter((d) => !answers.get(d.id)).length,
    ideas, used,
    best: [{ brand: T, id: '18000000000000001', title: 'Teste: prova de roupa', tipo: 'reel', views: 12400, acima: 2.4, link: 'https://www.instagram.com/p/EXEMPLO-TOPO/' },
      { brand: T, id: '18000000000000002', title: 'Teste: vitrine nova', tipo: 'carrossel', views: 5100, acima: 1, link: null }],
    clash: [...clash], atualizando: false,
    guardados: GUARDADOS.map((g) => ({ ...g, usada: g.usada || used.includes(`${g.brand}|link:${g.id}`) })), perfis: [...PERFIS], enquetes: ENQUETES.filter((e) => ['aberta', 'respondida'].includes(e.estado)),
  } }
}
// 6.9.2 Memes (PHP: lib/memes.php). In the mock server each GET moves an open search one step on.
const MEME_BUSCADORES = [['yt-dlp', 'YouTube', 'Procura vídeos pelo tema', null], ['tiktok-pagina', 'TikTok', 'Vê os criadores que você gosta', null],
  ['instaloader', 'Instaloader', 'Instagram', 'O Instagram não responde sem login'], ['openoutlier', 'OpenOutlier', 'Vê os perfis do YouTube da marca', null], ['outlyr', 'Outlyr', 'YouTube', 'Falta a chave gratuita do YouTube']]
  .map(([id, nome, sobre, motivo]) => ({ id, nome, sobre, motivo }))
const MEME_ORDENS = [['equilibrado', 'Equilibrado', 'Seu gosto, a piada e os números'], ['mesma-regua', 'Acima do normal', 'Quanto passou do normal do perfil'],
  ['top-recentes', 'Só recentes', 'Últimos 15 dias, os mais vistos']].map(([id, nome, sobre]) => ({ id, nome, sobre }))
const memePlacar = () => MEME_BUSCADORES.map(({ id, nome }) => { const v = MEMES.filter((m) => m.voto !== null && m.buscador === id); return { id, nome, gostou: v.filter((m) => m.voto).length, total: v.length } }).filter((x) => x.total)
const MEME_PASSOS = ['Procurar vídeos', 'Ouvir e entender as piadas', 'Escrever ideias novas']
const mm = (n, o) => ({ id: `00000000000000d${n}`, brand: T, tipo: 'atendimento', falas: ['Cliente: Tem em outra cor?', 'Atendente olha para a peça, muito séria.', 'Cliente: Qualquer cor.'],
  virada: 'Atendente apaga a luz: Agora é preto.', segundos: 14, precisa: 'balcão, uma peça, 2 pessoas', buscador: 'yt-dlp', voto: null, motivo: null,
  refs: [{ link: `https://www.tiktok.com/@teste/video/100000${n}`, views: 230000, porque: ['3,1x o normal do perfil', '2,0% enviaram'] }], ...o })
export const MEMES = [
  mm(1, { gancho: 'Cliente: "Tem em outra cor?"' }),
  mm(2, { gancho: 'Quando o patrão pede para sorrir mais', tipo: 'trabalho', buscador: 'tiktok-pagina', refs: [{ link: 'https://www.tiktok.com/@teste/video/1000002', views: 230000, porque: [] }, { link: 'https://www.youtube.com/shorts/EXEMPLO0002', views: null, porque: [] }] }),
  mm(3, { capa: false, gancho: 'Quatro amigas. Uma última peça no tamanho certo.', tipo: 'discurso', refs: [{ link: 'https://www.youtube.com/shorts/EXEMPLO0001', views: null, porque: [] }] }),
]
export const MEME_BUSCAS = []
const memeNota = (m) => [...m.falas, `Virada: ${m.virada}`, `${m.segundos} s. Precisa: ${m.precisa}`].join('\n')
const memePublic = (m) => ({ id: m.id, tipo: m.tipo, gancho: m.gancho, falas: m.falas, virada: m.virada, segundos: m.segundos, precisa: m.precisa, nota: memeNota(m), refs: m.refs,
  voto: m.voto, motivo: m.motivo, buscador: m.voto === null ? null : m.buscador, usada: PLANO.some((r) => r.brand === m.brand && r.origem === `ideia:${m.id}`), capa: m.capa ?? true })
export function buildAdminMemes({ brand, apply = false, pcLigado = true }) {
  if (!/^[0-9a-f]{32}$/.test(brand ?? '')) return { status: 400, body: ERRORS[400] }
  if (!datasBrands().some((b) => b.key === brand)) return { status: 404, body: ERRORS[404] }
  const t = MEME_BUSCAS.filter((x) => x.brand === brand).at(-1)
  const busca = t ? { id: t.id, estado: t.estado, tema: t.material[0], passo: t.passo, passos: MEME_PASSOS, erro: t.erro, resultado: t.resultado, at: t.at } : null
  const body = { brand, ideias: MEMES.filter((m) => m.brand === brand).map(memePublic), buscadores: MEME_BUSCADORES, ordens: MEME_ORDENS, placar: memePlacar(), pcLigado, busca }
  if (apply && pcLigado && t && t.estado !== 'feito') {
    if (t.estado === 'fila') t.estado = 'rodando'
    else if (t.passo < 2) t.passo++
    else { Object.assign(t, { estado: 'feito', passo: 3, resultado: '1 ideia nova em Planejamento.' }); MEMES.unshift(mm(3 + MEME_BUSCAS.length, { brand, gancho: `Ideia nova: ${t.material[0]}`.slice(0, 80), tipo: 'virada' })) }
  }
  return { status: 200, body }
}
export function buildAdminMemesBuscar(body, { apply = false } = {}) {
  if (!datasBrands().some((b) => b.key === body?.brand)) return { status: 404, body: ERRORS[404] }
  const list = body.buscadores
  if (!Array.isArray(list) || !list.length || list.some((x) => !MEME_BUSCADORES.some((b) => b.id === x && !b.motivo))) return { status: 400, body: ERRORS[400] }
  const ordem = body.ordem ?? 'equilibrado'
  if (!MEME_ORDENS.some((o) => o.id === ordem)) return { status: 400, body: ERRORS[400] }
  const tema = String(body.tema ?? '').trim()
  if (tema.length < 3 || tema.length > 80) return { status: 422, body: { ...ERRORS[422], field: 'text' } }
  const waiting = MEME_BUSCAS.find((x) => x.brand === body.brand && ['fila', 'rodando'].includes(x.estado))
  if (waiting) return { status: 200, body: { result: 'ok', task: waiting } }
  const t = mockTask({ id: tk(taskSeq++), tipo: 'memes', title: `Buscar memes: ${tema}`, brand: body.brand, estado: 'fila', passos: MEME_PASSOS, material: [tema, ...list, ...(ordem === 'equilibrado' ? [] : [`ordem:${ordem}`])],
    esperado: 'Ideias em Planejamento → Memes.', criado: at(T_DAY, '09:00') })
  if (apply) MEME_BUSCAS.push(t)
  return { status: 200, body: { result: 'ok', task: t } }
}
export function buildAdminMemeVoto(body, { apply = false } = {}) {
  if (!/^[0-9a-f]{16}$/.test(body?.id ?? '') || ![true, false, null].includes(body.voto)) return { status: 400, body: ERRORS[400] }
  const m = MEMES.find((x) => x.id === body.id)
  if (!m) return { status: 404, body: ERRORS[404] }
  const next = { ...m, voto: body.voto, motivo: body.voto === null ? null : body.motivo || null }
  if (apply) Object.assign(m, next)
  return { status: 200, body: { result: 'ok', item: memePublic(next) } }
}

// 6.9.6 Pesquisa da semana (PHP: lib/pesquisa.php). Same mock rule as the memes: each GET moves an open search one step on.
const PESQUISA_PASSOS = ['Ouvir perguntas e dores', 'Ver o que as pessoas digitam', 'Achar vídeos acima do normal', 'Escrever 5 pautas']
const F_PERG = { tipo: 'pergunta', texto: 'Essa peça encolhe quando lava?', numero: '4 comentários parecidos · 312 curtidas', link: 'https://www.youtube.com/watch?v=EXEMPLO0001' }
const F_BUSCA = { tipo: 'busca', texto: 'como saber meu tamanho de calça', numero: null, link: null }
const F_CASA = { tipo: 'casa', texto: 'Teste: a camisa nova, lavada dez vezes', numero: 'publicado em 02/12', link: null }
const F_VIDEO = { tipo: 'video', texto: 'Teste: três jeitos de usar a mesma camisa', numero: '184.000 views · 6,2x os inscritos', link: 'https://www.youtube.com/shorts/EXEMPLO0002' }
const pt = (n, o) => ({ id: `00000000000000e${n}`, brand: T, formato: 'reel', porque: 'Muita gente deixa de comprar porque tem medo de a peça encolher.', gancho: 'Sua roupa nova encolheu na primeira lavagem?',
  roteiro: ['Mostra a etiqueta de perto.', 'Lava a peça e mede antes e depois.', 'Veste e mostra o resultado.'], chamada: 'Qual peça a gente testa agora?', fontes: [F_PERG, F_BUSCA], voto: null, motivo: null, at: at(T_DAY, '03:10'), ...o })
export const PAUTAS = [
  pt(1, { titulo: 'Encolhe ou não encolhe? O teste da lavagem', fontes: [F_CASA, F_PERG, F_BUSCA] }),
  pt(2, { titulo: 'Como descobrir o seu tamanho sem provar', formato: 'feed', gancho: 'Compra online e erra o tamanho?', fontes: [F_BUSCA] }),
  pt(3, { titulo: 'Uma camisa, três combinações', gancho: 'Você só usa essa camisa de um jeito?', fontes: [F_VIDEO, F_PERG] }),
  pt(9, { titulo: 'Teste: pauta de uma pesquisa antiga', at: at('2026-12-01', '03:10') }),
]
export const PESQUISAS = []
const PESQUISA_TEMAS = new Map([[T, { tema: 'loja de roupa', semanal: true }]])
const pautaNota = (p) => [`Gancho: ${p.gancho}`, ...p.roteiro, `Chamada: ${p.chamada}`].join('\n')
const pautaPublic = ({ brand, ...p }) => ({ ...p, nota: pautaNota(p), usada: PLANO.some((r) => r.brand === brand && r.origem === `pauta:${p.id}`) })
export function buildAdminPesquisa({ brand, apply = false, pcLigado = true }) {
  if (!/^[0-9a-f]{32}$/.test(brand ?? '')) return { status: 400, body: ERRORS[400] }
  if (!datasBrands().some((b) => b.key === brand)) return { status: 404, body: ERRORS[404] }
  const t = PESQUISAS.filter((x) => x.brand === brand).at(-1)
  const theme = PESQUISA_TEMAS.get(brand)
  const pautas = PAUTAS.filter((p) => p.brand === brand).map(pautaPublic)
  const body = { brand, pautas, tema: theme?.tema ?? null, semanal: theme?.semanal ?? false, pcLigado,
    relatorio: pautas.length ? { tema: theme?.tema ?? 'loja', achados: [F_PERG, F_BUSCA, F_VIDEO], avisos: ['O Reddit não respondeu.'], at: at(T_DAY, '03:10') } : null,
    busca: t ? { id: t.id, estado: t.estado, tema: t.material[0], passo: t.passo, passos: PESQUISA_PASSOS, erro: t.erro, resultado: t.resultado, at: t.at } : null }
  if (apply && pcLigado && t && t.estado !== 'feito') {
    if (t.estado === 'fila') t.estado = 'rodando'
    else if (t.passo < 3) t.passo++
    else { Object.assign(t, { estado: 'feito', passo: 4, resultado: '1 pauta nova em Planejamento.' }); PAUTAS.unshift(pt(3 + PESQUISAS.length, { brand, titulo: `Pauta nova: ${t.material[0]}` })) }
  }
  return { status: 200, body }
}
export function buildAdminPesquisaBuscar(body, { apply = false } = {}) {
  if (!datasBrands().some((b) => b.key === body?.brand)) return { status: 404, body: ERRORS[404] }
  if (typeof body.semanal !== 'boolean') return { status: 400, body: ERRORS[400] }
  const tema = String(body.tema ?? '').trim()
  if (tema.length < 3 || tema.length > 80) return { status: 422, body: { ...ERRORS[422], field: 'text' } }
  if (apply) PESQUISA_TEMAS.set(body.brand, { tema, semanal: body.semanal })
  const waiting = PESQUISAS.find((x) => x.brand === body.brand && ['fila', 'rodando'].includes(x.estado))
  if (waiting) return { status: 200, body: { result: 'ok', task: waiting } }
  const t = mockTask({ id: tk(taskSeq++), tipo: 'pesquisa', title: `Pesquisa: ${tema}`, brand: body.brand, estado: 'fila', passos: PESQUISA_PASSOS, material: [tema], esperado: 'Pautas em Planejamento → Pesquisa.', criado: at(T_DAY, '09:00') })
  if (apply) PESQUISAS.push(t)
  return { status: 200, body: { result: 'ok', task: t } }
}
export function buildAdminPesquisaSemanal(body, { apply = false } = {}) {
  const theme = PESQUISA_TEMAS.get(body?.brand)
  if (!theme) return { status: 404, body: ERRORS[404] }
  if (typeof body.semanal !== 'boolean') return { status: 400, body: ERRORS[400] }
  if (apply) theme.semanal = body.semanal
  return { status: 200, body: { result: 'ok', semanal: body.semanal } }
}
export function buildAdminPautaVoto(body, { apply = false } = {}) {
  if (!/^[0-9a-f]{16}$/.test(body?.id ?? '') || ![true, false, null].includes(body.voto)) return { status: 400, body: ERRORS[400] }
  const p = PAUTAS.find((x) => x.id === body.id)
  if (!p) return { status: 404, body: ERRORS[404] }
  const next = { ...p, voto: body.voto, motivo: body.voto === null ? null : body.motivo || null }
  if (apply) Object.assign(p, next)
  return { status: 200, body: { result: 'ok', item: pautaPublic(next) } }
}

// 6.9.7 the Fluxograma page (PHP: lib/fluxos.php). off = nothing connected yet
export function buildAdminFluxos({ off = false } = {}) {
  const task = (tipo, title, estado, passo, passos, erro = null) => ({ id: tk(tipo === 'memes' ? 31 : 32), title, estado, passo, passos, erro, at: at(T_DAY, '09:58') })
  const now = at(T_DAY, '10:00')
  if (off) return { cron: { at: now, ok: true }, pc: { at: at('2026-12-07', '22:00'), ok: false }, n8n: { at: null, ok: false, chave: false, acoes: [] }, tarefas: { memes: null, pesquisa: task('pesquisa', 'Pesquisa: loja de roupa', 'travou', 1, PESQUISA_PASSOS, 'O Google não respondeu.'), n8n: null },
    esperando: { memes: 0, pautas: 0 }, faltando: [{ id: 'n8n', texto: 'Ligar o n8n: falta a chave de integração.' }, { id: 'email', texto: 'Alertas por e-mail: falta a caixa de e-mail.' }] }
  return { cron: { at: now, ok: true }, pc: { at: now, ok: true }, n8n: { at: at(T_DAY, '09:59'), ok: true, chave: true, acoes: [{ acao: 'eventos', at: at(T_DAY, '09:59') }, { acao: 'saude', at: at(T_DAY, '09:45') }] },
    tarefas: { memes: task('memes', 'Buscar memes: loja de roupa', 'feito', 3, MEME_PASSOS), pesquisa: task('pesquisa', 'Pesquisa: loja de roupa', 'rodando', 2, PESQUISA_PASSOS), n8n: null },
    esperando: { memes: 3, pautas: 3 }, faltando: [{ id: 'email', texto: 'Alertas por e-mail: falta a caixa de e-mail.' }] }
}

// 6.9.9 Meus fluxos (PHP: lib/receitas.php)
const RECEITA_SEM_TEXTO = ['se_pc', 'se_livre', 'se_falta', 'plano', 'resumo']
const RECEITA_DIZ = { se_pc: 'Computador ligado.', se_livre: 'Nenhuma ideia esperando.', se_falta: 'Faltam 2 peças na próxima semana.', memes: 'Busca de memes na fila.', pesquisa: 'Pesquisa na fila.',
  plano: '1 rascunho na próxima semana.', tarefa: 'Tarefa criada.', avisar: 'Aviso enviado.', resumo: 'Aviso enviado.' }
export const RECEITAS = [
  { id: '00000000000000f1', brand: T, nome: 'Memes da semana', ligado: true, quando: { tipo: 'hora', dias: [1], hora: '08:00' },
    passos: [{ peca: 'se_pc', texto: null }, { peca: 'se_livre', texto: null }, { peca: 'memes', texto: 'loja de roupa' }, { peca: 'avisar', texto: 'Pedi memes novos.' }], proxima: at('2026-12-14', '08:00'),
    vezes: [{ at: at('2026-12-07', '08:00'), mao: false, estado: 'parou', passos: [{ peca: 'se_pc', ok: true, texto: 'Computador ligado.' }, { peca: 'se_livre', ok: false, texto: '3 ideias esperam você.' }] }] },
  { id: '00000000000000f2', brand: T, nome: 'Aprovou, eu preparo', ligado: false, quando: { tipo: 'aprovar', dias: [], hora: null }, passos: [{ peca: 'tarefa', texto: 'Conferir capa e legenda' }], proxima: null, vezes: [] },
]
export const buildAdminReceitas = ({ vazio = false } = {}) => ({ receitas: vazio ? [] : structuredClone(RECEITAS), marcas: datasBrands(), celular: true })
export function buildAdminReceita(body, { apply = false } = {}) {
  if (!/^[0-9a-f]{16}$/.test(body?.id ?? '')) return { status: 400, body: ERRORS[400] }
  const i = RECEITAS.findIndex((r) => r.id === body.id)
  if (body.action === 'receita_apagar') {
    if (apply && i >= 0) RECEITAS.splice(i, 1)
    return { status: 200, body: { result: 'ok', id: body.id } }
  }
  if (body.action !== 'receita' && i < 0) return { status: 404, body: ERRORS[404] }
  let r = structuredClone(RECEITAS[i] ?? { id: body.id, vezes: [] })
  if (body.action === 'receita') {
    if (!datasBrands().some((b) => b.key === body.brand)) return { status: 404, body: ERRORS[404] }
    if (body.passos.some((p) => !RECEITA_SEM_TEXTO.includes(p.peca) && String(p.texto ?? '').trim().length < 3)) return { status: 422, body: { ...ERRORS[422], field: 'text' } }
    r = { id: r.id, brand: body.brand, nome: body.nome.trim(), ligado: body.ligado, quando: body.quando, passos: body.passos, proxima: null, vezes: r.vezes }
  }
  if (body.action === 'receita_ligar') r.ligado = body.on
  if (body.action === 'receita_rodar') r.vezes = [{ at: at(T_DAY, '10:05'), mao: true, estado: 'feito', passos: r.passos.map((p) => ({ peca: p.peca, ok: true, texto: RECEITA_DIZ[p.peca] })) }, ...r.vezes].slice(0, 3)
  r.proxima = r.ligado && r.quando.tipo === 'hora' ? at('2026-12-14', r.quando.hora) : null
  if (apply) RECEITAS.splice(i < 0 ? RECEITAS.length : i, 1, r)
  return { status: 200, body: { result: 'ok', item: r } }
}

/** POST admin.php {action:"plano" | "plano_apagar" | "plano_enviar"}. apply: change the fake plan (mock server). */
export function buildAdminPlano(body, { apply = false, today = MOCK_TODAY, plano = PLANO } = {}) {
  const e422 = (field) => ({ status: 422, body: { ...ERRORS[422], field } })
  const ID = /^[0-9a-f]{16}$/
  if (body?.action === 'plano_enviar') {
    if (!Array.isArray(body.ids) || !body.ids.length || body.ids.length > 10 || body.ids.some((i) => !ID.test(i))) return { status: 400, body: ERRORS[400] }
    let enviadas = 0
    let puladas = 0
    for (const i of new Set(body.ids)) {
      const r = plano.find((x) => x.id === i)
      if (!r || r.post || !r.dia || r.dia < today) { puladas++; continue }
      enviadas++
      if (!apply) continue
      r.post = i.padStart(32, '9')
      POSTS.push({ id: r.post, client: r.brand, title: r.ideia, date: planoWhen(r), status: 'Planejado', format: PLANO_NOTION[r.formato][0], platforms: [PLANO_NOTION[r.formato][1]],
        caption: null, hashtags: null, driveUrl: null, publishedUrl: null, recording: r.gravacao })
    }
    return { status: 200, body: { result: 'ok', enviadas, falhas: 0, puladas } }
  }
  if (typeof body?.id !== 'string' || !ID.test(body.id)) return { status: 400, body: ERRORS[400] }
  const at = plano.findIndex((r) => r.id === body.id)
  if (plano[at]?.post) return { status: 409, body: { error: 'conflito', message: 'Esta peça já foi para o Notion. Atualize a página.' } }
  if (body.action === 'plano_apagar') {
    if (apply && at >= 0) plano.splice(at, 1)
    return { status: 200, body: { result: 'ok', id: body.id } }
  }
  if (!PLANO_NOTION[body.formato]) return { status: 400, body: ERRORS[400] }
  if (!datasBrands().some((b) => b.key === body.brand)) return { status: 404, body: ERRORS[404] }
  const ideia = String(body.ideia ?? '').trim()
  if (!ideia || ideia.length > 120 || String(body.nota ?? '').length > 500) return e422('text')
  if (body.link && !/^https?:\/\/([\w-]+\.)*(instagram|tiktok|youtube|pinterest|drive\.google)\.com\//.test(body.link)) return e422('link')
  if (body.dia && body.dia < today) return e422('date')
  if (body.hora && !body.dia) return e422('time')
  if (body.gravacao && body.gravacao !== plano[at]?.gravacao && !RECORDINGS.some((r) => r.id === body.gravacao && r.client === body.brand && recAhead(r))) return { status: 404, body: ERRORS[404] }
  const item = { id: body.id, brand: body.brand, semana: body.dia ? mondayOf(body.dia) : body.semana, formato: body.formato, ideia, dia: body.dia || null, hora: body.hora || null,
    link: body.link || null, nota: body.nota || null, material: body.material ?? null, origem: body.origem ?? null, cliente: null, clienteTexto: null, clienteNota: null, gravacao: ('gravacao' in body ? body.gravacao : plano[at]?.gravacao) ?? null }
  if (plano[at]?.ideia === ideia && plano[at].brand === body.brand) for (const k of ['cliente', 'clienteTexto', 'clienteNota']) item[k] = plano[at][k]
  if (apply) { if (at >= 0) plano[at] = { ...item, post: null }; else plano.push({ ...item, post: null }) }
  return { status: 200, body: { result: 'ok', item } }
}

/** POST admin.php {action:"status", id, status}. apply: change the fake data (mock server); fixtures use copies. */
export function buildAdminStatus(body, { apply = false } = {}) {
  if (typeof body?.id !== 'string' || !/^[0-9a-f]{32}$/.test(body.id) || !ADMIN_STATUSES.includes(body.status)) return { status: 400, body: ERRORS[400] }
  const p = POSTS.find((x) => x.id === body.id)
  if (!p) return { status: 404, body: ERRORS[404] }
  if (apply) p.status = body.status
  return { status: 200, body: { result: 'ok', message: `Status: ${body.status}. O Notion já está atualizado.`, item: { id: p.id, status: body.status, approved: postApproved({ ...p, status: body.status }) } } }
}

// ── 6.3 admin Hoje + Precisa de você (admin.php ?view=hoje). Same rules as admin_hoje() in public/api/admin.php.
// today = 2026-12-10 (the heavy day: posts of 3 brands) so the preview's Hoje is full. full = ALSO one row of every kind
// (atrasado, bloqueado, conflito, travou) + every Saúde check red: the mock serves it so Bruno sees every row type.
const ADMIN_KPIS = ['Para aprovar', 'Em produção', 'Agendado', 'Atrasado']
const SAUDE_OK = [
  { key: 'cron', state: 'ok', detail: 'Último cron agora há pouco.' },
  { key: 'pc', state: 'desligado', detail: 'Ainda não instalado (etapa 6.7).' },
  { key: 'tarefas', state: 'desligado', detail: 'A fila de tarefas chega na etapa 6.6.' },
  { key: 'notion', state: 'ok', detail: 'Nenhuma falha hoje.' },
  { key: 'instagram', state: 'desligado', detail: 'Ainda não ligado (etapa 6.8).' },
]
const SAUDE_RED = [
  { key: 'cron', state: 'vermelho', detail: 'Último cron há 25 min.' },
  { key: 'pc', state: 'vermelho', detail: 'O computador não dá sinal há 1 h.' },
  { key: 'tarefas', state: 'vermelho', detail: '2 esperando · 1 rodando · 2 travou.' },
  { key: 'notion', state: 'vermelho', detail: '3 falhas hoje.' },
  { key: 'instagram', state: 'vermelho', detail: 'O Instagram recusou o acesso de 1 conta. Gere um token novo.' },
]
const SAUDE_LABEL = { cron: 'Cron', pc: 'Computador', tarefas: 'Tarefas', notion: 'Notion', instagram: 'Instagram' }
const notionUrl = (i) => `https://www.notion.so/${i}`

/** Same rules as admin_priority() in public/api/admin.php. */
function adminPriority(kind, when, now) {
  if (['saude', 'travou', 'bloqueado', 'stories'].includes(kind)) return 'urgente'
  if (kind === 'atrasado' || when === null) return 'hoje'
  const t = new Date(when.length === 10 ? `${when}T00:00:00-03:00` : when)
  const h = (t - now) / 3600e3
  if (h <= 48) return 'urgente'
  if (['pedido', 'enquete'].includes(kind) || h <= 7 * 24) return 'hoje'
  return 'depois'
}

export function buildAdminHoje({ today = '2026-12-10', full = false } = {}) {
  const board = buildAdminBoard(today)
  const all = board.columns.flatMap((c) => c.items)
  const brandKeys = new Set(board.brands.map((b) => b.key))
  const posts = all.filter((p) => p.start && p.start.slice(0, 10) === today).sort((a, b) => cmp(a.start, b.start))
  const recordings = RECORDINGS.filter((r) => brandKeys.has(r.client) && r.start && r.start.slice(0, 10) <= today && today <= (r.end ?? r.start).slice(0, 10))
    .map((r) => ({ id: r.id, title: r.title, brand: r.client, start: r.start, end: r.end ?? null, status: r.status }))
  const saude = full ? SAUDE_RED : SAUDE_OK
  const needs = []
  const now = new Date(`${today}T10:00:00-03:00`)
  const need = (kind, key, title, detail, brand = null, url = null, to = null, when = null) =>
    needs.push({ kind, key, title, detail, brand, notionUrl: url, to, when, priority: adminPriority(kind, when, now) })
  for (const c of saude) if (c.state === 'vermelho' && c.key !== 'tarefas') need('saude', c.key, SAUDE_LABEL[c.key], c.detail)
  if (full) {
    for (const t of MOCK_TASKS.filter((x) => ['travou', 'precisa'].includes(x.estado))) need('travou', `${t.estado}:${t.id}`, t.title, t.estado === 'travou' ? `Parou: ${t.erro}` : `Pergunta: ${t.erro}`)
    need('conflito', `conflito:${id('c101')}:${id('c102')}`, 'Teste: gravação da semana × Teste: virada', 'Duas gravações ao mesmo tempo · 09/12 14:00', CLIENTS[0].id, notionUrl(id('c101')), null, '2026-12-09T14:00:00-03:00')
    // 6.5 conflicts: two posts of one brand < 1 h apart, a recording × Bruno's agenda, weekly targets short / over
    need('conflito', `conflito:${id('e111')}:${id('e112')}`, 'Teste: post do dia × Teste: stories', 'Dois posts de Teste quase no mesmo horário · 11/12 12:30', CLIENTS[0].id, notionUrl(id('e111')), null, '2026-12-11T12:30:00-03:00')
    need('conflito', `agenda:${id('c103')}:a1b2c3d4`, 'Teste Café: gravação × Dentista', 'Choca com a sua agenda · 14/12 09:00', id('d104'), notionUrl(id('c103')), null, '2026-12-14T09:00:00-03:00')
    need('cota', `cota:${CLIENTS[0].id}:2026-12-07`, 'Teste · semana de 07/12', '2 de 3 posts · faltam 1', CLIENTS[0].id, null, `/admin/planejamento?marca=${CLIENTS[0].id}&mes=2026-12&semana=2026-12-07`, '2026-12-07')
    need('cota', `cota:${id('d104')}:2026-12-21`, 'Teste Café · semana de 21/12', '4 de 2 posts · 2 a mais', id('d104'), null, `/admin/planejamento?marca=${id('d104')}&mes=2026-12&semana=2026-12-21`, '2026-12-21')
    need('stories', `stories:${CLIENTS[0].id}:2026-12-10`, 'Stories de hoje', '1 no ar, faltam 2: Prato do dia, Sobremesa. O limite é 12:00.', CLIENTS[0].id, null, '/admin/calendario?dia=2026-12-10')
    need('mudou', `mudou:${id('e211')}`, 'Teste Loja: post do dia', 'Mudou o vídeo depois de aprovado: precisa aprovar de novo', id('d103'), notionUrl(id('e211')), null, '2026-12-10T12:00:00-03:00')
    need('atrasado', `atrasado:${id('a101')}`, 'Teste: em produção', 'Atrasado', CLIENTS[0].id, notionUrl(id('a101')), '/admin/quadro?status=Atrasado', '2026-12-10T18:00:00-03:00')
    need('bloqueado', `bloqueado:${id('b101')}`, 'Teste B: post', 'Bloqueado', id('d102'), notionUrl(id('b101')), '/admin/quadro?status=Bloqueado', '2026-12-10T10:00:00-03:00')
  }
  for (const p of all) if (p.status === 'Para aprovar' && p.approval === 'Ajuste pedido') need('ajuste', `ajuste:${p.id}`, p.title, 'O cliente pediu ajuste', p.brand, notionUrl(p.id), null, p.start)
  for (const r of buildAdmin().requests) need('pedido', `pedido:${r.id}`, r.title, `${r.kind === 'remarcacao' ? 'Remarcação pedida' : 'Gravação pedida'} · ${r.brand}`, board.brands.find((b) => b.name === r.brand)?.key ?? null, r.notionUrl, '/admin/precisa#pedidos', r.start)
  for (const r of PLANO) if (!r.post && r.cliente === 'ajuste') need('ideia', `ideia:${r.id}`, r.ideia, `O cliente quer mudar a ideia: ${r.clienteNota}`, r.brand, null, `/admin/planejamento?marca=${r.brand}`, r.semana)
  for (const e of ENQUETES) if (e.estado === 'respondida') need('enquete', `enquete:${e.id}`, e.titulo, e.escolha >= 0 ? `O cliente escolheu ${e.opcoes[e.escolha].slice(8, 10)}/${e.opcoes[e.escolha].slice(5, 7)} às ${e.opcoes[e.escolha].slice(11, 16)}. Falta marcar.` : `Nenhum horário serviu: ${e.comentario}`, e.brand, null, `/admin/planejamento?marca=${e.brand}`, e.escolha >= 0 ? e.opcoes[e.escolha] : null)
  // a far-away adjustment so the preview shows "Pode esperar" too (full only)
  if (full) need('ajuste', `ajuste:${id('a106')}`, 'Teste: mês que vem', 'O cliente pediu ajuste', CLIENTS[0].id, notionUrl(id('a106')), null, '2027-01-15T18:00:00-03:00')
  const rank = { urgente: 0, hoje: 1, depois: 2 }
  needs.forEach((n, i) => { n._i = i })
  needs.sort((a, b) => rank[a.priority] - rank[b.priority] || (b.when === null) - (a.when === null) || cmp(a.when ?? '', b.when ?? '') || a._i - b._i)
  const metas = { [CLIENTS[0].id]: 3 }
  needs.forEach((n) => {
    delete n._i
    const [kind, a, b] = n.key.split(':')
    const of = n.kind === 'cota' ? all.filter((p) => p.brand === a && p.start && mondayOf(p.start.slice(0, 10)) === b)
      : [a, kind === 'conflito' ? b : null].map((x) => all.find((p) => p.id === x)).filter(Boolean)
    n.fotos = of.slice(0, n.kind === 'cota' ? Number(n.detail[0]) : 4).map((p) => postFoto(POSTS.find((x) => x.id === p.id)))
    n.vagas = n.kind === 'cota' ? Math.max(0, (metas[a] ?? 0) - Number(n.detail[0])) : 0
    const t = n.kind === 'travou' && kind !== 'publicar' ? MOCK_TASKS.find((x) => x.id === a) : null
    n.tarefa = t ? { id: t.id, mao: !['memes', 'pesquisa', 'n8n', 'videos'].includes(t.tipo) } : null
  })
  const count = Object.fromEntries(board.columns.map((c) => [c.status, c.items.length]))
  const left = (t) => (t.estado === 'feito' ? t.shortlist?.referencias.filter((r) => r.decisao === 'pendente').length ?? 0 : 0)
  const tasks = full ? MOCK_TASKS.filter((t) => left(t) || (t.manual && t.estado === 'fila')).map((t) => ({ id: t.id, title: t.title, brand: t.brand, post: t.post, revisar: left(t) })) : []
  return {
    today, banner: { posts: posts.length, todo: needs.length + tasks.length, urgent: needs.filter((n) => n.priority === 'urgente').length },
    kpis: ADMIN_KPIS.map((status) => ({ status, count: count[status] ?? 0 })),
    posts, recordings, tasks, needs, saude, brands: board.brands,
  }
}

// 6.9 Desempenho (same rules as lib/metricas.php), in its own file
import { buildAdminDesempenho } from './desempenho-data.mjs'
export { buildAdminDesempenho }
