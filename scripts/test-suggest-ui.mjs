// npm run test:suggest-ui → step 2.3 in a real browser, against the MOCK API (fake Teste data, no Notion).
// Starts `vite --mode mock` on port 5199, drives the installed Chrome (playwright-core), checks "Minhas sugestões"
// (list, form, errors, one-brand login) and saves screenshots into docs/screens/2.3/ (gitignored).
import { spawn, execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { MOCK_LINK_TOKEN, MOCK_LINK_TOKEN_CAFE, MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '2.3')
const PORT = 5192
const BASE = `http://localhost:${PORT}/painel`
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => { try { execSync(`if exist "${p}" (exit 0) else (exit 1)`, { shell: 'cmd.exe' }); return true } catch { return false } })
const id = (s) => s.padStart(32, '0')
const LOJA = id('d103')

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
const posts = []
const cards = () => page.locator('main li, ul > li').filter({ hasText: /Enviada em/ })
const form = () => page.getByRole('form', { name: 'Nova sugestão' })
const SUGGEST = (u) => u.pathname.endsWith('/api/suggestions.php')

async function login(ctx, token) {
  const p = await ctx.newPage()
  p.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  p.on('request', (r) => { if (r.url().includes('suggestions.php') && r.method() === 'POST') posts.push(r.postDataJSON()) })
  await p.goto(`${BASE}/c/${token}`)
  for (const d of MOCK_PIN) await p.getByRole('button', { name: d, exact: true }).click()
  await p.waitForURL('**/semana')
  return p
}
/** Every tab label fits its column (no clipping) at this width. */
const tabsFit = (p) => p.evaluate(() => [...document.querySelectorAll('nav[aria-label="Navegação"] a')]
  .every((a) => a.scrollWidth <= a.clientWidth + 1))

try {
  for (let i = 0; i < 180; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) break } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const phone = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR' }
  const ctx = await browser.newContext(phone)
  page = await login(ctx, MOCK_LINK_TOKEN)

  console.log('Aba e lista (Teste: 3 marcas)')
  const tabs = page.getByRole('navigation', { name: 'Navegação' }).getByRole('link')
  await tabs.nth(3).waitFor()
  ok((await tabs.allInnerTexts()).map((t) => t.trim().toLowerCase()).join() === 'andamento,mês,sugestões,conta', 'barra de baixo: Andamento · Mês · Sugestões · Conta')
  ok(await tabsFit(page), 'os 4 rótulos cabem (390 px)')
  await tabs.filter({ hasText: 'Sugestões' }).click()
  await page.waitForURL('**/sugestoes')
  await page.getByRole('heading', { name: 'Minhas sugestões' }).waitFor()
  await cards().first().waitFor()
  ok(await cards().count() === 6, '6 sugestões (Teste + Teste Loja), nada da Teste B')
  ok(await page.getByText('Teste B: sugestão').count() === 0, 'a sugestão da Teste B não aparece')
  ok((await cards().first().innerText()).includes('Link do Instagram'), 'a mais nova primeiro')
  ok(await page.getByText('Vai virar post ✓').count() === 2 && await page.getByText('Não desta vez').count() === 1
    && await page.getByText('Em análise').count() === 1, 'status: Vai virar post ✓ (2) · Em análise · Não desta vez')
  const audio = cards().filter({ hasText: 'Esse áudio está em todo lugar' })
  ok(await audio.getByText('Virou este post · 11/12').count() === 1, 'Post gerado → "Virou este post · 11/12"')
  ok(await audio.getByRole('link', { name: /Teste: para aprovar/ }).count() === 1, '…com o post (link para o detalhe)')
  ok(await audio.getByRole('link', { name: 'Abrir no TikTok →' }).getAttribute('href') === 'https://www.tiktok.com/@exemplo/video/0000000000', '"Abrir no TikTok →" com o link')
  ok(await cards().filter({ hasText: 'Reel de referência' }).getByText(/Virou este post/).count() === 0, 'Post gerado de outro cliente → nenhum post')
  const costura = cards().filter({ hasText: 'Bastidores da costura em câmera lenta' })
  ok(await costura.getByText('Com aquela música calma do último reel.').count() === 1
    && (await costura.innerText()).split('Bastidores da costura em câmera lenta').length === 2, 'nota: só o que vem depois do título (sem repetir)')
  ok(await cards().filter({ hasText: 'Vitrine de Natal' }).getByText(/Teste Loja/).count() === 1, 'marca no cartão (conta com várias marcas)')
  await shot('iphone-01-lista')

  console.log('Formulário: o que é recusado sem enviar')
  await page.getByRole('button', { name: '+ Nova sugestão' }).click()
  await form().waitFor()
  ok(await form().getByRole('button', { name: 'Teste Loja' }).count() === 1, 'conta com várias marcas: "Para qual marca?"')
  await page.getByRole('button', { name: 'Enviar sugestão' }).click()
  ok(await form().getByText('Escolha o que você está sugerindo.').count() === 1, 'sem tipo → "Escolha o que você está sugerindo."')
  await form().getByRole('button', { name: 'Reel', exact: true }).click()
  ok(await form().getByRole('button', { name: 'Reel', exact: true }).getAttribute('aria-pressed') === 'true', 'tipo marcado (aria-pressed)')
  await page.getByRole('button', { name: 'Enviar sugestão' }).click()
  ok(await form().getByText('Cole um link ou escreva sua ideia.').count() === 1, 'sem link e sem ideia → "Cole um link ou escreva sua ideia."')
  await page.locator('#sug-link').fill('evil.com/video')
  await page.getByRole('button', { name: 'Enviar sugestão' }).click()
  ok(await form().getByText('Use um link do Instagram, TikTok, YouTube, Pinterest ou Google Drive.').count() === 1, 'link de outro site → lista dos sites aceitos')
  await shot('iphone-02-form-erro')
  await page.locator('#sug-link').fill('')
  await page.locator('#sug-note').fill('a'.repeat(1001))
  ok(await form().getByText('-1', { exact: true }).count() === 1, 'contador mostra -1 com 1001 letras')
  await page.getByRole('button', { name: 'Enviar sugestão' }).click()
  ok(await form().getByText('O texto passou do limite.').count() === 1, '1001 letras → "O texto passou do limite."')
  ok(posts.length === 0, 'nenhum POST saiu em nenhum desses casos')
  await page.getByRole('button', { name: 'Cancelar' }).click()
  ok(await form().count() === 0 && await page.getByRole('button', { name: '+ Nova sugestão' }).count() === 1, 'Cancelar fecha o formulário')

  console.log('Enviar (marca Teste Loja, link sem https)')
  await page.getByRole('button', { name: '+ Nova sugestão' }).click()
  await form().getByRole('button', { name: 'Teste Loja' }).click()
  await form().getByRole('button', { name: 'Trend/Áudio' }).click()
  await page.locator('#sug-link').fill('instagram.com/reel/EXEMPLO-NOVO/')
  await page.locator('#sug-note').fill('Esse áudio com a coreografia\nDá para fazer na loja.')
  await shot('iphone-03-form')
  await page.getByRole('button', { name: 'Enviar sugestão' }).click()
  await page.getByText('Sugestão enviada! O Bruno vai dar uma olhada.').waitFor()
  ok(posts.length === 1 && posts[0].brand === LOJA && posts[0].type === 'trend_audio'
    && posts[0].link === 'https://instagram.com/reel/EXEMPLO-NOVO/' && posts[0].note === 'Esse áudio com a coreografia\nDá para fazer na loja.',
  'POST {brand: Teste Loja, type: trend_audio, link com https://, note}')
  ok(await form().count() === 0, 'o formulário fecha')
  await page.waitForFunction(() => document.querySelectorAll('li').length >= 7)
  const first = await cards().first().innerText()
  ok(first.includes('Esse áudio com a coreografia') && /Recebida/i.test(first) && first.includes('Teste Loja') && first.includes('Dá para fazer na loja.'),
    'a nova aparece em 1º: título, "Recebida", Teste Loja, resto da nota')
  ok(await cards().count() === 7, '7 sugestões agora (sem repetir a nova)')
  await shot('iphone-04-enviada')
  await audio.getByRole('link', { name: /Teste: para aprovar/ }).click()
  await page.waitForURL(`**/post/${id('a102')}`)
  ok(true, 'tocar no post que a sugestão virou → abre o detalhe do post')

  console.log('Erros ao enviar')
  await page.goto(`${BASE}/sugestoes`)
  await page.getByRole('button', { name: '+ Nova sugestão' }).click()
  await form().getByRole('button', { name: 'Ideia' }).click()
  await page.locator('#sug-note').fill('Uma ideia que não pode se perder')
  const before = posts.length // 2.6: every try of this form must carry the same key
  await page.route(SUGGEST, (r) => (r.request().method() === 'POST'
    ? r.fulfill({ status: 429, json: { error: 'limite_acoes', message: 'x', retryAfter: 60 } }) : r.continue()), { times: 1 })
  await page.getByRole('button', { name: 'Enviar sugestão' }).click()
  await form().getByText('Muitas ações em pouco tempo. Tente de novo daqui a pouco.').waitFor()
  ok(await page.locator('#sug-note').inputValue() === 'Uma ideia que não pode se perder' && await page.getByRole('button', { name: 'Enviar sugestão' }).isEnabled(),
    '429 → mensagem, o texto continua lá, o botão volta')
  await shot('iphone-05-limite')
  await page.unroute(SUGGEST)
  await page.route(SUGGEST, (r) => (r.request().method() === 'POST' ? r.abort('internetdisconnected') : r.continue()), { times: 1 })
  await page.getByRole('button', { name: 'Enviar sugestão' }).click()
  await form().getByText(/Confira sua internet/).waitFor()
  ok(true, 'sem internet → "Confira sua internet", o formulário continua aberto')
  await page.unroute(SUGGEST)
  await page.route(SUGGEST, (r) => (r.request().method() === 'POST'
    ? r.fulfill({ status: 422, json: { error: 'entrada_invalida', message: 'x', field: 'link' } }) : r.continue()), { times: 1 })
  await page.getByRole('button', { name: 'Enviar sugestão' }).click()
  await form().getByText('Use um link do Instagram, TikTok, YouTube, Pinterest ou Google Drive.').waitFor()
  ok(await page.locator('#sug-link').getAttribute('aria-invalid') === 'true', '422 do servidor (link) → erro no campo do link')
  await page.unroute(SUGGEST)
  await page.getByRole('button', { name: 'Enviar sugestão' }).click()
  await page.getByText(/Sugestão enviada!/).waitFor()
  const tries = posts.slice(before).map((b) => b?.key)
  ok(tries.length === 4 && /^[0-9a-f]{32}$/.test(tries[0]) && tries.every((k) => k === tries[0]),
    `2.6: as 4 tentativas do mesmo formulário levam a MESMA chave (${tries.length})`)
  await page.getByRole('button', { name: '+ Nova sugestão' }).click()
  await form().getByRole('button', { name: 'Ideia' }).click()
  await page.locator('#sug-note').fill('Outra ideia, outro formulário')
  await page.getByRole('button', { name: 'Enviar sugestão' }).click()
  await page.getByText(/Sugestão enviada!/).first().waitFor()
  const next = posts[posts.length - 1]?.key
  ok(/^[0-9a-f]{32}$/.test(next ?? '') && next !== tries[0], '2.6: formulário novo → chave nova')

  console.log('Login de uma marca só (Teste Café) e tela pequena (360 px)')
  const small = await browser.newContext({ ...phone, viewport: { width: 360, height: 740 } })
  page = await login(small, MOCK_LINK_TOKEN_CAFE)
  ok(await tabsFit(page), 'os 4 rótulos cabem (360 px)')
  await page.goto(`${BASE}/sugestoes`)
  await page.getByText('Você ainda não mandou nenhuma sugestão.', { exact: false }).waitFor()
  ok(true, 'sem sugestões → texto de lista vazia')
  await shot('android-06-vazia')
  await page.getByRole('button', { name: '+ Nova sugestão' }).click()
  ok(await form().getByText('Para qual marca?').count() === 0, 'uma marca só → sem "Para qual marca?"')
  await form().getByRole('button', { name: 'Estilo' }).click()
  await page.locator('#sug-link').fill('https://pin.it/EXEMPLO')
  await page.getByRole('button', { name: 'Enviar sugestão' }).click()
  await page.getByText('Sugestão enviada! O Bruno vai dar uma olhada.').waitFor()
  const last = posts[posts.length - 1]
  ok(!('brand' in last) && last.type === 'estilo' && last.link === 'https://pin.it/EXEMPLO' && !('note' in last), 'POST sem brand (vai para o próprio login), sem note vazia')
  ok((await cards().first().innerText()).includes('Link do Pinterest') && await cards().count() === 1, 'a lista mostra "Link do Pinterest", sem marca')
  ok(!(await cards().first().innerText()).includes('·'), 'uma marca só → o cartão não mostra marca')
  await shot('android-07-enviada')
  await browser.close()
} catch (e) {
  fails++
  console.error('✗', e.message.split('\n')[0])
  if (page) await page.screenshot({ path: join(OUT, '_falha.png') }).catch(() => {})
} finally {
  stop()
}
console.log(fails ? `\n✗ ${fails} falha(s)` : `\n✓ Sugestões ok (screenshots em ${OUT})`)
process.exit(fails ? 1 : 0)
