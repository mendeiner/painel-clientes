// npm run test:admin-shell → step 6.2 (the admin frame) in a real browser, against the MOCK API.
// Checks: desktop (1440) side menu / phone (360, 320) bottom tabs + "Mais"; every section opens; Quadro: brand filter,
// "Mudar status" → confirm dialog (Cancelar sends nothing; confirm → POST status, card moves), drag on desktop → the same
// dialog; Clientes → "Ver como cliente": the client's app in a frame, its API calls ALL go through ver.php as GET, and a
// write tried inside it never leaves the browser; a client session opens no admin route and can't use ver.php;
// no button / pill label wraps or is cut. Screenshots: docs/screens/6.2/ (gitignored).
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.2')
let base
const ADMIN_TOKEN = 'MockAdminTokenBruno0000000000000'
const CLIENT = '0000000000000000000000000000d101'
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find(existsSync)

mkdirSync(OUT, { recursive: true })

let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ path: join(OUT, `${name}.png`) }) }
const noSideScroll = (page) => page.evaluate(() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth + 1)
const SECTIONS = [['precisa', 'Precisa de você'], ['quadro', 'Quadro'], ['calendario', 'Calendário'], ['revisao', 'Revisão semanal'],
  ['planejamento', 'Planejamento'], ['ideias', 'Ideias'], ['desempenho', 'Desempenho'], ['clientes', 'Clientes'], ['ajuda', 'Como funciona']]

/** Buttons / pill links / menu links whose text runs on two lines or is cut (same rule as test:labels). Not counted:
 *  the red count badges (they sit above / beside the label on purpose) and the two-line date rows on Precisa (data-row:
 *  date on line 1, period on line 2, by design; each line must still fit). */
const broken = (p) => p.evaluate(() => [...document.querySelectorAll('button, a.rounded-full, nav a')]
  .filter((b) => b.offsetParent && b.innerText.trim())
  .map((b) => {
    const lines = new Set()
    const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT)
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!n.textContent.trim() || n.parentElement.closest('[data-count], [data-logo]')) continue
      const r = document.createRange()
      r.selectNodeContents(n)
      for (const x of r.getClientRects()) if (x.width > 1) lines.add(Math.round(x.bottom))
    }
    const rowCut = b.hasAttribute('data-row') && [...b.querySelectorAll('span span')].some((x) => !x.closest('.truncate') && x.scrollWidth > x.clientWidth + 1) // "…" on purpose: not a cut
    return { text: b.innerText.trim().replace(/\s+/g, ' '), lines: b.hasAttribute('data-row') ? 1 : lines.size, cut: rowCut || b.scrollWidth > b.clientWidth + 1 }
  })
  .filter((x) => x.lines > 1 || x.cut)
  .map((x) => `"${x.text}" ${x.cut ? 'cortado' : `em ${x.lines} linhas`}`))

async function newPage(browser, width, height = 900) {
  const phone = width < 1024
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, locale: 'pt-BR' })
  await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00'))
  const page = await ctx.newPage()
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  const api = []
  ctx.on('request', (r) => { if (r.url().includes('/painel/api/')) api.push({ url: r.url(), method: r.method(), body: r.postData() }) })
  return { ctx, page, api }
}
async function adminLogin(page) {
  await page.goto(`${base}/a/${ADMIN_TOKEN}`)
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/admin')
}

let server
let browser
try {
  server = await startAdminTestServer()
  base = server.base
  browser = await chromium.launch({ executablePath: CHROME, headless: true })

  // ── desktop ──────────────────────────────────────────────────────────────────────────────────────────────────────
  console.log('1440 px (computador)')
  let { ctx, page, api } = await newPage(browser, 1440)
  await adminLogin(page)
  const menu = page.getByRole('complementary', { name: 'Menu' })
  await menu.waitFor()
  ok(await menu.isVisible(), 'menu lateral visível')
  ok(!(await page.getByRole('navigation', { name: 'Navegação' }).isVisible()), 'sem abas de celular no computador')
  await menu.locator('[data-count]').waitFor()
  ok((await menu.locator('[data-count]').innerText()) === '20', 'menu: "Precisa de você" com 20 (todas as linhas do mock)')
  await shot(page, '1440-hoje')
  // a row of Hoje opens the post's own page; Pausar there: one tap, POST pausar, the page says "Pausado"; again → Retomar
  const hojeList = page.getByRole('region', { name: 'Publicações de hoje' })
  ok(await hojeList.locator('li', { hasText: 'Teste: post do dia' }).getByText('Pausado', { exact: true }).count() === 1, 'post já pausado aparece "Pausado" em Hoje')
  await hojeList.locator('li', { hasText: 'Teste B: post' }).getByRole('link').click()
  await page.waitForURL('**/admin/item/0000000000000000000000000000b101')
  await page.getByRole('heading', { level: 1, name: 'Teste B: post' }).waitFor()
  const rowB = page.locator('main')
  await rowB.getByRole('button', { name: 'Pausar Teste B: post' }).click()
  await rowB.getByText('Pausado', { exact: true }).waitFor()
  const pz = api.filter((r) => r.method === 'POST' && r.body && JSON.parse(r.body).action === 'pausar').at(-1)
  ok(pz && JSON.parse(pz.body).on === true && JSON.parse(pz.body).id === '0000000000000000000000000000b101', 'página do post: Pausar → POST pausar {id, on: true} e mostra "Pausado"')
  await rowB.getByRole('button', { name: 'Retomar Teste B: post' }).click()
  await rowB.getByRole('button', { name: 'Pausar Teste B: post' }).waitFor()
  ok(true, 'Retomar → volta ao normal')
  // status on the post's page: asks first, Cancelar sends nothing
  const sentBefore = api.filter((r) => r.method === 'POST').length
  await rowB.getByRole('button', { name: 'Mudar status', exact: true }).click()
  await page.getByRole('list', { name: 'Status' }).getByRole('button', { name: 'Publicado' }).click()
  ok((await page.getByRole('dialog').innerText()).includes('→ Publicado'), 'página do post: Mudar status pergunta antes')
  await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
  ok(api.filter((r) => r.method === 'POST').length === sentBefore, 'Cancelar → nada enviado')
  await page.getByRole('button', { name: 'Voltar' }).click()
  await page.waitForURL(/\/admin$/)
  ok(true, 'Voltar → Hoje')
  await page.goto(`${base}/admin/item/00000000000000000000000000000fff`)
  await page.getByRole('heading', { level: 1, name: 'Não encontrado' }).waitFor()
  ok(true, 'post que não existe → "Não encontrado"')
  for (const [path, title] of SECTIONS) {
    await menu.getByRole('link', { name: new RegExp(`^${title}`) }).click()
    await page.waitForURL(`**/admin/${path}`)
    await page.getByRole('heading', { level: 1, name: new RegExp(`^${title}`) }).waitFor()
    const bad = await broken(page)
    ok(!bad.length, `1440 · ${title}: abre, rótulos em uma linha`, bad.join(', '))
  }

  console.log('6.3 Hoje + Precisa de você (computador)')
  await page.goto(`${base}/admin`)
  const resumo = page.getByRole('link', { name: 'Resumo de hoje' })
  await resumo.waitFor()
  const nPosts = Number(await page.locator('[data-n="posts"]').innerText())
  const nUrgent = Number(await resumo.locator('[data-n="urgent"]').innerText())
  const nTodo = Number(await menu.locator('[data-count]').innerText())
  const listaPosts = await page.getByRole('region', { name: 'Publicações de hoje' }).locator('li').count()
  ok(nPosts === listaPosts && nPosts > 0, `Sai hoje: ${nPosts} publicações = ${listaPosts} na lista`)
  ok((await page.getByRole('region', { name: 'Saúde' }).locator('li').count()) === 5, 'bloco Saúde com as 5 verificações')
  await shot(page, '1440-hoje')
  const kpi = page.locator('[data-kpi="Aprovar"]')
  await kpi.waitFor()
  const nKpi = Number(await kpi.getAttribute('data-total'))
  const cells = await page.locator('[data-etapa="Aprovar"]').allInnerTexts()
  ok(nKpi > 0 && cells.reduce((s, x) => s + Number(x), 0) === nKpi, `andamento: as marcas somam ${nKpi} em Aprovar (${cells.join(' + ')})`)
  await kpi.click()
  await page.waitForURL('**/admin/quadro?status=*')
  await page.getByRole('link', { name: /Só Para aprovar/ }).waitFor()
  const colsShown = await page.locator('section[aria-label]').filter({ has: page.locator('h2') }).count()
  const inCol = await page.getByRole('region', { name: 'Para aprovar', exact: true }).locator('li').count()
  ok(colsShown === 1 && inCol === nKpi, `etapa "Aprovar ${nKpi}" → o quadro só com essa coluna (${inCol})`)
  await page.getByRole('link', { name: /Só Para aprovar/ }).click()
  await page.waitForURL(/\/admin\/quadro$/)
  await page.goto(`${base}/admin/precisa`)
  await page.locator('[data-needs] li[data-kind]').first().waitFor()
  const rows = page.locator('[data-needs] li[data-kind]')
  const nRows = await rows.count()
  ok(nRows === nTodo, `Precisa de você: ${nRows} cartões (pedidos incluídos) = ${nTodo} no menu`)
  const kinds = await rows.evaluateAll((ls) => ls.map((l) => l.dataset.kind))
  const per = (k) => kinds.filter((x) => x === k).length
  ok(per('saude') === 4 && per('travou') === 2 && per('conflito') === 3 && per('cota') === 2 && per('mudou') === 1 && per('atrasado') === 1
    && per('bloqueado') === 1 && per('ajuste') === 2 && per('pedido') === 3 && per('stories') === 1,
    `um cartão por caso: 4 saúde, 2 travou, 3 conflitos (gravações, posts, agenda), 2 metas, mudou, atrasado, bloqueado, 2 ajustes, 3 pedidos, stories do dia (${kinds.join(', ')})`)
  ok(/\/admin\/item\/[0-9a-f]{32}$/.test(await rows.and(page.locator('[data-kind="atrasado"]')).getByRole('link').getAttribute('href'))
    && await rows.and(page.locator('[data-kind="saude"]')).getByRole('link').count() === 0, 'cada cartão com a sua ação (atrasado → a página do post; saúde só informa)')
  ok(/calendario\?dia=2026-12-10$/.test(await rows.and(page.locator('[data-kind="stories"]')).getByRole('link').getAttribute('href')), 'stories do dia → esse dia no calendário')
  // priorities: groups in order, each card in its own group, chips = group sizes, urgent count in the Hoje banner
  const prios = await rows.evaluateAll((ls) => ls.map((l) => l.dataset.prio))
  const rank = { urgente: 0, hoje: 1, depois: 2 }
  ok(prios.filter((p) => p === 'urgente').length === nUrgent, `Hoje avisa ${nUrgent} urgentes, os mesmos daqui`)
  const system = kinds.map((k, i) => k === 'saude' || (k === 'travou' && i >= kinds.indexOf('saude')))
  const half = (sys) => prios.filter((_, i) => system[i] === sys)
  const sorted = (l) => l.every((p, i) => i === 0 || rank[l[i - 1]] <= rank[p])
  ok(system.every((x, i) => i === 0 || system[i - 1] <= x) && sorted(half(false)) && sorted(half(true)), `primeiro clientes e posts, depois o sistema, cada metade em ordem de prioridade (${prios.join(', ')})`)
  const nWork = half(false).length
  ok(await page.getByRole('heading', { name: `Clientes e posts · ${nWork}` }).count() === 1 && await page.getByRole('heading', { name: `Sistema · ${nRows - nWork}` }).count() === 1, `as duas metades contam certo (${nWork} + ${nRows - nWork})`)
  for (const [k, label] of [['urgente', 'Urgente'], ['hoje', 'Hoje'], ['depois', 'Pode esperar']]) {
    const n = prios.filter((p) => p === k).length
    const mine = half(false).filter((p) => p === k).length
    const group = page.getByRole('region', { name: label, exact: true })
    const chip = page.locator(`[aria-label="Prioridades"] a[data-prio="${k}"]`)
    ok(n > 0 && await group.locator('li[data-kind]').count() === mine && (await chip.innerText()).startsWith(String(mine)),
      `grupo "${label}": ${mine} de clientes e posts, chip com ${mine}`)
  }
  ok(half(true).slice(0, 4).every((p) => p === 'urgente') && kinds[nWork] === 'saude', 'saúde vermelha no topo do Sistema, em Urgente')
  ok(await rows.filter({ has: page.locator('text=Pedido do cliente') }).locator('a', { hasText: 'Responder' }).count() === 3, 'cada pedido com "Responder"')
  const firstPedido = rows.filter({ hasText: 'Pedido do cliente' }).first()
  await firstPedido.getByText('Responder', { exact: true }).click()
  const flashed = page.locator('main ul[aria-label="Pedidos"] > li.ring-signal')
  await flashed.waitFor({ timeout: 3000 })
  ok(await flashed.count() === 1 && await flashed.isVisible(), '"Responder" leva ao pedido certo e o destaca')
  await shot(page, '1440-precisa')
  // all green: the normal day (fixture hoje.json) → no Saúde rows
  await page.route('**/api/admin.php?view=hoje', (r) => r.fulfill({ path: 'src/fixtures/admin/hoje.json' }))
  await page.goto(`${base}/admin/precisa`)
  await page.locator('#pedidos').waitFor()
  await page.waitForLoadState('networkidle')
  const greenKinds = await page.locator('[data-needs] li[data-kind]').evaluateAll((ls) => ls.map((l) => l.dataset.kind))
  ok(!greenKinds.includes('saude') && !greenKinds.includes('travou'), `saúde verde → nenhuma linha de saúde (${greenKinds.join(', ') || 'nenhuma'})`)
  await page.unroute('**/api/admin.php?view=hoje')

  console.log('Quadro (computador)')
  await page.goto(`${base}/admin/quadro`)
  const col = (name) => page.getByRole('region', { name, exact: true })
  await col('Para aprovar').waitFor()
  await shot(page, '1440-quadro')
  const total = async () => Number((await page.locator('h1 + span').innerText()).split(' ')[0])
  const all = await total()
  await page.getByRole('group', { name: 'Marca' }).getByRole('button', { name: 'Teste Loja' }).click()
  ok(await total() < all && await total() > 0, `filtro "Teste Loja" → só as peças dessa marca (${await total()} de ${all})`)
  await page.getByRole('group', { name: 'Marca' }).getByRole('button', { name: 'Todas' }).click()

  const card = col('Em produção').locator('li', { hasText: 'Teste: em produção' })
  const posts = () => api.filter((r) => r.method !== 'GET')
  await card.getByRole('button', { name: /^Mudar status de/ }).click()
  ok(await page.getByRole('list', { name: 'Status' }).getByRole('button').count() === 12, 'botão → lista com os 12 status')
  await page.getByRole('dialog').getByRole('button', { name: 'Pausar Teste: em produção' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Retomar Teste: em produção' }).waitFor()
  ok(await card.getByText('Pausado', { exact: true }).count() === 1, 'na lista de status: Pausar → o card mostra "Pausado"')
  await page.getByRole('dialog').getByRole('button', { name: 'Retomar Teste: em produção' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Pausar Teste: em produção' }).waitFor()
  const beforeStatus = posts().length
  await page.getByRole('list', { name: 'Status' }).getByRole('button', { name: 'Para aprovar' }).click()
  const dlg = page.getByRole('dialog')
  await dlg.waitFor()
  ok((await dlg.innerText()).includes('Em produção → Para aprovar'), 'lista → diálogo "Em produção → Para aprovar"')
  await dlg.getByRole('button', { name: 'Cancelar' }).click()
  ok(posts().length === beforeStatus && await card.count() === 1, 'Cancelar → nada enviado, o card fica')

  await card.dragTo(col('Agendado'))
  await dlg.waitFor()
  ok((await dlg.innerText()).includes('Em produção → Agendado'), 'arrastar para "Agendado" → o mesmo diálogo')
  await dlg.getByRole('button', { name: 'Mudar status' }).click()
  await page.getByRole('status').waitFor()
  const sent = posts().at(-1)
  ok(sent && /admin\.php/.test(sent.url) && JSON.parse(sent.body).action === 'status' && JSON.parse(sent.body).status === 'Agendado'
    && JSON.parse(sent.body).id === '0000000000000000000000000000a101', 'POST admin.php status com o id e "Agendado"', sent?.body)
  ok(await col('Agendado').locator('li', { hasText: 'Teste: em produção' }).count() === 1
    && await col('Em produção').locator('li', { hasText: 'Teste: em produção' }).count() === 0, 'o card vai para "Agendado"')

  console.log('Ver como cliente (computador)')
  await page.goto(`${base}/admin/clientes`)
  await page.getByRole('heading', { name: 'Clientes' }).waitFor()
  await shot(page, '1440-clientes')
  api.length = 0
  await page.locator('li', { hasText: 'Teste Café' }).getByRole('link', { name: 'Ver como cliente' }).click()
  await page.waitForURL(`**/admin/ver/${CLIENT}`)
  ok((await page.getByText(/Você está vendo como/).innerText()).includes('Teste'), 'faixa "Você está vendo como Teste · só leitura"')
  const frame = page.frameLocator('iframe')
  await frame.getByText(/Olá,/).waitFor()
  ok((await frame.getByText(/Olá,/).innerText()).includes('Teste'), 'o quadro mostra o app do cliente (Olá, Teste)')
  // quiet = no API call for 1 s ('networkidle' never fires on this page with the frame, even with no request open)
  for (let n = -1; n !== api.length;) { n = api.length; await page.waitForTimeout(1000) }
  await shot(page, '1440-ver-como')
  const fromFrame = api.filter((r) => !/admin\.php/.test(r.url))
  ok(fromFrame.length > 0 && fromFrame.every((r) => r.method === 'GET' && /\/api\/ver\.php\?c=[0-9a-f]{32}&ep=/.test(r.url)),
    `todas as chamadas do cliente passam por ver.php, só GET (${fromFrame.length})`, fromFrame.map((r) => `${r.method} ${r.url}`).join(' | '))

  // a write tried inside the frame (approve a post): refused before the network
  const inner = page.frames().find((f) => f.url().includes('/painel/semana'))
  api.length = 0
  await inner.goto(`${base}/post/0000000000000000000000000000a102`)
  await inner.getByRole('button', { name: 'Aprovar', exact: true }).click()
  await inner.getByRole('button', { name: /Confirmar aprovação/ }).click()
  await page.waitForTimeout(800)
  ok(api.every((r) => r.method === 'GET'), 'aprovar dentro do "Ver como cliente" → nenhum POST sai do navegador',
    api.filter((r) => r.method !== 'GET').map((r) => r.url).join(' | '))
  ok(api.some((r) => /ver\.php/.test(r.url)) && api.every((r) => /ver\.php|admin\.php\?view=logo&id=/.test(r.url)), 'o post do cliente também veio por ver.php')
  await ctx.close()

  // ── phone ────────────────────────────────────────────────────────────────────────────────────────────────────────
  for (const width of [360, 320]) {
    console.log(`${width} px (celular)`)
    ;({ ctx, page, api } = await newPage(browser, width, 760))
    await adminLogin(page)
    const tabs = page.getByRole('navigation', { name: 'Navegação' })
    await tabs.waitFor()
    ok(!(await page.getByRole('complementary', { name: 'Menu' }).isVisible()), 'sem menu lateral no celular')
    ok((await tabs.innerText()).replace(/\s+/g, ' ').includes('Hoje') && await tabs.getByRole('button', { name: 'Mais' }).count() === 1, 'abas Hoje · Precisa · Quadro · Calendário · Mais')
    let bad = await broken(page)
    ok(!bad.length && await noSideScroll(page), `${width} · Hoje: rótulos em uma linha, sem rolagem lateral`, bad.join(', '))
    if (width === 360) await shot(page, '360-hoje')
    for (const [path, title] of SECTIONS) {
      if (['precisa', 'quadro', 'calendario'].includes(path)) await tabs.getByRole('link', { name: new RegExp(title.split(' ')[0]) }).click()
      else { await tabs.getByRole('button', { name: 'Mais' }).click(); await page.getByRole('navigation', { name: 'Mais' }).getByRole('link', { name: title }).click() }
      await page.waitForURL(`**/admin/${path}`)
      await page.getByRole('heading', { level: 1, name: new RegExp(`^${title}`) }).waitFor()
      await page.waitForLoadState('networkidle')
      bad = await broken(page)
      ok(!bad.length && await noSideScroll(page), `${width} · ${title}: rótulos em uma linha, sem rolagem lateral`, bad.join(', '))
      if (width === 360 && ['quadro', 'clientes', 'precisa'].includes(path)) await shot(page, `360-${path}`)
    }
    await page.goto(`${base}/admin/precisa`)
    await page.locator('[aria-label="Prioridades"] a[data-prio="depois"]').click()
    await page.waitForTimeout(700)
    const top = await page.getByRole('region', { name: 'Pode esperar', exact: true }).evaluate((el) => el.getBoundingClientRect().top)
    ok(top >= 0 && top < 300, `chip "Pode esperar" rola até o grupo (topo ${Math.round(top)} px)`)
    await page.goto(`${base}/admin/quadro`)
    const statusTabs = page.getByRole('tablist', { name: 'Status' })
    await statusTabs.waitFor()
    ok((await statusTabs.getByRole('tab').first().getAttribute('aria-selected')) === 'true', 'celular: abre na primeira coluna, com o chip marcado')
    await statusTabs.getByRole('tab', { name: /Para aprovar/ }).click()
    ok(await page.locator('main ul li', { hasText: 'Teste' }).count() > 0, 'celular: um status por vez (Para aprovar)')
    await page.locator('main ul li').first().getByRole('button', { name: /^Mudar status de/ }).click()
    await page.getByRole('list', { name: 'Status' }).waitFor()
    bad = await broken(page)
    ok(!bad.length, `${width} · lista de status: rótulos em uma linha`, bad.join(', '))
    if (width === 360) await shot(page, '360-quadro-lista')
    await page.getByRole('list', { name: 'Status' }).getByRole('button', { name: 'Publicado' }).click()
    await page.getByRole('dialog').waitFor()
    bad = await broken(page)
    ok(!bad.length, `${width} · diálogo de status: rótulos em uma linha`, bad.join(', '))
    if (width === 360) await shot(page, '360-quadro-dialogo')
    await page.getByRole('dialog').getByRole('button', { name: 'Cancelar' }).click()
    if (width === 360) {
      await page.goto(`${base}/admin/ver/${CLIENT}`)
      await page.frameLocator('iframe').getByText(/Olá,/).waitFor()
      await page.waitForLoadState('networkidle')
      await shot(page, '360-ver-como')
      ok(await noSideScroll(page), '360 · Ver como cliente: sem rolagem lateral')
    }
    await tabs.getByRole('button', { name: 'Mais' }).click()
    await page.getByRole('navigation', { name: 'Mais' }).getByRole('button', { name: 'Sair' }).click()
    await page.getByText('Entre pelo seu link').waitFor()
    ok(true, 'Mais → Sair → "Entre pelo seu link"')
    await ctx.close()
  }

  // ── isolation: a client session ──────────────────────────────────────────────────────────────────────────────────
  console.log('Sessão de cliente')
  ;({ ctx, page, api } = await newPage(browser, 390, 844))
  await page.goto(`${base}/c/${MOCK_LINK_TOKEN}`)
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/semana')
  for (const path of ['', '/precisa', '/quadro', '/clientes', `/ver/${CLIENT}`, '/postar']) {
    await page.goto(`${base}/admin${path}`)
    await page.getByText('Entre pelo seu link').waitFor()
  }
  ok(true, 'sessão de cliente → nenhuma página do admin abre (6 rotas)')
  const st = await page.evaluate(async (c) => {
    const out = []
    for (const q of [`ver.php?c=${c}&ep=week`, 'admin.php?view=quadro', 'admin.php?view=clientes']) out.push((await fetch(`/painel/api/${q}`, { credentials: 'include', headers: { 'X-Painel': '1' } })).status)
    out.push((await fetch('/painel/api/admin.php', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-Painel': '1' }, body: JSON.stringify({ action: 'status', id: '0000000000000000000000000000a101', status: 'Publicado' }) })).status)
    return out
  }, CLIENT)
  ok(st.every((s) => s === 401), `cookie de cliente → ver.php, quadro, clientes e a mudança de status: 401 (${st.join(', ')})`)
  // the read-only mode only exists inside a frame: ?ver= on a top-level page is ignored
  api.length = 0
  await page.goto(`${base}/semana?ver=${CLIENT}`)
  await page.waitForLoadState('networkidle')
  ok(api.length > 0 && api.every((r) => !/ver\.php/.test(r.url)), '?ver= fora de um quadro (iframe) é ignorado')
  await ctx.close()

} catch (e) {
  fails++
  console.error(e)
} finally {
  try {
    await browser?.close()
  } finally {
    await server?.close()
  }
}
console.log(fails ? `\n✗ ${fails} falha(s)` : '\n✓ tudo certo')
process.exit(fails ? 1 : 0)
