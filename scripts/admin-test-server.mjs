import { basename } from 'node:path'
import { createServer } from 'vite'

export async function startAdminTestServer() {
  const server = await createServer({
    mode: 'mock',
    cacheDir: `node_modules/.vite-admin-test/${basename(process.argv[1] ?? 'x', '.mjs')}`, // one per suite, so suites can run at the same time
    server: { host: '127.0.0.1', port: 0, strictPort: true },
  })

  try {
    await server.listen()
    const { port } = server.httpServer.address()
    return {
      base: `http://127.0.0.1:${port}/painel`,
      close: () => server.close(),
    }
  } catch (error) {
    await server.close()
    throw error
  }
}
