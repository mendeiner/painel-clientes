// Step 4.1, the first tab (route /semana, kept so old links, pushes and installed apps still land here): "Andamento".
// Replaces the week view (Bruno, 2026-12-16: "No more semana needed").
//   1. Banner "N posts esperando sua aprovação →" (only when the bell has something; same list as the bell).
//   2. Próximas gravações: the next 14 days (navy cards, as before), then "Aguardando confirmação". ("Quer gravar algo?" removed, Bruno 2026-12-21.)
//   3. The board: one column per Status (A gravar · Em produção · Para aprovar · Agendado · Publicado). On a phone the
//      columns slide sideways (one at a time, snapping); the chips on top show the counts and jump to a column.
// Several brands: the same brand chips as Mês filter everything here.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useOutletContext } from 'react-router'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useBrands } from '../lib/brands'
import { COLUMN_LABEL, shortWhen } from '../lib/avisos'
import { PLATFORM, POST_STATUS } from '../lib/labels'
import ItemRow from '../components/ItemRow'
import { PendingRequests } from '../components/PendingRequests'
import { BrandChips } from './Calendar'

const kicker = 'text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/60'

/** "2 posts esperando sua aprovação →" → /avisos. Nothing when nothing waits. */
export function ApprovalBanner({ pending }) {
  const n = pending?.length ?? 0
  if (!n) return null
  const late = pending.some((p) => p.late)
  return (
    <Link to="/avisos" className="mx-5 mt-4 flex items-center gap-3 rounded-2xl bg-signal text-paper px-4 py-3.5 active:scale-[0.99] transition">
      <span className="h-8 min-w-8 px-1.5 rounded-full bg-paper text-signal grid place-items-center text-[15px] font-extrabold tabular-nums shrink-0">{n}</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[15px] font-bold leading-snug">
          {n === 1 ? 'Post esperando sua aprovação' : 'Posts esperando sua aprovação'}
        </span>
        {late && <span className="block text-[12px] text-paper/85 mt-0.5">Tem post atrasado: a data já passou.</span>}
      </span>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
    </Link>
  )
}

/** One post on the board: platforms, title, "Sex 11/12 · 12:00", and a chip when it says more than the column does. */
function BoardCard({ item, brand }) {
  const late = item.late
  const answered = item.status === 'aprovado' || item.status === 'ajuste_pedido'
  const waiting = item.status === 'para_aprovar'
  const st = POST_STATUS[item.status]
  return (
    <Link to={`/post/${item.id}`} style={brand ? { borderLeftColor: brand.color } : undefined}
      className={`block rounded-xl bg-paper border border-navy/10 border-l-[5px] px-3 py-3 active:scale-[0.99] transition ${
        brand ? '' : waiting ? 'border-l-signal' : 'border-l-navy/25'}`}>
      <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/60 truncate">
        {brand && <>{brand.name} · </>}{item.platforms.map((x) => PLATFORM[x]).join(' · ') || 'Post'}
      </p>
      <p className="text-[15px] font-semibold leading-snug line-clamp-2 mt-0.5">{item.title}</p>
      <div className="flex items-center justify-between gap-2 mt-1.5">
        <p className="text-[13px] text-navy/70 tabular-nums">{shortWhen(item.start)}</p>
        {late && <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] bg-signal text-paper">Atrasado</span>}
        {!late && (answered || waiting) && st && (
          <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.08em] ${st.cls}`}>{waiting ? 'Sua vez' : st.label}</span>
        )}
      </div>
    </Link>
  )
}

function Board({ columns, b }) {
  const scroller = useRef(null)
  const [active, setActive] = useState(0)
  // the column in view: columns all have the same width + a 12 px gap (gap-3)
  const step = () => (scroller.current?.children[0]?.offsetWidth ?? 1) + 12
  useEffect(() => {
    const el = scroller.current
    if (!el) return undefined
    const onScroll = () => setActive(Math.min(el.children.length - 1, Math.round(el.scrollLeft / step())))
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [])
  const go = (i) => {
    scroller.current?.scrollTo({ left: i * step(), behavior: 'smooth' })
    setActive(i)
  }
  return (
    <section className="pt-6" aria-labelledby="quadro-titulo">
      <h2 id="quadro-titulo" className={`${kicker} px-5 pb-2`}>Seus posts</h2>
      <div className="flex gap-2 overflow-x-auto px-5 pb-3 [scrollbar-width:none]" role="tablist" aria-label="Colunas">
        {columns.map((c, i) => (
          <button key={c.status} type="button" role="tab" aria-selected={i === active} onClick={() => go(i)}
            className={`shrink-0 whitespace-nowrap flex items-center gap-1.5 rounded-full h-9 px-3.5 text-[13px] font-semibold border transition ${
              i === active ? 'bg-navy text-paper border-navy' : 'bg-paper text-navy border-navy/20'}`}>
            {COLUMN_LABEL[c.status]}
            <span className={`tabular-nums ${i === active ? 'text-paper/75' : 'text-navy/55'}`}>{c.items.length}</span>
            {c.status === 'para_aprovar' && c.items.some((x) => x.status === 'para_aprovar') && (
              <span className="h-2 w-2 rounded-full bg-signal" aria-label="tem post esperando você" />
            )}
          </button>
        ))}
      </div>
      <div ref={scroller} className="flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-5 px-5 pb-2 [scrollbar-width:none]">
        {columns.map((c) => (
          <div key={c.status} className="self-start snap-start shrink-0 w-[86%] max-w-sm rounded-2xl bg-navy/[0.035] p-2.5" role="tabpanel" aria-label={COLUMN_LABEL[c.status]}>
            <p className="flex items-baseline justify-between px-1 pb-2">
              <span className="text-[13px] font-bold">{COLUMN_LABEL[c.status]}</span>
              <span className="text-[12px] text-navy/60">{c.status === 'publicado' ? 'últimos 30 dias' : `${c.items.length} ${c.items.length === 1 ? 'post' : 'posts'}`}</span>
            </p>
            {c.items.length ? (
              <div className="flex flex-col gap-2">
                {c.items.map((it) => <BoardCard key={it.id} item={it} brand={b.multi ? b.byKey[it.brand] || null : null} />)}
              </div>
            ) : (
              <p className="px-1 py-6 text-center text-[13px] text-navy/60">Nenhum post aqui.</p>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

function Recordings({ items, b }) {
  return (
    <section className="px-5 pt-5" aria-labelledby="gravacoes-titulo">
      <h2 id="gravacoes-titulo" className={`${kicker} pb-2`}>Próximas gravações</h2>
      {items.length ? (
        <div className="flex flex-col gap-2">
          {items.map((r) => (
            <div key={r.id}>
              <p className="text-[12px] font-semibold text-navy/70 pb-1 tabular-nums">{shortWhen(r.start.slice(0, 10))}</p>
              <ItemRow item={r} day={r.start.slice(0, 10)} brand={b.multi ? b.byKey[r.brand] || null : null} />
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-navy/60 py-1">Nenhuma gravação nos próximos 14 dias.</p>
      )}
    </section>
  )
}

export default function Andamento() {
  const { avisos } = useOutletContext() ?? {}
  const { data: raw, error, loading } = useApi(() => api.board(), [])
  const b = useBrands()
  const data = useMemo(() => raw && {
    ...raw,
    columns: raw.columns.map((c) => ({ ...c, items: b.visible(c.items) })),
    recordings: b.visible(raw.recordings),
  }, [raw, b.visible])
  const pending = avisos ? b.visible(avisos.pending) : null

  return (
    <>
      <div className="px-5 pt-5 pb-3">
        <p className={kicker}>Andamento</p>
        <h1 className="font-body font-extrabold text-[28px] leading-tight tracking-tight mt-1">Seus posts e gravações</h1>
      </div>
      <BrandChips b={b} />
      <ApprovalBanner pending={pending} />
      {error && <p className="px-5 py-6 text-sm font-semibold text-signal">{error.message}</p>}
      {loading && !data && <p className="px-5 py-6 text-sm text-navy/60">Carregando…</p>}
      {data && <Recordings items={data.recordings} b={b} />}
      <PendingRequests b={b} />
      {data && <Board columns={data.columns} b={b} />}
      <div className="h-4" />
    </>
  )
}
