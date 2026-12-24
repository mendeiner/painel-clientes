// Thin bars under the header (step 1.8):
//   OfflineBar  "Sem conexão · dados de hoje, 14:32" while the answers come from the phone's saved copy.
//   InstallBar  "Instale o painel no celular" on a phone browser (not in the installed app), until dismissed.
import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useOfflineSince } from '../lib/pwa'
import { isStandalone, platformOf } from '../lib/device'
import { viewingAs } from '../lib/api'
import { installPath } from '../lib/session'

const pad = (n) => String(n).padStart(2, '0')
export function savedAtLabel(iso, now = new Date()) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'da última visita'
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`
  return d.toDateString() === now.toDateString() ? `de hoje, ${hm}` : `de ${pad(d.getDate())}/${pad(d.getMonth() + 1)}, ${hm}`
}

export function OfflineBar() {
  const since = useOfflineSince()
  if (!since) return null
  return (
    <div className="border-t border-navy/10 bg-paper text-navy">
      <div className="mx-auto flex max-w-[92rem] items-center justify-between gap-3 px-4">
        <span role="status" className="flex items-center gap-2 py-2 text-xs font-semibold">
          <span className="h-2 w-2 shrink-0 rounded-full bg-signal" aria-hidden="true" />
          <span>Sem conexão · dados {savedAtLabel(since)}</span>
        </span>
        <button type="button" onClick={() => window.location.reload()} className="min-h-11 rounded-lg px-2 text-xs font-bold underline underline-offset-4">Atualizar</button>
      </div>
    </div>
  )
}

const HIDE_KEY = 'painel_dica_instalar'

export function InstallBar() {
  const [hidden, setHidden] = useState(() => { try { return localStorage.getItem(HIDE_KEY) === '1' } catch { return false } })
  const { pathname } = useLocation()
  if (pathname === '/conta' || hidden || viewingAs() || isStandalone() || platformOf() === 'desktop') return null
  const hide = () => { setHidden(true); try { localStorage.setItem(HIDE_KEY, '1') } catch { /* private mode */ } }
  return (
    <div className="mx-4 mt-4 flex items-center gap-2 rounded-xl border border-navy/10 bg-paper p-1">
      <Link to={installPath()} className="flex min-h-11 flex-1 items-center gap-3 rounded-lg px-2 text-[13px] font-semibold text-navy hover:bg-mist">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-navy/70" aria-hidden="true">
          <rect x="6" y="2" width="12" height="20" rx="2" /><path d="M12 7v7M9 11l3 3 3-3" />
        </svg>
        <span>Instale o painel no celular</span>
        <span className="ml-auto" aria-hidden="true">→</span>
      </Link>
      <button type="button" onClick={hide} aria-label="Fechar dica" className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-xl text-navy/70 hover:bg-mist">×</button>
    </div>
  )
}
