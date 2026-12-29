// npm run test:meus-fluxos-ui — 6.9.9 Meus fluxos: build a flow, move its pieces, switch it on, run it; the same in Planejamento. Own mock server.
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
let server
let browser
try {
  server = await startAdminTestServer()
  base = server.base
  browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const PAGE = '/admin/fluxograma'
  const order = (page) => page.locator('form [data-peca]').evaluateAll((l) => l.map((e) => e.dataset.peca).join())

  console.log('Lista e modelos')
  for (const [w, h] of [[320, 640], [390, 844], [1440, 900]]) {
    const { ctx, page } = await open(browser, w, h, PAGE)
    await page.locator('[data-receita]').first().waitFor()
    ok(await page.locator('[data-receita]').count() === 2 && await page.locator('[data-modelo]').count() === 6, `${w}: os fluxos e os 6 modelos`)
    await whole(page, `${w} lista`)
    await shot(page, '6.9.9', `${w}-lista`, true)
    await page.locator('[data-modelo="memes"]').click()
    await page.locator('form [data-peca]').first().waitFor()
    await whole(page, `${w} montar`)
    await shot(page, '6.9.9', `${w}-montar`, true)
    if (w === 390) {
      await page.locator('[data-vao="1"] button').click()
      await page.getByRole('dialog', { name: 'Adicionar peça' }).waitFor()
      await whole(page, '390 peças', '[role="dialog"]')
      await shot(page, '6.9.9', '390-pecas')
    }
    await ctx.close()
  }

  console.log('Montar no celular')
  {
    const { ctx, page, posts } = await open(browser, 390, 844, PAGE)
    await page.getByRole('button', { name: 'Criar do zero' }).click()
    const form = page.getByRole('form', { name: 'Novo fluxo' })
    await form.getByRole('button', { name: 'Salvar' }).click()
    ok(await form.getByText('Dê um nome ao fluxo.').isVisible(), 'sem nome: diz o que falta')
    await form.getByLabel('Nome').fill('Meu fluxo')
    await form.getByLabel('Quando começa').selectOption('hora')
    await form.getByRole('button', { name: 'qua', exact: true }).click()
    const put = async (vao, peca) => { await form.locator(`[data-vao="${vao}"] button`).click(); await page.locator(`[role="dialog"] [data-nova="${peca}"]`).click() }
    await put(0, 'se_pc')
    await form.getByRole('button', { name: 'Salvar' }).click()
    ok(await form.getByText('Falta uma peça que faça algo.').isVisible() && !posts.some((p) => p.action === 'receita'), 'só com pergunta não salva')
    await put(1, 'memes')
    await put(2, 'avisar')
    await put(1, 'se_livre')
    ok(await order(page) === 'se_pc,se_livre,memes,avisar', 'a peça entra no lugar tocado', await order(page))
    await form.getByLabel('Tema').fill('pizzaria')
    await form.getByRole('button', { name: 'Descer: Buscar memes' }).click()
    ok(await order(page) === 'se_pc,se_livre,avisar,memes' && await form.getByLabel('Tema').inputValue() === 'pizzaria', 'as setas mudam a ordem e o texto vai junto')
    await form.getByRole('button', { name: 'Tirar: Nada esperando você?' }).click()
    await form.getByRole('button', { name: 'Salvar' }).click()
    ok(await form.getByText('Escreva em "Avisar meu celular".').isVisible(), 'texto que falta: diz em qual peça')
    await form.getByLabel('Mensagem').fill('Pedi memes')
    await form.getByRole('switch', { name: 'Fluxo ligado' }).click()
    await form.getByRole('button', { name: 'Salvar' }).dblclick()
    await page.getByText('Salvo e ligado.').waitFor()
    const saved = posts.filter((p) => p.action === 'receita')
    ok(saved.length === 1 && saved[0].ligado === true && JSON.stringify(saved[0].quando) === '{"tipo":"hora","dias":[1,3],"hora":"08:00"}' && saved[0].passos.map((p) => p.peca).join() === 'se_pc,avisar,memes', 'salva uma vez, do jeito montado', JSON.stringify(saved))
    const mine = page.locator('[data-receita]').filter({ hasText: 'Meu fluxo' })
    ok(await mine.getByText('seg, qua às 08:00').isVisible() && await mine.locator('[data-n="proxima"]').isVisible(), 'mostra quando roda')
    await mine.getByRole('button', { name: 'Rodar agora' }).click()
    await mine.locator('[data-vez="feito"]').waitFor()
    await mine.locator('[data-vez] summary').click()
    ok(await mine.getByText('Busca de memes na fila.').isVisible(), 'rodar agora conta o que cada peça fez')
    await mine.getByRole('switch').click()
    await mine.getByRole('switch', { checked: false }).waitFor()
    ok(posts.at(-1).action === 'receita_ligar' && posts.at(-1).on === false, 'desliga na lista')
    await mine.getByRole('button', { name: 'Mudar' }).click()
    await page.getByRole('button', { name: 'Apagar fluxo' }).click()
    ok(!posts.some((p) => p.action === 'receita_apagar'), 'apagar pede confirmação')
    await page.getByRole('button', { name: 'Toque de novo para apagar' }).click()
    await page.getByText('Fluxo apagado.').waitFor()
    ok(await page.locator('[data-receita]').count() === 2, 'e some da lista')
    await ctx.close()
  }

  console.log('Arrastar no computador')
  {
    const { ctx, page } = await open(browser, 1440, 1700, `${PAGE}?novo=plano`) // tall: the robot scrolls between press and move, a hand doesn't
    await page.locator('form [data-peca]').first().waitFor()
    ok(await order(page) === 'se_falta,plano,resumo', 'o endereço abre o modelo pronto', await order(page))
    await page.locator('aside [data-nova="tarefa"]').dragTo(page.locator('[data-vao="1"]'))
    ok(await order(page) === 'se_falta,tarefa,plano,resumo', 'arrasta uma peça nova para o meio', await order(page))
    await page.locator('[data-peca="resumo"] [draggable]').dragTo(page.locator('[data-vao="0"]'))
    ok(await order(page) === 'resumo,se_falta,tarefa,plano', 'arrasta uma peça para outro lugar', await order(page))
    await page.locator('aside [data-nova="avisar"]').click()
    ok((await order(page)).endsWith('plano,avisar'), 'um clique põe no fim')
    for (let i = 0; i < 3; i++) await page.locator('aside [data-nova="tarefa"]').click()
    ok(await page.locator('aside [data-nova="tarefa"]').isDisabled(), 'para em 8 peças')
    await ctx.close()
  }

  console.log('No Planejamento')
  for (const [w, h] of [[320, 640], [390, 844], [1440, 900]]) {
    const { ctx, page, posts } = await open(browser, w, h, '/admin/planejamento')
    const SEC = 'section[aria-label="Automações"]'
    const sec = page.locator(SEC)
    await sec.locator('[data-receita]').first().waitFor()
    await whole(page, `${w} automações`, SEC)
    await sec.evaluate((e) => e.scrollIntoView({ block: 'start' }))
    await shot(page, '6.9.9', `${w}-planejamento`)
    if (w === 390) {
      await sec.locator('[data-receita]').first().getByRole('button', { name: 'Rodar agora' }).click()
      await sec.locator('[data-vez="feito"]').waitFor()
      ok(posts.some((p) => p.action === 'receita_rodar'), 'roda ali mesmo')
      await sec.getByRole('link', { name: 'Pautas para a semana' }).click()
      await page.getByRole('form', { name: 'Novo fluxo' }).waitFor()
      ok(await order(page) === 'se_falta,pesquisa' && !new URL(page.url()).search, 'o modelo abre pronto para esta marca')
      await page.goto(`${base}/admin/planejamento`)
      await sec.getByRole('link', { name: 'Mudar' }).first().click()
      await page.getByRole('form', { name: 'Mudar fluxo' }).waitFor()
      ok(await page.getByLabel('Nome').inputValue() === 'Memes da semana', 'Mudar abre o fluxo certo')
      await page.route('**/admin.php?view=receitas*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"erro_interno","message":"x"}' }))
      await page.goto(`${base}/admin/planejamento`)
      await page.getByText('Automações: não foi possível carregar agora.').waitFor()
      ok(await page.locator('[data-week]').count() === 4, 'fluxos fora do ar não derrubam o planejamento')
    }
    await ctx.close()
  }
} catch (e) {
  fails++
  console.error(e)
} finally {
  await browser?.close()
  await server?.close?.()
}
console.log(fails ? `\n✗ ${fails} falha(s).` : '\n✓ Meus fluxos (tela): tudo passou.')
process.exit(fails ? 1 : 0)
