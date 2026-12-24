// Reads public TikTok video pages in a separate, logged-out Chrome: numbers, on-screen text and TikTok's own captions.
// Usage: node ler.mjs <link> [<link>…] → one JSON line per link. No video is saved, nothing is clicked, and a page that
// asks for login or a captcha is reported as "sem resposta" (never worked around).
import { existsSync } from 'fs'
import { chromium } from 'playwright-core'

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']
  .find((p) => p && existsSync(p))
const LINK = /^https:\/\/www\.tiktok\.com\/@[\w.]+\/video\/\d{1,30}$/
const links = process.argv.slice(2)
if (!CHROME || !links.length || links.some((l) => !LINK.test(l))) {
  console.error('Informe links completos de vídeos do TikTok e tenha o Chrome instalado.')
  process.exit(1)
}

/** Runs inside the page. */
const read = async () => {
  const data = document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__')
  const v = data && JSON.parse(data.textContent).__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct
  if (!v) return null
  const subs = v.video.subtitleInfos || []
  const sub = subs.find((s) => /^por/i.test(s.LanguageCodeName)) || subs.find((s) => /^(eng|spa)/i.test(s.LanguageCodeName))
  let fala = ''
  if (sub) {
    try {
      const vtt = await (await fetch(sub.Url, { signal: AbortSignal.timeout(8000) })).text()
      fala = vtt.split('\n').map((l) => l.trim()).filter((l) => l && !l.includes('-->') && !/^(WEBVTT.*|\d+)$/.test(l)).join(' ')
    } catch { /* captions are optional */ }
  }
  const n = (x) => (x === undefined || x === null || x === '' ? null : Number(x))
  return {
    id: v.id, autor: v.author.uniqueId, titulo: v.desc || '', duracao: n(v.video.duration), publicado: n(v.createTime), publi: Boolean(v.isAd || v.adLabelVersion),
    tela: (v.stickersOnItem || []).flatMap((s) => s.stickerText || []).join(' / '), fala, capa: v.video.cover || null,
    views: n(v.stats.playCount), likes: n(v.stats.diggCount), comentarios: n(v.stats.commentCount), envios: n(v.stats.shareCount), salvos: n(v.stats.collectCount),
    seguidores: n((v.authorStats || v.authorStatsV2)?.followerCount) || null,
  }
}

const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const queue = [...links]
const worker = async () => {
  const context = await browser.newContext({ locale: 'pt-BR' })
  const page = await context.newPage()
  // the video itself isn't downloaded; captions share its address path, so filter by type and not by address
  await page.route('**/*', (r) => (r.request().resourceType() === 'media' ? r.abort() : r.continue()))
  for (let link; (link = queue.shift());) {
    let out
    try {
      await page.goto(link, { waitUntil: 'domcontentloaded', timeout: 20000 })
      await page.waitForSelector('#__UNIVERSAL_DATA_FOR_REHYDRATION__', { state: 'attached', timeout: 10000 })
      out = await page.evaluate(read)
    } catch { out = null }
    console.log(JSON.stringify(out ? { link, ...out } : { link, erro: 'sem resposta' }))
  }
  await context.close()
}
await Promise.all([worker(), worker(), worker()])
await browser.close()
