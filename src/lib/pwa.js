// Installable app + offline (step 1.8): service worker, install prompt, "sem conexão" state.
import { useSyncExternalStore } from 'react'

const API_CACHE = 'painel-api' // same name as public/sw.js

function store(initial) {
  let value = initial
  const subs = new Set()
  return {
    get: () => value,
    set: (v) => { if (v !== value) { value = v; subs.forEach((f) => f()) } },
    subscribe: (f) => { subs.add(f); return () => subs.delete(f) },
  }
}

// ISO time the shown data was saved, while answers come from the phone's copy; null when online.
const offline = store(null)
export const setOfflineSince = (iso) => offline.set(iso || null)
export const useOfflineSince = () => useSyncExternalStore(offline.subscribe, offline.get)

// Android/Chrome "beforeinstallprompt" (iPhone has no such event: the install screen shows the steps).
const prompt = store(null)
export const useInstallPrompt = () => useSyncExternalStore(prompt.subscribe, prompt.get)
export async function runInstallPrompt() {
  const e = prompt.get()
  if (!e) return false
  e.prompt()
  const { outcome } = await e.userChoice
  prompt.set(null)
  return outcome === 'accepted'
}

/**
 * Points <link rel="manifest"> at this client's own manifest (start_url = /c/<token>), so installing the app
 * from any page keeps the client's link (R1). null → back to the generic manifest (start_url "./").
 */
export function pointManifest(token, admin = false) {
  const link = document.querySelector('link[rel="manifest"]')
  if (!link) return
  const generic = `${import.meta.env.BASE_URL}manifest.webmanifest`
  link.setAttribute('href', token && /^[A-Za-z0-9]{1,64}$/.test(token)
    ? `${import.meta.env.BASE_URL}api/manifest.php?t=${token}${admin ? '&a=1' : ''}` : generic)
}

/** The saved API answers belong to whoever is logged in: forget them on login and logout. */
export async function clearApiCache() {
  try { if ('caches' in window) await caches.delete(API_CACHE) } catch { /* not available */ }
}

export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); prompt.set(e) })
  window.addEventListener('appinstalled', () => prompt.set(null))
  // Built app only: in `npm run dev` a service worker would serve stale code.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL }).catch(() => {})
  }
}
