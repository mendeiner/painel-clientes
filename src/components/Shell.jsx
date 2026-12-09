// Logged-in frame: navy header (brand + client) · paper content · bottom tab bar.
import { NavLink, Outlet } from 'react-router'
import { useSession } from '../lib/session'
import Wordmark from './Wordmark'
import { InstallBar, OfflineBar } from './AppBars'

export default function Shell() {
  const { session } = useSession()
  return (
    <div className="min-h-dvh bg-paper text-navy flex flex-col">
      <header className="bg-navy text-paper px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-3 sticky top-0 z-20">
        <div className="flex items-center justify-between min-h-9">
          <Wordmark variant="inline" size={22} />
        </div>
        <p className="text-paper/70 text-[14px] mt-1 truncate">
          Olá, <span className="text-paper font-semibold">{session?.client?.name}</span>
        </p>
        <OfflineBar />
      </header>

      <div className="flex-1 pb-[calc(4.5rem+env(safe-area-inset-bottom))]">
        <InstallBar />
        <Outlet />
      </div>

      <nav
        className="fixed bottom-0 inset-x-0 z-20 bg-paper/95 backdrop-blur border-t border-navy/10 pb-[env(safe-area-inset-bottom)]"
        aria-label="Navegação"
      >
        <div className="grid grid-cols-4 max-w-md mx-auto">
          <Tab to="/semana" label="Semana" icon={<IconWeek />} />
          <Tab to="/mes" label="Mês" icon={<IconMonth />} />
          <Tab to="/sugestoes" label="Sugestões" icon={<IconIdea />} />
          <Tab to="/conta" label="Conta" icon={<IconAccount />} />
        </div>
      </nav>
    </div>
  )
}

function Tab({ to, label, icon }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `relative flex flex-col items-center justify-center gap-1 h-[4.5rem] text-[10px] font-semibold uppercase tracking-[0.18em] transition ${
          isActive ? 'text-navy' : 'text-navy/40'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <span className={`absolute top-0 h-[3px] w-10 rounded-b-full transition ${isActive ? 'bg-signal' : 'bg-transparent'}`} />
          {icon}
          {label}
        </>
      )}
    </NavLink>
  )
}

const ic = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', 'aria-hidden': true }
const IconWeek = () => (
  <svg {...ic}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M7 14h2M11 14h2M15 14h2" /></svg>
)
const IconAccount = () => (
  <svg {...ic}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></svg>
)
const IconIdea = () => (
  <svg {...ic}><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z" /></svg>
)
const IconMonth = () => (
  <svg {...ic}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4M7 14h.01M12 14h.01M17 14h.01M7 18h.01M12 18h.01M17 18h.01" /></svg>
)
