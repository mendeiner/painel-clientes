// "Adicionar ao meu calendário" (step 1.7): subscribes the client's own calendar app to their recordings.
//   iPhone / iPad → webcal:// (opens Apple Calendar's "Assinar").
//   Android       → Google Calendar "add by URL" (cid=webcal://…).
//   Computer      → both, plus "Copiar link" for Outlook and others.
// Recordings only (never posts). Calendar apps refresh on their own schedule (Google can take hours).
import { useState } from 'react'
import { useSession } from '../lib/session'
import { platformOf } from '../lib/device'

export const googleUrl = (webcalUrl) => `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl)}`

const btn = 'inline-flex min-h-11 items-center justify-center rounded-xl px-4 py-2 text-sm font-semibold transition'

export default function CalendarCard() {
  const { session } = useSession()
  const [copyStatus, setCopyStatus] = useState(null)
  const cal = session?.calendar
  if (!cal) return null
  const p = platformOf()
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(cal.httpsUrl)
      setCopyStatus('copied')
    } catch {
      setCopyStatus('manual')
    }
  }
  return (
    <section className="mx-4 mt-3 rounded-2xl border border-navy/10 bg-paper p-5" aria-labelledby="calendario-conta">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-mist" aria-hidden="true">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4m8-4v4m-6 8h4m-2-2v4" />
          </svg>
        </span>
        <div>
          <h2 id="calendario-conta" className="text-base font-bold">Gravações no seu calendário</h2>
          <p className="mt-1 text-sm leading-relaxed text-navy/75">As gravações confirmadas aparecem na sua agenda e se atualizam automaticamente.</p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2 [&>*]:grow">
        {(p === 'ios' || p === 'desktop') && (
          <a href={cal.webcalUrl} className={`${btn} bg-navy text-paper hover:bg-navy/90`}>
            {p === 'ios' ? 'Adicionar ao meu calendário' : 'Apple / Outlook'}
          </a>
        )}
        {(p === 'android' || p === 'desktop') && (
          <a href={googleUrl(cal.webcalUrl)} target="_blank" rel="noopener noreferrer" className={`${btn} bg-navy text-paper hover:bg-navy/90`}>
            {p === 'android' ? 'Adicionar ao meu calendário' : 'Google Agenda'}
          </a>
        )}
        {p === 'desktop' && (
          <button type="button" onClick={copy} className={`${btn} border border-navy/20 hover:bg-mist`}>Copiar link</button>
        )}
      </div>
      {copyStatus === 'copied' && <p role="status" className="mt-2 text-xs font-semibold">Link copiado.</p>}
      {copyStatus === 'manual' && (
        <label className="mt-3 block text-xs font-semibold">
          Selecione e copie o link da sua agenda
          <input readOnly value={cal.httpsUrl} onFocus={(e) => e.target.select()} className="mt-1 min-h-11 w-full min-w-0 rounded-lg border border-navy/20 px-3 text-base" />
        </label>
      )}
      <p className="mt-3 text-xs leading-relaxed text-navy/70">
        {p === 'ios' && 'No iPhone, toque em "Assinar" para confirmar.'}
        {p === 'android' && 'Toque em "Adicionar" para confirmar. Mudanças podem levar algumas horas para aparecer no Google Agenda.'}
        {p === 'desktop' && 'Mudanças podem levar algumas horas para aparecer no Google Agenda.'}
      </p>
    </section>
  )
}
