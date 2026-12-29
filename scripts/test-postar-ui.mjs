// npm run test:postar-ui: Hoje → Postar (Story and Reel), on a phone, against its own mock server.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', 'postar')
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
mkdirSync(OUT, { recursive: true })
let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const video = (name, bytes) => ({ name, mimeType: 'video/mp4', buffer: Buffer.alloc(bytes, 7) })
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

let server
let browser
try {
  server = await startAdminTestServer()
  browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const open = async (width) => {
    const ctx = await browser.newContext({ viewport: { width, height: 780 }, deviceScaleFactor: width < 1024 ? 2 : 1, isMobile: width < 1024, hasTouch: width < 1024, locale: 'pt-BR', timezoneId: 'America/Sao_Paulo' })
    const page = await ctx.newPage()
    page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
    await page.goto(`${server.base}/a/MockAdminTokenBruno0000000000000`)
    for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
    await page.waitForURL('**/admin')
    await page.goto(`${server.base}/admin`)
    await page.getByRole('link', { name: 'Postar', exact: true }).click()
    await page.locator('[data-envio]').first().waitFor()
    return { ctx, page }
  }
  const fits = (page) => page.evaluate(() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1
    && [...document.querySelectorAll('button')].every((b) => !b.offsetParent || b.scrollWidth <= b.clientWidth + 1))
  const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: true }) }

  console.log('Celular 360')
  const { ctx, page } = await open(360)
  const files = page.locator('[data-n="arquivos"]')
  const go = page.getByRole('button', { name: /^(Postar|Agendar) (story|\d+ stories)$/ })
  ok(await go.isDisabled(), 'sem marca e arquivo: botão parado')
  ok(await page.locator('[data-estado="falhou"]').getByText('não conseguiu processar').isVisible() && await page.locator('[data-estado="no_ar"]').getByRole('link', { name: 'Ver no Instagram' }).isVisible(), 'enviados: no ar com link, falha com motivo')
  ok(await fits(page), 'cabe na tela')
  await page.getByRole('group', { name: 'Marca' }).getByRole('button', { name: 'Teste', exact: true }).click()
  await files.setInputFiles([{ name: 'texto.png', mimeType: 'image/png', buffer: Buffer.from('nao e foto') }])
  await page.locator('[data-arquivo="texto.png"]').getByText('não abriu a foto').waitFor()
  ok(await go.isDisabled(), 'arquivo ruim: mostra o motivo e não deixa enviar')
  await page.locator('[data-arquivo="texto.png"]').getByRole('button', { name: 'Tirar' }).click()
  await files.setInputFiles([video('a.mp4', 2.5 * 1048576), video('b.mp4', 40000), { name: 'c.png', mimeType: 'image/png', buffer: PNG }])
  await page.locator('[data-arquivo="c.png"]').waitFor()
  await page.locator('[data-arquivo="b.mp4"]').getByRole('button', { name: 'Subir' }).click()
  ok((await page.locator('[data-arquivo]').evaluateAll((l) => l.map((x) => x.dataset.arquivo))).join() === 'b.mp4,a.mp4,c.png', 'Subir muda a ordem')
  await page.getByLabel('O que é a.mp4').fill('salmão')
  await page.getByLabel('O que é b.mp4').fill('cardápio')
  await shot(page, '360-escolhidos')
  const calls = []
  let cut = 1
  await ctx.route('**/api/postar.php?op=parte**', (r) => (calls.push('parte'), cut-- > 0 ? r.abort() : r.continue()))
  ctx.on('request', (r) => { if (r.url().includes('op=inicio')) calls.push(r.postDataJSON()) })
  await page.getByRole('button', { name: 'Postar 3 stories' }).click()
  await page.getByText('Sem sinal. Continua sozinho').waitFor()
  ok(true, 'sinal caiu: avisa e espera')
  await page.locator('[data-n="msg"]', { hasText: 'Vai ao ar em cerca de 2 minutos' }).waitFor({ timeout: 20000 })
  const starts = calls.filter((x) => x !== 'parte')
  ok(starts.map((x) => x.titulo).join() === 'cardápio,salmão,' && starts.every((x) => x.quando === null), 'enviou os 3 na ordem, para agora', JSON.stringify(starts))
  ok(calls.filter((x) => x === 'parte').length === 6, '2,5 MB em 3 partes, cada menor em 1, e a que caiu repetida', String(calls.length))
  ok(await page.locator('[data-estado="preparando"]').count() === 3 && !(await page.locator('[data-arquivo]').count()), 'aparecem em Enviados: Saindo')
  await shot(page, '360-enviados')

  await files.setInputFiles([video('d.mp4', 5000), video('e.mp4', 5000)])
  await page.locator('[data-arquivo="e.mp4"]').waitFor()
  await page.getByRole('button', { name: 'Escolher horário' }).click()
  await page.getByLabel('Horário', { exact: true }).fill('2027-01-05T10:59')
  calls.length = 0
  await page.getByRole('button', { name: 'Agendar 2 stories' }).click()
  await page.locator('[data-n="msg"]', { hasText: 'Agendado.' }).waitFor()
  ok(calls.filter((x) => x !== 'parte').map((x) => x.quando).join() === '2027-01-05T10:59,2027-01-05T11:00', 'agendados: um por minuto a partir da hora escolhida')
  const card = page.locator('[data-estado="agendado"]').last()
  await card.getByRole('button', { name: 'Mudar horário' }).click()
  await card.getByLabel('Novo horário').fill('2027-01-06T09:00')
  await card.getByRole('button', { name: 'Salvar horário' }).click()
  await page.getByText('06/01 às 09:00').waitFor()
  ok(true, 'mudar horário')
  await page.locator('[data-estado="agendado"]').first().getByRole('button', { name: 'Cancelar' }).click()
  ok(await page.locator('[data-estado="agendado"]').count() === 2, 'cancelar pede confirmação')
  await page.getByRole('button', { name: 'Confirmar cancelamento' }).click()
  await page.waitForFunction(() => document.querySelectorAll('[data-estado="agendado"]').length === 1)
  ok(await fits(page), 'cabe na tela com tudo aberto')

  await files.setInputFiles([video('f1.mp4', 5000), video('f2.mp4', 5000), video('f3.mp4', 5000)])
  await page.locator('[data-arquivo="f3.mp4"]').waitFor()
  await page.getByLabel('Horário', { exact: true }).fill('2027-01-05T15:00')
  calls.length = 0
  let fins = 0
  const falha = (r) => (++fins === 2 ? r.fulfill({ status: 422, json: { error: 'entrada_invalida', message: 'Falhou de teste.' } }) : r.continue())
  await ctx.route('**/api/postar.php?op=fim', falha)
  await page.getByRole('button', { name: 'Agendar 3 stories' }).click()
  await page.locator('[data-n="msg"]', { hasText: '1 de 3 enviados' }).waitFor()
  await page.getByRole('button', { name: 'Agendar 2 stories' }).click()
  await page.locator('[data-n="msg"]', { hasText: 'Agendado.' }).waitFor()
  await ctx.unroute('**/api/postar.php?op=fim', falha)
  ok(calls.filter((x) => x !== 'parte').map((x) => x.quando.slice(11)).join() === '15:00,15:01,15:01,15:02', 'parou no meio: ao tentar de novo cada um fica no seu minuto', JSON.stringify(calls))

  console.log('Reel')
  await files.setInputFiles([video('fica.mp4', 5000)])
  await page.locator('[data-arquivo="fica.mp4"]').waitFor()
  const kinds = page.getByRole('group', { name: 'O que postar' })
  await kinds.getByRole('button', { name: 'Reel' }).click()
  ok(await page.locator('[data-arquivo]').count() === 0 && !(await page.getByLabel('Legenda (opcional)').count()), 'Reel começa vazio')
  const goReel = page.getByRole('button', { name: /^(Postar|Agendar) Reel$/ })
  await files.setInputFiles([{ name: 'foto.png', mimeType: 'image/png', buffer: PNG }])
  await page.getByText('Um Reel precisa de um vídeo.').waitFor()
  ok(await goReel.isDisabled(), 'foto não vira Reel')
  await page.locator('[data-arquivo="foto.png"]').getByRole('button', { name: 'Tirar' }).click()
  await files.setInputFiles([video('reel.mp4', 1.5 * 1048576)])
  const legenda = page.getByLabel('Legenda (opcional)')
  await legenda.fill('a'.repeat(2201))
  ok(await goReel.isDisabled() && (await page.locator('[data-n="conta"]').innerText()).startsWith('2201 de 2200'), 'legenda longa demais: conta e não deixa enviar')
  await legenda.fill('Massa fresca todo dia 🍝 #massa #teste')
  ok((await page.locator('[data-n="conta"]').innerText()) === '37 de 2200 letras · 2 de 30 hashtags', 'conta letras e hashtags', await page.locator('[data-n="conta"]').innerText())
  await page.locator('[data-n="capa"]').setInputFiles([{ name: 'capa.png', mimeType: 'image/png', buffer: PNG }])
  await page.getByAltText('Capa escolhida').waitFor()
  ok(await page.getByRole('button', { name: 'Escolher o vídeo' }).count() === 0 && await fits(page), 'um vídeo só; cabe na tela')
  await shot(page, '360-reel')
  await page.getByRole('group', { name: 'Quando' }).getByRole('button', { name: 'Agora' }).click()
  calls.length = 0
  let capas = 0
  ctx.on('request', (r) => { if (r.url().includes('capa=1')) capas++ })
  await goReel.click()
  await page.locator('[data-n="msg"]', { hasText: 'Vai ao ar em cerca de 2 minutos' }).waitFor({ timeout: 20000 })
  const st = calls.find((x) => x !== 'parte')
  ok(st.formato === 'reel' && st.legenda === 'Massa fresca todo dia 🍝 #massa #teste' && st.capa > 100 && capas === 1, 'manda formato, legenda e a capa em JPG', JSON.stringify(st))
  ok(await page.locator('[data-envio]').getByText(/^Reel · /).count() === 1, 'em Enviados aparece como Reel')
  await kinds.getByRole('button', { name: 'Story' }).click()
  ok(await page.locator('[data-arquivo="fica.mp4"]').isVisible(), 'voltar para Story: o que estava escolhido continua lá')
  await ctx.close()

  for (const w of [320, 1440]) {
    const p = await open(w)
    ok(await fits(p.page), `${w} px: cabe na tela`)
    await shot(p.page, `${w}`)
    await p.ctx.close()
  }
} catch (e) {
  fails++
  console.error(e)
} finally {
  try { await browser?.close() } finally { await server?.close() }
}
console.log(fails ? `\n✗ ${fails} falha(s)` : '\n✓ tudo certo')
process.exit(fails ? 1 : 0)
