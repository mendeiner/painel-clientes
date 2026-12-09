// The API contract as code: the same shapes as docs/API.md, checked strictly.
// Strict = an object with a field that is not listed here FAILS. That is how we
// guarantee no Notion internals (tokens, PINs, raw properties) leak into a response.
//
// Used by scripts/check-contract.mjs (fixtures, step 1.1) and later against the
// real PHP responses (step 1.4).

export const RE = {
  id: /^[0-9a-f]{32}$/, // Notion page id without dashes (opaque to the client)
  date: /^\d{4}-\d{2}-\d{2}$/,
  datetime: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00$/, // America/Sao_Paulo, no DST since 2019
  ym: /^\d{4}-\d{2}$/,
  https: /^https:\/\/\S+$/,
  color: /^#[0-9A-F]{6}$/,
}

// Brand colors (Notion Clientes."Cor" → hex), step 1.5a. Order = auto-assign order.
export const BRAND_COLORS = ['#2F6FED', '#17A673', '#7B4FD6', '#F08A24', '#D9A400', '#0FA3B1']

// aprovado / ajuste_pedido (2.2) = "Para aprovar" in Notion, already answered by the client
export const POST_STATUS = ['gravacao', 'em_producao', 'para_aprovar', 'aprovado', 'ajuste_pedido', 'agendado', 'publicado']
export const RECORDING_STATUS = ['confirmada', 'a_confirmar', 'solicitada_cliente', 'pedido_remarcacao']
export const PLATFORMS = ['ig_reel', 'ig_feed', 'ig_story', 'tiktok']
// 2.3 suggestions (Notion Sugestões "Tipo" / "Status")
export const SUGGESTION_TYPES = ['reel', 'trend_audio', 'estilo', 'ideia']
export const SUGGESTION_STATUS = ['recebida', 'em_analise', 'vai_virar_post', 'nao_desta_vez']
export const ERROR_CODES = [
  'parametro_invalido', 'sem_sessao', 'pin_invalido', 'acesso_suspenso', 'origem_invalida',
  'nao_encontrado', 'metodo_invalido', 'bloqueado', 'erro_interno', 'notion_indisponivel',
  // Phase 2 writes (step 2.1)
  'sem_permissao', 'entrada_invalida', 'limite_acoes',
]

// ── tiny schema language ────────────────────────────────────────────────────
const str = (o = {}) => ({ type: 'string', ...o })
const nul = (s) => ({ ...s, nullable: true })
const bool = { type: 'boolean' }
const int = (o = {}) => ({ type: 'integer', ...o })
const arr = (items, o = {}) => ({ type: 'array', items, ...o })
const obj = (props) => ({ type: 'object', props })
const lit = (v) => ({ type: 'string', enum: [v] })

const meta = obj({ updatedAt: str({ pattern: RE.datetime }), stale: bool })

const postSummary = obj({
  kind: lit('post'),
  id: str({ pattern: RE.id }),
  brand: str({ pattern: RE.id }), // key of one of Session.brands
  title: str({ min: 1 }),
  start: str({ pattern: /./ }), // date or datetime, see allDay rule in checkTimes()
  allDay: bool,
  status: nul(str({ enum: POST_STATUS })),
  platforms: arr(str({ enum: PLATFORMS })),
  // 1.5a: a "stories of the day" row (Notion "Stories" ≥ 1). null for a normal post.
  stories: nul(obj({ total: int({ min: 1 }), posted: int({ min: 0 }) })),
})

const recordingSummary = obj({
  kind: lit('recording'),
  id: str({ pattern: RE.id }),
  brand: str({ pattern: RE.id }), // key of one of Session.brands
  title: str({ min: 1 }),
  start: str({ pattern: /./ }),
  end: nul(str({ pattern: /./ })),
  allDay: bool,
  status: nul(str({ enum: RECORDING_STATUS })),
  address: nul(str({ min: 1 })),
})

// 2.3: one suggestion as "Minhas sugestões" shows it. post = "Post gerado", only if it is one of this account's dated posts.
const suggestion = obj({
  id: str({ pattern: RE.id }),
  brand: str({ pattern: RE.id }), // key of one of Session.brands
  title: str({ min: 1 }),
  type: nul(str({ enum: SUGGESTION_TYPES })),
  status: nul(str({ enum: SUGGESTION_STATUS })),
  link: nul(str({ pattern: RE.https })),
  note: nul(str({ min: 1 })),
  createdAt: str({ pattern: RE.datetime }),
  post: nul(obj({ ...postSummary.props })),
})

// 2.4: a recording waiting for Bruno (requests.php). start null = a new request ("Solicitada pelo cliente"), not
// scheduled yet; a reschedule request ("Pedido de remarcação") keeps its current date until Bruno confirms a new one.
const recordingRequest = obj({
  id: str({ pattern: RE.id }),
  brand: str({ pattern: RE.id }), // key of one of Session.brands
  title: str({ min: 1 }),
  status: nul(str({ enum: RECORDING_STATUS })),
  start: nul(str({ pattern: /./ })),
  allDay: bool,
})

// 3.6: one open request as Bruno's "Pedidos" page shows it (admin.php). Never sent to a client.
const adminRequest = obj({
  id: str({ pattern: RE.id }),
  kind: str({ enum: ['nova', 'remarcacao'] }),
  brand: str({ min: 1 }),
  title: str({ min: 1 }),
  start: nul(str({ pattern: /./ })),
  end: nul(str({ pattern: /./ })),
  address: nul(str({ min: 1 })),
  request: nul(str({ min: 1 })),
  options: arr(obj({ date: str({ pattern: RE.date }), period: nul(str({ enum: ['manha', 'tarde', 'noite'] })) })),
  createdAt: nul(str({ pattern: RE.datetime })),
  notionUrl: str({ pattern: /^https:\/\/www\.notion\.so\/[0-9a-f]{32}$/ }),
})

const anySummary = { oneOf: { post: postSummary, recording: recordingSummary } }
const day = obj({ date: str({ pattern: RE.date }), items: arr(anySummary) })

export const SCHEMAS = {
  session: obj({
    client: obj({ name: str({ min: 1 }), logoUrl: nul(str({ pattern: RE.https })) }),
    // The login itself first, then its brands. Always at least 1.
    brands: arr(obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ enum: BRAND_COLORS }) })),
    calendar: obj({
      httpsUrl: str({ pattern: /^https:\/\/brunoedita\.com\.br\/painel\/api\/ics\.php\?t=[A-Za-z0-9]{32}$/ }),
      webcalUrl: str({ pattern: /^webcal:\/\/brunoedita\.com\.br\/painel\/api\/ics\.php\?t=[A-Za-z0-9]{32}$/ }),
    }),
    expiresAt: str({ pattern: RE.datetime }),
  }),
  logout: obj({ ok: bool }),
  // POST approve.php (2.2). result ok = written; the other two wrote nothing.
  approve: obj({
    result: str({ enum: ['ok', 'ja_respondido', 'fora_de_aprovacao'] }),
    message: str({ min: 1 }),
    item: nul(obj({ ...postSummary.props })),
  }),
  // GET suggestions.php (2.3): newest first
  suggestions: obj({ items: arr(suggestion), meta }),
  // POST suggestions.php (2.3): always written; item null only if Notion's answer couldn't be read
  suggest: obj({ message: str({ min: 1 }), item: nul(suggestion) }),
  // GET requests.php (2.4): dated first (soonest), then new requests (newest)
  requests: obj({ items: arr(recordingRequest), meta }),
  // POST requests.php (2.4): always created; item null only if Notion's answer couldn't be read
  request: obj({ message: str({ min: 1 }), item: nul(recordingRequest) }),
  // POST reschedule.php (2.4). result ok = written; the other two wrote nothing. item = the recording as the calendar
  // shows it now (null if it has no date or couldn't be re-read)
  // 3.3 push.php: GET status, POST subscribe / unsubscribe ({ok}), POST test ({sent})
  pushStatus: obj({ enabled: bool, publicKey: nul(str({ pattern: /^[A-Za-z0-9_-]{87}$/ })) }),
  pushOk: obj({ ok: bool }),
  pushTest: obj({ sent: int({ min: 0 }) }),
  // 3.6 admin.php (Bruno only): GET the open requests + his push status; POST confirmar / manter / recusar
  admin: obj({
    requests: arr(adminRequest),
    push: obj({ enabled: bool, publicKey: nul(str({ pattern: /^[A-Za-z0-9_-]{87}$/ })) }),
    expiresAt: str({ pattern: RE.datetime }),
  }),
  adminAnswer: obj({ result: str({ enum: ['ok', 'ja_respondido'] }), message: str({ min: 1 }), requests: arr(adminRequest) }),
  reschedule: obj({
    result: str({ enum: ['ok', 'ja_pedido', 'nao_remarcavel'] }),
    message: str({ min: 1 }),
    item: nul(obj({ ...recordingSummary.props })),
  }),
  week: obj({
    start: str({ pattern: RE.date }),
    end: str({ pattern: RE.date }),
    today: str({ pattern: RE.date }),
    days: arr(day, { len: 7 }),
    meta,
  }),
  month: obj({
    month: str({ pattern: RE.ym }),
    today: str({ pattern: RE.date }),
    days: arr(day),
    meta,
  }),
  itemPost: obj({
    kind: lit('post'),
    item: obj({
      ...postSummary.props,
      caption: nul(str({ min: 1 })),
      hashtags: nul(str({ min: 1 })),
      driveUrl: nul(str({ pattern: RE.https })),
      publishedUrl: nul(str({ pattern: RE.https })),
      recording: nul(obj({ ...recordingSummary.props })),
      // 2.2: the client's own answer, only when status is aprovado / ajuste_pedido
      answer: nul(obj({ comment: nul(str({ min: 1 })), at: nul(str({ pattern: RE.datetime })) })),
    }),
    meta,
  }),
  itemRecording: obj({
    kind: lit('recording'),
    item: obj({
      ...recordingSummary.props,
      durationMinutes: nul(int({ min: 1 })),
      checklist: arr(str({ min: 1 })),
      posts: arr(postSummary),
    }),
    meta,
  }),
  error: obj({
    error: str({ enum: ERROR_CODES }),
    message: str({ min: 1 }),
    // only on pin_invalido / bloqueado / limite_acoes / entrada_invalida (field):
    triesLeft: { ...int({ min: 1, max: 4 }), optional: true },
    retryAfter: { ...int({ min: 1 }), optional: true },
    field: { ...str({ enum: ['text', 'link', 'date'] }), optional: true }, // date = 2.4 options
  }),
}

// ── validator ───────────────────────────────────────────────────────────────
export function validate(value, schema, path = '$', errs = []) {
  if (value === null) {
    if (!schema.nullable) errs.push(`${path}: null não permitido`)
    return errs
  }
  if (schema.oneOf) {
    const s = schema.oneOf[value?.kind]
    if (!s) errs.push(`${path}: kind desconhecido "${value?.kind}"`)
    else validate(value, s, path, errs)
    return errs
  }
  switch (schema.type) {
    case 'string':
      if (typeof value !== 'string') { errs.push(`${path}: esperado texto`); break }
      if (schema.enum && !schema.enum.includes(value)) errs.push(`${path}: "${value}" fora de ${schema.enum.join('|')}`)
      if (schema.pattern && !schema.pattern.test(value)) errs.push(`${path}: "${value}" não bate com ${schema.pattern}`)
      if (schema.min && value.trim().length < schema.min) errs.push(`${path}: texto vazio (use null)`)
      break
    case 'boolean':
      if (typeof value !== 'boolean') errs.push(`${path}: esperado true/false`)
      break
    case 'integer':
      if (!Number.isInteger(value)) { errs.push(`${path}: esperado inteiro`); break }
      if (schema.min !== undefined && value < schema.min) errs.push(`${path}: menor que ${schema.min}`)
      if (schema.max !== undefined && value > schema.max) errs.push(`${path}: maior que ${schema.max}`)
      break
    case 'array':
      if (!Array.isArray(value)) { errs.push(`${path}: esperado lista`); break }
      if (schema.len !== undefined && value.length !== schema.len) errs.push(`${path}: esperado ${schema.len} itens`)
      value.forEach((v, i) => validate(v, schema.items, `${path}[${i}]`, errs))
      break
    case 'object': {
      if (typeof value !== 'object' || Array.isArray(value)) { errs.push(`${path}: esperado objeto`); break }
      for (const k of Object.keys(value)) if (!(k in schema.props)) errs.push(`${path}.${k}: campo NÃO previsto no contrato`)
      for (const [k, s] of Object.entries(schema.props)) {
        if (!(k in value)) { if (!s.optional) errs.push(`${path}.${k}: campo obrigatório ausente`); continue }
        validate(value[k], s, `${path}.${k}`, errs)
      }
      break
    }
    default:
      errs.push(`${path}: schema inválido`)
  }
  return errs
}

// Times rule (Done-when of 1.1): allDay → plain dates; otherwise datetimes with -03:00.
// Walks any response and checks every object that has `allDay`.
export function checkTimes(value, path = '$', errs = []) {
  if (Array.isArray(value)) value.forEach((v, i) => checkTimes(v, `${path}[${i}]`, errs))
  else if (value && typeof value === 'object') {
    if ('allDay' in value) {
      const re = value.allDay ? RE.date : RE.datetime
      for (const k of ['start', 'end']) {
        if (value[k] != null && !re.test(value[k])) {
          errs.push(`${path}.${k}: "${value[k]}" deveria ser ${value.allDay ? 'YYYY-MM-DD (allDay)' : 'ISO 8601 com -03:00'}`)
        }
      }
      if (value.end != null && value.end < value.start) errs.push(`${path}: end antes de start`)
    }
    for (const [k, v] of Object.entries(value)) checkTimes(v, `${path}.${k}`, errs)
  }
  return errs
}
