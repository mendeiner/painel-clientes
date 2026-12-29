// /conta: the client's account page (Bruno, 2026-12-08). Who is logged in, their brands, the calendar
// subscription (step 1.7), push notifications (step 3.3), installing the app (step 1.8) and "Sair".
import { Link } from 'react-router'
import { viewingAs } from '../lib/api'
import { installPath, savedLink, useSession } from '../lib/session'
import { isStandalone, platformOf } from '../lib/device'
import { waLink } from '../lib/whatsapp'
import BrandLogo from '../components/BrandLogo'
import CalendarCard from '../components/CalendarCard'
import PushCard from '../components/PushCard'

function Row({ to, href, onClick, children, danger }) {
  const cls = `w-full flex items-center justify-between px-4 py-3 text-[14px] font-semibold text-left ${danger ? 'text-signal' : 'text-navy'}`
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
      <div className="px-4 pb-1 pt-3.5">
        <h1 className="text-[20px] font-extrabold leading-tight tracking-tight sm:text-3xl">Conta</h1>
        <p className="mt-1 text-sm font-semibold text-navy/75">{session?.pessoa ? `${session.pessoa.nome} · ${session.client.name}` : session?.client?.name}</p>
        {brands.length > 1 && (
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 mt-3">
            {brands.map((b) => (
              <span key={b.key} className="flex items-center gap-1.5 text-[13px] font-semibold text-navy/70">
                <BrandLogo brand={b} size={22} />{b.name}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="grid max-w-6xl items-start sm:grid-cols-2">
        <CalendarCard />
        <PushCard />
      </div>

      <div className="mx-4 mt-5 max-w-xl divide-y divide-navy/10 rounded-2xl border border-navy/10 bg-paper">
        {canInstall && <Row to={installPath()}>Instalar o painel no celular</Row>}
        <Row href={waLink('Oi Bruno, ')}>Falar com o Bruno no WhatsApp</Row>
        <Row onClick={logout} danger>Sair deste celular</Row>
      </div>
      <p className="max-w-xl px-4 pb-6 pt-3 text-xs leading-relaxed text-navy/70">
        Ao sair, os dados salvos neste celular são apagados. Para entrar de novo, {link ? 'abra o seu link e digite o PIN' : 'digite o seu código de 6 dígitos'}.
      </p>
    </>
  )
}
