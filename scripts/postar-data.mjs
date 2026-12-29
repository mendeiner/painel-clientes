// The mock's "Postar" (same answers as public/api/postar.php). Fictitious brands only.
const PART = 1048576
const MARCAS = [
  { key: '0000000000000000000000000000d101', name: 'Teste', color: '#1B3A6B' },
  { key: '0000000000000000000000000000d102', name: 'Teste B', color: '#7A3B12' },
]
const rows = new Map()
let n = 0
const sp = (ms) => new Date(ms - 3 * 3600e3).toISOString().slice(0, 16) + ':00-03:00'

const pub = (r) => ({ id: r.id, brand: r.brand, titulo: r.titulo, formato: r.formato ?? 'story', video: r.video, quando: r.quando, estado: r.estado, erro: r.erro ?? null, link: r.estado === 'no_ar' ? 'https://www.instagram.com/stories/teste/1/' : null, post: '0'.repeat(28) + r.id.slice(-4) })
const add = (r) => { const id = (++n).toString(16).padStart(16, '0'); rows.set(id, { id, recebido: 0, ...r }); return rows.get(id) }
add({ pronto: true, brand: MARCAS[0].key, titulo: 'Cardápio de teste', video: true, quando: '2026-12-08T09:00:00-03:00', estado: 'no_ar' })
add({ pronto: true, brand: MARCAS[1].key, titulo: '', video: false, quando: '2026-12-08T09:30:00-03:00', estado: 'falhou', erro: 'O Instagram não conseguiu processar o arquivo.' })

const bad = (status, message) => ({ status, body: { error: status === 409 ? 'conflito' : 'entrada_invalida', message } })

/** op = null (GET) | inicio | parte | fim | horario | cancelar. bytes = the size of the piece. */
export function mockPostar(op, { body, id, de, bytes, capa } = {}) {
  if (op === null) return { status: 200, body: { marcas: MARCAS, envios: [...rows.values()].filter((r) => r.pronto).sort((a, b) => b.quando.localeCompare(a.quando)).map(pub) } }
  if (op === 'parte') {
    const r = rows.get(id)
    if (!r) return bad(404, 'Não encontramos este item.')
    const k = capa ? 'temCapa' : 'recebido'
    if (de === (r[k] ?? 0)) r[k] = (r[k] ?? 0) + bytes
    return { status: 200, body: { recebido: r[k] } }
  }
  if (op === 'inicio') {
    const r = [...rows.values()].find((x) => x.key === body.key) ?? add({ key: body.key, brand: body.brand, titulo: body.titulo, tamanho: body.tamanho, formato: body.formato, capa: body.capa ?? 0 })
    if (!r.pronto) Object.assign(r, { brand: body.brand, titulo: body.titulo, pedido: body.quando, legenda: body.legenda ?? '' })
    return { status: 200, body: { id: r.id, recebido: r.recebido, capa: r.temCapa ?? 0, parte: PART } }
  }
  const r = rows.get(body.id)
  if (!r) return bad(404, 'Não encontramos este item.')
  if (op === 'cancelar') { rows.delete(r.id); return { status: 200, body: { id: r.id } } }
  if (op === 'fim') {
    if (r.recebido !== r.tamanho || (r.temCapa ?? 0) !== r.capa) return bad(409, 'O arquivo ainda não chegou inteiro.')
    Object.assign(r, { pronto: true, video: true, quando: r.pedido ? `${r.pedido}:00-03:00` : sp(Date.now()), estado: r.pedido ? 'agendado' : 'preparando' })
  } else Object.assign(r, { quando: body.quando ? `${body.quando}:00-03:00` : sp(Date.now()), estado: body.quando ? 'agendado' : 'preparando', erro: null })
  return { status: 200, body: { envio: pub(r) } }
}
