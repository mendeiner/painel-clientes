// npm run test:desempenho-ui — 6.9 Desempenho: brands side by side, filters, charts, best / worst, no access, errors.
// Runs against its own mock server, with made-up Teste numbers.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_PIN, buildAdminDesempenho } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.9')
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
mkdirSync(OUT, { recursive: true })

let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const shot = async (page, name, fullPage = true) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ path: join(OUT, `${name}.png`), fullPage }) }

/** Layout rules of the new look, measured on the page itself. */
const audit = (page) => page.evaluate(() => {
  const root = document.querySelector('main')
  const seen = [...root.querySelectorAll('*')].filter((e) => e.offsetParent && !e.closest('.sr-only'))
  const out = []
  if (document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1) out.push('rolagem lateral')
  for (const e of seen) {
    if (!e.closest('[data-logo]') && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) out.push(`texto < 12px: ${e.textContent.slice(0, 20)}`)
    if (e.matches('button, select, input, summary') && e.getBoundingClientRect().height < 43.5) out.push(`toque < 44px: ${e.textContent.slice(0, 20)}`)
    if (e.matches('button:not([data-row])') && e.scrollWidth > e.clientWidth + 1) out.push(`cortado: ${e.textContent}`)
  }
  return out
})

let server
let browser
try {
  server = await startAdminTestServer()
  browser = await chromium.launch({ executablePath: CHROME, headless: true })

  async function open(width, height = 900) {
    const phone = width < 1024
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, locale: 'pt-BR' })
    await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00'))
    const page = await ctx.newPage()
    page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
    await page.goto(`${server.base}/a/MockAdminTokenBruno0000000000000`)
    for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
    await page.waitForURL('**/admin')
    return { ctx, page }
  }
  const go = async (page, q = '') => { await page.goto(`${server.base}/admin/desempenho${q}`); await page.locator('[data-detalhe]').waitFor() }

  console.log('Computador (1440)')
  let { ctx, page } = await open(1440)
  await go(page)
  const want = buildAdminDesempenho().body.marcas
  ok(await page.locator('[data-marca]').count() === 3, '3 marcas com Instagram, lado a lado')
  const tops = await page.locator('[data-marca]').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
  ok(new Set(tops).size === 1, 'na mesma linha', tops.join())
  ok(await page.getByText('Sem Instagram ligado: Teste B, Teste B Filial.').isVisible(), 'as outras marcas aparecem como "sem Instagram ligado"')
  const likes = new Intl.NumberFormat('pt-BR').format(want[0].totais.likes)
  ok((await page.locator('[data-tile="likes"]').innerText()).includes(likes), 'o número da tela é o da resposta', likes)
  ok((await page.locator('[data-tile="views"]').innerText()).includes('média:') && (await page.locator('[data-tile="views"]').innerText()).includes('%'), 'views: contra o período anterior e a média da marca')
  const vals = await page.locator('[data-bloco="posts"] [data-post]').evaluateAll((e) => e.map((x) => x.dataset.post))
  const best = [...want[0].posts].sort((a, b) => b.views - a.views).slice(0, 5).map((p) => p.id)
  ok(vals.join() === best.join(), '5 melhores por views, na ordem', vals.join())
  await page.getByRole('button', { name: 'Piores' }).click()
  const low = await page.locator('[data-bloco="posts"] [data-post]').evaluateAll((e) => e.map((x) => x.dataset.post))
  ok(low.length > 0 && !low.some((x) => best.includes(x)), '"Piores" não repete um dos melhores')
  await page.getByRole('button', { name: 'Melhores' }).click()
  ok(await page.getByText(/× o normal/).count() > 0, 'marca o post acima do normal (2× ou mais)')
  let bad = await audit(page)
  ok(!bad.length, 'sem rolagem lateral, texto ≥ 12px, toque ≥ 44px', bad.slice(0, 5).join(' | '))
  await shot(page, '1440-desempenho')

  const chart = page.locator('[data-bloco="dias"] svg')
  const box = await chart.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + 60)
  const tip = page.locator('[data-bloco="dias"] [role="status"]')
  ok(/Views · /.test(await tip.innerText()), 'passar o mouse mostra o dia e o valor')
  await page.mouse.move(5, 5)
  await chart.focus()
  await page.keyboard.press('ArrowLeft')
  ok(await tip.isVisible(), 'as setas do teclado também')

  await page.locator('[data-marca]').nth(1).click()
  await page.locator(`[data-detalhe="${want[1].key}"]`).waitFor()
  ok((await page.locator('[data-detalhe] h2').first().innerText()) === want[1].name && page.url().includes(`marca=${want[1].key}`), 'tocar numa marca abre a marca (e o endereço guarda)')
  await page.getByRole('button', { name: 'Anúncios' }).click()
  await page.getByText('O Instagram separa só').waitFor()
  await page.locator('[data-tile="shares"]', { hasText: '—' }).waitFor({ timeout: 5000 }).catch(() => {})
  ok((await page.locator('[data-tile="shares"]').innerText()).includes('—'), 'Anúncios: compartilhamentos "—", não 0')
  await page.getByLabel('Período').selectOption('90')
  await page.getByText(/Sem comparação: o painel/).waitFor({ timeout: 5000 }).catch(() => {})
  ok(await page.getByText(/Sem comparação: o painel guarda números desde/).isVisible(), '90 dias: diz por que não há comparação')
  await page.getByLabel('Período').selectOption('livre')
  await page.locator('input[type="date"]').first().fill('2026-12-01')
  await page.waitForFunction(() => document.querySelector('[data-n="periodo"]').textContent.includes('ter 01/12'))
  ok(true, 'datas escolhidas: a página segue as datas')
  await page.route('**/admin.php?view=desempenho*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{}' }))
  await page.getByLabel('Período').selectOption('7')
  await page.getByRole('button', { name: 'Tentar de novo' }).waitFor()
  ok(await page.locator('[data-detalhe]').isVisible(), 'falhou: avisa e mantém os últimos números')
  await page.unroute('**/admin.php?view=desempenho*')
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await page.getByRole('alert').waitFor({ state: 'detached' })
  await ctx.close()

  for (const w of [390, 320]) {
    console.log(`Celular (${w})`)
    ;({ ctx, page } = await open(w, 800))
    await go(page)
    bad = await audit(page)
    ok(!bad.length, 'sem rolagem lateral, texto ≥ 12px, toque ≥ 44px', bad.slice(0, 5).join(' | '))
    ok(await page.locator('[data-bloco]').count() === 6, 'versão completa: os 6 blocos')
    await shot(page, `${w}-desempenho`)
    await ctx.close()
  }

  console.log('Instagram ainda não liberou (como hoje)')
  ;({ ctx, page } = await open(1440))
  await page.route('**/admin.php?view=desempenho*', (r) => r.fulfill({ json: buildAdminDesempenho({ access: false }).body }))
  await go(page)
  ok(await page.locator('[data-n="sem-acesso"]').isVisible() && (await page.locator('[data-tile="views"]').innerText()).includes('—'), 'explica e mostra "—" nas views')
  ok(await page.getByText('Ordenados por interações, enquanto não há views').isVisible() && await page.locator('[data-post]').count() === 5, 'posts ordenados por interações')
  bad = await audit(page)
  ok(!bad.length, 'layout', bad.slice(0, 5).join(' | '))
  await shot(page, '1440-sem-acesso')
  await page.unroute('**/admin.php?view=desempenho*')
  const manual = buildAdminDesempenho().body
  for (const m of manual.marcas) if (m.conectada) Object.assign(m, { acesso: 'recusado', manualEm: `${manual.periodo.ate}T21:00:00-03:00` })
  await page.route('**/admin.php?view=desempenho*', (r) => r.fulfill({ json: manual }))
  await go(page)
  ok((await page.locator('[data-n="sem-acesso"]').innerText()).includes('Meta Business Suite') && !(await page.locator('[data-tile="views"]').innerText()).includes('—'), 'lido à mão: mostra as views e diz de onde vieram')
  ok((await (await browser.newContext()).request.get(`${server.base}/api/admin.php?view=desempenho`)).status() === 401, 'sem login de admin → 401')
  await ctx.close()
} catch (e) {
  fails++
  console.error(e)
} finally {
  try { await browser?.close() } finally { await server?.close() }
}
console.log(fails ? `\n✗ ${fails} falha(s)` : '\n✓ tudo certo')
process.exit(fails ? 1 : 0)
