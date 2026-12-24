// npm run test:approve-ui → step 2.2 in a real browser, against the MOCK API (fake Teste data, no Notion).
// Starts `vite --mode mock` on port 5198, drives the installed Chrome (playwright-core), checks the
// Aprovar / Pedir ajuste flow and saves screenshots into docs/screens/2.2/ (gitignored).
import { spawn, execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '2.2')
const PORT = 5198
const BASE = `http://localhost:${PORT}/painel`
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => { try { execSync(`if exist "${p}" (exit 0) else (exit 1)`, { shell: 'cmd.exe' }); return true } catch { return false } })
const id = (s) => s.padStart(32, '0')
const P_APROVAR = id('a102') // Teste: para aprovar
const P_LOJA = id('e211') // Teste Loja (brand): para aprovar
const P_APROVADO = id('a107')
const P_AJUSTE = id('a108')
const P_PROD = id('a103')

mkdirSync(OUT, { recursive: true })
const vite = spawn('npx', ['vite', '--mode', 'mock', '--port', String(PORT), '--strictPort', '--bypass-lock'], { shell: true, stdio: 'ignore' })
const stop = () => { try { execSync(`taskkill /pid ${vite.pid} /T /F`, { stdio: 'ignore' }) } catch { /* gone */ } }

let fails = 0
const ok = (cond, name) => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}`) }
let page
async function shot(name) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(OUT, `iphone-${name}.png`), fullPage: true })
}
const box = () => page.locator('section', { hasText: /Sua aprovação|Pedir ajuste|Aprovar este post/ })
const posts = []

try {
  for (let i = 0; i < 180; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) break } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR' })
  page = await ctx.newPage()
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  page.on('request', (r) => { if (r.url().includes('approve.php')) posts.push(r.postDataJSON()) })

  await page.goto(`${BASE}/c/${MOCK_LINK_TOKEN}`)
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/semana')

  console.log('Quem vê os botões')
  await page.goto(`${BASE}/post/${P_PROD}`)
  await page.getByRole('heading', { level: 1 }).waitFor()
  ok(await page.getByRole('button', { name: 'Aprovar' }).count() === 0, 'post Em produção: sem botões')
  await page.goto(`${BASE}/post/${P_APROVADO}`)
  await page.getByText('Sua resposta').waitFor()
  ok(await page.getByRole('button', { name: 'Aprovar' }).count() === 0, 'post já aprovado: sem botões')
  ok(await page.getByText('Você aprovou em 08/12 às 09:12').count() === 1, 'post já aprovado: "Você aprovou em 08/12 às 09:12"')
  await shot('04-ja-aprovado')
  await page.goto(`${BASE}/post/${P_AJUSTE}`)
  await page.getByText('Sua resposta').waitFor()
  ok(await page.getByText('Trocar a música do começo, por favor.').count() === 1, 'ajuste pedido: mostra o comentário')
  ok(await page.getByText('Você pediu ajuste', { exact: true }).count() === 1, 'ajuste pedido: chip "Você pediu ajuste"')
  await shot('05-ja-pediu-ajuste')

  console.log('Pedir ajuste')
  await page.goto(`${BASE}/post/${P_APROVAR}`)
  await page.getByRole('button', { name: 'Pedir ajuste' }).waitFor()
  ok(await page.getByText('Esperando sua aprovação').count() === 1, 'chip "Esperando sua aprovação"')
  await shot('01-para-aprovar')
  await page.getByRole('button', { name: 'Pedir ajuste' }).click()
  ok(await page.evaluate(() => document.activeElement?.id) === 'approval-comment', 'o campo recebe o foco')
  await page.getByRole('button', { name: 'Enviar pedido' }).click()
  ok(await box().getByText('Escreva o que precisa mudar.').count() === 1, 'enviar vazio → "Escreva o que precisa mudar." (nada enviado)')
  ok(posts.length === 0, '…e nenhum POST saiu')
  await page.getByRole('button', { name: 'Cancelar' }).click()
  ok(await page.getByRole('button', { name: 'Aprovar' }).count() === 1, 'Cancelar volta aos dois botões')
  await page.getByRole('button', { name: 'Pedir ajuste' }).click()
  await page.locator('#approval-comment').fill('a'.repeat(1001))
  ok(await box().getByText('-1', { exact: true }).count() === 1, 'contador mostra -1 com 1001 letras')
  await page.getByRole('button', { name: 'Enviar pedido' }).click()
  ok(posts.length === 0, '1001 letras → não envia')
  await page.locator('#approval-comment').fill('Pode cortar os 2 primeiros segundos?')
  await shot('02-pedir-ajuste')
  await page.getByRole('button', { name: 'Enviar pedido' }).click()
  await page.getByText('Pedido de ajuste enviado ao Bruno.').waitFor()
  ok(posts.length === 1 && posts[0].decision === 'ajuste' && posts[0].comment === 'Pode cortar os 2 primeiros segundos?', 'POST {decision: ajuste, comment}')
  ok(posts[0].blocked === undefined, 'sem marcar "Não pode ser publicado assim" → o POST não leva blocked')
  ok(await page.getByText('Você pediu ajuste', { exact: true }).count() === 1, 'o chip vira "Você pediu ajuste" na hora')
  ok(await page.getByText(/^Você pediu ajuste em \d\d\/\d\d às \d\d:\d\d$/).count() === 1, '"Sua resposta" com dia e hora')
  ok(await page.getByRole('button', { name: 'Aprovar' }).count() === 0, 'os botões somem')
  await shot('03-ajuste-enviado')
  await page.goto(`${BASE}/semana`)
  await page.getByRole('link', { name: /Teste: para aprovar/ }).first().waitFor()
  ok(/Ajuste pedido/i.test(await page.getByRole('region', { name: 'Para aprovar' }).getByRole('link', { name: /Teste: para aprovar/ }).innerText()), 'no quadro o post mostra "Ajuste pedido"')

  console.log('Aprovar (marca Teste Loja, com recado)')
  await page.goto(`${BASE}/post/${P_LOJA}`)
  await page.getByRole('button', { name: 'Aprovar' }).click()
  await page.getByRole('button', { name: 'Confirmar aprovação' }).waitFor()
  ok(posts.length === 1, 'tocar em Aprovar não envia sozinho (pede confirmação)')
  await page.locator('#approval-comment').fill('Ficou ótimo!')
  await shot('06-aprovar-confirmar')
  await page.getByRole('button', { name: 'Confirmar aprovação' }).click()
  await page.getByText('Aprovado! Sua resposta vai para o Bruno.').waitFor()
  ok(posts[1]?.decision === 'aprovar' && posts[1]?.comment === 'Ficou ótimo!', 'POST {decision: aprovar, comment opcional}')
  ok(await page.getByText('Aprovado por você ✓').count() === 1, 'chip "Aprovado por você ✓"')
  await shot('07-aprovado')

  console.log('Erros')
  const ITEM = (u) => u.pathname.endsWith('/api/item.php')
  const APPROVE = (u) => u.pathname.endsWith('/api/approve.php')
  // Opens a post as an OLD copy that still says "para aprovar" (e.g. answered meanwhile in another tab).
  // Every item.php load is patched until the buttons show (dev StrictMode loads twice), then the route goes away.
  async function openOldCopy(postId) {
    await page.route(ITEM, async (route) => {
      const r = await route.fetch(); const b = await r.json()
      b.item.status = 'para_aprovar'; b.item.answer = null
      await route.fulfill({ response: r, json: b })
    })
    await page.goto(`${BASE}/post/${postId}`)
    await page.getByRole('button', { name: 'Aprovar' }).click()
    await page.unroute(ITEM)
  }
  await openOldCopy(P_APROVAR)
  await page.getByRole('button', { name: 'Confirmar aprovação' }).click()
  await page.getByText('Este post já foi respondido.').waitFor()
  ok(true, 'responder de novo (cópia velha) → "Este post já foi respondido." sem erro')
  ok(await page.getByText('Você pediu ajuste', { exact: true }).count() === 1, '…e mostra a resposta que vale (ajuste)')
  await shot('08-ja-respondido')

  await openOldCopy(P_LOJA)
  await page.route(APPROVE, (route) => route.fulfill({ status: 429, json: { error: 'limite_acoes', message: 'x', retryAfter: 60 } }), { times: 1 })
  await page.getByRole('button', { name: 'Confirmar aprovação' }).click()
  await box().getByText('Muitas ações em pouco tempo. Tente de novo daqui a pouco.').waitFor()
  ok(await page.getByRole('button', { name: 'Confirmar aprovação' }).isEnabled(), '429 → mensagem no quadro, botão volta a funcionar')
  await shot('09-limite')
  await page.route(APPROVE, (route) => route.abort('internetdisconnected'), { times: 1 })
  await page.getByRole('button', { name: 'Confirmar aprovação' }).click()
  await box().getByText(/Confira sua internet/).waitFor()
  ok(true, 'sem internet → "Confira sua internet", o quadro continua aberto')

  console.log('6.4 Não pode ser publicado assim')
  await openOldCopy(P_LOJA)
  await page.getByRole('button', { name: 'Cancelar' }).click()
  await page.getByRole('button', { name: 'Pedir ajuste' }).click()
  const naoPode = page.getByRole('checkbox', { name: /Não pode ser publicado assim/ })
  ok(await naoPode.count() === 1 && !(await naoPode.isChecked()), 'Pedir ajuste mostra a caixa "Não pode ser publicado assim" (desmarcada)')
  await page.locator('#approval-comment').fill('O preço está errado, não pode sair.')
  await naoPode.check()
  await shot('10-nao-pode-seguir')
  const before = posts.length
  await page.route(APPROVE, (route) => route.fulfill({ json: { result: 'ok', message: 'Pedido enviado. Este post não será publicado assim: o Bruno já foi avisado.', item: null } }), { times: 1 })
  await page.getByRole('button', { name: 'Enviar pedido' }).click()
  await page.getByText(/Este post não será publicado assim/).waitFor()
  const sentB = posts.at(-1)
  ok(posts.length === before + 1 && sentB.decision === 'ajuste' && sentB.blocked === true && sentB.comment === 'O preço está errado, não pode sair.',
    'POST {decision: ajuste, blocked: true, comment} → "Este post não será publicado assim"')
  await browser.close()
} catch (e) {
  fails++
  console.error('✗', e.message.split('\n')[0])
  if (page) await page.screenshot({ path: join(OUT, '_falha.png') }).catch(() => {})
} finally {
  stop()
}
console.log(fails ? `\n✗ ${fails} falha(s)` : `\n✓ Fluxo de aprovação ok (screenshots em ${OUT})`)
process.exit(fails ? 1 : 0)
