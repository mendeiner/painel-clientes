// Hoje's blocks (Bruno 2026-12-23: one phone screen, "I want to see these pipelines", no banner, no giant scroll):
//   Esteira: one line per brand (logo), one column per stage, how many posts sit in each. Red = waiting for an answer or stuck.
//     A number opens the board on exactly those posts; the name opens the client's page (6.9.2.11).
//   ProximosDias: are the next 7 days ready? (ready = Agendado, Publicado or Medido.) A day opens in the calendar.
//     Posts without a status are left out: nobody said they go through the pipeline.
//   Resultados: each brand's last 7 days on Instagram, one tap from Desempenho. Hidden while there are no numbers.
import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api'
import { change, full, short } from '../lib/metrics'
import BrandLogo from './BrandLogo'

export const card = 'rounded-2xl bg-white border border-navy/[0.07] shadow-[0_1px_2px_rgba(1,34,77,0.05)]'
export const PROBLEM = new Set(['Atrasado', 'Bloqueado', 'Travou'])
export const READY = new Set(['Agendado', 'Publicado', 'Medido'])
const WEEK = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const addDays = (ymd, n) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
const weekday = (ymd) => WEEK[new Date(`${ymd}T12:00:00Z`).getUTCDay()]
const h2 = 'text-[14px] font-bold'

/** The board, read again whenever Hoje is (at = its own data). */
export function useBoard(at) {
  const [board, setBoard] = useState(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let alive = true
    api.adminBoard().then((b) => { if (alive) { setBoard(b); setFailed(false) } }, () => alive && setFailed(true))
    return () => { alive = false }
  }, [at])
  return { board, failed }
}

/** The one way a status looks: red = needs you, green = ready, grey = on its way. */
export function StatusPill({ item, className = '' }) {
  const [text, cls] = item.paused ? ['Pausado', 'bg-signal text-paper font-bold']
    : PROBLEM.has(item.status) || item.status === 'Para aprovar' ? [item.status, 'bg-signal/10 text-[#C8102E]']
      : READY.has(item.status) || item.status === 'Aprovado' ? [item.status, 'bg-[#17A673]/[0.14] text-[#0B6B48]']
        : [item.status, 'bg-navy/[0.07] text-navy']
  if (!text) return null
  return <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[12px] font-semibold leading-tight whitespace-nowrap ${cls} ${className}`}>{text}</span>
}

export const STAGES = [['Gravar', ['Planejado', 'Gravação']], ['Editar', ['Em produção']], ['Aprovar', ['Para aprovar']], ['Pronto', ['Aprovado', 'Agendado']]]
export const quadro = (statuses, brand) => `/admin/quadro?${brand ? `marca=${brand}&` : ''}status=${encodeURIComponent(statuses.join(','))}`

export function Esteira({ board, failed }) {
  const items = (board?.columns ?? []).flatMap((c) => c.items)
  const count = (statuses, brand) => items.filter((i) => statuses.includes(i.status) && (!brand || i.brand === brand)).length
  const row = 'grid grid-cols-[minmax(0,1fr)_repeat(4,3.25rem)] items-center gap-x-1'
  return (
    <section aria-label="Andamento" className={`${card} px-3 py-2`}>
      {failed && !board ? <p className="py-2 text-[13px] text-navy/70">O andamento não carregou agora. <Link to="/admin/quadro" className="font-semibold underline">Abrir o quadro</Link></p>
        : !board ? <div className="h-40 rounded-xl bg-navy/[0.05] animate-pulse" aria-label="Carregando" /> : (
          <>
            <div className={`${row} pb-1`}>
              <h2 className={h2}>Andamento</h2>
              {STAGES.map(([label, st]) => (
                <Link key={label} to={quadro(st)} data-kpi={label} data-total={count(st)} aria-label={`${count(st)} em ${label}`} className="block text-center text-[12px] font-semibold leading-tight text-navy/70">{label}</Link>
              ))}
            </div>
            <ul>
              {board.brands.map((b) => {
                const stuck = count([...PROBLEM], b.key)
                return (
                  <li key={b.key} data-esteira={b.key} className={`${row} min-h-10 border-t border-navy/[0.07] py-1`}>
                    <span className="flex min-w-0 items-center gap-2">
                      <BrandLogo brand={b} size={26} />
                      <span className="min-w-0">
                        <Link to={`/admin/clientes/${b.key}`} className="block truncate text-[13px] font-semibold leading-tight">{b.name}</Link>
                        {stuck > 0 && <Link to={quadro([...PROBLEM], b.key)} data-parados className="block text-[12px] font-bold leading-tight text-[#C8102E]">{stuck} {stuck === 1 ? 'parado' : 'parados'}</Link>}
                      </span>
                    </span>
                    {STAGES.map(([label, st]) => {
                      const n = count(st, b.key)
                      if (!n) return <span key={label} className="text-center text-[13px] text-navy/30" aria-label={`${label}: 0`}>·</span>
                      return (
                        <Link key={label} to={quadro(st, b.key)} data-etapa={label} aria-label={`${b.name}: ${n} em ${label}`}
                          className={`grid h-8 place-items-center rounded-lg text-[14px] font-extrabold tabular-nums ${label === 'Aprovar' ? 'bg-signal/10 text-[#C8102E]' : label === 'Pronto' ? 'bg-[#17A673]/[0.14] text-[#0B6B48]' : 'bg-navy/[0.07]'}`}>{n}</Link>
                      )
                    })}
                  </li>
                )
              })}
            </ul>
          </>
        )}
    </section>
  )
}

export function ProximosDias({ today, board }) {
  if (!board) return null
  const posts = board.columns.filter((c) => c.status).flatMap((c) => c.items).filter((i) => i.start)
  return (
    <section aria-label="Próximos 7 dias" className={`${card} px-3 py-2`}>
      <h2 className={h2}>Próximos 7 dias <span className="text-[12px] font-medium text-navy/70">prontos / marcados</span></h2>
      <ol className="mt-1.5 grid grid-cols-7 gap-1">
        {Array.from({ length: 7 }, (_, n) => {
          const day = addDays(today, n + 1)
          const all = posts.filter((p) => p.start.slice(0, 10) === day)
          const ready = all.filter((p) => READY.has(p.status)).length
          const late = n === 0 && ready < all.length
          const done = all.length > 0 && ready === all.length
          return (
            <li key={day} data-dia={day}>
              <Link to={`/admin/calendario?dia=${day}`} aria-label={`${weekday(day)} ${Number(day.slice(8))}: ${all.length ? `${ready} de ${all.length} prontos` : 'nada marcado'}`}
                className={`block rounded-lg py-1 text-center ${late ? 'bg-signal/10' : done ? 'bg-[#17A673]/[0.14]' : 'bg-navy/[0.04]'}`}>
                <span className="block text-[12px] leading-tight text-navy/70">{weekday(day)} {Number(day.slice(8))}</span>
                <span className={`block text-[14px] font-extrabold leading-tight tabular-nums ${late ? 'text-[#C8102E]' : done ? 'text-[#0B6B48]' : 'text-navy/70'}`}>{all.length ? `${ready}/${all.length}` : '–'}</span>
              </Link>
            </li>
          )
        })}
      </ol>
    </section>
  )
}

export function Resultados() {
  const [data, setData] = useState(null)
  useEffect(() => {
    let alive = true
    api.adminDesempenho({ periodo: '7', escopo: 'todos' }).then((d) => alive && setData(d), () => {})
    return () => { alive = false }
  }, [])
  const on = (data?.marcas ?? []).filter((m) => m.conectada && m.totais)
  if (!on.length) return null
  return (
    <section aria-label="Resultados" className={`${card} px-3 py-2`}>
      <h2 className={h2}>Instagram <span className="text-[12px] font-medium text-navy/70">posts dos últimos 7 dias</span></h2>
      <ul>
        {on.map((m) => {
          const k = m.totais.views === null ? 'interacoes' : 'views'
          const pct = change(m.totais[k], m.anterior?.[k])
          return (
            <li key={m.key} className="border-t border-navy/[0.07] first:border-0">
              <Link to={`/admin/desempenho?periodo=7&marca=${m.key}`} data-resultado={m.key} className="flex min-h-10 items-center gap-2 py-1">
                <BrandLogo brand={m} size={24} />
                <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">{m.name}</span>
                <span className="shrink-0 text-[12px] text-navy/70"><b className="text-[14px] font-extrabold tabular-nums text-navy">{short(m.totais[k])}</b> {k === 'views' ? 'views' : 'interações'}</span>
                <span className="w-14 shrink-0 text-right text-[12px] font-semibold tabular-nums text-navy/70">{pct === null ? '' : `${pct > 0 ? '▲' : pct < 0 ? '▼' : '='} ${full(Math.abs(pct))}%`}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
