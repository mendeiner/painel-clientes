// npm run test:avisos-ui → step 4.1 in a real browser, against the MOCK API (fake Teste data, no Notion).
// Starts `vite --mode mock` on port 5199, drives the installed Chrome (playwright-core) at phone size and checks:
// the Andamento board (first tab), the approval banner, the bell + its number, the Avisos page, and Aprovar → Desfazer.
// Also the pure text rules of src/lib/avisos.js. Screenshots go to docs/screens/4.1/ (gitignored).
import { spawn, execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'
import { groupNews, newsText, shortWhen, undoLeft } from '../src/lib/avisos.js'

const OUT = join('docs', 'screens', '4.1')
const PORT = 5199
const BASE = `http://localhost:${PORT}/painel`
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => { try { execSync(`if exist "${p}" (exit 0) else (exit 1)`, { shell: 'cmd.exe' }); return true } catch { return false } })
const id = (s) => s.padStart(32, '0')

let fails = 0
const ok = (cond, name) => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}`) }

console.log('Regras de texto (src/lib/avisos.js)')
ok(shortWhen('2026-12-11T12:00:00-03:00') === 'Sex 11/12 · 12:00', 'shortWhen com hora')
ok(shortWhen('2026-12-12') === 'Sáb 12/12', 'shortWhen só o dia')
const g = groupNews([{ at: '2026-12-08T08:00:00-03:00' }, { at: '2026-12-08T07:00:00-03:00' }, { at: '2026-12-07T19:40:00-03:00' }, { at: '2026-12-02T09:30:00-03:00' }], '2026-12-08')
ok(g.map((x) => `${x.label}:${x.items.length}`).join('|') === 'Hoje:2|Ontem:1|Quarta, 2 de dezembro:1', 'groupNews: Hoje / Ontem / data')
ok(newsText({ kind: 'respondido', detail: 'manter', item: { id: 'x', title: 'T', start: '2026-12-09T14:00:00-03:00' } }).title === 'O Bruno manteve a data da gravação', 'respondido "manter"')
ok(newsText({ kind: 'sugestao', detail: 'nao_desta_vez', item: { id: 'x', title: 'T' } }).to === '/sugestoes', 'sugestão abre Sugestões')
ok(undoLeft(1_000_000, 1_000_000 + 18_500) === 42 && undoLeft(1_000_000, 1_000_000 + 61_000) === 0 && undoLeft(null) === 0, 'undoLeft: 60 s')

mkdirSync(OUT, { recursive: true })
const vite = spawn('npx', ['vite', '--mode', 'mock', '--port', String(PORT), '--strictPort', '--bypass-lock'], { shell: true, stdio: 'ignore' })
const stop = () => { try { execSync(`taskkill /pid ${vite.pid} /T /F`, { stdio: 'ignore' }) } catch { /* gone */ } }
let page
async function shot(name) {
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(300)
  await page.screenshot({ path: join(OUT, `iphone-${name}.png`), fullPage: true })
}
const bell = () => page.locator('header a[href$="/avisos"]')

try {
  for (let i = 0; i < 180; i++) {
    try { if ((await fetch(`${BASE}/`)).ok) break } catch { /* not yet */ }
    await new Promise((r) => setTimeout(r, 500))
  }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR' })
  page = await ctx.newPage()
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })

  await page.goto(`${BASE}/c/${MOCK_LINK_TOKEN}`)
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/semana')

  console.log('Andamento (primeira aba)')
  await page.getByText('Seus posts', { exact: true }).waitFor()
  ok(await page.getByRole('link', { name: /Andamento/ }).count() === 1, 'aba "Andamento" no lugar de "Semana"')
  const etapas = page.getByRole('group', { name: 'Colunas' }).getByRole('button')
  ok(await etapas.count() === 5, '5 colunas')
  ok(await etapas.nth(2).getAttribute('aria-label') === 'Para aprovar: 2' && await etapas.nth(2).getAttribute('aria-pressed') === 'true' && await page.getByRole('region', { name: 'Para aprovar' }).getByRole('link').count() === 4, 'coluna Para aprovar: conta 2, como o aviso; a lista tem também o aprovado e o ajuste')
  ok(await page.getByText('Próximas gravações').count() === 1, 'Próximas gravações')
  ok(await page.getByText('Teste: virada').count() >= 1, 'gravação dos próximos 14 dias aparece')
  ok(await page.getByText('Aguardando confirmação').count() === 1, '"Aguardando confirmação" mudou para cá')
  ok(await page.getByRole('link', { name: 'Sugerir uma gravação' }).count() === 0, '"Quer gravar algo?" removido (Bruno 2026-12-21)')
  await bell().filter({ hasText: '2' }).waitFor()
  ok((await bell().getAttribute('aria-label')).includes('2 posts esperando'), 'sino: 2')
  ok(await page.getByRole('link', { name: /Posts esperando sua aprovação/ }).count() === 1, 'banner de aprovação')
  await shot('andamento')
  await etapas.nth(4).click()
  ok(await etapas.nth(4).getAttribute('aria-pressed') === 'true' && await page.getByRole('region', { name: 'Publicado' }).isVisible() && !(await page.getByRole('region', { name: 'Para aprovar' }).isVisible()), 'chip leva à coluna Publicado')
  await shot('andamento-publicado')

  console.log('Avisos')
  await bell().click()
  await page.waitForURL('**/avisos')
  await page.getByText('Para responder · 2').waitFor()
  ok(await page.getByText('Hoje', { exact: true }).count() === 1 && await page.getByText('Ontem', { exact: true }).count() === 1, 'novidades por dia')
  ok(await page.getByText('Gravação em 2 dias').count() === 1, 'lembrete')
  ok(await page.getByText('O Bruno confirmou sua gravação').count() === 1, 'resposta do Bruno')
  ok(await page.getByText('Sua sugestão vai virar post').count() === 1, 'sugestão respondida')
  ok(await page.getByText('Teste: antigo').count() === 0, 'mais de 30 dias: fora')
  ok(await page.getByText('Teste B: post').count() === 0, 'de outro cliente: fora')
  ok(await page.getByRole('link', { name: /Ver post publicado/ }).count() === 1, 'publicado: link para o post')
  await shot('avisos')

  console.log('Aprovar → Desfazer')
  await page.goto(`${BASE}/post/${id('a102')}`)
  await page.getByRole('button', { name: 'Aprovar' }).click()
  await page.getByRole('button', { name: 'Confirmar aprovação' }).click()
  await page.getByRole('button', { name: /Desfazer/ }).waitFor()
  await bell().filter({ hasText: '1' }).waitFor()
  ok(true, 'depois de aprovar: Desfazer aparece e o sino vai para 1')
  await shot('desfazer')
  await page.getByRole('button', { name: /Desfazer/ }).click()
  await page.getByText('Resposta desfeita').waitFor()
  ok(await page.getByRole('button', { name: 'Aprovar' }).count() === 1, 'desfeito: botões de aprovação de volta')
  await bell().filter({ hasText: '2' }).waitFor()
  ok(true, 'sino volta para 2')
  await shot('desfeito')

  console.log('Mês continua')
  await page.getByRole('link', { name: /Mês/ }).click()
  await page.waitForURL('**/mes')
  await page.getByText('Neste mês').waitFor()
  const dia10 = page.locator('[data-line="2026-12-10"]')
  ok((await dia10.innerText()).replace(/\s+/g, ' ').includes('1 para aprovar 6 publicações 6 stories'), 'mês escrito: uma linha por dia, com palavras', await dia10.innerText())
  ok(await dia10.locator('[data-logo]').count() === 3, 'e os logos das marcas do dia')
  ok((await page.locator('[data-total]').innerText()).replace(/\s+/g, ' ').includes('2 para aprovar 4 gravações'), 'totais do mês (gravação que vira a noite conta uma vez)')
  ok(await page.getByRole('list', { name: 'Legenda' }).locator('svg').count() === 4, 'legenda com ícones')
  await dia10.click()
  await page.getByRole('dialog').getByText('Teste Loja: post do dia').waitFor()
  await page.getByRole('dialog').getByRole('button', { name: 'Fechar' }).click()
  ok(true, 'Mês abre')

  await browser.close()
} catch (e) {
  fails++
  console.error('  ✗ parou:', e.message)
} finally {
  stop()
}
console.log(fails ? `\n${fails} falha(s).` : '\nTudo certo.')
process.exit(fails ? 1 : 0)
