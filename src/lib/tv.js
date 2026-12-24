// 6.13 The TV screen's rules, as pure functions: what is still missing on a post, and what goes on each page.
import { addDays, mondayOf } from './dates.js'

const DONE = new Set(['Publicado', 'Medido'])
const STUCK = new Set(['Atrasado', 'Bloqueado', 'Travou'])
const URGENT_HOURS = 4 // a post of today that isn't ready this close to its time (or past it) is urgent

export const isStory = (p) => Boolean(p.stories) || (p.platforms.length > 0 && p.platforms.every((x) => x === 'IG Story'))
export const kindOf = (p) => (isStory(p) ? 'Stories' : p.platforms.includes('IG Reel') ? 'Reel' : p.platforms.includes('IG Feed') ? 'Post' : p.platforms[0] ?? 'Post')

/** The one next thing a post needs → { text, state }. state: done | ready | todo | client (their turn) | stuck. */
export function missing(p) {
  if (DONE.has(p.status)) return { text: 'Publicado', state: 'done' }
  if (p.paused) return { text: 'Pausado', state: 'stuck' }
  if (STUCK.has(p.status)) return { text: p.status, state: 'stuck' }
  if (p.status === 'Para aprovar' && p.approval === 'Ajuste pedido') return { text: 'Fazer ajuste', state: 'todo' }
  if (p.status === 'Para aprovar' && p.approval !== 'Aprovado') return { text: 'Falta aprovar', state: 'client' }
  if (['Para aprovar', 'Aprovado', 'Agendado'].includes(p.status)) {
    if (!p.hasCaption && !isStory(p)) return { text: 'Falta legenda', state: 'todo' }
    return p.status === 'Agendado' ? { text: 'Tudo pronto', state: 'ready' } : { text: 'Falta agendar', state: 'todo' }
  }
  if (p.status === 'Em produção') return { text: 'Falta editar', state: 'todo' }
  if (p.status === 'Planejado' || p.status === 'Gravação') return { text: 'Falta gravar', state: 'todo' }
  if (p.status === 'Ideia') return { text: 'Só ideia', state: 'todo' }
  return { text: 'Sem status', state: 'none' }
}
export const isReady = (p) => ['done', 'ready'].includes(missing(p).state)

export function isUrgent(p, now) {
  if (isReady(p) || p.start.length <= 10) return false
  return new Date(p.start).getTime() - now.getTime() < URGENT_HOURS * 3600e3
}

/** One day's posts: feed posts and Reels (what is missing first, then by time) apart from the Stories (one card for all). */
export function dayPosts(cal, day) {
  const all = cal.items.filter((i) => i.type === 'post' && i.start.slice(0, 10) === day)
  const posts = all.filter((p) => !isStory(p)).sort((a, b) => isReady(a) - isReady(b) || (a.start.length <= 10) - (b.start.length <= 10) || a.start.localeCompare(b.start))
  return { posts, stories: all.filter(isStory), ready: posts.filter(isReady).length }
}

const VERB = { 'Falta editar': 'Editar', 'Falta legenda': 'Escrever a legenda:', 'Falta agendar': 'Agendar', 'Falta gravar': 'Gravar', 'Fazer ajuste': 'Fazer o ajuste:',
  'Só ideia': 'Planejar', Pausado: 'Retomar ou remarcar:', Atrasado: 'Publicar', Bloqueado: 'Resolver', Travou: 'Resolver' }

/** The one thing to do now: the post that goes out soonest (next 7 days) and still waits for Bruno; else his first open need. */
export function doNow(cal, needs, now) {
  const end = addDays(cal.today, 6)
  const at = (p) => (p.start.length > 10 ? new Date(p.start) : new Date(`${p.start}T23:59:00-03:00`)).getTime()
  const post = cal.items.filter((i) => i.type === 'post' && i.start.slice(0, 10) >= cal.today && i.start.slice(0, 10) <= end && ['todo', 'stuck'].includes(missing(i).state))
    .sort((a, b) => at(a) - at(b))[0]
  if (post) return { post, text: `${VERB[missing(post).text]} ${kindOf(post)}`, late: at(post) < now.getTime(), urgent: isUrgent(post, now) }
  const need = needs.find((n) => n.priority !== 'depois')
  return need ? { need, text: need.title, urgent: need.priority === 'urgente' } : null
}

/** What stays in red on every page until it is solved: a post that failed to go out, or that the client blocked. */
export const alarms = (needs) => needs.filter((n) => n.kind === 'bloqueado' || (n.kind === 'travou' && n.key.startsWith('publicar:')))

/** The recordings from today to the end of the next 7 days. */
export const nextRecordings = (cal) => cal.items.filter((i) => i.type === 'gravacao' && (i.end ?? i.start).slice(0, 10) >= cal.today && i.start.slice(0, 10) <= addDays(cal.today, 6))

/** Four weeks from this Monday. */
export const calendarDays = (today) => Array.from({ length: 28 }, (_, n) => addDays(mondayOf(today), n))

const LINE_DAYS = 7 // fewer days with a number than this is not a line yet, only loose dots
export const BARS = 7

/** One bar per post, oldest first: views, or interactions while most posts have no views. A post without the number is left out. */
export function postBars(m) {
  const posts = m.posts ?? []
  const with_ = (k) => posts.filter((p) => p[k] !== null && p[k] !== undefined)
  const k = with_('views').length * 2 >= posts.length && posts.length ? 'views' : 'interacoes'
  return { k, bars: with_(k).sort((a, b) => a.publicado.localeCompare(b.publicado)).slice(-BARS) }
}

/** The brands with something to draw. lines: the daily lines that have enough days; else one bar per post ("posts"). */
export function chartBrands(perf) {
  const has = (m, f) => (m.dias ?? []).filter((d) => d[f] !== null && d[f] !== undefined).length >= LINE_DAYS
  return (perf?.marcas ?? []).filter((m) => m.conectada && m.totais).map((m) => {
    const lines = [has(m, 'views') ? 'views' : postBars(m).bars.length ? 'posts' : null, has(m, 'seguidores') ? 'seguidores' : null].filter(Boolean)
    return { ...m, lines }
  }).filter((m) => m.lines.length)
}
