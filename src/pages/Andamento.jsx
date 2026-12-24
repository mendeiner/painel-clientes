// Step 4.1, the first tab (route /semana, kept so old links, pushes and installed apps still land here): "Andamento".
// Bruno 2026-12-23: tight, one phone screen, the way of the posts visible at once.
//   1. "N posts esperando sua aprovação →" (only when the bell has something; same list as the bell).
//   2. Próximas gravações: the next 14 days (2 on the phone, "Ver todas"), then "Aguardando confirmação".
//   3. Seus posts: the 5 stages side by side with their counts; tap one → its posts under it. Opens on Para aprovar when there
//      is any. On a wide computer the 5 columns show together.
// Several brands: the same brand chips as Mês filter everything here.
import { useMemo, useState } from 'react'
import { Link, useOutletContext } from 'react-router'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useBrands } from '../lib/brands'
import { hhmm } from '../lib/dates'
import { COLUMN_LABEL, shortWhen } from '../lib/avisos'
import { PLATFORM, POST_STATUS } from '../lib/labels'
import { Pill, recordingSub, RowLink } from '../components/ItemRow'
import { PendingRequests } from '../components/PendingRequests'
import { BrandChips } from './Calendar'

const sectionTitle = 'text-[14px] font-bold'
const box = 'rounded-2xl border border-navy/10 bg-paper'
const more = 'h-10 w-full border-t border-navy/[0.07] text-[13px] font-semibold text-navy/70'
const FIRST = 8 // posts of one stage before "Ver todos"
const FIRST_REC = 2

/** "2 posts esperando sua aprovação →" → /avisos. Nothing when nothing waits. */
export function ApprovalBanner({ pending }) {
  const n = pending?.length ?? 0
  if (!n) return null
  const late = pending.some((p) => p.late)
  return (
    <Link to="/avisos" className="mx-4 mb-2.5 flex min-h-11 items-center gap-2.5 rounded-xl border border-signal/30 bg-paper px-3 py-1.5 transition hover:border-signal/60">
      <span className="grid h-6 min-w-6 shrink-0 place-items-center rounded-full bg-signal px-1.5 text-[13px] font-extrabold tabular-nums text-paper">{n}</span>
      <span className="min-w-0 flex-1 text-[14px] font-bold leading-tight">
        {n === 1 ? 'Post esperando sua aprovação' : 'Posts esperando sua aprovação'}
        {late && <span className="block text-[12px] font-medium text-navy/75">Tem post atrasado: a data já passou.</span>}
      </span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
    </Link>
  )
}

/** "Sex 11/12" over "12:00". */
const When = ({ start }) => <><span className="whitespace-nowrap text-[12px]">{shortWhen(start.slice(0, 10))}</span>{start.length > 10 && <span className="block text-[12px] font-medium text-navy/70">{hhmm(start)}</span>}</>

/** One post: the pill only when it says more than its column does. */
function BoardRow({ item, brand }) {
  const waiting = item.status === 'para_aprovar'
  const tells = item.late ? 'Atrasado' : waiting ? 'Sua vez' : item.status === 'aprovado' || item.status === 'ajuste_pedido' ? POST_STATUS[item.status].label : null
  return (
    <RowLink to={`/post/${item.id}`} left={<When start={item.start} />} brand={brand} title={item.title}
      sub={<>{tells && <><Pill code={item.late || waiting ? 'para_aprovar' : item.status}>{tells}</Pill>{' '}</>}{item.platforms.map((x) => PLATFORM[x]).join(' · ') || 'Post'}</>} />
  )
}

const TAB = { gravacao: 'Gravar', em_producao: 'Edição', para_aprovar: 'Aprovar', agendado: 'Pronto', publicado: 'No ar' }

function Board({ columns, b }) {
  const [picked, setPicked] = useState(null)
  const [all, setAll] = useState(false)
  const has = (st) => columns.find((c) => c.status === st)?.items.length
  const active = picked ?? (has('para_aprovar') ? 'para_aprovar' : columns.find((c) => c.items.length)?.status ?? columns[0]?.status)
  return (
    <section className="px-4 pt-4" aria-labelledby="quadro-titulo">
      <h2 id="quadro-titulo" className={`${sectionTitle} pb-1.5`}>Seus posts</h2>
      <div className="grid grid-cols-5 gap-1 xl:hidden" role="group" aria-label="Colunas">
        {columns.map((c) => {
          const on = c.status === active
          const wait = c.items.some((x) => x.status === 'para_aprovar')
          return (
            <button key={c.status} type="button" data-cell aria-pressed={on} onClick={() => { setPicked(c.status); setAll(false) }} aria-label={`${COLUMN_LABEL[c.status]}: ${c.items.length}`}
              className={`min-w-0 rounded-xl border py-1 text-center transition ${on ? 'border-navy bg-navy text-paper' : 'border-navy/10 bg-paper'}`}>
              <span className={`block text-[17px] font-extrabold leading-tight tabular-nums ${wait && !on ? 'text-[#C8102E]' : ''}`}>{c.items.length}</span>
              <span className={`block text-[12px] font-semibold leading-tight tracking-tight ${on ? '' : 'text-navy/75'}`}>{TAB[c.status]}</span>
            </button>
          )
        })}
      </div>
      <div className="mt-1.5 items-start gap-3 xl:mt-0 xl:grid xl:grid-cols-5">
        {columns.map((c) => (
          <div key={c.status} role="region" aria-label={COLUMN_LABEL[c.status]} className={`${box} min-w-0 px-3 ${c.status === active ? '' : 'hidden xl:block'}`}>
            <p className="flex items-baseline justify-between gap-1 pb-0.5 pt-2 text-[13px]">
              <span className="font-bold">{COLUMN_LABEL[c.status]}</span>
              <span className="text-[12px] text-navy/70">{c.status === 'publicado' ? 'últimos 30 dias' : `${c.items.length} ${c.items.length === 1 ? 'post' : 'posts'}`}</span>
            </p>
            {c.items.length ? (
              <div className="divide-y divide-navy/[0.07]">
                {(all ? c.items : c.items.slice(0, FIRST)).map((it) => <BoardRow key={it.id} item={it} brand={b.multi ? b.byKey[it.brand] || null : null} />)}
                {!all && c.items.length > FIRST && <button type="button" onClick={() => setAll(true)} className={more}>Ver todos ({c.items.length})</button>}
              </div>
            ) : <p className="py-4 text-center text-[13px] text-navy/70">Nenhum post aqui.</p>}
          </div>
        ))}
      </div>
    </section>
  )
}

function Recordings({ items, b }) {
  const [all, setAll] = useState(false)
  const shown = all ? items : items.slice(0, FIRST_REC)
  return (
    <section className="px-4" aria-labelledby="gravacoes-titulo">
      <h2 id="gravacoes-titulo" className={`${sectionTitle} pb-1.5`}>Próximas gravações</h2>
      <div className={`${box} divide-y divide-navy/[0.07] px-3`}>
        {items.length ? shown.map((r) => (
          <RowLink key={r.id} to={`/gravacao/${r.id}`} left={<When start={r.start} />} brand={b.multi ? b.byKey[r.brand] || null : null} title={r.title} sub={recordingSub(r)} />
        )) : <p className="py-2.5 text-[13px] text-navy/70">Nenhuma gravação nos próximos 14 dias.</p>}
        {!all && items.length > FIRST_REC && <button type="button" onClick={() => setAll(true)} className={more}>Ver todas ({items.length})</button>}
      </div>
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
      <h1 className="px-4 pb-2.5 pt-3.5 text-[20px] font-extrabold leading-tight tracking-tight sm:text-2xl">Seus posts e gravações</h1>
      <BrandChips b={b} />
      <ApprovalBanner pending={pending} />
      {error && <p className="px-4 py-6 text-sm font-semibold text-signal">{error.message}</p>}
      {loading && !data && <p className="px-4 py-6 text-sm text-navy/70">Carregando…</p>}
      <div className="xl:grid xl:grid-cols-2 xl:items-start">
        {data && <Recordings items={data.recordings} b={b} />}
        <PendingRequests b={b} />
      </div>
      {data && <Board columns={data.columns} b={b} />}
      <div className="h-4" />
    </>
  )
}
