// "Adicionar ao meu calendário" (step 1.7): subscribes the client's own calendar app to their recordings.
//   iPhone / iPad → webcal:// (opens Apple Calendar's "Assinar").
//   Android       → Google Calendar "add by URL" (cid=webcal://…).
//   Computer      → both, plus "Copiar link" for Outlook and others.
// Recordings only (never posts). Calendar apps refresh on their own schedule (Google can take hours).
import { useState } from 'react'
import { useSession } from '../lib/session'

export function platformOf(ua = navigator.userAgent, touch = navigator.maxTouchPoints || 0) {
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'desktop'
}
export const googleUrl = (webcalUrl) => `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(webcalUrl)}`

const btn = 'w-full inline-flex items-center justify-center gap-2 rounded-full h-12 px-5 text-[12px] font-semibold uppercase tracking-[0.12em] active:scale-[0.98] transition'

export default function CalendarCard() {
  const { session } = useSession()
  const [copied, setCopied] = useState(false)
  const cal = session?.calendar
  if (!cal) return null
  const p = platformOf()
  const copy = async () => {
    try { await navigator.clipboard.writeText(cal.httpsUrl); setCopied(true); setTimeout(() => setCopied(false), 2200) } catch { /* the link stays visible below */ }
  }
  return (
    <section className="mx-5 mt-6 rounded-2xl bg-navy text-paper px-5 py-5">
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-signal">Gravações no seu calendário</p>
      <p className="text-[15px] font-semibold leading-snug mt-1.5">
        Receba cada gravação marcada no calendário do seu celular. Atualiza sozinho.
      </p>
      <div className="flex flex-col gap-2 mt-4">
        {(p === 'ios' || p === 'desktop') && (
          <a href={cal.webcalUrl} className={`${btn} bg-paper text-navy`}>
            {p === 'ios' ? 'Adicionar ao meu calendário' : 'Apple / Outlook'}
          </a>
        )}
        {(p === 'android' || p === 'desktop') && (
          <a href={googleUrl(cal.webcalUrl)} target="_blank" rel="noopener noreferrer" className={`${btn} bg-paper text-navy`}>
            {p === 'android' ? 'Adicionar ao meu calendário' : 'Google Agenda'}
          </a>
        )}
        {p === 'desktop' && (
          <button type="button" onClick={copy} className={`${btn} border border-paper/30 text-paper`}>{copied ? 'Link copiado ✓' : 'Copiar link'}</button>
        )}
      </div>
      <p className="text-[11px] text-paper/60 leading-relaxed mt-3">
        Só as gravações (os posts ficam aqui no painel).
        {p === 'ios' && ' No iPhone, toque em "Assinar" para confirmar.'}
        {p === 'android' && ' No Google, confirme em "Adicionar". O Google Agenda pode levar algumas horas para mostrar uma mudança.'}
        {p === 'desktop' && ' O Google Agenda pode levar algumas horas para mostrar uma mudança.'}
      </p>
    </section>
  )
}
