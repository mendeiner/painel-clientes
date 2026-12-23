// Who is logged in, app-wide.
// status: 'loading' | 'out' | 'in' | 'suspended' | 'offline'
// The client's own link token is remembered on the phone (localStorage), so an expired
// session goes back to THEIR PIN screen and the installed app can find its way (R1).
// 1.13: a client who logs in with the code on "/" has no saved link: an expired session goes back to "/".
import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { api, ApiError, viewingAs } from './api'
import { clearApiCache, pointManifest } from './pwa'

const Ctx = createContext(null)
const LINK_KEY = 'painel_link'

export const rememberLink = (token) => { try { localStorage.setItem(LINK_KEY, token) } catch { /* private mode */ } pointManifest(token) }
export const savedLink = () => { try { return localStorage.getItem(LINK_KEY) } catch { return null } }
/** Where the install help lives: on the client's own link, or on the one login address for a code login (1.13). */
export const installPath = () => { const link = savedLink(); return link ? `/c/${link}?instalar=1` : '/?instalar=1' }
const forgetLink = () => { try { localStorage.removeItem(LINK_KEY) } catch { /* ignore */ } pointManifest(null) }

pointManifest(savedLink()) // app start: this phone already knows the client's link

export function SessionProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', session: null })

  const refresh = useCallback(async () => {
    try {
      const session = await api.session()
      setState({ status: 'in', session })
    } catch (e) {
      if (e instanceof ApiError && e.code === 'acesso_suspenso') setState({ status: 'suspended', session: null })
      else if (e instanceof ApiError && (e.status === 0 || e.status >= 500)) setState({ status: 'offline', session: null, error: e })
      else setState({ status: 'out', session: null })
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  const login = useCallback(async (token, pin) => {
    const session = await api.login(token, pin) // throws ApiError (401 / 429 / …)
    await clearApiCache() // another client may have used this phone before
    rememberLink(token)
    setState({ status: 'in', session })
    return session
  }, [])

  // 1.13: the one login address + 6-digit code. No link to remember: an expired session comes back to "/".
  const loginCode = useCallback(async (code) => {
    const session = await api.loginCode(code) // throws ApiError (401 / 403 / 429 / …)
    await clearApiCache()
    forgetLink()
    setState({ status: 'in', session })
    return session
  }, [])

  const logout = useCallback(async () => {
    if (viewingAs()) return // 6.2 "Ver como cliente": read-only, and never touch this browser's own saved link
    try { await api.logout() } catch { /* the cookie is cleared server-side anyway */ }
    forgetLink()
    await clearApiCache()
    setState({ status: 'out', session: null })
  }, [])

  // An endpoint said 401/403 while using the app.
  const lost = useCallback((err) => {
    if (err?.code === 'acesso_suspenso') setState({ status: 'suspended', session: null })
    else if (err?.code === 'sem_sessao') setState({ status: 'out', session: null })
  }, [])

  return <Ctx.Provider value={{ ...state, refresh, login, loginCode, logout, lost }}>{children}</Ctx.Provider>
}

export const useSession = () => useContext(Ctx)
