// npm run test:code-ui → step 1.13 in a real browser, against the MOCK API (fake Teste data, no Notion).
// The ONE login address: /painel/ asks a 6-digit code (no link). Checks: the screen, a wrong code, the right code →
// Andamento, the session survives a reload, Sair → back to the code screen (not "use o seu link"), a phone that
// still has an old private link keeps going to its PIN screen, the 429 pause, and the 320 px layout.
// Screenshots go to docs/screens/1.13/ (gitignored).
import { spawn, execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { MOCK_CODE, MOCK_CODE_CAFE, MOCK_LINK_TOKEN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '1.13')
const PORT = 5195
const BASE = `http://localhost:${PORT}/painel`
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => { try { execSync(`if exist "${p}" (exit 0) else (exit 1)`, { shell: 'cmd.exe' }); return true } catch { return false } })

let fails = 0
const ok = (cond, name) => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}`) }

mkdirSync(OUT, { recursive: true })
const vite = spawn('npx', ['vite', '--mode', 'mock', '--port', String(PORT), '--strictPort', '--bypass-lock'], { shell: true, stdio: 'ignore' })
const stop = () => { try { execSync(`taskkill /pid ${vite.pid} /T /F`, { stdio: 'ignore' }) } catch { /* gone */ } }
let page
async function shot(name) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: true })
}
const type = async (digits) => { for (const d of digits) await page.getByRole('button', { name: d, exact: true }).click() }
const dots = () => page.getByRole('status').first()

try {
  for (let i = 0; i < 180; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) break } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR' }
  let ctx = await browser.newContext(phone)
  page = await ctx.newPage()
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  const posts = []
  page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('session.php')) posts.push(r.postDataJSON()) })

  console.log('O endereço único')
  await page.goto(`${BASE}/`)
  await page.getByRole('heading', { name: 'Digite seu código' }).waitFor()
  ok(true, '/painel/ sem sessão → "Digite seu código"')
  ok(await dots().getAttribute('aria-label') === '0 de 6 dígitos', '6 dígitos')
  ok(await page.getByText('Use o link que você recebeu').count() === 0, 'não pede mais o link')
  ok(await page.getByRole('link', { name: /Esqueceu o código/ }).count() === 1, '"Esqueceu o código? Fale com o Bruno"')
  await shot('android-01-codigo')

  console.log('Código errado')
  await type('913572')
  await page.getByText('Código incorreto. Confira e tente de novo.').waitFor()
  ok(true, 'código errado → "Código incorreto"')
  ok(await dots().getAttribute('aria-label') === '0 de 6 dígitos', 'os pontos voltam a zero')
  ok(posts.at(-1)?.code === '913572' && !('token' in posts.at(-1)), 'manda só {code}, sem link nem PIN')
  await shot('android-02-errado')

  console.log('Código certo')
  await type(MOCK_CODE)
  await page.waitForURL('**/semana')
  await page.getByText('Seus posts', { exact: true }).waitFor()
  ok(true, 'código certo → Andamento')
  ok(await page.evaluate(() => localStorage.getItem('painel_link')) === null, 'nenhum link guardado no celular')
  await page.reload()
  await page.getByText('Seus posts', { exact: true }).waitFor()
  ok(page.url().endsWith('/semana'), 'recarregar: continua logado')
  await page.goto(`${BASE}/`)
  await page.waitForURL('**/semana')
  ok(true, 'abrir /painel/ logado → vai direto para o Andamento')

  console.log('Sair')
  await page.goto(`${BASE}/conta`)
  await page.getByRole('button', { name: /Sair/ }).click()
  const confirma = page.getByRole('button', { name: /^Sair/ }).last()
  if (await confirma.isVisible().catch(() => false)) await confirma.click().catch(() => {})
  await page.getByRole('heading', { name: 'Digite seu código' }).waitFor()
  ok(true, 'Sair → volta para "Digite seu código"')

  console.log('Instalar (quem entra com o código não tem link)')
  for (const [dev, ua, want] of [
    ['android', 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36', /Instalar app|Instalar/],
    ['iphone', 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1', 'Adicionar à Tela de Início'],
  ]) {
    await ctx.close()
    ctx = await browser.newContext({ ...phone, userAgent: ua })
    page = await ctx.newPage()
    page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
    await page.goto(`${BASE}/`)
    await page.getByRole('heading', { name: 'Digite seu código' }).waitFor()
    await type(MOCK_CODE)
    await page.waitForURL('**/semana')
    await page.getByRole('link', { name: /Instale o painel no celular/ }).click()
    await page.waitForURL((u) => /^\/painel\/?$/.test(u.pathname) && u.search === '?instalar=1')
    ok(await page.getByText(want).first().isVisible(), `${dev}: a barra "Instale o painel" abre as instruções no endereço único`)
    if (dev === 'iphone') ok(await page.getByText(/digite o seu código/).isVisible(), 'iphone: fala em código, não em PIN')
    ok((await page.locator('link[rel="manifest"]').getAttribute('href')).endsWith('manifest.webmanifest'), `${dev}: o ícone abre o endereço único`)
    await shot(`${dev}-04-instalar`)
    await page.goto(`${BASE}/conta`)
    await page.getByRole('button', { name: /Sair deste celular/ }).waitFor()
    await shot(`${dev}-05-conta`)
    ok(await page.getByRole('link', { name: /Instalar o painel no celular/ }).isVisible(), `${dev}: Conta tem "Instalar o painel no celular"`)
    ok(await page.getByText(/digite o seu código de 6 dígitos/).isVisible(), `${dev}: Conta explica como entrar de novo com o código`)
  }

  console.log('Outra marca, 320 px')
  await ctx.close()
  ctx = await browser.newContext({ ...phone, viewport: { width: 320, height: 640 } })
  page = await ctx.newPage()
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  await page.goto(`${BASE}/`)
  await page.getByRole('heading', { name: 'Digite seu código' }).waitFor()
  ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), '320 px: nada sai da tela')
  await shot('320-codigo')
  await type(MOCK_CODE_CAFE)
  await page.waitForURL('**/semana')
  ok(true, 'o código da Teste Café entra na conta dela')

  console.log('Link antigo continua')
  await ctx.close()
  ctx = await browser.newContext(phone)
  page = await ctx.newPage()
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  await page.goto(`${BASE}/c/${MOCK_LINK_TOKEN}`)
  await page.getByRole('heading', { name: 'Digite seu PIN' }).waitFor()
  ok(await dots().getAttribute('aria-label') === '0 de 4 dígitos', 'o link antigo ainda pede o PIN de 4 dígitos')
  await page.evaluate((t) => localStorage.setItem('painel_link', t), MOCK_LINK_TOKEN)
  await page.goto(`${BASE}/`)
  await page.waitForURL(`**/c/${MOCK_LINK_TOKEN}`)
  ok(true, 'celular com o link antigo guardado → /painel/ leva para o PIN dele (nada muda para quem já usa)')

  console.log('Pausa (429)')
  await ctx.close()
  ctx = await browser.newContext(phone)
  page = await ctx.newPage()
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  await page.goto(`${BASE}/`)
  await page.getByRole('heading', { name: 'Digite seu código' }).waitFor()
  for (let i = 0; i < 9; i++) {
    await type('864209')
    await page.waitForFunction(() => document.querySelector('[role="status"]')?.getAttribute('aria-label') === '0 de 6 dígitos')
  }
  await page.getByText('Muitas tentativas.').waitFor()
  ok(true, '10 códigos errados (contando o de antes) → "Muitas tentativas" com o tempo')
  ok(await page.getByRole('button', { name: '5', exact: true }).isDisabled(), 'teclado parado durante a pausa')
  await shot('android-03-pausa')

  await browser.close()
} catch (e) {
  fails++
  console.error('  ✗ parou:', e.message)
} finally {
  stop()
}
console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.')
process.exit(fails ? 1 : 0)
