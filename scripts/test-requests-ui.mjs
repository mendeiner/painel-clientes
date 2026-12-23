// npm run test:requests-ui → step 2.4 in a real browser, against the MOCK API (fake Teste data, no Notion).
// Starts `vite --mode mock` on port 5198, drives the installed Chrome (playwright-core) with the clock fixed on the mock's
// day (2026-12-08 10:05, São Paulo), checks "Aguardando confirmação", "Pedir remarcação" and "Sugerir gravação", and
// saves screenshots into docs/screens/2.4/ (gitignored).
import { spawn, execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { MOCK_LINK_TOKEN, MOCK_LINK_TOKEN_CAFE, MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '2.4')
const PORT = 5194
const BASE = `http://localhost:${PORT}/painel`
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => { try { execSync(`if exist "${p}" (exit 0) else (exit 1)`, { shell: 'cmd.exe' }); return true } catch { return false } })
const id = (s) => s.padStart(32, '0')
const LOJA = id('d103')
const NOW = new Date('2026-12-08T10:05:00-03:00') // MOCK_TODAY, as in the mock API

mkdirSync(OUT, { recursive: true })
const vite = spawn('npx', ['vite', '--mode', 'mock', '--port', String(PORT), '--strictPort', '--bypass-lock'], { shell: true, stdio: 'ignore' })
const stop = () => { try { execSync(`taskkill /pid ${vite.pid} /T /F`, { stdio: 'ignore' }) } catch { /* gone */ } }

let fails = 0
const ok = (cond, name) => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}`) }
let page
async function shot(name, p = page) {
  await p.evaluate(() => document.fonts.ready)
  await p.waitForTimeout(300)
  await p.screenshot({ path: join(OUT, `${name}.png`), fullPage: true })
}
const posts = [] // [endpoint, body] of every POST to requests.php / reschedule.php
const pending = () => page.getByRole('region', { name: /Aguardando confirmação/ })
const noOverflow = (p) => p.evaluate(() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1)

async function login(ctx, token) {
  const p = await ctx.newPage()
  p.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  p.on('request', (r) => {
    const m = /api\/(requests|reschedule)\.php/.exec(r.url())
    if (m && r.method() === 'POST') posts.push([m[1], r.postDataJSON()])
  })
  await p.goto(`${BASE}/c/${token}`)
  for (const d of MOCK_PIN) await p.getByRole('button', { name: d, exact: true }).click()
  await p.waitForURL('**/semana')
  return p
}
async function newContext(browser, opts = {}, now = NOW) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR', ...opts })
  await ctx.clock.setFixedTime(now)
  return ctx
}

try {
  for (let i = 0; i < 180; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) break } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const ctx = await newContext(browser)
  page = await login(ctx, MOCK_LINK_TOKEN)

  console.log('Andamento: aguardando confirmação (Teste: 3 marcas)')
  await pending().waitFor()
  const rows = pending().getByRole('listitem')
  ok(await pending().getByRole('heading').innerText() === 'AGUARDANDO CONFIRMAÇÃO · 2'
    || (await pending().getByRole('heading').innerText()).toLowerCase() === 'aguardando confirmação · 2', 'título "Aguardando confirmação · 2"')
  const first = (await rows.nth(0).innerText()).toLowerCase() // labels are uppercase by CSS
  ok(first.includes('teste: estúdio') && first.includes('remarcação pedida') && first.includes('data marcada: quinta, 17 de dezembro · 09:00'),
    '1º: a remarcação pedida, com a data que continua valendo')
  ok(await rows.nth(0).getByRole('link').getAttribute('href') === `/painel/gravacao/${id('c103')}`, '…que abre a gravação')
  ok((await rows.nth(1).innerText()).includes('Pedido de gravação · sex 18/12 (tarde) ou seg 21/12')
    && (await rows.nth(1).innerText()).includes('Ainda sem data') && await rows.nth(1).getByRole('link').count() === 0, '2º: o pedido novo, sem data e sem link')
  ok(await page.getByText('Pedido de gravação · qua 16/12').count() === 0, 'o pedido da Teste B não aparece')
  ok(await pending().locator('.border-signal, .text-signal, .bg-signal').count() === 0, 'sem vermelho (espera o Bruno, não o cliente)')
  ok(await page.getByRole('link', { name: 'Sugerir uma gravação' }).count() === 0, 'sem "Sugerir uma gravação" no Andamento (removido, Bruno 2026-12-21)')
  await shot('android-01-semana-pendentes')
  await page.getByRole('group', { name: 'Filtrar por marca' }).getByRole('button', { name: 'Teste Loja' }).click()
  ok(await pending().count() === 0, 'filtro "Teste Loja": nenhum pedido dela → o quadro some')
  await page.getByRole('group', { name: 'Filtrar por marca' }).getByRole('button', { name: 'Todas' }).click()
  // 4.1: the week view became Andamento; the recording sits in "Próximas gravações" (next 14 days)
  const estudio = page.locator('a[href$="c103"]')
  await estudio.first().waitFor()
  ok((await estudio.first().innerText()).toLowerCase().includes('remarcação pedida'), 'em Próximas gravações: "Remarcação pedida" (a data não mudou)')

  console.log('Gravação com remarcação pedida')
  await estudio.first().click()
  await page.waitForURL('**/gravacao/' + id('c103'))
  await page.getByRole('heading', { name: 'Teste: estúdio' }).waitFor()
  ok(await page.getByText('Aguardando confirmação', { exact: true }).count() === 1, 'quadro "Aguardando confirmação"')
  ok(await page.getByRole('button', { name: 'Pedir remarcação' }).count() === 0, 'sem botão "Pedir remarcação" (já pedido)')
  await shot('android-02-remarcacao-pedida')

  console.log('Pedir remarcação')
  await page.goto(`${BASE}/gravacao/${id('c101')}`)
  await page.getByRole('heading', { name: 'Teste: gravação da semana' }).waitFor()
  ok(await page.getByText('Precisa mudar a data?').count() === 1, 'gravação confirmada que ainda não começou: "Precisa mudar a data?"')
  await page.getByRole('button', { name: 'Pedir remarcação' }).click()
  const form = page.getByRole('form', { name: 'Pedir remarcação' })
  await form.waitFor()
  ok(await page.evaluate(() => document.activeElement?.id) === 'remarcar-text', 'o cursor já vai para o motivo')
  const n0 = posts.length
  await form.getByRole('button', { name: 'Enviar pedido' }).click()
  ok(await form.getByText('Conte o motivo para o Bruno.').count() === 1, 'sem motivo → "Conte o motivo para o Bruno."')
  await page.locator('#remarcar-text').fill('Vou viajar nesse dia.')
  await form.getByRole('button', { name: 'Enviar pedido' }).click()
  ok(await form.getByText('Escolha pelo menos uma data.').count() === 1, 'sem data → "Escolha pelo menos uma data."')
  ok(posts.length === n0, 'nada foi enviado com o formulário incompleto')
  const d0 = page.locator('#remarcar-dates-0')
  ok(await d0.getAttribute('min') === '2026-12-08' && await d0.getAttribute('max') === '2027-12-09', 'calendário do celular: de hoje (08/12) a 366 dias')
  await d0.fill('2026-12-14')
  ok(await form.getByText('Segunda, 14 de dezembro').count() === 1, 'mostra o dia da semana da data escolhida')
  await form.getByRole('group', { name: 'Horário' }).getByRole('button', { name: 'Tarde' }).click()
  await form.getByRole('button', { name: '+ Outra data' }).click()
  await page.locator('#remarcar-dates-1').fill('2026-12-15')
  await form.getByRole('button', { name: '+ Outra data' }).click()
  ok(await form.getByRole('button', { name: '+ Outra data' }).count() === 0, '3 opções no máximo ("+ Outra data" some)')
  await page.locator('#remarcar-dates-2').fill('2026-12-14')
  await form.getByRole('group', { name: 'Horário da 3ª opção' }).getByRole('button', { name: 'Tarde' }).click()
  ok(await noOverflow(page), 'nada sai da tela (390 px)')
  await shot('android-03-remarcar-form')
  await form.getByRole('button', { name: 'Enviar pedido' }).click()
  await page.getByText('Pedido de remarcação enviado ao Bruno. A data só muda quando ele confirmar.').waitFor()
  const [ep, body] = posts[posts.length - 1]
  ok(ep === 'reschedule' && body.id === id('c101') && body.reason === 'Vou viajar nesse dia.'
    && JSON.stringify(body.options) === JSON.stringify([{ date: '2026-12-14', period: 'tarde' }, { date: '2026-12-15', period: null }]),
  'POST reschedule.php: id, motivo e as datas (a repetida vai 1 vez)')
  ok(await page.getByText('Aguardando confirmação', { exact: true }).count() === 1 && await page.getByText('Remarcação pedida').count() >= 1,
    'depois: "Aguardando confirmação" + chip "Remarcação pedida"')
  ok(await page.getByText('Quarta, 9 de dezembro · 14:00–17:00').count() === 1, 'a data mostrada continua a mesma')
  ok(await page.getByRole('button', { name: 'Pedir remarcação' }).count() === 0, 'o botão some')
  await shot('android-04-remarcacao-enviada')

  console.log('Sugerir gravação')
  await page.goto(`${BASE}/semana`)
  await pending().waitFor()
  ok(await pending().getByRole('listitem').count() === 3 && (await pending().getByRole('listitem').first().innerText()).includes('Teste: gravação da semana'),
    'a semana já mostra a remarcação nova (a mais próxima primeiro)')
  // The "Quer gravar algo?" card was removed (Bruno 2026-12-21); the form still opens at its address.
  ok(await page.getByRole('link', { name: 'Sugerir uma gravação' }).count() === 0, 'sem o cartão "Quer gravar algo?" (Bruno 2026-12-21)')
  await page.goto(`${BASE}/gravacao/nova`)
  await page.getByRole('heading', { name: 'Sugerir gravação' }).waitFor()
  const novo = page.getByRole('form', { name: 'Seu pedido' })
  const marcas = novo.getByRole('group', { name: 'Para qual marca?' })
  ok(await marcas.getByRole('button').count() === 3 && await marcas.getByRole('button', { name: 'Teste', exact: true }).getAttribute('aria-pressed') === 'true',
    '3 marcas para escolher; a 1ª já marcada')
  await marcas.getByRole('button', { name: 'Teste Loja' }).click()
  const n1 = posts.length
  await novo.getByRole('button', { name: 'Enviar pedido' }).click()
  ok(await novo.getByText('Conte o que você quer gravar.').count() === 1, 'sem texto → "Conte o que você quer gravar."')
  await page.locator('#pedido-text').fill('Vitrine de Natal sendo montada')
  await page.locator('#pedido-dates-0').fill('2026-12-07')
  await novo.getByRole('button', { name: 'Enviar pedido' }).click()
  ok(await novo.getByText('Escolha datas de hoje até daqui a 1 ano.').count() === 1, 'data de ontem → recusada no app')
  ok(posts.length === n1, 'nada foi enviado')
  await page.locator('#pedido-dates-0').fill('2026-12-16')
  await novo.getByRole('group', { name: 'Horário' }).getByRole('button', { name: 'Manhã' }).click()
  await shot('android-05-sugerir-form')

  console.log('Erros do servidor')
  await page.route('**/api/requests.php', (r) => (r.request().method() === 'POST'
    ? r.fulfill({ status: 422, contentType: 'application/json', body: JSON.stringify({ error: 'entrada_invalida', message: 'x', field: 'date' }) })
    : r.fallback()))
  await novo.getByRole('button', { name: 'Enviar pedido' }).click()
  await novo.getByText('Confira as datas: de hoje até daqui a 1 ano, no máximo 3.').waitFor({ timeout: 5000 }).catch(() => {})
  ok(await novo.getByText('Confira as datas: de hoje até daqui a 1 ano, no máximo 3.').count() === 1, '422 field date → aviso nas datas')
  await page.unroute('**/api/requests.php')
  await page.route('**/api/requests.php', (r) => (r.request().method() === 'POST'
    ? r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: 'limite_acoes', message: 'x', retryAfter: 1800 }) })
    : r.fallback()))
  await novo.getByRole('button', { name: 'Enviar pedido' }).click()
  ok(await novo.getByRole('alert').innerText() === 'Muitas ações em pouco tempo. Tente de novo daqui a pouco.', '429 → "Muitas ações em pouco tempo…"')
  await page.unroute('**/api/requests.php')

  await novo.getByRole('button', { name: 'Enviar pedido' }).click()
  await page.getByRole('heading', { name: 'Pedido enviado' }).waitFor()
  const last = posts[posts.length - 1]
  ok(last[0] === 'requests' && last[1].brand === LOJA && last[1].note === 'Vitrine de Natal sendo montada'
    && JSON.stringify(last[1].options) === JSON.stringify([{ date: '2026-12-16', period: 'manha' }]), 'POST requests.php: marca Teste Loja, texto, 1 data de manhã')
  const reqKeys = posts.filter(([e]) => e === 'requests').slice(-3).map(([, b]) => b.key)
  ok(reqKeys.length === 3 && /^[0-9a-f]{32}$/.test(reqKeys[0]) && reqKeys.every((k) => k === reqKeys[0]),
    '2.6: as 3 tentativas do mesmo pedido (422, 429, enviado) levam a MESMA chave')
  ok(!('key' in (posts.filter(([e]) => e === 'reschedule').pop()?.[1] ?? {})), '2.6: remarcação não manda chave (já recusa repetição: "já pedido")')
  ok(await page.getByText('Pedido enviado! O Bruno vai confirmar a data com você.').count() === 1, 'mensagem do servidor')
  ok(await page.getByText('Pedido de gravação · qua 16/12 (manhã)').count() === 1 && await page.getByText(/Teste Loja\s*·\s*Aguardando/).count() === 1, 'o pedido: título com a data, marca Teste Loja')
  await shot('android-06-sugerir-enviado')
  await page.getByRole('link', { name: 'Voltar para a semana' }).click()
  await page.waitForURL('**/semana')
  await pending().waitFor()
  const textos = await pending().getByRole('listitem').allInnerTexts()
  ok(textos.length === 4 && textos[2].includes('Pedido de gravação · qua 16/12 (manhã)') && textos[3].includes('sex 18/12'),
    'a semana mostra o pedido novo: depois dos que têm data, o mais novo primeiro')
  ok(await page.getByText('Pedido de gravação · qua 16/12 (manhã)').locator('xpath=ancestor::li').getByText(/Teste Loja/).count() === 1, 'com a marca (conta com várias)')

  console.log('Gravação que já começou')
  const ctx2 = await newContext(browser, {}, new Date('2026-12-11T23:00:00-03:00'))
  const late = await login(ctx2, MOCK_LINK_TOKEN)
  await late.goto(`${BASE}/gravacao/${id('c102')}`)
  await late.getByRole('heading', { name: 'Teste: virada' }).waitFor()
  ok(await late.getByRole('button', { name: 'Pedir remarcação' }).count() === 0, 'em andamento (11/12 22h–01h, agora 23h) → sem "Pedir remarcação"')
  await late.goto(`${BASE}/gravacao/${id('c201')}`)
  await late.getByRole('heading', { name: 'Gravação na loja' }).waitFor()
  ok(await late.getByRole('button', { name: 'Pedir remarcação' }).count() === 1, 'dia inteiro 15–16/12 → ainda pode pedir')
  await ctx2.close()

  console.log('Uma marca só (Teste Café), 320 px')
  const ctx3 = await newContext(browser, { viewport: { width: 320, height: 640 } })
  page = await login(ctx3, MOCK_LINK_TOKEN_CAFE)
  await page.waitForURL('**/semana')
  await page.waitForLoadState('networkidle')
  ok(await pending().count() === 0, 'nenhum pedido → nada de "Aguardando confirmação"')
  await page.goto(`${BASE}/gravacao/nova`)
  await page.getByRole('heading', { name: 'Sugerir gravação' }).waitFor()
  ok(await page.getByRole('group', { name: 'Para qual marca?' }).count() === 0, 'sem escolha de marca')
  await page.locator('#pedido-text').fill('Cardápio novo')
  await page.locator('#pedido-dates-0').fill('2026-12-20')
  ok(await noOverflow(page), 'nada sai da tela (320 px)')
  ok(await page.evaluate(() => [...document.querySelectorAll('form button')].every((b) => b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().height <= 49)),
    'nenhum botão com o texto cortado ou em 2 linhas (320 px)')
  await shot('android-07-uma-marca-320')
  await page.getByRole('button', { name: 'Enviar pedido' }).click()
  await page.getByRole('heading', { name: 'Pedido enviado' }).waitFor()
  const cafe = posts[posts.length - 1][1]
  ok(!('brand' in cafe) && cafe.note === 'Cardápio novo' && JSON.stringify(cafe.options) === JSON.stringify([{ date: '2026-12-20', period: null }]),
    'POST sem brand (vai para o próprio login), "qualquer horário" = period null')
  ok(await page.getByText(/·\s*Aguardando confirmação/).count() === 0, 'uma marca só → o pedido não mostra marca')
  await browser.close()
} catch (e) {
  fails++
  console.error('✗', e.message.split('\n')[0])
  if (page) await page.screenshot({ path: join(OUT, '_falha.png') }).catch(() => {})
} finally {
  stop()
}
console.log(fails ? `\n✗ ${fails} falha(s)` : `\n✓ Pedidos de gravação ok (screenshots em ${OUT})`)
process.exit(fails ? 1 : 0)
