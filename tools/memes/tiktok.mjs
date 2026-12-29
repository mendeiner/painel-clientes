// TikTok's public pages that answer without a login, in a separate Chrome (no account, nothing clicked but the Explorar tab, nothing
// downloaded). Usage: node tiktok.mjs with a JSON list on stdin → a JSON list in the same order, null where the page didn't answer.
//   {"modo":"tag","v":"humor"}         the hashtag's official embed: links
//   {"modo":"som","v":"761173533205"}  the sound's official embed: links
//   {"modo":"alta","v":"Comédia"}      one tab of Explorar: videos with numbers
//   {"modo":"video","v":"https://…"}   one video: its sound and hashtags, to look for similar ones
// A captcha or a login is never worked around: that page just counts as "no answer".
import { existsSync, readFileSync } from 'fs'
import { chromium } from 'playwright-core'

const CHROME = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe']
  .find((p) => p && existsSync(p))
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36'
const LINK = /tiktok\.com(?:\/|%2F)(?:@|%40)([\w.]+)(?:\/|%2F)video(?:\/|%2F)(\d{10,30})/g

const links = async (page, url) => {
  const r = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 })
  if (!r?.ok()) return null
  await page.waitForFunction(() => /\/video\/\d{10}/.test(document.documentElement.innerHTML), null, { timeout: 8000 }).catch(() => {})
  const found = [...new Set([...(await page.content()).matchAll(LINK)].map((m) => `https://www.tiktok.com/@${m[1]}/video/${m[2]}`))]
  return found.length ? { links: found } : null
}

const clean = (v) => ({ id: String(v.id), autor: v.author?.uniqueId, titulo: v.desc ?? '', duracao: v.video?.duration ?? null, publicado: Number(v.createTime) || null, lingua: v.textLanguage ?? '',
  publi: Boolean(v.isAd || v.adAuthorization), capa: v.video?.originCover ?? v.video?.cover ?? null, views: v.stats?.playCount ?? null, likes: v.stats?.diggCount ?? null,
  comentarios: v.stats?.commentCount ?? null, envios: v.stats?.shareCount ?? null, salvos: Number(v.stats?.collectCount) || null, seguidores: v.authorStats?.followerCount ?? null })

const MODOS = {
  tag: (page, v) => links(page, `https://www.tiktok.com/embed/tag/${encodeURIComponent(v)}`),
  som: (page, v) => links(page, `https://www.tiktok.com/embed/music/${encodeURIComponent(v)}`),
  async alta(page, v) {
    const got = new Map()
    let on = false
    page.on('response', async (r) => {
      if (!on || !r.url().includes('/api/explore/item_list')) return
      try { for (const x of (await r.json()).itemList ?? []) if (x.author?.uniqueId) got.set(x.id, clean(x)) } catch { /* not this one */ }
    })
    await page.goto('https://www.tiktok.com/explore', { waitUntil: 'domcontentloaded', timeout: 20000 })
    const tab = await page.waitForFunction((t) => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === t), v, { timeout: 10000 })
    await page.waitForTimeout(3000)
    on = true
    for (let i = 0; i < 3 && !got.size; i++) { await tab.evaluate((b) => b.click()); await page.waitForTimeout(4000) } // the first tap may come before the page listens
    for (let i = 0; i < 6 && got.size < 60; i++) { await page.mouse.move(640, 600); await page.mouse.wheel(0, 2500); await page.waitForTimeout(1500) }
    return got.size ? { videos: [...got.values()] } : null
  },
  async video(page, v) {
    await page.goto(v, { waitUntil: 'domcontentloaded', timeout: 20000 })
    await page.waitForSelector('#__UNIVERSAL_DATA_FOR_REHYDRATION__', { state: 'attached', timeout: 10000 })
    return page.evaluate(() => {
      const d = JSON.parse(document.querySelector('#__UNIVERSAL_DATA_FOR_REHYDRATION__').textContent).__DEFAULT_SCOPE__['webapp.video-detail'].itemInfo.itemStruct
      return { id: d.id, autor: d.author?.uniqueId, titulo: d.desc ?? '', som: d.music?.id ?? null, tags: (d.textExtra ?? []).map((x) => x.hashtagName).filter(Boolean) }
    })
  },
}

const list = JSON.parse(readFileSync(0, 'utf8'))
const browser = await chromium.launch({ executablePath: CHROME, headless: true })
const out = await Promise.all(list.map(async ({ modo, v }) => {
  const ctx = await browser.newContext({ userAgent: UA, locale: 'pt-BR', viewport: { width: 1280, height: 900 } })
  try { return await MODOS[modo](await ctx.newPage(), v) } catch (e) { console.error(modo, e.message.split('\n')[0]); return null } finally { await ctx.close() }
}))
await browser.close()
console.log(JSON.stringify(out))
