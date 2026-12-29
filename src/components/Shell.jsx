// Logged-in frame: navy header (brand + client + the bell) · paper content · bottom tab bar.
// 4.1: the bell (top right) opens /avisos; its red number = posts waiting for the client's answer (avisos.php "pending").
// The bell's data is loaded here, again on every page change, and shared with the pages through the Outlet context
// ({ avisos, reloadAvisos }): the Andamento banner and the Avisos page read the same list, so they never disagree.
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { api } from '../lib/api'
import { useSession } from '../lib/session'
import Wordmark from './Wordmark'
import BrandLogo from './BrandLogo'
import { InstallBar, OfflineBar } from './AppBars'

export default function Shell() {
  const { session } = useSession()
  const { avisos, reloadAvisos } = useAvisos()
  const count = avisos?.pending.length ?? 0
  return (
    <div className="client-panel min-h-dvh bg-mist text-navy flex flex-col">
      <header className="bg-navy text-paper sticky top-0 z-20">
        <div className="mx-auto max-w-[92rem] px-4 pt-[max(0.4rem,env(safe-area-inset-top))] pb-1.5 md:flex md:items-center md:gap-6 md:py-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link to="/semana" aria-label="bruno edita, início" className="w-fit shrink-0 rounded-lg">
              <Wordmark variant="inline" size={22} />
            </Link>
            <div className="ml-auto flex min-w-0 items-center gap-2 md:ml-0 md:border-l md:border-paper/20 md:pl-4">
              <p className="truncate text-[13px] font-semibold text-paper/90">Olá, {session?.pessoa?.nome.split(' ')[0] ?? session?.client?.name}</p>
              {session?.client?.logoUrl ? <ClientLogo url={session.client.logoUrl} /> : <BrandLogo brand={session?.brands?.[0]} size={30} />}
            </div>
            <div className="shrink-0 md:order-last md:ml-auto">
              <Bell count={count} />
            </div>
          </div>
          <nav className="fixed inset-x-0 bottom-0 border-t border-navy/10 bg-paper pb-[env(safe-area-inset-bottom)] md:static md:border-0 md:bg-transparent md:p-0" aria-label="Navegação">
            <div className={`mx-auto grid max-w-md grid-flow-col md:flex md:max-w-none md:gap-1 ${session?.numeros ? 'auto-cols-auto' : 'auto-cols-fr'}`}>
              <Tab to="/semana" label="Andamento" icon={<IconBoard />} />
              <Tab to="/mes" label="Mês" icon={<IconMonth />} />
              {session?.numeros && <Tab to="/resultados" label="Resultados" icon={<IconResults />} />}
              <Tab to="/sugestoes" label="Sugestões" icon={<IconIdea />} />
              <Tab to="/conta" label="Conta" icon={<IconAccount />} />
            </div>
          </nav>
        </div>
        <OfflineBar />
      </header>

      <main className="mx-auto w-full max-w-[92rem] flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-8">
        <InstallBar />
        <Outlet context={{ avisos, reloadAvisos }} />
      </main>
    </div>
  )
}

/** avisos.php, loaded on every page change (and after an answer: reloadAvisos). A failure keeps the last list. */
function useAvisos() {
  const { pathname } = useLocation()
  const [avisos, setAvisos] = useState(null)
  const [tick, setTick] = useState(0)
  const reloadAvisos = useCallback(() => setTick((t) => t + 1), [])
  useEffect(() => {
    let alive = true
    api.avisos().then((d) => { if (alive) setAvisos(d) }).catch(() => { /* offline or a hiccup: keep what we had */ })
    return () => { alive = false }
  }, [pathname, tick])
  return { avisos, reloadAvisos }
}

function Bell({ count }) {
  const label = count ? `Avisos: ${count} ${count === 1 ? 'post esperando' : 'posts esperando'} sua resposta` : 'Avisos'
  return (
    <Link to="/avisos" aria-label={label} className="relative h-11 w-11 grid place-items-center rounded-xl bg-paper/10 text-paper hover:bg-paper/20">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 8a6 6 0 1 1 12 0c0 7 3 8.5 3 8.5H3S6 15 6 8Z" /><path d="M10.3 20a1.94 1.94 0 0 0 3.4 0" />
      </svg>
      {count > 0 && (
        <span aria-hidden="true" className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-signal text-paper text-[11px] font-bold leading-[18px] text-center tabular-nums ring-2 ring-navy">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  )
}

// The client's logo (Notion "Logo", an https image link). Round, on paper so dark logos stay visible.
// No link or a broken image → nothing, and the header looks as before.
function ClientLogo({ url }) {
  const [broken, setBroken] = useState(false)
  useEffect(() => setBroken(false), [url])
  if (!url || broken) return null
  return (
    <span className="block shrink-0 h-[30px] w-[30px] rounded-full bg-paper overflow-hidden ring-1 ring-paper/30">
      <img src={url} alt="" className="h-full w-full object-contain" referrerPolicy="no-referrer" onError={() => setBroken(true)} />
    </span>
  )
}

function Tab({ to, label, icon }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `relative flex h-16 flex-col items-center justify-center gap-1 text-xs font-semibold tracking-tight transition md:h-11 md:flex-row md:gap-2 md:rounded-xl md:px-3 ${
          isActive ? 'bg-navy/[0.05] text-navy md:bg-paper/15 md:text-paper' : 'text-navy/70 hover:bg-navy/[0.04] md:text-paper/80 md:hover:bg-paper/10'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span className={`absolute top-0 h-[3px] w-8 rounded-b-full transition md:hidden ${isActive ? 'bg-navy' : 'bg-transparent'}`} />
          {icon}
          {label}
        </>
      )}
    </NavLink>
  )
}

const ic = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', 'aria-hidden': true }
// 4.1: Andamento (the board) replaces Semana as the first tab
const IconBoard = () => (
  <svg {...ic}><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="11" rx="1.5" /><rect x="17" y="4" width="4" height="7" rx="1.5" /></svg>
)
const IconAccount = () => (
  <svg {...ic}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></svg>
)
const IconResults = () => (
  <svg {...ic}><path d="M4 20h16M7 16v-4M12 16V6M17 16v-7" /></svg>
)
const IconIdea = () => (
  <svg {...ic}><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" /></svg>
)
const IconMonth = () => (
  <svg {...ic}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M7 14h.01M12 14h.01M17 14h.01M7 18h.01M12 18h.01M17 18h.01" /></svg>
)
