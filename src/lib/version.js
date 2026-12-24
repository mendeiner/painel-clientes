// 6.13 Is a newer build of the panel on the server? For a screen nobody touches (/tv): it reloads itself.
const files = (html) => [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((m) => m[1]).sort()
const KEY = 'painel-tv-versao'

/** Reloads once per new version, and only when all of its files are already there (an upload may be half done). */
export async function reloadIfNew() {
  try {
    const mine = files(document.head.innerHTML).filter((f) => f.endsWith('.js') || f.endsWith('.css'))
    const res = await fetch(import.meta.env.BASE_URL, { cache: 'no-store' })
    if (!res.ok) return
    const theirs = files(await res.text())
    const id = theirs.join()
    if (!mine.length || !theirs.length || theirs.every((f) => mine.includes(f)) || sessionStorage.getItem(KEY) === id) return
    const there = await Promise.all(theirs.map((f) => fetch(f, { method: 'HEAD', cache: 'no-store' }).then((r) => r.ok && !(r.headers.get('Content-Type') || '').includes('text/html'))))
    if (!there.every(Boolean)) return
    sessionStorage.setItem(KEY, id)
    window.location.reload()
  } catch { /* no connection: the next check tries again */ }
}
