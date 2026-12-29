// npm run test:tarefas-ui — where the old Tarefas page went: Suas tarefas + Postar story in Hoje, Retomar in Precisa de você, old links.
// Runs against its own mock server.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.6')
let base
const ADMIN_TOKEN = 'MockAdminTokenBruno0000000000000'
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync)

mkdirSync(OUT, { recursive: true })

let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ path: join(OUT, `${name}.png`) }) }
const noSideScroll = (page) => page.evaluate(() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1)

/** Buttons / pill links / menu links whose text runs on two lines or is cut (same rule as test:labels). Not counted:
 *  the red count badges (they sit above / beside the label on purpose) and the two-line date rows on Precisa (data-row:
 *  date on line 1, period on line 2, by design; each line must still fit). */
const broken = (p) => p.evaluate(() => [...document.querySelectorAll('button, a.rounded-full, nav a')]
  .filter((b) => b.offsetParent && b.innerText.trim())
  .map((b) => {
    const lines = new Set()
    const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT)
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!n.textContent.trim() || n.parentElement.closest('[data-count], [data-logo]')) continue
      const r = document.createRange()
      r.selectNodeContents(n)
      for (const x of r.getClientRects()) if (x.width > 1) lines.add(Math.round(x.bottom))
    }
    const rowCut = b.hasAttribute('data-row') && [...b.querySelectorAll('span span')].some((x) => !x.closest('.truncate') && x.scrollWidth > x.clientWidth + 1) // "…" on purpose: not a cut
    return { text: b.innerText.trim().replace(/\s+/g, ' '), lines: b.hasAttribute('data-row') ? 1 : lines.size, cut: rowCut || b.scrollWidth > b.clientWidth + 1 }
  })
  .filter((x) => x.lines > 1 || x.cut)
  .map((x) => `"${x.text}" ${x.cut ? 'cortado' : `em ${x.lines} linhas`}`))

async function newPage(browser, width, height = 900) {
  const phone = width < 1024
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, locale: 'pt-BR' })
  await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00'))
  const page = await ctx.newPage()
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  const api = []
  ctx.on('request', (r) => { if (r.url().includes('/painel/api/')) api.push({ url: r.url(), method: r.method(), body: r.postData() }) })
  return { ctx, page, api }
}
async function adminLogin(page) {
  await page.goto(`${base}/a/${ADMIN_TOKEN}`)
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/admin')
}



let server
let browser
try {
  server = await startAdminTestServer()
  base = server.base
  browser = await chromium.launch({ executablePath: CHROME, headless: true })

  let ctx, page, api
  for (const w of [320, 1440, 360]) {
    console.log(`${w} px`)
    ;({ ctx, page, api } = await newPage(browser, w, 800))
    await adminLogin(page)
    const suas = page.getByRole('region', { name: 'Suas tarefas' })
    await suas.waitFor()
    ok(await suas.locator('[data-task]').count() === 2 && !(await suas.innerText()).includes('medir os posts'), 'Hoje: só o que é de Bruno (1 à mão, 1 lista para revisar), nada do computador')
    ok(await page.getByRole('link', { name: 'Postar', exact: true }).getAttribute('href') === '/painel/admin/postar', 'Hoje: "Postar"')
    ok(!(await broken(page)).length && await noSideScroll(page), 'Hoje: rótulos em uma linha, sem rolagem lateral', (await broken(page)).join(', '))
    await shot(page, `${w}-hoje-suas-tarefas`)
    ok(await page.locator('a[href$="/admin/tarefas"]').count() === 0, 'Tarefas saiu do menu')
    await page.goto(`${base}/admin/tarefas`)
    await page.waitForURL('**/admin/precisa')
    const row = page.locator('li[data-kind="travou"]', { hasText: 'render do Reel do dia' })
    await row.waitFor()
    ok((await row.innerText()).includes('Parou: Disco cheio'), 'o endereço antigo abre Precisa de você; a linha diz o erro')
    ok((await page.locator('li[data-kind="travou"]', { hasText: 'trilha do Reel' }).innerText()).includes('Qual música usar?'), 'a pergunta do computador inteira')
    ok(!(await broken(page)).length && await noSideScroll(page), 'Precisa: rótulos em uma linha, sem rolagem lateral', (await broken(page)).join(', '))
    await row.scrollIntoViewIfNeeded()
    await shot(page, `${w}-precisa-tarefas`)
    if (w === 360) {
      api.length = 0
      await row.getByRole('button', { name: /^Retomar/ }).click()
      await page.locator('[data-n="tarefa-msg"]', { hasText: 'voltou para a fila' }).waitFor()
      let p = JSON.parse(api.find((r) => r.method === 'POST').body)
      ok(p.action === 'retomar' && p.id === '0000000000000002' && await row.count() === 0, 'Retomar → POST retomar; a linha sai')
      api.length = 0
      const ask = page.locator('li[data-kind="travou"]', { hasText: 'trilha do Reel' })
      await ask.getByRole('button', { name: /^Já fiz à mão/ }).click()
      await page.locator('[data-n="tarefa-msg"]', { hasText: 'feita ✓' }).waitFor()
      p = JSON.parse(api.find((r) => r.method === 'POST').body)
      ok(p.action === 'tarefa_feito' && p.id === '0000000000000001' && await page.locator('li[data-kind="travou"]').count() === 0, 'Já fiz à mão → feita; a linha sai')
      await page.goto(`${base}/admin/tarefas?revisar=0000000000000006`)
      await page.waitForURL('**/admin/revisar/0000000000000006')
      ok(await page.getByRole('heading', { name: 'Revisar ideias', exact: true }).waitFor().then(() => true), 'o endereço antigo da revisão ainda abre')
    }
    await ctx.close()
  }

  console.log('Sessão de cliente')
  ;({ ctx, page, api } = await newPage(browser, 360))
  const r = await ctx.request.get(`${base}/api/admin.php?view=tarefas`)
  ok(r.status() === 401, 'sem login de admin → 401')
  await ctx.close()

} catch (e) {
  fails++
  console.error(e)
} finally {
  try {
    await browser?.close()
  } finally {
    await server?.close()
  }
}
console.log(fails ? `\n✗ ${fails} falha(s)` : '\n✓ tudo certo')
process.exit(fails ? 1 : 0)
