// 6.10 Revisão semanal: one brand at a time through one week (it opens on the next one).
//   For each brand: last week's result, what clashes, the week's posts with what is still missing, drafts and recordings.
//   Buttons: aprovar · remarcar · criar tarefa · revisada → next brand. The order of the brands is Bruno's (↑ ↓, kept in the panel).
import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import { addDays, weekRange } from '../lib/dates'
import { full } from '../lib/metrics'
import BrandLogo from '../components/BrandLogo'
import EditarPost from '../components/EditarPost'
import { StatusPill, card } from '../components/HojeExtras'
import { CLIENTE } from '../components/PerguntarCliente'
import { ConfirmStatus } from './AdminPages'
import NovaTarefa from '../components/NovaTarefa'

const btn = 'inline-flex items-center justify-center rounded-xl h-11 px-4 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const small = 'inline-flex min-h-11 items-center text-[13px] font-semibold text-navy/70 underline underline-offset-2'
const h2 = 'text-[14px] font-bold'
const RED = 'text-[#C8102E]'
const FORMATO = { reel: 'Reel', meme: 'Meme', feed: 'Feed' }

function Peca({ p, onApprove, onMove, onTask }) {
  const waits = p.status === 'Para aprovar' && p.approval !== 'Aprovado'
  const out = ['Publicado', 'Medido'].includes(p.status)
  return (
    <li data-peca={p.id} className="border-t border-navy/[0.07] py-2 first:border-0">
      <Link to={`/admin/item/${p.id}`} className="flex min-h-11 items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="block text-[14px] font-semibold leading-snug">{p.title}</span>
          <span className="block text-[12px] text-navy/70">{shortWhen(p.start)}{p.platforms.length > 0 && ` · ${p.platforms.map((x) => x.replace('IG ', '')).join(', ')}`}</span>
        </span>
        <StatusPill item={p} />
      </Link>
      <p data-falta className={`text-[12px] font-semibold ${p.falta.length ? RED : 'text-[#0B6B48]'}`}>{p.falta.length ? `Falta: ${p.falta.join(', ')}` : out ? 'No ar ✓' : 'Pronto ✓'}</p>
      {!out && (
        <div className="flex flex-wrap gap-x-4">
          {waits && <button type="button" onClick={() => onApprove(p)} aria-label={`Aprovar ${p.title}`} className={small}>Aprovar</button>}
          <button type="button" onClick={() => onMove(p)} aria-label={`Remarcar ${p.title}`} className={small}>Remarcar</button>
          <button type="button" onClick={() => onTask(p)} aria-label={`Criar tarefa para ${p.title}`} className={small}>Criar tarefa</button>
        </div>
      )}
    </li>
  )
}

function Resultado({ r }) {
  if (!r) return null
  return (
    <section aria-label="Semana passada" className={`${card} px-4 py-3`}>
      <h2 className={h2}>Semana passada <span className="text-[12px] font-medium text-navy/70">{weekRange(r.de, r.ate)}</span></h2>
      {r.posts === 0 ? <p className="mt-1 text-[13px] text-navy/70">Nada foi publicado.</p> : (<>
        <p className="mt-1 text-[13px]">{r.posts} {r.posts === 1 ? 'post' : 'posts'}{r.views !== null && <> · <strong>{full(r.views)}</strong> views</>}{r.interacoes !== null && <> · {full(r.interacoes)} interações</>}</p>
        {r.melhor && <p className="mt-1 text-[13px] leading-snug">Melhor: {r.melhor.link ? <a href={r.melhor.link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">{r.melhor.title}</a> : <span className="font-semibold">{r.melhor.title}</span>}, {full(r.melhor.views)} views</p>}
      </>)}
    </section>
  )
}

function Ordem({ marcas, onSave }) {
  const [busy, setBusy] = useState(false)
  const move = async (n, by) => {
    const keys = marcas.map((m) => m.key)
    ;[keys[n], keys[n + by]] = [keys[n + by], keys[n]]
    setBusy(true)
    try { await onSave(keys) } finally { setBusy(false) }
  }
  const arrow = 'grid h-11 w-11 place-items-center rounded-full text-[16px] disabled:opacity-30'
  return (
    <details className="mt-6 max-w-lg">
      <summary className={`${small} cursor-pointer list-none`}>Mudar a ordem das marcas</summary>
      <ol className={`${card} mt-1 divide-y divide-navy/[0.07] px-3`} aria-label="Ordem das marcas">
        {marcas.map((m, n) => (
          <li key={m.key} data-ordem={m.key} className="flex items-center gap-2 py-1 text-[13px] font-semibold">
            <BrandLogo brand={m} size={24} /><span className="min-w-0 flex-1 truncate">{m.name}</span>
            <button type="button" disabled={busy || n === 0} onClick={() => move(n, -1)} aria-label={`Subir ${m.name}`} className={arrow}>↑</button>
            <button type="button" disabled={busy || n === marcas.length - 1} onClick={() => move(n, 1)} aria-label={`Descer ${m.name}`} className={arrow}>↓</button>
          </li>
        ))}
      </ol>
    </details>
  )
}

export default function Revisao() {
  const ctx = useOutletContext() ?? {}
  const [q, setQ] = useSearchParams()
  const semana = /^\d{4}-\d{2}-\d{2}$/.test(q.get('semana') ?? '') ? q.get('semana') : null
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [msg, setMsg] = useState(null) // { text, bad }
  const [busy, setBusy] = useState(false)
  const [approve, setApprove] = useState(null)
  const [moving, setMoving] = useState(null)
  const [task, setTask] = useState(null)
  const load = useCallback(() => api.adminRevisao(semana).then((d) => { setData(d); setError(null) }, setError), [semana])
  useEffect(() => { load() }, [load])
  const go = (patch) => { setMsg(null); setQ((cur) => { const n = new URLSearchParams(cur); for (const [k, v] of Object.entries(patch)) n.set(k, v); return n }, { replace: true }) }
  const closeMove = useCallback(() => setMoving(null), [])

  const wrap = 'px-4 pb-8 pt-4 sm:px-6 max-w-[1100px]'
  const title = <h1 className="text-[22px] font-extrabold leading-tight tracking-tight">Revisão semanal</h1>
  if (error && !data) return <div className={wrap}>{title}<p className="mt-4 rounded-xl bg-signal/10 px-4 py-3 text-[13px]">Não foi possível carregar agora. <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button></p></div>
  if (!data) return <div className={wrap}>{title}<div aria-label="Carregando" className="mt-4 h-64 animate-pulse rounded-2xl bg-navy/[0.05]" /></div>
  if (!data.marcas.length) return <div className={wrap}>{title}<p className="mt-4 text-[13px] text-navy/70">Nenhuma marca ativa.</p></div>

  const m = data.marcas.find((x) => x.key === q.get('marca')) ?? data.marcas.find((x) => !x.feita) ?? data.marcas[0]
  const at = data.marcas.indexOf(m)
  const next = [...data.marcas.slice(at + 1), ...data.marcas.slice(0, at)].find((x) => !x.feita)
  const done = data.marcas.filter((x) => x.feita).length
  const total = m.pecas.length + m.rascunhos.length
  const stale = semana && data.semana !== semana
  const arrow = 'grid h-11 w-11 place-items-center rounded-full text-[22px] leading-none text-navy/70'

  const finish = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await api.adminRevisaoFeita(m.key, data.semana, !m.feita)
      await load()
      if (!m.feita && next) { go({ marca: next.key }); window.scrollTo(0, 0) }
      else if (!m.feita) { go({ marca: m.key }); setMsg({ text: 'Semana revisada em todas as marcas ✓' }) }
      else go({ marca: m.key })
    } catch (x) { setMsg({ text: x.message, bad: true }) } finally { setBusy(false) }
  }
  const yes = async () => {
    setBusy(true)
    try { const r = await api.adminStatus(approve.item.id, approve.to); setMsg({ text: r.message }); await load(); ctx.reloadHoje?.() } catch (x) { setMsg({ text: x.message, bad: true }) } finally { setBusy(false); setApprove(null) }
  }
  const order = async (keys) => { try { await api.adminRevisaoOrdem(keys); await load() } catch (x) { setMsg({ text: x.message, bad: true }) } }
  const moved = async (text) => { setMoving(null); setMsg({ text }); await load(); ctx.reloadHoje?.() }

  return (
    <div className={wrap}>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        {title}
        <div className="-mx-2 flex items-center">
          <button type="button" aria-label="Semana anterior" onClick={() => go({ semana: addDays(data.semana, -7) })} className={arrow}>‹</button>
          <span data-semana={data.semana} aria-live="polite" className="text-center text-[13px] font-bold">{weekRange(data.semana, addDays(data.semana, 6))}</span>
          <button type="button" aria-label="Próxima semana" onClick={() => go({ semana: addDays(data.semana, 7) })} className={arrow}>›</button>
        </div>
      </div>
      <p data-n="feitas" className="text-[12px] text-navy/70">{done} de {data.marcas.length} marcas revisadas</p>
      <div role="group" aria-label="Marca" className="-mx-4 mt-2 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
        {data.marcas.map((b) => (
          <button key={b.key} type="button" data-marca={b.key} aria-pressed={b === m} onClick={() => go({ marca: b.key })}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border pl-2 pr-3 text-[13px] font-semibold ${b === m ? 'border-navy bg-navy text-paper' : 'border-navy/15 bg-white'}`}>
            <BrandLogo brand={b} size={22} />{b.name}{b.feita && <span aria-label="revisada">✓</span>}
          </button>
        ))}
      </div>
      {msg && <p role={msg.bad ? 'alert' : 'status'} className={`mt-2 rounded-xl px-4 py-2.5 text-[13px] ${msg.bad ? 'bg-signal/10' : 'bg-[#17A673]/[0.14]'}`}>{msg.text}</p>}

      <div className={`mt-3 grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_340px] ${stale ? 'pointer-events-none opacity-50' : ''}`}>
        <section aria-label="Peças da semana" className={`${card} order-2 px-4 py-3 lg:order-1`}>
          <h2 className={h2}>Peças da semana <span className="text-[12px] font-medium text-navy/70">{m.pecas.length}{m.meta > 0 && ` · meta ${m.meta}`}</span></h2>
          {m.pecas.length > 0 && <ul className="mt-1">{m.pecas.map((p) => <Peca key={p.id} p={p} onApprove={(x) => setApprove({ item: x, to: 'Aprovado' })} onMove={setMoving} onTask={(x) => setTask({ title: x.title, brand: m.key, post: x.id })} />)}</ul>}
          {m.rascunhos.length > 0 && (
            <ul className="mt-1 border-t border-navy/[0.07] pt-1" aria-label="Rascunhos">
              {m.rascunhos.map((r) => (
                <li key={r.id}><Link to={`/admin/planejamento?marca=${m.key}&mes=${data.semana.slice(0, 7)}`} className="flex min-h-11 items-center gap-2 text-[13px]">
                  <span className="min-w-0 flex-1"><span className="font-semibold">{r.ideia}</span> <span className="text-navy/70">{FORMATO[r.formato]}{r.material === false && ', falta material'}</span></span>
                  <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[12px] font-semibold ${r.cliente ? CLIENTE[r.cliente][1] : 'border border-dashed border-navy/35 text-navy/70'}`}>{r.cliente ? CLIENTE[r.cliente][0] : 'Rascunho'}</span>
                </Link></li>
              ))}
            </ul>
          )}
          {!total && <p className="mt-1 text-[13px] text-navy/70">Nada marcado para esta semana.</p>}
          <Link to={`/admin/planejamento?marca=${m.key}&mes=${data.semana.slice(0, 7)}`} className={small}>{total ? 'Abrir no Planejamento' : 'Planejar esta semana'}</Link>
        </section>
        <div className="order-1 flex flex-col gap-3 lg:order-2">
          {m.conflitos.length > 0 && (
            <section aria-label="Conflitos" className="rounded-2xl bg-signal/10 px-4 py-3">
              <h2 className={h2}>Para resolver</h2>
              <ul className="mt-1 flex flex-col gap-1.5">{m.conflitos.map((c, n) => <li key={n} className="text-[13px] leading-snug"><span className="font-semibold">{c.title}</span>. {c.detail}</li>)}</ul>
            </section>
          )}
          <Resultado r={m.resultados} />
          {m.gravacoes.length > 0 && (
            <section aria-label="Gravações" className={`${card} px-4 py-2`}>
              <h2 className={h2}>Gravações da semana</h2>
              <ul>{m.gravacoes.map((g) => <li key={g.id}><Link to={`/admin/item/${g.id}`} className="flex min-h-11 items-center gap-2 text-[13px]"><span className="min-w-0 flex-1 font-semibold">{g.title}</span><span className="shrink-0 text-navy/70">{shortWhen(g.start)}</span></Link></li>)}</ul>
            </section>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={finish} className={`${btn} w-full sm:w-auto ${m.feita ? 'border border-navy/20 bg-white' : 'bg-navy text-paper'}`}>{m.feita ? 'Desmarcar revisão' : next ? `Revisada, ir para ${next.name}` : 'Marcar como revisada'}</button>
        <button type="button" onClick={() => setTask({ title: '', brand: m.key, post: null })} className={`${btn} w-full border border-navy/20 bg-white sm:w-auto`}>Criar tarefa</button>
      </div>
      <Ordem marcas={data.marcas} onSave={order} />

      <ConfirmStatus change={approve} busy={busy} onYes={yes} onNo={() => setApprove(null)} />
      {moving && <EditarPost only p={moving} onClose={closeMove} onDone={(r) => moved(r.message)} onStale={moved} />}
      {task && <NovaTarefa brands={data.marcas} start={task} onClose={() => setTask(null)} onCreated={(t) => { setTask(null); setMsg({ text: `Tarefa criada: ${t.title}` }); ctx.reloadHoje?.() }} />}
    </div>
  )
}
