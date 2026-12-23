// 6.5 Datas do ano: the yearly review, phone first, as slides (Bruno 2026-12-22: "its a phone website. Slides").
//   One date per screen: swipe (or ‹ ›, or the arrow keys) to move; Pular / Manter + the brands it matters to. Each answer
//   is saved at once (admin.php action "data", the panel's own store) and the next unanswered date slides in.
//   The last slide is the summary, with "Salvar no Notion": only Bruno's press sends the kept dates to "Datas especiais".
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api'

const pill = 'inline-flex items-center justify-center rounded-full h-11 px-5 text-[12px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap active:scale-[0.98] transition disabled:opacity-40'
const fmt = (d, o) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'UTC', ...o }).format(new Date(`${d}T12:00:00Z`))
const weekday = (d) => fmt(d, { weekday: 'long' })
const dayMonth = (d) => fmt(d, { day: 'numeric', month: 'long' })
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
const shortDay = (d) => `${Number(d.slice(8, 10))} ${MES[Number(d.slice(5, 7)) - 1]}`

/** The brands a slide starts with: its answer, else every brand on a holiday (it matters to all), else none. */
const startBrands = (d, all) => (d.decision ? d.brands : d.type === 'feriado' ? all : [])

function Slide({ d, brands, onAnswer, busy, active }) {
  const all = brands.map((b) => b.key)
  const [sel, setSel] = useState(() => startBrands(d, all))
  useEffect(() => { setSel(startBrands(d, all)) }, [d.decision, d.brands.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  const toggle = (k) => setSel((s) => (s.includes(k) ? s.filter((x) => x !== k) : [...s, k]))
  const allOn = sel.length === all.length
  return (
    <article aria-label={d.name} aria-hidden={!active} data-slide={d.id}
      className="w-full shrink-0 snap-center px-5 flex flex-col min-h-0">
      <div className={`flex-1 min-h-0 rounded-3xl border flex flex-col ${d.decision === 'manter' ? 'border-navy/30' : 'border-navy/12'}`}>
        <div className={`flex-1 min-h-0 overflow-y-auto px-5 pt-5 [@media(max-height:700px)]:pt-3 pb-3 ${d.decision === 'pular' ? 'opacity-55' : ''}`}>
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] ${d.type === 'feriado' ? 'bg-navy text-paper' : 'border border-signal text-signal'}`}>
              {d.type === 'feriado' ? 'Feriado' : 'Data comemorativa'}
            </span>
            {d.check && <span className="inline-flex items-center rounded-full bg-signal/10 text-signal px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em]">Conferir a data</span>}
          </div>
          <p className="mt-4 [@media(max-height:700px)]:mt-2 text-[13px] font-semibold text-navy/55 first-letter:uppercase">{weekday(d.date)}</p>
          <p className="text-[32px] min-[380px]:text-[38px] leading-none font-extrabold tracking-tight tabular-nums">{dayMonth(d.date)}</p>
          <h2 className="mt-2.5 text-[20px] min-[380px]:text-[22px] leading-tight font-bold">{d.name}</h2>
          {d.idea && <p className="mt-3 rounded-2xl bg-navy/5 px-4 py-2.5 text-[13.5px] leading-snug text-navy/80"><span className="font-semibold">Ideia: </span>{d.idea}</p>}
        </div>

        <div className="shrink-0 px-4 pb-4 pt-3 border-t border-navy/8">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-navy/50">Para quais marcas?</p>
          <div className="mt-2 flex gap-1.5 flex-wrap">
            <button type="button" aria-pressed={allOn} onClick={() => setSel(allOn ? [] : all)} tabIndex={active ? 0 : -1}
              className={`inline-flex items-center h-8 rounded-full px-3 text-[12.5px] font-semibold border transition ${allOn ? 'bg-navy text-paper border-navy' : 'border-navy/20 text-navy'}`}>
              Todas
            </button>
            {brands.map((b) => {
              const on = sel.includes(b.key)
              return (
                <button key={b.key} type="button" aria-pressed={on} onClick={() => toggle(b.key)} tabIndex={active ? 0 : -1}
                  className={`inline-flex items-center gap-1.5 h-8 rounded-full px-3 text-[12.5px] font-semibold border transition whitespace-nowrap ${on ? 'bg-navy text-paper border-navy' : 'border-navy/20 text-navy'}`}>
                  <span className="h-2.5 w-2.5 rounded-full ring-1 ring-paper/60" style={{ background: b.color }} aria-hidden="true" />{b.name}
                </button>
              )
            })}
          </div>
          {(d.decision || !sel.length) && (
            <p className={`mt-2 text-[12px] font-semibold ${d.decision === 'manter' ? 'text-navy' : 'text-navy/55'}`} aria-live="polite">
              {d.decision === 'manter' ? `✓ Mantida para ${d.brands.length} ${d.brands.length === 1 ? 'marca' : 'marcas'}`
                : d.decision === 'pular' ? 'Pulada' : 'Escolha uma marca para manter.'}
            </p>
          )}
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button type="button" disabled={busy} tabIndex={active ? 0 : -1} onClick={() => onAnswer(d, 'pular', [])}
              className={`${pill} border ${d.decision === 'pular' ? 'border-navy bg-navy/5' : 'border-navy/20'} text-navy`}>Pular</button>
            <button type="button" disabled={busy || !sel.length} tabIndex={active ? 0 : -1} onClick={() => onAnswer(d, 'manter', sel)}
              className={`${pill} bg-signal text-paper`}>{d.decision === 'manter' ? 'Salvar' : 'Manter'}</button>
          </div>
        </div>
      </div>
    </article>
  )
}

function Resumo({ data, active, goTo, onSaved }) {
  const kept = data.dates.filter((d) => d.decision === 'manter')
  const skipped = data.dates.filter((d) => d.decision === 'pular').length
  const pending = data.dates.length - kept.length - skipped
  const firstPending = data.dates.findIndex((d) => d.decision === null)
  const byKey = Object.fromEntries(data.brands.map((b) => [b.key, b]))
  return (
    <article aria-label="Resumo" aria-hidden={!active} data-slide="resumo" className="w-full shrink-0 snap-center px-5 flex flex-col min-h-0">
      <div className="flex-1 rounded-3xl bg-navy text-paper px-5 py-5 flex flex-col min-h-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-paper/60">Resumo · {data.year}</p>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {[['Mantidas', kept.length], ['Puladas', skipped], ['Faltam', pending]].map(([l, n]) => (
            <div key={l} className="rounded-2xl bg-paper/10 py-3">
              <p className="text-[28px] font-extrabold leading-none tabular-nums" data-n={l}>{n}</p>
              <p className="text-[11px] font-semibold mt-1 text-paper/70">{l}</p>
            </div>
          ))}
        </div>
        {pending > 0 && (
          <button type="button" tabIndex={active ? 0 : -1} onClick={() => goTo(firstPending)}
            className={`${pill} mt-3 bg-signal text-paper`}>Próxima sem resposta</button>
        )}
        <ul className="mt-4 flex-1 overflow-y-auto -mx-1 px-1 flex flex-col divide-y divide-paper/10" aria-label="Datas mantidas">
          {kept.map((d) => (
            <li key={d.id} className="py-2 flex items-center gap-3">
              <span className="w-12 shrink-0 text-[12px] font-bold tabular-nums whitespace-nowrap text-paper/70">{shortDay(d.date)}</span>
              <span className="flex-1 min-w-0 text-[14px] font-semibold truncate">{d.name}</span>
              <span className="flex -space-x-1 shrink-0" aria-label={d.brands.map((k) => byKey[k]?.name).join(', ')}>
                {d.brands.map((k) => <span key={k} className="h-3 w-3 rounded-full ring-2 ring-navy" style={{ background: byKey[k]?.color }} />)}
              </span>
            </li>
          ))}
          {!kept.length && <li className="py-3 text-[13px] text-paper/60">Nenhuma data mantida ainda.</li>}
        </ul>
        <SaveNotion data={data} active={active} onSaved={onSaved} />
      </div>
    </article>
  )
}

/** "Salvar no Notion": the kept dates → Notion "Datas especiais" (again = update; a date skipped later = removed there). */
function SaveNotion({ data, active, onSaved }) {
  const [state, setState] = useState(null) // null | 'saving' | {result counts} | 'erro'
  const n = data.toSave ?? 0
  const save = async () => {
    setState('saving')
    try {
      const r = await api.adminDatasSalvar()
      setState(r)
      onSaved(r.toSave)
    } catch {
      setState('erro')
    }
  }
  const r = state && typeof state === 'object' ? state : null
  const parts = r ? [[r.criadas, 'nova', 'novas'], [r.atualizadas, 'atualizada', 'atualizadas'], [r.removidas, 'removida', 'removidas']]
    .filter(([c]) => c > 0).map(([c, a, b]) => `${c} ${c === 1 ? a : b}`) : []
  return (
    <div className="mt-3" data-save="notion">
      {n > 0 ? (
        <button type="button" tabIndex={active ? 0 : -1} disabled={state === 'saving'} onClick={save}
          className={`${pill} w-full bg-paper text-navy`}>
          {state === 'saving' ? 'Salvando…' : `Salvar ${n} ${n === 1 ? 'mudança' : 'mudanças'} no Notion`}
        </button>
      ) : (
        <p className="text-[13px] font-semibold text-paper/80" data-n="saved">
          {data.dates.some((d) => d.decision === 'manter') ? 'Tudo salvo no Notion ✓' : 'Mantenha uma data para salvar no Notion.'}
        </p>
      )}
      <p className="mt-2 text-[12px] text-paper/60 leading-snug" aria-live="polite" data-n="save-result">
        {state === 'erro' ? 'Não deu para falar com o Notion. Tente de novo.'
          : r ? `Notion: ${parts.join(' · ') || 'nada mudou'}${r.falhas ? ` · ${r.falhas} com erro, toque de novo` : ''}.`
          : 'Vai para o Notion, em "Datas especiais". Se mudar de ideia depois, salve de novo.'}
      </p>
    </div>
  )
}

export default function Datas() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [idx, setIdx] = useState(0)
  const [msg, setMsg] = useState('')
  const track = useRef(null)
  const started = useRef(false)

  const load = useCallback(() => {
    setError(false)
    api.adminDatas().then(setData, () => setError(true))
  }, [])
  useEffect(load, [load])

  const total = data ? data.dates.length + 1 : 0 // + the summary
  const goTo = useCallback((i) => {
    const el = track.current
    if (!el) return
    const n = Math.max(0, Math.min(i, el.children.length - 1))
    const from = Math.round(el.scrollLeft / el.clientWidth)
    el.scrollTo({ left: n * el.clientWidth, behavior: Math.abs(n - from) > 2 ? 'auto' : 'smooth' }) // a long jump: at once
  }, [])

  // start at the first date without an answer (or the summary when all are answered)
  useEffect(() => {
    if (!data || started.current || !track.current) return
    started.current = true
    const first = data.dates.findIndex((d) => d.decision === null)
    const n = first === -1 ? data.dates.length : first
    track.current.scrollTo({ left: n * track.current.clientWidth })
    setIdx(n)
  }, [data])

  const onScroll = () => {
    const el = track.current
    if (el) setIdx(Math.round(el.scrollLeft / el.clientWidth))
  }

  useEffect(() => {
    const k = (e) => {
      if (e.target.closest?.('input, textarea')) return
      if (e.key === 'ArrowRight') goTo(idx + 1)
      if (e.key === 'ArrowLeft') goTo(idx - 1)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [idx, goTo])

  const onAnswer = async (d, decision, brands) => {
    setBusy(true)
    setMsg('')
    try {
      const r = await api.adminData(d.id, decision, brands)
      setData((cur) => ({ ...cur, done: r.done, toSave: r.toSave, dates: cur.dates.map((x) => (x.id === d.id ? r.item : x)) }))
      // next date without an answer after this one (else the summary)
      const after = data.dates.findIndex((x, i) => i > idx && x.decision === null && x.id !== d.id)
      setTimeout(() => goTo(after === -1 ? data.dates.length : after), 180)
    } catch {
      setMsg('Não foi possível salvar agora. Tente de novo.')
    } finally {
      setBusy(false)
    }
  }

  const done = data?.dates.filter((d) => d.decision !== null).length ?? 0
  const head = (
    <div className="px-5 pt-4 [@media(max-height:700px)]:pt-3 flex items-center gap-2">
      <Link to="/admin/calendario" aria-label="Voltar ao Calendário" className="-ml-2 h-9 w-9 shrink-0 rounded-full inline-flex items-center justify-center text-[22px] leading-none text-navy/60">‹</Link>
      <h1 className="text-[22px] [@media(max-height:700px)]:text-[19px] font-extrabold tracking-tight truncate">Datas do ano{data ? ` · ${data.year}` : ''}</h1>
    </div>
  )
  if (error) {
    return <div>{head}<div className="mx-5 mt-5 rounded-xl bg-signal/10 px-4 py-3 text-[13px]">Não foi possível carregar agora. <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button></div></div>
  }
  if (!data) return <div>{head}<p className="px-5 pt-6 text-[13px] text-navy/50">Carregando…</p></div>

  const onSummary = idx >= data.dates.length
  return (
    <div className="flex flex-col h-[calc(100dvh-4rem-5rem-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-4.5rem)] max-w-xl">
      {head}
      <div className="px-5 mt-2">
        <div className="flex items-center justify-between text-[12px] font-semibold text-navy/60">
          <span aria-live="polite"><span data-n="done" className="tabular-nums">{done}</span> de {data.dates.length} respondidas</span>
          <span className="tabular-nums">{onSummary ? 'Resumo' : `${idx + 1} / ${data.dates.length}`}</span>
        </div>
        <div className="mt-1.5 h-1.5 rounded-full bg-navy/10 overflow-hidden" aria-hidden="true">
          <div className="h-full bg-signal transition-[width] duration-300" style={{ width: `${(done / data.dates.length) * 100}%` }} />
        </div>
      </div>
      {msg && <p role="alert" className="mx-5 mt-2 rounded-xl bg-signal/10 px-4 py-2 text-[13px]">{msg}</p>}

      <div ref={track} onScroll={onScroll} aria-label="Datas" aria-roledescription="carrossel"
        className="mt-3 flex-1 min-h-0 flex overflow-x-auto snap-x snap-mandatory overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {data.dates.map((d, i) => (
          <Slide key={d.id} d={d} brands={data.brands} onAnswer={onAnswer} busy={busy} active={i === idx} />
        ))}
        <Resumo data={data} active={onSummary} goTo={goTo} onSaved={(toSave) => setData((cur) => ({ ...cur, toSave }))} />
      </div>

      <div className="px-5 py-2 flex items-center justify-between gap-3 [@media(max-height:700px)]:hidden">
        <button type="button" onClick={() => goTo(idx - 1)} disabled={idx === 0} aria-label="Data anterior"
          className="h-11 w-11 rounded-full border border-navy/15 text-[20px] leading-none disabled:opacity-30">‹</button>
        <p className="text-[12px] text-navy/50 text-center"><span className="lg:hidden">Arraste para o lado</span><span className="hidden lg:inline">← → para passar</span></p>
        <button type="button" onClick={() => goTo(idx + 1)} disabled={idx >= total - 1} aria-label="Próxima data"
          className="h-11 w-11 rounded-full border border-navy/15 text-[20px] leading-none disabled:opacity-30">›</button>
      </div>
    </div>
  )
}
