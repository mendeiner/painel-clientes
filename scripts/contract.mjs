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

// 6.2: Notion Posts.Status in pipeline order (6.0) + side states: the admin board's columns (same list as admin.php)
export const ADMIN_STATUSES = ['Ideia', 'Planejado', 'Gravação', 'Em produção', 'Para aprovar', 'Aprovado', 'Agendado', 'Publicado',
  'Medido', 'Atrasado', 'Bloqueado', 'Travou']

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
  // 1.13 the one login address + 6-digit code
  'codigo_invalido',
]

// ── tiny schema language ────────────────────────────────────────────────────
const str = (o = {}) => ({ type: 'string', ...o })
const nul = (s) => ({ ...s, nullable: true })
const bool = { type: 'boolean' }
const int = (o = {}) => ({ type: 'integer', ...o })
const arr = (items, o = {}) => ({ type: 'array', items, ...o })
const obj = (props) => ({ type: 'object', props })
// 6.9 Desempenho (lib/metricas.php): null = Instagram didn't give the number. Never 0 in its place.
const num = (o = {}) => ({ type: 'number', ...o })
const COUNT = nul(int({ min: 0 }))
const MET_SUM = { posts: int({ min: 0 }), views: COUNT, likes: COUNT, comments: COUNT, shares: COUNT, saves: COUNT, interacoes: COUNT, engajamento: nul(num({ min: 0 })) }
const MET_TYPE = str({ enum: ['reel', 'meme', 'carrossel', 'imagem'] })
// 6.5 one date of the yearly review
const DATA_ROW = obj({
  id: str({ pattern: /^[a-z0-9-]{1,40}$/ }), date: str({ pattern: /^\d{4}-\d{2}-\d{2}$/ }), name: str({ min: 1 }),
  type: str({ enum: ['feriado', 'comemorativa'] }), idea: str(), check: bool,
  decision: nul(str({ enum: ['manter', 'pular'] })), brands: arr(str({ pattern: /^[0-9a-f]{32}$/ })),
})
// 6.11 one planned piece, private until Bruno sends it to Notion (lib/plano.php painel_plano_piece)
export const PLANO_FORMATOS = ['reel', 'meme', 'feed']
const PIECE = obj({ id: str({ pattern: /^[0-9a-f]{16}$/ }), brand: str({ pattern: RE.id }), semana: str({ pattern: RE.date }), formato: str({ enum: PLANO_FORMATOS }),
  ideia: str({ min: 1 }), dia: nul(str({ pattern: RE.date })), hora: nul(str({ pattern: /^\d{2}:\d{2}$/ })), link: nul(str({ pattern: RE.https })), nota: nul(str({ min: 1 })),
  material: nul(bool), origem: nul(str({ pattern: /^(data|meme|ideia|pauta|cliente|link|video):/ })),
  // what the client was asked and answered (lib/combinar.php); null = still only Bruno's
  cliente: nul(str({ enum: ['enviada', 'aprovada', 'ajuste'] })), clienteTexto: nul(str({ min: 1 })), clienteNota: nul(str({ min: 1 })), gravacao: nul(str({ pattern: RE.id })) })
// 6.9.2.10 one thing to film in a recording and one draft that can be chosen for it (lib/gravar.php)
const ORIGEM = nul(str({ pattern: /^(data|meme|ideia|pauta|cliente|link|video):/ }))
const GRAVAR = {
  itens: arr(obj({ id: str({ pattern: /^([0-9a-f]{16}|[0-9a-f]{32})$/ }), de: str({ enum: ['rascunho', 'post'] }), titulo: str({ min: 1 }), formato: nul(str({ enum: PLANO_FORMATOS })), semana: nul(str({ pattern: RE.date })),
    quando: nul(str({ pattern: /^\d{4}-\d{2}-\d{2}/ })), nota: nul(str({ min: 1 })), link: nul(str({ pattern: RE.https })), origem: ORIGEM, status: nul(str({ min: 1 })), feito: bool })),
  escolha: nul(arr(obj({ id: str({ pattern: /^[0-9a-f]{16}$/ }), titulo: str({ min: 1 }), formato: str({ enum: PLANO_FORMATOS }), semana: str({ pattern: RE.date }), origem: ORIGEM, temMaterial: bool, aqui: bool,
    outra: nul(str({ pattern: /^\d{4}-\d{2}-\d{2}/ })) }))),
}
// 6.9.2.7.4 one saved link and 6.9.2.2 one profile the PC reads ahead (lib/referencias.php)
const HEX16 = str({ pattern: /^[0-9a-f]{16}$/ })
const GUARDADO = obj({ id: HEX16, brand: nul(str({ pattern: RE.id })), link: str({ pattern: RE.https }), rede: str({ enum: ['instagram', 'tiktok', 'youtube', 'pinterest', 'drive', 'outro'] }), nota: nul(str({ min: 1 })), at: str({ pattern: RE.datetime }), usada: bool })
const PERFIL = obj({ id: HEX16, brand: str({ pattern: RE.id }), rede: str({ enum: ['youtube', 'tiktok', 'instagram'] }), nome: str({ min: 1 }), link: str({ pattern: RE.https }), ativo: bool,
  lido: nul(str({ pattern: RE.datetime })), videos: nul(int({ min: 0 })), erro: nul(str({ min: 1 })) })
// 6.9.9 one flow Bruno built (lib/receitas.php) and its last runs
export const RECEITA_QUANDO = ['hora', 'ajuste', 'aprovar', 'sugestao', 'gravacao', 'mao']
export const RECEITA_PECAS = ['se_pc', 'se_livre', 'se_falta', 'memes', 'pesquisa', 'plano', 'tarefa', 'avisar', 'resumo']
const RECEITA = obj({ id: HEX16, brand: str({ pattern: RE.id }), nome: str({ min: 1 }), ligado: bool,
  quando: obj({ tipo: str({ enum: RECEITA_QUANDO }), dias: arr(int({ min: 1, max: 7 })), hora: nul(str({ pattern: /^\d{2}:\d{2}$/ })) }),
  passos: arr(obj({ peca: str({ enum: RECEITA_PECAS }), texto: nul(str({ min: 3 })) }), { min: 1 }), proxima: nul(str({ pattern: RE.datetime })),
  vezes: arr(obj({ at: str({ pattern: RE.datetime }), mao: bool, estado: str({ enum: ['feito', 'parou', 'erro', 'rodando'] }), passos: arr(obj({ peca: str({ enum: RECEITA_PECAS }), ok: bool, texto: str({ min: 1 }) })) }), { max: 3 }) })
// 6.11 a question about the recording's date: 2-6 options, the client picks one (escolha = index, -1 = none)
const ENQUETE = obj({ id: HEX16, brand: str({ pattern: RE.id }), titulo: str({ min: 1 }), minutos: int({ min: 15, max: 720 }), endereco: nul(str({ min: 1 })), opcoes: arr(str({ pattern: RE.datetime })),
  estado: str({ enum: ['aberta', 'respondida'] }), escolha: nul(int({ min: -1, max: 5 })), comentario: nul(str({ min: 1 })), at: str({ pattern: RE.datetime }) })
const COMBINAR = {
  ideias: arr(obj({ id: HEX16, brand: str({ pattern: RE.id }), titulo: str({ min: 1 }), formato: str({ enum: PLANO_FORMATOS }), semana: str({ pattern: RE.date }), dia: nul(str({ pattern: RE.date })),
    texto: nul(str({ min: 1 })), estado: str({ enum: ['enviada', 'aprovada', 'ajuste'] }), comentario: nul(str({ min: 1 })) })),
  enquetes: arr(ENQUETE),
}
// 6.9.2 one meme idea (lib/memes.php painel_meme_public). buscador stays null until Bruno answers.
export const MEME_TIPOS = ['atendimento', 'absurdo', 'trabalho', 'virada', 'discurso', 'medo', 'pessoa', 'lista', 'casal', 'oficio']
const MEME = obj({ id: str({ pattern: /^[0-9a-f]{16}$/ }), tipo: str({ enum: MEME_TIPOS }), gancho: str({ min: 1, max: 80 }), falas: arr(str({ min: 1, max: 240 }), { min: 2, max: 12 }),
  virada: str({ min: 1, max: 240 }), segundos: int({ min: 5, max: 60 }), precisa: str({ min: 1, max: 200 }), nota: str({ min: 1, max: 500 }),
  refs: arr(obj({ link: str({ pattern: RE.https }), views: nul(int({ min: 0 })), porque: arr(str({ min: 1, max: 80 })) }), { min: 1, max: 3 }),
  voto: nul(bool), motivo: nul(str({ min: 1, max: 200 })), buscador: nul(str({ min: 1 })), usada: bool, capa: bool })
// 6.9.6 one pauta of the weekly research (lib/pesquisa.php painel_pauta_public) and what it is based on
const FONTE = obj({ tipo: str({ enum: ['pergunta', 'busca', 'video', 'alta', 'casa'] }), texto: str({ min: 1, max: 200 }), numero: nul(str({ min: 1, max: 60 })), link: nul(str({ pattern: RE.https })) })
const PAUTA = obj({ id: str({ pattern: /^[0-9a-f]{16}$/ }), titulo: str({ min: 1, max: 120 }), formato: str({ enum: ['reel', 'feed'] }), porque: str({ min: 1, max: 300 }), gancho: str({ min: 1, max: 140 }),
  roteiro: arr(str({ min: 1, max: 200 }), { min: 2, max: 6 }), chamada: str({ min: 1, max: 140 }), fontes: arr(FONTE, { min: 1, max: 6 }), nota: str({ min: 1, max: 500 }),
  voto: nul(bool), motivo: nul(str({ min: 1, max: 200 })), usada: bool, at: str({ pattern: RE.datetime }) })
// 6.9.2.9 Ideias (lib/ideias.php): one card to swipe, one idea of the bank, one kept search
export const VIDEO_TIPOS = ['tema', 'alta', 'criador', 'parecidos', 'hashtag', 'som', 'youtube']
const TOP = nul(arr(obj({ texto: str({ min: 1, max: 300 }), curtidas: int({ min: 0 }) }), { max: 5 }))
const REDES = str({ enum: ['instagram', 'tiktok', 'youtube', 'pinterest', 'drive', 'outro'] })
const CARTAO = obj({ id: str({ pattern: /^[0-9a-f]{16}$/ }), de: str({ enum: ['video', 'pauta'] }), brand: nul(str({ pattern: RE.id })), texto: nul(str({ min: 1 })), link: nul(str({ pattern: RE.https })), rede: nul(REDES),
  autor: nul(str({ min: 1, max: 60 })), titulo: str({ max: 300 }), duracao: nul(int({ min: 0 })), publicado: nul(int({ min: 0 })), views: nul(int({ min: 0 })), envios: nul(int({ min: 0 })), vezes: nul(num({ min: 0 })), normal: nul(int({ min: 0 })),
  top: TOP, capa: bool, veio: str({ min: 1 }), voto: nul(bool), nota: nul(str({ min: 1, max: 300 })) })
const PRONTA = obj({ id: str({ pattern: /^[0-9a-f]{16}$/ }), tipo: str({ enum: VIDEO_TIPOS }), alvo: str({ min: 1, max: 80 }), nome: str({ min: 1 }), auto: bool })
const MARCAS = arr(obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }) }))
// 6.6 one task of the Tarefas queue (lib/tarefas.php painel_task_public)
export const TASK_STATES = ['fila', 'rodando', 'precisa', 'feito', 'travou']
const SHORTLIST = obj({
  tema: str({ min: 1, max: 120 }), totalConsultado: int({ min: 1, max: 30 }), falhas: int({ min: 0, max: 30 }),
  referencias: arr(obj({
    id: str({ pattern: /^[0-9]{1,30}$/ }), url: str({ pattern: /^https:\/\/www\.tiktok\.com\/@[A-Za-z0-9_.]+\/video\/[0-9]{1,30}$/ }),
    ideia: str({ min: 1, max: 80 }), adaptacao: str({ min: 1, max: 500 }), views: int({ min: 0 }),
    likes: nul(int({ min: 0 })), comments: nul(int({ min: 0 })), shares: nul(int({ min: 0 })),
    coletadoEm: str({ pattern: RE.datetime }), publicadoEm: nul(str({ pattern: /^\d{8}$/ })),
    decisao: str({ enum: ['pendente', 'aprovada', 'descartada'] }), decididoEm: nul(str({ pattern: RE.datetime })),
  }), { min: 1, max: 10 }),
})
const TASK = obj({
  id: str({ pattern: /^[0-9a-f]{16}$/ }), tipo: str({ enum: ['render', 'exportar', 'publicar', 'medir', 'outro', 'memes', 'pesquisa', 'n8n', 'videos'] }),
  title: str({ min: 1, max: 120 }), post: nul(str({ pattern: /^[0-9a-f]{32}$/ })), brand: nul(str({ pattern: /^[0-9a-f]{32}$/ })),
  material: arr(str({ min: 1 })), passos: arr(str({ min: 1 }), { min: 1 }), esperado: str(),
  estado: str({ enum: TASK_STATES }), tentativa: int({ min: 0 }), maxTentativas: int({ min: 1 }), passo: int({ min: 0 }),
  execucao: int({ min: 0, optional: true }),
  shortlist: { ...SHORTLIST, optional: true },
  manual: bool, // 6.9.3.2 Bruno does it himself: the PC never takes it
  erro: nul(str({ min: 1 })), resultado: nul(str({ min: 1 })),
  log: arr(obj({ at: str({ pattern: RE.datetime }), passo: int({ min: 0 }), texto: str({ min: 1 }) })),
  ate: nul(str({ pattern: RE.datetime })), espera: nul(str({ pattern: RE.datetime })),
  criado: str({ pattern: RE.datetime }), at: str({ pattern: RE.datetime }),
})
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
  // 6.9.5: the Drive file whose picture the lists show; null = no file (or a folder)
  thumb: nul(obj({ id: str({ pattern: /^[A-Za-z0-9_-]+$/ }), resourceKey: nul(str({ pattern: /^[A-Za-z0-9_-]+$/ })) })),
  // 6.9.5.2: published, no Drive picture → the Instagram cover the panel keeps (capa.php?id=…)
  capa: nul(str({ pattern: /^\d{5,30}$/ })),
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

// a post's small picture on the admin's lists: Drive file, Instagram cover or its reference's thumbnail (lib/ideias.php painel_post_foto)
const FOTO = obj({ id: str({ pattern: RE.id }), thumb: nul(obj({ id: str({ min: 1 }), resourceKey: nul(str({ min: 1 })) })), capa: nul(str({ min: 1 })), ref: nul(str({ pattern: /^plano:[0-9a-f]{16}$/ })) })
// one idea of the bank (lib/ideias.php painel_banco)
const BANCO_ITEM = obj({ origem: str({ pattern: /^((ideia|pauta|link|video):[0-9a-f]{16}|cliente:[0-9a-f]{32})$/ }), de: str({ enum: ['video', 'meme', 'link', 'pauta', 'cliente'] }), brand: nul(str({ pattern: RE.id })),
  titulo: str({ min: 1, max: 120 }), nota: nul(str({ min: 1, max: 500 })), link: nul(str({ pattern: RE.https })), rede: nul(REDES), capa: bool, autor: nul(str({ min: 1 })), views: nul(int({ min: 0 })), vezes: nul(num({ min: 0 })), top: TOP,
  at: nul(str({ pattern: RE.datetime })), usos: arr(obj({ brand: str({ pattern: RE.id }), semana: str({ pattern: RE.date }) })) })
export const SCHEMAS = {
  session: obj({
    client: obj({ name: str({ min: 1 }), logoUrl: nul(str({ pattern: RE.https })) }),
    // The login itself first, then its brands. Always at least 1.
    brands: arr(obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ enum: BRAND_COLORS }) })),
    calendar: obj({
      httpsUrl: str({ pattern: /^https:\/\/brunoedita\.com\.br\/painel\/api\/ics\.php\?t=[A-Za-z0-9]{32}$/ }),
      webcalUrl: str({ pattern: /^webcal:\/\/brunoedita\.com\.br\/painel\/api\/ics\.php\?t=[A-Za-z0-9]{32}$/ }),
    }),
    numeros: bool, // 6.9.5.5: is there a "Resultados" page for this login?
    expiresAt: str({ pattern: RE.datetime }),
  }),
  // 6.9.5.5 GET resultados.php: the client's own numbers (null = Instagram didn't give it)
  resultados: obj({
    periodo: obj({ tipo: str({ enum: ['30', 'mes', 'mes_passado'] }), de: str({ pattern: RE.date }), ate: str({ pattern: RE.date }) }),
    marcas: arr(obj({
      brand: str({ pattern: RE.id }), atualizadoEm: nul(str({ pattern: RE.datetime })),
      totais: obj({ posts: int({ min: 0 }), views: nul(int({ min: 0 })), interacoes: nul(int({ min: 0 })), seguidores: nul(int({ min: 0 })), seguidoresDelta: nul(int()) }),
      anterior: nul(obj({ posts: int({ min: 0 }), views: nul(int({ min: 0 })), interacoes: nul(int({ min: 0 })) })),
      melhores: arr(obj({ id: str({ pattern: /^\d{5,30}$/ }), title: str({ min: 1 }), publicado: str({ pattern: RE.datetime }), link: nul(str({ pattern: RE.https })), capa: bool,
        views: nul(int({ min: 0 })), interacoes: nul(int({ min: 0 })) })),
    })),
  }),
  logout: obj({ ok: bool }),
  // POST approve.php (2.2). result ok = written; the others wrote nothing. 4.1: decision "desfazer" → ok (message
  // "Resposta desfeita…", item back to para_aprovar) or prazo_encerrado (more than a minute, or Bruno's email already went).
  approve: obj({
    result: str({ enum: ['ok', 'ja_respondido', 'fora_de_aprovacao', 'prazo_encerrado'] }),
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
  // 6.2 admin.php ?view=clientes: login accounts and their brands (never a token, PIN or code)
  adminClients: obj({ clients: arr(obj({
    id: str({ pattern: RE.id }), name: str({ min: 1 }), active: bool,
    brands: arr(obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }), perWeek: int({ min: 0, max: 21 }), conectada: bool, numeros: bool })),
  })) }),
  adminNumeros: obj({ result: str({ enum: ['ok'] }), item: obj({ brand: str({ pattern: RE.id }), numeros: bool }) }), // 6.9.5.5
  // 6.5 admin.php ?view=calendario: the Cronograma window (Monday −4 weeks … +12 weeks)
  adminCalendario: obj({
    today: str({ pattern: RE.date }), from: str({ pattern: RE.date }), to: str({ pattern: RE.date }),
    items: arr(obj({
      type: str({ enum: ['post', 'gravacao', 'data', 'agenda'] }), id: str({ min: 1 }), title: str({ min: 1 }),
      brands: arr(str({ pattern: RE.id })), start: str({ pattern: /^\d{4}-\d{2}-\d{2}/ }), end: nul(str({ pattern: /^\d{4}-\d{2}-\d{2}/ })),
      status: nul(str({ min: 1 })), paused: bool,
      // 6.13 posts only: what is still missing (the TV screen)
      platforms: { ...arr(str({ min: 1 })), optional: true }, approval: { ...nul(str({ min: 1 })), optional: true }, hasCaption: { ...bool, optional: true },
      stories: { ...nul(obj({ total: int({ min: 1 }), posted: int({ min: 0 }) })), optional: true },
    })),
    clash: arr(str({ pattern: RE.id })),
    metas: { type: 'object', keys: RE.id, values: int({ min: 1, max: 21 }) }, // brand → posts per week (only targets > 0)
    brands: arr(obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }) })),
  }),
  // admin.php ?view=item: one post / recording in full, for the admin's own page (admin only; Notion labels by design)
  adminItemPost: obj({ kind: lit('post'), brand: obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }) }), item: obj({
    id: str({ pattern: RE.id }), title: str({ min: 1 }), brand: str({ pattern: RE.id }), start: nul(str({ pattern: /./ })), platforms: arr(str({ min: 1 })),
    status: nul(str({ min: 1 })), approval: nul(str({ min: 1 })), approved: bool, paused: bool, comment: nul(str({ min: 1 })), answeredAt: nul(str({ pattern: /./ })),
    caption: nul(str({ min: 1 })), hashtags: nul(str({ min: 1 })), driveUrl: nul(str({ pattern: RE.https })),
    drive: nul(obj({ kind: str({ enum: ['file', 'folder'] }), id: str({ min: 1 }), resourceKey: nul(str({ min: 1 })) })),
    publishedUrl: nul(str({ pattern: RE.https })), recording: nul(obj({ id: str({ pattern: RE.id }), title: str({ min: 1 }), start: nul(str({ pattern: /./ })) })),
    foto: FOTO, referencia: nul(obj({ origem: str({ pattern: /^plano:[0-9a-f]{16}$/ }), link: nul(str({ pattern: RE.https })), capa: bool })),
    notionUrl: str({ pattern: RE.https }) }) }),
  adminItemRecording: obj({ kind: lit('recording'), brand: obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }) }), item: obj({
    id: str({ pattern: RE.id }), title: str({ min: 1 }), brand: str({ pattern: RE.id }), start: nul(str({ pattern: /./ })), end: nul(str({ pattern: /./ })),
    status: nul(str({ min: 1 })), address: nul(str({ min: 1 })), checklist: arr(str({ min: 1 })),
    ...GRAVAR,
    notionUrl: str({ pattern: RE.https }) }) }),
  adminGravarEscolher: obj({ result: lit('ok'), ...GRAVAR, presas: arr(str({ min: 1 })) }),
  adminGravado: obj({ result: lit('ok'), item: obj({ id: str({ pattern: /^([0-9a-f]{16}|[0-9a-f]{32})$/ }), feito: bool }) }),
  // 6.11 admin.php ?view=planejamento&mes=YYYY-MM; POST plano / plano_apagar / plano_enviar
  adminPlanejamento: obj({
    mes: str({ pattern: RE.ym }), today: str({ pattern: RE.date }), weeks: arr(str({ pattern: RE.date }), { min: 4 }),
    brands: arr(obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }) })),
    pieces: arr(PIECE),
    posts: arr(obj({ id: str({ pattern: RE.id }), brand: str({ pattern: RE.id }), semana: str({ pattern: RE.date }), formato: nul(str({ enum: PLANO_FORMATOS })),
      title: str({ min: 1 }), start: str({ pattern: /^\d{4}-\d{2}-\d{2}/ }), status: nul(str({ min: 1 })), foto: FOTO })),
    recordings: arr(obj({ id: str({ pattern: RE.id }), brand: str({ pattern: RE.id }), title: str({ min: 1 }), start: str({ pattern: /^\d{4}-\d{2}-\d{2}/ }), status: nul(str({ min: 1 })) })),
    gravacoes: arr(obj({ id: str({ pattern: RE.id }), brand: str({ pattern: RE.id }), title: str({ min: 1 }), start: str({ pattern: /^\d{4}-\d{2}-\d{2}/ }) })),
    dates: arr(obj({ id: str({ pattern: /^[a-z0-9-]{1,40}$/ }), date: str({ pattern: RE.date }), name: str({ min: 1 }), idea: str(), brands: arr(str({ pattern: RE.id })) })),
    datesOpen: int({ min: 0 }),
    ideas: arr(obj({ brand: nul(str({ pattern: RE.id })), origem: str({ pattern: /^(meme:\d{1,30}|(ideia|pauta|link):[0-9a-f]{16}|cliente:[0-9a-f]{32})$/ }), titulo: str({ min: 1 }), nota: nul(str({ min: 1 })), link: nul(str({ pattern: RE.https })) })),
    used: arr(str({ pattern: /^[0-9a-f]{32}\|(data|meme|ideia|pauta|cliente|link|video):/ })),
    guardados: arr(GUARDADO), perfis: arr(PERFIL), enquetes: arr(ENQUETE), atualizando: bool,
    best: arr(obj({ brand: str({ pattern: RE.id }), id: str({ min: 1 }), title: str({ min: 1 }), tipo: MET_TYPE, views: int({ min: 0 }), acima: nul(num({ min: 0 })), link: nul(str({ pattern: RE.https })) })),
    clash: arr(str({ min: 16 })),
  }),
  // 6.9.2 admin.php ?view=memes&brand=<key>; POST meme_voto (memes_buscar answers like adminTask)
  adminMemes: obj({ brand: str({ pattern: RE.id }), ideias: arr(MEME), pcLigado: bool,
    buscadores: arr(obj({ id: str({ min: 1 }), nome: str({ min: 1 }), sobre: str({ min: 1 }), motivo: nul(str({ min: 1 })) }), { min: 1 }),
    ordens: arr(obj({ id: str({ min: 1 }), nome: str({ min: 1 }), sobre: str({ min: 1 }) }), { min: 1 }),
    placar: arr(obj({ id: str({ min: 1 }), nome: str({ min: 1 }), gostou: int({ min: 0 }), total: int({ min: 1 }) })),
    busca: nul(obj({ id: str({ pattern: /^[0-9a-f]{16}$/ }), estado: str({ enum: TASK_STATES }), tema: str({ min: 1 }), passo: int({ min: 0 }), passos: arr(str({ min: 1 }), { min: 1 }),
      erro: nul(str({ min: 1 })), resultado: nul(str({ min: 1 })), at: str({ pattern: RE.datetime }) })) }),
  adminMemeVoto: obj({ result: lit('ok'), item: MEME }),
  // 6.9.2.9 admin.php ?view=ideias / ?view=banco; POST video_voto / busca_pronta (videos_buscar answers like adminTask)
  adminIdeias: obj({ baralho: arr(CARTAO, { max: 60 }), esperando: int({ min: 0 }), gostou: int({ min: 0 }), pcLigado: bool, brands: MARCAS, prontas: arr(PRONTA),
    buscas: arr(obj({ id: str({ pattern: /^[0-9a-f]{16}$/ }), estado: str({ enum: TASK_STATES }), nome: str({ min: 1 }), erro: nul(str({ min: 1 })), resultado: nul(str({ min: 1 })), at: str({ pattern: RE.datetime }) })),
    tipos: arr(obj({ id: str({ enum: VIDEO_TIPOS }), nome: str({ min: 1 }), sobre: str({ min: 1 }), campo: nul(str({ min: 1 })) }), { min: 1 }), categorias: arr(obj({ id: str({ min: 1 }), nome: str({ min: 1 }) }), { min: 1 }) }),
  adminBanco: obj({ brands: MARCAS, itens: arr(BANCO_ITEM) }),
  adminVideoVoto: obj({ result: lit('ok'), item: CARTAO }),
  adminProntas: obj({ result: lit('ok'), prontas: arr(PRONTA) }),
  // 6.9.6 admin.php ?view=pesquisa&brand=<key>; POST pauta_voto (pesquisa_buscar answers like adminTask)
  adminPesquisa: obj({ brand: str({ pattern: RE.id }), pautas: arr(PAUTA), tema: nul(str({ min: 1 })), semanal: bool, pcLigado: bool,
    relatorio: nul(obj({ tema: str({ min: 1 }), achados: arr(FONTE, { max: 40 }), avisos: arr(str({ min: 1 })), at: str({ pattern: RE.datetime }) })),
    busca: nul(obj({ id: str({ pattern: /^[0-9a-f]{16}$/ }), estado: str({ enum: TASK_STATES }), tema: str({ min: 1 }), passo: int({ min: 0 }), passos: arr(str({ min: 1 }), { min: 1 }),
      erro: nul(str({ min: 1 })), resultado: nul(str({ min: 1 })), at: str({ pattern: RE.datetime }) })) }),
  adminPautaVoto: obj({ result: lit('ok'), item: PAUTA }),
  // 6.9.7 admin.php ?view=fluxos: live state for the Fluxograma page
  adminFluxos: obj({
    cron: obj({ at: nul(str({ pattern: RE.datetime })), ok: bool }), pc: obj({ at: nul(str({ pattern: RE.datetime })), ok: bool }),
    n8n: obj({ at: nul(str({ pattern: RE.datetime })), ok: bool, chave: bool, acoes: arr(obj({ acao: str({ min: 1 }), at: str({ pattern: RE.datetime }) })) }),
    tarefas: obj(Object.fromEntries(['memes', 'pesquisa', 'n8n'].map((k) => [k, nul(obj({ id: str({ pattern: /^[0-9a-f]{16}$/ }), title: str({ min: 1 }), estado: str({ enum: TASK_STATES }), passo: int({ min: 0 }),
      passos: arr(str({ min: 1 }), { min: 1 }), erro: nul(str({ min: 1 })), at: str({ pattern: RE.datetime }) }))]))),
    esperando: obj({ memes: int({ min: 0 }), pautas: int({ min: 0 }) }),
    faltando: arr(obj({ id: str({ min: 1 }), texto: str({ min: 1 }) })),
  }),
  // 6.9.9 admin.php ?view=receitas; POST receita / receita_ligar / receita_rodar
  adminReceitas: obj({ receitas: arr(RECEITA), celular: bool, marcas: arr(obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }) })) }),
  adminReceita: obj({ result: lit('ok'), item: RECEITA }),
  adminPlano: obj({ result: lit('ok'), item: PIECE }), // also plano_cliente
  // 6.9.2 guardar / perfil / perfil_ativo, 6.11 enquete / enquete_marcar, 6.9.3.5 editar
  adminGuardar: obj({ result: lit('ok'), item: GUARDADO }),
  adminPerfil: obj({ result: lit('ok'), item: PERFIL }),
  adminEnquete: obj({ result: lit('ok'), item: ENQUETE }),
  adminEnqueteMarcar: obj({ result: lit('ok'), message: str({ min: 1 }), id: str({ pattern: RE.id }) }),
  adminEditar: obj({ result: lit('ok'), reaberto: bool, message: str({ min: 1 }), item: obj({ id: str({ pattern: RE.id }), title: str({ min: 1 }), caption: nul(str({ min: 1 })), start: nul(str({ pattern: /^\d{4}-\d{2}-\d{2}/ })),
    driveUrl: nul(str({ pattern: RE.https })), drive: nul(obj({ kind: str({ enum: ['file', 'folder'] }), id: str({ min: 1 }), resourceKey: nul(str({ min: 1 })) })), status: nul(str({ min: 1 })), approval: nul(str({ min: 1 })), approved: bool }) }), // also agendar
  // 6.9.2.11 admin.php ?view=cliente&brand=<key>: one client's page (lib/cliente.php)
  adminCliente: obj({ today: str({ pattern: RE.date }), brand: obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }) }), brands: MARCAS,
    conta: obj({ id: str({ pattern: RE.id }), name: str({ min: 1 }) }), ajustes: obj({ perWeek: int({ min: 0, max: 21 }), conectada: bool, numeros: bool }),
    semanas: arr(obj({ semana: str({ pattern: RE.date }), rascunhos: int({ min: 0 }), posts: int({ min: 0 }) }), { len: 4 }),
    etapas: arr(obj({ status: nul(str({ enum: ADMIN_STATUSES })), n: int({ min: 0 }) }), { len: ADMIN_STATUSES.length + 1 }),
    proximos: arr(obj({ id: str({ pattern: RE.id }), title: str({ min: 1 }), start: str({ pattern: /^\d{4}-\d{2}-\d{2}/ }), platforms: arr(str({ min: 1 })), status: nul(str({ min: 1 })), approval: nul(str({ min: 1 })), paused: bool,
      foto: FOTO, falta: arr(str({ enum: ['vídeo', 'arte', 'legenda', 'horário', 'aprovação'] })) })), proximosTotal: int({ min: 0 }),
    gravacoes: arr(obj({ id: str({ pattern: RE.id }), title: str({ min: 1 }), start: str({ pattern: /^\d{4}-\d{2}-\d{2}/ }), end: nul(str({ pattern: /./ })), status: nul(str({ min: 1 })), itens: int({ min: 0 }), feitos: int({ min: 0 }) })), gravacoesTotal: int({ min: 0 }),
    ideias: obj({ dele: int({ min: 0 }), livres: int({ min: 0 }), itens: arr(BANCO_ITEM) }),
    resultados: nul(obj({ de: str({ pattern: RE.date }), ate: str({ pattern: RE.date }), totais: obj({ posts: int({ min: 0 }), views: COUNT, interacoes: COUNT, seguidores: COUNT, seguidoresDelta: nul(int()) }),
      anterior: nul(obj({ posts: int({ min: 0 }), views: COUNT, interacoes: COUNT })),
      melhores: arr(obj({ id: str({ min: 1 }), title: str({ min: 1 }), publicado: str({ pattern: RE.datetime }), link: nul(str({ pattern: RE.https })), capa: bool, views: COUNT, interacoes: COUNT, post: nul(str({ pattern: RE.id })) })) })) }),
  // 6.10 admin.php ?view=revisao&semana=<Monday>
  adminRevisao: obj({ semana: str({ pattern: RE.date }), today: str({ pattern: RE.date }), marcas: arr(obj({
    key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }), feita: nul(str({ pattern: RE.datetime })), meta: int({ min: 0, max: 21 }),
    pecas: arr(obj({ id: str({ pattern: RE.id }), title: str({ min: 1 }), start: str({ pattern: /^\d{4}-\d{2}-\d{2}/ }), platforms: arr(str({ min: 1 })), status: nul(str({ min: 1 })), approval: nul(str({ min: 1 })), paused: bool,
      driveUrl: nul(str({ pattern: RE.https })), falta: arr(str({ enum: ['vídeo', 'arte', 'legenda', 'horário', 'aprovação'] })) })),
    rascunhos: arr(PIECE), gravacoes: arr(obj({ id: str({ pattern: RE.id }), title: str({ min: 1 }), start: str({ pattern: /^\d{4}-\d{2}-\d{2}/ }), status: nul(str({ min: 1 })) })),
    conflitos: arr(obj({ title: str({ min: 1 }), detail: str({ min: 1 }) })),
    resultados: nul(obj({ de: str({ pattern: RE.date }), ate: str({ pattern: RE.date }), posts: int({ min: 0 }), views: COUNT, interacoes: COUNT, melhor: nul(obj({ title: str({ min: 1 }), views: int({ min: 0 }), link: nul(str({ pattern: RE.https })) })) })),
  })) }),
  // 6.11 combinar.php: what Bruno asked this account (client). Never the draft's note, link or the other drafts.
  combinar: obj(COMBINAR),
  combinarResposta: obj({ result: str({ enum: ['ok', 'encerrada'] }), message: str({ min: 1 }), ...COMBINAR }),
  adminPlanoApagar: obj({ result: lit('ok'), id: str({ pattern: /^[0-9a-f]{16}$/ }) }),
  adminPlanoEnviar: obj({ result: str({ enum: ['ok', 'parcial'] }), enviadas: int({ min: 0 }), falhas: int({ min: 0 }), puladas: int({ min: 0 }) }),
  // 6.5 POST admin.php {action:"meta", brand, perWeek}
  adminMeta: obj({ result: str({ enum: ['ok'] }), item: obj({ brand: str({ pattern: RE.id }), perWeek: int({ min: 0, max: 21 }) }) }),
  // 6.2 admin.php ?view=quadro: every active account's posts by Notion Status (null column = no Status yet)
  adminBoard: obj({
    columns: arr(obj({
      status: nul(str({ enum: ADMIN_STATUSES })),
      items: arr(obj({
        id: str({ pattern: RE.id }), title: str({ min: 1 }), brand: str({ pattern: RE.id }), start: nul(str({ pattern: /./ })),
        platforms: arr(str({ min: 1 })), status: nul(str({ min: 1 })), approval: nul(str({ min: 1 })), paused: bool,
      })),
    }), { len: ADMIN_STATUSES.length + 1 }),
    brands: arr(obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }) })),
  }),
  // 6.3 admin.php ?view=hoje: Hoje + Precisa de você (admin only; Notion labels by design). banner.todo = needs + tasks.
  adminHoje: obj({
    today: str({ pattern: RE.date }),
    banner: obj({ posts: int({ min: 0 }), todo: int({ min: 0 }), urgent: int({ min: 0 }) }),
    kpis: arr(obj({ status: str({ enum: ADMIN_STATUSES }), count: int({ min: 0 }) }), { len: 4 }),
    posts: arr(obj({
      id: str({ pattern: RE.id }), title: str({ min: 1 }), brand: str({ pattern: RE.id }), start: str({ pattern: /./ }),
      platforms: arr(str({ min: 1 })), status: nul(str({ min: 1 })), approval: nul(str({ min: 1 })), paused: bool,
    })),
    recordings: arr(obj({
      id: str({ pattern: RE.id }), title: str({ min: 1 }), brand: str({ pattern: RE.id }), start: str({ pattern: /./ }),
      end: nul(str({ pattern: /./ })), status: nul(str({ min: 1 })),
    })),
    tasks: arr(obj({ id: str({ min: 1 }), title: str({ min: 1 }), brand: nul(str({ pattern: RE.id })), post: nul(str({ pattern: RE.id })), revisar: int({ min: 0 }) })),
    needs: arr(obj({
      kind: str({ enum: ['saude', 'travou', 'conflito', 'cota', 'mudou', 'agendar', 'atrasado', 'bloqueado', 'ajuste', 'pedido', 'ideia', 'enquete', 'stories'] }),
      key: str({ min: 1 }), title: str({ min: 1 }), detail: str({ min: 1 }), brand: nul(str({ pattern: RE.id })),
      notionUrl: nul(str({ pattern: RE.https })), to: nul(str({ pattern: /^\/admin/ })),
      when: nul(str({ pattern: /^\d{4}-\d{2}-\d{2}/ })), priority: str({ enum: ['urgente', 'hoje', 'depois'] }),
      fotos: arr(FOTO), vagas: int({ min: 0 }), tarefa: nul(obj({ id: str({ pattern: /^[0-9a-f]{16}$/ }), mao: bool })),
    })),
    saude: arr(obj({
      key: str({ enum: ['cron', 'pc', 'tarefas', 'notion', 'instagram'] }), state: str({ enum: ['ok', 'vermelho', 'desligado'] }), detail: str({ min: 1 }),
    }), { len: 5 }),
    brands: arr(obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }) })),
  }),
  // 6.5 admin.php ?view=datas: the year's draft dates with Bruno's answers (panel store); toSave = changes not in Notion yet
  adminDatas: obj({
    year: int({ min: 2026 }), done: int({ min: 0 }), toSave: int({ min: 0 }),
    dates: arr(DATA_ROW, { min: 1 }),
    brands: arr(obj({ key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }) })),
  }),
  // 6.5 POST admin.php {action:"data", id, decision, brands}
  adminData: obj({ result: str({ enum: ['ok'] }), item: DATA_ROW, done: int({ min: 0 }), total: int({ min: 1 }), toSave: int({ min: 0 }) }),
  // 6.5 POST admin.php {action:"datas_salvar"}: kept dates → Notion "Datas especiais"
  adminDatasSalvar: obj({ result: str({ enum: ['ok', 'parcial'] }), criadas: int({ min: 0 }), atualizadas: int({ min: 0 }),
    removidas: int({ min: 0 }), falhas: int({ min: 0 }), toSave: int({ min: 0 }) }),
  // 6.6 admin.php ?view=tarefas, POST tarefa / retomar
  adminTasks: obj({ tasks: arr(TASK), count: obj(Object.fromEntries(TASK_STATES.map((k) => [k, int({ min: 0 })]))) }),
  adminTask: obj({ result: str({ enum: ['ok'] }), task: TASK }),
  // 6.9 admin.php ?view=desempenho
  adminDesempenho: obj({
    periodo: obj({ tipo: str({ enum: ['7', '30', '90', 'semana', 'mes', 'mes_passado', 'livre'] }), de: str({ pattern: RE.date }), ate: str({ pattern: RE.date }),
      anteriorDe: str({ pattern: RE.date }), anteriorAte: str({ pattern: RE.date }) }),
    escopo: str({ enum: ['todos', 'organico', 'anuncios'] }),
    marcas: arr(obj({
      key: str({ pattern: RE.id }), name: str({ min: 1 }), color: str({ pattern: RE.color }), conectada: bool,
      acesso: str({ enum: ['ok', 'recusado', 'aguardando'] }), desde: nul(str({ pattern: RE.date })), atualizadoEm: nul(str({ pattern: RE.datetime })), manualEm: nul(str({ pattern: RE.datetime })),
      totais: nul(obj({ ...MET_SUM, reach: COUNT, seguidores: COUNT, seguidoresDelta: nul(int()), seguidoresDesde: nul(str({ pattern: RE.date })) })),
      anterior: nul(obj({ ...MET_SUM, reach: COUNT })),
      media: nul(obj(MET_SUM)),
      dias: arr(obj({ dia: str({ pattern: RE.date }), views: COUNT, seguidores: COUNT, posts: int({ min: 0 }), interacoes: COUNT })),
      tipos: arr(obj({ tipo: MET_TYPE, ...MET_SUM })),
      posts: arr(obj({
        id: str({ pattern: /^\d{5,30}$/ }), title: str({ min: 1 }), tipo: MET_TYPE, publicado: str({ pattern: RE.datetime }), link: nul(str({ pattern: RE.https })),
        capa: bool, watchMs: COUNT, acima: nul(num({ min: 0 })), views: COUNT, reach: COUNT, likes: COUNT, comments: COUNT, shares: COUNT, saves: COUNT,
        interacoes: COUNT, engajamento: nul(num({ min: 0 })),
      })),
      stories: nul(obj({ total: int({ min: 0 }), lidos: int({ min: 0 }), poucos: int({ min: 0 }), views: COUNT, replies: COUNT, shares: COUNT })),
    })),
  }),
  // 6.4 POST admin.php {action:"pausar", id, on}
  adminPause: obj({ result: str({ enum: ['ok'] }), message: str({ min: 1 }), item: obj({ id: str({ pattern: RE.id }), paused: bool }) }),
  adminStatus: obj({ result: str({ enum: ['ok'] }), message: str({ min: 1 }), item: obj({ id: str({ pattern: RE.id }), status: str({ enum: ADMIN_STATUSES }), approved: bool }) }),
  reschedule: obj({
    result: str({ enum: ['ok', 'ja_pedido', 'nao_remarcavel'] }),
    message: str({ min: 1 }),
    item: nul(obj({ ...recordingSummary.props })),
  }),
  // 4.1 GET board.php: the Andamento board. Columns always in this order; para_aprovar also holds the answered ones
  // (aprovado / ajuste_pedido); late only on posts still waiting. recordings = the next 14 days.
  board: obj({
    today: str({ pattern: RE.date }),
    columns: arr(obj({
      status: str({ enum: ['gravacao', 'em_producao', 'para_aprovar', 'agendado', 'publicado'] }),
      items: arr(obj({ ...postSummary.props, late: { ...bool, optional: true } })),
    }), { len: 5 }),
    stories: arr(obj({ brand: str({ pattern: RE.id }), total: int({ min: 1 }), posted: int({ min: 0 }) })), // 6.9.5.4 this week, per brand
    recordings: arr(recordingSummary),
    meta,
  }),
  // 4.1 GET avisos.php: the bell. pending = waiting for this client's answer (up to 7 days late; stories out).
  // news = the last 30 days, newest first; detail = "confirmar" | "manter" (respondido) or a suggestion status (sugestao).
  avisos: obj({
    today: str({ pattern: RE.date }),
    pending: arr(obj({ ...postSummary.props, late: bool })),
    news: arr(obj({
      kind: str({ enum: ['agendada', 'remarcada', 'lembrete', 'respondido', 'publicado', 'sugestao'] }),
      at: str({ pattern: RE.datetime }),
      detail: nul(str({ enum: ['confirmar', 'manter', ...SUGGESTION_STATUS] })),
      item: { oneOf: {
        post: obj({ ...postSummary.props, publishedUrl: nul(str({ pattern: RE.https })) }),
        recording: recordingSummary,
        suggestion: obj({
          kind: lit('suggestion'), id: str({ pattern: RE.id }), brand: str({ pattern: RE.id }), title: str({ min: 1 }),
          status: nul(str({ enum: SUGGESTION_STATUS })),
        }),
      } },
    })),
    meta,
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
      drive: nul(obj({
        kind: str({ enum: ['file', 'folder'] }),
        id: str({ pattern: /^[A-Za-z0-9_-]+$/ }),
        resourceKey: nul(str({ pattern: /^[A-Za-z0-9_-]+$/ })),
      })),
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
    field: { ...str({ enum: ['text', 'link', 'date', 'time', 'options'] }), optional: true }, // date = 2.4 options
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
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) { errs.push(`${path}: esperado número`); break }
      if (schema.min !== undefined && value < schema.min) errs.push(`${path}: menor que ${schema.min}`)
      break
    case 'array':
      if (!Array.isArray(value)) { errs.push(`${path}: esperado lista`); break }
      if (schema.len !== undefined && value.length !== schema.len) errs.push(`${path}: esperado ${schema.len} itens`)
      value.forEach((v, i) => validate(v, schema.items, `${path}[${i}]`, errs))
      break
    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) { errs.push(`${path}: esperado objeto`); break }
      if (schema.keys) { // a map: every key matches schema.keys, every value schema.values
        for (const [k, v] of Object.entries(value)) {
          if (!schema.keys.test(k)) errs.push(`${path}.${k}: chave fora do padrão`)
          validate(v, schema.values, `${path}.${k}`, errs)
        }
        break
      }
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
