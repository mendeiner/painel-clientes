// Fake data and answers of steps 6.9.2 (guardados, perfis), 6.9.3 (manual task, editar), 6.10 (revisão) and 6.11 (combinar), in
// their own file. Same rules as public/api/lib/{referencias,edicao,revisao,combinar}.php. `apply` changes the fake data (mock server).
import { CLIENTS, ENQUETES, ERRORS, GUARDADOS, METAS, MOCK_BUSY, MOCK_TASKS, MOCK_TODAY, PAUSED, PERFIS, PLANO, POSTS, RECORDINGS,
  accountBrands, addDays, buildAdminHoje, buildAdminItem, isMonday, mondayOf, planoPublic } from './fixtures-data.mjs'

const ID = /^[0-9a-f]{16}$/
const NOW = `${MOCK_TODAY}T10:05:00-03:00`
const ok = (body) => ({ status: 200, body: { result: 'ok', ...body } })
const bad = { status: 400, body: ERRORS[400] }
const gone = { status: 404, body: ERRORS[404] }
const e422 = (field) => ({ status: 422, body: { ...ERRORS[422], field } })
const e409 = (message) => ({ status: 409, body: { error: 'conflito', message } })
const brands = () => CLIENTS.filter((c) => c.conta === null && c.icsToken && c.active).flatMap((c) => accountBrands(c.id))
const isBrand = (k) => brands().some((b) => b.key === k)
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const text = (v, max, need = true) => { const t = typeof v === 'string' ? v.trim() : ''; return (need && !t) || t.length > max ? null : t }
let seq = 0x50
const newId = () => `00000000000000${(seq++).toString(16)}`

// ── 6.9.2 ────────────────────────────────────────────────────────────────────────────────────────────────────────────
const LINK = /^https?:\/\/(?:[\w-]+\.)*(instagram|tiktok|youtube|pinterest|youtu|pin|google)\.(?:com|be|it)(\/\S*)?$/
const REDE = { instagram: 'instagram', tiktok: 'tiktok', youtube: 'youtube', youtu: 'youtube', pinterest: 'pinterest', pin: 'pinterest', google: 'drive' }
function parsePerfil(link) {
  const m = /^https?:\/\/(?:www\.|m\.)?(youtube|tiktok|instagram)\.com\/([^?#]*)/.exec(String(link).trim())
  if (!m) return null
  const path = m[2].replace(/\/$/, '')
  if (m[1] === 'youtube') { const y = /^(@[\w.-]{3,30}|channel\/UC[\w-]{22})(\/(shorts|videos|featured))?$/.exec(path); return y ? ['youtube', y[1].startsWith('@') ? y[1].toLowerCase() : y[1], `https://www.youtube.com/${y[1]}`] : null }
  if (m[1] === 'tiktok') { const t = /^@([\w.]{2,24})$/.exec(path); return t ? ['tiktok', t[1].toLowerCase(), `https://www.tiktok.com/@${t[1].toLowerCase()}`] : null }
  const i = /^([\w.]{1,30})(\/reels)?$/.exec(path)
  return i && !['p', 'reel', 'reels', 'tv', 'stories', 'explore', 'accounts', 'direct'].includes(i[1]) ? ['instagram', i[1].toLowerCase(), `https://www.instagram.com/${i[1].toLowerCase()}/`] : null
}

// ── 6.11 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const ideiaPublic = (r) => ({ id: r.id, brand: r.brand, titulo: r.ideia, formato: r.formato, semana: r.semana, dia: r.dia, texto: r.clienteTexto, estado: r.cliente, comentario: r.clienteNota })
/** GET combinar.php */
export function buildCombinar(login) {
  const mine = new Set(accountBrands(login).map((b) => b.key))
  return {
    ideias: PLANO.filter((r) => !r.post && r.cliente && mine.has(r.brand)).sort((a, b) => cmp(a.semana, b.semana)).map(ideiaPublic),
    enquetes: ENQUETES.filter((e) => mine.has(e.brand) && ['aberta', 'respondida'].includes(e.estado)).map((e) => ({ ...e })),
  }
}
/** POST combinar.php */
export function buildCombinarResposta(login, body, { apply = false } = {}) {
  const mine = new Set(accountBrands(login).map((b) => b.key))
  if (!ID.test(body?.id ?? '') || !['ideia', 'enquete'].includes(body.tipo)) return bad
  const list = body.tipo === 'ideia' ? PLANO : ENQUETES
  const at = list.findIndex((x) => x.id === body.id)
  const r = list[at]
  if (!r || !mine.has(r.brand) || (body.tipo === 'ideia' && !r.cliente)) return { status: 403, body: ERRORS['403-permissao'] }
  const done = (next, message) => {
    list[at] = next
    const out = { status: 200, body: { result: 'ok', message, ...buildCombinar(login) } }
    if (!apply) list[at] = r
    return out
  }
  const closed = { status: 200, body: { result: 'encerrada', message: 'O Bruno já seguiu com isso. Se mudou alguma coisa, fale com ele no WhatsApp.', ...buildCombinar(login) } }
  if (body.tipo === 'ideia') {
    if (!['aprovada', 'ajuste'].includes(body.resposta)) return bad
    const nota = text(body.comentario, 500, body.resposta === 'ajuste')
    if (nota === null) return e422('text')
    if (r.post) return closed
    return done({ ...r, cliente: body.resposta, clienteNota: nota || null }, body.resposta === 'aprovada' ? 'Ideia aprovada. O Bruno já ficou sabendo.' : 'Pedido enviado. O Bruno vai trazer outra versão.')
  }
  const n = body.opcao
  if (!Number.isInteger(n) || n < -1 || n >= r.opcoes.length) return bad
  const nota = text(body.comentario, 500, n === -1)
  if (nota === null) return e422('text')
  if (!['aberta', 'respondida'].includes(r.estado)) return closed
  return done({ ...r, estado: 'respondida', escolha: n, comentario: nota || null },
    n === -1 ? 'Resposta enviada. O Bruno vai mandar outros horários.' : 'Horário escolhido. A gravação só fica marcada quando o Bruno confirmar.')
}

function taken(start, minutes) {
  const a = new Date(start).getTime()
  const b = a + minutes * 60e3
  const hit = [...RECORDINGS.filter((r) => r.start && r.status !== 'Cancelada'), ...MOCK_BUSY].find((r) => {
    const s = new Date(r.start.length === 10 ? `${r.start}T00:00:00-03:00` : r.start).getTime()
    const e = r.end ? new Date(r.end.length === 10 ? `${r.end}T23:59:00-03:00` : r.end).getTime() : s + 2 * 3600e3
    return s < b && a < e
  })
  return hit?.title ?? null
}

/** Every new POST action of admin.php. null = not one of these. */
export function buildAdminNovo(body, { apply = false, today = MOCK_TODAY } = {}) {
  const a = body?.action
  const swap = (list, i, next) => { if (apply) { if (i < 0) list.unshift(next); else list[i] = next } }
  if (a === 'guardar') {
    if (body.brand !== null && !isBrand(body.brand)) return gone // null = every brand (6.9.2.9)
    const m = LINK.exec(String(body.link ?? '').trim())
    if (!m) return e422('link')
    const nota = text(body.nota ?? '', 300, false)
    if (nota === null) return e422('text')
    const link = String(body.link).trim().replace(/^http:/, 'https:').replace(/[?#].*$/, '').replace(/\/$/, '')
    const i = GUARDADOS.findIndex((g) => g.brand === body.brand && g.link === link)
    const item = { id: GUARDADOS[i]?.id ?? newId(), brand: body.brand, link, rede: REDE[m[1]], nota: nota || null, at: NOW, usada: GUARDADOS[i]?.usada ?? false }
    swap(GUARDADOS, i, item)
    return ok({ item })
  }
  if (a === 'perfil') {
    if (!isBrand(body.brand)) return gone
    const p = parsePerfil(body.link ?? '')
    if (!p) return e422('link')
    const i = PERFIS.findIndex((x) => x.brand === body.brand && x.rede === p[0] && x.nome === p[1])
    const item = { ...(PERFIS[i] ?? { id: newId(), brand: body.brand, rede: p[0], nome: p[1], link: p[2], lido: null, videos: null, erro: null }), ativo: true }
    swap(PERFIS, i, item)
    return ok({ item })
  }
  if (a === 'guardar_apagar' || a === 'perfil_apagar') {
    if (!ID.test(body.id ?? '')) return bad
    const list = a === 'perfil_apagar' ? PERFIS : GUARDADOS
    const i = list.findIndex((x) => x.id === body.id)
    if (apply && i >= 0) list.splice(i, 1)
    return ok({ id: body.id })
  }
  if (a === 'perfil_ativo') {
    const i = PERFIS.findIndex((x) => x.id === body.id)
    if (typeof body.on !== 'boolean') return bad
    if (i < 0) return gone
    const item = { ...PERFIS[i], ativo: body.on }
    swap(PERFIS, i, item)
    return ok({ item })
  }
  if (a === 'tarefa_feito') {
    const i = MOCK_TASKS.findIndex((x) => x.id === body.id)
    if (i < 0) return gone
    const t = MOCK_TASKS[i]
    if (t.estado === 'feito' || t.estado === 'rodando' || (!t.manual && ['memes', 'pesquisa', 'n8n', 'videos'].includes(t.tipo))) return e409('Esta tarefa não está disponível para essa ação.')
    const task = { ...t, estado: 'feito', passo: t.passos.length, erro: null, espera: null, log: [...t.log, { at: NOW, passo: t.passos.length, texto: 'Feita por você.' }], at: NOW }
    swap(MOCK_TASKS, i, task)
    return ok({ task })
  }
  if (a === 'plano_cliente') {
    if (!ID.test(body.id ?? '') || typeof body.on !== 'boolean') return bad
    const i = PLANO.findIndex((r) => r.id === body.id)
    if (i < 0) return gone
    if (PLANO[i].post || PLANO[i].semana < mondayOf(today)) return e409('Esta peça já foi para o Notion ou a semana passou. Atualize a página.')
    const t = text(body.texto ?? '', 500, false)
    if (t === null) return e422('text')
    const row = { ...PLANO[i], cliente: body.on ? 'enviada' : null, clienteTexto: body.on ? t || null : PLANO[i].clienteTexto, clienteNota: null }
    swap(PLANO, i, row)
    return ok({ item: planoPublic(row) })
  }
  if (a === 'enquete') {
    if (!isBrand(body.brand)) return gone
    const titulo = text(body.titulo, 80)
    if (!titulo) return e422('text')
    if (!Number.isInteger(body.minutos) || body.minutos < 15 || body.minutos > 720) return e422('time')
    const list = Array.isArray(body.opcoes) ? [...new Set(body.opcoes)] : []
    if (list.length < 2 || list.length > 6 || list.some((o) => !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(o))) return e422('options')
    const opcoes = list.map((o) => `${o}:00-03:00`).sort()
    if (opcoes.some((o) => o <= NOW)) return e422('date')
    for (const o of opcoes) { const w = taken(o, body.minutos); if (w) return e409(`${o.slice(8, 10)}/${o.slice(5, 7)} às ${o.slice(11, 16)} choca com "${w}". Troque esse horário.`) }
    const item = { id: newId(), brand: body.brand, titulo, minutos: body.minutos, endereco: text(body.endereco ?? '', 300, false) || null, opcoes, estado: 'aberta', escolha: null, comentario: null, at: NOW }
    if (apply) { ENQUETES.forEach((e) => { if (e.brand === body.brand && e.estado === 'aberta') e.estado = 'cancelada' }); ENQUETES.unshift(item) }
    return ok({ item })
  }
  if (a === 'enquete_cancelar' || a === 'enquete_marcar') {
    const i = ENQUETES.findIndex((e) => e.id === body.id)
    if (i < 0) return gone
    const e = ENQUETES[i]
    if (a === 'enquete_cancelar') { swap(ENQUETES, i, { ...e, estado: 'cancelada' }); return ok({ id: e.id }) }
    if (e.estado !== 'respondida' || e.escolha < 0) return e409('Esta pergunta não está mais esperando você marcar.')
    const start = e.opcoes[e.escolha]
    const id = '0000000000000000000000000000ce01'
    if (apply) {
      e.estado = 'marcada'
      RECORDINGS.push({ id, client: e.brand, title: e.titulo, start, end: new Date(new Date(start).getTime() + (e.minutos - 180) * 60e3).toISOString().slice(0, 19) + '-03:00', status: 'Confirmada', address: e.endereco })
    }
    return ok({ message: 'Gravação marcada. O cliente já vê a data no painel.', id })
  }
  if (a === 'revisao_ordem') {
    const keys = brands().map((b) => b.key)
    if (!Array.isArray(body.marcas) || body.marcas.length !== keys.length || keys.some((k) => !body.marcas.includes(k))) return bad
    if (apply) ORDEM.splice(0, ORDEM.length, ...body.marcas)
    return ok({})
  }
  if (a === 'revisao_feita') {
    if (!isBrand(body.brand) || typeof body.on !== 'boolean' || !isMonday(body.semana ?? '')) return bad
    if (apply) { if (body.on) FEITAS.set(`${body.brand}|${body.semana}`, NOW); else FEITAS.delete(`${body.brand}|${body.semana}`) }
    return ok({})
  }
  if (a === 'editar') return edit(body, apply)
  if (a === 'agendar') return schedule(body, apply)
  return null
}

const FIELD = { title: 'title', caption: 'caption', date: 'date', driveUrl: 'driveUrl' }
function edit(body, apply) {
  const { antes, novo } = body
  if (!/^[0-9a-f]{32}$/.test(body.id ?? '') || !antes || !novo || !Object.keys(novo).length || Object.keys(novo).some((k) => !FIELD[k] || !(k in antes))) return bad
  const p = POSTS.find((x) => x.id === body.id && x.client)
  if (!p) return gone
  const want = {}
  for (const [k, v] of Object.entries(novo)) {
    if (k === 'title') { want.title = text(v, 200); if (!want.title) return e422('text') }
    if (k === 'caption') { want.caption = text(v ?? '', 2200, false); if (want.caption === null) return e422('text'); want.caption ||= null }
    if (k === 'driveUrl') { if (v && !LINK.test(v)) return e422('link'); want.driveUrl = v || null }
    if (k === 'date') { if (v && !/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2})?$/.test(v)) return e422('date'); want.date = v ? (v.length === 10 ? v : `${v}:00-03:00`) : null }
  }
  for (const k of Object.keys(want)) if ((antes[k] ?? null) !== (p[k] || null)) return e409('Alguém mudou este post no Notion. Mostrei a versão nova: confira e edite de novo.')
  const moves = 'date' in want || 'driveUrl' in want
  if (moves && ['Publicado', 'Medido'].includes(p.status)) return e409('Este post já saiu. A data e o vídeo não mudam mais.')
  const reaberto = 'driveUrl' in want && (['Aprovado', 'Agendado'].includes(p.status) || (p.status === 'Para aprovar' && p.approval === 'Aprovado'))
  const was = { ...p }
  Object.assign(p, want, reaberto ? { status: 'Para aprovar', approval: null, answeredAt: null } : {})
  const it = buildAdminItem(p.id).item
  if (!apply) Object.assign(p, was)
  return ok({ reaberto, message: reaberto ? 'Salvo. Como mudou o vídeo, o post voltou para aprovação. Se já estava agendado, volta para a agenda sozinho quando for aprovado.' : 'Salvo. O Notion já está atualizado.',
    item: editItem(it) })
}
const editItem = (it) => ({ id: it.id, title: it.title, caption: it.caption, start: it.start, driveUrl: it.driveUrl, drive: it.drive, status: it.status, approval: it.approval, approved: it.approved })

/** Bruno's "Agendar": date + Status Agendado, only for an approved post. */
function schedule(body, apply) {
  if (!/^[0-9a-f]{32}$/.test(body.id ?? '') || !('antes' in body)) return bad
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(body.date ?? '')) return e422('date')
  const p = POSTS.find((x) => x.id === body.id && x.client)
  if (!p) return gone
  if (['Publicado', 'Medido'].includes(p.status) || p.publishedUrl) return e409('Este post já saiu. A data não muda mais.')
  if ((p.date ?? null) !== body.antes) return e409('Alguém mudou este post no Notion. Mostrei a versão nova: confira e agende de novo.')
  if (!buildAdminItem(p.id).item.approved) return e409('Este post ainda não está aprovado. Nada foi agendado.')
  const date = `${body.date}:00-03:00`
  if (Date.parse(date) <= Date.parse(NOW)) return { status: 422, body: { error: 'entrada_invalida', message: 'Esse horário já passou. Escolha outro.', field: 'date' } }
  const was = { ...p }
  Object.assign(p, { date, status: 'Agendado' })
  const it = buildAdminItem(p.id).item
  if (!apply) Object.assign(p, was)
  return ok({ reaberto: false, message: `Agendado para ${date.slice(8, 10)}/${date.slice(5, 7)} às ${date.slice(11, 16)}. O Notion já está atualizado.`, item: editItem(it) })
}

// ── 6.10 ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
const ORDEM = []
const FEITAS = new Map()
export function missing(p) {
  if (['Publicado', 'Medido'].includes(p.status)) return []
  const story = p.storiesTotal != null || p.platforms.join() === 'IG Story'
  return [!p.driveUrl && (p.platforms.join() === 'IG Feed' ? 'arte' : 'vídeo'), !story && !p.caption && 'legenda', p.date.length === 10 && 'horário',
    !['Aprovado', 'Agendado', 'Publicado', 'Medido'].includes(p.status) && p.approval !== 'Aprovado' && 'aprovação'].filter(Boolean)
}
export function buildAdminRevisao({ semana = null, today = MOCK_TODAY } = {}) {
  semana ??= addDays(mondayOf(today), 7)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(semana) || !isMonday(semana)) return bad
  const inWeek = (d) => d && d.slice(0, 10) >= semana && d.slice(0, 10) < addDays(semana, 7)
  const needs = buildAdminHoje({ full: true }).needs
  const pos = (k) => (ORDEM.includes(k) ? ORDEM.indexOf(k) : 99)
  const T = CLIENTS[0].id
  return { status: 200, body: { semana, today, marcas: brands().sort((a, b) => pos(a.key) - pos(b.key) || cmp(a.name, b.name)).map((b) => ({
    ...b, feita: FEITAS.get(`${b.key}|${semana}`) ?? null, meta: METAS.get(b.key) ?? 0,
    pecas: POSTS.filter((p) => p.client === b.key && inWeek(p.date)).sort((x, y) => cmp(x.date, y.date)).map((p) => ({ id: p.id, title: p.title, start: p.date, platforms: p.platforms,
      status: p.status ?? null, approval: p.approval ?? null, paused: PAUSED.has(p.id), driveUrl: p.driveUrl || null, falta: missing(p) })),
    rascunhos: PLANO.filter((r) => !r.post && r.brand === b.key && r.semana === semana).map(planoPublic),
    gravacoes: RECORDINGS.filter((r) => r.client === b.key && inWeek(r.start)).map((r) => ({ id: r.id, title: r.title, start: r.start, status: r.status ?? null })),
    conflitos: needs.filter((n) => n.brand === b.key && ['conflito', 'cota'].includes(n.kind) && inWeek(n.when)).map((n) => ({ title: n.title, detail: n.detail })),
    resultados: b.key === T ? { de: '2026-11-30', ate: '2026-12-06', posts: 3, views: 18200, interacoes: 640, melhor: { title: 'Teste: prova de roupa', views: 12400, link: 'https://www.instagram.com/p/EXEMPLO-TOPO/' } } : null,
  })) } }
}
