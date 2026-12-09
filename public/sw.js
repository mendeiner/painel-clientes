// Service worker (step 1.8). Scope: /painel/.
//   App shell (index.html, /assets/*, icons, fonts) → cache, so the app opens with no connection.
//   API reads (session, week, month, item, suggestions, requests) → network first (6 s), last good answer kept; with no network the
//   cached answer is returned with "X-Painel-Offline: <when it was saved>" → the "sem conexão" banner.
//   Never cached: ics.php, health.php, any POST. The page empties the API cache on login and logout,
//   and a 401/403 empties it too, so one client's data never shows for another on a shared phone.
// No "start_url" in the manifest (R1): an installed app opens the page it was installed from (/c/<token>).
const VERSION = 'v1'
const SHELL = `painel-shell-${VERSION}`
const API = 'painel-api'
const BASE = new URL('./', self.location).pathname // "/painel/"
const API_READS = new Set(['session.php', 'week.php', 'month.php', 'item.php', 'suggestions.php', 'requests.php'])
const TIMEOUT_MS = 6000
const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com'])

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL)
    const res = await fetch(BASE, { cache: 'no-store' })
    const html = await res.clone().text()
    await cache.put(BASE, res)
    // the built JS/CSS of this version (their names change on every build)
    const assets = [...html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)].map((m) => m[1])
    await cache.addAll([...new Set(assets), `${BASE}manifest.webmanifest`, `${BASE}icons/icon-192.png`, `${BASE}icons/favicon-32.png`])
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('painel-shell-') && k !== SHELL) await caches.delete(k)
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (FONT_HOSTS.has(url.hostname)) return event.respondWith(cacheFirst(req))
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return
  if (url.pathname.startsWith(`${BASE}api/`)) {
    if (API_READS.has(url.pathname.slice(`${BASE}api/`.length))) event.respondWith(apiRead(req))
    return
  }
  if (req.mode === 'navigate') return event.respondWith(page(req))
  if (url.pathname.startsWith(`${BASE}assets/`) || url.pathname.startsWith(`${BASE}icons/`)) event.respondWith(cacheFirst(req))
})

async function cacheFirst(req) {
  const cache = await caches.open(SHELL)
  const hit = await cache.match(req)
  if (hit) return hit
  const res = await fetch(req)
  if (res.ok || res.type === 'opaque') cache.put(req, res.clone())
  return res
}

/** Pages: always the newest index.html when online; the saved one offline (the app routes itself). */
async function page(req) {
  const cache = await caches.open(SHELL)
  try {
    const res = await fetch(req)
    if (res.ok && (res.headers.get('Content-Type') || '').includes('text/html')) cache.put(BASE, res.clone())
    return res
  } catch {
    return (await cache.match(BASE)) || Response.error()
  }
}

const timeout = (p, ms) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('timeout')), ms)
  p.then((v) => { clearTimeout(t); resolve(v) }, (e) => { clearTimeout(t); reject(e) })
})

async function apiRead(req) {
  const cache = await caches.open(API)
  try {
    const res = await timeout(fetch(req), TIMEOUT_MS)
    if (res.ok) {
      const headers = new Headers(res.headers)
      headers.set('X-Painel-Cached-At', new Date().toISOString())
      await cache.put(req, new Response(await res.clone().blob(), { status: 200, headers }))
    } else if (res.status === 401 || res.status === 403) {
      await caches.delete(API) // session gone: forget this phone's saved data
    }
    return res
  } catch {
    const hit = await cache.match(req)
    if (!hit) return Response.error()
    const headers = new Headers(hit.headers)
    headers.set('X-Painel-Offline', hit.headers.get('X-Painel-Cached-At') || '')
    return new Response(await hit.blob(), { status: 200, headers })
  }
}
