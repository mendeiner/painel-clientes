// npm run screens → screenshots of every screen/state at phone sizes, from the MOCK API.
// Starts `vite --mode mock` on port 5199, drives the installed Chrome (playwright-core,
// no browser download), saves PNGs into docs/screens/<step>/.  Fake Teste data only.
import { spawn, execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { ERRORS, MOCK_ICS_TOKEN, MOCK_LINK_TOKEN, MOCK_LINK_TOKEN_CAFE, MOCK_PIN } from './fixtures-data.mjs'

const STEP = process.argv[2] || '1.5'
const OUT = join('docs', 'screens', STEP)
const PORT = 5199
const BASE = `http://localhost:${PORT}/painel`
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => { try { execSync(`if exist "${p}" (exit 0) else (exit 1)`, { shell: 'cmd.exe' }); return true } catch { return false } })

const DEVICES = [
  { name: 'iphone', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' },
  { name: 'android', viewport: { width: 412, height: 915 }, deviceScaleFactor: 2,
    userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' },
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
    const ctx = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: dev.deviceScaleFactor, userAgent: dev.userAgent, isMobile: true, hasTouch: true, locale: 'pt-BR', permissions: ['clipboard-read', 'clipboard-write'] })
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
    await page.getByText('Seus posts', { exact: true }).waitFor()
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

    // 1.7 calendar card at the end of the week (this device = phone → one button)
    await page.getByRole('link', { name: 'Conta' }).click()
    await page.getByText('Gravações no seu calendário').waitFor()
    await shot(page, dev, '07d-conta')
    const calHref = await page.getByRole('link', { name: 'Adicionar ao meu calendário' }).getAttribute('href')
    const wantCal = dev.name === 'iphone' ? 'webcal://brunoedita.com.br/painel/api/ics.php?t=' + MOCK_ICS_TOKEN
      : 'https://calendar.google.com/calendar/render?cid=' + encodeURIComponent('webcal://brunoedita.com.br/painel/api/ics.php?t=' + MOCK_ICS_TOKEN)
    if (calHref !== wantCal) throw new Error(`botão do calendário errado em ${dev.name}: ${calHref}`)
    console.log(`  ✓ ${dev.name}: "Adicionar ao meu calendário" → ${dev.name === 'iphone' ? 'webcal://' : 'Google Agenda (cid=webcal)'}`)

    // 1.6 detail pages. Reached by tapping in the week list (so "Voltar" goes back there).
    await page.goto(`${BASE}/semana`)
    await page.getByRole('link', { name: /Teste: para aprovar/ }).first().click()
    await page.getByRole('heading', { name: 'Teste: para aprovar' }).waitFor()
    await shot(page, dev, '08-post')
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot(page, dev, '08a-post-rolado')
    await page.getByRole('button', { name: 'Copiar' }).click()
    await page.getByText(/Copiado|Não deu/).waitFor()
    await shot(page, dev, '08b-legenda-copiada')
    const clip = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n') // Windows clipboard uses CRLF
    if (clip !== 'Três looks, uma tarde.\n\n#lookdodia #verao2027') throw new Error(`legenda copiada errada: ${JSON.stringify(clip)}`)
    console.log(`  ✓ ${dev.name}: "Copiar" põe legenda + hashtags na área de transferência`)
    const wa = await page.getByRole('link', { name: /Falar sobre este post/ }).getAttribute('href')
    if (wa !== `https://wa.me/5554996863991?text=${encodeURIComponent('Oi Bruno, sobre Teste: para aprovar (11/12): ')}`) throw new Error(`link do WhatsApp errado: ${wa}`)
    console.log(`  ✓ ${dev.name}: botão do WhatsApp com a mensagem começada`)
    await page.getByRole('button', { name: 'Voltar' }).click()
    await page.waitForURL('**/semana')
    console.log(`  ✓ ${dev.name}: Voltar no detalhe → volta para a semana`)
    await page.goto(`${BASE}/post/0000000000000000000000000000a103`)
    await page.getByRole('heading', { name: 'Teste: publicado' }).waitFor()
    await shot(page, dev, '08c-post-publicado')
    await page.goto(`${BASE}/gravacao/0000000000000000000000000000c101`)
    await page.getByRole('heading', { name: 'Teste: gravação da semana' }).waitFor()
    await shot(page, dev, '08d-gravacao')
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await shot(page, dev, '08e-gravacao-rolada')
    await page.goto(`${BASE}/gravacao/0000000000000000000000000000c102`)
    await page.getByRole('heading', { name: 'Teste: virada' }).waitFor()
    await shot(page, dev, '08f-gravacao-virada')
    await page.goto(`${BASE}/post/ffffffffffffffffffffffffffffffff`)
    await page.getByRole('heading', { name: 'Não encontrado' }).waitFor()
    await shot(page, dev, '08g-item-nao-encontrado')

    await page.goto(`${BASE}/nao-existe`)
    await page.getByText('Página não encontrada').waitFor()
    await shot(page, dev, '09-404')

    // 1.5a: one login, three brands, heavy day (10/12: 6 stories + post + reel per brand)
    await page.goto(`${BASE}/semana`)
    await page.getByRole('group', { name: 'Filtrar por marca' }).waitFor()
    await shot(page, dev, '10-marcas-semana')
    await page.locator('#d-2026-12-10').scrollIntoViewIfNeeded()
    await page.evaluate(() => document.getElementById('d-2026-12-10').scrollIntoView())
    await shot(page, dev, '10b-dia-cheio')
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.getByRole('button', { name: 'Teste Loja' }).click()
    await page.getByText('Teste Loja: post do dia').waitFor()
    await shot(page, dev, '10d-filtro-loja')
    await page.getByRole('button', { name: 'Todas' }).click()
    await page.getByRole('link', { name: 'Mês' }).click()
    await page.getByRole('heading', { name: 'Dezembro', exact: true }).waitFor()
    await shot(page, dev, '10e-marcas-mes')
    await page.getByRole('button', { name: /^quinta, 10 de dezembro/ }).click()
    await page.getByRole('dialog').getByText('Teste Café: post do dia').waitFor()
    await page.waitForTimeout(400)
    await shot(page, dev, '10f-mes-dia-cheio')
    await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).last().click()

    // Teste Café's own login: one brand → no chips, no brand lines (looks like 1.5)
    const ctxC = await browser.newContext({ viewport: dev.viewport, deviceScaleFactor: dev.deviceScaleFactor, userAgent: dev.userAgent, isMobile: true, hasTouch: true, locale: 'pt-BR' })
    contexts.push(ctxC)
    const pc = await ctxC.newPage()
    await pc.goto(`${BASE}/c/${MOCK_LINK_TOKEN_CAFE}`)
    await pc.getByText('Digite seu PIN').waitFor()
    await typePin(pc, MOCK_PIN)
    await pc.waitForURL('**/semana')
    await pc.getByText('Teste Café: post do dia').waitFor()
    if (await pc.getByRole('group', { name: 'Filtrar por marca' }).count()) throw new Error('login de 1 marca mostra os chips de marca')
    await shot(pc, dev, '11-cafe-semana')
    await pc.evaluate(() => document.getElementById('d-2026-12-10').scrollIntoView())
    await shot(pc, dev, '11b-cafe-dia-cheio')
    await ctxC.close()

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
