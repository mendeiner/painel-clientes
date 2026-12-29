// npm run test:pesquisa-ui — 6.9.6 Pesquisa da semana inside Planejamento: the brand's own post as proof, older searches folded.
// Runs against its own mock server.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { CLIENTS, MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.9.6')
const ADMIN_TOKEN = 'MockAdminTokenBruno0000000000000'
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
mkdirSync(OUT, { recursive: true })

let base
let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const shot = async (page, name, fullPage = true) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ path: join(OUT, `${name}.png`), fullPage }) }

/** Side scroll, cut or two-line buttons, text under 12 px, touch targets under 40 px. */
const broken = (page) => page.evaluate(() => {
  const out = []
  const root = document.querySelector('[role="dialog"]') ?? document.querySelector('main') ?? document.body
  if (document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1) out.push('rola para o lado')
  for (const b of root.querySelectorAll('button, a, input, select')) {
    if (!b.offsetParent) continue
    const r = (b.matches('input[type=checkbox]') ? b.closest('label') ?? b : b).getBoundingClientRect()
    if (r.height < 39.5) out.push(`"${(b.innerText || b.getAttribute('aria-label') || b.tagName).slice(0, 30)}" ${Math.round(r.height)}px`)
    if (b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1) out.push(`"${b.innerText.slice(0, 30)}" cortado`)
  }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const e = n.parentElement
    if (n.textContent.trim() && e.offsetParent && !e.closest('[data-logo]') && parseFloat(getComputedStyle(e).fontSize) < 12) out.push(`"${n.textContent.trim().slice(0, 20)}" menor que 12px`)
  }
  return out
})
async function open(browser, width, height) {
  const phone = width < 1024
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, locale: 'pt-BR', serviceWorkers: 'block' })
  await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00'))
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  const posts = []
  ctx.on('request', (r) => { if (r.url().includes('/api/admin.php') && r.method() === 'POST') posts.push(JSON.parse(r.postData())) })
  await page.goto(`${base}/a/${ADMIN_TOKEN}`, { timeout: 40000 })
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/admin')
  return { ctx, page, posts }
}

let server
let browser
try {
  server = await startAdminTestServer()
  base = server.base
  const marca = CLIENTS[0].id
  browser = await chromium.launch({ executablePath: CHROME, headless: true })
  await Promise.all([[390, 844], [320, 640], [1440, 900]].map(async ([w, h]) => {
    const { ctx, page, posts } = await open(browser, w, h)
    await page.goto(`${base}/admin/planejamento?marca=${marca}`)
    const area = page.getByRole('region', { name: 'Pesquisa da semana' })
    const now = area.getByRole('list', { name: 'Pautas', exact: true })
    await now.waitFor()
    ok(await now.locator('[data-pauta]').count() === 3 && await area.locator('[data-n="pautas"]').innerText() === '3 pautas para escolher', `${w} · só as pautas da última pesquisa em cima`, await area.locator('[data-n="pautas"]').innerText())
    ok(await now.getByText('Da casa: Teste: a camisa nova, lavada dez vezes · publicado em 02/12').isVisible(), `${w} · o cartão diz de qual post da marca a ideia veio`)
    const old = area.getByRole('list', { name: 'Pautas de pesquisas anteriores' })
    ok(!(await old.isVisible()), `${w} · as antigas ficam recolhidas`)
    await area.getByText('De pesquisas anteriores (1)').click()
    ok(await old.locator('[data-pauta]').count() === 1 && await old.getByText('Teste: pauta de uma pesquisa antiga').isVisible(), `${w} · e abrem com um toque`)
    ok(!(await broken(page)).length, `${w} · nada cortado, pequeno ou rolando de lado`, (await broken(page)).join(', '))
    await shot(page, `${w}-da-casa`)
    if (w === 390) {
      await old.getByRole('button', { name: 'Gostei', exact: true }).click()
      await now.getByText('Teste: pauta de uma pesquisa antiga').waitFor()
      ok(posts.some((p) => p.action === 'pauta_voto' && p.voto === true) && await area.getByText('De pesquisas anteriores').count() === 0, 'a antiga que o Bruno gosta volta para cima')
    }
    await ctx.close()
  }))
} catch (e) {
  fails++
  console.error(e)
} finally {
  await browser?.close()
  await server?.close?.()
}
console.log(fails ? `\n✗ ${fails} falha(s).` : '\n✓ Pesquisa da semana (tela): tudo passou.')
process.exit(fails ? 1 : 0)
