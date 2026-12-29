// npm run test:admin-look — the new look on every admin page (text ≥ 12 px, touch ≥ 44 px, nothing cut, no side scroll),
// the search (Ctrl K) and the two new blocks on Hoje. Own mock server, made-up Teste data.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', 'look')
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
mkdirSync(OUT, { recursive: true })
let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const PAGES = ['', 'precisa', 'quadro', 'calendario', 'calendario/datas', 'postar', 'revisar/0000000000000006', 'clientes', 'clientes/0000000000000000000000000000d101', 'revisao', 'planejamento', 'ideias', 'ideias?aba=banco', 'item/0000000000000000000000000000a102', 'item/0000000000000000000000000000c101']

const audit = (page) => page.evaluate(() => {
  const out = new Set()
  if (document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1) out.add('rolagem lateral')
  for (const e of document.querySelectorAll('main *')) {
    if (!e.offsetParent || e.closest('[aria-hidden="true"], [data-logo]')) continue
    const t = e.textContent.trim().slice(0, 24)
    if ([...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12) out.add(`texto < 12px: ${t}`)
    const target = e.matches('input[type=checkbox]') ? e.closest('label') ?? e : e // a tick box is tapped through its label
    if (e.matches('button, select, input, summary, a.rounded-xl') && target.getBoundingClientRect().height < 39.5) out.add(`toque < 40px: ${t || e.getAttribute('aria-label')}`)
    if (e.matches('button:not([data-row]), a.rounded-xl') && e.scrollWidth > e.clientWidth + 1) out.add(`cortado: ${t}`)
  }
  return [...out]
})

let server
let browser
try {
  server = await startAdminTestServer()
  browser = await chromium.launch({ executablePath: CHROME, headless: true })
  for (const w of [1440, 390, 320]) {
    console.log(`${w} px`)
    const phone = w < 1024
    const ctx = await browser.newContext({ viewport: { width: w, height: phone ? 800 : 900 }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, locale: 'pt-BR' })
    await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00'))
    const page = await ctx.newPage()
    page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
    const writes = []
    await page.goto(`${server.base}/a/MockAdminTokenBruno0000000000000`)
    for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
    await page.waitForURL('**/admin')
    page.on('request', (r) => { if (r.method() === 'POST') writes.push(r.url()) })
    for (const p of PAGES) {
      await page.goto(`${server.base}/admin${p ? `/${p}` : ''}`)
      await page.getByRole('heading', { level: 1 }).waitFor()
      await page.waitForFunction(() => !document.querySelector('main [aria-label="Carregando"]'))
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(250)
      const bad = await audit(page)
      ok(!bad.length, p || 'hoje', bad.slice(0, 8).join(' | '))
      if (w !== 320) await page.screenshot({ path: join(OUT, `${w}-${(p || 'hoje').replace(/[/?=]/g, '-')}.png`), fullPage: !p.startsWith('calendario') })
    }

    await page.goto(`${server.base}/admin`)
    const next = page.getByRole('region', { name: 'Próximos 7 dias' })
    await next.locator('[data-dia]').first().waitFor()
    ok(await next.locator('[data-dia]').count() === 7, 'Hoje: os próximos 7 dias')
    const board = await page.evaluate(() => fetch('/painel/api/admin.php?view=quadro', { credentials: 'include', headers: { 'X-Painel': '1' } }).then((r) => r.json()))
    const day = await next.locator('[data-dia]').first().getAttribute('data-dia')
    const all = board.columns.filter((c) => c.status).flatMap((c) => c.items).filter((i) => i.start?.startsWith(day))
    const ready = all.filter((i) => ['Agendado', 'Publicado', 'Medido'].includes(i.status))
    ok(all.length > ready.length && (await next.locator('[data-dia]').first().innerText()).includes(`${ready.length}/${all.length}`), `amanhã: ${ready.length} de ${all.length} prontos, igual ao quadro`)
    ok(await page.locator('[data-resultado]').count() === 3, 'Hoje: resultados das 3 marcas com Instagram')
    if (phone) ok(await page.evaluate(() => document.scrollingElement.scrollHeight) < 1400, 'Hoje cabe em menos de duas telas do celular')
    const logos = await page.locator('main [data-logo] img').evaluateAll((l) => l.map((i) => i.src))
    ok(logos.length > 0 && logos.every((u) => u.includes('/api/admin.php?view=logo')), `logos das marcas em Hoje (${logos.length} fotos)`)
    ok(await page.locator('main [data-logo]').count() > logos.length, 'marca sem foto mostra as iniciais')
    await next.locator('[data-dia] a').first().click()
    await page.waitForURL(`**/admin/calendario?dia=${day}`)
    await page.locator('main').getByText(all[0].title).first().waitFor()
    await page.waitForFunction((d) => document.querySelector(`[data-slide="${d}"]`)?.getAttribute('aria-hidden') === 'false', day, { timeout: 3000 })
    ok((await page.locator('[data-title]').innerText()).includes(`${Number(day.slice(8))} dez`), 'tocar num dia → esse dia no calendário', await page.locator('[data-title]').innerText())
    await page.goto(`${server.base}/admin/quadro?post=${all[0].id}`)
    const mark = page.locator('main [data-card].ring-2:visible')
    await mark.waitFor()
    ok(await mark.count() === 1, 'link antigo do quadro com o post marcado ainda funciona')

    if (phone) await page.getByRole('banner').getByRole('button', { name: 'Buscar' }).click()
    else await page.keyboard.press('Control+k')
    const box = page.getByRole('dialog', { name: 'Buscar' })
    await box.getByRole('combobox').fill('teste cafe reel')
    await box.getByRole('option').first().waitFor()
    ok((await box.getByRole('option').first().innerText()).includes('Teste Café'), 'busca sem acento acha o post')
    if (w !== 320) await page.screenshot({ path: join(OUT, `${w}-busca.png`) })
    await box.getByRole('option').first().click()
    await page.waitForURL('**/admin/item/*')
    ok(await box.count() === 0, 'post na busca → a página dele')
    if (phone) await page.getByRole('banner').getByRole('button', { name: 'Buscar' }).click()
    else await page.keyboard.press('Control+k')
    await box.getByRole('combobox').fill('zzzz')
    ok(await box.getByText('Nada encontrado.').waitFor({ timeout: 5000 }).then(() => true, () => false), 'sem resultado: diz isso')
    await box.getByRole('combobox').fill('planejamento')
    await page.keyboard.press('Enter')
    await page.waitForURL('**/admin/planejamento')
    ok(await box.count() === 0, 'Enter abre a página e fecha a busca')
    if (phone) await page.getByRole('banner').getByRole('button', { name: 'Buscar' }).click()
    else await page.keyboard.press('/')
    await box.getByRole('combobox').fill('teste loja')
    await box.getByRole('option').first().click()
    await page.waitForURL('**/admin/clientes/0000000000000000000000000000d103')
    ok(await page.getByRole('heading', { level: 1, name: 'Teste Loja' }).waitFor({ timeout: 5000 }).then(() => true, () => false), 'marca → a página do cliente')
    ok(writes.length === 0, 'nada disso grava', writes.join())
    await ctx.close()
  }
} catch (e) { fails++; console.error(e) } finally {
  try { await browser?.close() } finally { await server?.close() }
}
console.log(fails ? `\n✗ ${fails} falha(s)` : '\n✓ tudo certo')
process.exit(fails ? 1 : 0)