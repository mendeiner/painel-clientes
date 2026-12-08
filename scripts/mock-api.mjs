// Vite plugin for `npm run dev:mock`: answers /painel/api/* from the fake Teste data,
// following docs/API.md, with no PHP and no Notion.
//
//   Link:  http://localhost:5173/painel/c/MockLinkTokenTeste00000000000000   PIN 1234
//   Force a state on any endpoint:  ?_mock=400|401|403|404|429|500|502|stale|slow
import {
  CLIENTS, ERRORS, MOCK_LINK_TOKEN, MOCK_PIN, MOCK_TODAY,
  buildWeek, buildMonth, buildItem, buildSession, buildIcs, isMonday, mondayOf,
} from './fixtures-data.mjs'

const COOKIE = 'painel_s'
const CLIENT = CLIENTS.find((c) => c.name === 'Teste').id
let triesLeft = 5

function send(res, status, body, headers = {}) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v)
  res.end(JSON.stringify(body))
}
const err = (res, key, headers) => send(res, Number(String(key).slice(0, 3)), ERRORS[key], headers)
const hasSession = (req) => (req.headers.cookie || '').split(/;\s*/).includes(`${COOKIE}=mock`)

async function readJson(req) {
  let raw = ''
  for await (const chunk of req) raw += chunk
  try { return JSON.parse(raw || '{}') } catch { return null }
}

export default function mockApi() {
  return {
    name: 'painel-mock-api',
    configureServer(server) {
      server.middlewares.use('/painel/api', async (req, res, next) => {
        const url = new URL(req.url, 'http://x')
        const ep = url.pathname.replace(/^\//, '')
        const force = url.searchParams.get('_mock')
        if (force === 'slow') await new Promise((r) => setTimeout(r, 2000))
        if (force && ERRORS[force]) return err(res, force, force === '429' ? { 'Retry-After': '900' } : {})
        if (force === '401-pin') return err(res, '401-pin')

        if (ep === 'health.php') return send(res, 200, { ok: true, php: 'mock', config: true })

        if (ep === 'ics.php') {
          const ics = buildIcs(url.searchParams.get('t') || '')
          if (!ics) { res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('Not found') }
          res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
          return res.end(ics)
        }

        if (ep === 'session.php') {
          if (req.method === 'GET') return hasSession(req) ? send(res, 200, buildSession(CLIENT)) : err(res, 401)
          if (req.method !== 'POST') return err(res, 405, { Allow: 'GET, POST' })
          if (req.headers['x-painel'] !== '1') return err(res, '403-origem')
          const body = await readJson(req)
          if (!body || typeof body.token !== 'string' || !/^\d{4}$/.test(body.pin ?? '')) return err(res, 400)
          if (triesLeft <= 0) return err(res, 429, { 'Retry-After': '900' })
          if (body.token === MOCK_LINK_TOKEN && body.pin === MOCK_PIN) {
            triesLeft = 5
            return send(res, 200, buildSession(CLIENT), {
              'Set-Cookie': `${COOKIE}=mock; Path=/painel/; HttpOnly; SameSite=Lax; Max-Age=7776000`,
            })
          }
          triesLeft--
          if (triesLeft <= 0) return err(res, 429, { 'Retry-After': '900' })
          return send(res, 401, { ...ERRORS['401-pin'], triesLeft })
        }

        if (ep === 'logout.php') {
          if (req.method !== 'POST') return err(res, 405, { Allow: 'POST' })
          if (req.headers['x-painel'] !== '1') return err(res, '403-origem')
          return send(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; Path=/painel/; HttpOnly; SameSite=Lax; Max-Age=0` })
        }

        if (!['week.php', 'month.php', 'item.php'].includes(ep)) return next()
        if (req.method !== 'GET') return err(res, 405, { Allow: 'GET' })
        if (!hasSession(req)) return err(res, 401)
        const stale = force === 'stale'
        const withStale = (b) => (stale ? { ...b, meta: { ...b.meta, stale: true } } : b)

        if (ep === 'week.php') {
          const start = url.searchParams.get('start') ?? mondayOf(MOCK_TODAY)
          if (!/^\d{4}-\d{2}-\d{2}$/.test(start) || isNaN(Date.parse(start)) || !isMonday(start)) return err(res, 400)
          return send(res, 200, withStale(buildWeek(CLIENT, start)))
        }
        if (ep === 'month.php') {
          const ym = url.searchParams.get('ym') ?? MOCK_TODAY.slice(0, 7)
          if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(ym)) return err(res, 400)
          return send(res, 200, withStale(buildMonth(CLIENT, ym)))
        }
        const item = buildItem(CLIENT, url.searchParams.get('id') || '')
        return item ? send(res, 200, withStale(item)) : err(res, 404)
      })
    },
  }
}
