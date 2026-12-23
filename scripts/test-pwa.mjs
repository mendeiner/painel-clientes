// npm run test:pwa → step 1.8 checks on the BUILT app (vite build + vite preview --mode mock, fake Teste data):
//   manifest (no start_url, scope, icons, maskable), Chrome's own installability check (the one Lighthouse used),
//   service worker, offline (server stopped) → last data + "Sem conexão" banner, logout empties the saved data,
//   install help on iPhone / Android, installed app (standalone) skips it. Screenshots → docs/screens/<step>.
import { createRequire } from 'node:module'
import { spawn, execSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const STEP = process.argv[2] || '1.8'
const OUT = join(ROOT, 'docs', 'screens', STEP)
mkdirSync(OUT, { recursive: true })
const PORT = 5196
const BASE = `http://localhost:${PORT}/painel`
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36',
}

let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }

let server = null
function startServer() {
  server = spawn('npx', ['vite', 'preview', '--mode', 'mock', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: ROOT, shell: true, stdio: 'ignore' })
}
function stopServer() {
  if (!server) return
  try { execSync(`taskkill /pid ${server.pid} /T /F`, { stdio: 'ignore' }) } catch { /* gone */ }
  server = null
}
async function waitServer(up = true) {
  for (let i = 0; i < 60; i++) {
    const alive = await fetch(`${BASE}/`).then((r) => r.ok, () => false)
    if (alive === up) return
    await new Promise((r) => setTimeout(r, 500))
  }
  throw new Error(`servidor não ${up ? 'subiu' : 'parou'}`)
}

const shot = async (page, name) => { await page.waitForTimeout(400); await page.screenshot({ path: join(OUT, name) }) }
const typePin = async (page) => { for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click() }
const phone = (browser, dev, extra = {}) => browser.newContext({
  viewport: dev === 'iphone' ? { width: 390, height: 844 } : { width: 412, height: 915 },
  deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR', userAgent: UA[dev], ...extra,
})

console.log('Build…')
execSync('npx vite build', { cwd: ROOT, stdio: 'ignore' })

console.log('1. Manifesto e ícones')
const man = JSON.parse(readFileSync(join(ROOT, 'dist', 'manifest.webmanifest'), 'utf8'))
ok(man.start_url === './', 'manifesto genérico: start_url "./" (o Chrome exige um start_url)')
ok(man.name === 'brunoedita · painel' && man.scope === '/painel/' && man.display === 'standalone', 'nome, scope /painel/, standalone')
ok(man.theme_color === '#01224D' && man.background_color === '#01224D', 'cores da marca')
ok(['192x192', '512x512'].every((s) => man.icons.some((i) => i.sizes === s && i.purpose === 'any')) && man.icons.some((i) => i.purpose === 'maskable'), 'ícones 192, 512 e maskable')
const html = readFileSync(join(ROOT, 'dist', 'index.html'), 'utf8')
ok(/rel="apple-touch-icon" href="\/painel\/icons\/apple-touch-icon.png"/.test(html) && /rel="manifest" href="\/painel\/manifest.webmanifest"/.test(html), 'index.html liga manifest + apple-touch-icon')

startServer()
const browser = await chromium.launch({ executablePath: CHROME, headless: true })
try {
  await waitServer()

  console.log('2. Instalável (verificação do próprio Chrome) + service worker')
  // a normal (non-incognito) profile: Chrome never calls an incognito window installable
  const ctx = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), 'painel-pwa-')), {
    executablePath: CHROME, headless: true, viewport: { width: 412, height: 915 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    locale: 'pt-BR', userAgent: UA.android,
  })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => ok(false, 'erro na página', e.message))
  await page.goto(`${BASE}/c/${MOCK_LINK_TOKEN}`)
  await page.getByText('Digite seu PIN').waitFor()
  await typePin(page)
  await page.waitForURL('**/semana')
  await page.getByText('Seus posts', { exact: true }).waitFor()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload() // now the service worker controls the page
  await page.getByText('Seus posts', { exact: true }).waitFor()
  ok(await page.evaluate(() => Boolean(navigator.serviceWorker.controller)), 'service worker ativo e controlando a página')
  const cdp = await ctx.newCDPSession(page)
  const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors')
  ok(installabilityErrors.length === 0, 'Chrome: app instalável (0 erros de instalabilidade)', JSON.stringify(installabilityErrors))
  const am = await cdp.send('Page.getAppManifest')
  ok(am.url.endsWith(`/painel/api/manifest.php?t=${MOCK_LINK_TOKEN}`) && am.errors.length === 0, 'Chrome usa o manifesto DO CLIENTE, sem erros', `${am.url} ${JSON.stringify(am.errors)}`)
  const ids = await cdp.send('Page.getAppId') // recommendedId = the resolved start_url path
  ok(ids.recommendedId === `/painel/c/${MOCK_LINK_TOKEN}` && am.parsed?.scope === `${BASE}/` && ids.appId === `${BASE}/`,
    'start_url = o link do próprio cliente (R1), scope /painel/, um só app id', JSON.stringify({ ...ids, scope: am.parsed?.scope }))
  await page.getByRole('link', { name: 'Mês', exact: true }).click()
  await page.getByRole('heading', { name: 'Dezembro', exact: true }).waitFor()
  await page.goto(`${BASE}/gravacao/0000000000000000000000000000c101`)
  await page.getByRole('heading', { name: 'Teste: gravação da semana' }).waitFor()
  await page.getByRole('link', { name: 'Sugestões' }).click()
  await page.getByText('Bastidores da costura em câmera lenta').waitFor()
  await page.goto(`${BASE}/semana`)
  await page.getByText('Seus posts', { exact: true }).waitFor()
  ok(!(await page.getByText('Sem conexão').count()), 'com internet: sem faixa de "Sem conexão"')

  console.log('3. Sem conexão (servidor desligado)')
  stopServer()
  await waitServer(false)
  await page.reload()
  await page.getByText('Seus posts', { exact: true }).waitFor()
  await page.getByText(/Sem conexão · dados de hoje, \d\d:\d\d/).waitFor()
  ok(true, 'reabrir sem internet → semana salva + "Sem conexão · dados de hoje, HH:MM"')
  ok(await page.getByText('Teste: para aprovar').count() > 0, 'os itens da semana aparecem offline')
  const pend = page.getByRole('region', { name: /Aguardando confirmação/ })
  await pend.waitFor({ timeout: 5000 }).catch(() => {})
  ok(await pend.getByText('Teste: estúdio').count() === 1, '"Aguardando confirmação" (pedidos de gravação, 2.4) também aparece offline')
  await shot(page, 'android-20-offline-semana.png')
  await page.getByRole('link', { name: 'Mês', exact: true }).click()
  await page.getByRole('heading', { name: 'Dezembro', exact: true }).waitFor()
  ok(true, 'mês já visto abre offline')
  await page.goto(`${BASE}/gravacao/0000000000000000000000000000c101`)
  await page.getByRole('heading', { name: 'Teste: gravação da semana' }).waitFor()
  ok(true, 'detalhe já visto abre offline (link direto, app shell do cache)')
  await shot(page, 'android-21-offline-detalhe.png')
  await page.getByRole('link', { name: 'Sugestões' }).click()
  await page.getByText('Bastidores da costura em câmera lenta').waitFor()
  ok(await page.getByText(/Sem conexão · dados de hoje/).count() === 1, '"Minhas sugestões" já vista abre offline, com a faixa (2.3)')
  await page.goto(`${BASE}/post/0000000000000000000000000000a102`)
  await page.getByText(/Não deu para abrir|Não encontrado/).waitFor()
  ok(true, 'detalhe NUNCA visto, offline → mensagem de erro (não fica carregando)')
  startServer()
  await waitServer()
  await page.goto(`${BASE}/semana`)
  await page.getByText('Seus posts', { exact: true }).waitFor()
  await page.waitForTimeout(300)
  ok(!(await page.getByText('Sem conexão').count()), 'internet de volta → a faixa some')

  console.log('4. Sair apaga os dados salvos no celular')
  const before = await page.evaluate(async () => (await (await caches.open('painel-api')).keys()).length)
  await page.getByRole('link', { name: 'Conta' }).click()
  await page.getByRole('button', { name: 'Sair deste celular' }).click()
  await page.getByRole('heading', { name: 'Digite seu código' }).waitFor() // 1.13: "/" without a session = the code login
  const after = await page.evaluate(async () => (await caches.keys()).includes('painel-api') ? (await (await caches.open('painel-api')).keys()).length : 0)
  ok(before > 0 && after === 0, `respostas salvas: ${before} antes de sair → ${after} depois`)
  await ctx.close()

  console.log('5. Ajuda para instalar')
  for (const dev of ['iphone', 'android']) {
    const c = await phone(browser, dev)
    const p = await c.newPage()
    await p.goto(`${BASE}/c/${MOCK_LINK_TOKEN}`)
    await p.getByText('Digite seu PIN').waitFor()
    await typePin(p)
    await p.waitForURL('**/semana')
    await p.getByRole('link', { name: /Instale o painel no celular/ }).waitFor()
    await shot(p, `${dev}-22-dica-instalar.png`)
    await p.getByRole('link', { name: /Instale o painel no celular/ }).click()
    await p.waitForURL(`**/c/${MOCK_LINK_TOKEN}?instalar=1`)
    await p.getByText('Tenha o painel na tela inicial').waitFor()
    const want = dev === 'iphone' ? 'Adicionar à Tela de Início' : /Instalar app|Instalar/
    ok(await p.getByText(want).first().count() > 0, `${dev}: instruções na página do PRÓPRIO link (/c/<token>?instalar=1)`)
    await shot(p, `${dev}-23-instalar.png`)
    await p.getByRole('link', { name: 'Voltar ao painel' }).click()
    await p.waitForURL('**/semana')
    await p.getByRole('button', { name: 'Fechar dica' }).click()
    await p.reload()
    await p.getByText('Seus posts', { exact: true }).waitFor()
    ok(!(await p.getByText('Instale o painel no celular').count()), `${dev}: "×" esconde a dica (e continua escondida)`)
    await c.close()
  }

  console.log('6. App instalado (standalone)')
  const sc = await phone(browser, 'iphone')
  await sc.addInitScript(() => { Object.defineProperty(window.navigator, 'standalone', { get: () => true }) })
  const sp = await sc.newPage()
  await sp.goto(`${BASE}/c/${MOCK_LINK_TOKEN}?instalar=1`) // the address the icon opens
  await sp.getByText('Digite seu PIN').waitFor()
  ok(true, '1ª vez pelo ícone (armazenamento vazio do app) → pede o PIN do próprio link')
  await typePin(sp)
  await sp.waitForURL('**/semana')
  ok(!(await sp.getByText('Instale o painel no celular').count()), 'dentro do app instalado não aparece a dica de instalar')
  await sp.goto(`${BASE}/c/${MOCK_LINK_TOKEN}?instalar=1`)
  await sp.waitForURL('**/semana')
  ok(true, 'abrir pelo ícone de novo → direto na semana (PIN só uma vez)')
  await sc.close()
} catch (e) {
  fails++
  console.error('  ✗', e.message.split('\n')[0])
} finally {
  await browser.close()
  stopServer()
}
console.log(fails ? `\n${fails} falha(s).` : '\n✓ PWA ok.')
process.exit(fails ? 1 : 0)
