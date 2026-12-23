// Step 4.1, the bell ("Avisos") and the Andamento board: text rules. Pure functions, tested by scripts/test-avisos.mjs.
import { addDays, dayLong, DIAS_CURTOS, hhmm, weekdayIndex } from './dates.js'

const cap = (s) => s[0].toUpperCase() + s.slice(1)
const ddmm = (s) => `${s.slice(8, 10)}/${s.slice(5, 7)}`

/** The app shows 60 s to undo an answer (the server allows 70: approve.php PAINEL_UNDO_SECONDS). */
export const UNDO_SECONDS = 60

/** "Sex 11/12 · 12:00" · "Sáb 12/12" (no time) */
export function shortWhen(start) {
  const d = start.slice(0, 10)
  return `${DIAS_CURTOS[weekdayIndex(d)]} ${ddmm(d)}${start.length > 10 ? ` · ${hhmm(start)}` : ''}`
}

/** News grouped by day, newest first: [{ label: 'Hoje' | 'Ontem' | 'Segunda, 7 de dezembro', items }] */
export function groupNews(news, today) {
  const out = []
  for (const n of news) {
    const d = n.at.slice(0, 10)
    const label = d === today ? 'Hoje' : d === addDays(today, -1) ? 'Ontem' : cap(dayLong(d))
    if (out.length && out[out.length - 1].label === label) out[out.length - 1].items.push(n)
    else out.push({ label, items: [n] })
  }
  return out
}

/** One news line → { title, text, to } (to = the page it opens). */
export function newsText(n) {
  const it = n.item
  const when = it.start ? shortWhen(it.start) : ''
  switch (n.kind) {
    case 'agendada': return { title: 'Gravação marcada', text: `${it.title} · ${when}`, to: `/gravacao/${it.id}` }
    case 'remarcada': return { title: 'Gravação remarcada', text: `${it.title} · nova data: ${when}`, to: `/gravacao/${it.id}` }
    case 'lembrete': return { title: 'Gravação em 2 dias', text: `${it.title} · ${when} · veja o checklist`, to: `/gravacao/${it.id}` }
    case 'respondido': return {
      title: n.detail === 'manter' ? 'O Bruno manteve a data da gravação' : 'O Bruno confirmou sua gravação',
      text: `${it.title} · ${when}`, to: `/gravacao/${it.id}`,
    }
    case 'publicado': return { title: 'Publicado', text: it.title, to: `/post/${it.id}` }
    case 'sugestao': return {
      title: n.detail === 'nao_desta_vez' ? 'Sua sugestão: não desta vez' : 'Sua sugestão vai virar post',
      text: it.title, to: '/sugestoes',
    }
    default: return { title: it.title, text: '', to: '/semana' }
  }
}

/** Seconds left to undo an answer given at `answeredAtMs` (phone clock), 0 when over. */
export function undoLeft(answeredAtMs, now = Date.now()) {
  if (!answeredAtMs) return 0
  return Math.max(0, Math.ceil(UNDO_SECONDS - (now - answeredAtMs) / 1000))
}

/** Board columns: code → label (the client's words, same as the status chips). */
export const COLUMN_LABEL = {
  gravacao: 'A gravar', em_producao: 'Em produção', para_aprovar: 'Para aprovar', agendado: 'Agendado', publicado: 'Publicado',
}
