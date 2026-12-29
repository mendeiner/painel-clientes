// Fake answer of step 6.9.2.11 Página do cliente (admin.php ?view=cliente&brand=<key>). Same rules as public/api/lib/cliente.php.
import { CLIENTS, ERRORS, METAS, MOCK_TODAY, NUMEROS, PAUSED, PLANO, POSTS, RECORDINGS, accountBrands, addDays, buildAdminBoard, buildAdminClients, buildAdminDesempenho, mondayOf, postFoto, recAhead } from './fixtures-data.mjs'
import { missing } from './combinar-data.mjs'
import { buildAdminItemFull } from './gravar-data.mjs'
import { buildAdminBanco } from './ideias-data.mjs'

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
export function buildAdminCliente(key, today = MOCK_TODAY) {
  if (typeof key !== 'string' || !/^[0-9a-f]{32}$/.test(key)) return { status: 400, body: ERRORS[400] }
  const board = buildAdminBoard(today)
  const brand = board.brands.find((b) => b.key === key)
  if (!brand) return { status: 404, body: ERRORS[404] }
  const conta = CLIENTS.find((c) => c.conta === null && accountBrands(c.id).some((b) => b.key === key))
  const mine = POSTS.filter((p) => p.client === key)
  const next = mine.filter((p) => p.date && p.date.slice(0, 10) >= today).sort((a, b) => cmp(a.date, b.date))
  const ahead = RECORDINGS.filter((r) => r.client === key && recAhead(r)).sort((a, b) => cmp(a.start, b.start))
  const bank = buildAdminBanco().body.itens
  const own = bank.filter((i) => i.brand === key && !i.usos.some((u) => u.brand === key))
  const free = bank.filter((i) => i.brand === null && !i.usos.length)
  const met = buildAdminDesempenho({ periodo: '30' }).body
  const m = met.marcas.find((x) => x.key === key)
  const pick = (t) => t && { posts: t.posts, views: t.views, interacoes: t.interacoes }
  return { status: 200, body: {
    today, brand, brands: board.brands, conta: { id: conta.id, name: conta.name },
    ajustes: { perWeek: METAS.get(key) ?? 0, conectada: buildAdminClients().clients.flatMap((c) => c.brands).find((b) => b.key === key).conectada, numeros: NUMEROS.has(key) },
    semanas: [0, 1, 2, 3].map((i) => {
      const semana = addDays(mondayOf(today), 7 * i)
      return { semana, rascunhos: PLANO.filter((r) => !r.post && r.brand === key && r.semana === semana).length, posts: mine.filter((p) => p.date && mondayOf(p.date.slice(0, 10)) === semana).length }
    }),
    etapas: board.columns.map((c) => ({ status: c.status, n: c.items.filter((i) => i.brand === key).length })),
    proximos: next.slice(0, 8).map((p) => ({ id: p.id, title: p.title, start: p.date, platforms: p.platforms, status: p.status ?? null, approval: p.approval ?? null, paused: PAUSED.has(p.id), foto: postFoto(p), falta: missing(p) })),
    proximosTotal: next.length,
    gravacoes: ahead.slice(0, 5).map((r) => {
      const { itens } = buildAdminItemFull(r.id).item
      return { id: r.id, title: r.title, start: r.start, end: r.end ?? null, status: r.status ?? null, itens: itens.length, feitos: itens.filter((i) => i.feito).length }
    }),
    gravacoesTotal: ahead.length,
    ideias: { dele: own.length, livres: free.length, itens: [...own, ...free].slice(0, 6) },
    resultados: m?.conectada ? { de: met.periodo.de, ate: met.periodo.ate, totais: { ...pick(m.totais), seguidores: m.totais.seguidores, seguidoresDelta: m.totais.seguidoresDelta }, anterior: pick(m.anterior),
      melhores: [...m.posts].sort((x, y) => y.views - x.views).slice(0, 3).map((p, i) => ({ id: p.id, title: p.title, publicado: p.publicado, link: p.link, capa: p.capa, views: p.views, interacoes: p.interacoes,
        post: i === 0 ? mine.find((x) => x.status === 'Publicado')?.id ?? null : null })) } : null,
  } }
}
