// npm run test:tv-reload → 6.13: the open /tv takes a new version by itself. Runs on a REAL build (the dev server has no versioned
// files), served from a temporary folder with the login and data answered by the fixtures.
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { createServer } from 'node:http'
import { build } from 'vite'
import { chromium } from 'playwright-core'

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const dir = mkdtempSync(join(tmpdir(), 'painel-tv-'))
let fails = 0
const ok = (c, name) => { if (!c) fails++; console.log(`${c ? '  ✓' : '  ✗'} ${name}`) }
const fx = (n) => readFileSync(new URL(`../src/fixtures/admin/${n}.json`, import.meta.url))
const TYPE = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.png': 'image/png' }
let mode = 'same' // same | half (new index, its files still missing) | new
let browser
let server
try {
  await build({ logLevel: 'error', build: { outDir: dir, emptyOutDir: true } })
  const html = readFileSync(join(dir, 'index.html'), 'utf8')
  const js = html.match(/assets\/[^"]+\.js/)[0]
  const newJs = js.replace('.js', 'NOVO.js')
  server = createServer((req, res) => {
    const url = new URL(req.url, 'http://x')
    const path = url.pathname.replace('/painel/', '')
    const send = (code, type, body) => { res.writeHead(code, { 'Content-Type': type }); res.end(req.method === 'HEAD' ? undefined : body) }
    if (path === 'api/admin.php') { const v = url.searchParams.get('view'); return ['hoje', 'calendario', 'desempenho'].includes(v) ? send(200, 'application/json', fx(v)) : send(404, 'application/json', '{}') }
    if (path.startsWith('api/') || path === 'sw.js') return send(404, 'application/json', '{}')
    if (path === newJs) return mode === 'new' ? send(200, TYPE['.js'], readFileSync(join(dir, js))) : send(404, 'text/html', 'não')
    if (extname(path)) { const f = join(dir, path); return existsSync(f) ? send(200, TYPE[extname(path)] ?? 'application/octet-stream', readFileSync(f)) : send(404, 'text/html', 'não') }
    return send(200, 'text/html', mode === 'same' ? html : html.replaceAll(js, newJs))
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  browser = await chromium.launch({ executablePath: CHROME })
  const page = await browser.newPage({ viewport: { width: 1040, height: 655 } })
  await page.clock.install()
  let loads = 0
  page.on('domcontentloaded', () => loads++)
  await page.goto(`http://127.0.0.1:${server.address().port}/painel/tv`)
  await page.locator('main.tvs').waitFor()
  const five = async () => { await page.clock.runFor(301000); await page.waitForTimeout(1200) }
  await five(); ok(loads === 1, 'mesma versão → não recarrega')
  mode = 'half'; await five(); ok(loads === 1, 'envio pela metade → espera')
  mode = 'new'; await five(); ok(loads === 2, 'versão nova completa → recarrega sozinha')
  await page.locator('main.tvs').waitFor()
  ok(await page.locator(`script[src*="NOVO"]`).count() === 1, 'e já roda a nova')
  await five(); ok(loads === 2, 'depois disso não fica recarregando')
} catch (e) { fails++; console.error(e) } finally { await browser?.close(); server?.close(); rmSync(dir, { recursive: true, force: true }) }
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo')
process.exit(fails ? 1 : 0)
