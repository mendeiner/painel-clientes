import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import mockApi from './scripts/mock-api.mjs'

// The panel lives at brunoedita.com.br/painel/
// npm run dev      → /painel/api/* is forwarded to the local PHP server (port 8797).
// npm run dev:mock → /painel/api/* is answered from the fake Teste data (no PHP, no Notion).
export default defineConfig(({ mode }) => ({
  base: '/painel/',
  plugins: [react(), ...(mode === 'mock' ? [mockApi()] : [])],
  server: {
    port: 5173,
    proxy: mode === 'mock' ? undefined : {
      '/painel/api': {
        target: 'http://127.0.0.1:8797',
        rewrite: (p) => p.replace(/^\/painel\/api/, '/api'),
      },
    },
  },
}))
