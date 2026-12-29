// npm run test:planejamento-ui — 6.11 Planejamento: the month's slots, the piece form, ideas, sending to Notion with a
// confirm. Runs against its own mock server.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.11')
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
  browser = await chromium.launch({ executablePath: CHROME, headless: true })

  console.log('6.11 Planejamento (celular 390)')
  const { ctx, page, posts } = await open(browser, 390, 844)
  await page.goto(`${base}/admin/planejamento`)
  const week = (w) => page.locator(`[data-week="${w}"]`)
  await week('2027-01-04').waitFor()
  ok(await page.locator('[data-mes]').innerText() === 'janeiro 2027', 'abre no mês que vem')
  ok(await page.locator('[data-week]').count() === 4, '4 semanas')
  const faltam = page.locator('[data-n="faltam"]')
  ok(await faltam.innerText() === 'Faltam 7 peças', 'Teste: 4 rascunhos + 1 post do Notion → faltam 7', await faltam.innerText())
  ok(await week('2027-01-04').locator('[data-empty]').count() === 1 && await week('2027-01-11').locator('[data-post]').count() === 1, 'vaga vazia em vermelho; o post do Notion ocupa a dele')
  ok(await week('2027-01-04').getByText('Falta o dia').isVisible(), 'rascunho sem dia avisa')
  ok(await page.getByRole('region', { name: 'O que funcionou' }).getByText('12.400').isVisible(), '"O que funcionou" com os mais vistos')
  ok(!(await broken(page)).length, '390 · nada cortado, pequeno ou rolando de lado', (await broken(page)).join(', '))
  await shot(page, '390-mes')

  const pick = page.getByRole('dialog', { name: 'Escolher uma ideia' })
  const form = page.getByRole('dialog', { name: 'Nova peça' })
  await week('2027-01-04').locator('[data-empty="feed"]').click()
  await pick.locator('[data-origem^="cliente:"]').first().waitFor()
  ok(await pick.locator('[data-origem^="cliente:"]').count() === 2 && await pick.locator('[data-origem^="link:"]').count() >= 1, 'a vaga abre o banco: as 2 sugestões abertas deste cliente e os links guardados', String(await pick.locator('[data-origem]').count()))
  await pick.getByRole('button', { name: 'Escrever sem referência' }).click()
  ok(await form.getByRole('button', { name: 'Feed', exact: true }).getAttribute('aria-pressed') === 'true', 'a vaga tocada já escolhe o formato e a semana')
  ok(await form.getByRole('button', { name: 'Salvar rascunho' }).isDisabled(), 'sem ideia não salva')
  ok(!(await broken(page)).length, '390 · formulário: nada cortado ou pequeno', (await broken(page)).join(', '))
  await shot(page, '390-form', false)
  await form.getByRole('button', { name: 'Escolher do banco' }).click()
  await pick.locator('[data-origem]', { hasText: 'Bastidores da costura em câmera lenta' }).click()
  ok(await form.getByLabel('Ideia', { exact: true }).inputValue() === 'Bastidores da costura em câmera lenta', 'tocar numa ideia preenche o formulário')
  await form.getByRole('button', { name: 'sex 08/01' }).click()
  await form.getByLabel('Horário').fill('18:30')
  await form.getByRole('button', { name: 'Sim' }).click()
  await form.getByLabel('Link de referência').fill('https://evil.example/x')
  await form.getByRole('button', { name: 'Salvar rascunho' }).click()
  ok(await form.getByRole('alert').innerText() === 'Use um link do Instagram, TikTok, YouTube, Pinterest ou Google Drive.', 'link de outro site: diz o que serve')
  await form.getByLabel('Link de referência').fill('')
  await form.getByRole('button', { name: 'Salvar rascunho' }).click()
  await form.waitFor({ state: 'detached' })
  await page.getByText('Faltam 6 peças').waitFor()
  const p = posts.at(-1)
  ok(p.action === 'plano' && p.dia === '2027-01-08' && p.hora === '18:30' && p.material === true && p.formato === 'feed' && p.origem.startsWith('cliente:'), 'salvou com dia, hora, material e de onde veio a ideia', JSON.stringify(p))
  ok(await week('2027-01-04').getByText('Completa ✓').isVisible(), 'semana com as 3 peças: Completa')
  await week('2027-01-11').locator('[data-empty="feed"]').click()
  await pick.locator('[data-origem]').first().waitFor()
  ok(await pick.locator('[data-origem]').last().getByText(/^Usada: aqui/).count() === 1, 'ideia usada vai para o fim, marcada')
  await page.keyboard.press('Escape')
  await pick.waitFor({ state: 'detached' })

  await week('2027-01-04').getByText('Quando o cliente pede').click()
  const edit = page.getByRole('dialog', { name: 'Editar peça' })
  await edit.getByRole('button', { name: 'Apagar peça' }).click()
  ok(posts.at(-1).action === 'plano', 'apagar pergunta antes')
  await edit.getByRole('button', { name: 'Apagar', exact: true }).click()
  await page.getByText('Peça apagada.').waitFor()
  await week('2027-01-04').getByText('Quando o cliente pede').waitFor({ state: 'detached' })
  await page.waitForFunction((el) => el.innerText === 'Faltam 7 peças', await faltam.elementHandle(), { timeout: 8000 }).catch(() => {})
  ok(await faltam.innerText() === 'Faltam 7 peças', 'apagada → a vaga volta a faltar')

  console.log('6.11 Mandar para o Notion')
  await week('2027-01-18').locator('[data-empty="meme"]').click()
  await pick.getByRole('button', { name: 'Escrever sem referência' }).click()
  await form.getByLabel('Ideia', { exact: true }).fill('Meme sem dia')
  await form.getByRole('button', { name: 'Salvar rascunho' }).click()
  await form.waitFor({ state: 'detached' })
  await page.getByText('5 em rascunho').waitFor() // the list came back with the new piece
  await page.getByRole('button', { name: 'Mandar 3 para o Notion' }).click()
  const conf = page.getByRole('dialog', { name: 'Mandar 3 peças' })
  ok(await conf.getByRole('list', { name: 'Vão para o Notion' }).locator('li').count() === 3 && await conf.getByText('o cliente vê o título e a data').isVisible() && await conf.getByText('2 peças sem dia válido continuam no rascunho.').isVisible(),
    'confirma antes: lista as 3, diz que o cliente vai ver e que 2 ficam')
  ok(!posts.some((x) => x.action === 'plano_enviar'), 'nada foi antes do "Mandar"')
  ok(!(await broken(page)).length, '390 · confirmação: nada cortado', (await broken(page)).join(', '))
  await shot(page, '390-mandar', false)
  await conf.getByRole('button', { name: 'Mandar', exact: true }).click()
  await page.getByRole('status').getByText('3 peças no Notion. O cliente já vê no painel.').waitFor()
  ok(posts.at(-1).ids.length === 3, 'mandou exatamente as 3 da lista')
  await page.waitForFunction(() => document.querySelectorAll('[data-post]').length === 4 && document.querySelectorAll('[data-piece]').length === 2, null, { timeout: 8000 }).catch(() => {}) // the list is read again after the message
  ok(await page.locator('[data-post]').count() === 4 && await page.locator('[data-piece]').count() === 2, 'viraram posts (4 com o que já havia); as sem dia seguem rascunho')
  await page.locator('[data-post]').first().click()
  await page.waitForURL('**/admin/item/**')
  ok(true, 'tocar num post abre a página dele')
  await page.goBack()
  await week('2027-01-04').waitFor()

  console.log('6.11 Mês e marca')
  await page.getByRole('button', { name: 'Mês anterior' }).click()
  await week('2026-12-07').waitFor()
  ok(await week('2026-11-30').getByText('Já passou').isVisible() && await week('2026-11-30').locator('button').count() === 0, 'dezembro: semana que passou fica cinza, sem botão')
  await page.locator('[data-marca]').filter({ hasText: 'Teste Loja' }).click()
  ok(/marca=/.test(page.url()) && /mes=2026-12/.test(page.url()), 'mês e marca ficam no endereço')
  ok(await week('2026-12-07').getByText('Teste Loja: stories').count() === 0, 'Stories não entram no plano')
  await shot(page, '390-dezembro')
  await page.route('**/admin.php?view=planejamento*', (r) => r.fulfill({ status: 502, contentType: 'application/json', body: '{"error":"notion_indisponivel","message":"x"}' }))
  await page.getByRole('button', { name: 'Próximo mês' }).click()
  await page.getByText('Não foi possível carregar agora.').waitFor()
  await page.unroute('**/admin.php?view=planejamento*')
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  await week('2027-01-04').waitFor()
  ok(true, 'sem resposta: avisa e "Tentar de novo" funciona')
  await ctx.close()

  for (const [w, h] of [[320, 640], [820, 1180], [1440, 900]]) {
    const o = await open(browser, w, h)
    await o.page.goto(`${base}/admin/planejamento`)
    await o.page.locator('[data-week="2027-01-04"]').waitFor()
    ok(!(await broken(o.page)).length, `${w} · nada cortado, pequeno ou rolando de lado`, (await broken(o.page)).join(', '))
    await shot(o.page, `${w}-mes`)
    await o.page.locator('[data-week="2027-01-25"] [data-empty="reel"]').click()
    await o.page.getByRole('button', { name: 'Escrever sem referência' }).click()
    await o.page.getByRole('dialog', { name: 'Nova peça' }).waitFor()
    ok(!(await broken(o.page)).length, `${w} · formulário inteiro`, (await broken(o.page)).join(', '))
    await shot(o.page, `${w}-form`, false)
    await o.ctx.close()
  }
} catch (e) {
  fails++
  console.error(e)
} finally {
  await browser?.close()
  await server?.close?.()
}
console.log(fails ? `\n✗ ${fails} falha(s).` : '\n✓ Planejamento (tela): tudo passou.')
process.exit(fails ? 1 : 0)
