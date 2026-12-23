import { existsSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const root = fileURLToPath(new URL('../', import.meta.url))
const python = join(root, 'private', 'worker-python', 'Scripts', 'python.exe')
if (!existsSync(python)) {
  console.error('Ambiente Python ausente: prepare private/worker-python antes de testar o worker.')
  process.exit(1)
}

for (const suite of ['tools/test_pc_worker.py', 'tools/test_tarefas.py', 'tools/test_shortlist_memes.py', 'tools/test_shortlist_review.py']) {
  const result = spawnSync(python, [suite], {
    cwd: root,
    stdio: 'inherit',
    windowsHide: true,
    env: { ...process.env, PYTHONIOENCODING: 'utf-8' },
  })
  if (result.error) console.error(`Não consegui executar ${suite}: ${result.error.message}`)
  if (result.status !== 0) process.exit(result.status ?? 1)
}
