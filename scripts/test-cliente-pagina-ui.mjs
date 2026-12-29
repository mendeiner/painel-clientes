// npm run test:cliente-pagina-ui — 6.9.2.11 Página do cliente: the blocks, where each one leads, and the ways into it. Own mock server.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.9.2.11')
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const id = (x) => x.padStart(32, '0')
const [T, B, CAFE] = [id('d101'), id('d102'), id('d104')]
mkdirSync(OUT, { recursive: true })
let fails = 0
const seen = (loc) => loc.first().waitFor({ timeout: 6000 }).then(() => true, () => false)

const broken = (page) => page.evaluate(() => {
  const out = []
  if (document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1) out.push('rola para o lado')
  const root = document.querySelector('main')
  for (const b of root.querySelectorAll('button, a, input')) {
    if (!b.offsetParent) continue
    const r = (b.closest('label') ?? b).getBoundingClientRect()
    const name = (b.getAttribute('aria-label') || b.innerText || b.tagName).slice(0, 30)
    if (r.height < 39.5) out.push(`"${name}" ${Math.round(r.height)}px`)
    if (!b.closest('nav') && (r.left < -0.5 || r.right > innerWidth + 0.5)) out.push(`"${name}" fora da tela`)
    if (b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1) out.push(`"${name}" cortado`)
  }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const e = n.parentElement
    if (n.textContent.trim() && e.offsetParent && !e.closest('[data-logo]') && parseFloat(getComputedStyle(e).fontSize) < 12) out.push(`"${n.textContent.trim().slice(0, 20)}" menor que 12px`)
  }
  return out
})

async function run(browser, base, width, height) {
  const phone = width < 1024
  const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${width} ${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra !== '' ? `  [${extra}]` : ''}`) }
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: phone, hasTouch: phone, deviceScaleFactor: phone ? 2 : 1, locale: 'pt-BR', serviceWorkers: 'block' })
  await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00'))
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  const posts = []
  ctx.on('request', (r) => { if (r.url().includes('/api/') && r.method() === 'POST') posts.push(JSON.parse(r.postData())) })
  await page.goto(`${base}/a/MockAdminTokenBruno0000000000000`, { timeout: 40000 })
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/admin')
  posts.length = 0
  const bloco = (name) => page.getByRole('region', { name, exact: true })
  const abre = async (k = T) => { await page.goto(`${base}/admin/clientes/${k}`); await bloco('Semanas').waitFor(); await bloco('Precisa de você').getByRole('heading', { name: /· \d/ }).waitFor() }
  /** Tap, check where it went, come back. */
  const leva = async (loc, url, name) => {
    await loc.click()
    ok(await page.waitForURL(url, { timeout: 6000 }).then(() => true, () => false), name, page.url())
    await abre()
  }

  // ways in
  await page.locator(`[data-esteira="${T}"]`).getByRole('link', { name: 'Teste', exact: true }).click()
  ok(await page.waitForURL(`**/admin/clientes/${T}`).then(() => true, () => false), 'Hoje: o nome do cliente abre a página dele')
  await page.goto(`${base}/admin/clientes`)
  await page.getByRole('link', { name: /^Teste Café/ }).click()
  ok(await page.waitForURL(`**/admin/clientes/${CAFE}`).then(() => true, () => false), 'Clientes: o nome abre a página dele')
  await page.goto(`${base}/admin/item/${id('a101')}`)
  await page.getByRole('main').getByRole('link', { name: 'Teste', exact: true }).click()
  ok(await page.waitForURL(`**/admin/clientes/${T}`).then(() => true, () => false), 'post: o nome do cliente abre a página dele')

  await abre()
  ok(await page.getByRole('heading', { level: 1, name: 'Teste', exact: true }).count() === 1, 'nome do cliente no topo')
  const b = await broken(page)
  ok(!b.length, 'nada cortado, pequeno ou fora da tela', b.join(', '))
  await page.evaluate(() => document.fonts.ready)
  await page.screenshot({ path: join(OUT, `${width}-cliente.png`), fullPage: true })

  // Precisa de você: only this client's, all of them
  const hoje = await page.evaluate(() => fetch('/painel/api/admin.php?view=hoje').then((r) => r.json()))
  const d = await page.evaluate((k) => fetch(`/painel/api/admin.php?view=cliente&brand=${k}`).then((r) => r.json()), T)
  const dele = new Set([...d.proximos, ...d.gravacoes].map((x) => x.id)) // a clash also shows when this client is its other side
  const mine = hoje.needs.filter((n) => n.brand === T || n.key.split(':').slice(1).some((k) => dele.has(k))).length
  const need = bloco('Precisa de você')
  ok(await need.getByRole('heading', { name: `Precisa de você · ${mine}` }).count() === 1, `só o que é deste cliente (${mine} de ${hoje.needs.length})`)
  ok(await need.getByRole('listitem').count() === 5, 'mostra 5 primeiro')
  await need.getByRole('button', { name: /Ver mais/ }).click()
  ok(await need.getByRole('listitem').count() === mine, 'Ver mais mostra todos', await need.getByRole('listitem').count())
  ok(await need.locator('[data-kind="saude"]').count() === 0, 'nada do sistema aqui')
  const pedido = hoje.needs.find((n) => n.kind === 'pedido' && n.brand === T)
  await need.locator('[data-kind="pedido"] a').first().click()
  await page.waitForURL('**/admin/precisa#pedido-*')
  ok(await page.locator(`#pedido-${pedido.key.split(':')[1]}`).evaluate((e) => new Promise((r) => { let n = 0; const t = setInterval(() => { const y = e.getBoundingClientRect(); if ((y.top >= 0 && y.top < innerHeight) || ++n > 40) { clearInterval(t); r(n <= 40) } }, 50) })), 'Responder abre o pedido certo, na tela')
  await abre()

  // weeks, stages, posts
  const sem = bloco('Semanas').locator('[data-semana]')
  ok(await sem.count() === 4 && (await sem.nth(0).innerText()).includes(`${d.semanas[0].posts} de 3`), 'quatro semanas com a meta')
  ok(/faltam 3/.test(await sem.nth(2).innerText()), 'diz quantas faltam', await sem.nth(2).innerText())
  await leva(sem.nth(1), (u) => u.pathname.endsWith('/planejamento') && u.searchParams.get('marca') === T, 'semana → Planejamento neste cliente')
  await leva(page.locator('[data-etapa="Aprovar"]'), (u) => u.pathname.endsWith('/quadro') && u.searchParams.get('marca') === T && u.searchParams.get('status') === 'Para aprovar', 'etapa → Quadro só com esses posts')
  await page.goto(`${base}/admin/clientes/${T}`)
  const n = Number((await page.locator('[data-etapa="Aprovar"]').innerText()).split('\n')[0])
  ok(n === d.etapas.find((e) => e.status === 'Para aprovar').n, 'o número da etapa é o do Quadro')
  const prox = bloco('Próximos posts')
  ok(/Falta .*vídeo/.test(await prox.innerText()), 'diz o que falta em cada post')
  await prox.getByRole('button', { name: /Ver mais/ }).click()
  ok(await prox.locator('[data-post]').count() === d.proximos.length, 'Ver mais mostra os próximos')
  await leva(prox.locator('[data-post]').first(), `**/admin/item/${d.proximos[0].id}`, 'post → a página dele')

  // recordings, ideas, results
  ok(/para gravar/.test(await bloco('Gravações').innerText()), 'gravação diz quanto falta gravar')
  await leva(bloco('Gravações').getByRole('listitem').first().getByRole('link').first(), `**/admin/item/${d.gravacoes[0].id}`, 'gravação → a página dela')
  await page.locator('[data-ideia]').first().click()
  await page.waitForURL(`**/admin/planejamento?marca=${T}`)
  ok(await seen(page.getByText(d.ideias.itens[0].titulo.slice(0, 20))), 'ideia → Planejamento esperando o lugar dela')
  await abre()
  await leva(page.locator('[data-melhor]').first(), `**/admin/item/${d.resultados.melhores[0].post}`, 'melhor post → a página dele no painel')
  ok(await page.locator('[data-melhor] >> nth=1').locator('a[target="_blank"]').count() === 1, 'post que não está no painel → Instagram')
  await leva(bloco('Instagram, últimos 30 dias').getByRole('link', { name: 'Desempenho' }), (u) => u.pathname.endsWith('/desempenho') && u.searchParams.get('marca') === T, 'Desempenho neste cliente')
  ok(posts.length === 0, 'olhar não grava nada', JSON.stringify(posts))

  // settings
  await page.getByRole('button', { name: 'Mais posts por semana para Teste' }).click()
  ok(await seen(bloco('Semanas').getByText(/de 4$/)), 'mudar a meta muda as semanas na hora')
  await page.getByRole('button', { name: 'Menos posts por semana para Teste' }).click()
  await seen(bloco('Semanas').getByText(/de 3$/))
  ok(posts.length === 2 && posts.every((p) => p.action === 'meta' && p.brand === T), 'só a meta foi gravada', JSON.stringify(posts))

  // another client, unknown client, bad connection
  await page.getByRole('navigation', { name: 'Trocar de cliente' }).getByRole('link', { name: 'Teste B', exact: true }).click()
  ok(await seen(page.getByRole('heading', { level: 1, name: 'Teste B', exact: true })), 'troca de cliente no topo')
  await bloco('Semanas').waitFor()
  ok(await bloco('Instagram').getByText('Ainda não está conectado').count() === 1 && await bloco('Gravações').getByText('Nenhuma gravação').count() === 1, 'cliente sem Instagram e sem gravação diz isso')
  ok(!(await broken(page)).length, 'cliente quase vazio também cabe', (await broken(page)).join(', '))
  await page.screenshot({ path: join(OUT, `${width}-vazio.png`), fullPage: true })
  await page.goto(`${base}/admin/clientes/${id('dead')}`)
  ok(await seen(page.getByText('Cliente não encontrado')), 'cliente que não existe')
  await ctx.route(/view=cliente&/, (r) => r.abort())
  await page.goto(`${base}/admin/clientes/${B}`)
  ok(await seen(page.getByRole('button', { name: 'Tentar de novo' })), 'sem conexão: avisa')
  await ctx.unroute(/view=cliente&/)
  await page.getByRole('button', { name: 'Tentar de novo' }).click()
  ok(await seen(bloco('Semanas')), 'e tenta de novo')
  await ctx.close()
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const size = Number(process.argv[2]) // one size per process keeps each one's fake data apart: no argument = all three, at the same time
if (size) {
  const server = await startAdminTestServer()
  try { await run(browser, server.base, size, { 390: 844, 320: 640 }[size] ?? 900) } catch (e) { fails++; console.error(e) } finally { await browser.close(); await server.close?.() }
} else {
  await browser.close()
  await Promise.all([390, 320, 1440].map((w) => new Promise((done) => spawn(process.execPath, [process.argv[1], String(w)], { stdio: 'inherit' }).on('exit', (c) => { if (c) fails++; done() }))))
}
console.log(fails ? `\n✗ ${fails} falha(s)` : '\n✓ tudo certo')
process.exit(fails ? 1 : 0)
