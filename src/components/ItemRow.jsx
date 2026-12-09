// One post or recording in a day list. Taps open the detail.
// Left edge: one brand = light navy post / red "Para aprovar" (as in 1.5);
// several brands (1.5a) = the brand's color, "Para aprovar" stays visible through its red chip.
// Recordings are solid navy cards; with several brands they also say which brand.
import { useState } from 'react'
import { Link } from 'react-router'
import { hhmm } from '../lib/dates'
import { PLATFORM, POST_STATUS, RECORDING_STATUS } from '../lib/labels'

const edgeFor = (item, brand) =>
  brand ? { className: 'border-l-[5px]', style: { borderLeftColor: brand.color } }
    : { className: `border-l-[5px] ${item.status === 'para_aprovar' ? 'border-l-signal' : 'border-l-navy/25'}`, style: undefined }

/** A "stories of the day" row (Notion "Stories" ≥ 1): how many, how many already posted. Nothing to open. */
function StoriesDayRow({ item, brand }) {
  const { total, posted } = item.stories
  const done = posted >= total
  const edge = brand ? { className: 'border-l-[5px]', style: { borderLeftColor: brand.color } } : { className: 'border-l-[5px] border-l-navy/25' }
  return (
    <div style={edge.style} className={`flex items-stretch gap-3 rounded-xl px-3 py-3 bg-paper border border-navy/10 text-navy ${edge.className}`}>
      <div className="w-[52px] shrink-0 text-[13px] font-semibold leading-tight pt-0.5">No dia</div>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-navy/50">Stories</p>
        <p className="text-[15px] font-semibold leading-snug mt-0.5">{total} {total === 1 ? 'story' : 'stories'}</p>
        <p className="flex gap-1 mt-1.5" aria-hidden="true">
          {Array.from({ length: Math.min(total, 12) }, (_, i) => (
            <span key={i} className={`h-2 w-2 rounded-full ${i < posted ? 'bg-navy' : 'border border-navy/30'}`} />
          ))}
        </p>
      </div>
      <span className={`self-center shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] ${
        done ? POST_STATUS.publicado.cls : 'bg-navy/[0.06] text-navy/70'}`}>
        {done ? (total === 1 ? 'Postado ✓' : 'Postados ✓') : `${posted} de ${total} ${total === 1 ? 'postado' : 'postados'}`}
      </span>
    </div>
  )
}

export default function ItemRow({ item, day, brand = null }) {
  if (item.kind === 'post' && item.stories) return <StoriesDayRow item={item} brand={brand} />
  const rec = item.kind === 'recording'
  const status = (rec ? RECORDING_STATUS : POST_STATUS)[item.status]
  let time
  if (item.allDay) time = rec ? 'Dia todo' : 'A definir'
  else if (rec) {
    const startsToday = item.start.slice(0, 10) === day
    const endsToday = item.end && item.end.slice(0, 10) === day
    time = `${startsToday ? hhmm(item.start) : '…'}–${item.end ? (endsToday ? hhmm(item.end) : '…') : ''}`
  } else time = hhmm(item.start)
  const edge = rec ? null : edgeFor(item, brand)

  return (
    <Link
      to={rec ? `/gravacao/${item.id}` : `/post/${item.id}`}
      style={edge?.style}
      className={`flex items-stretch gap-3 rounded-xl px-3 py-3 active:scale-[0.99] transition ${
        rec ? 'bg-navy text-paper' : `bg-paper border border-navy/10 text-navy ${edge.className}`
      }`}
    >
      <div className={`w-[52px] shrink-0 text-[13px] font-semibold tabular-nums leading-tight pt-0.5 ${rec ? 'text-paper' : 'text-navy'}`}>
        {time}
      </div>
      <div className="min-w-0 flex-1">
        <p className={`text-[10px] font-semibold uppercase tracking-[0.16em] truncate ${rec ? 'text-signal' : 'text-navy/50'}`}>
          {rec ? 'Gravação' : item.platforms.map((p) => PLATFORM[p]).join(' · ') || 'Post'}
          {rec && brand && (
            <span className="text-paper/80">
              {' · '}<span className="inline-block h-2 w-2 rounded-full align-middle mb-px" style={{ background: brand.color }} /> {brand.name}
            </span>
          )}
        </p>
        <p className="text-[15px] font-semibold leading-snug line-clamp-2 mt-0.5">{item.title}</p>
        {rec && item.address && <p className="text-xs text-paper/70 truncate mt-0.5">{item.address}</p>}
      </div>
      {status && (
        <span className={`self-center shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] ${
          rec ? (item.status === 'confirmada' ? 'bg-paper text-navy' : 'border border-dashed border-paper/50 text-paper') : status.cls
        }`}>
          {status.label}
        </span>
      )}
    </Link>
  )
}

const shortTime = (iso) => { const h = String(Number(iso.slice(11, 13))); const m = iso.slice(14, 16); return m === '00' ? `${h}h` : `${h}h${m}` }

// "2 publicados · 4 agendados" (status words that agree in number)
const COUNT_LABEL = { gravacao: ['a gravar', 'a gravar'], em_producao: ['em produção', 'em produção'], agendado: ['agendado', 'agendados'], publicado: ['publicado', 'publicados'],
  aprovado: ['aprovado', 'aprovados'], ajuste_pedido: ['com ajuste pedido', 'com ajuste pedido'] }
const countLabel = (k, n) => COUNT_LABEL[k]?.[n === 1 ? 0 : 1] ?? k

/** "6 stories · 9h–21h": one row for a day's stories; tap to open the list. */
export function StoriesRow({ group, day, brand = null }) {
  const [open, setOpen] = useState(false)
  const { items } = group
  const first = items[0].start
  const last = items[items.length - 1].start
  const counts = {}
  for (const it of items) if (it.status) counts[it.status] = (counts[it.status] || 0) + 1
  const toApprove = counts.para_aprovar || 0
  const summary = Object.entries(counts).filter(([k]) => k !== 'para_aprovar')
    .map(([k, n]) => `${n} ${countLabel(k, n)}`).join(' · ')
  const edge = edgeFor({ status: toApprove ? 'para_aprovar' : null }, brand)

  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} style={edge.style}
        className={`w-full text-left flex items-stretch gap-3 rounded-xl px-3 py-3 bg-paper border border-navy/10 text-navy active:scale-[0.99] transition ${edge.className}`}>
        <div className="w-[52px] shrink-0 text-[13px] font-semibold tabular-nums leading-tight pt-0.5">
          {shortTime(first)}<span className="text-navy/45">–{shortTime(last)}</span>
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-navy/50">Stories</p>
          <p className="text-[15px] font-semibold leading-snug mt-0.5">{items.length} stories</p>
          {summary && <p className="text-xs text-navy/55 truncate mt-0.5">{summary}</p>}
        </div>
        <span className="self-center shrink-0 flex items-center gap-2">
          {toApprove > 0 && (
            <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] ${POST_STATUS.para_aprovar.cls}`}>
              {toApprove} para aprovar
            </span>
          )}
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"
            className={`text-navy/45 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
        </span>
      </button>
      {open && (
        <div className="flex flex-col gap-2 pl-4 pt-2">
          {items.map((it) => <ItemRow key={it.id} item={it} day={day} brand={brand} />)}
        </div>
      )}
    </div>
  )
}
