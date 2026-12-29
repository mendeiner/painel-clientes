// Text rules of the detail pages (step 1.6). Pure functions: tested by scripts/test-detail.mjs.
import { dayLong, hhmm } from './dates.js'

const cap = (s) => s[0].toUpperCase() + s.slice(1)
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/** "3 h" · "1 h 30 min" · "45 min" */
export function duration(min) {
  const h = Math.floor(min / 60)
  const m = min % 60
  return [h && `${h} h`, m && `${m} min`].filter(Boolean).join(' ')
}

/** Post: "Sexta, 11 de dezembro · 12:00" (or "· horário a definir") */
export function postWhen(p) {
  return `${cap(dayLong(p.start.slice(0, 10)))} · ${p.allDay ? 'horário a definir' : hhmm(p.start)}`
}

/** Recording: same day "Quarta, 9 de dezembro · 14:00–17:00"; across days both ends; all day "· dia todo". */
export function recordingWhen(r) {
  const d1 = r.start.slice(0, 10)
  if (r.allDay) {
    const d2 = r.end?.slice(0, 10)
    return d2 && d2 !== d1 ? `${cap(dayLong(d1))} a ${dayLong(d2)}` : `${cap(dayLong(d1))} · dia todo`
  }
  if (!r.end) return `${cap(dayLong(d1))} · ${hhmm(r.start)}`
  const d2 = r.end.slice(0, 10)
  if (d2 === d1) return `${cap(dayLong(d1))} · ${hhmm(r.start)}–${hhmm(r.end)}`
  return `${cap(dayLong(d1))}, ${hhmm(r.start)} → ${dayLong(d2)}, ${hhmm(r.end)}`
}

export const whatsappText = (item) => `Oi Bruno, sobre ${item.title} (${ddmm(item.start)}): `
export const mapsUrl = (address) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`

/** Step 2.2, the client's own answer: "Você aprovou em 08/12 às 09:12" · "Você pediu ajuste em 08/12 às 09:30". */
/** me = the logged-in person's id: someone else's answer carries their name. */
export function answerText(status, answer, me = null) {
  const who = answer?.por && answer.por.id !== me ? answer.por.nome : 'Você'
  const verb = `${who} ${status === 'aprovado' ? 'aprovou' : 'pediu ajuste'}`
  return answer?.at ? `${verb} em ${ddmm(answer.at)} às ${hhmm(answer.at)}` : verb
}

/** Characters left for a comment (the server allows 1000, counted after trimming). */
export const COMMENT_MAX = 1000
export const commentLeft = (s) => COMMENT_MAX - [...s.trim()].length
