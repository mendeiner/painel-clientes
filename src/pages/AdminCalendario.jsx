// 6.5 the admin's calendar (Cronograma), phone first, as slides. Dia · Semana · Mês (Bruno 2026-12-22); Mês looks like the
//   client panel's month (grid, brand dot + count per day, tap a day → sheet).
//   (Bruno 2026-12-22: "its a phone website. Slides").
//   Semana: one week a screen (Mon–Sun, each day's posts, recordings, special dates and Bruno's own agenda), with each
//   brand's posts against its weekly target on top. Dia: one day a screen. Swipe, ‹ ›, the arrow keys or "Hoje".
//   Anything that clashes (same brand < 1 h, recording × recording, recording × Bruno's agenda) is red.
//   Computer: the week as 7 columns, and "Tela cheia". Data: admin.php ?view=calendario (Monday −4 weeks … +12 weeks).
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api'
import { DIAS_CURTOS, dayLong, monthGrid, monthTitle } from '../lib/dates'

const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const SEM = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const SEM_LONG = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo']
// Icons, not dots (Bruno 2026-12-22: "ícones ao invés dessas bolinhas e escrever… eu me perco")
const PATHS = {
  post: <><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="9.5" r="1.6" /><path d="m20 15-4.5-4.5L6 20" /></>,
  gravacao: <><rect x="3" y="6.5" width="12.5" height="11" rx="2.5" /><path d="m15.5 10.5 5-3v9l-5-3z" /></>,
  data: <path d="m12 3.5 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />,
  agenda: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  conflito: <><path d="M12 4 2.8 19.5h18.4z" /><path d="M12 10v4.2" /><path d="M12 17.2v.1" /></>,
}
export function CalIcon({ type, size = 14, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"
      strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden="true">{PATHS[type]}</svg>
  )
}
const TYPE = {
  post: { label: 'Publicação', plural: 'publicações', color: 'text-navy' },
  gravacao: { label: 'Gravação', plural: 'gravações', color: 'text-signal' },
  data: { label: 'Data especial', plural: 'datas especiais', color: 'text-navy' },
  agenda: { label: 'Sua agenda', plural: 'na sua agenda', color: 'text-navy/45' },
}

/** 'YYYY-MM-DD' + n days (UTC math on the date only). */
const addDays = (ymd, n) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const dow = (ymd) => (new Date(`${ymd}T12:00:00Z`).getUTCDay() + 6) % 7 // 0 = Monday
const dm = (ymd) => `${Number(ymd.slice(8))} ${MES[Number(ymd.slice(5, 7)) - 1]}`
const hm = (s) => (s.length > 10 ? s.slice(11, 16) : null)
/** The days an item covers (a recording can run past midnight or over several days). */
function daysOf(it) {
  const a = it.start.slice(0, 10)
  let b = it.end ? it.end.slice(0, 10) : a
  if (it.end && it.end.length === 10 && it.start.length === 10) b = addDays(b, -1) // all-day end is exclusive (Google)
  if (it.end && it.end.length > 10 && it.end.slice(11, 16) === '00:00') b = addDays(b, -1)
  const out = []
  for (let d = a; d <= b && out.length < 31; d = addDays(d, 1)) out.push(d)
  return out
}

function Item({ it, brands, clash, day, big, cols }) {
  // cols: inside the computer's 7-column week → time + dots on top, the title under them at full width
  const t = TYPE[it.type]
  const time = it.start.slice(0, 10) === day ? hm(it.start) : null
  const bs = it.brands.map((k) => brands[k]).filter(Boolean)
  const url = it.type === 'post' || it.type === 'gravacao' ? `https://www.notion.so/${it.id}` : null
  const body = (
    <>
      <span className={`w-11 ${cols ? 'lg:w-auto' : ''} shrink-0 tabular-nums text-[12px] font-semibold ${clash ? 'text-signal' : 'text-navy/55'}`}>{time ?? (it.type === 'post' ? '—' : 'dia')}</span>
      <CalIcon type={clash ? 'conflito' : it.type} size={16} className={`mt-0.5 ${clash ? 'text-signal' : t.color}`} />
      <span className={`flex-1 min-w-0 ${cols ? 'lg:basis-full lg:order-last' : ''}`}>
        <span className={`block ${big ? 'text-[15px]' : 'text-[13.5px]'} font-semibold leading-snug break-words`}>{it.title}</span>
        <span className={`block text-[11.5px] text-navy/55 leading-snug ${cols ? 'lg:text-[10.5px]' : ''}`}>
          {t.label}
          {bs.length > 0 && <> · {bs.length > 2 ? `${bs.length} marcas` : bs.map((b) => b.name).join(', ')}</>}
          {it.status && <> · {it.status}</>}
          {it.paused && <> · <span className="font-semibold text-navy">Pausado</span></>}
        </span>
        {clash && <span className="mt-1 inline-flex rounded-full bg-signal text-paper px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.12em]">Conflito</span>}
      </span>
    </>
  )
  const cls = `flex items-start gap-2 ${cols ? 'lg:flex-wrap lg:gap-x-1.5 lg:gap-y-0.5 lg:px-1.5' : ''} rounded-xl px-2.5 py-2 ${clash ? 'bg-signal/8 border-l-4 border-signal' : it.type === 'data' ? 'bg-navy/[0.06]' : it.type === 'agenda' ? 'bg-navy/[0.03]' : ''}`
  return (
    <li data-type={it.type} data-clash={clash ? '' : undefined}>
      {url ? <a href={url} target="_blank" rel="noreferrer" className={`${cls} active:bg-navy/5`}>{body}</a> : <div className={cls}>{body}</div>}
    </li>
  )
}

function DayList({ day, items, brands, clash, today, big = false, cols = false }) {
  const isToday = day === today
  return (
    <section aria-label={`${SEM_LONG[dow(day)]}, ${dm(day)}`} data-day={day} className="py-2">
      <h3 className={`flex items-baseline gap-2 px-1 ${isToday ? 'text-signal' : ''}`}>
        <span className="text-[11px] font-bold uppercase tracking-[0.14em]">{big ? SEM_LONG[dow(day)] : SEM[dow(day)]}</span>
        <span className="text-[15px] font-extrabold tabular-nums">{dm(day)}</span>
        {isToday && <span className="text-[10px] font-bold uppercase tracking-[0.14em] rounded-full bg-signal text-paper px-1.5 py-0.5">Hoje</span>}
      </h3>
      {items.length
        ? <ul className="mt-1 flex flex-col gap-0.5">{items.map((it) => <Item key={`${it.type}-${it.id}`} it={it} brands={brands} clash={clash.has(it.id)} day={day} big={big} cols={cols} />)}</ul>
        : <p className="px-1 mt-0.5 text-[12px] text-navy/35">Nada marcado</p>}
    </section>
  )
}

/** Each brand's posts in that week against its weekly target (only brands with a target, or with posts). */
function Progress({ monday, byDay, data, brands }) {
  const count = {}
  for (let i = 0; i < 7; i++) for (const it of byDay.get(addDays(monday, i)) ?? []) if (it.type === 'post' && it.start.slice(0, 10) === addDays(monday, i)) for (const k of it.brands) count[k] = (count[k] ?? 0) + 1
  const keys = data.brands.map((b) => b.key).filter((k) => data.metas[k] || count[k])
  if (!keys.length) return null
  const verdict = (n, goal) => {
    if (!goal) return ['sem meta', 'text-navy/45']
    if (n === goal) return ['na meta ✓', 'text-navy']
    return n < goal ? [`${goal - n === 1 ? 'falta 1' : `faltam ${goal - n}`}`, 'text-signal'] : [`${n - goal} a mais`, 'text-signal']
  }
  return (
    <section className="mt-2 mb-1 rounded-2xl bg-navy/[0.03] px-3 py-2.5" aria-label="Posts nesta semana">
      <h3 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-navy/50">Posts nesta semana · meta por cliente</h3>
      <ul className="mt-1.5 flex flex-col gap-2 lg:grid lg:grid-cols-3 lg:gap-x-6">
        {keys.map((k) => {
          const n = count[k] ?? 0
          const goal = data.metas[k] ?? 0
          const [word, cls] = verdict(n, goal)
          return (
            <li key={k} className="min-w-0" data-progress={k}>
              <div className="flex items-baseline gap-1.5 text-[13px]">
                <span className="font-semibold truncate">{brands[k]?.name}</span>
                <span className="ml-auto shrink-0 tabular-nums text-navy/70">{goal ? `${n} de ${goal} posts` : `${n} ${n === 1 ? 'post' : 'posts'}`}</span>
                <span className={`shrink-0 text-[12px] font-bold ${cls}`}>· {word}</span>
              </div>
              {goal > 0 && (
                <div className="mt-1 h-1.5 rounded-full bg-navy/10 overflow-hidden" aria-hidden="true">
                  <div className={`h-full ${n === goal ? 'bg-navy' : 'bg-signal'}`} style={{ width: `${Math.min(100, (n / goal) * 100)}%` }} />
                </div>
              )}
            </li>
          )
        })}
      </ul>
      <p className="mt-2 text-[11px] text-navy/45">A meta de cada cliente se ajusta em Clientes.</p>
    </section>
  )
}

/** Mês, like the client panel: per day one line per brand (dot + count), navy square = recording, red dot = conflict;
 *  under them a ring for a special date and a grey dot for Bruno's own agenda. */
function MonthCell({ date, items, today, faded, clash, brands, onOpen, i }) {
  const of = (t) => items.filter((x) => x.type === t).length
  const nClash = items.filter((x) => clash.has(x.id)).length
  const counts = [['conflito', nClash, 'text-signal'], ['gravacao', of('gravacao'), 'text-signal'], ['post', of('post'), 'text-navy'],
    ['data', of('data'), 'text-navy'], ['agenda', of('agenda'), 'text-navy/45']].filter(([, n2]) => n2 > 0)
  const isToday = date === today
  const n = items.length
  return (
    <button type="button" disabled={faded} onClick={() => onOpen(date)} data-cell={date} data-row
      aria-label={`${dayLong(date)}${n ? `, ${n} ${n === 1 ? 'item' : 'itens'}` : ''}${items.some((x) => clash.has(x.id)) ? ', com conflito' : ''}`}
      className={`flex flex-col items-center lg:items-stretch gap-1 pt-1.5 pb-2 min-w-0 min-h-[64px] lg:min-h-[112px] border-navy/10 ${i % 7 ? 'border-l' : ''} ${i >= 7 ? 'border-t' : ''} ${faded ? 'bg-navy/[0.02]' : 'active:bg-navy/5'}`}>
      <span className={`h-7 w-7 lg:mx-1.5 rounded-full grid place-items-center text-[14px] font-semibold tabular-nums ${isToday ? 'bg-signal text-paper' : faded ? 'text-navy/25' : 'text-navy'}`}>{Number(date.slice(8))}</span>
      {!faded && items.length > 0 && (
        <span className="hidden lg:flex flex-col gap-[2px] w-full px-1.5 text-left">
          {items.slice(0, 4).map((it) => (
            <span key={`${it.type}-${it.id}`} className={`flex items-center gap-1 rounded-[5px] px-1 h-[17px] text-[10.5px] font-semibold truncate ${clash.has(it.id) ? 'bg-signal text-paper' : it.type === 'gravacao' ? 'bg-navy text-paper' : it.type === 'post' ? 'bg-navy/10 text-navy' : it.type === 'data' ? 'border border-navy/30 text-navy' : 'text-navy/60'}`}>
              <CalIcon type={clash.has(it.id) ? 'conflito' : it.type} size={11} />
              <span className="truncate">{hm(it.start) && it.start.slice(0, 10) === date ? `${hm(it.start)} ` : ''}{it.title}</span>
            </span>
          ))}
          {items.length > 4 && <span className="text-[10px] font-semibold text-navy/55 px-1">+{items.length - 4}</span>}
        </span>
      )}
      {!faded && (
        <span className="flex lg:hidden flex-col gap-[3px] w-full px-0.5 items-center" data-icons>
          {counts.map(([k, n2, cls]) => (
            <span key={k} data-count-type={k} className={`flex items-center gap-[2px] h-[18px] text-[12px] font-bold tabular-nums leading-none ${cls}`}>
              <CalIcon type={k} size={17} />{k === 'data' ? '' : n2}
            </span>
          ))}
        </span>
      )}
    </button>
  )
}

function MonthGrid({ ym, byDay, today, clash, brands, onOpen }) {
  const grid = monthGrid(ym)
  const weeks = Math.floor(grid.findLastIndex((d) => d.startsWith(ym)) / 7) + 1
  return (
    <div className="rounded-2xl border border-navy/10 overflow-hidden">
      <div className="grid grid-cols-7 border-b border-navy/10">
        {DIAS_CURTOS.map((d, i) => <div key={d} className={`py-2 text-center text-[10px] font-semibold uppercase tracking-[0.14em] ${i >= 5 ? 'text-navy/40' : 'text-navy/60'}`}>{d}</div>)}
      </div>
      <div className="grid grid-cols-7">
        {grid.slice(0, weeks * 7).map((date, i) => {
          const inMonth = date.startsWith(ym)
          return <MonthCell key={date} i={i} date={date} items={inMonth ? byDay.get(date) ?? [] : []} today={today} faded={!inMonth} clash={clash} brands={brands} onOpen={onOpen} />
        })}
      </div>
    </div>
  )
}

function MonthLegend() {
  const row = (k, label, cls) => <li key={k} className="flex items-center gap-1.5"><CalIcon type={k} size={15} className={cls} />{label}</li>
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-2 py-3 text-[12.5px] font-semibold text-navy/70" aria-label="Legenda">
      {row('post', 'Publicações', 'text-navy')}
      {row('gravacao', 'Gravações', 'text-signal')}
      {row('conflito', 'Conflito', 'text-signal')}
      {row('data', 'Data especial', 'text-navy')}
      {row('agenda', 'Sua agenda', 'text-navy/45')}
      <li className="flex items-center gap-1.5"><span className="h-3.5 w-3.5 rounded-full bg-signal" />Hoje</li>
    </ul>
  )
}

/** Under the grid, written (Bruno 2026-12-22, "1 and 3"): the month's totals, then ONE line per day with something,
 *  icon + words in full ("⚠ 1 conflito · 🎥 1 gravação"). Tap a line → that day's sheet. */
function MonthWritten({ ym, byDay, clash, onOpen }) {
  const days = [...byDay.keys()].filter((d) => d.startsWith(ym)).sort()
  const seen = new Map()
  for (const d of days) for (const it of byDay.get(d)) seen.set(`${it.type}-${it.id}`, it)
  const all = [...seen.values()]
  const words = (list) => {
    const n = (t) => list.filter((x) => x.type === t).length
    const nc = list.filter((x) => clash.has(x.id)).length
    const out = []
    if (nc) out.push(['conflito', `${nc} ${nc === 1 ? 'conflito' : 'conflitos'}`, 'text-signal'])
    if (n('gravacao')) out.push(['gravacao', `${n('gravacao')} ${n('gravacao') === 1 ? 'gravação' : 'gravações'}`, 'text-signal'])
    if (n('post')) out.push(['post', `${n('post')} ${n('post') === 1 ? 'publicação' : 'publicações'}`, 'text-navy'])
    for (const x of list.filter((y) => y.type === 'data')) out.push(['data', x.title, 'text-navy'])
    if (n('agenda')) out.push(['agenda', n('agenda') === 1 ? 'sua agenda' : `${n('agenda')} na sua agenda`, 'text-navy/55'])
    return out
  }
  const total = words(all)
  return (
    <section aria-label="Neste mês" data-written className="pb-2">
      <h2 className="pt-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50">Neste mês</h2>
      {total.length ? (
        <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[14px] font-semibold" data-total>
          {total.filter(([k]) => k !== 'data').map(([k, w, cls]) => <span key={k} className={`flex items-center gap-1 ${cls}`}><CalIcon type={k} size={17} />{w}</span>)}
          {all.some((x) => x.type === 'data') && <span className="flex items-center gap-1 text-navy"><CalIcon type="data" size={17} />{n2w(all.filter((x) => x.type === 'data').length)}</span>}
        </p>
      ) : <p className="mt-1.5 text-[14px] text-navy/50">Nada marcado neste mês.</p>}
      <ul className="mt-2 divide-y divide-navy/8">
        {days.map((d) => (
          <li key={d}>
            <button type="button" onClick={() => onOpen(d)} data-line={d} data-row className="w-full flex items-start gap-3 py-2.5 text-left active:bg-navy/5">
              <span className="w-12 shrink-0 leading-tight">
                <span className="block text-[10px] font-bold uppercase tracking-[0.14em] text-navy/50">{SEM[dow(d)]}</span>
                <span className="block text-[17px] font-extrabold tabular-nums">{Number(d.slice(8))}</span>
              </span>
              <span className="flex-1 min-w-0 flex flex-wrap gap-x-3 gap-y-1 pt-0.5 text-[14px] font-semibold">
                {words(byDay.get(d)).map(([k, w, cls], i) => <span key={i} className={`flex items-center gap-1 ${cls}`}><CalIcon type={k} size={17} />{w}</span>)}
              </span>
              <span className="text-[18px] text-navy/30 leading-none pt-2" aria-hidden="true">›</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
/** A day of the month, in a bottom sheet (as on the client panel). */
function DaySheet({ date, items, today, clash, brands, onClose, onDay }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end lg:justify-center lg:items-center" role="dialog" aria-modal="true" aria-label={dayLong(date)}>
      <button type="button" aria-label="Fechar" onClick={onClose} className="absolute inset-0 bg-navy/45" />
      <div className="relative bg-paper rounded-t-3xl lg:rounded-3xl max-h-[78dvh] lg:w-[28rem] flex flex-col shadow-2xl pb-[env(safe-area-inset-bottom)]">
        <div className="flex justify-center pt-2.5 lg:hidden"><span className="h-1 w-10 rounded-full bg-navy/15" /></div>
        <div className="flex items-center justify-between px-5 pt-2">
          <h2 className="font-extrabold text-[20px] tracking-tight first-letter:uppercase">{dayLong(date)}</h2>
          <button type="button" onClick={onClose} className="text-[10px] font-semibold uppercase tracking-[0.2em] text-navy/55 py-2 pl-3">Fechar</button>
        </div>
        <div className="overflow-y-auto px-4 pb-3">
          {items.length
            ? <ul className="flex flex-col gap-0.5">{items.map((it) => <Item key={`${it.type}-${it.id}`} it={it} brands={brands} clash={clash.has(it.id)} day={date} big />)}</ul>
            : <p className="text-sm text-navy/45 py-4 px-1">Nada marcado neste dia.</p>}
        </div>
        <div className="px-5 pb-4">
          <button type="button" onClick={() => onDay(date)} className="w-full h-11 rounded-full border border-navy/20 text-[12px] font-semibold uppercase tracking-[0.12em]">Ver este dia</button>
        </div>
      </div>
    </div>
  )
}

const n2w = (n) => `${n} ${n === 1 ? 'data especial' : 'datas especiais'}`

const ymOf = (d) => d.slice(0, 7)
const nextYm = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}` }

export default function Calendario() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [mode, setMode] = useState('semana')
  const [idx, setIdx] = useState(0)
  const [full, setFull] = useState(false)
  const [sheet, setSheet] = useState(null) // Mês: the day open in the sheet
  const jumpTo = useRef(null) // a day to open on after switching mode (Mês → Dia)
  const [datas, setDatas] = useState(null)
  const track = useRef(null)
  const box = useRef(null)

  const load = useCallback(() => { setError(false); api.adminCalendario().then(setData, () => setError(true)) }, [])
  useEffect(load, [load])
  useEffect(() => { api.adminDatas().then(setDatas, () => {}) }, [])

  const brands = useMemo(() => Object.fromEntries((data?.brands ?? []).map((b) => [b.key, b])), [data])
  const clash = useMemo(() => new Set(data?.clash ?? []), [data])
  const byDay = useMemo(() => {
    const m = new Map()
    for (const it of data?.items ?? []) for (const d of daysOf(it)) { if (!m.has(d)) m.set(d, []); m.get(d).push(it) }
    for (const list of m.values()) list.sort((a, b) => (hm(a.start) ?? '').localeCompare(hm(b.start) ?? ''))
    return m
  }, [data])
  const slides = useMemo(() => {
    if (!data) return []
    const out = []
    if (mode === 'semana') for (let d = data.from; d < data.to; d = addDays(d, 7)) out.push(d)
    else if (mode === 'mes') for (let ym = ymOf(data.from); ym <= ymOf(addDays(data.to, -1)); ym = nextYm(ym)) out.push(ym)
    else for (let d = data.from; d < data.to; d = addDays(d, 1)) out.push(d)
    return out
  }, [data, mode])
  const todayIdx = useMemo(() => {
    if (!data) return 0
    const target = mode === 'semana' ? addDays(data.today, -dow(data.today)) : mode === 'mes' ? ymOf(data.today) : data.today
    return Math.max(0, slides.indexOf(target))
  }, [data, mode, slides])

  const goTo = useCallback((i, instant = false) => {
    const el = track.current
    if (!el) return
    const n = Math.max(0, Math.min(i, el.children.length - 1))
    const from = Math.round(el.scrollLeft / el.clientWidth)
    el.scrollTo({ left: n * el.clientWidth, behavior: instant || Math.abs(n - from) > 2 ? 'auto' : 'smooth' })
  }, [])
  // open on this week / today, also after switching Semana ↔ Dia
  useEffect(() => {
    if (!data || !track.current) return
    const j = jumpTo.current ? slides.indexOf(jumpTo.current) : -1
    jumpTo.current = null
    const n = j >= 0 ? j : todayIdx
    track.current.scrollTo({ left: n * track.current.clientWidth })
    setIdx(n)
  }, [data, mode, todayIdx, slides])
  const onScroll = () => { const el = track.current; if (el) setIdx(Math.round(el.scrollLeft / el.clientWidth)) }
  useEffect(() => {
    const k = (e) => { if (sheet) return; if (e.key === 'ArrowRight') goTo(idx + 1); if (e.key === 'ArrowLeft') goTo(idx - 1) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [idx, goTo, sheet])
  useEffect(() => {
    const f = () => setFull(document.fullscreenElement === box.current)
    document.addEventListener('fullscreenchange', f)
    return () => document.removeEventListener('fullscreenchange', f)
  }, [])
  const toggleFull = () => (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.())

  if (error) return <div className="px-5 pt-5"><h1 className="text-[22px] font-extrabold tracking-tight">Calendário</h1><div className="mt-4 rounded-xl bg-signal/10 px-4 py-3 text-[13px]">Não foi possível carregar agora. <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button></div></div>
  if (!data) return <div className="px-5 pt-5"><h1 className="text-[22px] font-extrabold tracking-tight">Calendário</h1><p className="mt-4 text-[13px] text-navy/50">Carregando…</p></div>

  const cur = slides[idx] ?? slides[0]
  const mt = mode === 'mes' ? monthTitle(cur) : null
  const title = mode === 'semana' ? `${dm(cur)} – ${dm(addDays(cur, 6))}` : mt ? `${mt.month[0].toUpperCase()}${mt.month.slice(1)} ${mt.year}` : `${SEM_LONG[dow(cur)]}, ${dm(cur)}`
  const unit = { dia: ['Dia anterior', 'Próximo dia'], semana: ['Semana anterior', 'Próxima semana'], mes: ['Mês anterior', 'Próximo mês'] }[mode]
  const openDay = (d) => { setSheet(null); jumpTo.current = d; if (mode === 'dia') { const i = slides.indexOf(d); if (i >= 0) goTo(i) } else setMode('dia') }
  const seg = (m, label) => (
    <button type="button" aria-pressed={mode === m} onClick={() => setMode(m)}
      className={`h-8 px-3 rounded-full text-[12px] font-semibold transition ${mode === m ? 'bg-navy text-paper' : 'text-navy/60'}`}>{label}</button>
  )
  const done = datas ? datas.dates.filter((d) => d.decision !== null).length : null

  return (
    <div ref={box} className={`flex flex-col bg-paper ${full ? 'h-screen' : 'h-[calc(100dvh-4rem-5rem-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-1rem)]'}`}>
      <div className="px-5 pt-4 flex items-center gap-2 flex-wrap">
        <h1 className="text-[22px] font-extrabold tracking-tight mr-auto">Calendário</h1>
        <div className="flex rounded-full bg-navy/5 p-0.5" role="group" aria-label="Ver por">{seg('dia', 'Dia')}{seg('semana', 'Semana')}{seg('mes', 'Mês')}</div>
        <button type="button" onClick={toggleFull} className="hidden lg:inline-flex h-8 px-3 rounded-full border border-navy/15 text-[12px] font-semibold">{full ? 'Sair da tela cheia' : 'Tela cheia'}</button>
      </div>
      <div className="px-5 mt-2 flex items-center gap-2">
        <button type="button" onClick={() => goTo(idx - 1)} disabled={idx === 0} aria-label={unit[0]}
          className="h-9 w-9 shrink-0 rounded-full border border-navy/15 text-[18px] leading-none disabled:opacity-30">‹</button>
        <p className="flex-1 min-w-0 text-center text-[15px] font-bold truncate" aria-live="polite" data-title>{title}</p>
        <button type="button" onClick={() => goTo(idx + 1)} disabled={idx >= slides.length - 1} aria-label={unit[1]}
          className="h-9 w-9 shrink-0 rounded-full border border-navy/15 text-[18px] leading-none disabled:opacity-30">›</button>
        {idx !== todayIdx && <button type="button" onClick={() => goTo(todayIdx)} className="h-9 px-3 shrink-0 rounded-full bg-signal text-paper text-[12px] font-semibold">Hoje</button>}
      </div>
      <ul className={`px-5 mt-2 flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-semibold text-navy/60 ${mode === 'mes' ? 'hidden' : ''}`} data-legend aria-label="Legenda">
        {[...Object.entries(TYPE), ['conflito', { label: 'Conflito', color: 'text-signal' }]].map(([k, t]) => <li key={k} className="flex items-center gap-1 whitespace-nowrap"><CalIcon type={k} size={13} className={t.color} />{t.label}</li>)}
      </ul>

      <div ref={track} onScroll={onScroll} aria-label={{ dia: 'Dias', semana: 'Semanas', mes: 'Meses' }[mode]} aria-roledescription="carrossel"
        className="mt-2 flex-1 min-h-0 flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {slides.map((d, i) => (
          <article key={`${mode}-${d}`} data-slide={d} aria-hidden={i !== idx} className="w-full shrink-0 snap-center px-5 min-h-0 overflow-y-auto pb-4">
            {Math.abs(i - idx) > 1 ? null : mode === 'mes' ? (
              <>
                <MonthGrid ym={d} byDay={byDay} today={data.today} clash={clash} brands={brands} onOpen={setSheet} />
                <MonthLegend />
                <MonthWritten ym={d} byDay={byDay} clash={clash} onOpen={setSheet} />
              </>
            ) : mode === 'semana' ? (
              <>
                <Progress monday={d} byDay={byDay} data={data} brands={brands} />
                <div className="divide-y divide-navy/8 lg:divide-y-0 lg:grid lg:grid-cols-7 lg:gap-2">
                  {[0, 1, 2, 3, 4, 5, 6].map((n) => {
                    const day = addDays(d, n)
                    return <div key={day} className="lg:rounded-xl lg:border lg:border-navy/10 lg:px-1.5 lg:min-h-[12rem]"><DayList day={day} items={byDay.get(day) ?? []} brands={brands} clash={clash} today={data.today} cols /></div>
                  })}
                </div>
              </>
            ) : (
              <DayList day={d} items={byDay.get(d) ?? []} brands={brands} clash={clash} today={data.today} big />
            )}
          </article>
        ))}
      </div>

      {!full && (
        <Link to="/admin/calendario/datas" className="mx-5 mb-2 mt-1 flex items-center gap-3 rounded-2xl bg-navy text-paper px-4 py-2.5 active:scale-[0.99] transition">
          <span className="flex-1 min-w-0 text-[13px] font-semibold truncate">Datas do ano{datas ? ` · ${datas.year}` : ''}</span>
          <span className="text-[12px] text-paper/70 tabular-nums whitespace-nowrap">{datas ? `${done} de ${datas.dates.length}` : ''}</span>
          <span className="text-[18px] text-signal leading-none" aria-hidden="true">›</span>
        </Link>
      )}
      {sheet && <DaySheet date={sheet} items={byDay.get(sheet) ?? []} today={data.today} clash={clash} brands={brands} onClose={() => setSheet(null)} onDay={openDay} />}
    </div>
  )
}
