// npm run check:contract → checks every file in src/fixtures against scripts/contract.mjs.
//   - shape: every field typed, nothing extra (strict), nullability as documented
//   - times: allDay → YYYY-MM-DD, otherwise ISO 8601 with -03:00
//   - leaks: no token/PIN/Notion internals, no other client's data, no post without Cliente
//   - ICS: recordings only, RFC 5545 basics
// Exit 1 on any problem. Step 1.4 points the same checks at the real PHP responses.
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { SCHEMAS, validate, checkTimes } from './contract.mjs'
import { POSTS, RECORDINGS, SUGGESTIONS, CLIENTS, addDays, isMonday, accountBrands } from './fixtures-data.mjs'

// --dir=<folder>: check saved LIVE responses (same file layout as src/fixtures) instead of the fixtures.
// Shape, times and forbidden keys/text are checked. The Teste fixture expectations below are skipped.
const dirArg = process.argv.find((a) => a.startsWith('--dir='))
const LIVE = Boolean(dirArg)
const DIR = LIVE ? dirArg.slice(6) : join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'fixtures')
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
const files = walk(DIR).map((f) => relative(DIR, f).split(sep).join('/')).sort()

const T = CLIENTS.find((c) => c.name === 'Teste')
const TB = CLIENTS.find((c) => c.name === 'Teste B')
const CAFE = CLIENTS.find((c) => c.name === 'Teste Café')
// Which login a fixture file belongs to (folder prefix). Everything outside that login's account is a leak.
const loginOf = (f) => (f.startsWith('teste-b/') ? TB : f.startsWith('teste-cafe/') ? CAFE : T)
const accountOf = (login) => new Set(accountBrands(login.id).map((b) => b.key))
const idsOf = (clientId) => [...POSTS, ...RECORDINGS, ...SUGGESTIONS].filter((x) => x.client === clientId).map((x) => x.id)
const NO_CLIENT = POSTS.filter((p) => !p.client).map((p) => p.id)

// Keys that must never appear in any response
const FORBIDDEN_KEYS = /^(token|pin|icsToken|ics_token|properties|notion.*|googleEventId|google.*|pedidoDoCliente|clientId|cliente|whatsapp|active|ativo)$/i
const FORBIDDEN_TEXT = [/ntn_[A-Za-z0-9]/, /secret_[A-Za-z0-9]/, /api\.notion\.com/, /"Para aprovar"|"Em produção"|"IG Reel"/,
  /"Trend\/Áudio"|"Recebida"|"Em análise"|"Vai virar post"|"Não desta vez"/] // Notion labels (2.3 Sugestões)

function storiesIn(v, out = []) {
  if (Array.isArray(v)) v.forEach((x) => storiesIn(x, out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === 'stories' && x) out.push(x); else storiesIn(x, out) }
  return out
}

function brandsIn(v, out = []) {
  if (Array.isArray(v)) v.forEach((x) => brandsIn(x, out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { if (k === 'brand') out.push(x); else brandsIn(x, out) }
  return out
}

function keys(v, out = []) {
  if (Array.isArray(v)) v.forEach((x) => keys(x, out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); keys(x, out) }
  return out
}

function schemaFor(f, data) {
  if (f.startsWith('errors/')) return SCHEMAS.error
  if (f.endsWith('session.json')) return SCHEMAS.session
  if (f.endsWith('resultados.json')) return SCHEMAS.resultados
  if (f === 'combinar/combinar.json') return SCHEMAS.combinar
  if (f.startsWith('combinar/')) return SCHEMAS.combinarResposta
  if (f === 'admin/guardar.json') return SCHEMAS.adminGuardar
  if (f === 'admin/perfil.json') return SCHEMAS.adminPerfil
  if (f === 'admin/enquete.json') return SCHEMAS.adminEnquete
  if (f === 'admin/enquete-marcar.json') return SCHEMAS.adminEnqueteMarcar
  if (f === 'admin/editar.json' || f === 'admin/agendar.json') return SCHEMAS.adminEditar
  if (f === 'admin/revisao.json') return SCHEMAS.adminRevisao
  if (f === 'admin/plano-cliente.json') return SCHEMAS.adminPlano
  if (f === 'admin/numeros.json') return SCHEMAS.adminNumeros
  if (f === 'logout.json') return SCHEMAS.logout
  if (f.startsWith('approve/')) return SCHEMAS.approve
  if (f.endsWith('suggestions.json')) return SCHEMAS.suggestions
  if (f.startsWith('suggestions/')) return SCHEMAS.suggest
  if (f.endsWith('requests.json')) return SCHEMAS.requests
  if (f.startsWith('requests/')) return SCHEMAS.request
  if (f.startsWith('reschedule/')) return SCHEMAS.reschedule
  if (f === 'admin/admin.json') return SCHEMAS.admin
  if (f === 'admin/clientes.json') return SCHEMAS.adminClients
  if (f.startsWith('admin/cliente-')) return SCHEMAS.adminCliente
  if (f === 'admin/quadro.json') return SCHEMAS.adminBoard
  if (f.startsWith('admin/item-')) return data.kind === 'post' ? SCHEMAS.adminItemPost : SCHEMAS.adminItemRecording
  if (f === 'admin/status.json') return SCHEMAS.adminStatus
  if (f === 'admin/pausar.json') return SCHEMAS.adminPause
  if (f === 'admin/datas.json') return SCHEMAS.adminDatas
  if (f === 'admin/data.json') return SCHEMAS.adminData
  if (f === 'admin/datas-salvar.json') return SCHEMAS.adminDatasSalvar
  if (f === 'admin/tarefas.json') return SCHEMAS.adminTasks
  if (/^admin\/desempenho(-[a-z-]+)?\.json$/.test(f)) return SCHEMAS.adminDesempenho
  if (f === 'admin/tarefa.json' || f === 'admin/retomar.json') return SCHEMAS.adminTask
  if (f === 'admin/planejamento.json') return SCHEMAS.adminPlanejamento
  if (f === 'admin/memes.json') return SCHEMAS.adminMemes
  if (f === 'admin/meme-voto.json') return SCHEMAS.adminMemeVoto
  if (f === 'admin/memes-buscar.json' || f === 'admin/pesquisa-buscar.json') return SCHEMAS.adminTask
  if (f === 'admin/ideias.json') return SCHEMAS.adminIdeias
  if (f === 'admin/banco.json') return SCHEMAS.adminBanco
  if (f === 'admin/video-voto.json') return SCHEMAS.adminVideoVoto
  if (f === 'admin/busca-pronta.json') return SCHEMAS.adminProntas
  if (f === 'admin/videos-buscar.json') return SCHEMAS.adminTask
  if (f === 'admin/pesquisa.json') return SCHEMAS.adminPesquisa
  if (f === 'admin/pauta-voto.json') return SCHEMAS.adminPautaVoto
  if (/^admin\/fluxos(-[a-z-]+)?\.json$/.test(f)) return SCHEMAS.adminFluxos
  if (f === 'admin/receitas.json') return SCHEMAS.adminReceitas
  if (f === 'admin/receita.json') return SCHEMAS.adminReceita
  if (f === 'admin/plano.json') return SCHEMAS.adminPlano
  if (f === 'admin/gravar-escolher.json') return SCHEMAS.adminGravarEscolher
  if (f === 'admin/gravado.json') return SCHEMAS.adminGravado
  if (f === 'admin/plano-apagar.json') return SCHEMAS.adminPlanoApagar
  if (f === 'admin/plano-enviar.json') return SCHEMAS.adminPlanoEnviar
  if (f === 'admin/meta.json') return SCHEMAS.adminMeta
  if (f === 'admin/calendario.json') return SCHEMAS.adminCalendario
  if (/^admin\/hoje(-[a-z-]+)?\.json$/.test(f)) return SCHEMAS.adminHoje
  if (f.startsWith('admin/')) return SCHEMAS.adminAnswer
  if (f === 'push/status.json' || f === 'push/off.json') return SCHEMAS.pushStatus
  if (f.startsWith('push/test')) return SCHEMAS.pushTest
  if (f.startsWith('push/')) return SCHEMAS.pushOk
  if (f.endsWith('board.json')) return SCHEMAS.board
  if (f.endsWith('avisos.json')) return SCHEMAS.avisos
  if (f.includes('week/')) return SCHEMAS.week
  if (f.startsWith('month/')) return SCHEMAS.month
  if (f.startsWith('item/')) return data.kind === 'post' ? SCHEMAS.itemPost : SCHEMAS.itemRecording
  return null
}

let problems = 0
const fail = (f, msg) => { problems++; console.log(`  ✗ ${f}: ${msg}`) }

for (const f of files) {
  const raw = readFileSync(join(DIR, f), 'utf8')
  // 6.2 / 6.3: the admin board / status / hoje answers show Notion's own Status words to Bruno, on purpose (the Notion-label rule
  // is about what CLIENTS get). Secrets and API addresses are still forbidden there.
  const adminNotionWords = ['admin/quadro.json', 'admin/status.json', 'admin/calendario.json', 'admin/planejamento.json', 'admin/tarefas.json', 'admin/tarefa.json', 'admin/retomar.json'].includes(f) || /^admin\/(hoje|item-|gravar-|cliente-|editar|agendar|revisao)/.test(f)
  for (const re of FORBIDDEN_TEXT) if (re.test(raw) && !(adminNotionWords && String(re).includes('Para aprovar'))) fail(f, `contém texto proibido ${re}`)
  for (const id of NO_CLIENT) if (raw.includes(id)) fail(f, 'contém o post SEM Cliente')
  const login = loginOf(f)
  const acc = accountOf(login)
  // admin/ = Bruno's own page (3.6): it lists EVERY client's requests by name, with the Notion link, by design. Only
  // the client-isolation rules are skipped there; secrets, tokens, PINs and the schema are still checked.
  const isAdmin = f.startsWith('admin/')
  for (const other of isAdmin ? [] : CLIENTS.filter((c) => !acc.has(c.id))) {
    for (const id of idsOf(other.id)) if (raw.includes(id)) fail(f, `contém item de "${other.name}" (fora da conta)`)
    if (raw.includes(other.id)) fail(f, `contém o id de "${other.name}" (fora da conta)`)
  }
  for (const c of CLIENTS) if (c.id !== login.id && c.icsToken && raw.includes(c.icsToken)) fail(f, `contém o ICS Token de "${c.name}"`)

  if (f.endsWith('.ics')) { checkIcs(f, raw); continue }

  const data = JSON.parse(raw)
  const schema = schemaFor(f, data)
  if (!schema) { fail(f, 'arquivo sem schema no contrato'); continue }
  for (const e of validate(data, schema)) fail(f, e)
  for (const e of checkTimes(data)) fail(f, e)
  for (const k of keys(data)) if (FORBIDDEN_KEYS.test(k) && !(isAdmin && (k === 'notionUrl' || (f === 'admin/clientes.json' && k === 'active') || (k === 'cliente' && /^admin\/(plano|planejamento|revisao)/.test(f)) || (k === 'ativo' && /^admin\/(perfil|planejamento)/.test(f))))) fail(f, `campo proibido "${k}"`)
  for (const st of storiesIn(data)) if (st.posted > st.total) fail(f, `stories.posted ${st.posted} > total ${st.total}`)
  if (!LIVE && !isAdmin) for (const b of brandsIn(data)) if (!acc.has(b)) fail(f, `brand ${b} fora da conta`)
  if (schema === SCHEMAS.session) {
    const ks = data.brands.map((b) => b.key)
    if (!ks.length) fail(f, 'brands vazio (a própria conta é sempre a 1ª)')
    if (new Set(ks).size !== ks.length) fail(f, 'brands com chave repetida')
    if (new Set(data.brands.map((b) => b.color)).size !== ks.length) fail(f, 'duas marcas com a mesma cor')
    if (data.brands[0]?.name !== data.client.name) fail(f, 'brands[0] deveria ser o próprio login')
  }
  if (schema === SCHEMAS.error && ((data.error === 'pin_invalido') !== ('triesLeft' in data))) fail(f, 'triesLeft só (e sempre) em pin_invalido')
  if (schema === SCHEMAS.error && ((['bloqueado', 'limite_acoes'].includes(data.error)) !== ('retryAfter' in data))) fail(f, 'retryAfter só (e sempre) em bloqueado / limite_acoes')
  if (schema === SCHEMAS.error && 'field' in data && data.error !== 'entrada_invalida') fail(f, 'field só em entrada_invalida')

  if (schema === SCHEMAS.week) {
    if (!isMonday(data.start)) fail(f, 'start não é segunda-feira')
    if (data.end !== addDays(data.start, 6)) fail(f, 'end ≠ start + 6 dias')
    data.days.forEach((d, i) => { if (d.date !== addDays(data.start, i)) fail(f, `days[${i}] fora de ordem`) })
  }
  if (schema === SCHEMAS.month) {
    data.days.forEach((d, i) => {
      if (!d.date.startsWith(data.month)) fail(f, `days[${i}] fora do mês`)
      if (!d.items.length) fail(f, `days[${i}] sem itens (o mês só lista dias com itens)`)
      if (i && d.date <= data.days[i - 1].date) fail(f, 'days fora de ordem')
    })
  }
}

// Specific expectations from the 0.3 test data (the fixtures must mirror it)
if (!LIVE) checkFixtureExpectations()
function checkFixtureExpectations() {
const read = (f) => JSON.parse(readFileSync(join(DIR, f), 'utf8'))
const titlesOn = (w, date) => w.days.find((d) => d.date === date).items.map((x) => x.title)
const w = read('week/2026-12-07.json')
const expect = (ok, msg) => { if (!ok) fail('week/2026-12-07.json', msg) }
const wPosts = w.days.flatMap((d) => d.items).filter((x) => x.kind === 'post')
expect(wPosts.filter((x) => x.brand === T.id).length === 4 + 2 + 3, 'deveria ter 4 + 2 (aprovações 2.2) + 3 (dia cheio) posts do Teste na semana')
expect(wPosts.length === 6 + 3 * 3, 'deveria ter 15 posts na semana (Teste + Teste Loja + Teste Café)')
const heavy = w.days.find((d) => d.date === '2026-12-10').items
const st = heavy.filter((x) => x.stories).map((x) => `${x.stories.posted}/${x.stories.total}`).sort().join()
expect(st === '0/2,1/2,2/2', `dia cheio: 3 linhas de stories 0/2, 1/2, 2/2 (veio ${st})`)
expect(heavy.filter((x) => x.stories).every((x) => x.allDay), 'linhas de stories são do dia (allDay)')
expect(!heavy.some((x) => /^Teste (B|B Filial|C):/.test(x.title)), 'dia cheio: nada de Teste B / Teste C / Teste B Filial')
expect(titlesOn(w, '2026-12-11').includes('Teste: virada') && titlesOn(w, '2026-12-12').includes('Teste: virada'), 'gravação da virada deveria aparecer em 11 e 12/12')
expect(w.days.find((d) => d.date === '2026-12-12').items.find((x) => x.title === 'Teste: só o dia')?.allDay === true, 'post "só o dia" deveria ser allDay')
expect(titlesOn(w, '2026-12-12')[0] === 'Teste: só o dia', 'itens allDay vêm primeiro no dia')
const rec = read('item/0000000000000000000000000000c101.json')
if (rec.item.posts.length !== 2) fail('item/…c101.json', 'gravação deveria ter 2 posts ligados')
const wb = read('teste-b/week/2026-12-07.json')
if (wb.days.flatMap((d) => d.items).map((x) => x.title).join() !== 'Teste B Filial: post,Teste B: post') fail('teste-b/week', 'Teste B deveria ver o próprio post + o da Teste B Filial')
const s = read('session.json')
if (s.brands.map((b) => b.name).join() !== 'Teste,Teste Café,Teste Loja') fail('session.json', 'marcas do Teste: Teste, Teste Café, Teste Loja')
const wc = read('teste-cafe/week/2026-12-07.json').days.flatMap((d) => d.items)
if (wc.length !== 3 || wc.some((x) => !x.title.startsWith('Teste Café:'))) fail('teste-cafe/week', 'login próprio da Teste Café: só os 8 itens dela')
// 2.3 suggestions
const sg = read('suggestions.json').items
const sid = (x) => x.id.slice(-4)
if (sg.map(sid).join() !== '5101,5201,5102,5103,5104,5105') fail('suggestions.json', `Teste + Teste Loja, da mais nova para a mais velha (veio ${sg.map(sid).join()})`)
if (sg.find((x) => sid(x) === '5103')?.post?.id !== POSTS.find((p) => p.title === 'Teste: para aprovar').id) fail('suggestions.json', '5103: Post gerado = post do Teste → post')
if (sg.find((x) => sid(x) === '5105')?.post !== null) fail('suggestions.json', '5105: Post gerado de OUTRO cliente → post null')
if (sg.find((x) => sid(x) === '5201')?.brand !== CLIENTS.find((c) => c.name === 'Teste Loja').id) fail('suggestions.json', '5201 é da marca Teste Loja')
if (read('teste-b/suggestions.json').items.map(sid).join() !== '5301') fail('teste-b/suggestions.json', 'Teste B vê só a sugestão dela')
const created = read('suggestions/created.json').item
if (created.status !== 'recebida' || created.title !== 'Link do Instagram' || created.note !== null) fail('suggestions/created.json', 'nova: recebida, "Link do Instagram", sem nota')
// 2.4 recording requests
const rq = read('requests.json').items
const rqs = rq.map((x) => `${x.id.slice(-4)}:${x.status}`).join()
if (rqs !== 'c103:pedido_remarcacao,c104:solicitada_cliente') fail('requests.json', `remarcação (com data) e depois o pedido novo (sem data) (veio ${rqs})`)
if (rq[1]?.start !== null || rq[1]?.allDay !== false) fail('requests.json', 'pedido novo: start null, allDay false')
if (read('teste-b/requests.json').items.map((x) => x.id.slice(-4)).join() !== 'c301') fail('teste-b/requests.json', 'Teste B vê só o pedido dela')
const novo = read('requests/created.json').item
if (novo.title !== 'Pedido de gravação · sex 18/12 (tarde), seg 21/12 (manhã) ou ter 22/12' || novo.start !== null || novo.status !== 'solicitada_cliente')
  fail('requests/created.json', `título com as 3 datas, sem data, solicitada_cliente (veio "${novo.title}")`)
const rs = read('reschedule/ok.json')
if (rs.result !== 'ok' || rs.item?.status !== 'pedido_remarcacao' || rs.item?.start !== '2026-12-09T14:00:00-03:00') fail('reschedule/ok.json', 'ok: pedido_remarcacao com a MESMA data')
if (read('reschedule/nao-remarcavel.json').item !== null) fail('reschedule/nao-remarcavel.json', 'pedido sem data → item null')
if (!titlesOn(read('week/2026-12-14.json'), '2026-12-17').includes('Teste: estúdio')) fail('week/2026-12-14.json', 'a remarcação pedida continua na data atual')
}

function checkIcs(f, raw) {
  if (!raw.startsWith('BEGIN:VCALENDAR\r\n') || !raw.endsWith('END:VCALENDAR\r\n')) fail(f, 'não começa/termina com VCALENDAR + CRLF')
  if (/[^\r]\n/.test(raw)) fail(f, 'quebra de linha sem CR (precisa ser CRLF)')
  raw.split('\r\n').forEach((l, i) => { if (Buffer.byteLength(l, 'utf8') > 75) fail(f, `linha ${i + 1} > 75 bytes (sem dobra)`) })
  const unfolded = raw.replace(/\r\n /g, '')
  for (const k of ['VERSION:2.0', 'PRODID:', 'BEGIN:VTIMEZONE', 'TZID:America/Sao_Paulo']) if (!unfolded.includes(k)) fail(f, `falta ${k}`)
  const events = unfolded.split('BEGIN:VEVENT').length - 1
  const acc = accountOf(f.includes('cafe') ? CAFE : T)
  const expected = RECORDINGS.filter((r) => acc.has(r.client) && r.start).length // a request with no date (2.4) is not an event
  if (events !== expected) fail(f, `${events} eventos, esperado ${expected} (só gravações da conta)`)
  for (const p of POSTS) if (unfolded.includes(p.id) || unfolded.includes(p.title)) fail(f, `contém um POST ("${p.title}"): o ICS é só gravações`)
  if (!f.includes('cafe')) {
    for (const want of ['SUMMARY:Teste Loja · Gravação na loja', 'DTSTART;VALUE=DATE:20261215', 'DTEND;VALUE=DATE:20261217', 'SUMMARY:Teste: virada'])
      if (!unfolded.includes(want)) fail(f, `falta "${want}" (prefixo da marca / dia inteiro com DTEND exclusivo / título que já tem a marca)`)
  }
  for (const block of unfolded.split('BEGIN:VEVENT').slice(1)) {
    for (const k of ['UID:', 'DTSTAMP:', 'DTSTART', 'DTEND', 'SUMMARY:']) if (!block.includes(k)) fail(f, `VEVENT sem ${k}`)
  }
}

const what = LIVE ? 'respostas reais' : 'fixtures'
console.log(problems ? `\n${problems} problema(s) em ${files.length} ${what}.` : `✓ ${files.length} ${what} batem com o contrato.`)
process.exit(problems ? 1 : 0)
