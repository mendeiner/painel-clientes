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
import { POSTS, RECORDINGS, CLIENTS, addDays, isMonday } from './fixtures-data.mjs'

// --dir=<folder>: check saved LIVE responses (same file layout as src/fixtures) instead of the fixtures.
// Shape, times and forbidden keys/text are checked. The Teste fixture expectations below are skipped.
const dirArg = process.argv.find((a) => a.startsWith('--dir='))
const LIVE = Boolean(dirArg)
const DIR = LIVE ? dirArg.slice(6) : join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'fixtures')
const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
const files = walk(DIR).map((f) => relative(DIR, f).split(sep).join('/')).sort()

const T = CLIENTS.find((c) => c.name === 'Teste')
const TB = CLIENTS.find((c) => c.name === 'Teste B')
const idsOf = (clientId) => [...POSTS, ...RECORDINGS].filter((x) => x.client === clientId).map((x) => x.id)
const NO_CLIENT = POSTS.filter((p) => !p.client).map((p) => p.id)

// Keys that must never appear in any response
const FORBIDDEN_KEYS = /^(token|pin|icsToken|ics_token|properties|notion.*|googleEventId|google.*|pedidoDoCliente|clientId|cliente|whatsapp|active|ativo)$/i
const FORBIDDEN_TEXT = [/ntn_[A-Za-z0-9]/, /secret_[A-Za-z0-9]/, /api\.notion\.com/, /"Para aprovar"|"Em produção"|"IG Reel"/]

function keys(v, out = []) {
  if (Array.isArray(v)) v.forEach((x) => keys(x, out))
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) { out.push(k); keys(x, out) }
  return out
}

function schemaFor(f, data) {
  if (f.startsWith('errors/')) return SCHEMAS.error
  if (f.endsWith('session.json')) return SCHEMAS.session
  if (f === 'logout.json') return SCHEMAS.logout
  if (f.includes('week/')) return SCHEMAS.week
  if (f.startsWith('month/')) return SCHEMAS.month
  if (f.startsWith('item/')) return data.kind === 'post' ? SCHEMAS.itemPost : SCHEMAS.itemRecording
  return null
}

let problems = 0
const fail = (f, msg) => { problems++; console.log(`  ✗ ${f}: ${msg}`) }

for (const f of files) {
  const raw = readFileSync(join(DIR, f), 'utf8')
  for (const re of FORBIDDEN_TEXT) if (re.test(raw)) fail(f, `contém texto proibido ${re}`)
  for (const id of NO_CLIENT) if (raw.includes(id)) fail(f, 'contém o post SEM Cliente')
  const own = f.startsWith('teste-b/') ? TB : T
  const other = own === T ? TB : T
  for (const id of idsOf(other.id)) if (raw.includes(id)) fail(f, `contém item de "${other.name}"`)
  if (raw.includes(other.icsToken)) fail(f, `contém o ICS Token de "${other.name}"`)

  if (f.endsWith('.ics')) { checkIcs(f, raw); continue }

  const data = JSON.parse(raw)
  const schema = schemaFor(f, data)
  if (!schema) { fail(f, 'arquivo sem schema no contrato'); continue }
  for (const e of validate(data, schema)) fail(f, e)
  for (const e of checkTimes(data)) fail(f, e)
  for (const k of keys(data)) if (FORBIDDEN_KEYS.test(k)) fail(f, `campo proibido "${k}"`)
  if (schema === SCHEMAS.error && ((data.error === 'pin_invalido') !== ('triesLeft' in data))) fail(f, 'triesLeft só (e sempre) em pin_invalido')
  if (schema === SCHEMAS.error && ((data.error === 'bloqueado') !== ('retryAfter' in data))) fail(f, 'retryAfter só (e sempre) em bloqueado')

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
expect(w.days.flatMap((d) => d.items).filter((x) => x.kind === 'post').length === 4, 'deveria ter 4 posts do Teste na semana')
expect(titlesOn(w, '2026-12-11').includes('Teste: virada') && titlesOn(w, '2026-12-12').includes('Teste: virada'), 'gravação da virada deveria aparecer em 11 e 12/12')
expect(w.days.find((d) => d.date === '2026-12-12').items.find((x) => x.title === 'Teste: só o dia')?.allDay === true, 'post "só o dia" deveria ser allDay')
expect(titlesOn(w, '2026-12-12')[0] === 'Teste: só o dia', 'itens allDay vêm primeiro no dia')
const rec = read('item/0000000000000000000000000000c101.json')
if (rec.item.posts.length !== 2) fail('item/…c101.json', 'gravação deveria ter 2 posts ligados')
const wb = read('teste-b/week/2026-12-07.json')
if (wb.days.flatMap((d) => d.items).map((x) => x.title).join() !== 'Teste B: post') fail('teste-b/week', 'Teste B deveria ver só o próprio post')
}

function checkIcs(f, raw) {
  if (!raw.startsWith('BEGIN:VCALENDAR\r\n') || !raw.endsWith('END:VCALENDAR\r\n')) fail(f, 'não começa/termina com VCALENDAR + CRLF')
  if (/[^\r]\n/.test(raw)) fail(f, 'quebra de linha sem CR (precisa ser CRLF)')
  raw.split('\r\n').forEach((l, i) => { if (Buffer.byteLength(l, 'utf8') > 75) fail(f, `linha ${i + 1} > 75 bytes (sem dobra)`) })
  const unfolded = raw.replace(/\r\n /g, '')
  for (const k of ['VERSION:2.0', 'PRODID:']) if (!unfolded.includes(k)) fail(f, `falta ${k}`)
  const events = unfolded.split('BEGIN:VEVENT').length - 1
  const expected = RECORDINGS.filter((r) => r.client === T.id).length
  if (events !== expected) fail(f, `${events} eventos, esperado ${expected} (só gravações do Teste)`)
  for (const p of POSTS) if (unfolded.includes(p.id) || unfolded.includes(p.title)) fail(f, `contém um POST ("${p.title}"): o ICS é só gravações`)
  for (const block of unfolded.split('BEGIN:VEVENT').slice(1)) {
    for (const k of ['UID:', 'DTSTAMP:', 'DTSTART', 'DTEND', 'SUMMARY:']) if (!block.includes(k)) fail(f, `VEVENT sem ${k}`)
  }
}

const what = LIVE ? 'respostas reais' : 'fixtures'
console.log(problems ? `\n${problems} problema(s) em ${files.length} ${what}.` : `✓ ${files.length} ${what} batem com o contrato.`)
process.exit(problems ? 1 : 0)
