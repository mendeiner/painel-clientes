// 6.9 How Desempenho writes numbers and days. null = Instagram didn't give the number → "—", never 0.
const nf = new Intl.NumberFormat('pt-BR')
const nf1 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 })
const nf2 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 })
const WEEK = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']

export const full = (n) => (n === null || n === undefined ? '—' : nf.format(n))
/** 1.284 · 12,9 mil · 4,2 mi */
export const short = (n) => {
  if (n === null || n === undefined) return '—'
  if (Math.abs(n) >= 999950) return `${nf1.format(n / 1e6)} mi`
  return Math.abs(n) >= 10000 ? `${nf1.format(n / 1e3)} mil` : nf.format(n)
}
export const percent = (n) => (n === null || n === undefined ? '—' : `${nf2.format(n)}%`)
export const times = (n) => `${nf1.format(n)}×`
export const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${nf.format(Math.abs(n))}`

export const dayShort = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
export const dayLong = (d) => `${WEEK[new Date(`${d.slice(0, 10)}T12:00:00Z`).getUTCDay()]} ${dayShort(d)}`

/** Change against another value, in %. null when there is nothing fair to compare with. */
export const change = (now, before) => (now === null || now === undefined || !before ? null : Math.round(((now - before) / before) * 100))

export const TYPES = { reel: 'Reel', meme: 'Meme', carrossel: 'Carrossel', imagem: 'Imagem' }

/** The number the posts are ranked by: views, or interactions while Instagram refuses the views. */
export const rankKey = (posts) => (posts.some((p) => p.views !== null) ? 'views' : 'interacoes')
export function ranked(posts) {
  const k = rankKey(posts)
  return posts.filter((p) => p[k] !== null).sort((a, b) => b[k] - a[k])
}
