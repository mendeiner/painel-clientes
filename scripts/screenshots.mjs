// npm run screens → screenshots of every screen/state at phone sizes, from the MOCK API.
// Starts `vite --mode mock` on port 5199, drives the installed Chrome (playwright-core,
// no browser download), saves PNGs into docs/screens/<step>/.  Fake Teste data only.
import { spawn, execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { ERRORS, MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const STEP = process.argv[2] || '1.5'
const OUT = join('docs', 'screens', STEP)
const PORT = 5199
const BASE = `http://localhost:${PORT}/painel`
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => { try { execSync(`if exist "${p}" (exit 0) else (exit 1)`, { shell: 'cmd.exe' }); return true } catch { return false } })

const DEVICES = [
  { name: 'iphone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 },
  { name: 'android', viewport: { width: 412, height: 915 }, deviceScaleFactor: 2 },
]

mkdirSync(OUT, { recursive: true })
const vite = spawn('npx', ['vite', '--mode', 'mock', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore' })
const stop = () => { try { execSync(`taskkill /pid ${vite.pid} /T /F`, { stdio: 'ignore' }) } catch { /* gone */ } }

async function waitServer() {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) return } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error('vite não subiu')
}

const shots = []
const contexts = []
async function shot(page, dev, name) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400)
  const file = join(OUT, `${dev.name}-${name}.png`)
  await page.screenshot({ path: file })
  shots.push(file)
}
const typePin = async (page, pin) => { for (const d of pin) await page.getByRole('button', { name: d, exact: true }).click() }

try {
  await waitServer()
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  for (const dev of DEVICES) {
    const ctx = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: dev.deviceScaleFactor, isMobile: true, hasTouch: true, locale: 'pt-BR' })
    contexts.push(ctx)
    const page = await ctx.newPage()
    page.on('pageerror', (e) => console.error('  [erro na página]', e.message))

    await page.goto(`${BASE}/`)
    await page.getByText('Use o link').waitFor()
    await shot(page, dev, '01-sem-link')

    await page.goto(`${BASE}/c/${MOCK_LINK_TOKEN}`)
    await page.getByText('Digite seu PIN').waitFor()
    await shot(page, dev, '02-pin-vazio')

    await typePin(page, '12')
    await shot(page, dev, '03-pin-digitando')
    await page.getByRole('button', { name: 'Apagar' }).click()
    await page.getByRole('button', { name: 'Apagar' }).click()

    await typePin(page, '0000')
    await page.getByText('PIN incorreto').waitFor()
    await page.waitForTimeout(400)
    await shot(page, dev, '04-pin-errado')

    // Lockout: the API answers 429 (forced, so the mock's counter is not used up)
    await page.route('**/api/session.php', (r) => (r.request().method() === 'POST'
      ? r.fulfill({ status: 429, headers: { 'Retry-After': '900' }, contentType: 'application/json', body: JSON.stringify(ERRORS[429]) })
      : r.fallback()))
    await typePin(page, '9999')
    await page.getByText('Muitas tentativas').waitFor()
    await page.waitForTimeout(1200)
    await shot(page, dev, '05-pin-bloqueado')
    await page.unroute('**/api/session.php')
    await page.evaluate(() => sessionStorage.clear())
    await page.reload()

    await page.getByText('Digite seu PIN').waitFor()
    await typePin(page, MOCK_PIN)
    await page.waitForURL('**/semana')
    await page.getByText('Esta semana').waitFor()
    await page.getByText('Teste: para aprovar').waitFor()
    await shot(page, dev, '06-semana')
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot(page, dev, '06b-semana-rolada')

    await page.getByRole('link', { name: 'Mês' }).click()
    await page.getByRole('heading', { name: 'Dezembro', exact: true }).waitFor()
    await shot(page, dev, '07-mes')
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot(page, dev, '07a-mes-lista')
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.getByRole('button', { name: /^sexta, 11 de dezembro/ }).click()
    await page.getByRole('dialog').getByText('Teste: virada').waitFor()
    await page.waitForTimeout(400)
    await shot(page, dev, '07b-mes-dia-tocado')
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).last().click()
    await page.getByRole('dialog').waitFor({ state: 'detached' })
    await page.getByRole('button', { name: 'Próximo mês' }).click()
    await page.getByRole('heading', { name: 'Janeiro', exact: true }).waitFor()
    await shot(page, dev, '07c-mes-seguinte')

    await page.goto(`${BASE}/post/0000000000000000000000000000a102`)
    await page.getByText('Teste: para aprovar').waitFor()
    await shot(page, dev, '08-post')

    await page.goto(`${BASE}/nao-existe`)
    await page.getByText('Página não encontrada').waitFor()
    await shot(page, dev, '09-404')

    // installed app reopening "/" with an expired session → back to the client's own PIN screen
    await ctx.clearCookies()
    await page.goto(`${BASE}/`)
    await page.waitForURL(`**/c/${MOCK_LINK_TOKEN}`)
    await page.getByText('Digite seu PIN').waitFor()
    console.log(`  ✓ ${dev.name}: sessão expirada em "/" → volta para o PIN do próprio link`)

    await page.goto(`${BASE}/semana`)
    await page.getByRole('button', { name: 'Apagar' }).waitFor({ state: 'attached' })
    console.log(`  ✓ ${dev.name}: /semana sem sessão → PIN do próprio link`)
    await ctx.close()
  }
  await browser.close()
  console.log(`✓ ${shots.length} screenshots em ${OUT}`)
} catch (e) {
  console.error('✗', e.message.split('\n')[0])
  for (const c of contexts) for (const pg of c.pages()) { await pg.screenshot({ path: join(OUT, '_falha.png') }).catch(() => {}); console.error('  url:', pg.url()); void 0 }
  process.exitCode = 1
} finally {
  stop()
}
