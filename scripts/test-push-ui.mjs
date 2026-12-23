// npm run test:push-ui → step 3.3 "Avisos no celular" (Conta) in a real browser, against the MOCK API.
// The browser's push pieces are stubbed (a fake PushManager and Notification.requestPermission), because a headless
// browser has no push service; the real encryption and delivery are tested in tools/test_push.py.
// Checks: no permission prompt on load, only after the tap; subscribe / test / unsubscribe calls; denied permission;
// push off on the server (card hidden); iPhone outside the installed app; 320 px layout. Screenshots: docs/screens/3.3/.
import { spawn, execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '3.3')
const PORT = 5193
const BASE = `http://localhost:${PORT}/painel`
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => { try { execSync(`if exist "${p}" (exit 0) else (exit 1)`, { shell: 'cmd.exe' }); return true } catch { return false } })
const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'

mkdirSync(OUT, { recursive: true })
const vite = spawn('npx', ['vite', '--mode', 'mock', '--port', String(PORT), '--strictPort', '--bypass-lock'], { shell: true, stdio: 'ignore' })
const stop = () => { try { execSync(`taskkill /pid ${vite.pid} /T /F`, { stdio: 'ignore' }) } catch { /* gone */ } }

let fails = 0
const ok = (cond, name) => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}`) }

// A fake PushManager + Notification, kept in localStorage so a reload keeps "this phone's" subscription.
function stubPush({ perm = 'default', answer = 'granted', push = true } = {}) {
  return ({ perm, answer, push }) => {
    const KEY = 'stub-push-sub'
    window.__permCalls = 0
    const state = { perm: localStorage.getItem('stub-perm') || perm }
    const make = (raw) => raw && ({
      endpoint: raw.endpoint,
      options: { applicationServerKey: Uint8Array.from(raw.key).buffer },
      toJSON: () => ({ endpoint: raw.endpoint, expirationTime: null, keys: { p256dh: 'BKxTeste', auth: 'authTeste' } }),
      unsubscribe: async () => { localStorage.removeItem(KEY); return true },
    })
    const pushManager = {
      getSubscription: async () => make(JSON.parse(localStorage.getItem(KEY) || 'null')),
      subscribe: async (o) => {
        const raw = { endpoint: 'https://fcm.googleapis.com/fcm/send/teste-' + Date.now(), key: [...new Uint8Array(o.applicationServerKey)] }
        localStorage.setItem(KEY, JSON.stringify(raw))
        return make(raw)
      },
    }
    Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({ pushManager }), register: async () => ({}), addEventListener() {} } })
    if (push) window.PushManager = function PushManager() {}
    else delete window.PushManager
    window.Notification = {
      get permission() { return state.perm },
      requestPermission: async () => { window.__permCalls++; state.perm = answer; localStorage.setItem('stub-perm', answer); return answer },
    }
  }
}

async function open(browser, { stub = {}, viewport = { width: 390, height: 844 }, userAgent } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR', ...(userAgent ? { userAgent } : {}) })
  await ctx.addInitScript(stubPush(), { perm: 'default', answer: 'granted', push: true, ...stub })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  const posts = []
  page.on('request', (r) => { if (/api\/push\.php/.test(r.url()) && r.method() === 'POST') posts.push(r.postDataJSON()) })
  await page.goto(`${BASE}/c/${MOCK_LINK_TOKEN}`)
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/semana')
  await page.goto(`${BASE}/conta`)
  return { ctx, page, posts, card: page.getByRole('region', { name: 'Avisos no celular' }) }
}
const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: true }) }
const lines = (loc) => loc.evaluate((el) => {
  const r = document.createRange(); r.selectNodeContents(el)
  return new Set([...r.getClientRects()].map((x) => Math.round(x.top))).size
})

try {
  for (let i = 0; i < 180; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) break } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })

  console.log('Ativar avisos (Android / Chrome)')
  let { ctx, page, posts, card } = await open(browser)
  await card.waitFor()
  const ativar = card.getByRole('button', { name: 'Ativar avisos' })
  await ativar.waitFor()
  ok(await page.evaluate(() => window.__permCalls) === 0, 'ao abrir a Conta, NÃO pede permissão')
  ok((await card.innerText()).includes('resumo da semana'), 'o card explica quais avisos chegam')
  await shot(page, '1-conta-ativar')
  await ativar.click()
  await card.getByText('✓ Avisos ativados neste celular').waitFor()
  ok(await page.evaluate(() => window.__permCalls) === 1, 'só depois do toque pede permissão (1 vez)')
  ok(posts.length === 1 && posts[0].action === 'subscribe' && posts[0].subscription.endpoint.startsWith('https://fcm.googleapis.com/'),
    'POST push.php subscribe com a inscrição do aparelho')
  await shot(page, '2-conta-ativado')
  await card.getByRole('button', { name: 'Enviar um teste' }).click()
  await card.getByRole('status').waitFor()
  ok((await card.getByRole('status').innerText()).startsWith('Aviso de teste enviado'), '"Enviar um teste" → POST test → "Aviso de teste enviado"')
  ok(posts.at(-1)?.action === 'test', 'POST push.php test')
  await page.reload()
  await card.getByText('✓ Avisos ativados neste celular').waitFor()
  ok(true, 'recarregar: continua ativado (vem da inscrição do aparelho)')
  ok(await page.evaluate(() => window.__permCalls) === 0, 'recarregar não pede permissão de novo')
  await card.getByRole('button', { name: 'Desativar' }).click()
  await card.getByRole('button', { name: 'Ativar avisos' }).waitFor()
  ok(posts.at(-1)?.action === 'unsubscribe' && posts.at(-1)?.endpoint.startsWith('https://fcm.googleapis.com/'), '"Desativar" → POST unsubscribe com o endpoint')
  ok((await card.getByRole('status').innerText()) === 'Avisos desativados neste celular.', 'mensagem "Avisos desativados neste celular."')
  await ctx.close()

  console.log('Permissão negada')
  ;({ ctx, page, card } = await open(browser, { stub: { answer: 'denied' } }))
  await card.getByRole('button', { name: 'Ativar avisos' }).click()
  await card.getByRole('status').waitFor()
  ok((await card.getByRole('status').innerText()).startsWith('Avisos bloqueados'), 'negou no pedido → "Avisos bloqueados. Libere nas configurações…"')
  await page.reload()
  await card.getByText(/bloqueados neste celular/).waitFor()
  ok(await card.getByRole('button', { name: 'Ativar avisos' }).count() === 0, 'já bloqueado ao abrir → explica, sem botão')
  await shot(page, '3-conta-bloqueado')
  await ctx.close()

  console.log('Push desligado no servidor')
  ;({ ctx, page, card } = await open(browser))
  await page.route('**/api/push.php', (r) => r.fulfill({ json: { enabled: false, publicKey: null } }))
  await page.reload()
  await page.getByText('Sair deste celular').waitFor()
  await page.waitForTimeout(400)
  ok(await card.count() === 0, 'enabled false → o card não aparece')
  await ctx.close()

  console.log('iPhone fora do app instalado')
  ;({ ctx, page, card } = await open(browser, { stub: { push: false }, userAgent: IPHONE }))
  await card.waitFor()
  ok((await card.innerText()).includes('Adicionar à Tela de Início'), 'explica que precisa instalar o painel')
  ok(await card.getByRole('button').count() === 0, 'sem botão de ativar')
  await shot(page, '4-iphone-instalar')
  await ctx.close()

  console.log('320 px')
  ;({ ctx, page, card } = await open(browser, { viewport: { width: 320, height: 640 } }))
  await card.getByRole('button', { name: 'Ativar avisos' }).click()
  await card.getByRole('button', { name: 'Enviar um teste' }).waitFor()
  ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1), 'sem rolagem lateral')
  ok(await lines(card.getByRole('button', { name: 'Enviar um teste' })) === 1 && await lines(card.getByRole('button', { name: 'Desativar' })) === 1,
    'rótulos dos botões em 1 linha')
  await shot(page, '5-ativado-320')
  await ctx.close()
  await browser.close()
} catch (e) {
  fails++
  console.error(e)
} finally {
  stop()
}
console.log(fails ? `\n✗ ${fails} falha(s)` : '\n✓ Avisos no celular: tudo certo.')
process.exit(fails ? 1 : 0)
