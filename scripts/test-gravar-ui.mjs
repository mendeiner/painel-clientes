// npm run test:gravar-ui — 6.9.2.10 Dia de gravação: "Gravar em" in the piece form, the recording's page, choosing what to film, and the
// shooting mode (one idea at a time, swipe, "Gravado ✓", undo, bad connection, reload). Runs against its own mock server; players are stubs.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.9.2.10')
const ADMIN_TOKEN = 'MockAdminTokenBruno0000000000000'
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const REC = '0000000000000000000000000000c101'
const [D2, D3, D4] = ['00000000000000a2', '00000000000000a3', '00000000000000a4']
mkdirSync(OUT, { recursive: true })

let base
let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const shot = async (page, name, fullPage = false) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ path: join(OUT, `${name}.png`), fullPage }) }

/** Side scroll, cut buttons, text under 12 px, touch targets under 44 px, anything outside the screen's sides. */
const broken = (page, where = 'main') => page.evaluate((sel) => {
  const out = []
  if (document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1) out.push('rola para o lado')
  for (const root of document.querySelectorAll(sel)) {
    for (const b of root.querySelectorAll('button, a, input, select')) {
      if (!b.offsetParent || getComputedStyle(b).visibility === 'hidden') continue
      const r = b.getBoundingClientRect()
      const name = (b.innerText || b.getAttribute('aria-label') || b.tagName).slice(0, 30)
      if (r.height < 43.5 || r.width < 43.5) out.push(`"${name}" ${Math.round(r.width)}x${Math.round(r.height)}px`)
      if (r.left < -0.5 || r.right > innerWidth + 0.5) out.push(`"${name}" fora da tela`)
      if (b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1) out.push(`"${name}" cortado`)
    }
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      const e = n.parentElement
      if (n.textContent.trim() && e.offsetParent && !e.closest('[data-logo]') && parseFloat(getComputedStyle(e).fontSize) < 12) out.push(`"${n.textContent.trim().slice(0, 20)}" menor que 12px`)
    }
  }
  return out
}, where)
const bom = async (page, name, where) => { const b = await broken(page, where); ok(!b.length, name, b.join(', ')) }

async function open(browser, width, height) {
  const phone = width < 1024
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, locale: 'pt-BR', serviceWorkers: 'block' })
  await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00'))
  await ctx.addInitScript(() => {
    window.__acesa = 0
    if (window.top === window && location.protocol.startsWith('http') && sessionStorage.getItem('semToque')) Object.defineProperty(navigator, 'userActivation', { value: { hasBeenActive: false } }) // as after a reload on the phone
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => { window.__acesa++; return { released: false, release: async () => { window.__acesa-- } } } } })
  })
  await ctx.route(/^https:\/\/(www\.)?(tiktok|instagram|youtube-nocookie)\.com\//, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: '<body style="margin:0;background:#355;color:#fff;font:600 20px sans-serif;display:grid;place-items:center;height:100vh">vídeo de teste</body>' }))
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
/** The player on screen: after a tap elsewhere in the panel it starts by itself, else the cover wants a tap. */
async function tocar(page) {
  const capa = page.getByRole('button', { name: 'Ver o vídeo' })
  await page.locator('iframe').or(capa).first().waitFor()
  if (await capa.count()) await capa.click()
  await page.locator('iframe').waitFor()
}
const swipe = (page, sel, from, to) => page.locator(sel).first().evaluate((el, [a, b]) => {
  const t = (x) => new Touch({ identifier: 1, target: el, clientX: x, clientY: 600 })
  el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [t(a)], changedTouches: [t(a)] }))
  el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [t(b)] }))
}, [from, to])

let server
let browser
try {
  server = await startAdminTestServer()
  base = server.base
  browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const { ctx, page, posts } = await open(browser, 390, 844)
  const last = () => posts.at(-1)

  console.log('6.9.2.10 Planejamento → gravação (390)')
  await page.goto(`${base}/admin/planejamento`)
  await page.locator(`[data-piece="${D2}"]`).waitFor()
  ok(await page.locator(`[data-piece="${D2}"]`).getByText('grava 09/12').isVisible(), 'a linha do rascunho diz quando grava')
  await page.locator(`[data-piece="${D3}"]`).click()
  const form = page.getByRole('dialog', { name: 'Editar peça' })
  const em = form.getByLabel('Gravar em')
  ok((await em.locator('option').allInnerTexts())[0] === 'Ainda não sei' && await em.locator(`option[value="${REC}"]`).count() === 1, 'form: as gravações desta marca', (await em.locator('option').allInnerTexts()).join(' | '))
  await em.selectOption(REC)
  await em.scrollIntoViewIfNeeded()
  await shot(page, '390-gravar-em')
  await form.getByRole('button', { name: 'Salvar rascunho' }).click()
  await form.waitFor({ state: 'detached' })
  ok(last().action === 'plano' && last().gravacao === REC && await page.locator(`[data-piece="${D3}"]`).getByText('grava 09/12').waitFor().then(() => true, () => false), 'escolher a gravação salva e aparece na linha')
  const linha = page.getByRole('list', { name: 'Nesta semana' }).locator(`a[href$="/admin/item/${REC}"]`)
  await page.getByRole('button', { name: /anterior/i }).first().click()
  await linha.waitFor()
  ok((await linha.boundingBox()).height >= 43.5, 'a gravação na semana leva à página dela')
  await linha.click()
  await page.waitForURL(`**/admin/item/${REC}`)

  console.log('6.9.2.10 A página da gravação')
  const lista = page.getByRole('list', { name: 'O que gravar' })
  await lista.waitFor()
  ok(await page.getByRole('heading', { name: /O que gravar · 5/ }).isVisible() && await lista.locator('li').count() === 5, '3 rascunhos + 2 posts do Notion', await lista.innerText())
  ok(await lista.getByText('Gravado ✓').count() === 2 && await lista.getByText('Falta', { exact: true }).count() === 3, 'gravado ou falta em cada um')
  ok(await page.getByRole('link', { name: 'Continuar gravação · faltam 3' }).isVisible() && await page.getByText('Para o dia').isVisible(), 'botão grande e a lista do dia')
  await bom(page, '390 · relatório sem nada cortado ou pequeno', 'main ul, main section[aria-label="O que gravar"], main section[aria-label="Quando e onde"]')
  await shot(page, '390-relatorio', true)
  await page.getByRole('button', { name: 'Escolher o que gravar' }).click()
  const sheet = page.getByRole('dialog', { name: 'Escolher o que gravar' })
  const linhas = sheet.locator('[data-escolha]')
  ok(await sheet.locator('[aria-pressed="true"]').count() === 3, 'os que já estão vêm marcados')
  const textos = await linhas.allInnerTexts()
  const material = textos.map((t) => t.includes('já tem material'))
  ok(material.indexOf(true) < 0 || !material.slice(material.indexOf(true)).includes(false), 'sem material primeiro', textos.join(' | '))
  await bom(page, '390 · escolher sem nada cortado ou pequeno', '[role="dialog"]')
  await shot(page, '390-escolher')
  await sheet.locator(`[data-escolha="${D3}"]`).click()
  await sheet.getByRole('button', { name: 'Gravar estas 2 ideias' }).click()
  await sheet.waitFor({ state: 'detached' })
  ok(JSON.stringify([last().por, last().tirar]) === JSON.stringify([[], [D3]]) && await lista.locator('li').count() === 4, 'só a diferença é salva', JSON.stringify(last()))

  console.log('6.9.2.10 Modo gravação (390)')
  await page.getByRole('link', { name: 'Continuar gravação · faltam 2' }).click()
  const tela = page.locator('[data-gravar]')
  await tela.waitFor()
  const at = () => tela.getAttribute('data-gravar')
  const feito = page.getByRole('button', { name: 'Gravado ✓', exact: true })
  const primeira = await at()
  ok([D2, D4].includes(primeira) && await page.getByRole('button', { name: /^3 de 4/ }).isVisible(), 'abre na primeira que falta: 3 de 4', primeira)
  ok(await page.evaluate(() => window.__acesa) === 1, 'a tela fica acesa')
  ok(await page.locator('header nav, [data-tabbar], nav').count() === 0, 'sem as barras do painel')
  await page.evaluate(() => sessionStorage.setItem('semToque', '1'))
  await page.goto(`${base}/admin/gravar/${REC}?em=${D2}`)
  await page.getByRole('button', { name: 'Ver o vídeo' }).waitFor()
  ok(await page.locator('iframe').count() === 0 && !page.url().includes('em='), 'aberta de novo: capa, sem tocar sozinha')
  await page.getByRole('button', { name: 'Ver o vídeo' }).click()
  await page.evaluate(() => sessionStorage.removeItem('semToque'))
  const src = await page.locator('iframe').getAttribute('src')
  ok(src.startsWith('https://www.tiktok.com/player/v1/2000000031?autoplay=1') && src.includes('loop=1'), 'um toque → o vídeo toca e repete', src)
  const box = await page.locator('iframe').boundingBox()
  ok(box.width === 390 && box.height > 844 * 0.55, 'o vídeo usa a largura toda e mais da metade da altura', JSON.stringify(box))
  const px = (l) => l.evaluate((e) => parseFloat(getComputedStyle(e).fontSize))
  ok(await px(page.locator('.gravar-texto h1')) >= 22 && await px(page.locator('.gravar-texto p')) >= 18, 'título e nota grandes')
  await bom(page, '390 · modo gravação sem nada cortado ou pequeno')
  await shot(page, '390-gravar')
  await page.getByRole('button', { name: 'Só o vídeo' }).click()
  ok((await page.locator('iframe').boundingBox()).height > box.height + 40 && !await page.locator('.gravar-texto').isVisible(), '"Só o vídeo" aumenta o vídeo')
  await shot(page, '390-so-video')
  await page.getByRole('button', { name: 'Com o texto' }).click()

  const ordem = [await at()]
  await page.getByRole('button', { name: 'Ideia anterior' }).click()
  ordem.push(await at())
  ok(ordem[0] !== ordem[1], '‹ volta uma')
  await swipe(page, '.gravar-botoes', 300, 100)
  ok(await at() === ordem[0], 'deslizar para a esquerda → próxima')
  await swipe(page, '.gravar-botoes', 100, 130)
  ok(await at() === ordem[0], 'um toque torto não passa')
  await page.goto(`${base}/admin/gravar/${REC}`)
  await tela.waitFor()
  ok(await at() === D2, 'recarregar volta para a mesma ideia', await at())
  await tocar(page)
  ok(await page.locator('iframe').count() === 1, 'um vídeo por vez')

  console.log('6.9.2.10 Marcar, desfazer, sem internet')
  await feito.click()
  await page.waitForFunction((x) => document.querySelector('[data-gravar]').dataset.gravar === x, D4)
  ok(last().action === 'gravado' && last().gravacao === REC && last().id === D2 && last().on === true, 'marca e vai para a próxima que falta', JSON.stringify(last()))
  ok(await page.locator('iframe').count() === 0 && await page.getByText('Desfazer', { exact: true }).isVisible(), 'sem vídeo: as palavras grandes; dá para desfazer')
  ok(await px(page.locator('.gravar-video p').first()) >= 28, 'palavras grandes (28 px ou mais)')
  await bom(page, '390 · palavras sem nada cortado ou pequeno')
  await shot(page, '390-palavras')
  await page.getByText('Desfazer', { exact: true }).click()
  ok(await at() === D2 && await feito.isVisible(), 'desfazer volta para ela, por gravar')
  await page.waitForTimeout(300)
  ok(last().id === D2 && last().on === false, 'e o painel fica sabendo')
  await ctx.setOffline(true)
  await feito.click()
  const aviso = page.locator('[data-aviso]')
  await aviso.waitFor()
  ok(/Sem internet: 1 marcação ainda não foi salva/.test(await aviso.innerText()) && await at() === D4, 'sem internet: diz que não salvou e deixa seguir', await aviso.innerText())
  await feito.click()
  await page.locator('[data-fim]').waitFor()
  ok(/^4 de 4 gravados$/.test(await page.locator('[data-fim]').innerText()) && /2 marcações ainda não foram salvas/.test(await aviso.innerText()), 'fim: 4 de 4 gravados, com o aviso ainda na tela', await aviso.innerText())
  await shot(page, '390-sem-internet')
  await page.getByRole('list', { name: 'Ideias desta gravação' }).getByRole('button').nth(0).click()
  await page.goBack().catch(() => {})
  await ctx.setOffline(false)
  await page.goto(`${base}/admin/gravar/${REC}`)
  await tela.waitFor()
  await aviso.waitFor({ state: 'detached' })
  await page.waitForFunction((k) => Object.keys(JSON.parse(localStorage.getItem(k)).pend).length === 0, `gravar:${REC}`)
  const salvos = posts.filter((p) => p.action === 'gravado').slice(-2)
  ok(salvos.every((p) => p.on === true) && new Set(salvos.map((p) => p.id)).size === 2, 'a internet volta → as 2 marcas são salvas, mesmo depois de recarregar', JSON.stringify(salvos))
  await page.goto(`${base}/admin/item/${REC}`)
  await lista.waitFor()
  ok(await lista.getByText('Gravado ✓').count() === 4 && await page.getByRole('link', { name: 'Rever o que foi gravado' }).isVisible(), 'o relatório mostra 4 gravados')
  let marcar = 0
  await page.route('**/api/admin.php', (r) => (r.request().method() === 'POST' ? (marcar++, r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"nao_autenticado","message":"Entre de novo."}' })) : r.continue()))
  await lista.locator(`[data-item="${D4}"] a`).first().click()
  await page.getByRole('button', { name: 'Desfazer gravado' }).click()
  await aviso.waitFor()
  ok(/Sua sessão acabou: 1 marcação ainda não foi salva/.test(await aviso.innerText()) && marcar > 0, 'sessão acabou: diz e guarda a marca', await aviso.innerText())
  await page.unroute('**/api/admin.php')
  await page.route('**/api/admin.php', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"nao_encontrado","message":"Não encontrado."}' }) : r.continue()))
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await page.getByText('Uma ideia saiu desta gravação').waitFor()
  ok(await page.evaluate((k) => Object.keys(JSON.parse(localStorage.getItem(k)).pend).length, `gravar:${REC}`) === 0, 'ideia que saiu da gravação: a marca é descartada, com aviso')
  await page.unroute('**/api/admin.php')
  await page.locator('header').getByRole('button', { name: /Ver a lista/ }).click()
  await page.locator('[data-fim]').waitFor()
  await bom(page, '390 · lista sem nada cortado ou pequeno')
  await shot(page, '390-lista')

  console.log('6.9.2.10 Hoje, e quem não pode ver')
  await page.route('**/api/admin.php?view=hoje*', async (r) => {
    const res = await r.fetch()
    const b = await res.json()
    const h = b.hoje ?? b
    h.recordings = [{ id: REC, title: 'Teste: gravação da semana', brand: h.brands[0].key, start: '2026-12-08T14:00:00-03:00', end: null, status: 'Confirmada' }]
    await r.fulfill({ response: res, json: b })
  })
  await page.goto(`${base}/admin`)
  const hoje = page.getByRole('region', { name: 'Gravações de hoje' })
  await hoje.waitFor()
  await bom(page, '390 · Hoje: a gravação e o botão Gravar', 'section[aria-label="Gravações de hoje"]')
  await shot(page, '390-hoje')
  await hoje.getByRole('link', { name: /^Gravar/ }).click()
  await tela.waitFor()
  ok(page.url().endsWith(`/admin/gravar/${REC}`), 'Hoje → modo gravação em um toque')
  await page.getByRole('button', { name: /Sair/ }).click()
  await page.waitForURL('**/admin')
  ok(true, 'Sair volta para Hoje')
  const fora = await browser.newContext({ locale: 'pt-BR', serviceWorkers: 'block' })
  const pf = await fora.newPage()
  await pf.goto(`${base}/admin/gravar/${REC}`)
  await pf.getByRole('heading', { name: 'Entre pelo seu link' }).waitFor()
  ok(!(await pf.locator('body').innerText()).includes('Teste:'), 'sem a sessão do Bruno não mostra nada')
  await fora.close()
  await page.goto(`${base}/admin/gravar/${'0'.repeat(32)}`)
  await page.getByRole('heading', { name: 'Gravação não encontrada' }).waitFor()
  ok(true, 'gravação que não existe: diz')
  await ctx.close()

  for (const [w, h] of [[320, 568], [844, 390], [1440, 900]]) {
    console.log(`6.9.2.10 ${w}×${h}`)
    const { ctx: c, page: p } = await open(browser, w, h)
    await p.goto(`${base}/admin/item/${REC}`)
    await p.getByRole('list', { name: 'O que gravar' }).waitFor()
    await bom(p, 'relatório', 'main ul, main section[aria-label="O que gravar"], main section[aria-label="Quando e onde"]')
    await shot(p, `${w}-relatorio`, true)
    await p.getByRole('button', { name: 'Escolher o que gravar' }).click()
    await bom(p, 'escolher', '[role="dialog"]')
    await shot(p, `${w}-escolher`)
    await p.goto(`${base}/admin/gravar/${REC}?em=${D2}`)
    await tocar(p)
    const v = await p.locator('iframe').boundingBox()
    ok(v.height >= h * (w > h ? 0.8 : 0.35), 'vídeo grande', JSON.stringify(v))
    await bom(p, 'modo gravação')
    ok(await p.locator('.gravar-botoes button').evaluateAll((b) => b.every((x) => x.getBoundingClientRect().bottom <= innerHeight)), 'botões dentro da tela')
    await shot(p, `${w}-gravar`)
    if (w > h) {
      const antes = await p.locator('[data-gravar]').getAttribute('data-gravar')
      await p.locator('.gravar-texto').click()
      await p.keyboard.press('ArrowLeft')
      ok(await p.locator('[data-gravar]').getAttribute('data-gravar') !== antes, 'setas do teclado')
    }
    await p.goto(`${base}/admin/gravar/${REC}?em=${D4}`)
    await p.locator('.gravar-video p').first().waitFor()
    await bom(p, 'palavras')
    await shot(p, `${w}-palavras`)
    await c.close()
  }
} catch (e) {
  fails++
  console.error('  ✗ parou:', e.message.split('\n').slice(0, 25).join(' / '))
} finally {
  await browser?.close()
  await server?.close?.()
}
console.log(`\n${fails ? `✗ ${fails} falha(s).` : '✓ Dia de gravação (tela): tudo passou.'}`)
process.exit(fails ? 1 : 0)
