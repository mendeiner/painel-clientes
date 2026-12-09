// npm run icons → public/icons/*.png: the app icon ("bruno / edita●", Montserrat Black, navy), rendered with Chrome.
//   icon-192 / icon-512   "any" purpose (logo fills most of the square)
//   maskable-512          logo inside the 80 % safe zone (Android crops it to a circle / squircle)
//   apple-touch-icon      180×180 (iOS rounds the corners itself; no transparency)
//   favicon-32 / -16      just "b●" (the full logo is unreadable that small)
import { createRequire } from 'node:module'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const { chromium } = createRequire(import.meta.url)('playwright-core')
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons')
mkdirSync(OUT, { recursive: true })
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe'

const page = (size, scale, small) => `<!doctype html><html><head>
<link href="https://fonts.googleapis.com/css2?family=Montserrat:wght@900&display=block" rel="stylesheet">
<style>
  html,body{margin:0;width:${size}px;height:${size}px;background:#01224D}
  body{display:flex;align-items:center;justify-content:center}
  .w{font-family:Montserrat;font-weight:900;color:#FFFEFE;letter-spacing:-0.045em;line-height:0.84;font-size:${size * scale}px;
     display:flex;flex-direction:column;transform:translateY(${small ? 0 : size * 0.01}px)}
  .d{display:inline-block;width:0.25em;height:0.25em;border-radius:50%;background:#FE214D;margin-left:0.04em}
</style></head><body>
<div class="w">${small ? '<span>b<span class="d"></span></span>' : '<span>bruno</span><span>edita<span class="d"></span></span>'}</div>
</body></html>`

const ICONS = [
  ['icon-192.png', 192, 0.27],
  ['icon-512.png', 512, 0.27],
  ['maskable-512.png', 512, 0.2], // the logo stays inside the central 80 %
  ['apple-touch-icon.png', 180, 0.25],
  ['favicon-32.png', 32, 0.78, true],
  ['favicon-16.png', 16, 0.8, true],
]

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
for (const [name, size, scale, small] of ICONS) {
  const p = await browser.newPage({ viewport: { width: size, height: size }, deviceScaleFactor: 1 })
  await p.setContent(page(size, scale, small), { waitUntil: 'networkidle' })
  await p.evaluate(() => document.fonts.ready)
  if (!(await p.evaluate(() => document.fonts.check('900 20px Montserrat')))) throw new Error('Montserrat não carregou (sem internet?)')
  await p.screenshot({ path: join(OUT, name), omitBackground: false })
  await p.close()
  console.log(`  ✓ ${name} (${size}×${size})`)
}
await browser.close()
