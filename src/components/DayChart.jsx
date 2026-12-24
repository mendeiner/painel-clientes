// 6.9 One number per day: a line (followers, views) or columns (interactions by publishing day). Plain SVG, one axis.
//   Hover, touch or the arrow keys show the day's value; "Ver números" has the same values as a table.
//   A day without a number is a gap in the line, never a zero.
import { useEffect, useRef, useState } from 'react'
import { full, short, dayLong, dayShort } from '../lib/metrics'

const H = 190
const PAD = { l: 48, r: 14, t: 14, b: 28 }

function ticksOf(lo, hi, whole) {
  const raw = (hi - lo || 1) / 3
  const p = 10 ** Math.floor(Math.log10(raw))
  let step = [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw)
  if (whole) step = Math.max(1, Math.ceil(step))
  const from = Math.floor(lo / step) * step
  const out = []
  for (let v = from; out.length < 8; v += step) { out.push(v); if (v >= hi) break }
  return out
}

export default function DayChart({ days, field, color, bars = false, unit }) {
  const box = useRef(null)
  const [w, setW] = useState(0)
  const [at, setAt] = useState(null)
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(box.current)
    return () => ro.disconnect()
  }, [])
  useEffect(() => { setAt(null) }, [days, field])

  const values = days.map((d) => d[field])
  const known = values.filter((v) => v !== null)
  const hi = Math.max(...known, 1)
  const lo = bars || field === 'views' ? 0 : Math.min(...known)
  const ticks = ticksOf(lo, hi, true)
  const [y0, y1] = [ticks[0], ticks.at(-1)]
  const band = (w - PAD.l - PAD.r) / days.length
  const x = (i) => PAD.l + band * (i + 0.5)
  const y = (v) => H - PAD.b - ((v - y0) / (y1 - y0 || 1)) * (H - PAD.t - PAD.b)
  const base = H - PAD.b

  const runs = [] // stretches of days with a number
  values.forEach((v, i) => {
    if (v === null) return
    if (i && values[i - 1] !== null) runs.at(-1).push(i)
    else runs.push([i])
  })
  const last = values.findLastIndex((v) => v !== null)
  const every = Math.max(1, Math.ceil(days.length / Math.max(2, Math.floor((w - PAD.l) / 64))))
  const colW = Math.max(2, Math.min(24, band - 2))

  const pick = (e) => {
    const i = Math.floor((e.clientX - box.current.getBoundingClientRect().left - PAD.l) / band)
    setAt(Math.min(days.length - 1, Math.max(0, i)))
  }
  const key = (e) => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
    if (!move) return
    e.preventDefault()
    setAt((i) => Math.min(days.length - 1, Math.max(0, (i ?? last) + move)))
  }

  return (
    <div>
      <div ref={box} className="relative" style={{ height: H }}>
        {w > 0 && (
          <svg width={w} height={H} role="img" tabIndex={0} aria-label={`${unit} por dia. Use as setas para ver cada dia.`}
            className="block rounded-lg touch-pan-y focus:outline-none focus-visible:ring-2 focus-visible:ring-navy/40"
            onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} onKeyDown={key} onBlur={() => setAt(null)}>
            {ticks.map((t) => (
              <g key={t}>
                <line x1={PAD.l} x2={w - PAD.r} y1={y(t)} y2={y(t)} stroke="#01224D" strokeOpacity={t === y0 ? 0.22 : 0.09} />
                <text x={PAD.l - 8} y={y(t) + 4} textAnchor="end" fontSize="12" fill="#01224D" fillOpacity="0.65" className="tabular-nums">{y1 >= 10000 && y0 === 0 ? short(t) : full(t)}</text>
              </g>
            ))}
            {days.map((d, i) => (i % every === 0 && x(i) < w - 24 ? <text key={d.dia} x={x(i)} y={H - 8} textAnchor="middle" fontSize="12" fill="#01224D" fillOpacity="0.65">{dayShort(d.dia)}</text> : null))}
            {at !== null && <line x1={x(at)} x2={x(at)} y1={PAD.t} y2={base} stroke="#01224D" strokeOpacity="0.35" />}
            {bars ? values.map((v, i) => {
              if (!v) return null
              const top = y(v)
              const r = Math.min(4, colW / 2, base - top)
              const l = x(i) - colW / 2
              return <path key={days[i].dia} fill={color} fillOpacity={at === null || at === i ? 1 : 0.55} d={`M${l},${base}V${top + r}Q${l},${top} ${l + r},${top}H${l + colW - r}Q${l + colW},${top} ${l + colW},${top + r}V${base}Z`} />
            }) : (
              <>
                {runs.filter((r) => r.length > 1).map((r) => {
                  const line = r.map((i) => `${x(i)},${y(values[i])}`).join('L')
                  return (
                    <g key={r[0]}>
                      <path d={`M${x(r[0])},${base}L${line}L${x(r.at(-1))},${base}Z`} fill={color} fillOpacity="0.1" />
                      <path d={`M${line}`} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
                    </g>
                  )
                })}
                {runs.filter((r) => r.length === 1 && r[0] !== last).map(([i]) => <circle key={i} cx={x(i)} cy={y(values[i])} r="3" fill={color} />)}
                {last >= 0 && <circle cx={x(at !== null && values[at] !== null ? at : last)} cy={y(values[at !== null && values[at] !== null ? at : last])} r="5" fill={color} stroke="#fff" strokeWidth="2" />}
              </>
            )}
          </svg>
        )}
        {at !== null && (
          <div role="status" className="pointer-events-none absolute top-0 z-10 rounded-lg bg-navy text-paper px-3 py-2 shadow-lg whitespace-nowrap"
            style={{ left: Math.min(Math.max(x(at), 70), w - 70), transform: 'translateX(-50%)' }}>
            <p className="text-[15px] font-bold leading-tight">{values[at] === null ? (bars ? 'Nenhum post' : 'Sem número') : full(values[at])}</p>
            <p className="text-[12px] text-paper/80">{unit} · {dayLong(days[at].dia)}</p>
          </div>
        )}
      </div>
      <details className="mt-1">
        <summary className="cursor-pointer list-none inline-flex items-center min-h-11 text-[13px] font-semibold text-navy/70 underline underline-offset-4">Ver números</summary>
        <div className="max-h-56 overflow-y-auto rounded-lg border border-navy/10">
          <table className="w-full text-[13px]">
            <thead className="sr-only"><tr><th>Dia</th><th>{unit}</th></tr></thead>
            <tbody>
              {days.map((d) => (
                <tr key={d.dia} className="border-b border-navy/5 last:border-0">
                  <td className="px-3 py-1.5 text-navy/70">{dayLong(d.dia)}</td><td className="px-3 py-1.5 text-right font-semibold tabular-nums">{full(d[field])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  )
}
