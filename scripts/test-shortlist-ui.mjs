import assert from 'node:assert/strict'
import { existsSync, mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { MOCK_PIN } from './fixtures-data.mjs'

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const out = 'docs/screens/6.7-review'
mkdirSync(out, { recursive: true })
let server, browser
try {
  server = await startAdminTestServer()
  browser = await chromium.launch({ executablePath: chrome, headless: true })
  for (const width of [320, 360, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'pt-BR' })
    const page = await context.newPage()
    const errors = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.goto(`${server.base}/a/MockAdminTokenBruno0000000000000`)
    for (const digit of MOCK_PIN) await page.getByRole('button', { name: digit, exact: true }).click()
    await page.waitForURL('**/admin')
    await page.goto(`${server.base}/admin`)
    await page.getByRole('link', { name: 'Revisar 2 ideias' }).click()
    const first = page.locator('[data-reference]').first()
    await first.waitFor()
    await page.getByRole('heading', { name: 'Revisar ideias', exact: true }).waitFor()
    assert.equal(await page.getByRole('link', { name: 'Abrir referência ↗' }).count(), 2)
    assert.match(await first.getByRole('link', { name: 'Abrir referência ↗' }).getAttribute('href'), /^https:\/\/www\.tiktok\.com\/@teste\/video\//)
    const decide = async (label) => {
      await Promise.all([
        page.waitForResponse((response) => response.url().includes('admin.php') && response.request().method() === 'POST'),
        first.getByRole('button', { name: label, exact: true }).click(),
      ])
    }
    await decide('Aprovar ideia')
    await first.locator('[data-decision]', { hasText: 'Aprovada para planejar' }).waitFor()
    await page.reload()
    await first.locator('[data-decision]', { hasText: 'Aprovada para planejar' }).waitFor()
    await decide('Descartar')
    await first.locator('[data-decision]', { hasText: 'Descartada' }).waitFor()
    await decide('Desfazer decisão')
    await first.locator('[data-decision]', { hasText: 'Pendente' }).waitFor()
    assert.match(await page.locator('[data-review-counts]').innerText(), /2 pendentes/)
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), true)
    assert.equal(await page.getByText('Não disponível', { exact: true }).count(), 1)
    await page.evaluate(() => document.fonts.ready)
    await page.evaluate(() => window.scrollTo(0, 0))
    await page.screenshot({ path: `${out}/${width}-revisao.png`, fullPage: true })
    await page.getByRole('link', { name: '← Hoje' }).click()
    await page.getByRole('region', { name: 'Suas tarefas' }).getByRole('link', { name: 'Revisar 2 ideias' }).waitFor()
    assert.equal(errors.length, 0, errors.join('\n'))
    await context.close()
    console.log(`✓ ${width}px: links, aprovar, recarregar, descartar, desfazer e voltar; sem erro ou rolagem lateral.`)
  }
} finally {
  await browser?.close()
  await server?.close()
}
