// Preview of the stories row and of one login per person, in front of scripts/mock-api.mjs (which stays as it is).
// Codes: Ana 111222 · Beto 333444 · Caio 555666, all three on the account "Teste" (3 brands). Bruno's link as in mock-api.mjs.
// Everything lives in memory: restart = back to the start.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { CLIENTS, ERRORS, MOCK_CODE, MOCK_TODAY, POSTS, accountBrands } from './fixtures-data.mjs'

const T = CLIENTS.find((c) => c.name === 'Teste').id
const LOJA = CLIENTS.find((c) => c.name === 'Teste Loja').id
const pid = (title) => POSTS.find((p) => p.title === title).id
const sp = (time) => `${MOCK_TODAY}T${time}:00-03:00`
const NOW = sp('10:05')
const FILM = fileURLToPath(new URL('../private/preview-stories/teste.mp4', import.meta.url)) // made by hand, gitignored; missing = a picture instead

const midia = (f) => `/painel/api/stories-midia?f=${f}`
const film = existsSync(FILM) ? { tipo: 'video', url: midia('filme'), capa: midia('2') } : { tipo: 'imagem', url: midia('2') }
const LIVE = [
  { id: 's1', brand: T, at: sp('07:40'), tipo: 'imagem', url: midia('1'), link: null, post: pid('Teste: publicado') },
  { id: 's2', brand: T, at: sp('08:55'), ...film, link: null, post: null },
  { id: 's3', brand: T, at: sp('09:50'), tipo: 'imagem', url: midia('3'), link: null, post: null },
  { id: 's4', brand: LOJA, at: sp('09:20'), tipo: 'imagem', url: midia('4'), link: null, post: null },
  { id: 's5', brand: LOJA, at: sp('09:21'), ...film, link: null, post: null },
]
const PICS = { 1: ['#7A3B12', '#F08A24', 'Prato do dia'], 2: ['#01224D', '#2F6FED', 'Na cozinha'], 3: ['#5C0E40', '#FE214D', 'Sobremesa'], 4: ['#0B4F3A', '#17A673', 'Vitrine nova'] }
const pic = ([a, b, text]) => `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1920" viewBox="0 0 1080 1920"><defs><linearGradient id="g" x2="1" y2="1"><stop stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs><path fill="url(#g)" d="M0 0h1080v1920H0z"/><circle cx="540" cy="860" r="330" fill="#fff" opacity=".92"/><circle cx="540" cy="860" r="235" fill="${b}"/><text x="540" y="1400" font-family="Montserrat,sans-serif" font-weight="800" font-size="92" fill="#fff" text-anchor="middle">${text}</text><text x="540" y="1490" font-family="Montserrat,sans-serif" font-size="46" fill="#fff" text-anchor="middle">imagem de teste</text></svg>`

const PEOPLE = [
  { id: 'p1', conta: T, nome: 'Ana Teste', codigo: '111222', ativo: true, ultimoAcesso: sp('09:12') },
  { id: 'p2', conta: T, nome: 'Beto Teste', codigo: '333444', ativo: true, ultimoAcesso: '2026-12-07T18:30:00-03:00' },
  { id: 'p3', conta: T, nome: 'Caio Teste', codigo: '555666', ativo: true, ultimoAcesso: null },
]
const SEEN = new Map([['p1', new Set(['s1'])], ['p2', new Set(['s1', 's2', 's3', 's4', 's5'])]])
const ANSWERED = new Map([[pid('Teste: aprovado'), 'p1'], [pid('Teste: ajuste pedido'), 'p2']]) // post → who
const ACTIONS = [
  { conta: T, quem: 'p2', texto: 'pediu ajuste em', id: pid('Teste: ajuste pedido'), title: 'Teste: ajuste pedido', at: sp('09:30') },
  { conta: T, quem: 'p1', texto: 'aprovou', id: pid('Teste: aprovado'), title: 'Teste: aprovado', at: sp('09:12') },
  { conta: T, quem: 'p2', texto: 'pediu uma gravação:', id: null, title: 'sex 18/12 ou seg 21/12', at: '2026-12-07T16:20:00-03:00' },
]

const cookie = (req, name) => (req.headers.cookie || '').split(/;\s*/).find((c) => c.startsWith(`${name}=`))?.slice(name.length + 1)
const isAdmin = (req) => cookie(req, 'painel_a') === 'mock-admin'
const personOf = (req) => PEOPLE.find((p) => p.id === cookie(req, 'painel_p') && p.ativo) ?? null
const seenBy = (who) => SEEN.get(who) ?? SEEN.set(who, new Set()).get(who)
const nameOf = (id) => PEOPLE.find((p) => p.id === id)?.nome

function stories(conta, who, admin) {
  const own = accountBrands(conta).map((b) => b.key)
  const people = PEOPLE.filter((p) => p.conta === conta)
  return { agora: NOW, marcas: own.map((brand) => ({ brand, stories: LIVE.filter((s) => s.brand === brand).map(({ brand: _, ...s }) => ({ ...s, visto: seenBy(who).has(s.id),
    ...(admin ? { vistoPor: people.filter((p) => seenBy(p.id).has(s.id)).map((p) => p.nome) } : {}) })) })) }
}
function newCode() {
  for (;;) { const c = String(Math.floor(100000 + Math.random() * 900000)); if (!PEOPLE.some((p) => p.codigo === c)) return c }
}

const json = (res, status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)) }
/** Changes the JSON answer that mock-api.mjs is about to give. */
function change(res, fn) {
  const end = res.end.bind(res)
  res.end = (body) => { let out = body; try { out = JSON.stringify(fn(JSON.parse(body)) ?? JSON.parse(body)) } catch { /* not JSON: as it is */ } return end(out) }
}
/** Reads the body and leaves it there for mock-api.mjs. */
async function peek(req) {
  let raw = ''
  for await (const chunk of req) raw += chunk
  const put = (text) => { req[Symbol.asyncIterator] = async function* () { yield text } }
  put(raw)
  let body = null
  try { body = JSON.parse(raw) } catch { /* mock-api answers 400 */ }
  return { body, put: (b) => put(JSON.stringify(b)) }
}
const addCookie = (res, value) => res.setHeader('Set-Cookie', [res.getHeader('Set-Cookie') ?? [], `painel_p=${value}; Path=/painel/; HttpOnly; SameSite=Lax; Max-Age=${value ? 7776000 : 0}`].flat())

export default function storiesMock() {
  return {
    name: 'painel-stories-mock',
    configureServer(server) {
      server.middlewares.use('/painel/api', async (req, res, next) => {
        const url = new URL(req.url, 'http://x')
        const ep = url.pathname.slice(1)
        const q = (k) => url.searchParams.get(k)
        const post = req.method === 'POST'

        if (ep === 'stories-midia') {
          if (q('f') !== 'filme') {
            if (!PICS[q('f')]) return json(res, 404, ERRORS[404])
            res.setHeader('Content-Type', 'image/svg+xml')
            return res.end(pic(PICS[q('f')]))
          }
          const size = statSync(FILM).size // Chrome asks for a video in ranges
          const [, a, b] = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '') ?? [null, '0', '']
          const from = Number(a)
          const to = b ? Math.min(Number(b), size - 1) : size - 1
          res.writeHead(req.headers.range ? 206 : 200, { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Content-Length': to - from + 1, 'Content-Range': `bytes ${from}-${to}/${size}` })
          return createReadStream(FILM, { start: from, end: to }).pipe(res)
        }
        if (ep === 'stories.php') {
          if (!cookie(req, 'painel_s')) return json(res, 401, ERRORS[401])
          const conta = cookie(req, 'painel_s') === 'mock' ? T : CLIENTS.find((c) => c.name === 'Teste Café').id
          const who = personOf(req)?.id ?? `conta:${conta}`
          if (post) { const { body } = await peek(req); if (LIVE.some((s) => s.id === body?.id)) seenBy(who).add(body.id); return json(res, 200, { ok: true }) }
          return json(res, 200, stories(conta, who, false))
        }
        if (ep === 'ver.php' && q('ep') === 'stories') return isAdmin(req) ? json(res, 200, stories(q('c'), 'ver', false)) : json(res, 401, ERRORS[401])

        if (ep === 'session.php') {
          if (post) {
            const { body, put } = await peek(req)
            const p = PEOPLE.find((x) => x.codigo === body?.code)
            if (p && !p.ativo) return json(res, 403, ERRORS[403])
            if (p) { put({ code: MOCK_CODE }); p.ultimoAcesso = NOW }
            change(res, (r) => { if (res.statusCode === 200) { addCookie(res, p?.id ?? ''); return p ? { ...r, pessoa: { id: p.id, nome: p.nome } } : r } })
          } else {
            const p = personOf(req)
            if (cookie(req, 'painel_p') && !p) return json(res, 401, ERRORS[401]) // access taken away
            change(res, (r) => (p && r.client ? { ...r, pessoa: { id: p.id, nome: p.nome } } : r))
          }
          return next()
        }
        if (ep === 'logout.php') { change(res, () => { addCookie(res, '') }); return next() }

        if (ep === 'approve.php' && post) {
          const { body } = await peek(req)
          const p = personOf(req)
          change(res, (r) => {
            if (r.result !== 'ok') return r
            if (body.decision === 'desfazer') {
              ANSWERED.delete(body.id)
              const i = ACTIONS.findIndex((a) => a.id === body.id)
              if (i >= 0) ACTIONS.splice(i, 1)
            } else if (p) {
              ANSWERED.set(body.id, p.id)
              ACTIONS.unshift({ conta: p.conta, quem: p.id, texto: body.decision === 'aprovar' ? 'aprovou' : 'pediu ajuste em', id: body.id, title: r.item?.title ?? '', at: NOW })
            }
            return r
          })
          return next()
        }
        const who = ANSWERED.get(q('id'))
        if ((ep === 'item.php' || (ep === 'ver.php' && q('ep') === 'item')) && who) {
          change(res, (r) => { if (r.item?.answer) r.item.answer.por = { id: who, nome: nameOf(who) }; return r })
          return next()
        }

        if (ep === 'admin.php' && isAdmin(req)) {
          if (!post) {
            if (q('view') === 'stories') return json(res, 200, stories(T, 'bruno', true))
            if (q('view') === 'pessoas') {
              const live = LIVE.filter((s) => accountBrands(q('id')).some((b) => b.key === s.brand))
              return json(res, 200, { stories: live.length, pessoas: PEOPLE.filter((p) => p.conta === q('id')).map(({ id, nome, ativo, ultimoAcesso }) => ({ id, nome, ativo, ultimoAcesso, vistos: live.filter((s) => seenBy(id).has(s.id)).length })),
                acoes: ACTIONS.filter((a) => a.conta === q('id')).slice(0, 6).map((a) => ({ nome: nameOf(a.quem), texto: a.texto, id: a.id, title: a.title, at: a.at })) })
            }
            if (q('view') === 'item' && who) change(res, (r) => { if (r.item) r.item.respondidoPor = nameOf(who); return r })
            return next()
          }
          const { body } = await peek(req)
          if (body?.action === 'story_visto') { seenBy('bruno').add(body.id); return json(res, 200, { ok: true }) }
          if (['pessoa_nova', 'pessoa_codigo', 'pessoa_ativa'].includes(body?.action)) {
            let p = PEOPLE.find((x) => x.id === body.id && x.conta === body.conta)
            if (body.action === 'pessoa_nova') PEOPLE.push(p = { id: `p${PEOPLE.length + 1}`, conta: body.conta, nome: String(body.nome).slice(0, 40), codigo: '', ativo: true, ultimoAcesso: null })
            if (!p) return json(res, 404, ERRORS[404])
            if (body.action === 'pessoa_ativa') { p.ativo = body.on === true; return json(res, 200, { ok: true }) }
            p.codigo = newCode()
            return json(res, 200, { ok: true, nome: p.nome, codigo: p.codigo })
          }
        }
        return next()
      })
    },
  }
}
