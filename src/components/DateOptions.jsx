// Step 2.4: the 1–3 dates a client can offer Bruno ("Pedir remarcação" / "Sugerir gravação").
// Each option = the phone's own date picker + a period (qualquer horário / manhã / tarde / noite).
import { OPTIONS_MAX, PERIODS, emptyOption, lastDay, optionLabel } from '../lib/requests'

export default function DateOptions({ id, value, onChange, today, disabled, invalid, describedBy }) {
  const set = (i, patch) => onChange(value.map((o, j) => (j === i ? { ...o, ...patch } : o)))
  return (
    <div className="flex flex-col gap-2.5" role="group" aria-labelledby={`${id}-legend`} aria-describedby={describedBy}>
      {value.map((o, i) => (
        <div key={i} className={`rounded-xl border px-3.5 py-3 ${invalid && !o.date ? 'border-signal' : 'border-navy/15'}`}>
          <div className="flex items-center justify-between gap-3">
            <label htmlFor={`${id}-${i}`} className="text-[11px] font-semibold uppercase tracking-[0.16em] text-navy/55">
              {value.length > 1 ? `${i + 1}ª opção` : 'Data'}
            </label>
            {value.length > 1 && (
              <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} disabled={disabled}
                className="text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/55 py-1 pl-3">Remover</button>
            )}
          </div>
          <input id={`${id}-${i}`} type="date" min={today} max={lastDay(today)} value={o.date} disabled={disabled}
            onChange={(e) => set(i, { date: e.target.value })} aria-invalid={Boolean(invalid && !o.date)}
            className="mt-1.5 w-full h-12 rounded-lg bg-paper border border-navy/20 px-3 text-[16px] font-semibold outline-none focus:border-navy/50" />
          {o.date && <p className="text-[12px] text-navy/60 mt-1">{optionLabel(o.date)}</p>}
          <div className="grid grid-cols-3 gap-1.5 mt-2.5" role="group" aria-label={`Horário${value.length > 1 ? ` da ${i + 1}ª opção` : ''}`}>
            {PERIODS.map(([code, label]) => (
              <button key={label} type="button" aria-pressed={o.period === code} onClick={() => set(i, { period: code })} disabled={disabled}
                className={`rounded-full h-10 px-2 text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.97] ${code ? '' : 'col-span-3'} ${
                  o.period === code ? 'bg-navy text-paper' : 'border border-navy/20 text-navy'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
      ))}
      {value.length < OPTIONS_MAX && (
        <button type="button" onClick={() => onChange([...value, emptyOption()])} disabled={disabled}
          className="self-start text-[11px] font-semibold uppercase tracking-[0.16em] text-navy py-1.5">
          + Outra data
        </button>
      )}
    </div>
  )
}
