// npm run fixtures → (re)writes src/fixtures/** from scripts/fixtures-data.mjs.
// The fixtures are the reference output the PHP must match (step 1.4).
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  CLIENTS, POSTS, RECORDINGS, ERRORS, MOCK_ICS_TOKEN,
  buildWeek, buildMonth, buildItem, buildSession, buildIcs,
} from './fixtures-data.mjs'

const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'fixtures')
const T = CLIENTS.find((c) => c.name === 'Teste').id
const TB = CLIENTS.find((c) => c.name === 'Teste B').id

rmSync(OUT, { recursive: true, force: true })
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

// Every Teste item that is visible
for (const x of [...POSTS, ...RECORDINGS].filter((x) => x.client === T)) write(`item/${x.id}.json`, buildItem(T, x.id))

// Teste B (isolation): its week only shows its own post
write('teste-b/session.json', buildSession(TB))
write('teste-b/week/2026-12-07.json', buildWeek(TB, '2026-12-07'))

for (const [k, v] of Object.entries(ERRORS)) write(`errors/${k}.json`, v)
write('ics/teste.ics', buildIcs(MOCK_ICS_TOKEN))

console.log(`✓ ${files.length} fixtures em src/fixtures`)
