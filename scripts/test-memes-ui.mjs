// npm run test:memes-ui — 6.9.2 Memes in Planejamento: ask for a search, wait, judge, fill the empty weeks. Own mock server.
import { existsSync, mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_PIN } from './fixtures-data.mjs'

const OUT = join('docs', 'screens', '6.9.2')
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
mkdirSync(OUT, { recursive: true })
let fails = 0
const ok = (cond, name, extra = '') => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}${!cond && extra ? `  [${extra}]` : ''}`) }
const shot = async (page, name) => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); await page.screenshot({ path: join(OUT, `${name}.png`) }) }
const broken = (page) => page.evaluate(() => {
  const out = []
  const root = document.querySelector('[role="dialog"]') ?? document.querySelector('main') ?? document.body
  if (document.scrollingElement.scrollWidth > document.scrollingElement.clientWidth + 1) out.push('rola para o lado')
  for (const b of root.querySelectorAll('button, a, input, select, summary')) {
    if (!b.offsetParent) continue
    const r = (b.matches('input[type=checkbox]') ? b.closest('label') ?? b : b).getBoundingClientRect()
    if (r.height < 39.5) out.push(`"${(b.innerText || b.getAttribute('aria-label') || b.tagName).slice(0, 30)}" ${Math.round(r.height)}px`)
    if (b.tagName === 'BUTTON' && b.scrollWidth > b.clientWidth + 1) out.push(`"${b.innerText.slice(0, 30)}" cortado`)
  }
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = tw.nextNode(); n; n = tw.nextNode()) {
    const e = n.parentElement
    if (n.textContent.trim() && e.offsetParent && !e.closest('[data-logo]') && parseFloat(getComputedStyle(e).fontSize) < 12) out.push(`"${n.textContent.trim().slice(0, 20)}" menor que 12px`)
  }
  return out
})
const whole = async (page, name) => { const b = await broken(page); ok(!b.length, `${name}: nada cortado ou pequeno`, b.join(', ')) }

let base
async function open(browser, width, height) {
  const phone = width < 1024
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: phone ? 2 : 1, isMobile: phone, hasTouch: phone, locale: 'pt-BR', serviceWorkers: 'block' })
  await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00'))
  await ctx.route(/youtube-nocookie|tiktok\.com|instagram\.com/, (r) => r.fulfill({ contentType: 'text/html', body: '<body style="background:#01224D">' })) // no real player in the test
  const page = await ctx.newPage()
  page.setDefaultTimeout(8000)
  page.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
  const posts = []
  ctx.on('request', (r) => { if (r.url().includes('/api/admin.php') && r.method() === 'POST') posts.push(JSON.parse(r.postData())) })
  await page.goto(`${base}/a/MockAdminTokenBruno0000000000000`)
  for (const d of MOCK_PIN) await page.getByRole('button', { name: d, exact: true }).click()
  await page.waitForURL('**/admin')
  await page.goto(`${base}/admin/planejamento`)
  await page.locator('[data-week="2027-01-04"]').waitFor()
  return { ctx, page, posts }
}

let server
let browser
try {
  server = await startAdminTestServer()
  base = server.base
  browser = await chromium.launch({ executablePath: CHROME, headless: true })

  for (const [w, h] of [[320, 640], [1440, 900]]) {   // before anything changes
    const o = await open(browser, w, h)
    await o.page.locator('[data-ideia]').first().waitFor()
    await whole(o.page, `${w} ideias`)
    await o.page.locator('[aria-label="Memes"]').scrollIntoViewIfNeeded()
    await shot(o.page, `${w}-ideias`)
    await o.page.getByRole('button', { name: 'Buscar mais memes' }).click()
    await whole(o.page, `${w} busca`)
    await shot(o.page, `${w}-busca`)
    await o.ctx.close()
  }

  console.log('Links que tocam aqui')
  {
    const { clipe } = await import(`data:text/javascript,${encodeURIComponent(readFileSync('src/components/Clipe.jsx', 'utf8').match(/export function clipe[\s\S]*?\n}\n/)[0])}`)
    const yes = { 'https://youtu.be/EXEMPLO0001?si=x': 'youtube', 'https://www.youtube.com/watch?v=EXEMPLO0001&t=3': 'youtube', 'https://m.youtube.com/shorts/EXEMPLO0001': 'youtube', 'https://www.instagram.com/reel/ABCdef_12-3/?igsh=x': 'instagram',
      'https://www.instagram.com/p/ABCdef123/': 'instagram', 'https://www.instagram.com/teste/reel/ABCdef123/': 'instagram', 'https://www.tiktok.com/@te.ste/video/1234567890?q=1': 'tiktok' }
    ok(Object.entries(yes).every(([l, r]) => clipe(l)?.rede === r), 'YouTube, TikTok e Instagram, com o lixo do link ou sem')
    ok(['https://vm.tiktok.com/abc/', 'https://www.instagram.com/teste/', 'https://youtube.com.mau.com/shorts/EXEMPLO0001', 'http://youtu.be/EXEMPLO0001', 'javascript:alert(1)', 'https://drive.google.com/file/d/x', ''].every((l) => clipe(l) === null), 'link curto, perfil ou site estranho nunca vira player')
  }

  console.log('Escolher (390)')
  const { ctx, page, posts } = await open(browser, 390, 844)
  const row = page.locator('[data-n="memes"]')
  await row.getByText('3 ideias para escolher').waitFor()
  const dlg = page.locator('section[aria-label="Memes"]')
  const idea = (n) => dlg.locator(`[data-ideia="00000000000000d${n}"]`)
  ok(await dlg.locator('[data-ideia]').count() === 3 && await idea(1).getByText('Atendente apaga a luz').isVisible() && await page.getByRole('dialog').count() === 0,
    'as ideias com o roteiro inteiro, na própria página, sem tocar em nada')
  const pic = idea(1).locator('img')
  await pic.scrollIntoViewIfNeeded()
  await pic.evaluate((i) => i.decode())
  ok(await pic.evaluate((i) => i.naturalWidth > 0) && await page.locator('iframe').count() === 0, 'cada ideia tem a capa; nenhum vídeo carrega antes do toque')
  const see = (n) => idea(n).getByRole('button', { name: 'Ver o vídeo de referência' })
  const src = (n) => idea(n).locator('iframe').getAttribute('src')
  await see(1).click()
  ok(await src(1) === 'https://www.tiktok.com/player/v1/1000001?autoplay=1&rel=0', 'tocar na capa toca o TikTok no próprio cartão')
  await whole(page, '390 vídeo aberto')
  await idea(1).evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await shot(page, '390-video')
  await see(3).click()
  await idea(3).locator('iframe').waitFor()
  ok(await idea(3).locator('img').count() === 0 && (await src(3)).startsWith('https://www.youtube-nocookie.com/embed/EXEMPLO0001?') && await page.locator('iframe').count() === 1, 'YouTube também, mesmo sem capa; abrir um fecha o outro')
  await see(2).click()
  await idea(2).getByRole('button', { name: 'Vídeo 2' }).click()
  ok((await src(2)).includes('/EXEMPLO0002?') && await idea(2).getByRole('link', { name: 'Abrir no YouTube ↗' }).getAttribute('href') === 'https://www.youtube.com/shorts/EXEMPLO0002', 'ideia com dois vídeos: dá para trocar, e o original continua a um toque')
  await idea(2).getByRole('button', { name: 'Fechar vídeo' }).click()
  ok(await page.locator('iframe').count() === 0 && await see(2).isVisible(), 'fechar traz a capa de volta')
  ok(await dlg.getByText('achada no').count() === 0, 'antes do voto não diz qual buscador achou')
  ok(await dlg.getByRole('button', { name: /semanas vazias/ }).count() === 0, 'sem ideia aprovada, nada para colocar')
  await whole(page, '390 ideias')
  await dlg.scrollIntoViewIfNeeded()
  await idea(1).evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await shot(page, '390-ideias')
  await idea(1).getByRole('button', { name: 'Gostei', exact: true }).click()
  await idea(1).getByText('achada no YouTube').waitFor()
  await idea(1).getByLabel('Por quê?').fill('A última fala')
  await idea(1).getByRole('button', { name: 'Salvar' }).click()
  await idea(1).getByRole('button', { name: 'Salvo' }).waitFor()
  ok(posts.at(-1).voto === true && posts.at(-1).motivo === 'A última fala', 'o gosto e o motivo são guardados')
  await idea(2).getByRole('button', { name: 'Não gostei' }).click()
  await dlg.getByText('Não gostei (1)').waitFor()
  ok(!(await idea(2).isVisible()), 'o que não gostou sai da lista, mas dá para achar')
  await idea(3).getByRole('button', { name: 'Gostei', exact: true }).click()
  const fill = dlg.getByRole('button', { name: 'Pôr 2 ideias nas semanas vazias' })
  await fill.waitFor()
  await whole(page, '390 votadas')
  await shot(page, '390-votadas')

  console.log('Planejar')
  await idea(3).getByRole('button', { name: 'Usar numa semana' }).click()
  const form = page.getByRole('dialog', { name: 'Nova peça' })
  ok((await form.getByLabel('Ideia', { exact: true }).inputValue()).startsWith('Quatro amigas') && (await form.getByLabel('Nota só para você').inputValue()).includes('Virada:')
    && await form.getByLabel('Semana').inputValue() === '2027-01-11', 'abre a peça pronta, na primeira semana sem meme')
  await page.keyboard.press('Escape')
  await fill.click()
  await page.getByRole('status').getByText('2 memes entraram no plano, em rascunho. Falta escolher o dia.').waitFor()
  const put = posts.filter((p) => p.action === 'plano')
  ok(put.length === 2 && put[0].semana === '2027-01-11' && put[1].semana === '2027-01-18' && put.every((p) => p.formato === 'meme' && p.origem.startsWith('ideia:') && p.dia === null), 'uma por semana, só nas vazias', JSON.stringify(put.map((p) => p.semana)))
  await page.locator('[data-week="2027-01-11"] [data-piece] img').waitFor()
  await page.locator('[data-week="2027-01-18"] [data-piece]').getByText('Cliente').or(page.locator('[data-week="2027-01-18"] [data-piece]').getByText('Quatro amigas')).first().waitFor()
  ok(!posts.some((p) => p.action === 'plano_enviar'), 'nada foi para o Notion')
  await shot(page, '390-no-plano')

  console.log('Buscar')
  ok(await dlg.getByText('Já está no plano ✓').count() === 2, 'as usadas dizem que já estão no plano')
  await dlg.getByRole('button', { name: 'Buscar mais memes' }).click()
  const go = dlg.getByRole('button', { name: 'Buscar', exact: true })
  ok(await go.isDisabled() && await dlg.locator('[data-buscador="outlyr"]').isDisabled() && await dlg.locator('[data-buscador]').count() === 5, 'os 5 buscadores aparecem; os que não funcionam ainda não dão para tocar')
  await dlg.getByLabel('Tema').fill('loja de roupa, provador')
  await dlg.locator('[data-buscador="yt-dlp"]').click()
  await dlg.locator('[data-buscador="openoutlier"]').click()
  await dlg.locator('[data-buscador="tiktok-pagina"]').click()
  ok(await go.isDisabled(), 'sem buscador não busca')
  await dlg.locator('[data-buscador="tiktok-pagina"]').click()
  await dlg.getByText('Mais opções').click()
  await dlg.getByRole('radio', { name: 'Só recentes' }).check()
  await shot(page, '390-buscar')
  await go.dblclick()
  await dlg.locator('[data-busca="fila"], [data-busca="rodando"]').waitFor()
  ok(posts.filter((p) => p.action === 'memes_buscar').length === 1 && posts.at(-1).buscadores.join() === 'tiktok-pagina' && posts.at(-1).ordem === 'top-recentes', 'toque duplo pede uma vez, só com o buscador e a ordem escolhidos')
  ok(/^Você gostou de: \d+ de \d+ do /.test(await dlg.locator('[data-n="placar"]').textContent()), 'placar: quanto você gostou de cada buscador')
  ok(await dlg.getByRole('button', { name: 'Buscar mais memes' }).count() === 0, 'com uma busca aberta não dá para pedir outra')
  await shot(page, '390-buscando')
  await page.reload()
  await page.getByText(/2 minutos|de 3\)/).waitFor()
  ok(true, 'fechar e abrir a página não perde a busca')
  await row.getByText('1 ideia para escolher').waitFor({ timeout: 30000 })
  ok(true, 'a ideia nova chega sozinha, sem recarregar')

  await page.route('**/admin.php?view=memes*', async (r) => { const x = await r.fetch(); const b = await x.json(); b.pcLigado = false; b.busca = { ...b.busca, estado: 'fila', passo: 0 }; await r.fulfill({ response: x, json: b }) })
  await page.reload()
  await page.getByText('O computador está desligado. A busca começa quando ele ligar.').waitFor()
  ok(true, 'PC desligado: diz isso')
  await page.unroute('**/admin.php?view=memes*')
  await page.route('**/admin.php?view=memes*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"erro_interno","message":"x"}' }))
  await page.reload()
  await page.getByText('Memes: não foi possível carregar agora.').waitFor()
  ok(await page.locator('[data-week]').count() === 4, 'memes fora do ar não derrubam o planejamento')
  await ctx.close()
} catch (e) {
  fails++
  console.error(e)
} finally {
  await browser?.close()
  await server?.close?.()
}
console.log(fails ? `\n✗ ${fails} falha(s).` : '\n✓ Memes (tela): tudo passou.')
process.exit(fails ? 1 : 0)
