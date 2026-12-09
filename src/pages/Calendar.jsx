// "Semana" and "Mês", as agreed in Bruno's look review (1.5):
//   Day cell  = number + up to 2 time bars ("18h", "14h30", "—") + "+N".
//   Bar color = recording solid navy · post light navy · post "Para aprovar" red.
//   Past and future look the same; only today has the red circle.
//   Mês:    tap a day → bottom sheet with its items. Below the grid: legend + "Neste mês" list.
//   Semana: the same bars in one row; tap a day → scroll to it in the week list.
// Several brands (1.5a): brand chips on top; a day cell shows one line per brand (color dot + count),
//   a red dot when something waits for approval and a navy mark for a recording; day lists are grouped
//   by brand. Two or more stories of one brand on one day collapse into one row (any account).
// Recording requests (2.4), on this week's Semana only: "Aguardando confirmação" (requests waiting for Bruno) above the
//   day list, and "Quer gravar algo?" → /gravacao/nova at the end.
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { addDays, addMonths, DIAS_CURTOS, dayLong, dayNum, monthGrid, monthTitle, weekRange } from '../lib/dates'
import ItemRow, { StoriesRow } from '../components/ItemRow'
import { collapseStories, groupByBrand, useBrands } from '../lib/brands'
import { PendingRequests, SuggestRecording } from '../components/PendingRequests'

const MAX_BARS = 2
const MAX_BRAND_LINES = 3

// ── shared bits ─────────────────────────────────────────────────────────────
function Header({ kicker, title, onPrev, onNext, prevLabel, nextLabel }) {
  return (
    <div className="flex items-end justify-between px-5 pt-5 pb-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50">{kicker}</p>
        <h1 className="font-body font-extrabold text-[28px] leading-tight tracking-tight mt-1 truncate">{title}</h1>
      </div>
      <div className="flex gap-1.5 shrink-0 pb-0.5">
        <Arrow dir="prev" onClick={onPrev} label={prevLabel} />
        <Arrow dir="next" onClick={onNext} label={nextLabel} />
      </div>
    </div>
  )
}

function Arrow({ dir, onClick, label }) {
  return (
    <button type="button" onClick={onClick} aria-label={label}
      className="h-10 w-10 rounded-full border border-navy/15 grid place-items-center text-navy active:bg-navy active:text-paper transition">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {dir === 'prev' ? <path d="m15 6-6 6 6 6" /> : <path d="m9 6 6 6-6 6" />}
      </svg>
    </button>
  )
}

function WeekdayRow() {
  return (
    <div className="grid grid-cols-7 border-b border-navy/10">
      {DIAS_CURTOS.map((d, i) => (
        <div key={d} className={`py-2 text-center text-[10px] font-semibold uppercase tracking-[0.14em] ${i >= 5 ? 'text-navy/40' : 'text-navy/60'}`}>{d}</div>
      ))}
    </div>
  )
}

/** "18h" · "14h30" · "—" (no time) · "…01h" (recording continuing from the day before) · "1/2" (stories posted/planned) */
function barTime(item, day) {
  if (item.stories) return `${item.stories.posted}/${item.stories.total}` // stories of the day: posted / planned
  if (item.allDay) return '—'
  const fmt = (iso) => { const h = String(Number(iso.slice(11, 13))); const m = iso.slice(14, 16); return m === '00' ? `${h}h` : `${h}h${m}` }
  if (item.kind === 'recording' && item.start.slice(0, 10) !== day) return item.end ? `…${fmt(item.end)}` : '…'
  return fmt(item.start)
}

const barColor = (item) =>
  item.kind === 'recording' ? 'bg-navy text-paper'
    : item.status === 'para_aprovar' ? 'bg-signal text-paper'
      : 'bg-navy/10 text-navy'

function Bars({ items, day }) {
  const shown = items.slice(0, MAX_BARS)
  const more = items.length - shown.length
  return (
    <span className="flex flex-col gap-[3px] w-full px-1">
      {shown.map((it) => (
        <span key={it.id} className={`block rounded-[5px] h-[17px] leading-[17px] text-center text-[10px] font-semibold tabular-nums tracking-tight truncate ${barColor(it)}`}>
          {barTime(it, day)}
        </span>
      ))}
      {more > 0 && <span className="block text-center text-[10px] font-semibold text-navy/55 leading-3">+{more}</span>}
    </span>
  )
}

/** Several brands: one line per brand that day → ● count · red dot (para aprovar) · navy mark (recording). */
function BrandLines({ items, brands }) {
  const groups = groupByBrand(items, brands)
  const shown = groups.slice(0, MAX_BRAND_LINES)
  const more = groups.length - shown.length
  return (
    <span className="flex flex-col gap-[3px] w-full px-1 items-center">
      {shown.map(({ brand, items: list }) => (
        <span key={brand?.key || '?'} className="flex items-center gap-[3px] h-[13px] text-[10px] font-semibold tabular-nums text-navy leading-none">
          <span className="h-2 w-2 rounded-full shrink-0" style={{ background: brand?.color || '#01224D' }} />
          {list.length}
          {list.some((x) => x.status === 'para_aprovar') && <span className="h-[5px] w-[5px] rounded-full bg-signal shrink-0" />}
          {list.some((x) => x.kind === 'recording') && <span className="h-[7px] w-[7px] rounded-[2px] bg-navy shrink-0" />}
        </span>
      ))}
      {more > 0 && <span className="block text-center text-[10px] font-semibold text-navy/55 leading-3">+{more}</span>}
    </span>
  )
}

function DayNumber({ date, today, selected, faded }) {
  const isToday = date === today
  return (
    <span className={`h-7 w-7 rounded-full grid place-items-center text-[14px] font-semibold tabular-nums transition ${
      isToday ? 'bg-signal text-paper' : selected ? 'bg-navy text-paper' : faded ? 'text-navy/25' : 'text-navy'
    }`}>
      {dayNum(date)}
    </span>
  )
}

/** One calendar day: number on top, bars below. Fixed height so rows line up. */
function DayCell({ date, items, today, selected, faded, onClick, href, className = '', label, brands }) {
  const body = (
    <>
      <DayNumber date={date} today={today} selected={selected} faded={faded} />
      {!faded && (brands ? <BrandLines items={items} brands={brands} /> : <Bars items={items} day={date} />)}
    </>
  )
  const cls = `flex flex-col items-center gap-1 pt-1.5 pb-2 min-h-[58px] ${className}`
  if (href) return <a href={href} className={cls} aria-label={label}>{body}</a>
  return <button type="button" onClick={onClick} disabled={faded} className={cls} aria-label={label}>{body}</button>
}

const dayLabel = (date, items) => `${dayLong(date)}${items.length ? `, ${items.length} ${items.length === 1 ? 'item' : 'itens'}` : ''}`

function Legend({ multi }) {
  const sw = 'inline-block h-3 w-5 rounded-[4px]'
  if (multi) return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-navy/55">
      <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-navy/40" />Marca · nº de itens</span>
      <span className="flex items-center gap-1.5"><span className="h-[7px] w-[7px] rounded-[2px] bg-navy" />Gravação</span>
      <span className="flex items-center gap-1.5"><span className="h-[6px] w-[6px] rounded-full bg-signal" />Para aprovar</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-signal" />Hoje</span>
    </div>
  )
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2 px-5 py-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-navy/55">
      <span className="flex items-center gap-1.5"><span className={`${sw} bg-navy`} />Gravação</span>
      <span className="flex items-center gap-1.5"><span className={`${sw} bg-navy/10`} />Post</span>
      <span className="flex items-center gap-1.5"><span className={`${sw} bg-signal`} />Para aprovar</span>
      <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-signal" />Hoje</span>
    </div>
  )
}

/** "Todas" + one chip per brand. Only when the account has several brands. */
function BrandChips({ b }) {
  if (!b.multi) return null
  const chip = (active) => `shrink-0 flex items-center gap-1.5 rounded-full px-3 h-8 text-[12px] font-semibold border transition ${
    active ? 'bg-navy text-paper border-navy' : 'bg-paper text-navy border-navy/15'}`
  return (
    <div className="flex gap-2 overflow-x-auto px-5 pb-3 -mt-1 [scrollbar-width:none]" role="group" aria-label="Filtrar por marca">
      <button type="button" className={chip(!b.filter)} aria-pressed={!b.filter} onClick={() => b.setFilter(null)}>Todas</button>
      {b.brands.map((br) => (
        <button key={br.key} type="button" className={chip(b.filter === br.key)} aria-pressed={b.filter === br.key} onClick={() => b.setFilter(br.key)}>
          <span className="h-2.5 w-2.5 rounded-full" style={{ background: br.color }} />{br.name}
        </button>
      ))}
    </div>
  )
}

/** A day's items: grouped by brand when there are several, stories collapsed. */
function DayItems({ items, date, b }) {
  const groups = b.multi ? groupByBrand(items, b.brands) : [{ brand: null, items }]
  const titled = b.multi && !b.filter
  return (
    <div className="flex flex-col gap-2">
      {groups.map(({ brand, items: list }, gi) => (
        <div key={brand?.key || gi} className="flex flex-col gap-2">
          {titled && (
            <p className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-navy/70 ${gi ? 'pt-2' : ''}`}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: brand?.color }} />{brand?.name || 'Outra marca'}
              <span className="text-navy/35 font-semibold">· {list.length}</span>
            </p>
          )}
          {collapseStories(list).map((it) => it.kind === 'stories'
            ? <StoriesRow key={it.id} group={it} day={date} brand={b.multi ? brand : null} />
            : <ItemRow key={`${it.id}-${date}`} item={it} day={date} brand={b.multi ? brand : null} />)}
        </div>
      ))}
    </div>
  )
}

function DayList({ date, items, today, b }) {
  return (
    <section className="px-5 pt-4">
      <h2 className="flex items-baseline gap-2 pb-2">
        <span className="font-bold text-[15px] first-letter:uppercase">{dayLong(date)}</span>
        {date === today && <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-signal">Hoje</span>}
      </h2>
      {items.length ? (
        <DayItems items={items} date={date} b={b} />
      ) : (
        <p className="text-sm text-navy/45 py-2">Nada marcado neste dia.</p>
      )}
    </section>
  )
}

function Status({ loading, error }) {
  if (error) return <p className="px-5 py-6 text-sm font-semibold text-signal">{error.message}</p>
  if (loading) return <p className="px-5 py-6 text-sm text-navy/45">Carregando…</p>
  return null
}

/** Bottom sheet with one day's items (month view). */
function DaySheet({ date, items, today, onClose, b }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev }
  }, [onClose])
  return (
    <div className="fixed inset-0 z-40 flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={dayLong(date)}>
      <button type="button" aria-label="Fechar" onClick={onClose} className="absolute inset-0 bg-navy/45 animate-fade-in" />
      <div className="relative bg-paper rounded-t-3xl max-h-[78dvh] flex flex-col shadow-2xl animate-sheet-up pb-[env(safe-area-inset-bottom)]">
        <div className="flex justify-center pt-2.5"><span className="h-1 w-10 rounded-full bg-navy/15" /></div>
        <div className="flex items-center justify-between px-5 pt-2">
          <h2 className="flex items-baseline gap-2">
            <span className="font-extrabold text-[20px] tracking-tight first-letter:uppercase">{dayLong(date)}</span>
            {date === today && <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-signal">Hoje</span>}
          </h2>
          <button type="button" onClick={onClose} className="text-[10px] font-semibold uppercase tracking-[0.2em] text-navy/55 py-2 pl-3">Fechar</button>
        </div>
        <div className="overflow-y-auto px-5 pt-3 pb-6">
          {items.length ? (
            <DayItems items={items} date={date} b={b} />
          ) : (
            <p className="text-sm text-navy/45 py-4">Nada marcado neste dia.</p>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Semana ──────────────────────────────────────────────────────────────────
export function Semana() {
  const [params, setParams] = useSearchParams()
  const start = params.get('start') || undefined
  const { data: raw, error, loading } = useApi(() => api.week(start), [start])
  const b = useBrands()
  const data = useMemo(() => raw && { ...raw, days: raw.days.map((d) => ({ ...d, items: b.visible(d.items) })) }, [raw, b.visible])
  const cellBrands = b.multi && !b.filter ? b.brands : null
  const go = (n) => data && setParams({ start: addDays(data.start, 7 * n) })
  const isThisWeek = data && data.start <= data.today && data.today <= data.end

  return (
    <>
      <Header
        kicker={isThisWeek ? 'Esta semana' : 'Semana'}
        title={data ? weekRange(data.start, data.end) : '…'}
        onPrev={() => go(-1)} onNext={() => go(1)} prevLabel="Semana anterior" nextLabel="Próxima semana"
      />
      <BrandChips b={b} />
      {data && (
        <div className="mx-5 rounded-2xl border border-navy/10 overflow-hidden">
          <WeekdayRow />
          <div className="grid grid-cols-7 divide-x divide-navy/10">
            {data.days.map((d) => (
              <DayCell key={d.date} date={d.date} items={d.items} today={data.today} brands={cellBrands}
                href={`#d-${d.date}`} label={dayLabel(d.date, d.items)} />
            ))}
          </div>
        </div>
      )}
      {data && <Legend multi={Boolean(cellBrands)} />}
      {data && !isThisWeek && (
        <div className="px-5">
          <button type="button" onClick={() => setParams({})} className="text-[10px] font-semibold uppercase tracking-[0.18em] text-signal">Voltar para esta semana</button>
        </div>
      )}
      <Status loading={loading && !data} error={error} />
      {isThisWeek && <PendingRequests b={b} />}
      {data && (
        data.days.some((d) => d.items.length)
          ? data.days.filter((d) => d.items.length).map((d) => (
            <div key={d.date} id={`d-${d.date}`} className="scroll-mt-28"><DayList date={d.date} items={d.items} today={data.today} b={b} /></div>
          ))
          : <p className="px-5 py-8 text-sm text-navy/50 text-center">Nenhum post ou gravação nesta semana.</p>
      )}
      {data && <SuggestRecording />}
      <div className="h-4" />
    </>
  )
}

// ── Mês ─────────────────────────────────────────────────────────────────────
export function Mes() {
  const [params, setParams] = useSearchParams()
  const ym = params.get('ym') || undefined
  const { data: raw, error, loading } = useApi(() => api.month(ym), [ym])
  const b = useBrands()
  const data = useMemo(() => raw && {
    ...raw, days: raw.days.map((d) => ({ ...d, items: b.visible(d.items) })).filter((d) => d.items.length),
  }, [raw, b.visible])
  const cellBrands = b.multi && !b.filter ? b.brands : null
  const [open, setOpen] = useState(null) // day shown in the sheet
  const closeSheet = useCallback(() => setOpen(null), [])

  const byDay = useMemo(() => Object.fromEntries((data?.days || []).map((d) => [d.date, d.items])), [data])
  const month = data?.month
  const grid = month ? monthGrid(month) : []
  const weeks = month ? Math.floor(grid.findLastIndex((d) => d.startsWith(month)) / 7) + 1 : 0 // only rows that touch the month
  const t = month && monthTitle(month)
  const go = (n) => { if (!month) return; setOpen(null); setParams({ ym: addMonths(month, n) }) }

  return (
    <>
      <Header
        kicker={t ? String(t.year) : 'Mês'}
        title={t ? t.month[0].toUpperCase() + t.month.slice(1) : '…'}
        onPrev={() => go(-1)} onNext={() => go(1)} prevLabel="Mês anterior" nextLabel="Próximo mês"
      />
      <BrandChips b={b} />
      {data && (
        <div className="mx-5 rounded-2xl border border-navy/10 overflow-hidden">
          <WeekdayRow />
          <div className="grid grid-cols-7">
            {grid.slice(0, weeks * 7).map((date, i) => {
              const inMonth = date.startsWith(month)
              const items = inMonth ? byDay[date] || [] : []
              return (
                <DayCell key={date} date={date} items={items} today={data.today} brands={cellBrands}
                  selected={date === open} faded={!inMonth} onClick={() => setOpen(date)}
                  label={dayLabel(date, items)}
                  className={`border-navy/10 ${i % 7 ? 'border-l' : ''} ${i >= 7 ? 'border-t' : ''} ${inMonth ? '' : 'bg-navy/[0.02]'}`} />
              )
            })}
          </div>
        </div>
      )}
      {data && <Legend multi={Boolean(cellBrands)} />}
      {data && month !== data.today.slice(0, 7) && (
        <div className="px-5">
          <button type="button" onClick={() => { setOpen(null); setParams({}) }} className="text-[10px] font-semibold uppercase tracking-[0.18em] text-signal">Voltar para este mês</button>
        </div>
      )}
      <Status loading={loading && !data} error={error} />
      {data && (
        <>
          <h2 className="px-5 pt-5 text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50">Neste mês</h2>
          {data.days.length
            ? data.days.map((d) => <DayList key={d.date} date={d.date} items={d.items} today={data.today} b={b} />)
            : <p className="px-5 py-4 text-sm text-navy/50">Nenhum post ou gravação neste mês.</p>}
        </>
      )}
      <div className="h-4" />
      {data && open && <DaySheet date={open} items={byDay[open] || []} today={data.today} onClose={closeSheet} b={b} />}
    </>
  )
}
