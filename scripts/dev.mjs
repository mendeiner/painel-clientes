// npm run dev → starts the local PHP API (port 8797) and Vite (port 5173) together.
// npm run api → starts only the PHP API.
// Open http://localhost:5173/painel/ ; Ctrl+C stops both.
// If either server stops, the other is stopped too (no orphaned processes).
import { spawn, execSync } from 'node:child_process'
import { join } from 'node:path'

const win = process.platform === 'win32'
const children = []
let stopping = false

function killTree(p) {
  if (!p || p.exitCode !== null) return
  try {
    if (win) execSync(`taskkill /pid ${p.pid} /T /F`, { stdio: 'ignore' })
    else p.kill('SIGTERM')
  } catch { /* already gone */ }
}

function stopAll(code) {
  if (stopping) return
  stopping = true
  children.forEach(killTree)
  process.exit(code)
}

function run(name, cmd, args) {
  const p = spawn(cmd, args, { stdio: 'inherit', shell: win })
  p.on('exit', (code) => {
    if (!stopping) console.log(`[${name}] parou (${code}). Encerrando o resto…`)
    stopAll(code ?? 0)
  })
  children.push(p)
  return p
}

const phpExe = win ? join('tools', 'php', 'php.exe') : 'php'
run('api', phpExe, ['-c', join('tools', 'php', 'php.ini'), '-S', '127.0.0.1:8797', '-t', 'public'])
if (process.argv[2] !== 'api') run('web', 'npx', ['vite'])

process.on('SIGINT', () => stopAll(0))
process.on('SIGTERM', () => stopAll(0))
