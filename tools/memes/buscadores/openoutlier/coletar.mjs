// Ask the pinned extension to collect a public profile, then use its own ranking.
import { chromium } from 'playwright-core'
import { resolve, join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const home = fileURLToPath(new URL('../../../../private/buscadores/openoutlier/', import.meta.url))
const source = join(home, 'openoutlier-90d56905c8209cd6eec69166f9ce9332a57bfdc6')
const username = process.argv[2]
const limit = Number(process.argv[3])
if (!/^[\w.]{1,30}$/.test(username ?? '') || !Number.isInteger(limit) || limit < 1 || limit > 30) {
  throw new Error('Perfil ou limite inválido.')
}
process.env.OPENOUTLIER_HOME = resolve(home, 'trial-data')
const lib = await import(pathToFileURL(join(source, 'mcp/library.mjs')))
const { startBridge } = await import(pathToFileURL(join(source, 'mcp/bridge.mjs')))
const bridge = await startBridge()
let context
try {
  context = await chromium.launchPersistentContext(join(home, 'trial-browser'), {
    executablePath: join(home, 'browser-runtime/chrome-win64/chrome.exe'),
    locale: 'en-US',
    args: ['--disable-extensions-except=' + source, '--load-extension=' + source, '--autoplay-policy=user-gesture-required'],
  })
  await context.route('**/*', (route) => route.request().resourceType() === 'media' ? route.abort() : route.continue())
  const cmd = await lib.queueCommand('collect_tiktok', { username, maxPosts: Math.max(12, limit) })
  const state = await lib.waitForCommand(cmd.id, 90)
  if (!state.result?.ok) throw new Error('O OpenOutlier não conseguiu ler o perfil público.')
  const ranked = lib.topReels(lib.readLibrary(), {
    platform: 'tiktok', usernames: ['tt/' + username], min_views: 1, include_small_accounts: true, limit,
  })
  console.log(JSON.stringify(ranked.reels.map(({ url, viral_score }) => ({ url, viral_score }))))
} finally {
  await context?.close()
  bridge.server?.close()
  lib.store().close()
}
