// Step 2.3, "Minhas sugestões": input and text rules. Pure functions, tested by scripts/test-detail.mjs.
// They only give instant feedback: the server checks the same things again (public/api/suggestions.php).

export const NOTE_MAX = 1000
/** Characters left for the note (the server allows 1000, counted after trimming, emoji = 1). */
export const noteLeft = (s) => NOTE_MAX - [...s.trim()].length

export const LINK_HELP = 'Use um link do Instagram, TikTok, YouTube, Pinterest ou Google Drive.'
const SOURCES = [
  ['instagram.com', 'Instagram'], ['tiktok.com', 'TikTok'], ['youtube.com', 'YouTube'], ['youtu.be', 'YouTube'],
  ['pinterest.com', 'Pinterest'], ['pin.it', 'Pinterest'], ['drive.google.com', 'Google Drive'],
]

/** What the client pasted → the link to send: trimmed, "https://" added to a bare "instagram.com/…". '' when empty. */
export function normalizeLink(s) {
  const t = (s || '').trim()
  if (!t || /^https?:\/\//i.test(t)) return t
  return /^[\w-]+(\.[\w-]+)+(\/|$)/.test(t) ? `https://${t}` : t
}

/** "Instagram" · "TikTok" · … for a link the server accepts; null for anything else. */
export function linkSource(url) {
  if (typeof url !== 'string' || url.includes('\\') || !/^https?:\/\/[^\s<>"]+$/i.test(url)) return null
  let u
  try { u = new URL(url) } catch { return null }
  if (u.username || u.password || u.port) return null
  const host = u.hostname.toLowerCase()
  return SOURCES.find(([h]) => host === h || host.endsWith(`.${h}`))?.[1] ?? null
}

/** null when the form can be sent; otherwise { field: 'type' | 'link' | 'note', message }. */
export function checkSuggestion({ type, link, note }) {
  if (!type) return { field: 'type', message: 'Escolha o que você está sugerindo.' }
  const l = normalizeLink(link)
  if (!l && !note.trim()) return { field: 'link', message: 'Cole um link ou escreva sua ideia.' }
  if (l && !linkSource(l)) return { field: 'link', message: LINK_HELP }
  if (noteLeft(note) < 0) return { field: 'note', message: 'O texto passou do limite.' }
  return null
}

/**
 * The note under the title on a card, without repeating it: the panel makes the title from the note's first line
 * (cut at 80 characters with "…"). Whole note if the title was cut or isn't from the note (Bruno renamed it, or it
 * names the link); the lines after the first if it is exactly the first line; null if nothing is left.
 */
export function noteExtra(s) {
  if (!s.note) return null
  const lines = s.note.split('\n')
  const i = lines.findIndex((l) => l.trim())
  if (i < 0) return null
  const first = lines[i].replace(/\s+/g, ' ').trim()
  if (s.title.endsWith('…') || first !== s.title) return s.note
  return lines.slice(i + 1).join('\n').trim() || null
}

/** "Enviada em 08/12" (with the year when it isn't this year's). */
export function sentLabel(iso, year = new Date().getFullYear()) {
  const d = `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
  return `Enviada em ${Number(iso.slice(0, 4)) === year ? d : `${d}/${iso.slice(0, 4)}`}`
}
