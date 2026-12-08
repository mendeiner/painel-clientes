// PT-BR date helpers. All API dates are already São Paulo local time ('YYYY-MM-DD' or '...T14:00:00-03:00').
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
export const DIAS_CURTOS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const DIAS_LONGOS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo']

const parts = (ymd) => ymd.slice(0, 10).split('-').map(Number)
const pad = (n) => String(n).padStart(2, '0')
const toYmd = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`
const fromYmd = (s) => { const [y, m, d] = parts(s); return new Date(Date.UTC(y, m - 1, d)) }

export const addDays = (s, n) => { const d = fromYmd(s); d.setUTCDate(d.getUTCDate() + n); return toYmd(d) }
export const weekdayIndex = (s) => (fromYmd(s).getUTCDay() + 6) % 7 // 0 = Monday
export const mondayOf = (s) => addDays(s, -weekdayIndex(s))
export const dayNum = (s) => parts(s)[2]

export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`
}

/** 6 weeks × 7 days (Monday first) covering the month. */
export function monthGrid(ym) {
  const start = mondayOf(`${ym}-01`)
  return Array.from({ length: 42 }, (_, i) => addDays(start, i))
}

// "7–13 de dezembro" · "29 de dezembro – 4 de janeiro" · "29 dez. 2026 – 4 jan. 2027"
export function weekRange(start, end) {
  const [y1, m1, d1] = parts(start)
  const [y2, m2, d2] = parts(end)
  if (y1 !== y2) return `${d1} ${MESES[m1 - 1].slice(0, 3)}. ${y1} – ${d2} ${MESES[m2 - 1].slice(0, 3)}. ${y2}`
  if (m1 !== m2) return `${d1} de ${MESES[m1 - 1]} – ${d2} de ${MESES[m2 - 1]}`
  return `${d1}–${d2} de ${MESES[m1 - 1]}`
}

export function monthTitle(ym) {
  const [y, m] = ym.split('-').map(Number)
  return { month: MESES[m - 1], year: y }
}

/** "quinta, 10 de dezembro" */
export function dayLong(s) {
  const [, m, d] = parts(s)
  return `${DIAS_LONGOS[weekdayIndex(s)]}, ${d} de ${MESES[m - 1]}`
}

export const hhmm = (iso) => iso.slice(11, 16)
