// 6.9: fake Desempenho numbers (Teste brands only), same shape and rules as painel_met_view() in public/api/lib/metricas.php.
// Everything is made up, from a fixed seed, so the preview and the tests always see the same page.
import { MOCK_TODAY, ERRORS, addDays, buildAdminClients } from './fixtures-data.mjs'

let SINCE // set on the first call (circular import): the panel "started collecting" here: older periods have no comparison
const TITLES = ['bastidores', 'antes e depois', 'dica rápida', 'novidade da semana', 'meme da segunda', 'equipe', 'pergunta do cliente', 'promoção', 'passo a passo', 'depoimento']
const TYPES = ['reel', 'carrossel', 'imagem', 'reel', 'meme']
const days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400e3) + 1
const round = (n, d = 2) => Number(n.toFixed(d))

function random(seed) {
  let s = seed
  return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296 }
}

/** Every fake piece of one connected brand, newest first. */
function pieces(n, name) {
  const rnd = random(77 + n * 1000)
  const out = []
  for (let d = SINCE, i = 0; d < MOCK_TODAY; d = addDays(d, 1 + Math.floor(rnd() * 3)), i++) {
    const tipo = TYPES[Math.floor(rnd() * TYPES.length)]
    const views = Math.round((900 + n * 700) * (0.5 + rnd()) * (tipo === 'reel' ? 2.2 : tipo === 'meme' ? 1.6 : 1) * (rnd() > 0.93 ? 5 : 1))
    const likes = Math.round(views * (0.03 + rnd() * 0.05))
    const ad = rnd() > 0.85 ? 1.6 : 1
    out.unshift({ id: `1790000000${n}${String(i).padStart(4, '0')}`, title: `${name}: ${tipo === 'meme' ? 'meme da segunda' : TITLES[i % TITLES.length].replace('meme da segunda', 'curiosidade')}`, tipo,
      publicado: `${d}T${['09', '12', '18', '19'][i % 4]}:00:00-03:00`, views, likes, comments: Math.round(likes * rnd() * 0.12), shares: Math.round(likes * rnd() * 0.2), saves: Math.round(likes * rnd() * 0.25),
      reach: Math.round(views * 0.7), watchMs: tipo === 'reel' ? 3000 + Math.round(rnd() * 9000) : null, tviews: Math.round(views * ad), tlikes: Math.round(likes * (ad > 1 ? 1.1 : 1)) })
  }
  return out
}

function numbers(p, escopo, access) {
  const ads = escopo === 'anuncios'
  const views = !access ? null : ads ? p.tviews - p.views : escopo === 'todos' ? p.tviews : p.views
  const likes = !access ? (ads ? null : p.likes) : ads ? p.tlikes - p.likes : escopo === 'todos' ? p.tlikes : p.likes
  const comments = ads ? (access ? 0 : null) : p.comments
  const [shares, saves, reach] = ads || !access ? [null, null, null] : [p.shares, p.saves, p.reach]
  const parts = [likes, comments, shares, saves].filter((x) => x !== null)
  const interacoes = parts.length ? parts.reduce((a, b) => a + b, 0) : null
  return { views, likes, comments, reach, shares, saves, interacoes, engajamento: views && interacoes !== null ? round((interacoes / views) * 100) : null }
}

function sum(list) {
  const out = { posts: list.length }
  for (const k of ['views', 'likes', 'comments', 'shares', 'saves', 'interacoes']) {
    const v = list.map((x) => x[k]).filter((x) => x !== null)
    out[k] = v.length ? v.reduce((a, b) => a + b, 0) : null
  }
  const w = list.filter((x) => x.engajamento !== null)
  const views = w.reduce((a, x) => a + x.views, 0)
  out.engajamento = views ? round((w.reduce((a, x) => a + x.interacoes, 0) / views) * 100) : null
  return out
}

function range(tipo, de, ate) {
  const t = MOCK_TODAY
  const y = addDays(t, -1)
  const m = `${t.slice(0, 7)}-01`
  let prev = null
  if (['7', '30', '90'].includes(tipo)) [de, ate] = [addDays(t, -Number(tipo)), y]
  else if (tipo === 'semana') { ate = addDays(t, -((new Date(`${t}T12:00:00Z`).getUTCDay() + 6) % 7) - 1); de = addDays(ate, -6) }
  else if (tipo === 'mes') [de, ate] = [m, y > m ? y : m]
  else if (tipo === 'mes_passado') {
    ate = addDays(m, -1); de = `${ate.slice(0, 7)}-01`
    const b = addDays(de, -1)
    prev = [`${b.slice(0, 7)}-01`, b]
  } else if (tipo !== 'livre' || !/^\d{4}-\d{2}-\d{2}$/.test(de ?? '') || !/^\d{4}-\d{2}-\d{2}$/.test(ate ?? '') || de > ate || ate > t || days(de, ate) > 366) return null
  prev ??= [addDays(de, -days(de, ate)), addDays(de, -1)]
  return { tipo, de, ate, anteriorDe: prev[0], anteriorAte: prev[1] }
}

/** GET admin.php ?view=desempenho → {status, body}. access false = Instagram refuses the insights. The last brands have no account. */
export function buildAdminDesempenho({ periodo = '30', escopo = 'todos', de = null, ate = null, access = true } = {}) {
  SINCE ??= addDays(MOCK_TODAY, -75)
  const r = range(periodo, de, ate)
  if (!r || !['todos', 'organico', 'anuncios'].includes(escopo)) return { status: 400, body: ERRORS[400] }
  const brands = buildAdminClients().clients.filter((c) => c.active).flatMap((c) => c.brands).map(({ key, name, color }) => ({ key, name, color }))
  const marcas = brands.map((b, n) => {
    if (n > 2) return { ...b, conectada: false, acesso: 'aguardando', desde: null, atualizadoEm: null, manualEm: null, totais: null, anterior: null, media: null, dias: [], tipos: [], posts: [], stories: null }
    const all = pieces(n, b.name)
    const inside = (a, z) => all.filter((p) => p.publicado.slice(0, 10) >= a && p.publicado.slice(0, 10) <= z)
    const of = (a, z) => sum(inside(a, z).map((p) => numbers(p, escopo, access)))
    const latest = all.slice(0, 20).map((p) => numbers(p, escopo, access).views).filter((v) => v !== null).sort((x, y) => x - y)
    const median = latest.length >= 5 ? (latest[Math.floor((latest.length - 1) / 2)] + latest[Math.ceil((latest.length - 1) / 2)]) / 2 : null
    const posts = inside(r.de, r.ate).map((p) => {
      const x = numbers(p, escopo, access)
      return { id: p.id, title: p.title, tipo: p.tipo, publicado: p.publicado, link: `https://www.instagram.com/p/teste${p.id}/`, capa: false,
        watchMs: access ? p.watchMs : null, acima: median && x.views !== null ? round(x.views / median, 1) : null, ...x }
    })
    const rnd = random(5 + n)
    const dias = []
    let fol = 2400 + n * 3100
    for (let d = SINCE; d <= r.ate; d = addDays(d, 1)) {
      fol += Math.round(rnd() * 14 - 3)
      const v = Math.round((500 + n * 500) * (0.6 + rnd()) * (rnd() > 0.92 ? 4 : 1))
      if (d < r.de) continue
      const s = sum(posts.filter((p) => p.publicado.startsWith(d)))
      dias.push({ dia: d, views: access ? v : null, seguidores: access || d >= addDays(MOCK_TODAY, -1) ? fol : null, posts: s.posts, interacoes: s.interacoes })
    }
    while (dias.length < days(r.de, r.ate)) dias.unshift({ dia: addDays(dias[0]?.dia ?? addDays(r.ate, 1), -1), views: null, seguidores: null, posts: 0, interacoes: null })
    const known = dias.filter((d) => d.seguidores !== null)
    const reach = (k) => (access && escopo !== 'anuncios' && r.tipo !== '90' && r.tipo !== 'livre' ? Math.round((5200 + n * 2100) * k) : null)
    const from = [SINCE, addDays(r.de, -90)].sort()[1]
    const span = from < r.de ? days(from, r.de) - 1 : 0
    const media = span >= 28 ? of(from, addDays(r.de, -1)) : null
    if (media) for (const k of Object.keys(media)) if (k !== 'engajamento' && media[k] !== null) media[k] = Math.round((media[k] / span) * days(r.de, r.ate))
    return { ...b, conectada: true, acesso: access ? 'ok' : 'recusado', desde: SINCE, atualizadoEm: `${MOCK_TODAY}T05:02:00-03:00`, manualEm: null,
      totais: { ...sum(posts), reach: reach(1), seguidores: known.at(-1)?.seguidores ?? null, seguidoresDelta: known.length > 1 ? known.at(-1).seguidores - known[0].seguidores : null,
        seguidoresDesde: known.length > 1 ? known[0].dia : null },
      anterior: r.anteriorDe >= SINCE ? { ...of(r.anteriorDe, r.anteriorAte), reach: reach(0.9) } : null, media, dias,
      tipos: ['reel', 'meme', 'carrossel', 'imagem'].filter((t) => posts.some((p) => p.tipo === t)).map((t) => ({ tipo: t, ...sum(posts.filter((p) => p.tipo === t)) })),
      posts, stories: { total: 9 + n, lidos: access ? 7 : 0, poucos: access ? 2 + n : 0, views: access ? 1240 + n * 300 : null, replies: access ? 6 : null, shares: access ? 3 : null } }
  })
  return { status: 200, body: { periodo: r, escopo, marcas } }
}
