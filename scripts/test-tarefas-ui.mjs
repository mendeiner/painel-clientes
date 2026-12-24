// npm run test:tarefas-ui — 6.6 Tarefas (phone first): groups by state, step bar, Retomar, "Nova tarefa" sheet.
// Runs against its own mock server.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.6')
let base
const ADMIN_TOKEN = 'MockAdminTokenBruno0000000000000'
const CLIENT = '0000000000000000000000000000d101'
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync)

mkdirSync(OUT, { recursive: true })

let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ path: join(OUT, `${name}.png`) }) }
const noSideScroll = (page) => page.evaluate(() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1)
const SECTIONS = [['precisa', 'Precisa de você'], ['quadro', 'Quadro'], ['calendario', 'Calendário'], ['revisao', 'Revisão semanal'],
  ['planejamento', 'Planejamento'], ['desempenho', 'Desempenho'], ['tarefas', 'Tarefas'], ['clientes', 'Clientes']]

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

  console.log('6.6 Tarefas (celular 360)')
  let { ctx, page, api } = await newPage(browser, 360, 780)
  await adminLogin(page)
  await page.goto(`${base}/admin/tarefas`)
  await page.locator('[data-task]').first().waitFor()
  const count = async (k) => (await page.locator(`[data-count="${k}"]`).innerText()).trim()
  ok(await count('precisa') === '1' && await count('travou') === '1' && await count('rodando') === '1' && await count('fila') === '2' && await count('feito') === '1' && await count('voce') === '1',
    'contagem: 1 para você · 1 precisa · 1 travou · 1 rodando · 2 na fila · 1 feita')
  const order = await page.locator('[data-task]').evaluateAll((els) => els.map((e) => e.dataset.estado))
  ok(JSON.stringify(order) === JSON.stringify(['fila', 'precisa', 'travou', 'rodando', 'fila', 'fila', 'feito']), 'ordem: para você fazer, precisa de você, travou, rodando, na fila, feitas', order.join(','))
  const trav = page.locator('[data-task="0000000000000002"]')
  ok((await trav.locator('[data-n="passo"]').innerText()) === '1 de 3 passos' && (await trav.locator('[data-n="erro"]').innerText()).includes('Disco cheio')
    && (await trav.locator('[data-n="linha"]').innerText()).includes('3 tentativas, no passo 2'), 'travada: "1 de 3 passos", o último erro, "parou no passo 2"')
  const run = page.locator('[data-task="0000000000000003"]')
  ok((await run.locator('[data-n="linha"]').innerText()) === 'Tentativa 1 de 3 · prazo 09:20' && (await run.locator('[data-n="passo"]').innerText()) === '2 de 4 passos', 'rodando: tentativa, prazo, 2 de 4 passos')
  ok((await page.locator('[data-task="0000000000000005"] [data-n="linha"]').innerText()).startsWith('Tenta de novo às 09:12'), 'na fila depois de falhar: "Tenta de novo às 09:12"')
  ok((await page.locator('[data-task="0000000000000001"] [data-n="erro"]').innerText()).startsWith('Pergunta: Qual música'), 'precisa de você: mostra a pergunta')
  ok(!(await broken(page)).length && await noSideScroll(page), '360 · rótulos em uma linha, sem rolagem lateral', (await broken(page)).join(', '))
  await shot(page, '360-tarefas')

  await trav.getByText('Passos e histórico').click()
  ok(await trav.getByText('Falhou: Disco cheio').isVisible() && await trav.getByText('G:/Projetos/Teste/reel-do-dia.drp').isVisible(), '"Passos e histórico": log, material')
  ok((await trav.locator('ol li').first().innerText()).includes('✓'), 'o passo feito aparece marcado ✓')
  await shot(page, '360-tarefas-historico')

  api.length = 0
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('admin.php') && r.request().method() === 'POST'),
    trav.getByRole('button', { name: 'Retomar do passo 2' }).click(),
  ])
  await page.locator('[data-n="msg"]', { hasText: 'voltou para a fila' }).waitFor()
  const pr = JSON.parse(api.find((r) => r.method === 'POST').body)
  ok(pr.action === 'retomar' && pr.id === '0000000000000002', 'Retomar → POST retomar com o id')
  ok(await count('travou') === '0' && (await page.locator('[data-task="0000000000000002"]').getAttribute('data-estado')) === 'fila', 'depois: 0 travadas, a tarefa está na fila')

  await page.getByRole('button', { name: '+ Nova tarefa' }).click()
  const dlg = page.getByRole('dialog', { name: 'Nova tarefa' })
  ok(await dlg.getByRole('button', { name: 'Você', exact: true }).getAttribute('aria-pressed') === 'true', 'nova tarefa começa como sua')
  await dlg.getByRole('button', { name: 'O computador' }).click()
  ok(await dlg.getByRole('button', { name: 'Pôr na fila' }).isDisabled(), 'sem título e passos → "Pôr na fila" parado')
  await dlg.getByRole('button', { name: 'Exportar' }).click()
  await dlg.getByRole('button', { name: 'Teste B', exact: true }).click()
  await dlg.getByLabel('Título').fill('Teste B: exportar fotos')
  await dlg.getByLabel(/Passos/).fill('Abrir\n\nExportar\nConferir')
  const pl = await dlg.getByText(/Passos · um por linha/).innerText()
  ok(/\(3 de 20\)/i.test(pl), 'conta 3 passos (linha vazia ignorada)', pl)
  ok(!(await broken(page)).length, '360 · Nova tarefa: rótulos em uma linha', (await broken(page)).join(', '))
  await shot(page, '360-tarefas-nova')
  api.length = 0
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('admin.php') && r.request().method() === 'POST'),
    dlg.getByRole('button', { name: 'Pôr na fila' }).click(),
  ])
  const pn = JSON.parse(api.find((r) => r.method === 'POST').body)
  ok(pn.action === 'tarefa' && pn.tipo === 'exportar' && pn.brand === '0000000000000000000000000000d102' && JSON.stringify(pn.passos) === '["Abrir","Exportar","Conferir"]',
    'POST tarefa: tipo, cliente, 3 passos', JSON.stringify(pn))
  await page.locator('[data-n="msg"]', { hasText: 'está na fila' }).waitFor()
  ok(await count('fila') === '4' && await page.getByText('Teste B: exportar fotos', { exact: true }).isVisible(), 'a nova tarefa aparece na fila')
  await ctx.close()

  console.log('Hoje → Tarefas')
  ;({ ctx, page, api } = await newPage(browser, 360, 780))
  await adminLogin(page)
  await page.goto(`${base}/admin/tarefas`)
  await page.locator('[data-task]').first().waitFor()
  ok(!(await page.getByText('chega na etapa').count()), 'a página não diz mais "em construção"')
  await ctx.close()

  for (const w of [320, 1440]) {
    console.log(`${w} px`)
    ;({ ctx, page, api } = await newPage(browser, w, 800))
    await adminLogin(page)
    await page.goto(`${base}/admin/tarefas`)
    await page.locator('[data-task]').first().waitFor()
    ok(!(await broken(page)).length && await noSideScroll(page), `${w} · rótulos em uma linha, sem rolagem lateral`, (await broken(page)).join(', '))
    await shot(page, `${w}-tarefas`)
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
