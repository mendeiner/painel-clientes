// 6.2 The admin's pages (inside AdminShell):
//   Hoje (6.3; one phone screen since 2026-12-23: urgent count, pipeline per brand, what goes out, next days, results, system) · Quadro (every post by Notion Status, per brand or all;
//   change a Status by dragging a card (desktop) or with its "Mudar status" button (a list of the statuses), ALWAYS through a confirm dialog, then
//   admin.php writes Notion) · Clientes (login accounts + brands, "Ver como cliente") · Ver como cliente (the client's own
//   app in a frame, read-only: api.js sends its GETs through ver.php and refuses anything else).
import { Fragment, useEffect, useMemo, useState } from 'react'
import { Link, useOutletContext, useParams, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import { dayLong, hhmm } from '../lib/dates'
import { Esteira, PROBLEM, ProximosDias, Resultados, StatusPill, card, useBoard } from '../components/HojeExtras'
import BrandLogo from '../components/BrandLogo'
import PostThumb from '../components/PostThumb'
import StoriesTray, { STORIES_ON } from '../components/Stories'
import Pessoas from '../components/Pessoas'

const h1 = 'text-[22px] font-extrabold tracking-tight leading-tight'
const pill = 'inline-flex items-center justify-center rounded-xl h-10 px-3.5 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
export const ADMIN_STATUSES = ['Ideia', 'Planejado', 'Gravação', 'Em produção', 'Para aprovar', 'Aprovado', 'Agendado', 'Publicado', 'Medido', 'Atrasado', 'Bloqueado', 'Travou']
const colLabel =(s) => s ?? 'Sem status'

function Loading() {
  const b = 'rounded-2xl bg-navy/[0.05] animate-pulse'
  return <div aria-busy="true" aria-label="Carregando" className="px-4 sm:px-6 pt-7"><div className={`${b} h-8 w-40`} /><div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className={`${b} h-24`} />)}</div><div className={`${b} mt-4 h-64`} /></div>
}
function Failed({ retry }) {
  return (
    <div className="mx-4 sm:mx-6 mt-5 rounded-xl bg-signal/10 px-4 py-3 text-[13px] text-navy">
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
const SAUDE_LABEL = { cron: 'Cron', pc: 'Computador', tarefas: 'Fila do PC', notion: 'Notion', instagram: 'Instagram' }
const DOT = { ok: 'bg-[#17A673]', vermelho: 'bg-signal', desligado: 'bg-navy/20' }
const secTitle = 'text-[14px] font-bold'

const IconPause = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
const IconPlay = () => <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>

/** 6.4 Pausar / Retomar: one tap, written to the panel's store (read again right before publishing). */
export function PauseButton({ item, onDone, wide = false }) {
  const [busy, setBusy] = useState(false)
  const toggle = async () => {
    setBusy(true)
    try { const r = await api.adminPause(item.id, !item.paused); onDone?.(r) } catch (e) { onDone?.({ message: e.message, error: true }) } finally { setBusy(false) }
  }
  return (
    <button type="button" onClick={toggle} disabled={busy} aria-pressed={item.paused}
      aria-label={`${item.paused ? 'Retomar' : 'Pausar'} ${item.title}`} title={item.paused ? 'Retomar' : 'Pausar'}
      className={`${wide ? 'inline-flex h-10 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold' : 'h-11 w-11 grid place-items-center rounded-full'} shrink-0 transition active:scale-95 disabled:opacity-50 ${item.paused ? 'bg-signal text-paper' : 'border border-navy/20 text-navy/70'}`}>
      {item.paused ? <IconPlay /> : <IconPause />}{wide && (item.paused ? 'Retomar' : 'Pausar')}
    </button>
  )
}

const Chevron = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-navy/45" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>

/** One line while folded: a dot per check and what is wrong. */
export function Saude({ checks }) {
  const bad = checks.filter((c) => c.state === 'vermelho')
  return (
    <section aria-label="Saúde" className={`${card} px-3`}>
      <details className="group">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-[13px]">
          <h2 className="font-bold">Sistema</h2>
          <span className={`min-w-0 flex-1 truncate ${bad.length ? 'font-semibold text-[#C8102E]' : 'text-navy/70'}`}>{bad.length ? bad.map((c) => SAUDE_LABEL[c.key]).join(', ') : 'tudo funcionando'}</span>
          <span className="flex shrink-0 gap-1" aria-hidden="true">{checks.map((c) => <span key={c.key} className={`h-2 w-2 rounded-full ${DOT[c.state]}`} />)}</span>
          <span className="transition group-open:rotate-90"><Chevron /></span>
        </summary>
        <ul className="flex flex-col gap-1.5 pb-3">
          {checks.map((c) => (
            <li key={c.key} className="flex items-baseline gap-2 text-[13px]" data-state={c.state}>
              <span className={`h-2 w-2 rounded-full shrink-0 ${DOT[c.state]}`} aria-hidden="true" />
              <span className="font-semibold w-24 shrink-0">{SAUDE_LABEL[c.key]}</span>
              <span className={`min-w-0 ${c.state === 'vermelho' ? 'text-[#C8102E] font-semibold' : 'text-navy/70'}`}>{c.detail}</span>
            </li>
          ))}
        </ul>
      </details>
    </section>
  )
}

const FIRST = 5 // rows of "Sai hoje" before "Ver todos", on the phone

function PostLine({ p, brand, hide }) {
  return (
    <li className={`border-t border-navy/[0.07] first:border-0 ${hide ? 'hidden lg:block' : ''}`}>
      <Link to={`/admin/item/${p.id}`} className="flex min-h-10 items-center gap-2 py-1 active:bg-navy/5">
        <span className="w-10 shrink-0 text-[13px] font-bold tabular-nums">{p.start.length > 10 ? hhmm(p.start) : <span className="font-medium text-navy/70">dia</span>}</span>
        <BrandLogo brand={brand} size={24} label />
        <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{p.title}</span>
        <StatusPill item={p} />
      </Link>
    </li>
  )
}

/** "Suas tarefas": what Bruno does by hand (Revisão semanal and the automations create them) and reference lists to judge. Only there when there are any. */
export function SuasTarefas({ tasks, brands, reload }) {
  const [busy, setBusy] = useState(null)
  const [msg, setMsg] = useState('')
  const feito = async (t) => {
    setBusy(t.id)
    setMsg('')
    try {
      await api.adminTarefaFeito(t.id)
      await reload()
    } catch (e) {
      setMsg(e.message || 'Não deu para salvar agora. Tente de novo.')
    } finally {
      setBusy(null)
    }
  }
  if (!tasks.length) return null
  const act = 'inline-flex h-10 shrink-0 items-center rounded-lg px-3 text-[12.5px] font-semibold whitespace-nowrap'
  return (
    <section aria-label="Suas tarefas" className={`${card} px-3 py-2`}>
      <h2 className={secTitle}>Suas tarefas · {tasks.length}</h2>
      <ul>
        {tasks.map((t) => (
          <li key={t.id} data-task={t.id} className="flex min-h-11 items-center gap-2 border-t border-navy/[0.07] py-1 first:border-0">
            {brands[t.brand] && <BrandLogo brand={brands[t.brand]} size={24} label />}
            {t.post ? <Link to={`/admin/item/${t.post}`} className="flex min-h-10 min-w-0 flex-1 items-center text-[13.5px] font-semibold leading-tight underline underline-offset-2"><span className="line-clamp-2">{t.title}</span></Link>
              : <span className="line-clamp-2 min-w-0 flex-1 text-[13.5px] font-semibold leading-tight">{t.title}</span>}
            {t.revisar > 0 ? <Link to={`/admin/revisar/${t.id}`} className={`${act} bg-navy text-paper`}>Revisar {t.revisar} {t.revisar === 1 ? 'ideia' : 'ideias'}</Link>
              : <button type="button" disabled={busy === t.id} onClick={() => feito(t)} aria-label={`Feito: ${t.title}`} className={`${act} border border-navy/20 disabled:opacity-50`}>{busy === t.id ? 'Salvando…' : 'Feito'}</button>}
          </li>
        ))}
      </ul>
      {msg && <p role="alert" className="pb-1 text-[12.5px] font-semibold text-[#C8102E]">{msg}</p>}
    </section>
  )
}

export function Hoje() {
  const { hoje, hojeFailed, reloadHoje } = useOutletContext()
  const { board, failed } = useBoard(hoje)
  const [all, setAll] = useState(false)
  if (hojeFailed && !hoje) return <div><h1 className={`${h1} px-4 sm:px-6 pt-4`}>Hoje</h1><Failed retry={reloadHoje} /></div>
  if (!hoje) return <Loading />
  const brands = Object.fromEntries(hoje.brands.map((b) => [b.key, b]))
  const { posts: np, todo, urgent } = hoje.banner
  const posts = [...hoje.posts].sort((a, b) => (a.start.length <= 10) - (b.start.length <= 10)) // with a time first
  return (
    <div className="px-3 sm:px-6 pt-3 lg:pt-6 max-w-[1280px]">
      <div className="flex min-h-9 items-center gap-2">
        <h1 className={h1}>Hoje</h1>
        <span className="min-w-0 truncate text-[13px] text-navy/70">{dayLong(hoje.today)}</span>
        {todo > 0 && (
          <Link to="/admin/precisa" aria-label="Resumo de hoje" className={`ml-auto inline-flex h-10 shrink-0 items-center rounded-full px-3 text-[13px] font-bold whitespace-nowrap ${urgent ? 'bg-signal text-paper' : 'bg-white border border-navy/15'}`}>
            {urgent ? <><span data-n="urgent">{urgent}</span>&nbsp;{urgent === 1 ? 'urgente' : 'urgentes'}</> : <><span data-n="todo">{todo}</span>&nbsp;para resolver</>}
          </Link>
        )}
      </div>

      {STORIES_ON && <StoriesTray admin brands={hoje.brands} className="mt-2.5" />}
      <div className="mt-2 lg:mt-4 grid lg:grid-cols-[minmax(0,1fr)_380px] gap-2.5 lg:gap-4 items-start">
        <div className="flex flex-col gap-2.5 lg:gap-4 min-w-0">
          <Esteira board={board} failed={failed} />
          {hoje.recordings.length > 0 && (
            <section aria-label="Gravações de hoje" className="rounded-2xl bg-navy px-3 py-1 text-paper">
              <h2 className="sr-only">Gravações de hoje</h2>
              <ul>
                {hoje.recordings.map((r) => (
                  <li key={r.id} className="flex items-center gap-2 border-t border-paper/15 first:border-0">
                    <Link to={`/admin/item/${r.id}`} className="flex min-h-12 min-w-0 flex-1 items-center gap-2 py-1">
                      <span className="w-10 shrink-0 text-[13px] font-bold tabular-nums">{r.start.length > 10 ? hhmm(r.start) : 'dia'}</span>
                      <BrandLogo brand={brands[r.brand]} size={24} label />
                      <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold">{r.title}</span>
                    </Link>
                    <Link to={`/admin/gravar/${r.id}`} aria-label={`Gravar: ${r.title}`} className="inline-flex h-11 shrink-0 items-center rounded-xl bg-signal px-4 text-[14px] font-extrabold">Gravar</Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-label="Publicações de hoje" className={`${card} px-3 py-2`}>
            <div className="flex items-center gap-2">
              <h2 className={`${secTitle} min-w-0 flex-1`}>Sai hoje · <span data-n="posts">{np}</span></h2>
              <Link to="/admin/postar" className="inline-flex h-10 shrink-0 items-center rounded-lg border border-navy/20 px-3 text-[12.5px] font-semibold whitespace-nowrap">Postar</Link>
            </div>
            {np ? <ul>{posts.map((p, i) => <PostLine key={p.id} p={p} brand={brands[p.brand]} hide={!all && i >= FIRST} />)}</ul>
              : <p className="mt-1 text-[13px] text-navy/70">Nada sai hoje. <Link to="/admin/revisao" className="whitespace-nowrap font-semibold underline underline-offset-2">Ver a semana que vem</Link></p>}
            {np > FIRST && (
              <button type="button" onClick={() => setAll((x) => !x)} aria-expanded={all} className="lg:hidden h-10 w-full border-t border-navy/[0.07] text-[13px] font-semibold text-navy/70">{all ? 'Ver menos' : `Ver todos (${np})`}</button>
            )}
          </section>
        </div>
        <div className="flex flex-col gap-2.5 lg:gap-4 min-w-0">
          <ProximosDias today={hoje.today} board={board} />
          <SuasTarefas tasks={hoje.tasks} brands={brands} reload={reloadHoje} />
          <Resultados />
          <Saude checks={hoje.saude} />
        </div>
      </div>
    </div>
  )
}

// ── Precisa de você rows (6.3; the client requests' cards stay in Admin.jsx) ──────────────────────────────────────────
const NEED_KICKER = { saude: 'Saúde', travou: 'Tarefa travou', conflito: 'Conflito de datas', cota: 'Meta da semana', mudou: 'Mudou depois de aprovado', agendar: 'Falta agendar', atrasado: 'Atrasado', bloqueado: 'Bloqueado pelo cliente', ajuste: 'Ajuste pedido', pedido: 'Pedido do cliente', ideia: 'Ideia do mês', enquete: 'Horário da gravação', stories: 'Stories do dia' }
// 6.4 (Bruno: "preciso saber das prioridades"): the server orders and labels every row
export const PRIORITIES = [
  ['urgente', 'Urgente', 'bg-signal'],
  ['hoje', 'Hoje', 'bg-navy'],
  ['depois', 'Pode esperar', 'bg-navy/25'],
]

/** "Responder": scroll to that request's card below and flash it. */
function goToRequest(e, key) {
  e.preventDefault()
  showRequest(key.split(':')[1])
}
export function showRequest(id) {
  const el = document.getElementById(`pedido-${id}`)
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
    <div className="px-4 sm:px-6 mt-2 flex flex-wrap gap-1.5 lg:hidden" aria-label="Prioridades">
      {PRIORITIES.filter(([k]) => n(k)).map(([k, label, dot]) => (
        <a key={k} href={`#prio-${k}`} data-prio={k}
          className="inline-flex items-center gap-1.5 rounded-full border border-navy/12 bg-paper h-10 px-2.5 text-[12px] font-semibold whitespace-nowrap active:scale-[0.98] transition"
          onClick={(e) => { e.preventDefault(); document.getElementById(`prio-${k}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}>
          <span className={`h-2.5 w-2.5 rounded-full ${dot}`} aria-hidden="true" />
          <span className="tabular-nums">{n(k)}</span> {label}
        </a>
      ))}
    </div>
  )
}

/** Where a row leads: the post / recording's own page, the day in the calendar (a clash has two sides), that week in Planejamento. A task has its buttons in the row. */
function needTo(n) {
  const id = n.key.split(':')[1]
  if (n.kind === 'conflito') return n.when ? `/admin/calendario?dia=${n.when.slice(0, 10)}` : null
  if (['ideia', 'enquete', 'stories', 'cota'].includes(n.kind)) return n.to
  return n.kind === 'saude' || n.kind === 'pedido' || (n.kind === 'travou' && isSystem(n)) ? null : `/admin/item/${id}`
}

/** The detail only when it adds something ("Tarefa travou · Tarefa travou." says it twice). */
const same = (detail, kicker) => { const d = (detail ?? '').replace(/\.$/, ''); return kicker.startsWith(d) }

/** A task that stopped: try again from where it was, or say it was done by hand. */
function TaskButtons({ n, act, busy }) {
  const b = 'inline-flex h-10 items-center rounded-lg px-3 text-[12.5px] font-semibold whitespace-nowrap disabled:opacity-50'
  return (
    <span className="mt-1.5 flex flex-wrap gap-1.5">
      <button type="button" disabled={busy} onClick={() => act(n, 'retomar')} aria-label={`Retomar: ${n.title}`} className={`${b} bg-navy text-paper`}>Retomar</button>
      {n.tarefa.mao && <button type="button" disabled={busy} onClick={() => act(n, 'feito')} aria-label={`Já fiz à mão: ${n.title}`} className={`${b} border border-navy/20`}>Já fiz à mão</button>}
    </span>
  )
}

export function NeedRow({ n, brands, act, busy, fora = false }) { // fora = on another page: a request opens its card in Precisa de você
  const kicker = n.key.startsWith('precisa:') ? 'Tarefa precisa de você' : NEED_KICKER[n.kind]
  const to = fora && n.kind === 'pedido' ? `/admin/precisa#pedido-${n.key.split(':')[1]}` : needTo(n)
  const sub = [kicker, !same(n.detail, kicker) && n.detail, n.when && n.kind !== 'conflito' && n.kind !== 'cota' && shortWhen(n.when)].filter(Boolean).join(' · ')
  const body = (
    <>
      {n.kind !== 'cota' && n.fotos.length > 0 ? <PostThumb item={n.fotos[0]} brand={brands[n.brand]} size="sm" /> : brands[n.brand] ? <BrandLogo brand={brands[n.brand]} size={26} label />
        : <span aria-hidden="true" className={`grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full text-[14px] font-extrabold ${n.priority === 'urgente' ? 'bg-signal/10 text-[#C8102E]' : 'bg-navy/[0.07]'}`}>!</span>}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[13.5px] font-semibold leading-tight" title={n.title}>{n.title}</span>
        <span className={`mt-0.5 text-[12px] leading-tight text-navy/70 ${n.tarefa ? 'block break-words' : 'line-clamp-2'}`}>{sub}</span>
        {n.tarefa && act && <TaskButtons n={n} act={act} busy={busy} />}
        {n.kind === 'cota' && n.fotos.length + n.vagas > 0 && (
          <span data-semana-fotos className="mt-1.5 flex gap-1" aria-hidden="true">
            {n.fotos.map((f) => <PostThumb key={f.id} item={f} size="mini" />)}
            {Array.from({ length: Math.min(n.vagas, 4 - n.fotos.length) }, (_, i) => <span key={i} data-vaga className="grid h-9 w-7 place-items-center rounded-lg border border-dashed border-signal/50 text-[14px] font-semibold text-[#C8102E]">+</span>)}
          </span>
        )}
      </span>
      {n.kind === 'pedido' ? <span className="shrink-0 rounded-lg bg-navy px-2.5 py-1.5 text-[12px] font-semibold text-paper">Responder</span> : to && <Chevron />}
    </>
  )
  const cls = 'flex min-h-11 items-center gap-2.5 px-3 py-1.5'
  return (
    <li data-kind={n.kind} data-prio={n.priority} className="border-t border-navy/[0.07] first:border-0">
      {n.kind === 'pedido' && !fora ? <a href="#pedidos" onClick={(e) => goToRequest(e, n.key)} aria-label={`Responder: ${n.title}`} className={`${cls} active:bg-navy/5`}>{body}</a>
        : to ? <Link to={to} className={`${cls} active:bg-navy/5`}>{body}</Link> : <div className={cls}>{body}</div>}
    </li>
  )
}

/** 6.9.3.3 The system's own rows (Saúde, a task that stopped). A post that failed to go out is about a client, so it stays with the posts. */
export const isSystem = (n) => n.kind === 'saude' || (n.kind === 'travou' && !n.key.startsWith('publicar:'))

/** The "Sistema" half of Precisa de você: one list, worst first (the server's order). */
export function SystemRows({ needs, brands, reload }) {
  const [busy, setBusy] = useState(null)
  const [msg, setMsg] = useState('')
  const act = async (n, what) => {
    setBusy(n.key)
    setMsg('')
    try {
      await (what === 'retomar' ? api.adminRetomar(n.tarefa.id) : api.adminTarefaFeito(n.tarefa.id))
      await reload?.()
      setMsg(what === 'retomar' ? `"${n.title}" voltou para a fila do computador.` : `"${n.title}" feita ✓`)
    } catch (e) {
      setMsg(e.message || 'Não deu para salvar agora. Tente de novo.')
    } finally {
      setBusy(null)
    }
  }
  const said = msg && <p role="status" data-n="tarefa-msg" className="mt-2 text-[13px] font-semibold">{msg}</p>
  if (!needs.length) return msg ? <div className="px-4 sm:px-6">{said}</div> : null
  return (
    <div data-needs className="px-3 sm:px-6">
      {said}
      <ul aria-label="Sistema" className={`${card} mt-2 overflow-hidden lg:max-w-[calc((100%-1.5rem)/3*2)]`}>{needs.map((n) => <NeedRow key={n.key} n={n} brands={brands} act={act} busy={busy === n.key} />)}</ul>
    </div>
  )
}

/** Precisa de você: one short line each, grouped by priority (Urgente · Hoje · Pode esperar); side by side on the computer. */
export function NeedRows({ needs, brands }) {
  if (!needs.length) {
    return (
      <section className={`${card} mx-4 sm:mx-6 mt-3 px-4 py-5 text-center`}>
        <p className="text-[15px] font-semibold">Nada esperando você ✓</p>
        <p className="text-[13px] text-navy/70 mt-1">Nenhum cliente está esperando resposta e nenhum post está parado.</p>
        <Link to="/admin/revisao" className="mt-1 inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-2">Fazer a revisão da semana</Link>
      </section>
    )
  }
  return (
    <div data-needs className="mt-3 grid items-start gap-3 px-3 sm:px-6 lg:grid-cols-3">
      {PRIORITIES.map(([k, label, dot]) => {
        const rows = needs.filter((n) => n.priority === k)
        if (!rows.length) return null
        return (
          <section key={k} id={`prio-${k}`} aria-label={label} className={`${card} scroll-mt-20 overflow-hidden min-w-0`}>
            <h2 className="flex items-center gap-2 border-b border-navy/[0.07] px-3 py-2 text-[13px] font-extrabold">
              <span className={`h-2 w-2 rounded-full ${dot}`} aria-hidden="true" />{label}<span className="font-semibold text-navy/70 tabular-nums">{rows.length}</span>
            </h2>
            <ul>{rows.map((n) => <NeedRow key={n.key} n={n} brands={brands} />)}</ul>
          </section>
        )
      })}
    </div>
  )
}

// ── Quadro ───────────────────────────────────────────────────────────────────────────────────────────────────────────
function Card({ item, brand, onMenu, dragging, found }) {
  return (
    <li draggable onDragStart={(e) => { e.dataTransfer.setData('text/plain', item.id); dragging(item.id) }} onDragEnd={() => dragging(null)}
      data-card={item.id}
      className={`relative flex items-center gap-2 rounded-xl bg-white border border-navy/[0.07] shadow-[0_1px_2px_rgba(1,34,77,0.05)] pl-2.5 scroll-m-28 transition hover:border-navy/25 lg:cursor-grab ${found ? 'ring-2 ring-navy' : ''}`}>
      <BrandLogo brand={brand} size={26} label />
      <div className="min-w-0 flex-1 py-1.5">
        <Link to={`/admin/item/${item.id}`} draggable={false} className="line-clamp-2 text-[13.5px] font-semibold leading-tight after:absolute after:inset-0">{item.title}</Link>
        <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] leading-tight text-navy/70">
          <span className="tabular-nums whitespace-nowrap">{item.start ? shortWhen(item.start) : 'sem data'}</span>
          {item.platforms.length > 0 && <span className="whitespace-nowrap">· {item.platforms.map((x) => x.replace('IG ', '')).join(', ')}</span>}
          {item.approval && <span className="font-semibold text-navy whitespace-nowrap">· {item.approval}</span>}
          {item.paused && <span className="rounded-md bg-signal text-paper px-1.5 py-px font-bold whitespace-nowrap">Pausado</span>}
        </p>
      </div>
      <button type="button" onClick={() => onMenu(item)} aria-label={`Mudar status de ${item.title}`} title="Mudar status"
        className="relative z-10 h-11 w-10 shrink-0 grid place-items-center rounded-xl text-navy/60 hover:bg-navy/5 hover:text-navy active:bg-navy/10">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 4v16M7 20l-3-3M7 20l3-3M17 20V4M17 4l-3 3M17 4l3 3" /></svg>
      </button>
    </li>
  )
}

/** "Mudar status": the list of Notion statuses for one card (a sheet on the phone, a box on the computer). */
export function StatusMenu({ item, statuses, onPick, onClose, onPaused }) {
  if (!item) return null
  return (
    <div className="fixed inset-0 z-50 bg-navy/50 grid place-items-end lg:place-items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="menu-titulo" onClick={(e) => e.stopPropagation()}
        className="w-full lg:w-[360px] max-h-[85dvh] overflow-y-auto rounded-t-3xl lg:rounded-3xl bg-paper px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        <p id="menu-titulo" className="px-1 text-[12px] font-semibold text-navy/70">Mudar status</p>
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
        <button type="button" onClick={onClose} className="mt-2 w-full h-10 text-[12px] font-semibold text-navy/70">Fechar</button>
      </div>
    </div>
  )
}

export function ConfirmStatus({ change, busy, onYes, onNo }) {
  if (!change) return null
  return (
    <div className="fixed inset-0 z-50 bg-navy/50 grid place-items-end lg:place-items-center" role="dialog" aria-modal="true" aria-labelledby="mudar-titulo">
      <div className="w-full lg:w-[420px] rounded-t-3xl lg:rounded-3xl bg-paper px-4 sm:px-6 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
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
  const wanted = sp.get('post') // from the search or Hoje: show and mark this card
  const askedBrand = sp.get('marca')
  useEffect(() => { if (askedBrand) setBrand(askedBrand) }, [askedBrand])
  useEffect(() => {
    if (!wanted || !data) return undefined
    const c = data.columns.find((x) => x.items.some((i) => i.id === wanted))
    if (!c) { setNote('Este post não está mais no quadro.'); return undefined }
    setBrand('')
    setPhoneCol(c.status)
    const id = setTimeout(() => [...document.querySelectorAll(`[data-card="${wanted}"]`)].find((e) => e.offsetParent)?.scrollIntoView({ block: 'center', inline: 'center' }), 60)
    return () => clearTimeout(id)
  }, [wanted, data !== null]) // eslint-disable-line react-hooks/exhaustive-deps
  const only = sp.get('status')?.split(',') // from Hoje's pipeline: only these columns
  const visible = only ? cols.filter((c) => only.includes(c.status) && (only.length === 1 || c.items.length)) : cols.filter((c) => showEmpty || c.items.length)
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

  if (error) return <div className="pt-1"><h1 className={`${h1} px-4 sm:px-6 pt-5`}>Quadro</h1><Failed retry={retry} /></div>
  if (!data) return <Loading />
  const total = visible.reduce((n, c) => n + c.items.length, 0) + (only ? 0 : cols.filter((c) => !visible.includes(c)).reduce((n, c) => n + c.items.length, 0))

  return (
    <div className="pt-5">
      <div className="px-4 sm:px-6 flex items-baseline gap-3 flex-wrap">
        <h1 className={h1}>Quadro</h1>
        <span className="text-[13px] text-navy/70">{total} {total === 1 ? 'peça' : 'peças'}</span>
        {only && <Link to="/admin/quadro" className={`${pill} gap-1.5 bg-navy text-paper text-[12px]`}>Só {only.join(' e ')} <span aria-hidden="true">✕</span></Link>}
      </div>

      {data.brands.length > 1 && (
        <div className="mt-3 px-4 sm:px-6 flex gap-2 overflow-x-auto [scrollbar-width:none]" role="group" aria-label="Marca">
          {[{ key: '', name: 'Todas' }, ...data.brands].map((b) => (
            <button key={b.key} type="button" onClick={() => setBrand(b.key)} aria-pressed={brand === b.key}
              className={`${pill} shrink-0 gap-2 text-[13px] ${brand === b.key ? 'bg-navy text-paper' : 'border border-navy/15 text-navy'}`}>
              {b.color && <BrandLogo brand={b} size={20} />}{b.name}
            </button>
          ))}
        </div>
      )}

      {note && <p role="status" className="mx-4 sm:mx-6 mt-3 rounded-xl bg-navy text-paper px-4 py-3 text-[13px] font-semibold">{note}</p>}

      {/* phone: status chips + one column */}
      <div className="lg:hidden">
        <div className="mt-3 px-4 sm:px-6 flex gap-2 overflow-x-auto [scrollbar-width:none]" role="tablist" aria-label="Status">
          {visible.map((c) => (
            <button key={colLabel(c.status)} type="button" role="tab" aria-selected={current === c} onClick={() => setPhoneCol(c.status)}
              className={`${pill} shrink-0 gap-1.5 text-[13px] ${current === c ? 'bg-navy text-paper' : 'border border-navy/15'} ${PROBLEM.has(c.status) && current !== c ? 'text-signal' : ''}`}>
              {colLabel(c.status)} <span className="tabular-nums opacity-70">{c.items.length}</span>
            </button>
          ))}
        </div>
        {current && (
          <ul className="px-4 sm:px-6 mt-3 flex flex-col gap-1.5">
            {current.items.length ? current.items.map((i) => (
              <Card key={i.id} item={i} brand={brands[i.brand]} onMenu={setMenu} dragging={() => {}} found={i.id === wanted} />
            )) : <li className="text-[13px] text-navy/70 py-4">Nada aqui.</li>}
          </ul>
        )}
      </div>

      {/* desktop: every column side by side, drag a card to another column */}
      <div className="hidden lg:flex gap-3 overflow-x-auto px-4 sm:px-6 mt-4 pb-4 items-start">
        {visible.map((c) => (
          <section key={colLabel(c.status)} aria-label={colLabel(c.status)}
            onDragOver={(e) => { if (dragId && c.status) { e.preventDefault(); setOver(c.status) } }}
            onDragLeave={() => setOver(undefined)}
            onDrop={(e) => { e.preventDefault(); setOver(undefined); const it = find(e.dataTransfer.getData('text/plain')); if (it && c.status) pick(it, c.status) }}
            className={`w-72 shrink-0 rounded-2xl p-2.5 transition ${over === c.status ? 'bg-navy/10 ring-2 ring-navy' : 'bg-navy/[0.05]'}`}>
            <h2 className={`px-1 pb-2 flex items-center gap-2 text-[14px] font-bold whitespace-nowrap ${PROBLEM.has(c.status) ? 'text-signal' : 'text-navy'}`}>
              {colLabel(c.status)} <span className="rounded-full bg-white px-2 text-[12px] font-bold tabular-nums text-navy/70">{c.items.length}</span>
            </h2>
            <ul className="flex flex-col gap-1.5 min-h-12">
              {c.items.map((i) => <Card key={i.id} item={i} brand={brands[i.brand]} onMenu={setMenu} dragging={setDragId} found={i.id === wanted} />)}
            </ul>
          </section>
        ))}
      </div>

      {!only && (hidden > 0 || showEmpty) && (
        <div className="px-4 sm:px-6 mt-2">
          <button type="button" onClick={() => setShowEmpty((s) => !s)} className="h-11 text-[13px] font-semibold text-navy/70 underline underline-offset-4">
            {showEmpty ? 'Esconder colunas vazias' : `Mostrar colunas vazias (${hidden})`}
          </button>
        </div>
      )}
      <p className="px-4 sm:px-6 mt-1 text-[12px] text-navy/70">Publicados: só os dos últimos 30 dias. Toda mudança pede confirmação e vai direto para o Notion.</p>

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
/** 6.5 a brand's weekly target (posts per week; 0 = sem meta): Precisa de você warns when a week is short or over. */
export function BrandMeta({ brand, active, onSaved = null, to = null }) {
  const [n, setN] = useState(brand.perWeek)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const change = async (next) => {
    if (next < 0 || next > 21) return
    const prev = n
    setN(next)
    setBusy(true)
    setFailed(false)
    try { await api.adminMeta(brand.key, next); onSaved?.() } catch { setN(prev); setFailed(true) } finally { setBusy(false) }
  }
  const Nome = to ? Link : 'span' // on Clientes: the way to the client's page (6.9.2.11)
  const step = 'h-11 w-11 rounded-full border border-navy/15 text-[18px] leading-none font-semibold disabled:opacity-30'
  return (
    <li className="py-2 flex items-center gap-3" data-brand={brand.key}>
      <BrandLogo brand={brand} size={32} />
      <Nome {...(to ? { to, className: 'flex-1 min-w-0 min-h-11 flex flex-col justify-center' } : { className: 'flex-1 min-w-0' })}>
        <span className={`block text-[14px] font-semibold truncate ${to ? 'underline underline-offset-2' : ''}`}>{brand.name}</span>
        <span className={`block text-[12px] ${failed ? 'text-signal font-semibold' : 'text-navy/70'}`}>{failed ? 'Não salvou. Tente de novo.' : n === 0 ? 'Posts por semana · sem meta' : 'Posts por semana'}</span>
      </Nome>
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

/** 6.9.5.5 may this client see the brand's Instagram numbers? Only for connected brands; off until Bruno switches it on. */
export function BrandNumeros({ brand }) {
  const [on, setOn] = useState(brand.numeros)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const change = async (next) => {
    setOn(next)
    setBusy(true)
    setFailed(false)
    try { await api.adminNumeros(brand.key, next) } catch { setOn(!next); setFailed(true) } finally { setBusy(false) }
  }
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 pl-11 text-[13px]">
      <input type="checkbox" checked={on} disabled={busy} onChange={(e) => change(e.target.checked)} aria-label={`Mostrar os números do Instagram de ${brand.name} ao cliente`} className="h-5 w-5 shrink-0 accent-[#01224D]" />
      {failed ? <span className="font-semibold text-signal">Não salvou. Tente de novo.</span> : 'O cliente vê os números do Instagram'}
    </label>
  )
}

export function Clientes() {
  const { data, error, retry } = useLoad(api.adminClients)
  if (error) return <div><h1 className={`${h1} px-4 sm:px-6 pt-5`}>Clientes</h1><Failed retry={retry} /></div>
  if (!data) return <Loading />
  return (
    <div className="px-4 sm:px-6 pt-5 lg:pt-7 max-w-[1280px]">
      <h1 className={h1}>Clientes</h1>
      <ul className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2 items-start">
        {data.clients.map((c) => (
          <li key={c.id} className="rounded-2xl bg-white border border-navy/[0.07] shadow-[0_1px_2px_rgba(1,34,77,0.05)] px-4 py-4">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[16px] font-bold truncate">{c.name}</p>
                {!c.active && <p className="text-[12px] font-semibold text-signal mt-0.5">Acesso desativado</p>}
              </div>
              {c.active
                ? <Link to={`/admin/ver/${c.id}`} className={`${pill} bg-navy text-paper`}>Ver como cliente</Link>
                : <span className={`${pill} border border-navy/15 text-navy/70`}>Ver como cliente</span>}
            </div>
            <ul className="mt-3 flex flex-col divide-y divide-navy/5" aria-label={`Marcas de ${c.name}`}>
              {c.brands.map((b) => <Fragment key={b.key}><BrandMeta brand={b} active={c.active} to={c.active ? `/admin/clientes/${b.key}` : null} />{c.active && b.conectada && <li className="!border-0"><BrandNumeros brand={b} /></li>}</Fragment>)}
            </ul>
            {STORIES_ON && <Pessoas conta={c.id} />}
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
      <div className="px-4 sm:px-6 pt-5">
        <p className="text-[15px] font-semibold">{c ? 'O acesso deste cliente está desativado.' : 'Cliente não encontrado.'}</p>
        <Link to="/admin/clientes" className="mt-3 inline-block text-[13px] font-semibold underline">Voltar para Clientes</Link>
      </div>
    )
  }
  return (
    <div className="flex flex-col">
      <div className="bg-signal text-paper px-4 sm:px-6 py-2.5 flex items-center gap-3 lg:sticky lg:top-0 z-10">
        <p className="flex-1 min-w-0 text-[13px] leading-snug">Você está vendo como <span className="font-bold">{c.name}</span> · só leitura</p>
        <Link to="/admin/clientes" className="text-[12px] font-semibold whitespace-nowrap">Voltar</Link>
      </div>
      <div className="lg:py-6 lg:flex lg:justify-center">
        <iframe title={`Painel de ${c.name} (só leitura)`} src={`${import.meta.env.BASE_URL}semana?ver=${c.id}`} allowFullScreen
          className="block w-full h-[calc(100dvh-10.5rem)] lg:w-[400px] lg:h-[calc(100dvh-6rem)] lg:rounded-[2rem] lg:border-[6px] lg:border-navy bg-paper" />
      </div>
    </div>
  )
}

export { default as Calendario } from './AdminCalendario' // 6.5
export { default as Planejamento } from './AdminPlanejamento'
export { default as Ideias } from './AdminIdeias'
export { default as Desempenho } from './AdminDesempenho' // 6.9
