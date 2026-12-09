// Step 2.4, recording requests ("Pedir remarcação" / "Sugerir gravação"): input and text rules. Pure functions,
// tested by scripts/test-detail.mjs. They only give instant feedback: the server checks the same things again
// (public/api/lib/requests.php: 1–3 dates from today up to 366 days ahead, text up to 1000 characters).
import { addDays, dayLong, hhmm } from './dates.js'

export const REQUEST_MAX = 1000
export const OPTIONS_MAX = 3
export const OPTIONS_DAYS = 366
/** [code sent to the API, label]. null = "qualquer horário". */
export const PERIODS = [[null, 'Qualquer horário'], ['manha', 'Manhã'], ['tarde', 'Tarde'], ['noite', 'Noite']]
export const emptyOption = () => ({ date: '', period: null })

/** Characters left (counted after trimming, emoji = 1, like the server). */
export const textLeft = (s) => REQUEST_MAX - [...s.trim()].length

/** Today in São Paulo (UTC−3, no daylight saving since 2019), 'YYYY-MM-DD'. Same day the server uses. */
export const todaySp = (now = Date.now()) => new Date(now - 3 * 3600e3).toISOString().slice(0, 10)
export const lastDay = (today) => addDays(today, OPTIONS_DAYS)

/** Same rule as reschedule.php: only a "Confirmada" / "A confirmar" recording that hasn't started can be moved. */
export function canReschedule(r, now = Date.now()) {
  if (!['confirmada', 'a_confirmar'].includes(r.status) || !r.start) return false
  return r.allDay ? r.start >= todaySp(now) : new Date(r.start).getTime() > now
}

/** The options to send: picked dates only, in the client's order, a repeated date + period once. */
export function optionsToSend(options) {
  const seen = new Set()
  const out = []
  for (const o of options) {
    if (!o.date || seen.has(`${o.date}|${o.period ?? ''}`)) continue
    seen.add(`${o.date}|${o.period ?? ''}`)
    out.push({ date: o.date, period: o.period ?? null })
  }
  return out
}

/**
 * null when the form can be sent; otherwise { field: 'text' | 'date', message }.
 * emptyText = the message when the text is missing (each form asks a different question).
 */
export function checkRequest({ text, options, today, emptyText }) {
  if (!text.trim()) return { field: 'text', message: emptyText }
  if (textLeft(text) < 0) return { field: 'text', message: 'O texto passou do limite.' }
  const picked = optionsToSend(options)
  if (!picked.length) return { field: 'date', message: 'Escolha pelo menos uma data.' }
  if (picked.some((o) => o.date < today || o.date > lastDay(today))) return { field: 'date', message: 'Escolha datas de hoje até daqui a 1 ano.' }
  return null
}

/** The server's answer to a refused form → { field, message } for the right place on the form. */
export function serverError(err, emptyText) {
  if (err.code === 'entrada_invalida') {
    return err.field === 'date'
      ? { field: 'date', message: 'Confira as datas: de hoje até daqui a 1 ano, no máximo 3.' }
      : { field: 'text', message: `${emptyText.replace(/\.$/, '')} (até ${REQUEST_MAX} letras).` }
  }
  return {
    field: 'form',
    message: err.code === 'limite_acoes' ? 'Muitas ações em pouco tempo. Tente de novo daqui a pouco.'
      : err.code === 'sem_permissao' ? 'Não deu para enviar por aqui. Fale com o Bruno no WhatsApp.' : err.message,
  }
}

const cap = (s) => s[0].toUpperCase() + s.slice(1)
/** "Sexta, 18 de dezembro" under a picked date (the phone's date field doesn't always show the weekday). */
export const optionLabel = (date) => cap(dayLong(date))

/** A pending request's date line: "Data marcada: quarta, 17 de dezembro · 9h" · "Ainda sem data". */
export function requestWhen(r) {
  if (!r.start) return 'Ainda sem data: o Bruno vai confirmar'
  const d = dayLong(r.start.slice(0, 10))
  return `Data marcada: ${d}${r.allDay ? ' · dia todo' : ` · ${hhmm(r.start)}`}`
}
