// npm run test:datas-ui — 6.5 Datas do ano as slides (phone first): one date per screen, Manter / Pular + brands,
// each answer saved at once (POST admin.php action "data"), the next unanswered date slides in, the summary at the end.
// Runs against its own mock server.
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.5')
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
  ['planejamento', 'Planejamento'], ['desempenho', 'Desempenho'], ['clientes', 'Clientes']]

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


const slideIn = (page) => page.evaluate(() => {
  const t = document.querySelector('[aria-roledescription="carrossel"]')
  const i = Math.round(t.scrollLeft / t.clientWidth)
  return t.children[i]?.dataset.slide
})
const settle = (page) => page.waitForTimeout(700)

let server
let browser
try {
  server = await startAdminTestServer()
  base = server.base
  browser = await chromium.launch({ executablePath: CHROME, headless: true })

  console.log('6.5 Datas do ano (celular 360)')
  let { ctx, page, api } = await newPage(browser, 360, 780)
  await adminLogin(page)
  await page.getByRole('navigation', { name: 'Navegação' }).getByRole('link', { name: /Calendário/ }).click()
  const card = page.getByRole('link', { name: /Datas do ano/ })
  await card.getByText('0 de 37').waitFor()
  ok(true, 'Calendário: atalho "Datas do ano · 2027" com 0 de 37')
  ok(!(await broken(page)).length && await noSideScroll(page), '360 · Calendário: rótulos em uma linha, sem rolagem lateral', (await broken(page)).join(', '))
  await shot(page, '360-calendario')
  await card.click()
  await page.waitForURL('**/admin/calendario/datas')
  await page.locator('[data-slide="ano-novo"]').waitFor()
  await settle(page)
  ok(await slideIn(page) === 'ano-novo', 'abre na primeira data sem resposta (Ano Novo)')
  ok(await noSideScroll(page), 'a página não rola para o lado (só o carrossel)')
  const s1 = page.locator('[data-slide="ano-novo"]')
  const nBrands = await s1.locator('button[aria-pressed]').count() - 1
  ok(await s1.locator('button[aria-pressed="true"]').count() === nBrands + 1, `feriado: começa com todas as ${nBrands} marcas marcadas`)
  ok(!(await broken(page)).length, '360 · slide: rótulos em uma linha', (await broken(page)).join(', '))
  await shot(page, '360-datas-slide')
  api.length = 0
  await s1.getByRole('button', { name: 'Manter' }).click()
  await page.locator('[data-n="done"]', { hasText: '1' }).waitFor()
  await settle(page)
  const p1 = api.find((r) => r.method === 'POST' && r.url.includes('admin.php'))
  const b1 = p1 && JSON.parse(p1.body)
  ok(b1?.action === 'data' && b1.id === 'ano-novo' && b1.decision === 'manter' && b1.brands.length === nBrands, 'Manter → POST data {ano-novo, manter, todas as marcas}', p1?.body)
  ok(await slideIn(page) === 'carnaval', 'a próxima data entra sozinha (Carnaval)')

  api.length = 0
  await page.locator('[data-slide="carnaval"]').getByRole('button', { name: 'Pular' }).click()
  await page.locator('[data-n="done"]', { hasText: '2' }).waitFor()
  await settle(page)
  const b2 = JSON.parse(api.find((r) => r.method === 'POST').body)
  ok(b2.decision === 'pular' && b2.brands.length === 0, 'Pular → POST {pular, sem marcas}')

  const s3 = page.locator('[data-slide="dia-da-mulher"]')
  ok(await slideIn(page) === 'dia-da-mulher', 'depois: Dia da Mulher')
  ok(await s3.locator('button[aria-pressed="true"]').count() === 0 && await s3.getByRole('button', { name: 'Manter' }).isDisabled(),
    'data comemorativa: nenhuma marca marcada e "Manter" espera uma marca')
  await s3.locator('button[aria-pressed]').nth(1).click()
  ok(await s3.getByRole('button', { name: 'Manter' }).isEnabled(), 'uma marca tocada → "Manter" liberado')
  api.length = 0
  await s3.getByRole('button', { name: 'Manter' }).click()
  await page.locator('[data-n="done"]', { hasText: '3' }).waitFor()
  await settle(page)
  const b3 = JSON.parse(api.find((r) => r.method === 'POST').body)
  ok(b3.id === 'dia-da-mulher' && b3.brands.length === 1, 'Manter com 1 marca → POST com essa marca')

  await page.getByRole('button', { name: 'Data anterior' }).click() // 780 px tall: the ‹ › row shows
  await settle(page)
  ok(await slideIn(page) === 'dia-da-mulher' && await s3.getByText('✓ Mantida para 1 marca').isVisible(), '‹ volta: "✓ Mantida para 1 marca"')
  // swipe with a finger: scroll the carousel by one screen
  await page.locator('[aria-roledescription="carrossel"]').evaluate((t) => t.scrollBy({ left: t.clientWidth }))
  await settle(page)
  ok(await slideIn(page) === 'dia-do-consumidor', 'arrastar para o lado → próxima data')

  await page.locator('[aria-roledescription="carrossel"]').evaluate((t) => t.scrollTo({ left: t.scrollWidth }))
  await settle(page)
  const res = page.locator('[data-slide="resumo"]')
  ok(await slideIn(page) === 'resumo', 'o último slide é o Resumo')
  const n = async (l) => (await res.locator(`[data-n="${l}"]`).innerText()).trim()
  ok(await n('Mantidas') === '2' && await n('Puladas') === '1' && await n('Faltam') === '34', 'Resumo: 2 mantidas · 1 pulada · faltam 34')
  ok(await res.getByRole('list', { name: 'Datas mantidas' }).locator('li').count() === 2, 'Resumo lista as 2 mantidas')
  ok(!(await broken(page)).length, '360 · Resumo: rótulos em uma linha', (await broken(page)).join(', '))
  await shot(page, '360-datas-resumo')
  const salvar = res.getByRole('button', { name: 'Salvar 2 mudanças no Notion' })
  ok(await salvar.isVisible() && await res.getByText('Vai para o Notion, em "Datas especiais"').isVisible(), 'Resumo: "Salvar 2 mudanças no Notion" + onde vai')
  api.length = 0
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('admin.php') && r.request().method() === 'POST'),
    salvar.click(),
  ])
  await res.locator('[data-n="saved"]').waitFor()
  const ps = JSON.parse(api.find((r) => r.method === 'POST').body)
  ok(ps.action === 'datas_salvar' && api.filter((r) => r.method === 'POST').length === 1, 'tocar → um POST datas_salvar')
  ok((await res.locator('[data-n="saved"]').innerText()) === 'Tudo salvo no Notion ✓' && (await res.locator('[data-n="save-result"]').innerText()) === 'Notion: 2 novas.',
    'depois: "Tudo salvo no Notion ✓" e "Notion: 2 novas."')
  ok(!(await broken(page)).length, '360 · Resumo salvo: rótulos em uma linha', (await broken(page)).join(', '))
  await shot(page, '360-datas-salvo')
  await res.getByRole('button', { name: 'Próxima sem resposta' }).click()
  await settle(page)
  ok(await slideIn(page) === 'dia-do-consumidor', '"Próxima sem resposta" → Dia do Consumidor')

  await page.reload()
  await page.locator('[data-slide="ano-novo"]').waitFor()
  await settle(page)
  ok(await slideIn(page) === 'dia-do-consumidor' && (await page.locator('[data-n="done"]').innerText()) === '3', 'recarregar: as respostas ficaram salvas e abre na próxima sem resposta')
  ok((await page.locator('[data-slide="resumo"] [data-n="saved"]').textContent()) === 'Tudo salvo no Notion ✓', 'recarregar: continua "Tudo salvo no Notion ✓"')
  await ctx.close()

  console.log('6.5 Metas e conflitos (celular 360)')
  ;({ ctx, page, api } = await newPage(browser, 360, 780))
  await adminLogin(page)
  await page.goto(`${base}/admin/clientes`)
  const teste = page.locator('li[data-brand="0000000000000000000000000000d101"]')
  await teste.waitFor()
  ok((await teste.locator('[data-meta]').innerText()) === '3', 'Clientes: Teste com meta de 3 posts por semana')
  const cafe = page.locator('li[data-brand="0000000000000000000000000000d104"]')
  ok((await cafe.locator('[data-meta]').innerText()) === '—' && await cafe.getByText('Posts por semana · sem meta').isVisible() && await cafe.getByRole('button', { name: /Menos posts/ }).isDisabled(), 'marca sem meta: "sem meta", e "−" parado')
  api.length = 0
  await Promise.all([
    page.waitForResponse((r) => r.url().includes('admin.php') && r.request().method() === 'POST'),
    teste.getByRole('button', { name: /Mais posts/ }).click(),
  ])
  const pm = JSON.parse(api.find((r) => r.method === 'POST').body)
  ok(pm.action === 'meta' && pm.brand === '0000000000000000000000000000d101' && pm.perWeek === 4 && (await teste.locator('[data-meta]').innerText()) === '4', '"+" → POST meta 4 → mostra 4')
  ok(!(await broken(page)).length && await noSideScroll(page), '360 · Clientes: rótulos em uma linha, sem rolagem lateral', (await broken(page)).join(', '))
  await shot(page, '360-clientes-metas')
  await page.goto(`${base}/admin/precisa`)
  await page.locator('[data-needs] li[data-kind]').first().waitFor()
  const cota = page.locator('[data-needs] li[data-kind="cota"]')
  ok(await cota.count() === 2 && await cota.first().getByText('Meta da semana').isVisible() && /\/admin\/planejamento\?marca=[0-9a-f]{32}&mes=2026-12&semana=2026-12-07$/.test(await cota.first().getByRole('link').getAttribute('href')),
    'Precisa de você: 2 cartões "Meta da semana" que abrem aquela semana no Planejamento')
  const ag = page.locator('[data-needs] li[data-kind="conflito"]', { hasText: 'Choca com a sua agenda' })
  ok(await ag.count() === 1, 'Precisa de você: gravação × agenda ("Choca com a sua agenda")')
  ok(await page.locator('[data-needs] li[data-kind="conflito"]', { hasText: 'quase no mesmo horário' }).count() === 1, 'Precisa de você: dois posts da mesma marca quase no mesmo horário')
  await shot(page, '360-precisa-conflitos')
  await ctx.close()

  console.log('6.5 Calendário (celular 360)')
  ;({ ctx, page, api } = await newPage(browser, 360, 780))
  await adminLogin(page)
  await page.goto(`${base}/admin/calendario`)
  const title = page.locator('[data-title]')
  await title.waitFor()
  await settle(page)
  const cur = () => page.locator('[aria-roledescription="carrossel"] > article:not([aria-hidden="true"])')
  ok((await title.innerText()) === '7 dez – 13 dez', `abre na semana de hoje (${await title.innerText()})`)
  ok(await cur().locator('section[data-day]').count() === 7 && await cur().locator('section[data-day="2026-12-08"]').getByText('Hoje', { exact: true }).isVisible(),
    'a semana: 7 dias, hoje marcado')
  ok(await cur().locator('li[data-type="post"]').count() > 0 && await cur().locator('li[data-type="gravacao"]').count() > 0, 'publicações e gravações no dia certo')
  const prog = cur().locator('li[data-progress="0000000000000000000000000000d101"]')
  ok(/\d+ de 4 posts · (\d+ a mais|faltam? \d+|na meta ✓)/.test((await prog.innerText()).replace(/\s+/g, ' ')), 'meta escrita: "N de 4 posts · X a mais / faltam X"', await prog.innerText())
  const semMeta = cur().locator('li[data-progress="0000000000000000000000000000d104"]')
  ok(!(await semMeta.count()) || ((await semMeta.innerText()).includes('sem meta') && await semMeta.locator('.rounded-full').count() === 0), 'cliente sem meta: "sem meta", sem barra')
  ok(!(await broken(page)).length && await noSideScroll(page), '360 · Calendário: rótulos em uma linha, sem rolagem lateral', (await broken(page)).join(', '))
  await shot(page, '360-calendario-semana')
  await page.getByRole('button', { name: 'Próxima semana' }).click()
  await settle(page)
  ok((await title.innerText()) === '14 dez – 20 dez', '› → próxima semana')
  const clashRow = cur().locator('li[data-clash]')
  ok(await clashRow.count() === 1 && (await clashRow.innerText()).includes('Teste: estúdio') && await clashRow.getByText('Conflito').isVisible()
    && await cur().locator('li[data-type="agenda"]', { hasText: 'Dentista' }).count() === 1, 'gravação × "Dentista" da sua agenda: em vermelho, com "Conflito"')
  await shot(page, '360-calendario-conflito')
  await page.locator('[aria-roledescription="carrossel"]').evaluate((t) => t.scrollBy({ left: t.clientWidth * 2 }))
  await settle(page)
  ok((await title.innerText()) === '28 dez – 3 jan' && await cur().locator('li[data-type="data"]', { hasText: 'Ano Novo' }).count() === 1,
    'arrastar → semana do Ano Novo, com a data mantida na revisão')
  await page.getByRole('button', { name: 'Hoje' }).click()
  await settle(page)
  ok((await title.innerText()) === '7 dez – 13 dez', '"Hoje" volta para esta semana')
  await page.getByRole('button', { name: 'Dia', exact: true }).click()
  await settle(page)
  ok((await title.innerText()) === 'Terça, 8 dez', `Dia: um dia por tela, começa hoje (${await title.innerText()})`)
  await page.getByRole('button', { name: 'Próximo dia' }).click()
  await settle(page)
  ok((await title.innerText()) === 'Quarta, 9 dez' && await cur().locator('li[data-type="gravacao"]').count() >= 1, '› → quarta, com a gravação do dia')
  ok(!(await broken(page)).length && await noSideScroll(page), '360 · Dia: rótulos em uma linha, sem rolagem lateral', (await broken(page)).join(', '))
  await shot(page, '360-calendario-dia')
  ok(await page.getByRole('group', { name: 'Ver por' }).getByRole('button').allInnerTexts().then((t) => t.join(' · ')) === 'Dia · Semana · Mês', 'botões Dia · Semana · Mês')
  await page.getByRole('button', { name: 'Mês', exact: true }).click()
  await settle(page)
  ok((await title.innerText()) === 'Dezembro 2026', `Mês: abre no mês de hoje (${await title.innerText()})`)
  const today = cur().locator('[data-cell="2026-12-08"] > span').first()
  ok(await cur().locator('[data-cell]').count() % 7 === 0 && (await today.getAttribute('class')).includes('bg-signal'), 'Mês: grade de 7 colunas, hoje com círculo vermelho')
  const c17 = cur().locator('[data-cell="2026-12-17"]')
  ok((await c17.getAttribute('aria-label')).includes('com conflito') && await c17.locator('[data-count-type="conflito"]').count() === 1 && (await c17.locator('[data-count-type="gravacao"]').innerText()) === '1', 'dia 17: marca de conflito (gravação × Dentista)')
  ok(!(await broken(page)).length && await noSideScroll(page), '360 · Mês: sem rolagem lateral', (await broken(page)).join(', '))
  const w = page.locator('[aria-roledescription="carrossel"] > article:not([aria-hidden="true"]) [data-written]')
  const l17 = w.locator('[data-line="2026-12-17"]')
  ok(/\d+ publicações/.test(await w.locator('[data-total]').innerText()) && (await l17.innerText()).replace(/\s+/g, ' ').includes('1 conflito 1 gravação sua agenda'),
    'Mês: "Neste mês" escrito, uma linha por dia (17: 1 conflito · 1 gravação · sua agenda)', await l17.innerText())
  ok(await cur().getByRole('list', { name: 'Legenda' }).locator('svg').count() >= 5, 'legenda com ícones e palavras')
  await shot(page, '360-calendario-mes')
  await l17.click()
  await page.getByRole('dialog').waitFor()
  ok(await page.getByRole('dialog').getByText('Dentista').isVisible(), 'tocar na linha escrita → abre o dia')
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).last().click()
  await c17.click()
  const sheet = page.getByRole('dialog')
  await sheet.waitFor()
  ok(await sheet.locator('li[data-clash]').count() === 1 && await sheet.getByText('Dentista').isVisible(), 'tocar no dia → folha com os itens do dia, conflito em vermelho')
  await shot(page, '360-calendario-mes-dia')
  await sheet.getByRole('button', { name: 'Ver este dia' }).click()
  await settle(page)
  ok((await title.innerText()) === 'Quinta, 17 dez' && await page.getByRole('button', { name: 'Dia', exact: true }).getAttribute('aria-pressed') === 'true', '"Ver este dia" → Dia, no dia 17')
  await page.getByRole('button', { name: 'Mês', exact: true }).click()
  await settle(page)
  await page.getByRole('button', { name: 'Próximo mês' }).click()
  await settle(page)
  ok((await title.innerText()) === 'Janeiro 2027' && (await cur().locator('[data-cell="2027-01-01"]').locator('[data-count-type="data"]').count()) === 1, '› → Janeiro 2027, com o Ano Novo marcado como data especial')
  await ctx.close()
  for (const [w, h] of [[320, 640], [1440, 900]]) {
    ;({ ctx, page, api } = await newPage(browser, w, h))
    await adminLogin(page)
    await page.goto(`${base}/admin/calendario`)
    await page.locator('[data-title]').waitFor()
    await settle(page)
    ok(!(await broken(page)).length && await noSideScroll(page), `${w} · Calendário: rótulos em uma linha, sem rolagem lateral`, (await broken(page)).join(', '))
    if (w === 1440) {
      const tops = await cur().locator('section[data-day]').evaluateAll((ls) => ls.map((l) => Math.round(l.getBoundingClientRect().top)))
      const xs = Math.max(...tops) - Math.min(...tops) <= 2 && tops.length === 7 ? 1 : 2
      await page.getByRole('button', { name: 'Mês', exact: true }).click()
      await settle(page)
      await shot(page, '1440-calendario-mes')
      ok(!(await broken(page)).length && await noSideScroll(page), '1440 · Mês: sem rolagem lateral', (await broken(page)).join(', '))
      ok((await cur().locator('[data-cell="2026-12-17"]').innerText()).includes('Teste: estúdio'), '1440 · Mês: os títulos aparecem dentro do dia')
      await page.getByRole('button', { name: 'Semana', exact: true }).click()
      await settle(page)
      ok(xs === 1 && await page.getByRole('button', { name: 'Tela cheia' }).isVisible(), 'computador: a semana em 7 colunas lado a lado, com "Tela cheia"', `linhas ${xs}: ${tops}`)
    }
    await shot(page, `${w}-calendario`)
    await ctx.close()
  }

  for (const w of [320, 1440]) {
    console.log(`${w} px`)
    ;({ ctx, page, api } = await newPage(browser, w, w < 1024 ? 640 : 900))
    await adminLogin(page)
    await page.goto(`${base}/admin/calendario/datas`)
    await page.locator('[data-slide="ano-novo"]').waitFor()
    await settle(page)
    const bad = await broken(page)
    ok(!bad.length && await noSideScroll(page), `${w} · Datas: rótulos em uma linha, sem rolagem lateral`, bad.join(', '))
    const box = await page.getByRole('button', { name: 'Manter' }).first().boundingBox()
    const vh = page.viewportSize().height
    const nav = w < 1024 ? await page.getByRole('navigation', { name: 'Navegação' }).boundingBox() : null
    ok(box && box.y + box.height <= (nav ? nav.y : vh), `${w} · "Manter" visível sem rolar, acima das abas`, JSON.stringify({ box, nav }))
    const dateBox = await page.locator('[data-slide="ano-novo"] p.tabular-nums').boundingBox()
    const chipsTop = (await page.locator('[data-slide="ano-novo"]').getByText('Para quais marcas?').boundingBox()).y
    ok(dateBox && dateBox.y + dateBox.height <= chipsTop, `${w} · a data aparece inteira, acima das marcas`, JSON.stringify({ dateBox, chipsTop }))
    if (w === 1440) {
      const first = await slideIn(page)
      await page.keyboard.press('ArrowRight')
      await settle(page)
      ok(await slideIn(page) !== first, 'computador: seta → passa para a próxima data')
    }
    await shot(page, `${w}-datas`)
    await ctx.close()
  }

  console.log('Sessão de cliente')
  ;({ ctx, page, api } = await newPage(browser, 360))
  const r = await ctx.request.get(`${base}/api/admin.php?view=datas`)
  ok(r.status() === 401, 'sem login de admin → 401')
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
