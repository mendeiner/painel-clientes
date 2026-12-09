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
  // 1.5a heavy day (same as tools/seed_teste_marcas.py): for each of Teste's 3 brands ONE stories row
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
