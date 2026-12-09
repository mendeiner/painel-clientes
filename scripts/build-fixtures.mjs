// npm run fixtures → (re)writes src/fixtures/** from scripts/fixtures-data.mjs.
// The fixtures are the reference output the PHP must match (step 1.4).
import { mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CLIENTS, POSTS, RECORDINGS, ERRORS, MOCK_ICS_TOKEN,
  buildWeek, buildMonth, buildItem, buildSession, buildIcs, buildApprove, buildSuggestions, buildSuggest,
} from './fixtures-data.mjs'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'fixtures')
const T = CLIENTS.find((c) => c.name === 'Teste').id
const TB = CLIENTS.find((c) => c.name === 'Teste B').id

// Files are overwritten in place and stale ones removed at the end. Deleting the whole folder
// fails on Windows while a dev server is watching it (folders get stuck "delete pending").
const files = []
function write(rel, data) {
  const p = join(OUT, rel)
  mkdirSync(dirname(p), { recursive: true })
  writeFileSync(p, typeof data === 'string' ? data : JSON.stringify(data, null, 2) + '\n')
  files.push(rel)
}

write('session.json', buildSession(T))
write('logout.json', { ok: true })

// Teste: the test week, the old post's week, next month's week
for (const w of ['2026-12-07', '2026-06-08', '2027-01-11']) write(`week/${w}.json`, buildWeek(T, w))
for (const m of ['2026-12', '2026-06', '2027-01']) write(`month/${m}.json`, buildMonth(T, m))

// Every Teste item that is visible (the original set; the heavy-day items are covered by the week)
for (const x of [...POSTS, ...RECORDINGS].filter((x) => x.client === T && !x.title.includes(' do dia') && !x.title.endsWith(': stories')))
  write(`item/${x.id}.json`, buildItem(T, x.id))
// One item of another brand of the same account (Teste Loja: post do dia) is visible to Teste, and one stories row
write(`item/${POSTS.find((p) => p.title === 'Teste Loja: stories').id}.json`, buildItem(T, POSTS.find((p) => p.title === 'Teste Loja: stories').id))
write(`item/${POSTS.find((p) => p.title === 'Teste Loja: post do dia').id}.json`, buildItem(T, POSTS.find((p) => p.title === 'Teste Loja: post do dia').id))

// Teste B (isolation): its week only shows its own post
write('teste-b/session.json', buildSession(TB))
write('teste-b/week/2026-12-07.json', buildWeek(TB, '2026-12-07'))

// Teste Café has its own login too: it sees only itself
const CAFE = CLIENTS.find((c) => c.name === 'Teste Café')
write('teste-cafe/session.json', buildSession(CAFE.id))
write('teste-cafe/week/2026-12-07.json', buildWeek(CAFE.id, '2026-12-07'))

for (const [k, v] of Object.entries(ERRORS)) write(`errors/${k}.json`, v)
// 2.2 approve.php answers (on copies: POSTS is not changed)
const pid = (title) => POSTS.find((p) => p.title === title).id
write('approve/ok-aprovar.json', buildApprove(T, pid('Teste: para aprovar'), 'aprovar', ''))
write('approve/ok-ajuste.json', buildApprove(T, pid('Teste: para aprovar'), 'ajuste', 'Pode cortar os 2 primeiros segundos?'))
write('approve/ja-respondido.json', buildApprove(T, pid('Teste: aprovado'), 'aprovar', ''))
write('approve/fora-de-aprovacao.json', buildApprove(T, pid('Teste: em produção'), 'aprovar', ''))
// 2.3 suggestions: Teste's list (its brands included), Teste B's (isolation), a POST answer (on a copy)
write('suggestions.json', buildSuggestions(T))
write('teste-b/suggestions.json', buildSuggestions(TB))
write('suggestions/created.json', buildSuggest(T, { type: 'reel', link: 'https://www.instagram.com/reel/EXEMPLO-NOVO/' }).body)
write('suggestions/created-ideia.json', buildSuggest(T, { brand: CLIENTS.find((c) => c.name === 'Teste Loja').id, type: 'ideia',
  note: 'Mostrar a vitrine sendo montada\nem timelapse, com a música do último reel.' }).body)
write('ics/teste.ics', buildIcs(MOCK_ICS_TOKEN))
write('ics/teste-cafe.ics', buildIcs(CLIENTS.find((c) => c.name === 'Teste Café').icsToken)) // own login, 1 brand, no recordings

const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]))
for (const f of walk(OUT)) if (!files.includes(relative(OUT, f).split(sep).join('/'))) rmSync(f)
console.log(`✓ ${files.length} fixtures em src/fixtures`)
