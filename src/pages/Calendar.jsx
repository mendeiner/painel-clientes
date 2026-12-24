// "Mês", as agreed in Bruno's look review (1.5). ("Semana" was removed in 4.1: the first tab is now Andamento.)
// Same language as Bruno's own calendar (Bruno 2026-12-23): icons with words, and the brands' logos when there are several.
//   Phone cell    = number, logos, then icon + how many of each type. Computer cell = up to 3 lines "logo 12h title".
//   Neste mês     = the month's totals and one written line per day; tap a day (cell or line) → its sheet.
//   Agenda        = every item of the month in full, day by day.
//   Red = "Para aprovar" only (waits for the client). Today = the navy circle.
// Several brands (1.5a): brand chips on top; day lists follow the brands' order. Two or more stories of one brand on one
//   day collapse into one row (any account).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { addMonths, DIAS_CURTOS, dayLong, dayNum, monthGrid, monthTitle } from '../lib/dates'
import ItemRow, { StoriesRow } from '../components/ItemRow'
import BrandLogo from '../components/BrandLogo'
import CalIcon from '../components/CalIcon'
import { collapseStories, groupByBrand, useBrands } from '../lib/brands'

// ── shared bits ─────────────────────────────────────────────────────────────
function Header({ year, title, onPrev, onNext }) {
  return (
    <div className="flex items-center justify-between gap-2 px-4 pb-2 pt-3">
      <div className="min-w-0">
        <div className="flex items-baseline gap-1.5"><h1 className="truncate text-[20px] font-extrabold leading-tight tracking-tight sm:text-2xl">{title}</h1>
          {year && <span className="text-[14px] font-semibold text-navy/70">{year}</span>}</div>
      </div>
      <div className="flex gap-1.5 shrink-0">
        <Arrow dir="prev" onClick={onPrev} label="Mês anterior" />
        <Arrow dir="next" onClick={onNext} label="Próximo mês" />
      </div>
    </div>
  )
}

function Arrow({ dir, onClick, label }) {
  return (
    <button type="button" onClick={onClick} aria-label={label}
      className="grid h-11 w-11 place-items-center rounded-xl border border-navy/15 bg-paper transition hover:bg-mist active:bg-navy active:text-paper">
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
        <div key={d} className={`py-2 text-center text-xs font-semibold ${i >= 5 ? 'text-navy/70' : 'text-navy/80'}`}>{d}</div>
      ))}
    </div>
  )
}

/** "18h " · "14h30 " · "" (no time) · "…01h " (recording continuing from the day before) */
function barTime(item, day) {
  if (item.allDay) return ''
  const fmt = (iso) => { const h = String(Number(iso.slice(11, 13))); const m = iso.slice(14, 16); return m === '00' ? `${h}h ` : `${h}h${m} ` }
  if (item.kind === 'recording' && item.start.slice(0, 10) !== day) return item.end ? `…${fmt(item.end)}` : '… '
  return fmt(item.start)
}

// ── what a day has, in icons and words (the same language as Bruno's own calendar) ─────────────────────────────
const isStories = (it) => it.kind === 'post' && (it.stories || (it.platforms.length === 1 && it.platforms[0] === 'ig_story'))
const typeOf = (it) => it.kind === 'recording' ? 'gravacao' : it.status === 'para_aprovar' ? 'aprovar' : isStories(it) ? 'stories' : 'post'
const TYPES = { // order = what matters first; red only for what waits for the client
  aprovar: ['para aprovar', 'para aprovar', 'text-[#C8102E]'], gravacao: ['gravação', 'gravações', 'text-navy'],
  post: ['publicação', 'publicações', 'text-navy'], stories: ['story', 'stories', 'text-navy/70'],
}
/** [['aprovar', 1], ['post', 3], …]: only the types there are. A recording over two days counts once. */
function countTypes(items) {
  const seen = new Set()
  const n = { aprovar: 0, gravacao: 0, post: 0, stories: 0 }
  for (const it of items) if (!seen.has(it.id)) { seen.add(it.id); n[typeOf(it)] += it.stories?.total ?? 1 }
  return Object.entries(n).filter(([, v]) => v > 0)
}
const brandsOf = (items, brands) => (brands ?? []).filter((x) => items.some((it) => it.brand === x.key))

/** Written: "✓ 1 para aprovar · 🎥 1 gravação · 3 publicações". */
function Words({ items, size = 16 }) {
  return countTypes(items).map(([k, n]) => (
    <span key={k} className={`flex items-center gap-1 whitespace-nowrap ${TYPES[k][2]}`}><CalIcon type={k} size={size} />{n} {TYPES[k][n === 1 ? 0 : 1]}</span>
  ))
}

/** Phone and tablet cell: the brands' logos, then icon + number per type. */
function CellIcons({ items, brands }) {
  const logos = brandsOf(items, brands)
  return (
    <span className="flex w-full flex-col items-center gap-[3px] xl:hidden" data-icons>
      {logos.length > 0 && (
        <span className="mb-0.5 flex h-[18px] items-center gap-[3px]">
          {logos.slice(0, logos.length > 2 ? 1 : 2).map((x) => <BrandLogo key={x.key} brand={x} size={18} />)}
          {logos.length > 2 && <span className="text-[12px] font-bold leading-none text-navy/70">+{logos.length - 1}</span>}
        </span>
      )}
      {countTypes(items).map(([k, n]) => (
        <span key={k} data-count-type={k} className={`flex h-4 items-center gap-[2px] text-[12px] font-bold leading-none tabular-nums ${TYPES[k][2]}`}><CalIcon type={k} size={15} />{n}</span>
      ))}
    </span>
  )
}

const MAX_BARS = 3
const RANK = { aprovar: 0, gravacao: 1, post: 2 }
/** Computer cell: up to 3 lines, logo (or icon) + time + title, what waits for the client first; the day's stories in one line. */
function CellLines({ items, day, brands }) {
  const cls = { gravacao: 'bg-navy text-paper', aprovar: 'bg-signal text-paper', post: 'bg-navy/[0.08]' }
  const main = items.filter((it) => typeOf(it) !== 'stories').sort((a, b) => RANK[typeOf(a)] - RANK[typeOf(b)]) // same type: by time, as they come
  const stories = countTypes(items).find(([k]) => k === 'stories')?.[1]
  return (
    <span className="hidden w-full flex-col gap-[3px] px-1.5 text-left xl:flex">
      {main.slice(0, MAX_BARS).map((it) => {
        const k = typeOf(it)
        const brand = brands?.find((x) => x.key === it.brand)
        return (
          <span key={it.id} title={it.title} className={`flex h-[22px] items-center gap-1.5 rounded-md px-1 text-[12px] font-semibold ${cls[k]}`}>
            {brand && <BrandLogo brand={brand} size={16} />}
            {(!brand || k !== 'post') && <CalIcon type={k} size={14} />}
            <span className="truncate">{barTime(it, day)}{it.title}</span>
          </span>
        )
      })}
      {(stories || main.length > MAX_BARS) && (
        <span className="flex items-center gap-2 px-1 text-[12px] font-semibold text-navy/75">
          {main.length > MAX_BARS && <span>+{main.length - MAX_BARS}</span>}
          {stories && <span className="flex items-center gap-1"><CalIcon type="stories" size={14} />{stories} {stories === 1 ? 'story' : 'stories'}</span>}
        </span>
      )}
    </span>
  )
}

function DayNumber({ date, today, selected, faded }) {
  const isToday = date === today
  return (
    <span className={`h-7 w-7 rounded-full grid place-items-center text-[14px] font-semibold tabular-nums transition ${
      isToday || selected ? 'bg-navy text-paper' : faded ? 'text-navy/70' : 'text-navy'
    }`}>
      {dayNum(date)}
    </span>
  )
}

/** One calendar day: number on top, what it has below. */
function DayCell({ date, items, today, selected, faded, onClick, className = '', label, brands }) {
  const body = (
    <>
      <DayNumber date={date} today={today} selected={selected} faded={faded} />
      <span aria-hidden="true" className="w-full">
        {!faded && items.length > 0 && <><CellIcons items={items} brands={brands} /><CellLines items={items} day={date} brands={brands} /></>}
      </span>
    </>
  )
  const cls = `flex min-w-0 flex-col items-center gap-1 pb-2 pt-1.5 min-h-[58px] xl:min-h-[118px] ${className}`
  return <button type="button" onClick={onClick} disabled={faded} className={cls} aria-label={label}
    aria-current={date === today ? 'date' : undefined} aria-haspopup={faded ? undefined : 'dialog'}>{body}</button>
}

const dayLabel = (date, items) => `${dayLong(date)}${items.length ? `, ${items.length} ${items.length === 1 ? 'item' : 'itens'}` : ''}`

function Legend() {
  const row = (k, label) => <li className="flex items-center gap-1.5"><CalIcon type={k} size={15} className={TYPES[k][2]} />{label}</li>
  return (
    <ul aria-label="Legenda" className="flex flex-wrap gap-x-3.5 gap-y-1.5 border-t border-navy/10 px-3 py-2.5 text-[12px] font-semibold text-navy/75">
      {row('aprovar', 'Para aprovar')}{row('gravacao', 'Gravação')}{row('post', 'Publicação')}{row('stories', 'Stories')}
      <li className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-full bg-navy" />Hoje</li>
    </ul>
  )
}

/** "Todas" + one chip per brand. Only when the account has several brands. */
export function BrandChips({ b }) {
  if (!b.multi) return null
  const chip = (active) => `shrink-0 flex items-center gap-1.5 rounded-xl px-2.5 min-h-10 text-[13px] font-semibold border transition ${
    active ? 'bg-navy text-paper border-navy' : 'bg-paper text-navy border-navy/15'}`
  return (
    <div className="flex gap-2 overflow-x-auto px-4 pb-2.5 [scrollbar-width:none]" role="group" aria-label="Filtrar por marca">
      <button type="button" className={chip(!b.filter)} aria-pressed={!b.filter} onClick={() => b.setFilter(null)}>Todas</button>
      {b.brands.map((br) => (
        <button key={br.key} type="button" className={chip(b.filter === br.key)} aria-pressed={b.filter === br.key} onClick={() => b.setFilter(br.key)}>
          <BrandLogo brand={br} size={20} />{br.name}
        </button>
      ))}
    </div>
  )
}

/** A day's items: grouped by brand when there are several, stories collapsed. */
function DayItems({ items, date, b }) {
  const groups = b.multi ? groupByBrand(items, b.brands) : [{ brand: null, items }]
  return (
    <div className="divide-y divide-navy/[0.07]">
      {groups.map(({ brand, items: list }, gi) => (
        <div key={brand?.key || gi} className="divide-y divide-navy/[0.07]">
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
    <section className="min-w-0 border-t border-navy/10 px-3 pb-1 pt-2 first:border-0">
      <h2 className="flex items-baseline gap-2">
        <span className="font-bold text-[13px] first-letter:uppercase">{dayLong(date)}</span>
        {date === today && <span className="text-[12px] font-semibold text-signal">Hoje</span>}
      </h2>
      {items.length ? (
        <DayItems items={items} date={date} b={b} />
      ) : (
        <p className="text-sm text-navy/70 py-2">Nada marcado neste dia.</p>
      )}
    </section>
  )
}

/** Under (or beside) the grid, written: the month's totals, then one line per day. Tap a line → that day. */
function MonthWritten({ days, today, brands, onOpen }) {
  return (
    <>
      <p className="flex flex-wrap gap-x-3 gap-y-1 border-b border-navy/10 px-3 pb-2.5 text-[13px] font-semibold" data-total><Words items={days.flatMap((d) => d.items)} /></p>
      <ul className="divide-y divide-navy/[0.07]">
        {days.map((d) => (
          <li key={d.date}>
            <button type="button" data-cell onClick={() => onOpen(d.date)} data-line={d.date} aria-label={dayLabel(d.date, d.items)} aria-haspopup="dialog"
              className="flex min-h-12 w-full items-center gap-2.5 px-3 py-1.5 text-left transition hover:bg-mist active:bg-navy/5">
              <span className={`w-9 shrink-0 text-center leading-none ${d.date === today ? 'rounded-lg bg-navy py-1 text-paper' : ''}`}>
                <span className="block text-[12px] font-semibold opacity-75">{DIAS_CURTOS[(new Date(`${d.date}T12:00:00Z`).getUTCDay() + 6) % 7]}</span>
                <span className="mt-0.5 block text-[17px] font-extrabold tabular-nums">{dayNum(d.date)}</span>
              </span>
              <span className="flex min-w-0 flex-1 flex-wrap gap-x-3 gap-y-1 text-[13px] font-semibold"><Words items={d.items} /></span>
              <span className="flex shrink-0 gap-1.5">{brandsOf(d.items, brands).slice(0, 3).map((x) => <BrandLogo key={x.key} brand={x} size={22} />)}</span>
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-navy/45" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
            </button>
          </li>
        ))}
      </ul>
    </>
  )
}

function Status({ loading, error }) {
  if (error) return <p className="px-4 py-6 text-sm font-semibold text-signal">{error.message}</p>
  if (loading) return <p className="px-4 py-6 text-sm text-navy/70">Carregando…</p>
  return null
}

/** Bottom sheet with one day's items (month view). */
function DaySheet({ date, items, today, onClose, b }) {
  const closeButton = useRef(null)
  const dialog = useRef(null)
  useEffect(() => {
    const trigger = document.activeElement
    closeButton.current?.focus()
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key !== 'Tab') return
      const controls = dialog.current?.querySelectorAll('button:not(:disabled), a[href]')
      if (!controls?.length) return
      const first = controls[0]
      const last = controls[controls.length - 1]
      if (e.shiftKey ? document.activeElement === first : document.activeElement === last) {
        e.preventDefault()
        const target = e.shiftKey ? last : first
        target.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus()
    }
  }, [onClose])
  return (
    <div ref={dialog} className="fixed inset-0 z-40 flex flex-col justify-end sm:items-center sm:justify-center sm:p-6" role="dialog" aria-modal="true" aria-label={dayLong(date)}>
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 animate-fade-in bg-navy/45" />
      <div className="relative flex max-h-[78dvh] w-full max-w-xl flex-col rounded-t-3xl bg-paper pb-[env(safe-area-inset-bottom)] shadow-2xl sm:rounded-3xl sm:pb-0">
        <div className="flex justify-center pt-2.5"><span className="h-1 w-10 rounded-full bg-navy/15" /></div>
        <div className="flex items-center justify-between px-4 pt-2">
          <h2 className="flex items-baseline gap-2">
            <span className="font-extrabold text-[20px] tracking-tight first-letter:uppercase">{dayLong(date)}</span>
            {date === today && <span className="text-[12px] font-semibold text-signal">Hoje</span>}
          </h2>
          <button ref={closeButton} type="button" onClick={onClose} className="min-h-11 rounded-lg px-3 text-sm font-semibold text-navy/75 hover:bg-mist">Fechar</button>
        </div>
        <div className="overflow-y-auto px-4 pt-3 pb-6">
          {items.length ? (
            <DayItems items={items} date={date} b={b} />
          ) : (
            <p className="text-sm text-navy/70 py-4">Nada marcado neste dia.</p>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Mês ─────────────────────────────────────────────────────────────────────
export function Mes() {
  const [params, setParams] = useSearchParams()
  const ym = params.get('ym') || undefined
  const agenda = params.get('vista') === 'agenda'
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
  const update = (key, value) => {
    setOpen(null)
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      if (value) next.set(key, value)
      else next.delete(key)
      return next
    })
  }
  const go = (n) => { if (month) update('ym', addMonths(month, n)) }
  const viewButton = (active) => `min-h-9 rounded-lg px-3 text-[13px] font-semibold transition ${active ? 'bg-navy text-paper' : 'hover:bg-mist'}`

  return (
    <>
      <Header
        year={t?.year}
        title={t ? t.month[0].toUpperCase() + t.month.slice(1) : 'Calendário'}
        onPrev={() => go(-1)} onNext={() => go(1)}
      />
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 pb-2.5">
        <div role="group" aria-label="Visualização do mês" className="inline-flex gap-1 rounded-xl border border-navy/10 bg-paper p-1">
          <button type="button" aria-pressed={!agenda} onClick={() => update('vista', null)} className={viewButton(!agenda)}>Calendário</button>
          <button type="button" aria-pressed={agenda} onClick={() => update('vista', 'agenda')} className={viewButton(agenda)}>Agenda</button>
        </div>
        {data && month !== data.today.slice(0, 7) && (
          <button type="button" onClick={() => update('ym', null)} className="min-h-11 rounded-xl border border-navy/15 bg-paper px-3 text-xs font-semibold hover:bg-mist">Voltar para este mês</button>
        )}
      </div>
      <BrandChips b={b} />
      <Status loading={loading && !data} error={error} />
      {data && (
        <div className={`grid items-start gap-4 px-4 pb-6 ${agenda ? 'max-w-4xl' : 'lg:grid-cols-[minmax(0,1fr)_20rem]'}`}>
          {!agenda && (
            <div className="overflow-hidden rounded-2xl border border-navy/10 bg-paper">
              <WeekdayRow />
              <div className="grid grid-cols-7">
                {grid.slice(0, weeks * 7).map((date, i) => {
                  const inMonth = date.startsWith(month)
                  const items = inMonth ? byDay[date] || [] : []
                  return (
                    <DayCell key={date} date={date} items={items} today={data.today} brands={cellBrands}
                      selected={date === open} faded={!inMonth} onClick={() => setOpen(date)}
                      label={dayLabel(date, items)}
                      className={`border-navy/10 ${i % 7 ? 'border-l' : ''} ${i >= 7 ? 'border-t' : ''} ${inMonth ? 'hover:bg-mist' : 'bg-mist'}`} />
                  )
                })}
              </div>
              <Legend />
            </div>
          )}
          <section aria-label="Agenda do mês" className="min-w-0 rounded-2xl border border-navy/10 bg-paper">
            <h2 className={`px-3 text-[14px] font-bold ${agenda ? 'border-b border-navy/10 py-2' : 'pb-1.5 pt-2.5'}`}>Neste mês</h2>
            {data.days.length && !agenda ? <MonthWritten days={data.days} today={data.today} brands={cellBrands} onOpen={setOpen} />
              : data.days.length
              ? data.days.map((d) => <DayList key={d.date} date={d.date} items={d.items} today={data.today} b={b} />)
              : <p className="px-4 py-5 text-sm text-navy/70 sm:px-4">Nenhum post ou gravação neste mês.</p>}
          </section>
        </div>
      )}
      {data && open && <DaySheet date={open} items={byDay[open] || []} today={data.today} onClose={closeSheet} b={b} />}
    </>
  )
}
