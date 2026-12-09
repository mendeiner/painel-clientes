// FAKE copy of the "Teste" / "Teste B" data from step 0.3, plus the rules that turn it
// into API responses. Used to generate src/fixtures (npm run fixtures) and by the mock
// API (npm run dev:mock). The PHP in steps 1.2–1.4 must produce the SAME output for the
// same data: the fixtures are its reference ("golden") files.
//
// PUBLIC REPO: only fake ids, fake tokens and the "Teste" names live here.

export const MOCK_TODAY = '2026-12-08' // a Tuesday; the 0.3 test week is 2026-12-07 … 13
export const MOCK_UPDATED_AT = '2026-12-08T10:00:00-03:00'
export const MOCK_LINK_TOKEN = 'MockLinkTokenTeste00000000000000' // /painel/c/<this> in dev:mock
export const MOCK_PIN = '1234'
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
  }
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
    expiresAt: '2027-03-08T10:00:00-03:00', // login time + 90 days
  }
}

// ── POST approve.php (2.2) ─────────────────────────────────────────────────
// Same texts as public/api/approve.php.
export const APPROVE_MESSAGES = {
  aprovar: 'Aprovado! O Bruno já recebeu sua resposta.',
  ajuste: 'Pedido de ajuste enviado ao Bruno.',
  ja_respondido: 'Este post já foi respondido.',
  fora_de_aprovacao: 'Este post não está mais esperando aprovação.',
}
/**
 * Answer a post. null = 403 sem_permissao (not this account's). `apply` writes into POSTS (the mock does;
 * the fixture generator works on a copy). decision: 'aprovar' | 'ajuste'.
 */
export function buildApprove(clientId, postId, decision, comment, { apply = false, now = '2026-12-08T10:05:00-03:00' } = {}) {
  const acc = accountIds(clientId)
  const p = POSTS.find((x) => x.id === postId && acc.has(x.client))
  if (!p) return null
  const out = (result, q) => ({ result, message: APPROVE_MESSAGES[result === 'ok' ? decision : result], item: q.date ? postSummary(q) : null })
  if (p.status !== 'Para aprovar') return out('fora_de_aprovacao', p)
  if (p.approval === 'Aprovado' || p.approval === 'Ajuste pedido') return out('ja_respondido', p)
  const q = apply ? p : { ...p }
  q.approval = decision === 'aprovar' ? 'Aprovado' : 'Ajuste pedido'
  q.clientComment = comment || null
  q.answeredAt = now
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

// ── errors (same body shape everywhere) ─────────────────────────────────────
export const ERRORS = {
  400: { error: 'parametro_invalido', message: 'Pedido inválido. Confira a data e tente de novo.' },
  401: { error: 'sem_sessao', message: 'Sua sessão expirou. Abra o seu link e digite o PIN de novo.' },
  '401-pin': { error: 'pin_invalido', message: 'Link ou PIN incorreto.', triesLeft: 3 },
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
