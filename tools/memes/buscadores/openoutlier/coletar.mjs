// Asks the pinned OpenOutlier extension to read a YouTube channel's Shorts tab (public page, no login) and prints every Short with
// the app's own score. Its data and browser profile live only in private/buscadores/openoutlier/uso/. YouTube only: without login,
// Instagram finds no profile and TikTok shows a captcha (ROADMAP 6.9.2.1).
//   node coletar.mjs <handle without @, or UC… id>
import { chromium } from 'playwright-core'
import { join } from 'node:path'
import { pathToFileURL, fileURLToPath } from 'node:url'

const home = fileURLToPath(new URL('../../../../private/buscadores/openoutlier/', import.meta.url))
const source = join(home, 'openoutlier-90d56905c8209cd6eec69166f9ce9332a57bfdc6')
const name = process.argv[2] ?? ''
if (!/^[\w.-]{3,30}$/.test(name)) throw new Error('Perfil inválido.')
process.env.OPENOUTLIER_HOME = join(home, 'uso', 'dados')
const lib = await import(pathToFileURL(join(source, 'mcp/library.mjs')))
const { startBridge } = await import(pathToFileURL(join(source, 'mcp/bridge.mjs')))
const bridge = await startBridge()
let context
let code = 1
try {
  context = await chromium.launchPersistentContext(join(home, 'uso', 'navegador'), {
    executablePath: join(home, 'browser-runtime/chrome-win64/chrome.exe'), locale: 'en-US', headless: true,
    args: ['--disable-extensions-except=' + source, '--load-extension=' + source, '--lang=en-US'],
  })
  await context.route('**/*', (r) => (r.request().resourceType() === 'media' ? r.abort() : r.continue())) // no video is downloaded
  const id = 'yt/' + name
  const command = await lib.queueCommand('collect_youtube', { id, maxPosts: 40, tabs: ['shorts'] })
  const state = await lib.waitForCommand(command.id, 60)
  if (!state.result?.ok) throw new Error('O OpenOutlier não conseguiu ler este perfil.')
  const { reels } = lib.topReels(lib.readLibrary(), { platform: 'youtube', format: 'shorts', usernames: [id], include_small_accounts: true, limit: 100 })
  console.log(JSON.stringify(reels.map((r) => ({ id: r.url.match(/[\w-]{11}$/)?.[0], titulo: r.title ?? '', views: r.views, nota: r.viral_score }))))
  code = 0
} catch (error) {
  console.error(error.message)
} finally {
  await context?.close()
  bridge.server?.close()
  lib.store().close()
}
process.exit(code) // the app keeps timers running
