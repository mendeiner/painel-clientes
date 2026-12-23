// 6.2 The admin's pages (inside AdminShell):
//   Hoje (6.3: banner, KPI cards → the board filtered, today's posts / recordings / tasks, Saúde) · Quadro (every post by Notion Status, per brand or all;
//   change a Status by dragging a card (desktop) or with its "Mudar status" button (a list of the statuses), ALWAYS through a confirm dialog, then
//   admin.php writes Notion) · Clientes (login accounts + brands, "Ver como cliente") · Ver como cliente (the client's own
//   app in a frame, read-only: api.js sends its GETs through ver.php and refuses anything else).
import { useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import { dayLong, hhmm } from '../lib/dates'
import { EmConstrucao } from './AdminShell'

const h1 = 'text-[22px] font-extrabold tracking-tight'
const pill = 'inline-flex items-center justify-center rounded-full h-10 px-4 text-[11px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const PROBLEM = new Set(['Atrasado', 'Bloqueado', 'Travou'])
const NEEDS_YOU = new Set([...PROBLEM, 'Para aprovar']) // red pills on Hoje: red = needs attention, never normal progress
const colLabel =(s) => s ?? 'Sem status'

function Loading() { return <p className="px-5 pt-6 text-[13px] text-navy/50">Carregando…</p> }
function Failed({ retry }) {
  return (
    <div className="mx-5 mt-5 rounded-xl bg-signal/10 px-4 py-3 text-[13px] text-navy">
      Não foi possível carregar agora. <button type="button" onClick={retry} className="font-semibold underline">Tentar de novo</button>
    </div>
  )
}

/** api call → { data, error, retry, setData } */
function useLoad(fn) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [n, setN] = useState(0)
  useEffect(() => {
    let alive = true
    setError(null)
    fn().then((d) => alive && setData(d)).catch((e) => alive && setError(e))
    return () => { alive = false }
  }, [n]) // eslint-disable-line react-hooks/exhaustive-deps
  return { data, error, setData, retry: () => setN((x) => x + 1) }
}

// ── Hoje (6.3) ───────────────────────────────────────────────────────────────────────────────────────────────────
const cap = (x) => x[0].toUpperCase() + x.slice(1)
const SAUDE_LABEL = { cron: 'Cron', pc: 'Computador', tarefas: 'Tarefas', notion: 'Notion', instagram: 'Instagram' }
const DOT = { ok: 'bg-[#17A673]', vermelho: 'bg-signal', desligado: 'bg-navy/20' }
const kickerCls = 'text-[10px] font-semibold uppercase tracking-[0.18em] text-navy/50'

function BrandDot({ brand }) {
  return brand ? <span className="h-2 w-2 rounded-full shrink-0" style={{ background: brand.color }} /> : null
}

const IconPause = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
const IconPlay = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>

/** 6.4 Pausar / Retomar: one tap, written to the panel's store (read again right before publishing). */
function PauseButton({ item, onDone }) {
  const [busy, setBusy] = useState(false)
  const toggle = async () => {
    setBusy(true)
    try { const r = await api.adminPause(item.id, !item.paused); onDone?.(r) } catch (e) { onDone?.({ message: e.message, error: true }) } finally { setBusy(false) }
  }
  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={item.paused}
      aria-label={`${item.paused ? 'Retomar' : 'Pausar'} ${item.title}`} title={item.paused ? 'Retomar' : 'Pausar'}
      className={`h-8 w-8 shrink-0 grid place-items-center rounded-full transition active:scale-95 disabled:opacity-50 ${item.paused ? 'bg-signal text-paper' : 'border border-navy/20 text-navy/70'}`}>
      {item.paused ? <IconPlay /> : <IconPause />}
    </button>
  )
}

export function Saude({ checks }) {
  return (
    <section aria-label="Saúde" className="rounded-2xl border border-navy/10 px-4 py-3.5">
      <p className={kickerCls}>Saúde</p>
      <ul className="mt-2 flex flex-col gap-1.5">
        {checks.map((c) => (
          <li key={c.key} className="flex items-center gap-2.5 text-[13px]" data-state={c.state}>
            <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${DOT[c.state]}`} aria-hidden="true" />
            <span className="font-semibold w-24 shrink-0">{SAUDE_LABEL[c.key]}</span>
            <span className={`min-w-0 ${c.state === 'vermelho' ? 'text-signal font-semibold' : 'text-navy/60'}`}>{c.detail}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function Hoje() {
  const { hoje, hojeFailed, reloadHoje } = useOutletContext()
  const [note, setNote] = useState('')
  if (hojeFailed && !hoje) return <div><h1 className={`${h1} px-5 pt-5`}>Hoje</h1><Failed retry={reloadHoje} /></div>
  if (!hoje) return <Loading />
  const brands = Object.fromEntries(hoje.brands.map((b) => [b.key, b]))
  const { posts: np, todo } = hoje.banner
  return (
    <div className="px-5 pt-5 max-w-5xl">
      <div className="flex items-baseline gap-3 flex-wrap">
        <h1 className={h1}>Hoje</h1>
        <span className="text-[13px] text-navy/60">{cap(dayLong(hoje.today))}</span>
      </div>

      <Link to="/admin/precisa" aria-label="Resumo de hoje"
        className={`mt-4 flex items-center gap-3 rounded-2xl px-4 py-3.5 transition active:scale-[0.99] ${hoje.banner.urgent > 0 ? 'bg-signal text-paper' : 'bg-navy text-paper'}`}>
        <span className="flex-1 text-[15px] font-bold leading-snug">
          Hoje: <span data-n="posts">{np}</span> {np === 1 ? 'publicação' : 'publicações'} · <span data-n="todo">{todo}</span> {todo === 1 ? 'coisa para fazer' : 'coisas para fazer'}
          {hoje.banner.urgent > 0 && (
            <span className="ml-2 inline-flex items-center rounded-full bg-paper text-signal px-2 py-0.5 text-[12px] font-extrabold align-middle whitespace-nowrap">
              <span data-n="urgent">{hoje.banner.urgent}</span>&nbsp;{hoje.banner.urgent === 1 ? 'urgente' : 'urgentes'}
            </span>
          )}
        </span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
      </Link>

      <ul className="mt-3 grid grid-cols-2 lg:grid-cols-4 gap-2.5" aria-label="Números">
        {hoje.kpis.map((k) => (
          <li key={k.status}>
            <Link to={`/admin/quadro?status=${encodeURIComponent(k.status)}`} data-kpi={k.status}
              className={`block rounded-2xl border px-4 py-3 transition active:scale-[0.99] ${k.status === 'Atrasado' && k.count ? 'border-signal text-signal' : 'border-navy/10'}`}>
              <span className="block text-[26px] font-extrabold tabular-nums leading-none">{k.count}</span>
              <span className="block text-[12px] font-semibold mt-1 whitespace-nowrap">{k.status}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-5 grid lg:grid-cols-[1fr_340px] gap-5 items-start">
        <div className="flex flex-col gap-5 min-w-0">
          <section aria-label="Publicações de hoje">
            <p className={kickerCls}>Sai hoje · {np}</p>
            {note && <p role="status" className="mt-2 rounded-xl bg-navy text-paper px-3.5 py-2.5 text-[13px] font-semibold">{note}</p>}
            {np ? (
              <ul className="mt-2 flex flex-col gap-1.5">
                {hoje.posts.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 rounded-xl border border-navy/10 border-l-4 px-3 py-2" style={{ borderLeftColor: brands[p.brand]?.color }}>
                    <span className="w-11 shrink-0 text-[13px] font-bold tabular-nums">{p.start.length > 10 ? hhmm(p.start) : 'Dia'}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13.5px] font-semibold leading-tight truncate">{p.title}</span>
                      <span className="block text-[11px] text-navy/55 truncate">{brands[p.brand]?.name}{p.platforms.length ? ` · ${p.platforms.join(', ')}` : ''}</span>
                    </span>
                    {p.paused
                      ? <span className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap bg-signal text-paper">Pausado</span>
                      : <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold whitespace-nowrap ${NEEDS_YOU.has(p.status) ? 'bg-signal/10 text-signal' : 'bg-navy/5'}`}>{p.status ?? 'Sem status'}</span>}
                    <PauseButton item={p} onDone={(r) => { setNote(r.message); reloadHoje() }} />
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-[13px] text-navy/50">Nada sai hoje.</p>}
          </section>

          <section aria-label="Gravações de hoje">
            <p className={kickerCls}>Gravações de hoje · {hoje.recordings.length}</p>
            {hoje.recordings.length ? (
              <ul className="mt-2 flex flex-col gap-1.5">
                {hoje.recordings.map((r) => (
                  <li key={r.id} className="flex items-center gap-3 rounded-xl bg-navy text-paper px-3 py-2.5">
                    <span className="w-11 shrink-0 text-[13px] font-bold tabular-nums">{r.start.length > 10 ? hhmm(r.start) : 'Dia'}</span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-[13.5px] font-semibold leading-tight truncate">{r.title}</span>
                      <span className="block text-[11px] text-paper/60 truncate">{brands[r.brand]?.name} · {r.status}</span>
                    </span>
                  </li>
                ))}
              </ul>
            ) : <p className="mt-2 text-[13px] text-navy/50">Nenhuma gravação hoje.</p>}
          </section>

          <section aria-label="Tarefas de hoje">
            <p className={kickerCls}>Tarefas de hoje · {hoje.tasks.length}</p>
            {hoje.tasks.length ? (
              <ul className="mt-2 flex flex-col gap-1.5">{hoje.tasks.map((t) => <li key={t.id}><Link to={`/admin/tarefas#tarefa-${t.id}`} className="block rounded-xl border border-navy/10 px-3 py-2 text-[13.5px] font-semibold">{t.title}</Link></li>)}</ul>
            ) : <p className="mt-2 text-[13px] text-navy/50">Nenhuma tarefa na fila.</p>}
          </section>
        </div>
        <Saude checks={hoje.saude} />
      </div>
    </div>
  )
}

// ── Precisa de ti rows (6.3; the client requests' cards stay in Admin.jsx) ──────────────────────────────────────────
const NEED_KICKER = { saude: 'Saúde', travou: 'Tarefa travou', conflito: 'Conflito de datas', cota: 'Meta da semana', mudou: 'Mudou depois de aprovado', atrasado: 'Atrasado', bloqueado: 'Bloqueado pelo cliente', ajuste: 'Ajuste pedido', pedido: 'Pedido do cliente' }
const NEED_LINK = { travou: 'Ver tarefas', atrasado: 'Ver no quadro', bloqueado: 'Ver no quadro', cota: 'Ver no quadro' }
const cardBtn = `${pill} w-full justify-center h-8 px-2 text-[10px] tracking-[0.06em] whitespace-nowrap`
// 6.4 (Bruno: "preciso saber das prioridades"): the server orders and labels every row
export const PRIORITIES = [
  ['urgente', 'Urgente', 'Resolver agora', 'bg-signal', 'border-l-signal'],
  ['hoje', 'Hoje', 'Ainda hoje', 'bg-navy', 'border-l-navy'],
  ['depois', 'Pode esperar', 'Esta semana ou depois', 'bg-navy/25', 'border-l-navy/25'],
]

/** "Responder": scroll to that request's card below and flash it. */
function goToRequest(e, key) {
  e.preventDefault()
  const el = document.getElementById(`pedido-${key.split(':')[1]}`)
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  el.classList.add('ring-2', 'ring-signal')
  setTimeout(() => el.classList.remove('ring-2', 'ring-signal'), 1800)
}

/** Summary chips on top: "9 Urgente · 5 Hoje · 1 Pode esperar"; each jumps to its group. */
export function PrioritySummary({ needs }) {
  const n = (p) => needs.filter((x) => x.priority === p).length
  if (!needs.length) return null
  return (
    <div className="px-5 mt-3 flex gap-2 flex-wrap" aria-label="Prioridades">
      {PRIORITIES.filter(([k]) => n(k)).map(([k, label, , dot]) => (
        <a key={k} href={`#prio-${k}`} data-prio={k}
          className="inline-flex items-center gap-2 rounded-full border border-navy/12 bg-paper h-9 px-3.5 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition"
          onClick={(e) => { e.preventDefault(); document.getElementById(`prio-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>
          <span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />
          <span className="tabular-nums">{n(k)}</span> {label}
        </a>
      ))}
    </div>
  )
}

function NeedCard({ n, brands, edge }) {
  const brand = brands[n.brand]
  const act = n.kind === 'pedido'
    ? <a href="#pedidos" onClick={(e) => goToRequest(e, n.key)} aria-label={`Responder: ${n.title}`} className={`${cardBtn} bg-signal text-paper`}>Responder</a>
    : null
  return (
    <li data-kind={n.kind} data-prio={n.priority} className={`min-w-0 rounded-xl border border-navy/10 border-l-4 ${edge} bg-paper px-3 py-2.5 flex flex-col`}>
      <p className={`text-[9px] font-semibold uppercase tracking-[0.14em] ${n.priority === 'urgente' ? 'text-signal' : 'text-navy/50'}`}>{n.key.startsWith('precisa:') ? 'Tarefa precisa de você' : NEED_KICKER[n.kind]}</p>
      <p className="text-[13.5px] font-bold leading-tight mt-0.5 break-words">{n.title}</p>
      <p className="text-[12px] text-navy/65 leading-snug mt-0.5 break-words">
        {brand && <span className="inline-flex items-center gap-1 mr-1 align-middle"><BrandDot brand={brand} />{brand.name} ·</span>}{n.detail}
      </p>
      {n.when && n.kind !== 'conflito' && <p className="text-[11px] text-navy/50 mt-0.5 tabular-nums">{shortWhen(n.when)}</p>}
      {(act || (n.notionUrl && n.kind !== 'pedido') || (n.to && NEED_LINK[n.kind])) && (
        <div className="mt-auto pt-2 flex flex-col sm:flex-row gap-1.5">
          {act}
          {n.notionUrl && n.kind !== 'pedido' && <a href={n.notionUrl} target="_blank" rel="noreferrer" aria-label="Abrir no Notion" className={`${cardBtn} bg-navy text-paper`}>Notion ↗</a>}
          {n.to && NEED_LINK[n.kind] && <Link to={n.to} aria-label={NEED_LINK[n.kind]} className={`${cardBtn} border border-navy/20 text-navy`}>{NEED_LINK[n.kind].replace('Ver no ', '').replace('Ver ', '')}</Link>}
        </div>
      )}
    </li>
  )
}

/** Precisa de ti: one group per priority (Urgente · Hoje · Pode esperar), 2 columns on the phone, 3 on the computer. */
export function NeedRows({ needs, brands }) {
  if (!needs.length) {
    return (
      <section className="mx-5 mt-4 rounded-2xl border border-navy/10 px-5 py-6 text-center">
        <p className="text-[16px] font-semibold">Nada esperando você ✓</p>
        <p className="text-[13px] text-navy/60 mt-1">O sistema está bem e nenhum cliente está esperando resposta.</p>
      </section>
    )
  }
  return (
    <div data-needs>
      {PRIORITIES.map(([k, label, hint, dot, edge]) => {
        const rows = needs.filter((n) => n.priority === k)
        if (!rows.length) return null
        return (
          <section key={k} id={`prio-${k}`} aria-label={label} className="px-5 pt-5 scroll-mt-20">
            <h2 className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />
              <span className="text-[13px] font-extrabold uppercase tracking-[0.14em]">{label}</span>
              <span className="text-[13px] font-semibold text-navy/45 tabular-nums">{rows.length}</span>
              <span className="hidden sm:inline text-[12px] text-navy/45 ml-auto">{hint}</span>
            </h2>
            <ul className="mt-2 grid grid-cols-2 lg:grid-cols-3 gap-2">
              {rows.map((n) => <NeedCard key={n.key} n={n} brands={brands} edge={edge} />)}
            </ul>
          </section>
        )
      })}
    </div>
  )
}

// ── Quadro ───────────────────────────────────────────────────────────────────────────────────────────────────────────
function Card({ item, brand, onMenu, dragging }) {
  return (
    <li draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', item.id); dragging(item.id) }} onDragEnd={() => dragging(null)}
      className="rounded-lg bg-paper border border-navy/10 border-l-4 pl-2.5 pr-1.5 py-1.5 lg:cursor-grab"
      style={{ borderLeftColor: brand?.color ?? '#01224D40' }}>
      <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-navy/50 truncate pr-1">
        {brand?.name ?? '—'}{item.platforms.length ? ` · ${item.platforms.join(', ')}` : ''}
      </p>
      <p className="text-[13.5px] font-semibold leading-tight pr-1">{item.title}</p>
      <div className="flex items-center gap-1.5 min-h-7">
        {item.start && <span className="text-[11.5px] text-navy/60 tabular-nums whitespace-nowrap">{shortWhen(item.start)}</span>}
        {item.approval && <span className="rounded-full bg-navy/5 px-1.5 py-px text-[10px] font-semibold whitespace-nowrap">{item.approval}</span>}
        {item.paused && <span className="rounded-full bg-signal text-paper px-1.5 py-px text-[10px] font-bold whitespace-nowrap">Pausado</span>}
        <button type="button" onClick={() => onMenu(item)} aria-label={`Mudar status de ${item.title}`} title="Mudar status"
          className="ml-auto h-7 w-7 shrink-0 grid place-items-center rounded-full text-navy/45 hover:bg-navy/5 hover:text-navy active:bg-navy/10">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" /></svg>
        </button>
      </div>
    </li>
  )
}

/** "Mudar status": the list of Notion statuses for one card (a sheet on the phone, a box on the computer). */
function StatusMenu({ item, statuses, onPick, onClose, onPaused }) {
  if (!item) return null
  return (
    <div className="fixed inset-0 z-50 bg-navy/50 grid place-items-end lg:place-items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="menu-titulo" onClick={(e) => e.stopPropagation()}
        className="w-full lg:w-[360px] max-h-[85dvh] overflow-y-auto rounded-t-3xl lg:rounded-3xl bg-paper px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p id="menu-titulo" className="px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-navy/50">Mudar status</p>
        <p className="px-1 text-[15px] font-bold leading-snug mt-0.5">{item.title}</p>
        <ul className="mt-2 grid grid-cols-2 gap-1.5" aria-label="Status">
          {statuses.map((s) => (
            <li key={s}>
              <button type="button" disabled={s === item.status} onClick={() => onPick(item, s)}
                className={`w-full h-10 rounded-xl px-3 text-left text-[13px] font-semibold whitespace-nowrap ${s === item.status
                  ? 'bg-navy text-paper' : `border border-navy/12 ${PROBLEM.has(s) ? 'text-signal' : 'text-navy'} active:bg-navy/5`}`}>
                {s}
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex items-center gap-3 rounded-xl bg-navy/[0.04] px-3 py-2">
          <span className="flex-1 text-[13px] leading-snug">{item.paused ? 'Pausado: não será publicado.' : 'Pausar: não publica até você retomar.'}</span>
          <PauseButton item={item} onDone={onPaused} />
        </div>
        <button type="button" onClick={onClose} className="mt-2 w-full h-10 text-[11px] font-semibold uppercase tracking-[0.16em] text-navy/50">Fechar</button>
      </div>
    </div>
  )
}

function ConfirmStatus({ change, busy, onYes, onNo }) {
  if (!change) return null
  return (
    <div className="fixed inset-0 z-50 bg-navy/50 grid place-items-end lg:place-items-center" role="dialog" aria-modal="true" aria-labelledby="mudar-titulo">
      <div className="w-full lg:w-[420px] rounded-t-3xl lg:rounded-3xl bg-paper px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <p id="mudar-titulo" className="text-[18px] font-extrabold tracking-tight">Mudar o status no Notion?</p>
        <p className="text-[14px] mt-2 leading-snug"><span className="font-semibold">{change.item.title}</span></p>
        <p className="text-[14px] text-navy/70 mt-1">{colLabel(change.item.status)} → <span className="font-semibold text-navy">{change.to}</span></p>
        <div className="mt-5 flex gap-2 justify-end flex-wrap">
          <button type="button" onClick={onNo} disabled={busy} className={`${pill} border border-navy/20 text-navy`}>Cancelar</button>
          <button type="button" onClick={onYes} disabled={busy} className={`${pill} bg-navy text-paper`}>{busy ? 'Mudando…' : 'Mudar status'}</button>
        </div>
      </div>
    </div>
  )
}

export function Quadro() {
  const { data, error, retry, setData } = useLoad(api.adminBoard)
  const [brand, setBrand] = useState('')
  const [showEmpty, setShowEmpty] = useState(false)
  const [phoneCol, setPhoneCol] = useState(undefined) // undefined = the first column (null is the "Sem status" column)
  const [change, setChange] = useState(null)
  const [menu, setMenu] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [dragId, setDragId] = useState(null)
  const [over, setOver] = useState(undefined)

  const brands = useMemo(() => Object.fromEntries((data?.brands ?? []).map((b) => [b.key, b])), [data])
  const statuses = useMemo(() => (data?.columns ?? []).map((c) => c.status).filter(Boolean), [data])
  const cols = useMemo(() => (data?.columns ?? []).map((c) => ({ ...c, items: brand ? c.items.filter((i) => i.brand === brand) : c.items })), [data, brand])
  const [sp] = useSearchParams()
  const only = sp.get('status') // 6.3: a Hoje card opens the board on that one column
  const visible = only ? cols.filter((c) => c.status === only) : cols.filter((c) => showEmpty || c.items.length)
  const hidden = only ? 0 : cols.length - visible.length
  const current = visible.find((c) => c.status === phoneCol) ?? visible[0]

  const find = (id) => cols.flatMap((c) => c.items).find((i) => i.id === id)
  const yes = async () => {
    setBusy(true)
    setNote('')
    try {
      const res = await api.adminStatus(change.item.id, change.to)
      setData((d) => ({
        ...d,
        columns: d.columns.map((c) => ({
          ...c,
          items: c.status === res.item.status
            ? [...c.items, { ...change.item, status: res.item.status }]
            : c.items.filter((i) => i.id !== change.item.id),
        })),
      }))
      setNote(res.message)
      setChange(null)
    } catch (e) {
      setNote(e.message)
      setChange(null)
    } finally { setBusy(false) }
  }
  const pick = (item, to) => { setMenu(null); if (to && to !== item.status) setChange({ item, to }) }

  if (error) return <div className="pt-1"><h1 className={`${h1} px-5 pt-5`}>Quadro</h1><Failed retry={retry} /></div>
  if (!data) return <Loading />
  const total = visible.reduce((n, c) => n + c.items.length, 0) + (only ? 0 : cols.filter((c) => !visible.includes(c)).reduce((n, c) => n + c.items.length, 0))

  return (
    <div className="pt-5">
      <div className="px-5 flex items-baseline gap-3 flex-wrap">
        <h1 className={h1}>Quadro</h1>
        <span className="text-[13px] text-navy/60">{total} {total === 1 ? 'peça' : 'peças'}</span>
        {only && <Link to="/admin/quadro" className={`${pill} h-8 gap-1.5 bg-navy text-paper normal-case tracking-normal text-[12px]`}>Só {only} <span aria-hidden="true">✕</span></Link>}
      </div>

      {data.brands.length > 1 && (
        <div className="mt-3 px-5 flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Marca">
          {[{ key: '', name: 'Todas' }, ...data.brands].map((b) => (
            <button key={b.key} type="button" onClick={() => setBrand(b.key)} aria-pressed={brand === b.key}
              className={`${pill} h-9 shrink-0 gap-2 normal-case tracking-normal text-[13px] ${brand === b.key ? 'bg-navy text-paper' : 'border border-navy/15 text-navy'}`}>
              {b.color && <span className="h-2.5 w-2.5 rounded-full" style={{ background: b.color }} />}{b.name}
            </button>
          ))}
        </div>
      )}

      {note && <p role="status" className="mx-5 mt-3 rounded-xl bg-navy text-paper px-4 py-3 text-[13px] font-semibold">{note}</p>}

      {/* phone: status chips + one column */}
      <div className="lg:hidden">
        <div className="mt-3 px-5 flex gap-2 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Status">
          {visible.map((c) => (
            <button key={colLabel(c.status)} type="button" role="tab" aria-selected={current === c} onClick={() => setPhoneCol(c.status)}
              className={`${pill} h-9 shrink-0 gap-1.5 normal-case tracking-normal text-[13px] ${current === c ? 'bg-navy text-paper' : 'border border-navy/15'} ${PROBLEM.has(c.status) && current !== c ? 'text-signal' : ''}`}>
              {colLabel(c.status)} <span className="tabular-nums opacity-70">{c.items.length}</span>
            </button>
          ))}
        </div>
        {current && (
          <ul className="px-5 mt-3 flex flex-col gap-1.5">
            {current.items.length ? current.items.map((i) => (
              <Card key={i.id} item={i} brand={brands[i.brand]} onMenu={setMenu} dragging={() => {}} />
            )) : <li className="text-[13px] text-navy/50 py-4">Nada aqui.</li>}
          </ul>
        )}
      </div>

      {/* desktop: every column side by side, drag a card to another column */}
      <div className="hidden lg:flex gap-3 overflow-x-auto px-5 mt-4 pb-4 items-start">
        {visible.map((c) => (
          <section key={colLabel(c.status)} aria-label={colLabel(c.status)}
            onDragOver={(e) => { if (dragId && c.status) { e.preventDefault(); setOver(c.status) } }}
            onDragLeave={() => setOver(undefined)}
            onDrop={(e) => { e.preventDefault(); setOver(undefined); const it = find(e.dataTransfer.getData('text/plain')); if (it && c.status) pick(it, c.status) }}
            className={`w-72 shrink-0 rounded-2xl p-2.5 transition ${over === c.status ? 'bg-signal/10 ring-2 ring-signal' : 'bg-navy/[0.04]'}`}>
            <h2 className={`px-1 pb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] whitespace-nowrap ${PROBLEM.has(c.status) ? 'text-signal' : 'text-navy/60'}`}>
              {colLabel(c.status)} <span className="tabular-nums">{c.items.length}</span>
            </h2>
            <ul className="flex flex-col gap-1.5 min-h-12">
              {c.items.map((i) => <Card key={i.id} item={i} brand={brands[i.brand]} onMenu={setMenu} dragging={setDragId} />)}
            </ul>
          </section>
        ))}
      </div>

      {!only && (hidden > 0 || showEmpty) && (
        <div className="px-5 mt-2">
          <button type="button" onClick={() => setShowEmpty((s) => !s)} className="text-[11px] font-semibold uppercase tracking-[0.16em] text-navy/50 py-2">
            {showEmpty ? 'Esconder colunas vazias' : `Mostrar colunas vazias (${hidden})`}
          </button>
        </div>
      )}
      <p className="px-5 mt-1 text-[12px] text-navy/50">Publicados: só os dos últimos 30 dias. Toda mudança pede confirmação e vai direto para o Notion.</p>

      <StatusMenu item={menu} statuses={statuses} onPick={pick} onClose={() => setMenu(null)}
        onPaused={(r) => {
          setNote(r.message)
          if (r.item) {
            setData((d) => ({ ...d, columns: d.columns.map((c) => ({ ...c, items: c.items.map((i) => (i.id === r.item.id ? { ...i, paused: r.item.paused } : i)) })) }))
            setMenu((m) => (m ? { ...m, paused: r.item.paused } : m))
          }
        }} />
      <ConfirmStatus change={change} busy={busy} onYes={yes} onNo={() => setChange(null)} />
    </div>
  )
}

// ── Clientes ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** 6.5 a brand's weekly target (posts per week; 0 = sem meta): Precisa de ti warns when a week is short or over. */
function BrandMeta({ brand, active }) {
  const [n, setN] = useState(brand.perWeek)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const change = async (next) => {
    if (next < 0 || next > 21) return
    const prev = n
    setN(next)
    setBusy(true)
    setFailed(false)
    try { await api.adminMeta(brand.key, next) } catch { setN(prev); setFailed(true) } finally { setBusy(false) }
  }
  const step = 'h-9 w-9 rounded-full border border-navy/15 text-[18px] leading-none font-semibold disabled:opacity-30'
  return (
    <li className="py-2 flex items-center gap-3" data-brand={brand.key}>
      <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: brand.color }} aria-hidden="true" />
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-semibold truncate">{brand.name}</span>
        <span className={`block text-[11px] ${failed ? 'text-signal font-semibold' : 'text-navy/50'}`}>{failed ? 'Não salvou. Tente de novo.' : n === 0 ? 'Posts por semana · sem meta' : 'Posts por semana'}</span>
      </span>
      {active && (
        <span className="flex items-center gap-2 shrink-0">
          <button type="button" className={step} disabled={busy || n === 0} onClick={() => change(n - 1)} aria-label={`Menos posts por semana para ${brand.name}`}>−</button>
          <span className={`w-8 text-center text-[15px] font-bold tabular-nums ${n === 0 ? 'text-navy/30' : ''}`} data-meta aria-live="polite">{n === 0 ? '—' : n}</span>
          <button type="button" className={step} disabled={busy || n === 21} onClick={() => change(n + 1)} aria-label={`Mais posts por semana para ${brand.name}`}>+</button>
        </span>
      )}
    </li>
  )
}

export function Clientes() {
  const { data, error, retry } = useLoad(api.adminClients)
  if (error) return <div><h1 className={`${h1} px-5 pt-5`}>Clientes</h1><Failed retry={retry} /></div>
  if (!data) return <Loading />
  return (
    <div className="px-5 pt-5 max-w-3xl">
      <h1 className={h1}>Clientes</h1>
      <ul className="mt-4 flex flex-col gap-3">
        {data.clients.map((c) => (
          <li key={c.id} className="rounded-2xl border border-navy/10 px-4 py-4">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[16px] font-bold truncate">{c.name}</p>
                {!c.active && <p className="text-[12px] font-semibold text-signal mt-0.5">Acesso desativado</p>}
              </div>
              {c.active
                ? <Link to={`/admin/ver/${c.id}`} className={`${pill} bg-navy text-paper`}>Ver como cliente</Link>
                : <span className={`${pill} border border-navy/15 text-navy/40`}>Ver como cliente</span>}
            </div>
            <ul className="mt-3 flex flex-col divide-y divide-navy/5" aria-label={`Marcas de ${c.name}`}>
              {c.brands.map((b) => <BrandMeta key={b.key} brand={b} active={c.active} />)}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  )
}

// ── Ver como cliente ─────────────────────────────────────────────────────────────────────────────────────────────────
export function VerComo() {
  const { id } = useParams()
  const { data, error, retry } = useLoad(api.adminClients)
  if (error) return <Failed retry={retry} />
  if (!data) return <Loading />
  const c = data.clients.find((x) => x.id === id)
  if (!c || !c.active) {
    return (
      <div className="px-5 pt-5">
        <p className="text-[15px] font-semibold">{c ? 'O acesso deste cliente está desativado.' : 'Cliente não encontrado.'}</p>
        <Link to="/admin/clientes" className="mt-3 inline-block text-[13px] font-semibold underline">Voltar para Clientes</Link>
      </div>
    )
  }
  return (
    <div className="flex flex-col">
      <div className="bg-signal text-paper px-5 py-2.5 flex items-center gap-3 lg:sticky lg:top-0 z-10">
        <p className="flex-1 min-w-0 text-[13px] leading-snug">Você está vendo como <span className="font-bold">{c.name}</span> · só leitura</p>
        <Link to="/admin/clientes" className="text-[11px] font-semibold uppercase tracking-[0.16em] whitespace-nowrap">Voltar</Link>
      </div>
      <div className="lg:py-6 lg:flex lg:justify-center">
        <iframe title={`Painel de ${c.name} (só leitura)`} src={`${import.meta.env.BASE_URL}semana?ver=${c.id}`} allowFullScreen
          className="block w-full h-[calc(100dvh-10.5rem)] lg:w-[400px] lg:h-[calc(100dvh-6rem)] lg:rounded-[2rem] lg:border-[6px] lg:border-navy bg-paper" />
      </div>
    </div>
  )
}

export { default as Calendario } from './AdminCalendario' // 6.5
export const Revisao = () => <EmConstrucao title="Revisão semanal" step="6.10">Uma marca por vez: o que saiu, o que funcionou, o que muda na semana que vem.</EmConstrucao>
export const Planejamento = () => <EmConstrucao title="Planejamento" step="6.11">O mês de cada marca, planejado até o dia 10.</EmConstrucao>
export const Desempenho = () => <EmConstrucao title="Desempenho" step="6.9">Os números de cada post e de cada marca, por semana e por mês.</EmConstrucao>
export { default as Tarefas } from './AdminTarefas' // 6.6
