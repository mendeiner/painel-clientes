// /conta: the client's account page (Bruno, 2026-12-08). Who is logged in, their brands, the calendar
// subscription (step 1.7), push notifications (step 3.3), installing the app (step 1.8) and "Sair".
import { Link } from 'react-router'
import { viewingAs } from '../lib/api'
import { installPath, savedLink, useSession } from '../lib/session'
import { isStandalone, platformOf } from '../lib/device'
import { waLink } from '../lib/whatsapp'
import CalendarCard from '../components/CalendarCard'
import PushCard from '../components/PushCard'

function Row({ to, href, onClick, children, danger }) {
  const cls = `w-full flex items-center justify-between px-4 py-4 text-[15px] font-semibold text-left ${danger ? 'text-signal' : 'text-navy'}`
  const arrow = <span className="text-navy/30" aria-hidden="true">›</span>
  if (to) return <Link to={to} className={cls}>{children}{arrow}</Link>
  if (href) return <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{children}{arrow}</a>
  return <button type="button" onClick={onClick} className={cls}>{children}</button>
}

export default function Conta() {
  const { session, logout } = useSession()
  const link = savedLink()
  const canInstall = !viewingAs() && !isStandalone() && platformOf() !== 'desktop'
  const brands = session?.brands || []
  return (
    <>
      <div className="px-5 pt-5 pb-1">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50">Conta</p>
        <h1 className="font-body font-extrabold text-[28px] leading-tight tracking-tight mt-1">{session?.client?.name}</h1>
        {brands.length > 1 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3">
            {brands.map((b) => (
              <span key={b.key} className="flex items-center gap-1.5 text-[13px] font-semibold text-navy/70">
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: b.color }} />{b.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <CalendarCard />
      <PushCard />

      <div className="mx-5 mt-5 rounded-2xl border border-navy/10 divide-y divide-navy/10">
        {canInstall && <Row to={installPath()}>Instalar o painel no celular</Row>}
        <Row href={waLink('Oi Bruno, ')}>Falar com o Bruno no WhatsApp</Row>
        <Row onClick={logout} danger>Sair deste celular</Row>
      </div>
      <p className="px-5 pt-3 pb-6 text-[11px] text-navy/45 leading-relaxed">
        Ao sair, os dados salvos neste celular são apagados. Para entrar de novo, {link ? 'abra o seu link e digite o PIN' : 'digite o seu código de 6 dígitos'}.
      </p>
    </>
  )
}
