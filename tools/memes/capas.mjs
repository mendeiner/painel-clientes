// Small cover pictures (180×320 JPEG) of the reference videos, for the panel. Usage: node capas.mjs with a JSON list of
// lists of candidate addresses on stdin → a JSON list with base64 or null. Only TikTok's and YouTube's image hosts are asked.
import { existsSync, readFileSync } from 'fs'
import { chromium } from 'playwright-core'

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']
  .find((p) => p && existsSync(p))
const HOST = /(^|\.)(tiktokcdn\.com|tiktokcdn-us\.com|tiktokcdn-eu\.com|ytimg\.com)$/

async function download(url) {
  const u = new URL(url)
  if (u.protocol !== 'https:' || !HOST.test(u.hostname)) return null
  const r = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(8000) })
  const type = r.headers.get('content-type') || ''
  if (!r.ok || !/^image\/(jpeg|webp|png)/.test(type)) return null
  const bytes = Buffer.from(await r.arrayBuffer())
  return bytes.length > 3_000_000 ? null : `data:${type};base64,${bytes.toString('base64')}`
}

const list = JSON.parse(readFileSync(0, 'utf8'))
const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const page = await browser.newPage()
const out = []
for (const candidates of list) {
  let done = null
  for (const url of candidates) {
    try {
      const data = await download(url)
      if (!data) continue
      done = await page.evaluate(async (src) => {
        const img = new Image()
        img.src = src
        await img.decode()
        const c = Object.assign(document.createElement('canvas'), { width: 180, height: 320 })
        const k = Math.max(180 / img.width, 320 / img.height)
        c.getContext('2d').drawImage(img, (180 - img.width * k) / 2, (320 - img.height * k) / 2, img.width * k, img.height * k)
        return c.toDataURL('image/jpeg', 0.72).split(',')[1]
      }, data)
      break
    } catch { /* a missing picture never stops the ideas */ }
  }
  out.push(done)
}
await browser.close()
console.log(JSON.stringify(out))
