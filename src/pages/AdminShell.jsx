// 6.2 The admin frame: Bruno's own login (/a/<link> + PIN, cookie painel_a). One app, two layouts:
//   desktop (≥ 1024 px): navy side menu with every section; phone: bottom tabs Hoje · Precisa · Quadro · Calendário
//   + "Mais" (the rest, and Sair). admin.php (the pedidos + push status) is loaded here once and shared with the pages
//   through the Outlet context, so the "Precisa de você" count in the menu and the page never disagree. 6.3: also
//   admin.php ?view=hoje (Hoje + the Precisa de você rows); the menu's count = its rows.
// No admin session → "Entre pelo seu link" (a client session never opens anything here: admin.php answers 401).
import { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router'
import { api } from '../lib/api'
import Wordmark from '../components/Wordmark'
import Splash from '../components/Splash'
import Message from '../components/Message'
import AdminSearch from '../components/AdminSearch'

const ic = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const I = {
  hoje: <svg {...ic}><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>,
  precisa: <svg {...ic}><path d="M4 4h16v12H8l-4 4z" /><path d="M12 8v3M12 13.5h.01" /></svg>,
  quadro: <svg {...ic}><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="10" y="4" width="5" height="11" rx="1.5" /><rect x="17" y="4" width="4" height="7" rx="1.5" /></svg>,
  calendario: <svg {...ic}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>,
  revisao: <svg {...ic}><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5M12 7v5l3 2" /></svg>,
  planejamento: <svg {...ic}><path d="M9 4h10v16H5V8z" /><path d="M9 4v4H5M9 12h6M9 16h6" /></svg>,
  ideias: <svg {...ic}><path d="M9 18h6M10 21h4M8.5 15c-1.6-1.2-2.5-3-2.5-5a6 6 0 0 1 12 0c0 2-.9 3.8-2.5 5z" /></svg>,
  desempenho: <svg {...ic}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>,
  fluxograma: <svg {...ic}><rect x="8" y="3" width="8" height="5" rx="1.5" /><rect x="2.5" y="16" width="8" height="5" rx="1.5" /><rect x="13.5" y="16" width="8" height="5" rx="1.5" /><path d="M12 8v4M6.5 16v-4h11v4" /></svg>,
  ajuda: <svg {...ic}><circle cx="12" cy="12" r="9" /><path d="M9.5 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.4-1.1.9-1.1 1.8M12 16.5h.01" /></svg>,
  clientes: <svg {...ic}><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.5a3.5 3.5 0 0 1 0 7M18 14c2.2.6 3.5 2.8 3.5 6" /></svg>,
  buscar: <svg {...ic}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>,
  mais: <svg {...ic}><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></svg>,
}

// [path, label, short label (phone tab), icon, on the phone's tab bar]
export const ADMIN_NAV = [
  ['/admin', 'Hoje', 'Hoje', 'hoje', true],
  ['/admin/precisa', 'Precisa de você', 'Precisa', 'precisa', true],
  ['/admin/quadro', 'Quadro', 'Quadro', 'quadro', true],
  ['/admin/calendario', 'Calendário', 'Calendário', 'calendario', true],
  ['/admin/revisao', 'Revisão semanal', 'Revisão', 'revisao', false],
  ['/admin/planejamento', 'Planejamento', 'Planejamento', 'planejamento', false],
  ['/admin/ideias', 'Ideias', 'Ideias', 'ideias', false],
  ['/admin/desempenho', 'Desempenho', 'Desempenho', 'desempenho', false],
  ['/admin/fluxograma', 'Fluxograma', 'Fluxograma', 'fluxograma', false],
  ['/admin/clientes', 'Clientes', 'Clientes', 'clientes', false],
  ['/admin/ajuda', 'Como funciona', 'Como funciona', 'ajuda', false],
]

function Count({ n, light }) {
  if (!n) return null
  return (
    <span data-count className={`ml-auto h-5 min-w-5 px-1.5 rounded-full grid place-items-center text-[11px] font-extrabold tabular-nums ${light ? 'bg-paper text-signal' : 'bg-signal text-paper'}`}>
      {n}
    </span>
  )
}

export default function AdminShell() {
  const [pedidos, setPedidos] = useState(null)
  const [error, setError] = useState(null)
  const [more, setMore] = useState(false)
  const [search, setSearch] = useState(false)
  const [hoje, setHoje] = useState(null)
  const [hojeFailed, setHojeFailed] = useState(false)
  const [updatedAt, setUpdatedAt] = useState(null) // modo TV: time of the last good refresh
  const { pathname } = useLocation()

  const reload = useCallback(() => {
    setError(null)
    return api.admin().then(setPedidos).catch(setError)
  }, [])
  // 6.3: Hoje + Precisa de você (admin.php ?view=hoje), reloaded on every page change: the menu's count = its rows
  const reloadHoje = useCallback(() => api.adminHoje().then((h) => { setHoje(h); setHojeFailed(false); setUpdatedAt(new Date()) }).catch(() => setHojeFailed(true)), [])
  useEffect(() => { reload() }, [reload])
  useEffect(() => { if (pedidos) reloadHoje() }, [pathname, pedidos, reloadHoje])
  useEffect(() => { setMore(false) }, [pathname])
  // Modo TV (6.13): nobody touches the screen, so it refreshes itself every minute. A failed refresh keeps the last good
  // data on screen (the stick's Wi-Fi drops); the clock at the bottom says how old it is.
  useEffect(() => {
    if (!document.documentElement.classList.contains('tv')) return undefined
    const id = setInterval(() => { api.admin().then(setPedidos).catch(() => {}); reloadHoje() }, 60000)
    return () => clearInterval(id)
  }, [reloadHoje])

  const signedIn = Boolean(pedidos)
  useEffect(() => { // Ctrl K anywhere; "/" when not typing
    if (!signedIn) return undefined
    const k = (e) => {
      const typing = e.target.closest?.('input, textarea, select, [contenteditable]')
      if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
        e.preventDefault()
        if (!document.querySelector('[role="dialog"]')) setSearch(true)
      }
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [signedIn])

  const signedOut = () => { setPedidos(null); setError({ status: 401 }) }
  const sair = async () => { try { await api.adminLogout() } finally { signedOut() } }

  if (error?.status === 401 || error?.status === 404) {
    return (
      <Message kicker="Painel do Bruno" title="Entre pelo seu link">
        Abra o seu link de administrador (o que termina em /a/…) e digite o seu PIN.
      </Message>
    )
  }
  if (!pedidos && !error) return <Splash />

  const count = hoje ? hoje.needs.length : (pedidos?.requests?.length ?? 0)
  const ctx = { pedidos, setPedidos, reload, failed: Boolean(error), signedOut, hoje, hojeFailed, reloadHoje }
  const inMore = ADMIN_NAV.some(([to, , , , tab]) => !tab && pathname.startsWith(to))

  return (
    <div className="min-h-dvh bg-mist text-navy lg:flex">
      {/* desktop: side menu */}
      <aside className="hidden lg:flex flex-col w-64 shrink-0 bg-navy text-paper sticky top-0 h-dvh px-4 py-6" aria-label="Menu">
        <Link to="/admin" className="px-2"><Wordmark variant="inline" size={22} /></Link>
        <button type="button" onClick={() => setSearch(true)} aria-label="Buscar" className="mt-6 flex items-center gap-3 rounded-xl bg-paper/10 px-3 h-11 text-[14px] font-medium text-paper/80 hover:bg-paper/[0.16] hover:text-paper transition">
          {I.buscar}Buscar<kbd className="ml-auto font-body text-[14px] text-paper/70 whitespace-nowrap">Ctrl K</kbd>
        </button>
        <nav className="mt-3 flex min-h-0 flex-col gap-0.5 overflow-y-auto [scrollbar-width:none] [&>a]:shrink-0 [&::-webkit-scrollbar]:hidden">
          {ADMIN_NAV.map(([to, label, , icon]) => (
            <NavLink key={to} to={to} end={to === '/admin'}
              className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 h-11 text-[14px] font-semibold whitespace-nowrap transition ${
                isActive ? 'bg-paper text-navy' : 'text-paper/75 hover:bg-paper/10 hover:text-paper'}`}>
              {({ isActive }) => (<>{I[icon]}{label}{to === '/admin/precisa' && <Count n={count} light={!isActive} />}</>)}
            </NavLink>
          ))}
        </nav>
        <button type="button" onClick={sair} className="mt-auto shrink-0 self-start px-3 py-2 text-[13px] font-semibold text-paper/60 hover:text-paper">
          Sair
        </button>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col min-h-dvh">
        {/* phone: header */}
        <header className="lg:hidden bg-navy text-paper px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-3 sticky top-0 z-20">
          <div className="flex items-center justify-between min-h-9">
            <Link to="/admin"><Wordmark variant="inline" size={22} /></Link>
            <button type="button" onClick={() => setSearch(true)} aria-label="Buscar" className="-mr-2.5 h-11 w-11 grid place-items-center rounded-full active:bg-paper/10">{I.buscar}</button>
          </div>
        </header>

        <p className="tv-only fixed bottom-1 right-3 z-50 text-[11px] font-semibold text-navy" aria-live="off">
          {updatedAt ? `atualizado às ${updatedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : ''}{hojeFailed ? ' · sem conexão' : ''}
        </p>
        <main className="flex-1 pb-[calc(5rem+env(safe-area-inset-bottom))] lg:pb-10">
          <Outlet context={ctx} />
        </main>

        {search && <AdminSearch pages={ADMIN_NAV} onClose={() => setSearch(false)} />}

        {/* phone: "Mais" sheet */}
        {more && (
          <div className="lg:hidden fixed inset-0 z-30 bg-navy/40" onClick={() => setMore(false)}>
            <nav aria-label="Mais" onClick={(e) => e.stopPropagation()}
              className="absolute bottom-0 inset-x-0 rounded-t-3xl bg-paper px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))]">
              {ADMIN_NAV.filter(([, , , , tab]) => !tab).map(([to, label, , icon]) => (
                <NavLink key={to} to={to} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 h-12 text-[15px] font-semibold whitespace-nowrap ${isActive ? 'bg-navy text-paper' : 'text-navy'}`}>
                  {I[icon]}{label}
                </NavLink>
              ))}
              <button type="button" onClick={sair} className="mt-2 px-3 h-11 text-[13px] font-semibold text-navy/60">Sair</button>
            </nav>
          </div>
        )}

        {/* phone: bottom tabs */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-paper/95 backdrop-blur border-t border-navy/10 pb-[env(safe-area-inset-bottom)]" aria-label="Navegação">
          <div className="grid grid-cols-5 max-w-md mx-auto">
            {ADMIN_NAV.filter(([, , , , tab]) => tab).map(([to, , short, icon]) => (
              <NavLink key={to} to={to} end={to === '/admin'}
                className={({ isActive }) => `relative flex flex-col items-center justify-center gap-1 h-[4.25rem] text-[11px] font-semibold whitespace-nowrap ${isActive && !more ? 'text-navy' : 'text-navy/65'}`}>
                {({ isActive }) => (
                  <>
                    <span className={`absolute top-0 h-[3px] w-9 rounded-b-full ${isActive && !more ? 'bg-signal' : 'bg-transparent'}`} />
                    <span className="relative">{I[icon]}{to === '/admin/precisa' && count > 0 && (
                      <span data-count className="absolute -top-1.5 -right-2.5 h-4 min-w-4 px-1 rounded-full bg-signal text-paper grid place-items-center text-[10px] font-extrabold tabular-nums">{count}</span>
                    )}</span>
                    {short}
                  </>
                )}
              </NavLink>
            ))}
            <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more}
              className={`relative flex flex-col items-center justify-center gap-1 h-[4.25rem] text-[11px] font-semibold whitespace-nowrap ${more || inMore ? 'text-navy' : 'text-navy/65'}`}>
              <span className={`absolute top-0 h-[3px] w-9 rounded-b-full ${more || inMore ? 'bg-signal' : 'bg-transparent'}`} />
              {I.mais}Mais
            </button>
          </div>
        </nav>
      </div>
    </div>
  )
}
