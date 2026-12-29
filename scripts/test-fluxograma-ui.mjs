// npm run test:fluxograma-ui — 6.9.6 Pesquisa in Planejamento and 6.9.7 the Fluxograma page. Own mock server.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_PIN } from './fixtures-data.mjs'

const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const shot = async (page, dir, name, fullPage = false) => {
  const out = join('docs', 'screens', dir)
  mkdirSync(out, { recursive: true })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(250)
  await page.screenshot({ path: join(out, `${name}.png`), fullPage })
}
const broken = (page, sel) => page.evaluate((sel) => {
  const out = []
  const root = document.querySelector(sel) ?? document.body
  if (document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1) out.push('rola para o lado')
  for (const b of root.querySelectorAll('button, a, input:not([type=checkbox]), select, summary, label')) {
    if (!b.offsetParent) continue
    const r = b.getBoundingClientRect()
    if (r.height < 39.5 && !b.closest('[data-n="tarefa"]')) out.push(`"${(b.innerText || b.tagName).slice(0, 30)}" ${Math.round(r.height)}px`)
    if (b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1) out.push(`"${b.innerText.slice(0, 30)}" cortado`)
  }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const e = n.parentElement
    if (n.textContent.trim() && e.offsetParent && !e.closest('[data-logo]') && parseFloat(getComputedStyle(e).fontSize) < 12) out.push(`"${n.textContent.trim().slice(0, 20)}" menor que 12px`)
  }
  return out
}, sel)
const whole = async (page, name, sel = 'main') => { const b = await broken(page, sel); ok(!b.length, `${name}: nada cortado ou pequeno`, b.join(', ')) }
/** Boxes that touch each other, leave the drawing, hide their name, or have a line that runs behind another box. */
const drawing = (page) => page.evaluate(() => {
  const out = []
  const root = document.querySelector('[aria-label^="Desenho"]')
  const R = root.getBoundingClientRect()
  const boxes = [...root.querySelectorAll('[data-no]')].map((e) => ({ e, id: e.dataset.no, r: e.getBoundingClientRect() }))
  for (const [i, a] of boxes.entries()) {
    if (a.r.left < R.left - 1 || a.r.right > R.right + 1) out.push(`${a.id} sai do desenho`)
    for (const s of a.e.querySelectorAll('span.line-clamp-3')) if (s.scrollHeight > s.clientHeight + 1) out.push(`${a.id}: nome cortado`)
    if (a.e.scrollHeight > a.e.clientHeight + 2) out.push(`${a.id}: texto maior que a caixa`)
    for (const b of boxes.slice(i + 1)) if (a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom && b.r.top < a.r.bottom) out.push(`${a.id} em cima de ${b.id}`)
  }
  for (const g of root.querySelectorAll('[data-linha]')) {
    const [from, to] = g.dataset.linha.split('>')
    const path = g.querySelector('path')
    const n = path.getTotalLength()
    for (let k = 0; k <= 40; k++) {
      const p = path.getPointAtLength((n * k) / 40)
      const [x, y] = [p.x + R.left, p.y + R.top]
      const hit = boxes.find((b) => b.id !== from && b.id !== to && x > b.r.left + 1 && x < b.r.right - 1 && y > b.r.top + 1 && y < b.r.bottom - 1)
      if (hit) { out.push(`linha ${from}>${to} atrás de ${hit.id}`); break }
    }
  }
  return { out, boxes: boxes.length, lines: root.querySelectorAll('[data-linha]').length }
})

let base
async function open(browser, width, height, path) {
  const phone = width < 1024
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, locale: 'pt-BR', serviceWorkers: 'block' })
  await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00'))
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  const posts = []
  ctx.on('request', (r) => { if (r.url().includes('/api/admin.php') && r.method() === 'POST') posts.push(JSON.parse(r.postData())) })
  await page.goto(`${base}/a/MockAdminTokenBruno0000000000000`)
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/admin')
  await page.goto(`${base}${path}`, { timeout: 40000 })
  return { ctx, page, posts }
}
const ALL = ['geral', 'memes', 'pesquisa', 'publicar', 'pesquisa-da-semana', 'respostas-dos-clientes', 'vigia', 'tarefas-do-n8n']

let server
let browser
try {
  server = await startAdminTestServer()
  base = server.base
  browser = await chromium.launch({ executablePath: CHROME, headless: true })

  console.log('Fluxograma')
  for (const [w, h] of [[320, 640], [390, 844], [1440, 900]]) {
    const { ctx, page } = await open(browser, w, h, '/admin/fluxograma?fluxo=geral')
    await page.locator('[data-aberto="geral"] [data-no]').first().waitFor()
    ok(await page.locator('[data-fluxo]').count() === ALL.length, `${w}: os 8 fluxos aparecem`)
    for (const id of ALL) {
      await page.locator(`[data-fluxo="${id}"]`).click()
      await page.locator(`[data-aberto="${id}"] [data-no]`).first().waitFor()
      const d = await drawing(page)
      ok(!d.out.length && d.boxes >= 6 && d.lines >= d.boxes - 1, `${w} ${id}: ${d.boxes} caixas, ${d.lines} linhas, nada em cima de nada`, d.out.join(', '))
      await whole(page, `${w} ${id}`)
      if (w !== 320 || id === 'geral') await shot(page, '6.9.7', `${w}-${id}`, true)
    }
    if (w === 390) {
      await page.goto(`${base}/admin/fluxograma?fluxo=pesquisa`)
      const at = (n) => page.locator(`[data-aberto="pesquisa"] [data-no="${n}"]`).getAttribute('data-estado')
      await page.locator('[data-aberto="pesquisa"] [data-no="p3"]').waitFor()
      ok(await at('p2') === 'ok' && await at('p3') === 'rodando' && await at('p4') === null && await at('sim') === 'precisa', 'o passo que roda agora aparece aceso; o link abre o fluxo certo')
      ok(await page.locator('[data-motor="n8n"]').getAttribute('data-estado') === 'ok' && await page.locator('[data-falta]').count() === 1, 'os motores e o que falta ligar')
      ok(await page.locator('[data-aberto="pesquisa"] [data-no] svg[data-ic]').count() === await page.locator('[data-aberto="pesquisa"] [data-no]').count(), 'cada caixa tem o seu ícone')
      await page.locator('[data-no="p2"]').click()
      ok(await page.locator('[data-detalhe="p2"]').getByText('Vê o que o Google e o YouTube completam').isVisible(), 'tocar numa caixa explica o que ela faz')
      await shot(page, '6.9.9', '390-explica')
      await page.keyboard.press('Escape')
      await page.locator('[data-no="p4"]').click()
      ok(await page.getByRole('link', { name: 'Montar um fluxo meu com isto' }).isVisible(), 'e oferece montar um fluxo com aquilo')
      await page.keyboard.press('Escape')
      await page.locator('[data-no="sim"]').click()
      await whole(page, '390 explicação', '[role="dialog"]')
      await page.getByRole('link', { name: 'Abrir o Planejamento' }).click()
      await page.waitForURL('**/admin/planejamento')
      ok(true, 'a caixa "Você escolhe" leva ao Planejamento')
      let n = 0
      await page.route('**/admin.php?view=fluxos*', async (r) => {
        n++
        const x = await r.fetch({ url: `${r.request().url()}&_mock=desligado` })
        await r.fulfill({ response: x })
      })
      await page.goto(`${base}/admin/fluxograma?fluxo=pesquisa`)
      await page.locator('[data-motor="n8n"][data-estado="desligado"]').getByText('Falta ligar').waitFor()
      ok(await at('p2') === 'erro' && await page.getByText('O Google não respondeu.').isVisible() && n >= 1, 'pesquisa travada: o passo fica marcado, com o motivo')
      await shot(page, '6.9.7', '390-desligado', true)
      await page.unroute('**/admin.php?view=fluxos*')
      await page.route('**/admin.php?view=fluxos*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"erro_interno","message":"x"}' }))
      await page.reload()
      await page.getByText('Não foi possível carregar agora.').waitFor()
      ok(await page.getByRole('button', { name: 'Tentar de novo' }).isVisible(), 'sem resposta: diz isso e deixa tentar de novo')
    }
    if (w === 1440) ok(await page.getByRole('link', { name: 'Fluxograma' }).first().isVisible(), 'está no menu do computador')
    await ctx.close()
  }

  console.log('Pesquisa no Planejamento')
  const SEC = 'section[aria-label="Pesquisa da semana"]'
  for (const [w, h] of [[320, 640], [1440, 900]]) {
    const { ctx, page } = await open(browser, w, h, '/admin/planejamento')
    await page.locator('[data-pauta]').first().waitFor()
    await whole(page, `${w} pautas`, SEC)
    await page.locator(SEC).scrollIntoViewIfNeeded()
    await page.locator('[data-pauta]').first().evaluate((e) => e.scrollIntoView({ block: 'center' }))
    await shot(page, '6.9.6', `${w}-pautas`)
    await page.locator(SEC).getByRole('button', { name: 'Fazer nova pesquisa' }).click()
    await whole(page, `${w} pedir`, SEC)
    await ctx.close()
  }
  const { ctx, page, posts } = await open(browser, 390, 844, '/admin/planejamento')
  const sec = page.locator(SEC)
  const pauta = (n) => sec.locator('[data-pauta]').nth(n)
  await pauta(0).waitFor()
  ok(await sec.getByRole('list', { name: 'Pautas', exact: true }).locator('[data-pauta]').count() === 3 && await sec.getByText('3 pautas para escolher').isVisible(), 'as pautas estão na página, com o roteiro')
  ok(await pauta(0).getByLabel('De onde veio').getByText('Pergunta:').isVisible(), 'cada uma mostra de onde veio')
  await pauta(0).evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await shot(page, '6.9.6', '390-pautas')
  const id = await pauta(0).getAttribute('data-pauta')
  const one = sec.locator(`[data-pauta="${id}"]`)
  const titulo = await one.getByRole('heading').innerText()
  await one.getByRole('button', { name: 'Gostei', exact: true }).click()
  await one.getByRole('button', { name: 'Usar numa semana' }).click()
  const form = page.getByRole('dialog', { name: 'Nova peça' })
  ok(await form.getByLabel('Ideia', { exact: true }).inputValue() === titulo && (await form.getByLabel('Nota só para você').inputValue()).startsWith('Gancho:'), 'abre a peça pronta, com o roteiro na nota')
  await shot(page, '6.9.6', '390-usar')
  await form.getByRole('button', { name: /Salvar|Guardar/ }).first().click()
  await one.getByText('Já está no plano ✓').waitFor()
  ok(posts.some((p) => p.action === 'plano' && p.origem === `pauta:${id}`) && !posts.some((p) => p.action === 'plano_enviar'), 'vira rascunho; nada vai para o Notion')
  await sec.getByRole('button', { name: 'Não gostei' }).first().click()
  await sec.getByText('Não gostei (1)').waitFor()
  ok(true, 'a recusada sai da lista, mas dá para achar')
  await sec.getByText(/Tudo o que foi achado/).click()
  ok(await sec.getByText('O Reddit não respondeu.').isVisible(), 'diz a fonte que não respondeu')
  await sec.getByLabel('Repetir toda segunda').click()
  await page.waitForTimeout(400)
  ok(posts.at(-1).action === 'pesquisa_semanal' && posts.at(-1).semanal === false && !(await sec.getByLabel('Repetir toda segunda').isChecked()), 'repetir toda segunda liga e desliga')
  await sec.getByRole('button', { name: 'Fazer nova pesquisa' }).click()
  await sec.getByLabel('Tema').fill('vestido de festa')
  await sec.getByRole('button', { name: 'Pesquisar', exact: true }).dblclick()
  await sec.locator('[data-busca="fila"], [data-busca="rodando"]').waitFor()
  ok(posts.filter((p) => p.action === 'pesquisa_buscar').length === 1, 'toque duplo pede uma vez')
  await shot(page, '6.9.6', '390-pesquisando')
  await sec.getByText('Pauta nova: vestido de festa').waitFor({ timeout: 45000 })
  ok(true, 'a pauta nova chega sozinha')
  await page.route('**/admin.php?view=pesquisa*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"erro_interno","message":"x"}' }))
  await page.reload()
  await page.getByText('Pesquisa: não foi possível carregar agora.').waitFor()
  ok(await page.locator('[data-week]').count() === 4 && await page.locator('section[aria-label="Memes"]').isVisible(), 'pesquisa fora do ar não derruba o planejamento')
  await ctx.close()
} catch (e) {
  fails++
  console.error(e)
} finally {
  await browser?.close()
  await server?.close?.()
}
console.log(fails ? `\n✗ ${fails} falha(s).` : '\n✓ Fluxograma e Pesquisa (tela): tudo passou.')
process.exit(fails ? 1 : 0)
