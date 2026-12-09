// npm run test:admin-ui → steps 3.6 / 3.7 (Bruno's "Pedidos" page) in a real browser, against the MOCK API.
// Checks: login at /a/<token> + PIN → /admin; the 3 open requests; tap an option → form prefilled → confirm; "Manter a
// data" (reschedule); "Recusar" (new request, after the confirm dialog); empty state; push card; "Sair" → "Entre pelo
// seu link"; a client session doesn't open /admin; 320 px with no sideways scroll. Screenshots: docs/screens/3.6/.
// The mock's data changes as the test answers requests (like the real Notion), so the order of the steps matters.
import { spawn, execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '3.6')
const PORT = 5198
const BASE = `http://localhost:${PORT}/painel`
const ADMIN_TOKEN = 'MockAdminTokenBruno0000000000000'
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => { try { execSync(`if exist "${p}" (exit 0) else (exit 1)`, { shell: 'cmd.exe' }); return true } catch { return false } })

mkdirSync(OUT, { recursive: true })
const vite = spawn('npx', ['vite', '--mode', 'mock', '--port', String(PORT), '--strictPort'], { shell: true, stdio: 'ignore' })
const stop = () => { try { execSync(`taskkill /pid ${vite.pid} /T /F`, { stdio: 'ignore' }) } catch { /* gone */ } }

let fails = 0
const ok = (cond, name) => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}`) }
const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: true }) }
const noSideScroll = (page) => page.evaluate(() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1)

async function newPage(browser, viewport = { width: 390, height: 844 }) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR' })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  const posts = []
  page.on('request', (r) => { if (/api\/admin\.php/.test(r.url()) && r.method() === 'POST') posts.push(r.postDataJSON()) })
  return { ctx, page, posts }
}
async function login(page, pin = MOCK_PIN) {
  await page.goto(`${BASE}/a/${ADMIN_TOKEN}`)
  for (const d of pin) await page.getByRole('button', { name: d, exact: true }).click()
}
const card = (page, text) => page.locator('main > ul > li').filter({ hasText: text })

try {
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) break } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })

  console.log('Entrar')
  let { ctx, page, posts } = await newPage(browser)
  await page.goto(`${BASE}/admin`)
  await page.getByText('Entre pelo seu link').waitFor()
  ok(true, 'sem login, /admin → "Entre pelo seu link"')
  await page.goto(`${BASE}/a/${ADMIN_TOKEN}`)
  await page.getByText('Pedidos dos clientes').first().waitFor()
  ok(await page.getByText(/WhatsApp/).count() === 0, 'tela do PIN do Bruno: sem a ajuda de WhatsApp dos clientes')
  await shot(page, '0-pin')
  await login(page, '9999')
  await page.getByText(/PIN/).first().waitFor()
  ok(page.url().includes('/a/'), 'PIN errado → continua no PIN')
  await login(page)
  await page.waitForURL('**/admin')
  ok(posts.some((p) => p.action === 'login' && p.token === ADMIN_TOKEN), 'POST admin.php login com o token do link')

  console.log('Lista')
  await page.locator('main > ul > li').first().waitFor()
  ok(await page.locator('main > ul > li').count() === 3, '3 pedidos abertos')
  ok((await page.locator('header').innerText()).includes('Pedidos dos clientes · 3'), 'cabeçalho "Pedidos dos clientes · 3"')
  const c104 = card(page, 'sex 18/12 (tarde) ou seg 21/12')
  ok((await c104.textContent()).includes('Gravação pedida'), 'pedido novo marcado "Gravação pedida"')
  const c103 = card(page, 'Teste: estúdio')
  ok((await c103.textContent()).includes('Remarcação pedida') && (await c103.textContent()).includes('Marcada hoje para'), 'remarcação mostra a data atual')
  ok(await c103.getByRole('button', { name: 'Manter a data' }).count() === 1 && await c103.getByRole('button', { name: 'Recusar' }).count() === 0,
    'remarcação: "Manter a data", sem "Recusar"')
  ok(await c104.getByRole('button', { name: 'Recusar' }).count() === 1, 'pedido novo: "Recusar"')
  ok(await c104.getByRole('link', { name: 'Abrir no Notion' }).getAttribute('href') !== null, 'link "Abrir no Notion"')
  ok(await page.getByRole('region', { name: 'Avisos no celular' }).count() === 1, 'card "Avisos no celular" para o celular do Bruno')
  ok(await noSideScroll(page), 'sem rolagem lateral (390 px)')
  await shot(page, '1-lista')

  console.log('Confirmar uma das datas')
  await c104.getByRole('button', { name: /sexta-feira, 18 de dezembro · Tarde|18 de dezembro.*Tarde/i }).first().click()
  const date = c104.locator('input[type="date"]')
  await date.waitFor()
  ok(await date.inputValue() === '2026-12-18' && await c104.locator('input[type="time"]').inputValue() === '14:00', 'tocar "sex 18/12 · Tarde" preenche dia 18/12 e 14:00')
  await c104.locator('select').selectOption('90')
  await c104.getByPlaceholder('Rua, número, cidade').fill('Rua Teste, 1')
  await shot(page, '2-confirmar')
  await c104.getByRole('button', { name: 'Confirmar gravação' }).click()
  await page.getByRole('status').waitFor()
  ok((await page.getByRole('status').innerText()).startsWith('Gravação confirmada'), 'mensagem "Gravação confirmada…"')
  const conf = posts.at(-1)
  ok(conf.action === 'confirmar' && conf.id.endsWith('c104') && conf.date === '2026-12-18' && conf.time === '14:00' && conf.minutes === 90 && conf.address === 'Rua Teste, 1',
    'POST confirmar com id, dia, hora, duração e endereço')
  ok(await page.locator('main > ul > li').count() === 2, 'o pedido sai da lista')

  console.log('Manter a data (remarcação)')
  await c103.getByRole('button', { name: 'Manter a data' }).click()
  await page.getByText(/^Data mantida/).waitFor()
  ok(posts.at(-1).action === 'manter' && posts.at(-1).id.endsWith('c103'), 'POST manter')
  ok(await page.locator('main > ul > li').count() === 1, 'sobra 1 pedido')

  console.log('Recusar')
  const c301 = card(page, 'qua 16/12')
  page.once('dialog', (d) => d.dismiss())
  await c301.getByRole('button', { name: 'Recusar' }).click()
  await page.waitForTimeout(300)
  ok(posts.at(-1).action === 'manter', 'cancelar a confirmação → nada enviado')
  page.once('dialog', (d) => { ok(d.message().includes('lixeira do Notion'), 'a confirmação avisa da lixeira do Notion'); d.accept() })
  await c301.getByRole('button', { name: 'Recusar' }).click()
  await page.getByText(/^Pedido recusado/).waitFor()
  ok(posts.at(-1).action === 'recusar' && posts.at(-1).id.endsWith('c301'), 'POST recusar')
  await page.getByText('Nenhum pedido esperando ✓').waitFor()
  ok(true, 'lista vazia → "Nenhum pedido esperando ✓"')
  await shot(page, '3-vazio')

  console.log('Já respondido (outro aparelho)')
  await page.route('**/api/admin.php', (r) => r.request().method() === 'GET'
    ? r.fulfill({ json: { requests: [{ id: '0000000000000000000000000000c999', kind: 'nova', brand: 'Teste', title: 'Teste: velho', start: '2026-12-20', end: null, address: null, request: null, options: [], createdAt: '2026-12-08T10:00:00-03:00', notionUrl: 'https://www.notion.so/teste' }], push: { enabled: false, publicKey: null }, expiresAt: '2027-03-08T10:05:00-03:00' } })
    : r.continue())
  await page.getByRole('button', { name: 'Atualizar' }).click()
  await page.getByText('Teste: velho').waitFor()
  ok(await page.getByRole('region', { name: 'Avisos no celular' }).count() === 0, 'push desligado no servidor → sem o card')
  page.once('dialog', (d) => d.accept())
  await card(page, 'Teste: velho').getByRole('button', { name: 'Recusar' }).click()
  await page.getByText(/^Este pedido já foi respondido/).waitFor()
  ok(true, 'pedido que não existe mais → "Este pedido já foi respondido…"')
  await page.unroute('**/api/admin.php')

  console.log('Sair')
  await page.getByRole('button', { name: 'Sair' }).click()
  await page.getByText('Entre pelo seu link').waitFor()
  ok(posts.at(-1).action === 'logout', 'POST logout')
  await page.goto(`${BASE}/admin`)
  await page.getByText('Entre pelo seu link').waitFor()
  ok(true, 'depois de sair, /admin pede o link de novo')
  await ctx.close()

  console.log('Já logado')
  ;({ ctx, page } = await newPage(browser))
  await login(page)
  await page.waitForURL('**/admin')
  await page.goto(`${BASE}/a/${ADMIN_TOKEN}`)
  await page.waitForURL('**/admin')
  ok(true, 'já logado, abrir o link /a/… vai direto para os pedidos (sem PIN)')
  await ctx.close()

  console.log('Cliente não entra')
  ;({ ctx, page } = await newPage(browser))
  await page.goto(`${BASE}/c/${MOCK_LINK_TOKEN}`)
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/semana')
  await page.goto(`${BASE}/admin`)
  await page.getByText('Entre pelo seu link').waitFor()
  ok(true, 'sessão de cliente → /admin não abre')
  await ctx.close()

  console.log('320 px')
  ;({ ctx, page } = await newPage(browser, { width: 320, height: 640 }))
  await login(page)
  await page.waitForURL('**/admin')
  await page.route('**/api/admin.php', (r) => r.request().method() === 'GET'
    ? r.fulfill({ json: { requests: [{ id: '0000000000000000000000000000c998', kind: 'remarcacao', brand: 'Teste B', title: 'Teste B: um título bem comprido para ver a quebra de linha', start: '2026-12-20T14:00:00-03:00', end: null, address: null, request: 'Datas possíveis:\n• segunda, 21/12/2026 – manhã', options: [{ date: '2026-12-21', period: 'manha' }, { date: '2026-12-23', period: 'noite' }, { date: '2026-12-30', period: null }], createdAt: '2026-12-06T10:00:00-03:00', notionUrl: 'https://www.notion.so/teste' }], push: { enabled: true, publicKey: 'BKhSQvVRdilV4pFa3ABWaJZg754oIdBmFD4_n3XB_vJfBHcgVMRIeXuSqXzCPmKp0eoAI4hnjUtpRnuUDcNAlbI' }, expiresAt: '2027-03-08T10:05:00-03:00' } })
    : r.continue())
  await page.reload()
  await page.locator('main > ul > li').first().waitFor()
  await page.getByRole('button', { name: 'Outra data' }).click()
  await page.locator('input[type="date"]').waitFor()
  ok(await noSideScroll(page), 'sem rolagem lateral (320 px, formulário aberto)')
  await shot(page, '4-320-formulario')
  await ctx.close()
  await browser.close()
} catch (e) {
  fails++
  console.error(e)
} finally {
  stop()
}
console.log(fails ? `\n✗ ${fails} falha(s)` : '\n✓ Pedidos (admin): tudo certo.')
process.exit(fails ? 1 : 0)
