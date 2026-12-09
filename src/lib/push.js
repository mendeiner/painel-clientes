// Web push on this phone (step 3.3). The browser is asked for permission ONLY after a tap on "Ativar avisos"
// (never on load: iOS requires a tap, and only inside the installed app).
import { api } from './api'
import { isStandalone, platformOf } from './device'

/** 'ok' | 'ios_instalar' (iPhone outside the installed app) | 'sem_suporte' */
export function pushSupport() {
  const has = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (has) return 'ok'
  return platformOf() === 'ios' && !isStandalone() ? 'ios_instalar' : 'sem_suporte'
}

export const permission = () => ('Notification' in window ? Notification.permission : 'default')

export function keyBytes(b64u) {
  const s = atob(b64u.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64u.length % 4)) % 4))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}

const sameKey = (sub, publicKey) => {
  const k = sub?.options?.applicationServerKey
  if (!k) return true
  const a = new Uint8Array(k)
  const b = keyBytes(publicKey)
  return a.length === b.length && a.every((x, i) => x === b[i])
}

/** This phone's current subscription (null if none or made with an old server key). */
export async function currentSubscription(publicKey) {
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  return sub && sameKey(sub, publicKey) ? sub : null
}

/** Asks permission, subscribes and tells the server. Throws Error with .code 'denied' | 'default' | ApiError. */
export async function enablePush(publicKey, subscribe = api.pushSubscribe) {
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') throw Object.assign(new Error(perm), { code: perm })
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (sub && !sameKey(sub, publicKey)) { await sub.unsubscribe(); sub = null }   // the server key changed
  sub ||= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) })
  await subscribe(sub.toJSON())
  return sub
}

export async function disablePush(sub, unsubscribe = api.pushUnsubscribe) {
  if (!sub) return
  try { await unsubscribe(sub.endpoint) } finally { await sub.unsubscribe() }
}
