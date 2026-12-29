// Vite plugin for `npm run dev:mock`: answers /painel/api/* from the fake Teste data,
// following docs/API.md, with no PHP and no Notion.
//
//   Link:  http://localhost:5173/painel/c/MockLinkTokenTeste00000000000000   PIN 1234  (Teste: 3 brands)
//          http://localhost:5173/painel/c/MockLinkTokenTesteCafe0000000000   PIN 1234  (Teste Café: 1 brand)
//   Bruno:  http://localhost:5173/painel/a/MockAdminTokenBruno0000000000000   PIN 1234  ("Pedidos", step 3.6)
//   Force a state on any endpoint:  ?_mock=400|401|403|404|429|500|502|stale|slow
import { readFileSync } from 'node:fs'
import { MOCK_VAPID_PUBLIC,
  CLIENTS, ERRORS, MOCK_LINK_TOKEN, MOCK_LINK_TOKEN_CAFE, MOCK_PIN, MOCK_CODE, MOCK_CODE_CAFE, MOCK_TODAY,
  buildWeek, buildMonth, buildItem, buildSession, buildIcs, buildApprove, buildSuggestions, buildSuggest, isMonday, mondayOf,
  buildRequests, buildRequest, buildReschedule, buildResultados, buildAdminNumeros, buildAdmin, buildAdminAnswer, buildBoard, buildAvisos,
  buildAdminClients, buildAdminBoard, buildAdminHoje, buildAdminItem, buildAdminPause, buildAdminDatas, buildAdminData, buildAdminDatasSalvar, buildAdminTarefas, buildAdminDesempenho, buildAdminTarefa, buildAdminRetomar, buildAdminReview, buildAdminMeta, buildAdminCalendario, buildAdminStatus, buildAdminPlanejamento, buildAdminPlano, buildAdminMemes, buildAdminMemesBuscar, buildAdminMemeVoto, buildAdminPesquisa, buildAdminPesquisaBuscar, buildAdminPesquisaSemanal, buildAdminPautaVoto, buildAdminFluxos, buildAdminReceitas, buildAdminReceita,
} from './fixtures-data.mjs'
import { mockPostar } from './postar-data.mjs'
import { buildAdminGravar, buildAdminItemFull } from './gravar-data.mjs'
import { buildAdminBanco, buildAdminIdeias, buildAdminIdeiasWrite } from './ideias-data.mjs'
import { buildAdminCliente } from './cliente-data.mjs'
import { buildAdminNovo, buildAdminRevisao, buildCombinar, buildCombinarResposta } from './combinar-data.mjs'

const ADMIN_COOKIE = 'painel_a'
const MOCK_ADMIN_TOKEN = 'MockAdminTokenBruno0000000000000'
const adminIn = (req) => new RegExp(`(?:^|;\\s*)${ADMIN_COOKIE}=mock-admin(?:;|$)`).test(req.headers.cookie || '')

const COOKIE = 'painel_s'
// cookie value → login. The mock cookie just names who logged in (the real one is signed).
const LOGINS = {
  mock: { token: MOCK_LINK_TOKEN, code: MOCK_CODE, id: CLIENTS.find((c) => c.name === 'Teste').id },
  'mock-cafe': { token: MOCK_LINK_TOKEN_CAFE, code: MOCK_CODE_CAFE, id: CLIENTS.find((c) => c.name === 'Teste Café').id },
}
let triesLeft = 5
let codeFails = 0 // 1.13: ONE counter of wrong codes for everyone (10 → 429), like lib/session.php
let nextSuggestion = 0x5f01 // ids of suggestions created in the mock
let nextRequest = 0xcf01 // ids of recording requests created in the mock (2.4)
const pushPhones = new Map() // 3.3: login id → Set of endpoints subscribed in the mock
const sentKeys = new Map() // 2.6: "login|endpoint|key" → the first 200 answer
// The fake data lives on MOCK_TODAY; a recording "has started" against this fixed moment (2.4 reschedule).
const MOCK_NOW = `${MOCK_TODAY}T10:05:00-03:00`
const nowSp = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 19) + '-03:00'

function send(res, status, body, headers = {}) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  for (const [k, v] of Object.entries(headers)) res.setHeader(k, v)
  res.end(JSON.stringify(body))
}
const err = (res, key, headers) => send(res, Number(String(key).slice(0, 3)), ERRORS[key], headers)
/** Made-up logos: two brands have one, the others 404 (the app then draws the initials). */
const LOGOS = { '0000000000000000000000000000d101': ['#1B3A6B', '<circle cx="60" cy="60" r="30" fill="none" stroke="#fff" stroke-width="9"/><circle cx="60" cy="60" r="9" fill="#fff"/>'],
  '0000000000000000000000000000d102': ['#7A3B12', '<path d="M34 46h44v22a18 18 0 0 1-18 18h-8a18 18 0 0 1-18-18zM78 52h8a9 9 0 0 1 0 18h-8" fill="none" stroke="#fff" stroke-width="8"/>'] }
function logo(res, id) {
  if (!LOGOS[id]) return err(res, 404)
  res.setHeader('Content-Type', 'image/svg+xml')
  res.end(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="${LOGOS[id][0]}"/>${LOGOS[id][1]}</svg>`)
}
/** The logged-in client id, or null. */
const sessionOf = (req) => {
  for (const [v, l] of Object.entries(LOGINS)) if ((req.headers.cookie || '').split(/;\s*/).includes(`${COOKIE}=${v}`)) return l.id
  return null
}

async function readJson(req) {
  let raw = ''
  for await (const chunk of req) raw += chunk
  try { return JSON.parse(raw || '{}') } catch { return null }
}

export default function mockApi() {
  const plugin = {
    name: 'painel-mock-api',
    configureServer(server) {
      server.middlewares.use('/painel/api', async (req, res, next) => {
        const url = new URL(req.url, 'http://x')
        let ep = url.pathname.replace(/^\//, '')
        // 6.2 "Ver como cliente": Bruno's admin cookie, GET only, a login account, one of the client GET endpoints.
        let viewAs = null
        if (ep === 'ver.php') {
          if (req.method !== 'GET') return err(res, 405, { Allow: 'GET' })
          if (!adminIn(req)) return err(res, 401)
          const inner = url.searchParams.get('ep')
          const c = url.searchParams.get('c')
          if (!['session', 'week', 'month', 'board', 'avisos', 'item', 'suggestions', 'requests', 'resultados', 'combinar'].includes(inner) || !/^[0-9a-f]{32}$/.test(c ?? '')) return err(res, 400)
          if (!buildAdminClients().clients.some((x) => x.id === c)) return err(res, 404)
          viewAs = c
          ep = `${inner}.php`
        }
        const whoIs = () => viewAs ?? sessionOf(req)
        const force = url.searchParams.get('_mock')
        if (force === 'slow') await new Promise((r) => setTimeout(r, 2000))
        if (force && ERRORS[force]) return err(res, force, force === '429' ? { 'Retry-After': '900' } : {})
        if (force === '401-pin') return err(res, '401-pin')

        if (ep === 'manifest.php') { // same as public/api/manifest.php
          const t = url.searchParams.get('t') || ''
          if (!/^[A-Za-z0-9]{1,64}$/.test(t)) { res.statusCode = 404; return res.end('Not found\n') }
          const m = JSON.parse(readFileSync(new URL('../public/manifest.webmanifest', import.meta.url), 'utf8'))
          Object.assign(m, { start_url: `../c/${t}`, scope: '../', icons: m.icons.map((i) => ({ ...i, src: `../${i.src}` })) })
          res.setHeader('Content-Type', 'application/manifest+json; charset=utf-8')
          return res.end(JSON.stringify(m))
        }
        if (ep === 'health.php') return send(res, 200, { ok: true, php: 'mock', config: true })

        if (ep === 'ics.php') {
          const ics = buildIcs(url.searchParams.get('t') || '')
          if (!ics) { res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('Not found') }
          res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
          return res.end(ics)
        }

        if (ep === 'session.php') {
          if (req.method === 'GET') return whoIs() ? send(res, 200, buildSession(whoIs())) : err(res, 401)
          if (req.method !== 'POST') return err(res, 405, { Allow: 'GET, POST' })
          if (req.headers['x-painel'] !== '1') return err(res, '403-origem')
          const body = await readJson(req)
          if (body && 'code' in body) { // 1.13: the one login address + 6-digit code
            if (typeof body.code !== 'string' || !/^\d{6}$/.test(body.code) || 'token' in body || 'pin' in body) return err(res, 400)
            if (codeFails >= 10) return err(res, 429, { 'Retry-After': '900' })
            const byCode = Object.entries(LOGINS).find(([, l]) => l.code === body.code)
            if (byCode) {
              return send(res, 200, buildSession(byCode[1].id), {
                'Set-Cookie': `${COOKIE}=${byCode[0]}; Path=/painel/; HttpOnly; SameSite=Lax; Max-Age=7776000`,
              })
            }
            codeFails++
            if (codeFails >= 10) return err(res, 429, { 'Retry-After': '900' })
            return err(res, '401-codigo')
          }
          if (!body || typeof body.token !== 'string' || !/^\d{4}$/.test(body.pin ?? '')) return err(res, 400)
          if (triesLeft <= 0) return err(res, 429, { 'Retry-After': '900' })
          const who = Object.entries(LOGINS).find(([, l]) => l.token === body.token)
          if (who && body.pin === MOCK_PIN) {
            triesLeft = 5
            return send(res, 200, buildSession(who[1].id), {
              'Set-Cookie': `${COOKIE}=${who[0]}; Path=/painel/; HttpOnly; SameSite=Lax; Max-Age=7776000`,
            })
          }
          triesLeft--
          if (triesLeft <= 0) return err(res, 429, { 'Retry-After': '900' })
          return send(res, 401, { ...ERRORS['401-pin'], triesLeft })
        }

        if (ep === 'admin.php') { // 3.6 / 3.7, same answers as public/api/admin.php (?_mock=push-off → push off)
          if (req.method !== 'GET' && req.method !== 'POST') return err(res, 405, { Allow: 'GET, POST' })
          if (req.method === 'GET') {
            if (!adminIn(req)) return err(res, 401)
            const view = url.searchParams.get('view')
            if (view === 'clientes') return send(res, 200, buildAdminClients())
            if (view === 'cliente') { const r = buildAdminCliente(url.searchParams.get('brand')); return send(res, r.status, r.body) } // 6.9.2.11
            if (view === 'quadro') return send(res, 200, buildAdminBoard())
          if (view === 'hoje') return send(res, 200, buildAdminHoje({ full: true })) // every row type, for the preview
            if (view === 'datas') return send(res, 200, buildAdminDatas())
            if (view === 'tarefas') return send(res, 200, buildAdminTarefas())
            if (view === 'desempenho') { // 6.9 (?_mock=sem-acesso → Instagram refuses the insights)
              const r = buildAdminDesempenho({ periodo: url.searchParams.get('periodo') ?? '30', escopo: url.searchParams.get('escopo') ?? 'todos',
                de: url.searchParams.get('de'), ate: url.searchParams.get('ate'), access: force !== 'sem-acesso' })
              return send(res, r.status, r.body)
            }
            if (view === 'capa') return err(res, 404)
            if (view === 'logo') return logo(res, url.searchParams.get('id'))
            if (view === 'item') { const it = buildAdminItemFull(url.searchParams.get('id')); return it ? send(res, 200, it) : err(res, 404) }
            if (view === 'tarefa') {
              const task = buildAdminTarefas().tasks.find((task) => task.id === url.searchParams.get('id'))
              return task ? send(res, 200, { result: 'ok', task }) : send(res, 404, ERRORS[404])
            }
            if (view === 'calendario') return send(res, 200, buildAdminCalendario())
            if (view === 'planejamento') { const r = buildAdminPlanejamento({ mes: url.searchParams.get('mes') }); return send(res, r.status, r.body) } // 6.11
            if (view === 'revisao') { const r = buildAdminRevisao({ semana: url.searchParams.get('semana') }); return send(res, r.status, r.body) } // 6.10
            if (view === 'meme_capa' || view === 'ideia_capa') { // a made-up picture
              res.writeHead(200, { 'Content-Type': 'image/svg+xml' })
              return res.end('<svg xmlns="http://www.w3.org/2000/svg" width="180" height="320"><rect width="180" height="320" fill="#5B6B86"/><circle cx="90" cy="120" r="34" fill="#FFFEFE"/><rect x="40" y="170" width="100" height="90" rx="40" fill="#FFFEFE"/></svg>')
            }
            if (view === 'ideias') { const r = buildAdminIdeias({ apply: true, pcLigado: force !== 'pc-desligado', vazio: force === 'vazio' }); return send(res, r.status, r.body) } // 6.9.2.9
            if (view === 'banco') { const r = buildAdminBanco(); return send(res, r.status, r.body) }
            if (view === 'pesquisa') { const r = buildAdminPesquisa({ brand: url.searchParams.get('brand'), apply: true, pcLigado: force !== 'pc-desligado' }); return send(res, r.status, r.body) } // 6.9.6
            if (view === 'fluxos') return send(res, 200, buildAdminFluxos({ off: force === 'desligado' })) // 6.9.7
            if (view === 'receitas') return send(res, 200, buildAdminReceitas({ vazio: force === 'vazio' })) // 6.9.9
            if (view === 'memes') { const r = buildAdminMemes({ brand: url.searchParams.get('brand'), apply: true, pcLigado: force !== 'pc-desligado' }); return send(res, r.status, r.body) } // 6.9.2
            if (view !== null) return err(res, 400)
            return send(res, 200, buildAdmin({ publicKey: force === 'push-off' ? null : MOCK_VAPID_PUBLIC }))
          }
          if (req.headers['x-painel'] !== '1') return err(res, '403-origem')
          const body = await readJson(req)
          if (body?.action === 'login') {
            if (typeof body.token !== 'string' || !/^\d{4}$/.test(body.pin ?? '')) return err(res, 400)
            if (body.token === MOCK_ADMIN_TOKEN && body.pin === MOCK_PIN) {
              return send(res, 200, { ok: true }, { 'Set-Cookie': `${ADMIN_COOKIE}=mock-admin; Path=/painel/; HttpOnly; SameSite=Lax; Max-Age=7776000` })
            }
            return send(res, 401, { ...ERRORS['401-pin'], triesLeft: 4 })
          }
          if (body?.action === 'logout') return send(res, 200, { ok: true }, { 'Set-Cookie': `${ADMIN_COOKIE}=; Path=/painel/; HttpOnly; SameSite=Lax; Max-Age=0` })
          if (!adminIn(req)) return err(res, 401)
          const mine = pushPhones.get('admin') ?? new Set()
          pushPhones.set('admin', mine)
          if (body?.action === 'push_subscribe') {
            if (typeof body.subscription?.endpoint !== 'string' || !body.subscription.endpoint.startsWith('https://')) return err(res, 400)
            mine.add(body.subscription.endpoint)
            return send(res, 200, { ok: true })
          }
          if (body?.action === 'push_unsubscribe') { mine.delete(body.endpoint); return send(res, 200, { ok: true }) }
          if (body?.action === 'push_test') return send(res, 200, { sent: mine.size })
          if (body?.action === 'status') { const r = buildAdminStatus(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'numeros') { const r = buildAdminNumeros(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'meta') { const r = buildAdminMeta(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'data') { const r = buildAdminData(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'datas_salvar') { const r = buildAdminDatasSalvar({ apply: true }); return send(res, r.status, r.body) }
          if (['plano', 'plano_apagar', 'plano_enviar'].includes(body?.action)) { const r = buildAdminPlano(body, { apply: true }); return send(res, r.status, r.body) }
          if (['receita', 'receita_ligar', 'receita_apagar', 'receita_rodar'].includes(body?.action)) { const r = buildAdminReceita(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'pesquisa_buscar') { const r = buildAdminPesquisaBuscar(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'pesquisa_semanal') { const r = buildAdminPesquisaSemanal(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'pauta_voto') { const r = buildAdminPautaVoto(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'memes_buscar') { const r = buildAdminMemesBuscar(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'meme_voto') { const r = buildAdminMemeVoto(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'tarefa') { const r = buildAdminTarefa(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'retomar') { const r = buildAdminRetomar(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'revisar_referencia') { const r = buildAdminReview(body, { apply: true }); return send(res, r.status, r.body) }
          if (body?.action === 'pausar') { const r = buildAdminPause(body, { apply: true }); return send(res, r.status, r.body) }
          const ideias = buildAdminIdeiasWrite(body, { apply: true })
          if (ideias) return send(res, ideias.status, ideias.body)
          const gravar = buildAdminGravar(body, { apply: true }) // 6.9.2.10
          if (gravar) return send(res, gravar.status, gravar.body)
          const novo = buildAdminNovo(body, { apply: true })
          if (novo) return send(res, novo.status, novo.body)
          const r = buildAdminAnswer(body, { apply: true })
          return send(res, r.status, r.body)
        }

        if (ep === 'postar.php') { // Hoje > Postar
          if (!adminIn(req)) return err(res, 401)
          if (req.method === 'GET') return send(res, 200, mockPostar(null).body)
          if (req.headers['x-painel'] !== '1') return err(res, '403-origem')
          const op = url.searchParams.get('op')
          let bytes = 0
          if (op === 'parte') for await (const chunk of req) bytes += chunk.length
          const r = mockPostar(op, { body: op === 'parte' ? null : await readJson(req), id: url.searchParams.get('id'), de: Number(url.searchParams.get('de')), bytes, capa: url.searchParams.get('capa') === '1' })
          return send(res, r.status, r.body)
        }
        if (ep === 'capa.php') { // 6.9.5.2 a made-up cover
          if (!whoIs()) return err(res, 401)
          res.setHeader('Content-Type', 'image/svg+xml')
          return res.end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 5"><path fill="#5C6B85" d="M0 0h4v5H0z"/><circle cx="2" cy="2.2" r=".8" fill="#fff"/></svg>')
        }
        if (ep === 'resultados.php') { // 6.9.5.5
          if (!whoIs()) return err(res, 401)
          const r = buildResultados(whoIs(), url.searchParams.get('periodo') ?? '30')
          return send(res, r.status, r.body)
        }
        if (ep === 'combinar.php') { // 6.11
          const who = whoIs()
          if (!who) return err(res, 401)
          if (req.method === 'GET') return send(res, 200, buildCombinar(who))
          if (req.method !== 'POST') return err(res, 405, { Allow: 'GET, POST' })
          if (req.headers['x-painel'] !== '1') return err(res, '403-origem')
          const r = buildCombinarResposta(who, await readJson(req), { apply: true })
          return send(res, r.status, r.body)
        }
        if (ep === 'logo.php') { // a client only gets the logos of that login's brands
          const who = whoIs()
          if (!who) return err(res, 401)
          return buildSession(who).brands.some((b) => b.key === url.searchParams.get('id')) ? logo(res, url.searchParams.get('id')) : err(res, 404)
        }

        if (ep === 'logout.php') {
          if (req.method !== 'POST') return err(res, 405, { Allow: 'POST' })
          if (req.headers['x-painel'] !== '1') return err(res, '403-origem')
          return send(res, 200, { ok: true }, { 'Set-Cookie': `${COOKIE}=; Path=/painel/; HttpOnly; SameSite=Lax; Max-Age=0` })
        }

        if (ep === 'approve.php') { // 2.2, same rules as public/api/approve.php (changes the fake data until restart)
          if (req.method !== 'POST') return err(res, 405, { Allow: 'POST' })
          if (req.headers['x-painel'] !== '1') return err(res, '403-origem')
          const who = whoIs()
          if (!who) return err(res, 401)
          const body = await readJson(req)
          if (!body || !['aprovar', 'ajuste', 'desfazer'].includes(body.decision) || !/^[0-9a-f]{32}$/.test(body.id ?? '')) return err(res, 400)
          if (body.comment != null && typeof body.comment !== 'string') return send(res, 422, { ...ERRORS[422], field: 'text' })
          const comment = body.decision === 'desfazer' ? '' : (body.comment ?? '').trim()
          if ((body.decision === 'ajuste' && !comment) || [...comment].length > 1000) return send(res, 422, { ...ERRORS[422], field: 'text' })
          if (body.blocked !== undefined && (typeof body.blocked !== 'boolean' || (body.blocked && body.decision !== 'ajuste'))) return err(res, 400)
          const out = buildApprove(who, body.id, body.decision, comment, { apply: true, now: nowSp(), blocked: body.blocked === true })
          return out ? send(res, 200, out) : err(res, '403-permissao')
        }

        // 2.6, same rule as the PHP send key: a repeat with the same body.key creates nothing and gets the first answer.
        // Malformed key → 400. No key (older app) → as before. Only a 200 is remembered (a refusal may be fixed and sent again).
        const sendOnce = (res, who, ep, body, build) => {
          const k = body.key
          if (k !== undefined && (typeof k !== 'string' || !/^[A-Za-z0-9_-]{16,64}$/.test(k))) return err(res, 400)
          const id = k === undefined ? null : `${who}|${ep}|${k}`
          if (id && sentKeys.has(id)) return send(res, 200, sentKeys.get(id))
          const out = build()
          if (id && out.status === 200) sentKeys.set(id, out.body)
          return send(res, out.status, out.body)
        }

        if (ep === 'suggestions.php') { // 2.3, same rules as public/api/suggestions.php (POST changes the fake data until restart)
          if (req.method !== 'GET' && req.method !== 'POST') return err(res, 405, { Allow: 'GET, POST' })
          if (req.method === 'POST' && req.headers['x-painel'] !== '1') return err(res, '403-origem')
          const who = whoIs()
          if (!who) return err(res, 401)
          if (req.method === 'GET') {
            const list = buildSuggestions(who)
            return send(res, 200, force === 'stale' ? { ...list, meta: { ...list.meta, stale: true } } : list)
          }
          const body = await readJson(req)
          if (!body) return err(res, 400)
          return sendOnce(res, who, ep, body, () => buildSuggest(who, body, { apply: true, now: nowSp(), newId: (nextSuggestion++).toString(16).padStart(32, '0') }))
        }

        if (ep === 'push.php') { // 3.3, same answers as public/api/push.php (?_mock=push-off → push off on the server)
          if (req.method !== 'GET' && req.method !== 'POST') return err(res, 405, { Allow: 'GET, POST' })
          if (req.method === 'POST' && req.headers['x-painel'] !== '1') return err(res, '403-origem')
          const who = whoIs()
          if (!who) return err(res, 401)
          const off = force === 'push-off'
          if (req.method === 'GET') return send(res, 200, off ? { enabled: false, publicKey: null } : { enabled: true, publicKey: MOCK_VAPID_PUBLIC })
          if (off) return err(res, 404)
          const body = await readJson(req)
          const mine = pushPhones.get(who) ?? new Set()
          pushPhones.set(who, mine)
          if (body?.action === 'subscribe') {
            const s = body.subscription
            if (typeof s?.endpoint !== 'string' || !s.endpoint.startsWith('https://') || typeof s?.keys?.p256dh !== 'string' || typeof s?.keys?.auth !== 'string') return err(res, 400)
            mine.add(s.endpoint)
            return send(res, 200, { ok: true })
          }
          if (body?.action === 'unsubscribe' && typeof body.endpoint === 'string') { mine.delete(body.endpoint); return send(res, 200, { ok: true }) }
          if (body?.action === 'test') return send(res, 200, { sent: mine.size })
          return err(res, 400)
        }

        if (ep === 'requests.php' || ep === 'reschedule.php') { // 2.4, same rules as the PHP (POST changes the fake data until restart)
          const methods = ep === 'requests.php' ? ['GET', 'POST'] : ['POST']
          if (!methods.includes(req.method)) return err(res, 405, { Allow: methods.join(', ') })
          if (req.method === 'POST' && req.headers['x-painel'] !== '1') return err(res, '403-origem')
          const who = whoIs()
          if (!who) return err(res, 401)
          if (req.method === 'GET') {
            const list = buildRequests(who)
            return send(res, 200, force === 'stale' ? { ...list, meta: { ...list.meta, stale: true } } : list)
          }
          const body = await readJson(req)
          if (!body || typeof body !== 'object') return err(res, 400)
          if (ep === 'requests.php') {
            return sendOnce(res, who, ep, body, () => buildRequest(who, body, { apply: true, now: nowSp(), newId: (nextRequest++).toString(16).padStart(32, '0') }))
          }
          const out = buildReschedule(who, body, { apply: true, now: MOCK_NOW })
          return send(res, out.status, out.body)
        }

        if (!['week.php', 'month.php', 'item.php', 'board.php', 'avisos.php'].includes(ep)) return next()
        if (req.method !== 'GET') return err(res, 405, { Allow: 'GET' })
        const CLIENT = whoIs()
        if (!CLIENT) return err(res, 401)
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
        if (ep === 'board.php') return send(res, 200, withStale(buildBoard(CLIENT))) // 4.1
        if (ep === 'avisos.php') return send(res, 200, withStale(buildAvisos(CLIENT))) // 4.1
        const item = buildItem(CLIENT, url.searchParams.get('id') || '')
        return item ? send(res, 200, withStale(item)) : err(res, 404)
      })
    },
  }
  // `vite preview --mode mock` (the built app + service worker, step 1.8) answers the same fake API
  plugin.configurePreviewServer = plugin.configureServer
  return plugin
}
