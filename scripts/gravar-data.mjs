// Fake data and answers of step 6.9.2.10 Dia de gravação. Same rules as public/api/lib/gravar.php.
import { ERRORS, MOCK_TODAY, PLANO, POSTS, RECORDINGS, buildAdminItem, mondayOf, planoFormat, planoWhen, recAhead } from './fixtures-data.mjs'

const DEPOIS = ['Em produção', 'Para aprovar', 'Aprovado', 'Agendado', 'Publicado', 'Medido']
export const GRAVADOS = new Map() // post id → true | false
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
const bad = { status: 400, body: ERRORS[400] }
const gone = { status: 404, body: ERRORS[404] }

function itens(rec) {
  const key = (i) => `${i.quando ?? i.semana ?? '9999'}|${i.titulo}|${i.id}`
  return [
    ...PLANO.filter((r) => !r.post && r.gravacao === rec.id && r.brand === rec.client).map((r) => ({ id: r.id, de: 'rascunho', titulo: r.ideia, formato: r.formato, semana: r.semana, quando: planoWhen(r), nota: r.nota, link: r.link, origem: r.origem, status: null, feito: r.material === true })),
    ...POSTS.filter((p) => p.recording === rec.id && planoFormat(p) !== undefined).map((p) => {
      const r = PLANO.find((x) => x.post === p.id)
      return { id: p.id, de: 'post', titulo: p.title, formato: r?.formato ?? planoFormat(p), semana: p.date ? mondayOf(p.date.slice(0, 10)) : null, quando: p.date ?? null, nota: r?.nota ?? null, link: r?.link ?? null, origem: r?.origem ?? null, status: p.status ?? null,
        feito: GRAVADOS.get(p.id) ?? (r?.material === true || DEPOIS.includes(p.status)) }
    }),
  ].sort((a, b) => cmp(key(a), key(b)))
}
const escolha = (rec) => (!recAhead(rec) ? null : PLANO.filter((r) => !r.post && r.brand === rec.client && (r.semana >= mondayOf(MOCK_TODAY) || r.gravacao === rec.id))
  .sort((a, b) => (a.material === true) - (b.material === true) || cmp(a.semana, b.semana))
  .map((r) => ({ id: r.id, titulo: r.ideia, formato: r.formato, semana: r.semana, origem: r.origem, temMaterial: r.material === true, aqui: r.gravacao === rec.id, outra: r.gravacao && r.gravacao !== rec.id ? RECORDINGS.find((x) => x.id === r.gravacao)?.start ?? null : null })))

/** view=item: a recording also carries what to film and what can be chosen. */
export function buildAdminItemFull(id) {
  const it = buildAdminItem(id)
  if (it?.kind !== 'recording') return it
  const rec = RECORDINGS.find((r) => r.id === id)
  const { notionUrl, ...item } = it.item
  return { ...it, item: { ...item, itens: itens(rec), escolha: escolha(rec), notionUrl } }
}

/** POST gravar_escolher / gravado. null = not one of these. */
export function buildAdminGravar(body, { apply = false } = {}) {
  if (!['gravar_escolher', 'gravado'].includes(body?.action)) return null
  const rec = RECORDINGS.find((r) => r.id === (body.action === 'gravado' ? body.gravacao : body.id))
  if (!rec) return gone
  if (body.action === 'gravar_escolher') {
    if (!Array.isArray(body.por) || !Array.isArray(body.tirar)) return bad
    if (!recAhead(rec)) return { status: 409, body: { error: 'conflito', message: 'Esta gravação já passou.' } }
    const was = PLANO.map((r) => r.gravacao)
    for (const r of PLANO) {
      if (r.post || r.brand !== rec.client) continue
      if (body.por.includes(r.id)) r.gravacao = rec.id
      else if (body.tirar.includes(r.id) && r.gravacao === rec.id) r.gravacao = null
    }
    const out = { status: 200, body: { result: 'ok', itens: itens(rec), escolha: escolha(rec), presas: [] } }
    if (!apply) PLANO.forEach((r, i) => { r.gravacao = was[i] })
    return out
  }
  if (typeof body.on !== 'boolean') return bad
  const i = itens(rec).find((x) => x.id === body.id)
  if (!i) return gone
  if (apply) { if (i.de === 'post') GRAVADOS.set(i.id, body.on); else PLANO.find((r) => r.id === i.id).material = body.on }
  return { status: 200, body: { result: 'ok', item: { id: body.id, feito: body.on } } }
}
