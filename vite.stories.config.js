// npm run dev:stories — the panel with fake data plus the new stories row, player and people (scripts/stories-mock.mjs).
// Nothing real: no PHP, no Notion, no Instagram. Port 5180, so it can run beside the usual dev server.
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import mockApi from './scripts/mock-api.mjs'
import storiesMock from './scripts/stories-mock.mjs'

export default defineConfig({
  base: '/painel/',
  cacheDir: 'node_modules/.vite-stories',
  define: { 'import.meta.env.VITE_STORIES': '"1"' },
  plugins: [react(), storiesMock(), mockApi()],
  server: { port: 5180, strictPort: true, watch: { ignored: ['**/private/**', '**/tools/**', '**/docs/**', '**/src/fixtures/**', '**/dist/**'] } },
})
