// Step 2.4: the form behind "Pedir remarcação" (recording detail) and "Sugerir gravação" (/gravacao/nova):
// a text (why / what to record) + 1–3 dates. Checks the same rules as the server before sending.
import { useEffect, useRef, useState } from 'react'
import { useSession } from '../lib/session'
import { checkRequest, emptyOption, optionsToSend, serverError, textLeft, todaySp } from '../lib/requests'
import DateOptions from './DateOptions'

const kicker = 'text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50'

/**
 * id: prefix for field ids · textLabel / placeholder / emptyText: the text question · datesLabel: the dates question
 * send(text, options) → Promise of the server's answer, given to onSent · children: extra fields on top (brand)
 */
export default function RequestForm({ id, title, textLabel, placeholder, emptyText, datesLabel, datesHelp, submitLabel,
  send, onSent, onCancel, autoFocus = false, children }) {
  const { lost } = useSession()
  const [text, setText] = useState('')
  const [options, setOptions] = useState([emptyOption()])
  const [error, setError] = useState(null) // { field: 'text' | 'date' | 'form', message }
  const [sending, setSending] = useState(false)
  const area = useRef(null)
  useEffect(() => { if (autoFocus) area.current?.focus() }, [autoFocus])
  const today = todaySp()
  const left = textLeft(text)
  const errorOn = (field) => error?.field === field && error.message

  const submit = async (e) => {
    e.preventDefault()
    const bad = checkRequest({ text, options, today, emptyText })
    if (bad) { setError(bad); return }
    setSending(true)
    setError(null)
    try {
      onSent(await send(text.trim(), optionsToSend(options)))
    } catch (err) {
      lost(err)
      setError(serverError(err, emptyText))
      setSending(false)
    }
  }

  return (
    <form noValidate onSubmit={submit} aria-label={title} className="mx-5 mt-5 rounded-2xl border border-navy/10 px-4 py-4">
      <h2 className={kicker}>{title}</h2>
      {children}
      <label htmlFor={`${id}-text`} className="block text-[15px] font-semibold mt-3">{textLabel}</label>
      <textarea id={`${id}-text`} ref={area} rows={3} value={text} disabled={sending} placeholder={placeholder}
        onChange={(e) => { setText(e.target.value); setError(null) }}
        aria-invalid={Boolean(errorOn('text'))} aria-describedby={`${id}-text-help`}
        className={`mt-2 w-full rounded-xl bg-paper border px-3.5 py-3 text-[16px] leading-snug outline-none focus:border-navy/50 ${
          errorOn('text') ? 'border-signal' : 'border-navy/20'}`} />
      <p id={`${id}-text-help`} aria-live="polite" className={`text-[12px] mt-1 flex justify-between gap-3 ${errorOn('text') ? 'text-signal' : 'text-navy/50'}`}>
        <span>{errorOn('text') || ''}</span>
        {left < 100 && <span className={`shrink-0 tabular-nums ${left < 0 ? 'text-signal' : ''}`}>{left}</span>}
      </p>

      <p id={`${id}-dates-legend`} className="text-[15px] font-semibold mt-3">{datesLabel}</p>
      <p id={`${id}-dates-help`} aria-live="polite" className={`text-[12px] mt-0.5 mb-2.5 ${errorOn('date') ? 'text-signal' : 'text-navy/50'}`}>
        {errorOn('date') || datesHelp}
      </p>
      <DateOptions id={`${id}-dates`} value={options} onChange={(v) => { setOptions(v); setError(null) }} today={today}
        disabled={sending} invalid={Boolean(errorOn('date'))} describedBy={`${id}-dates-help`} />

      {errorOn('form') && <p role="alert" className="text-[13px] font-semibold text-signal mt-3">{error.message}</p>}
      {/* side by side; on a very narrow phone (320 px) one under the other, never a label on 2 lines */}
      <div className="flex flex-wrap gap-2.5 mt-4">
        <button type="submit" disabled={sending}
          className="flex-[1_0_auto] whitespace-nowrap px-5 rounded-full h-12 bg-navy text-paper text-[13px] font-semibold uppercase tracking-[0.12em] active:scale-[0.98] transition disabled:opacity-60">
          {sending ? 'Enviando…' : submitLabel}
        </button>
        <button type="button" onClick={onCancel} disabled={sending}
          className="flex-[1_0_auto] whitespace-nowrap rounded-full h-12 px-4 border border-navy/20 text-navy text-[13px] font-semibold uppercase tracking-[0.12em] disabled:opacity-60">
          Cancelar
        </button>
      </div>
    </form>
  )
}
