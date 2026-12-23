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
    <div role="status" className="mt-2.5 -mx-5 -mb-3 px-5 py-2 bg-signal text-paper text-[12px] font-semibold flex items-center justify-between gap-3">
      <span>Sem conexão · dados {savedAtLabel(since)}</span>
      <button type="button" onClick={() => window.location.reload()} className="text-[10px] uppercase tracking-[0.18em] underline underline-offset-2">Atualizar</button>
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
    <div className="mx-5 mt-4 rounded-xl border border-navy/10 bg-navy/[0.03] pl-4 pr-1 py-1 flex items-center gap-2">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-navy/60 shrink-0" aria-hidden="true">
        <rect x="6" y="2" width="12" height="20" rx="2" /><path d="M12 7v7M9 11l3 3 3-3" />
      </svg>
      <Link to={installPath()} className="flex-1 py-2 text-[13px] font-semibold text-navy">
        Instale o painel no celular <span className="text-signal">→</span>
      </Link>
      <button type="button" onClick={hide} aria-label="Fechar dica" className="h-9 w-9 grid place-items-center text-navy/40 text-lg">×</button>
    </div>
  )
}
