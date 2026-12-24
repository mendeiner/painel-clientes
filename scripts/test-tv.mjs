// npm run test:tv → step 6.13 (/tv, the TV's own screen) in a real browser, against the MOCK API.
// Checks: ?tv=1 opens /tv; the four pages change by themselves (30 s), the chart changes brand each lap; arrows and
// pause; no text under 24 px at the stick's window (1040 × 655) and nothing spills out; a dropped network keeps the data.
// Screenshots: docs/screens/6.13/ (gitignored).
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_PIN, buildAdminCalendario, buildAdminDesempenho, buildAdminHoje } from './fixtures-data.mjs'
import { alarms, chartBrands, doNow, isUrgent, missing } from '../src/lib/tv.js'

const OUT = join('docs', 'screens', '6.13')
mkdirSync(OUT, { recursive: true })
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const PART = process.argv[2] // "1" = the lap of the pages, "2" = full day and alerts, "3" = control, network, new accounts; nothing = all
let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }

console.log('Regras')
const P = (o) => ({ platforms: ['IG Reel'], status: 'Agendado', approval: null, paused: false, hasCaption: true, stories: null, start: '2026-12-08T12:00:00-03:00', ...o })
for (const [o, text] of [[{}, 'Tudo pronto'], [{ hasCaption: false }, 'Falta legenda'], [{ status: 'Em produção' }, 'Falta editar'], [{ status: 'Gravação' }, 'Falta gravar'],
  [{ status: 'Para aprovar' }, 'Falta aprovar'], [{ status: 'Para aprovar', approval: 'Ajuste pedido' }, 'Fazer ajuste'], [{ status: 'Para aprovar', approval: 'Aprovado' }, 'Falta agendar'],
  [{ paused: true }, 'Pausado'], [{ status: 'Travou' }, 'Travou'], [{ status: 'Publicado', paused: true }, 'Publicado'], [{ status: null }, 'Sem status'],
  [{ platforms: ['IG Story'], hasCaption: false }, 'Tudo pronto']]) ok(missing(P(o)).text === text, `${JSON.stringify(o)} → ${text}`, missing(P(o)).text)
const ten = new Date('2026-12-08T10:00:00-03:00')
ok(isUrgent(P({ status: 'Em produção' }), ten) && !isUrgent(P({}), ten) && !isUrgent(P({ status: 'Em produção', start: '2026-12-08T19:00:00-03:00' }), ten), 'urgente = não pronto a menos de 4 h')

const item = (o) => P({ type: 'post', id: 'x', title: 'x', brands: ['b'], ...o })
const calOf = (...items) => ({ today: '2026-12-08', items })
const a1 = doNow(calOf(item({ id: 'tarde', status: 'Em produção', start: '2026-12-08T18:00:00-03:00' }), item({ id: 'cliente', status: 'Para aprovar' }), item({ id: 'pronto' }),
  item({ id: 'amanha', status: 'Gravação', start: '2026-12-09T09:00:00-03:00' })), [], ten)
ok(a1.post.id === 'tarde' && a1.text === 'Editar Reel' && !a1.late, 'agora: o que sai primeiro e depende do Bruno (não o pronto, nem o do cliente)')
ok(doNow(calOf(item({ status: 'Em produção', start: '2026-12-08T09:00:00-03:00' })), [], ten).late, 'agora: passou da hora → atrasado')
ok(doNow(calOf(item({})), [], ten) === null && doNow(calOf(), [{ priority: 'hoje', title: 'Pedido', key: 'k' }], ten).text === 'Pedido', 'agora: sem posts → o primeiro aviso; sem nada → nada')
ok(alarms([{ kind: 'travou', key: 'travou:t1' }, { kind: 'travou', key: 'publicar:1' }, { kind: 'bloqueado', key: 'bloqueado:1' }, { kind: 'saude', key: 'pc' }]).length === 2, 'faixa vermelha: só post que não saiu ou foi bloqueado')

/** Like the real accounts on their first days: no daily views, one day of followers, numbers only on the posts. */
const early = (keep) => {
  const d = buildAdminDesempenho({ periodo: '30', escopo: 'todos' }).body
  for (const m of d.marcas.filter((x) => x.conectada)) {
    m.dias = m.dias.map((x, i) => ({ ...x, views: null, seguidores: i === m.dias.length - 1 ? x.seguidores : null, interacoes: x.posts ? x.interacoes : null }))
    m.posts = m.posts.slice(0, keep).map((p) => ({ ...p, views: null }))
    m.totais = { ...m.totais, views: null }
  }
  return d
}
ok(chartBrands(early(9)).every((m) => m.lines.join() === 'posts'), 'poucos dias de números → barras por post, nunca pontos soltos')
ok(chartBrands(early(0)).length === 0, 'marca sem nenhum número → fica fora do gráfico')

let server
let browser
try {
  server = await startAdminTestServer()
  browser = await chromium.launch({ executablePath: CHROME })
  const ctx = await browser.newContext({ viewport: { width: 1040, height: 655 }, locale: 'pt-BR' })
  await ctx.clock.install({ time: new Date('2026-12-08T10:05:00-03:00') })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  const tela = () => page.locator('main.tvs').getAttribute('data-tela')
  const run = async (s) => { await page.clock.runFor(s * 1000); await page.waitForTimeout(900); await page.clock.runFor(1000) }

  console.log('Abrir')
  await page.goto(`${server.base}/tv`, { timeout: 90000 }) // the first load can be slow (project on a network drive)
  await page.getByText('Entre pelo seu link').waitFor()
  ok(true, 'sem login → "Entre pelo seu link"')
  await page.goto(`${server.base}/a/MockAdminTokenBruno0000000000000?tv=1`)
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/tv')
  await page.locator('main.tvs').waitFor()
  ok(await tela() === '1', '?tv=1 + PIN → /tv, na página 1')

  /** Text under 24 px, and boxes whose content is cut (the … lines are on purpose). */
  const audit = () => page.evaluate(() => {
    const bad = []
    for (const el of document.querySelectorAll('main.tvs *')) {
      if (el.closest('[data-logo], svg')) continue
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())
      if (own && parseFloat(getComputedStyle(el).fontSize) < 24) bad.push(`pequeno: ${el.textContent.slice(0, 30)}`)
      if (el.matches('.tv-page, .tv-card, .tv-cell, .tv-two > section, .tv-state, .tv-day, .tv-brands, .tv-top, .tv-alarm, .tv-now, .tv-foot, .tv-list, .tv-cal, .tv-stage') && (el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2)) bad.push(`cortado: ${el.className} ${el.textContent.slice(0, 30)} ${el.scrollWidth}x${el.scrollHeight} em ${el.clientWidth}x${el.clientHeight}`)
    }
    for (const t of document.querySelectorAll('main.tvs svg text')) if (t.getBoundingClientRect().height < 22) bad.push(`gráfico pequeno: ${t.textContent}`)
    return bad
  })
  const sizes = async (name) => {
    for (const [w, h] of [[1040, 655], [1280, 720], [1920, 1080]]) {
      await page.setViewportSize({ width: w, height: h })
      await page.evaluate(() => document.fonts.ready)
      await page.waitForTimeout(500)
      const bad = await audit()
      ok(bad.length === 0, `${name} ${w}×${h}: legível e nada cortado`, bad.join(' | '))
      await page.screenshot({ path: join(OUT, `${name}-${w}.png`) })
    }
    await page.setViewportSize({ width: 1040, height: 655 })
  }

  ok(await page.locator('.tv-alarm').isVisible(), 'post bloqueado → faixa vermelha')
  ok(await page.locator('[data-sistema=falha]').isVisible(), 'sistema com falha → luz vermelha')
  if (!PART || PART === '1') {
  console.log('Páginas')
  await sizes('1-postagens')
  await run(31)
  ok(await tela() === '2', 'depois de 30 s → página 2', await tela())
  await page.locator('.tv-perf').waitFor()
  ok(await page.locator('.tv-perf').getAttribute('data-linha') === 'views', 'começa pelas views')
  await sizes('2-desempenho-views')
  await run(15)
  ok(await page.locator('.tv-perf').getAttribute('data-linha') === 'seguidores', 'na metade do tempo → seguidores')
  await sizes('2-desempenho-seguidores')
  await run(15)
  ok(await tela() === '3', '→ página 3', await tela())
  ok(await page.locator('.tv-page').count() === 1, 'a página que saiu some depois de deslizar')
  ok(await page.locator('.tv-cell').count() === 28, 'calendário: 4 semanas')
  await sizes('3-calendario')
  await run(30)
  ok(await tela() === '4', '→ página 4', await tela())
  await sizes('4-resumo')
  await run(30)
  ok(await tela() === '1', 'volta para a página 1', await tela())

  }
  if (!PART || PART === '2') {
  console.log('Dia cheio (10/12)')
  const full = buildAdminCalendario({ today: '2026-12-10' })
  full.items.filter((i) => i.type === 'post').forEach((p, i) => { p.hasCaption = i % 3 !== 0; if (p.platforms.join() === 'IG Story') p.stories = { total: 3, posted: i % 4 } })
  const next = full.items.filter((i) => i.type === 'post' && i.start.startsWith('2026-12-10') && i.start.length > 10).slice(0, 2)
  const story = full.items.find((i) => i.stories)
  full.items.push(...[1, 2].map((n) => ({ ...story, id: `story${n}` })))
  full.items.push(...next.map((p, i) => ({ ...p, id: `amanha${i}`, status: ['Agendado', 'Em produção'][i], hasCaption: true, paused: false, start: p.start.replace('-10T', '-11T') })))
  await ctx.route('**/admin.php?view=calendario', (r) => r.fulfill({ json: full }))
  await run(65)
  while (await tela() !== '1') { await page.keyboard.press('ArrowRight'); await run(1) }
  ok(await page.locator('.tv-day').first().locator('.tv-card').count() === 4, 'hoje: 3 posts + stories')
  const one = await page.locator('[data-post]').first().getAttribute('data-post')
  await sizes('1-postagens-cheio')
  ok(await page.locator('.tv-day').first().locator('[data-stories] li').count() === 3, 'com a faixa vermelha: 3 marcas por vez nos stories')
  await run(11)
  ok(await page.locator('[data-post]').first().getAttribute('data-post') !== one, 'mais posts do que cabem → eles se revezam')
  await page.keyboard.press('ArrowRight'); await run(1)
  await page.keyboard.press('ArrowRight'); await run(1)
  await sizes('3-calendario-cheio')
  await page.keyboard.press('ArrowRight'); await run(1); await page.keyboard.press('ArrowRight'); await run(1)

  while (await tela() !== '4') { await page.keyboard.press('ArrowRight'); await run(1) }
  await sizes('4-resumo-cheio')

  console.log('Sem alerta')
  const calm = buildAdminHoje({ today: '2026-12-10' })
  calm.needs = calm.needs.filter((n) => n.kind !== 'bloqueado')
  calm.saude = calm.saude.map((c) => ({ ...c, state: 'ok' }))
  await ctx.route('**/admin.php?view=hoje', (r) => r.fulfill({ json: calm }))
  await run(65)
  ok(await page.locator('.tv-alarm').count() === 0 && await page.locator('[data-sistema=ok]').isVisible(), 'resolvido → a faixa some e a luz fica verde')
  while (await tela() !== '4') { await page.keyboard.press('ArrowRight'); await run(1) }
  await sizes('4-resumo-calmo')
  while (await tela() !== '1') { await page.keyboard.press('ArrowRight'); await run(1) }
  await sizes('1-postagens-calmo')

  }
  if (!PART || PART === '3') {
  console.log('Controle e rede')
  await page.keyboard.press('ArrowRight')
  await run(1)
  const before = await page.locator('.tv-perf').getAttribute('data-marca')
  for (let i = 0; i < 4; i++) { await page.keyboard.press('ArrowRight'); await run(1) }
  const second = await page.locator('.tv-perf').getAttribute('data-marca')
  ok(second !== before, 'a cada volta, outra marca no gráfico')
  await page.keyboard.press('ArrowUp')
  ok(await page.locator('.tv-perf').getAttribute('data-marca') !== second, '↑ troca de marca')
  await page.keyboard.press('Enter')
  await page.waitForTimeout(2500)
  const moving = await page.evaluate(() => document.getAnimations().filter((a) => a.playState === 'running').length)
  ok(moving === 0, 'parado de verdade: nenhuma animação continua rodando (calor da TV)', String(moving))
  await run(60)
  ok(await tela() === '2' && await page.getByText('Parado').isVisible(), 'Enter para a troca')
  await page.keyboard.press('Enter')
  await page.keyboard.press('ArrowLeft')
  await run(1)
  ok(await tela() === '1', '← volta uma página')
  console.log('Contas novas (como as reais)')
  for (const [n, name] of [[9, 'cheio'], [2, 'dois']]) {
    await ctx.unrouteAll()
    await ctx.route('**/admin.php?view=desempenho**', (r) => r.fulfill({ json: early(n) }))
    await page.reload()
    await page.locator('main.tvs').waitFor()
    await page.keyboard.press('ArrowRight')
    await page.waitForTimeout(150)
    const ends = await page.evaluate(() => document.getAnimations().filter((a) => a.animationName).map((a) => a.effect.getComputedTiming().endTime))
    ok(ends.length === 2 && Math.max(...ends) <= 800, `só a troca de página se mexe (${Math.round(Math.max(...ends, 0))} ms)`, `${ends.length} animações`)
    await page.waitForTimeout(450)
    await page.screenshot({ path: join(OUT, `movimento-${name}.png`) })
    await run(1)
    ok(await page.locator('[data-barra]').count() === Math.min(n, 7), `${n} posts → ${Math.min(n, 7)} barras`)
    await sizes(`2-desempenho-barras-${name}`)
  }
  await page.keyboard.press('ArrowLeft'); await run(1)
  await ctx.unrouteAll()
  await ctx.setOffline(true)
  await run(65)
  ok(await page.getByText(/sem conexão/).isVisible() && await page.locator('.tv-page').count() === 1, 'sem rede: dados ficam e avisa "sem conexão"')
  await ctx.setOffline(false)
  await run(65)
  ok(await page.getByText(/sem conexão/).count() === 0, 'rede de volta: o aviso some')
  }
  await page.goto(`${server.base}/admin?tv=0`)
  await page.getByRole('heading', { name: 'Hoje' }).first().waitFor()
  ok(page.url().includes('/admin'), '?tv=0 → o painel normal')
} catch (e) { fails++; console.error(e) } finally { await browser?.close(); await server?.close() }
console.log(fails ? `\n${fails} falha(s)` : '\nTudo certo')
process.exit(fails ? 1 : 0)
