// npm run test:cliente-ui — 6.9.5.2 to 6.9.5.5 on the client's panel: covers, bigger pictures, next 7 days, stages, Resultados. Own mock server.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.9.5')
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
mkdirSync(OUT, { recursive: true })
let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const shot = async (page, name, fullPage = false) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ path: join(OUT, `${name}.png`), fullPage }) }
const broken = (page) => page.evaluate(() => {
  const out = []
  if (document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1) out.push('rola para o lado')
  for (const e of document.querySelectorAll('nav a, main button, main li, main dd')) {
    if (e.offsetParent && e.scrollWidth > e.clientWidth + 1) out.push(`"${e.innerText.slice(0, 25)}" cortado`)
  }
  const tw = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT)
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const e = n.parentElement
    if (n.textContent.trim() && e.offsetParent && !e.closest('[data-logo]') && parseFloat(getComputedStyle(e).fontSize) < 12) out.push(`"${n.textContent.trim().slice(0, 20)}" menor que 12px`)
  }
  return out
})
const whole = async (page, name) => { const b = await broken(page); ok(!b.length, `${name}: nada cortado ou pequeno`, b.join(', ')) }

let base
async function login(browser, path, width, height) {
  const phone = width < 1024
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, locale: 'pt-BR', serviceWorkers: 'block' })
  await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00'))
  await ctx.route('https://drive.google.com/**', (r) => r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 5"><path fill="#8AA0C0" d="M0 0h4v5H0z"/></svg>' }))
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  await page.goto(`${base}${path}`, { timeout: 40000 })
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL(path.startsWith('/a/') ? '**/admin' : '**/semana')
  return { ctx, page }
}

let server
let browser
try {
  server = await startAdminTestServer()
  base = server.base
  browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const client = (w, h) => login(browser, `/c/${MOCK_LINK_TOKEN}`, w, h)

  console.log('Andamento')
  for (const [w, h] of [[320, 640], [390, 844], [1440, 900]]) {
    const { ctx, page } = await client(w, h)
    const next = page.getByRole('region', { name: 'Próximos 7 dias' })
    await next.waitFor()
    await whole(page, `${w} Andamento`)
    ok(await next.locator('a').count() > 0 && (await next.locator('[data-thumb]').first().boundingBox()).width >= 80, `${w}: os próximos posts, com imagem`)
    await shot(page, `${w}-andamento`, true)
    if (w === 390) {
      const banner = Number(await page.locator('main a[href$="/avisos"] span').first().innerText())
      const tab = page.getByRole('group', { name: 'Colunas' }).getByRole('button', { name: /^Para aprovar/ })
      ok(Number(await tab.locator('span').first().innerText()) === banner && banner > 0, 'a aba Aprovar conta o mesmo que o aviso')
      await tab.click()
      ok((await page.locator('a[href$="0a102"] [data-thumb]').last().boundingBox()).height > 100, 'imagem maior onde o cliente decide')
      ok(await next.getByLabel('Stories da semana').getByText(/\d+ de \d+/).count() > 0, 'stories da semana por marca')
      await page.getByRole('button', { name: /^Publicado/ }).click()
      const cover = page.locator('a[href$="0a103"] [data-thumb] img').first()
      await cover.evaluate((i) => i.decode())
      ok((await cover.getAttribute('src')).includes('/api/capa.php?id=17900000000001'), 'post no ar sem arquivo no Drive usa a capa do Instagram')
      ok(await page.getByRole('link', { name: 'Resultados' }).count() === 0, 'sem a chave ligada, não existe a aba Resultados')
      await page.goto(`${base}/avisos`)
      ok((await page.locator('a[href$="0a102"] [data-thumb]').first().boundingBox()).height > 100, 'imagem maior nos Avisos')
      await page.goto(`${base}/post/0000000000000000000000000000a102`)
      const bar = page.getByRole('list', { name: 'Etapas do post' })
      ok(await bar.locator('[aria-current="step"]').innerText() === 'Aprovar', 'a página do post mostra a etapa')
      await whole(page, '390 post')
      await shot(page, '390-post-etapas')
    }
    await ctx.close()
  }

  console.log('Resultados')
  const adm = await login(browser, '/a/MockAdminTokenBruno0000000000000', 390, 844)
  await adm.page.goto(`${base}/admin/clientes`)
  const sw = adm.page.getByRole('checkbox', { name: 'Mostrar os números do Instagram de Teste ao cliente' })
  await sw.waitFor()
  ok(!(await sw.isChecked()), 'começa desligado para todos')
  await sw.click()
  await adm.page.waitForTimeout(300)
  await shot(adm.page, '390-admin-clientes')
  await adm.page.reload()
  await sw.waitFor()
  ok(await sw.isChecked(), 'ligado por marca, fica guardado')
  for (const [w, h] of [[320, 640], [390, 844], [1440, 900]]) {
    const { ctx, page } = await client(w, h)
    await page.getByRole('link', { name: 'Resultados' }).click()
    await page.locator('[data-marca] [data-melhor]').first().waitFor()
    await whole(page, `${w} Resultados`)
    ok(await page.locator('[data-marca]').count() === 1 && await page.locator('[data-melhor]').count() === 3, `${w}: só a marca ligada, com os 3 melhores posts`)
    await shot(page, `${w}-resultados`, true)
    if (w === 390) {
      await page.getByRole('button', { name: 'Mês passado' }).click()
      await page.getByText('De 01/11 a 30/11').waitFor()
      ok(true, 'troca o período')
      await page.route('**/resultados.php*', (r) => r.fulfill({ json: { periodo: { tipo: '30', de: '2026-11-08', ate: '2026-12-07' }, marcas: [{ brand: '0000000000000000000000000000d101', atualizadoEm: null,
        totais: { posts: 2, views: null, interacoes: 40, seguidores: 900, seguidoresDelta: null }, anterior: null, melhores: [{ id: '17900000000001', title: 'Teste', publicado: '2026-12-01T10:00:00-03:00', link: null, capa: false, views: null, interacoes: 25 }] }] } }))
      await page.getByRole('button', { name: '30 dias' }).click()
      await page.getByText('25 interações').waitFor()
      ok(await page.getByText('—', { exact: true }).count() === 1 && await page.getByText('undefined').count() === 0, 'número que o Instagram não deu vira "—", nunca 0')
    }
    await ctx.close()
  }
  await sw.click()
  await adm.ctx.close()
} catch (e) {
  fails++
  console.error(e)
} finally {
  await browser?.close()
  await server?.close?.()
}
console.log(fails ? `\n✗ ${fails} falha(s).` : '\n✓ Painel do cliente (6.9.5): tudo passou.')
process.exit(fails ? 1 : 0)
