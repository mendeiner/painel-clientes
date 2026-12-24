import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { startAdminTestServer } from './admin-test-server.mjs'
import { CLIENTS, MOCK_LINK_TOKEN, MOCK_PIN } from './fixtures-data.mjs'

const chrome = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find(existsSync)
const adminToken = 'MockAdminTokenBruno0000000000000'
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j9ioAAAAASUVORK5CYII=', 'base64')
const id = (value) => value.padStart(32, '0')
const item = (value) => `/post/${id(value)}`
const media = {
  [id('a101')]: { kind: 'file', id: 'TESTE-VIDEO', resourceKey: 'TESTE-CHAVE' },
  [id('a103')]: { kind: 'file', id: 'TESTE-STORY', resourceKey: null },
  [id('a104')]: { kind: 'folder', id: 'TESTE-PASTA', resourceKey: null },
  [id('a105')]: { kind: 'file', id: 'TESTE-PRIVADO', resourceKey: null },
}
const driveRequests = []
const server = await startAdminTestServer()
let browser

async function stubDrive(context) {
  await context.route('https://drive.google.com/**', async (route) => {
    const url = new URL(route.request().url())
    driveRequests.push(url)
    if (url.searchParams.get('id') === 'TESTE-PRIVADO') return route.fulfill({ status: 403, body: '' })
    if (url.pathname === '/thumbnail') return route.fulfill({ contentType: 'image/png', body: pixel })
    return route.fulfill({ contentType: 'text/html', body: '<h1>Player de teste</h1>' })
  })
  await context.route(/\/api\/(?:item|ver)\.php\?/, async (route) => {
    const url = new URL(route.request().url())
    const drive = media[url.searchParams.get('id')]
    if (!drive || (url.pathname.endsWith('/ver.php') && url.searchParams.get('ep') !== 'item')) return route.continue()
    const response = await route.fetch()
    const data = await response.json()
    if (data.kind === 'post') {
      data.item.drive = drive
      data.item.driveUrl = drive.kind === 'folder'
        ? `https://drive.google.com/drive/folders/${drive.id}`
        : `https://drive.google.com/file/d/${drive.id}/view`
    }
    return route.fulfill({ response, json: data })
  })
}

async function login(page, path, destination) {
  await page.goto(server.base + path)
  for (const digit of MOCK_PIN) await page.getByRole('button', { name: digit, exact: true }).click()
  await page.waitForURL(destination)
}

try {
  browser = await chromium.launch({ executablePath: chrome, headless: true })
  const phone = await browser.newContext({ viewport: { width: 320, height: 760 }, isMobile: true, hasTouch: true })
  await stubDrive(phone)
  const page = await phone.newPage()
  await login(page, `/c/${MOCK_LINK_TOKEN}`, '**/semana')
  await page.getByText(/Olá,/).waitFor()
  await page.goto(server.base + '/mes')
  await page.waitForLoadState('networkidle')
  // 6.9.5: lists load pictures only, never the player
  assert.ok(driveRequests.every((url) => url.pathname === '/thumbnail'), 'Lists load no Drive player')
  assert.equal(await page.locator('iframe').count(), 0)
  await page.goto(server.base + '/semana')
  const row = page.locator(`a[href$="/post/${id('a102')}"]`).first()
  await row.locator('[data-thumb] img[src*="EXEMPLO-TESTE"]').waitFor()
  await page.goto(server.base + '/avisos')
  await page.locator(`a[href$="/post/${id('a102')}"] [data-thumb] img[src*="EXEMPLO-TESTE"]`).waitFor()
  assert.ok(driveRequests.length > 0 && driveRequests.every((url) => url.pathname === '/thumbnail'))
  assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1))

  await page.goto(server.base + item('a101'))
  await page.getByRole('button', { name: 'Assistir vídeo' }).waitFor()
  assert.equal(await page.locator('iframe').count(), 0)
  await page.getByRole('button', { name: 'Assistir vídeo' }).click()
  await page.frameLocator('iframe').getByRole('heading', { name: 'Player de teste' }).waitFor()
  assert.equal(driveRequests.find((url) => url.pathname.endsWith('/preview')).searchParams.get('resourcekey'), 'TESTE-CHAVE')
  assert.ok(await page.evaluate(() => document.scrollingElement.scrollWidth <= innerWidth + 1))

  await page.goto(server.base + item('a102'))
  await page.getByRole('button', { name: 'Ampliar imagem' }).click()
  await page.getByRole('dialog').waitFor()
  await page.getByRole('button', { name: 'Fechar imagem' }).click()
  await page.getByRole('dialog').waitFor({ state: 'hidden' })
  await page.goto(server.base + item('a103'))
  await page.getByRole('button', { name: 'Abrir prévia do Story' }).click()
  await page.frameLocator('iframe').getByRole('heading', { name: 'Player de teste' }).waitFor()
  await page.goto(server.base + item('a105'))
  await page.getByText('Vídeo ainda não disponível aqui.').waitFor()
  await page.getByRole('link', { name: 'Ver no Google Drive' }).waitFor()
  assert.equal(await page.locator('iframe').count(), 0)
  await page.goto(server.base + item('a104'))
  await page.getByRole('link', { name: 'Abrir pasta no Drive' }).waitFor()
  assert.equal(await page.getByText(/aponta para uma pasta/).count(), 0)
  await phone.close()

  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await stubDrive(desktop)
  const admin = await desktop.newPage()
  await login(admin, `/a/${adminToken}`, '**/admin')
  const account = CLIENTS.find((client) => client.name === 'Teste')
  await admin.goto(`${server.base}/admin/ver/${account.id}`)
  await admin.frameLocator('iframe').getByText(/Olá,/).waitFor()
  const inner = admin.frames().find((frame) => frame.url().includes('/semana?ver='))
  assert.ok(inner)
  await inner.goto(server.base + item('a104'))
  await inner.getByText(/aponta para uma pasta/).waitFor()
  await inner.goto(server.base + item('a101'))
  await inner.getByText('Reels/R0000A101/', { exact: true }).waitFor()
  await inner.getByRole('button', { name: 'Assistir vídeo' }).click()
  await inner.frameLocator('iframe').getByRole('heading', { name: 'Player de teste' }).waitFor()
  await inner.goto(server.base + item('a103'))
  await inner.getByText('Stories/2026-12-07/', { exact: true }).waitFor()
  console.log('✓ Drive: 320px, imagem ampliada, vídeo sob demanda, fallback, pasta e Ver como cliente.')
  await desktop.close()
} finally {
  await browser?.close()
  await server.close()
}
