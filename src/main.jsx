import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'
import App from './App.jsx'
import { initPwa } from './lib/pwa'

initPwa()

// "Modo TV": the floating window on Bruno's TV stick opens /painel/admin?tv=1. The flag is remembered in that
// browser only (?tv=0 turns it off), and makes the letters bigger so the desktop dashboard reads on a small window.
try {
  const tv = new URLSearchParams(window.location.search).get('tv')
  if (tv === '1') localStorage.setItem('tv', '1')
  if (tv === '0') localStorage.removeItem('tv')
  if (localStorage.getItem('tv') === '1') document.documentElement.classList.add('tv')
} catch { /* storage blocked: the normal size stays */ }

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
