// npm run test:labels → every button / pill label stays on ONE line and is never cut, on every screen with actions,
// at 412, 390, 375, 360 and 320 px (mock API, installed Chrome). Added in the 2.4 review: at 360 px "Confirmar aprovação"
// (2.2) and "Enviar sugestão" (2.3) used to break onto two lines inside the pill. Two buttons that don't fit side by side
// stack instead (flex-wrap), which is fine; a label on two lines is not.
import { spawn, execSync } from 'node:child_process'
import { chromium } from 'playwright-core'
import { MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const PORT = 5197
const BASE = `http://localhost:${PORT}/painel`
const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
].find((p) => { try { execSync(`if exist "${p}" (exit 0) else (exit 1)`, { shell: 'cmd.exe' }); return true } catch { return false } })
const vite = spawn('npx', ['vite', '--mode', 'mock', '--port', String(PORT), '--strictPort', '--bypass-lock'], { shell: true, stdio: 'ignore' })
const stop = () => { try { execSync(`taskkill /pid ${vite.pid} /T /F`, { stdio: 'ignore' }) } catch { /* gone */ } }
const id = (s) => s.padStart(32, '0')

let fails = 0
const ok = (cond, name) => { if (!cond) fails++; console.log(`${cond ? '  ✓' : '  ✗'} ${name}`) }

/** Buttons and pill links whose TEXT runs on more than one line, or is cut. Icons / dots inside don't count. */
const broken = (p) => p.evaluate(() => [...document.querySelectorAll('button:not([data-cell]), a.rounded-full')]
  .filter((b) => b.offsetParent && b.innerText.trim())
  .map((b) => {
    const lines = new Set()
    const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT)
    for (let n = tw.nextNode(); n; n = tw.nextNode()) {
      if (!n.textContent.trim() || n.parentElement.closest('[data-logo]')) continue // a logo's initials are a picture
      const r = document.createRange()
      r.selectNodeContents(n)
      for (const x of r.getClientRects()) if (x.width > 1) lines.add(Math.round(x.bottom))
    }
    return { text: b.innerText.trim().split(String.fromCharCode(10)).join(' '), lines: lines.size, cut: b.scrollWidth > b.clientWidth + 1 }
  })
  .filter((x) => x.lines > 1 || x.cut)
  .map((x) => `"${x.text}" ${x.cut ? 'cortado' : `em ${x.lines} linhas`}`))

async function check(p, width, screen) {
  const bad = await broken(p)
  ok(!bad.length, `${width} px · ${screen}${bad.length ? `: ${bad.join(', ')}` : ''}`)
}

try {
  for (let i = 0; i < 180; i++) { try { if ((await fetch(`${BASE}/`)).ok) break } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)) }
  const browser = await chromium.launch({ executablePath: CHROME, headless: true })
  for (const width of [412, 390, 375, 360, 320]) {
    const ctx = await browser.newContext({ viewport: { width, height: 760 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR' })
    await ctx.clock.setFixedTime(new Date('2026-12-08T10:05:00-03:00')) // the mock's day
    const p = await ctx.newPage()
    p.on('pageerror', (e) => { fails++; console.error('  [erro na página]', e.message) })
    await p.goto(`${BASE}/c/${MOCK_LINK_TOKEN}`)
    for (const d of MOCK_PIN) await p.getByRole('button', { name: d, exact: true }).click()
    await p.waitForURL('**/semana')
    await p.waitForLoadState('networkidle')
    await check(p, width, 'Semana')
    await p.goto(`${BASE}/post/${id('a102')}`)
    await p.getByRole('button', { name: 'Aprovar', exact: true }).click()
    await check(p, width, 'post: aprovar')
    await p.getByRole('button', { name: 'Cancelar' }).click()
    await p.getByRole('button', { name: 'Pedir ajuste' }).click()
    await check(p, width, 'post: pedir ajuste')
    await p.goto(`${BASE}/sugestoes`)
    await p.getByRole('button', { name: /Nova sugestão/ }).click()
    await check(p, width, 'nova sugestão')
    await p.goto(`${BASE}/gravacao/nova`)
    await p.locator('#pedido-text').waitFor()
    await check(p, width, 'sugerir gravação')
    await p.goto(`${BASE}/gravacao/${id('c102')}`)
    await p.getByRole('button', { name: 'Pedir remarcação' }).click()
    await check(p, width, 'gravação: pedir remarcação')
    await p.goto(`${BASE}/conta`)
    await p.getByRole('heading').first().waitFor()
    await check(p, width, 'Conta')
    await ctx.close()
  }
  await browser.close()
} catch (e) {
  fails++
  console.error('✗', e.message.split('\n')[0])
} finally {
  stop()
}
console.log(fails ? `\n✗ ${fails} falha(s)` : '\n✓ Nenhum rótulo quebrado em 412 / 390 / 375 / 360 / 320 px')
process.exit(fails ? 1 : 0)
