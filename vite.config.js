import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The panel lives at brunoedita.com.br/painel/
// In dev, /painel/api/* is forwarded to the local PHP server (npm run api, port 8797).
export default defineConfig({
  base: '/painel/',
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/painel/api': {
        target: 'http://127.0.0.1:8797',
        rewrite: (p) => p.replace(/^\/painel\/api/, '/api'),
      },
    },
  },
})
