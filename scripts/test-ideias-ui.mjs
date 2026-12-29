// npm run test:ideias-ui — 6.9.2.9 Ideias: swiping videos, the bank, every kind of search, and the window of ideas in Planejamento.
// Runs against its own mock server; the network players are replaced by an empty page.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.9.2.9')
const ADMIN_TOKEN = 'MockAdminTokenBruno0000000000000'
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
mkdirSync(OUT, { recursive: true })

let base
let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const shot = async (page, name, fullPage = false) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(300); await page.screenshot({ path: join(OUT, `${name}.png`), fullPage }) }

/** Side scroll, cut buttons, text under 12 px, touch targets under 40 px. */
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
  await ctx.clock.install({ time: new Date('2026-12-08T10:05:00-03:00') })
  await ctx.route(/^https:\/\/(www\.)?(tiktok|youtube-nocookie|instagram)\.com\//, (r) => r.fulfill({ contentType: 'text/html', body: '<body style="background:#345">' }))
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
const FRESH = JSON.parse(readFileSync('src/fixtures/admin/ideias.json', 'utf8')).baralho
const cards = (page) => page.locator('[data-cartao]')
const cur = (page) => cards(page).getAttribute('data-cartao')
/** Waits until the card on top is another one. */
const next = async (page, was) => { await page.waitForFunction((w) => { const c = document.querySelector('[data-cartao]'); return c && c.dataset.cartao !== w }, was); return cur(page) }
async function drag(page, dx, on = '[data-cartao] button') {
  const b = await page.locator(on).first().boundingBox()
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 3]
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= 8; i++) await page.mouse.move(x + (dx * i) / 8, y)
  await page.clock.runFor(400) // a slow drag, not a flick
  await page.mouse.up()
}

let server
let browser
try {
  server = await startAdminTestServer()
  base = server.base
  browser = await chromium.launch({ executablePath: CHROME, headless: true })

  console.log('Escolher (celular 390)')
  const { ctx, page, posts } = await open(browser, 390, 844)
  await page.getByRole('button', { name: 'Mais' }).click()
  await page.getByRole('navigation', { name: 'Mais' }).getByRole('link', { name: 'Ideias' }).click()
  await cards(page).waitFor()
  ok(await page.locator('[data-cartao] img').count() === 1 && await page.locator('[data-cartao] iframe').count() === 0, 'abre no primeiro vídeo, com a miniatura e sem tocar nada')
  ok(await page.locator('[data-faixa]').getByText('15x', { exact: true }).isVisible(), 'diz quantas vezes passou do normal do criador')
  ok(await page.getByRole('region', { name: 'Comentários' }).locator('li').count() === 5, 'os 5 comentários mais curtidos embaixo')
  const gostei = page.getByRole('button', { name: 'Gostei', exact: true })
  const nao = page.getByRole('button', { name: 'Não gostei' })
  ok(await gostei.evaluate((b) => b.getBoundingClientRect().bottom < innerHeight - 68), 'vídeo e botões cabem na tela, acima do menu')
  ok(!(await broken(page)).length, '390 · nada cortado, pequeno ou rolando de lado', (await broken(page)).join(', '))
  await shot(page, '390-escolher')

  let id = await cur(page)
  await drag(page, 40)
  await page.clock.runFor(400)
  ok(await cur(page) === id && !posts.some((p) => p.action === 'video_voto'), 'arrastar pouco: o cartão volta')
  await drag(page, 150)
  await page.clock.runFor(400)
  const first = id
  id = await next(page, id)
  ok(posts.at(-1).action === 'video_voto' && posts.at(-1).id === first && posts.at(-1).voto === true, 'arrastar para a direita: gostei')
  await page.getByLabel('Sua ideia para este vídeo').fill('Fazer com o entregador')
  ok(await page.getByRole('button', { name: 'Salvar' }).evaluate((b) => { const r = b.getBoundingClientRect(); return r.top > 60 && r.bottom < innerHeight - 68 }), 'dá para anotar sem rolar')
  await shot(page, '390-gostei')
  await page.getByRole('button', { name: 'Salvar' }).click()
  await page.getByRole('button', { name: 'Nova busca' }).waitFor()
  ok(posts.at(-1).nota === 'Fazer com o entregador' && posts.at(-1).id === first && await cur(page) === id, 'a anotação vai no vídeo de que gostou; o próximo já está na tela')

  await page.getByRole('button', { name: 'Ver o vídeo' }).click()
  const frame = page.locator('[data-cartao] iframe')
  ok((await frame.getAttribute('src')).startsWith('https://www.tiktok.com/player/v1/2000000002'), 'tocar no vídeo: toca dentro do cartão')
  await shot(page, '390-tocando')
  const second = id
  await drag(page, -150, '[data-faixa]')
  await page.clock.runFor(400)
  id = await next(page, id)
  ok(posts.at(-1).id === second && posts.at(-1).voto === false && await frame.count() === 1, 'com o vídeo tocando, arrasta pela faixa de baixo; o seguinte já toca')
  await page.getByRole('button', { name: 'Desfazer', exact: true }).click()
  await next(page, id)
  ok(posts.at(-1).voto === null && await cur(page) === second, 'Desfazer traz de volta')
  await page.route('**/api/admin.php', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"x","message":"Sem conexão."}' }) : r.fallback()))
  await nao.click()
  await page.clock.runFor(400)
  await page.getByRole('alert').getByText('Sem conexão.').waitFor()
  ok(await cur(page) === second, 'se não salvou: avisa e o vídeo volta')
  await page.unroute('**/api/admin.php')

  let seen = 0
  let pauta = false
  while (await cards(page).count() && seen++ < 20) {
    const c = await cur(page)
    if (!pauta && await page.locator('[data-cartao]').getByText(/^Pauta para/).count()) { pauta = true; await shot(page, '390-pauta') }
    await nao.click()
    await page.clock.runFor(400)
    await page.waitForFunction((w) => document.querySelector('[data-cartao]')?.dataset.cartao !== w, c)
  }
  ok(pauta && posts.some((p) => p.action === 'pauta_voto' && p.voto === false), 'as pautas da pesquisa também passam por aqui')
  ok(await page.getByRole('heading', { name: 'Nada para escolher agora' }).isVisible(), 'acabou: diz o que fazer')

  console.log('Buscas')
  await page.getByRole('group', { name: 'Buscas prontas' }).getByRole('button', { name: 'humor pizzaria' }).click()
  await page.getByText(/^Na fila: humor pizzaria|^Buscando: humor pizzaria/).waitFor()
  ok(posts.at(-1).tipo === 'tema' && posts.at(-1).alvo === 'humor pizzaria', 'busca pronta: um toque')
  await shot(page, '390-buscando')
  for (let i = 0; i < 4 && !await cards(page).count(); i++) { await page.clock.runFor(5100); await page.waitForTimeout(400) }
  ok(await cards(page).count() === 1, 'os vídeos novos aparecem sozinhos')
  await page.getByRole('button', { name: 'Nova busca' }).click()
  const win = page.getByRole('dialog', { name: 'Buscar vídeos' })
  const kinds = await win.getByRole('group', { name: 'Tipo de busca' }).getByRole('button').allInnerTexts()
  ok(kinds.join() === 'Tema,Em alta,Criador,Parecidos,Hashtag,Som,YouTube', 'todos os tipos de busca', kinds.join())
  ok(!(await broken(page)).length, '390 · janela de busca inteira', (await broken(page)).join(', '))
  await shot(page, '390-buscar')
  await win.getByRole('button', { name: 'Criador', exact: true }).click()
  await win.getByRole('textbox', { name: 'Criador' }).fill('https://www.instagram.com/alguem')
  await win.getByRole('button', { name: 'Buscar', exact: true }).click()
  ok(/TikTok ou YouTube/.test(await win.getByRole('alert').innerText()), 'link que não serve: diz qual serve')
  await win.getByRole('button', { name: 'Em alta', exact: true }).click()
  await win.getByRole('button', { name: 'Animais', exact: true }).click()
  await win.getByLabel('Guardar nas buscas prontas').check()
  await win.getByRole('button', { name: 'Buscar', exact: true }).click()
  await win.waitFor({ state: 'detached' })
  ok(posts.some((p) => p.action === 'videos_buscar' && p.tipo === 'alta' && p.alvo === 'animais') && await page.getByRole('group', { name: 'Buscas prontas' }).getByText('Em alta: Animais').count() === 1, 'em alta por assunto, guardada nas prontas')
  await page.getByRole('button', { name: 'Nova busca' }).click()
  await win.getByRole('switch', { name: 'Todo dia: humor pizzaria' }).click()
  await win.locator('[role=switch][aria-checked=true][aria-label="Todo dia: humor pizzaria"]').waitFor()
  ok(posts.at(-1).action === 'busca_pronta' && posts.at(-1).auto === true, 'liga "todo dia"')
  await win.getByRole('button', { name: 'Apagar a busca: humor loja de roupa' }).click()
  await win.getByText('humor loja de roupa').waitFor({ state: 'detached' })
  ok(posts.at(-1).action === 'busca_pronta_apagar', 'apaga uma busca pronta')
  await page.keyboard.press('Escape')

  console.log('Banco')
  await page.getByRole('group', { name: 'Ver' }).getByRole('button', { name: /Banco/ }).click()
  const bank = page.getByRole('list', { name: 'Banco de ideias' })
  await bank.waitFor()
  ok(await bank.locator(`[data-origem="video:${first}"]`).getByText('Fazer com o entregador').isVisible(), 'o vídeo de que gostou está no banco, com a sua anotação')
  const tipos = new Set(await bank.locator('[data-origem]').evaluateAll((l) => l.map((x) => x.dataset.origem.split(':')[0])))
  ok(['video', 'link', 'cliente'].every((t) => tipos.has(t)), 'vídeos, links e sugestões de clientes juntos', [...tipos].join())
  ok(!(await broken(page)).length, '390 · banco inteiro', (await broken(page)).join(', '))
  await shot(page, '390-banco', true)
  const n = await bank.locator('li').count()
  await page.getByLabel('Link', { exact: true }).fill('https://www.tiktok.com/@novo/video/3000000001')
  await page.getByRole('button', { name: 'Guardar' }).click()
  await page.getByText(/^No banco ✓/).waitFor()
  ok(posts.at(-1).brand === null && await bank.locator('li').count() === n + 1, 'colar link: vale para todas as marcas')
  await bank.locator('[data-origem="video:000000000000ab07"]').click()
  const det = page.getByRole('dialog')
  ok(await det.locator('iframe').count() === 1, 'tocar abre o vídeo grande')
  await shot(page, '390-detalhe')
  await det.getByRole('button', { name: 'Tirar do banco' }).click()
  await bank.locator('[data-origem="video:000000000000ab07"]').waitFor({ state: 'detached' })
  ok(posts.at(-1).voto === false, 'tirar do banco')

  console.log('Usar no planejamento')
  await bank.locator('[data-origem="video:000000000000ab06"]').click()
  await det.getByRole('button', { name: 'Usar no planejamento' }).click()
  await page.getByRole('status').getByText('Toque numa vaga').waitFor()
  await shot(page, '390-colocar')
  const form = page.getByRole('dialog', { name: 'Nova peça' })
  await page.locator('[data-week="2027-01-18"] [data-empty="meme"]').click()
  await form.waitFor()
  ok(await form.getByLabel('Ideia', { exact: true }).inputValue() === 'Entregador equilibrando as caixas' && await form.locator('[data-referencia] iframe').count() === 1, 'a vaga abre com a sua anotação como título e o vídeo tocando')
  await page.keyboard.press('Escape')
  ok(await page.getByText('Toque numa vaga').count() === 0, 'depois de usar, volta ao normal')

  console.log('Janela de ideias no Planejamento')
  await page.locator('[data-week="2027-01-18"] [data-empty="meme"]').click()
  const pick = page.getByRole('dialog', { name: 'Escolher uma ideia' })
  await pick.getByRole('list', { name: 'Banco de ideias' }).waitFor()
  ok(await pick.getByRole('button', { name: /^Memes/ }).getAttribute('aria-pressed') === 'true', 'vaga de Meme abre nos memes')
  ok(!(await broken(page)).length, '390 · janela inteira', (await broken(page)).join(', '))
  await shot(page, '390-janela')
  await pick.locator('[data-origem="video:000000000000ab06"]').click()
  await form.waitFor()
  const ref = form.locator('[data-referencia]')
  const a = await ref.locator('iframe').getAttribute('src')
  ok(!(await broken(page)).length, '390 · peça com o vídeo: nada cortado', (await broken(page)).join(', '))
  await shot(page, '390-peca')
  await form.getByRole('button', { name: 'Próximo vídeo' }).click()
  await page.waitForFunction((x) => document.querySelector('[data-referencia] iframe')?.src !== x, a)
  ok(await form.getByLabel('Ideia', { exact: true }).inputValue() === 'Fazer com o entregador' && await form.getByLabel('Link de referência').inputValue() !== '', '› passa para o próximo do banco, com o título e o link dele', await form.getByLabel('Ideia', { exact: true }).inputValue())
  await form.getByRole('button', { name: 'Próximo vídeo' }).click()
  await page.waitForFunction((x) => document.querySelector('[data-referencia] iframe')?.src === x, a)
  ok(await form.getByLabel('Ideia', { exact: true }).inputValue() === 'Entregador equilibrando as caixas', 'dá a volta, e o título acompanha')
  await form.getByLabel('Ideia', { exact: true }).fill('Minha versão')
  await form.getByRole('button', { name: 'Vídeo anterior' }).click()
  await page.waitForFunction((x) => document.querySelector('[data-referencia]').dataset.referencia === x, `video:${first}`)
  await form.getByRole('button', { name: 'Ver o banco' }).click()
  await pick.locator(`[data-origem="video:${first}"]`).click()
  ok(await form.getByLabel('Ideia', { exact: true }).inputValue() === 'Minha versão', 'trocar a referência não apaga o que você escreveu')
  await form.getByRole('button', { name: 'Salvar rascunho' }).click()
  await form.waitFor({ state: 'detached' })
  const p = posts.at(-1)
  ok(p.action === 'plano' && p.ideia === 'Minha versão' && p.origem === `video:${first}` && p.semana === '2027-01-18' && p.formato === 'meme' && /tiktok/.test(p.link), 'salva na vaga, com o vídeo de referência', JSON.stringify(p))
  await page.locator('[data-week="2027-01-18"] [data-capa]').first().waitFor()
  await page.locator('[data-week="2027-01-18"] [data-piece]', { hasText: 'Minha versão' }).click()
  const edit = page.getByRole('dialog', { name: 'Editar peça' })
  await edit.getByRole('button', { name: 'Ver o vídeo' }).click()
  ok(await edit.locator('[data-referencia] iframe').count() === 1, 'peça salva: mostra a capa e só toca se você tocar')
  await page.keyboard.press('Escape')
  ok(true, 'a semana mostra a miniatura')
  await page.locator('[data-week="2027-01-25"] [data-empty="meme"]').click()
  await pick.getByText(/^Usada: aqui, 18\/01/).first().waitFor()
  ok(await pick.locator('[data-origem]').last().getAttribute('data-origem') === `video:${first}`, 'a usada vai para o fim e diz quando')
  await pick.getByRole('button', { name: 'Escrever sem referência' }).click()
  ok(await form.getByLabel('Ideia', { exact: true }).inputValue() === '', 'ou escrever do zero')
  await ctx.close()

  console.log('Outros tamanhos')
  for (const [w, h] of [[320, 640], [820, 1180], [1440, 900]]) {
    const o = await open(browser, w, h)
    await o.page.route('**/admin.php?view=ideias', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, json: { ...await res.json(), baralho: FRESH } }) }) // the first part used them all
    await o.page.goto(`${base}/admin/ideias`)
    await cards(o.page).waitFor()
    ok(!(await broken(o.page)).length, `${w} · Escolher inteira`, (await broken(o.page)).join(', '))
    ok(await o.page.getByRole('button', { name: 'Gostei', exact: true }).evaluate((b, tab) => b.getBoundingClientRect().bottom < innerHeight - tab, w < 1024 ? 68 : 0), `${w} · os botões cabem sem rolar`)
    await shot(o.page, `${w}-escolher`)
    if (w === 1440) {
      const a = await cur(o.page)
      await o.page.keyboard.press('ArrowRight')
      await o.page.clock.runFor(400)
      await o.page.waitForFunction((x) => document.querySelector('[data-cartao]')?.dataset.cartao !== x, a)
      await o.page.keyboard.press('z')
      await o.page.waitForFunction((x) => document.querySelector('[data-cartao]')?.dataset.cartao === x, a)
      ok(true, 'computador: setas → ← escolhem, Z desfaz')
    }
    await o.page.goto(`${base}/admin/ideias?aba=banco`)
    await o.page.getByRole('list', { name: 'Banco de ideias' }).waitFor()
    ok(!(await broken(o.page)).length, `${w} · Banco inteiro`, (await broken(o.page)).join(', '))
    await shot(o.page, `${w}-banco`)
    await o.page.goto(`${base}/admin/planejamento`)
    await o.page.locator('[data-week="2027-01-25"] [data-empty="reel"]').click()
    await o.page.getByRole('dialog').getByRole('list', { name: 'Banco de ideias' }).waitFor()
    ok(!(await broken(o.page)).length, `${w} · janela inteira`, (await broken(o.page)).join(', '))
    await shot(o.page, `${w}-janela`)
    await o.page.getByRole('dialog').locator('[data-origem^="video:"]').first().click()
    await o.page.locator('[data-referencia] iframe').waitFor()
    ok(!(await broken(o.page)).length, `${w} · peça com o vídeo inteira`, (await broken(o.page)).join(', '))
    ok(await o.page.locator('[data-referencia]').evaluate((r) => { const [a, z] = ['Vídeo anterior', 'Próximo vídeo'].map((n) => r.querySelector(`[aria-label="${n}"]`).getBoundingClientRect().top); return Math.abs(a - z) < 2 }), `${w} · as duas setas ao lado do vídeo`)
    await shot(o.page, `${w}-peca`)
    await o.ctx.close()
  }
} catch (e) {
  fails++
  console.error(e)
} finally {
  await browser?.close()
  await server?.close?.()
}
console.log(fails ? `\n✗ ${fails} falha(s).` : '\n✓ Ideias (tela): tudo passou.')
process.exit(fails ? 1 : 0)
