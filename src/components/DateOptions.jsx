// Step 2.4: the 1–3 dates a client can offer Bruno ("Pedir remarcação" / "Sugerir gravação").
// Each option = the phone's own date picker + a period (qualquer horário / manhã / tarde / noite).
import { OPTIONS_MAX, PERIODS, emptyOption, lastDay, optionLabel } from '../lib/requests'

export default function DateOptions({ id, value, onChange, today, disabled, invalid, describedBy }) {
  const set = (i, patch) => onChange(value.map((o, j) => (j === i ? { ...o, ...patch } : o)))
  return (
    <div className="flex flex-col gap-2.5" role="group" aria-labelledby={`${id}-legend`} aria-describedby={describedBy}>
      {value.map((o, i) => (
        <div key={i} className={`min-w-0 rounded-xl border bg-mist p-3 sm:p-4 ${invalid && !o.date ? 'border-signal' : 'border-navy/10'}`}>
          <div className="mb-1 flex min-h-8 items-center justify-between gap-3">
            <label htmlFor={`${id}-${i}`} className="text-sm font-bold">
              {value.length > 1 ? `${i + 1}ª opção` : 'Data'}
            </label>
            {value.length > 1 && (
              <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} disabled={disabled}
                className="min-h-11 rounded-lg px-2 text-xs font-semibold text-navy/75 hover:bg-navy/[0.06] disabled:opacity-50">Remover</button>
            )}
          </div>
          <input id={`${id}-${i}`} type="date" min={today} max={lastDay(today)} value={o.date} disabled={disabled}
            onChange={(e) => set(i, { date: e.target.value })} aria-invalid={Boolean(invalid && !o.date)}
            aria-describedby={describedBy}
            className="block min-h-12 w-full min-w-0 max-w-full rounded-xl border border-navy/20 bg-paper px-3 text-base font-semibold" />
          {o.date && <p className="mt-1 text-xs font-medium text-navy/75">{optionLabel(o.date)}</p>}
          <p className="mb-1.5 mt-3 text-xs font-semibold text-navy/75">Horário</p>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4" role="group" aria-label={`Horário${value.length > 1 ? ` da ${i + 1}ª opção` : ''}`}>
            {PERIODS.map(([code, label]) => (
              <button key={label} type="button" aria-pressed={o.period === code} onClick={() => set(i, { period: code })} disabled={disabled}
                className={`min-h-11 rounded-lg border px-1 py-1.5 text-xs font-semibold transition disabled:opacity-60 ${code ? '' : 'col-span-3 sm:col-span-1'} ${
                  o.period === code ? 'border-navy bg-navy text-paper' : 'border-navy/15 bg-paper text-navy hover:border-navy/40'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
      ))}
      {value.length < OPTIONS_MAX && (
        <button type="button" onClick={() => onChange([...value, emptyOption()])} disabled={disabled}
          className="min-h-11 self-start rounded-xl border border-dashed border-navy/25 px-4 text-sm font-semibold hover:bg-mist disabled:opacity-60">
          + Outra data
        </button>
      )}
    </div>
  )
}
