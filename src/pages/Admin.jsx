// /admin: Bruno's "Pedidos" page (step 3.6). Every client's open recording request (new ones and reschedules), with
// the dates they offered. Tap a date → confirm it (time, duration, address); or keep the current date (reschedule) or
// decline (new request → Notion's trash). Plus the notifications on HIS phone (3.7). Only for Bruno's own login
// (/a/<token> + PIN); a client session never opens it.
import { useCallback, useEffect, useState } from 'react'
import { api } from '../lib/api'
import { dayLong, hhmm } from '../lib/dates'
import { PERIODS } from '../lib/requests'
import Wordmark from '../components/Wordmark'
import Splash from '../components/Splash'
import Message from '../components/Message'
import PushCard from '../components/PushCard'

const kicker = 'text-[10px] font-semibold uppercase tracking-[0.18em] text-navy/50'
const btn = 'inline-flex items-center justify-center rounded-full h-11 px-5 text-[12px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const field = 'w-full h-11 rounded-xl border border-navy/20 bg-paper px-3 text-[15px] text-navy'
const PERIOD_LABEL = Object.fromEntries(PERIODS.map(([k, v]) => [k, v]))
const PERIOD_TIME = { manha: '09:00', tarde: '14:00', noite: '19:00' }
const DURATIONS = [[60, '1 h'], [90, '1 h 30'], [120, '2 h'], [180, '3 h'], [240, '4 h'], [360, '6 h']]
const cap = (s) => s[0].toUpperCase() + s.slice(1)

function ago(iso) {
  if (!iso) return ''
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400e3)
  return days <= 0 ? 'hoje' : days === 1 ? 'ontem' : `há ${days} dias`
}
const optionText = (o) => `${cap(dayLong(o.date))} · ${PERIOD_LABEL[o.period] ?? 'Qualquer horário'}`

function ConfirmForm({ r, start, busy, onSend, onCancel }) {
  const [date, setDate] = useState(start.date)
  const [time, setTime] = useState(start.time)
  const [minutes, setMinutes] = useState(120)
  const [address, setAddress] = useState(r.address ?? '')
  useEffect(() => { setDate(start.date); setTime(start.time) }, [start])
  const send = (e) => {
    e.preventDefault()
    onSend({ date, time: time || null, minutes: time ? minutes : null, address: address.trim() })
  }
  return (
    <form onSubmit={send} className="mt-3 rounded-xl bg-navy/[0.04] p-3.5 flex flex-col gap-3">
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2.5">
        <label className="flex flex-col gap-1"><span className={kicker}>Dia</span>
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={field} />
        </label>
        <label className="flex flex-col gap-1"><span className={kicker}>Horário</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={field} aria-describedby={`dica-${r.id}`} />
        </label>
      </div>
      {date && <p className="text-[12px] text-navy/60 -mt-1.5" id={`dica-${r.id}`}>{cap(dayLong(date))}{time ? ` às ${time}` : ' · sem horário = dia todo'}</p>}
      {time && (
        <label className="flex flex-col gap-1"><span className={kicker}>Duração</span>
          <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} className={field}>
            {DURATIONS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
          </select>
        </label>
      )}
      <label className="flex flex-col gap-1"><span className={kicker}>Endereço</span>
        <input type="text" value={address} maxLength={300} onChange={(e) => setAddress(e.target.value)} placeholder="Rua, número, cidade" className={field} />
      </label>
      <div className="flex flex-wrap gap-2.5">
        <button type="submit" disabled={busy || !date} className={`${btn} flex-[1_0_auto] bg-navy text-paper`}>{busy ? 'Confirmando…' : 'Confirmar gravação'}</button>
        <button type="button" onClick={onCancel} disabled={busy} className={`${btn} flex-[1_0_auto] border border-navy/20 text-navy`}>Cancelar</button>
      </div>
    </form>
  )
}

function RequestCard({ r, busy, act }) {
  const [pick, setPick] = useState(null)   // {date, time} prefilled from an option, or null (form closed)
  const isNew = r.kind === 'nova'
  return (
    <li className="rounded-2xl border border-navy/10 px-4 py-4">
      <p className={`${kicker} flex flex-wrap gap-x-1.5`}>
        <span className="text-navy">{r.brand}</span><span aria-hidden="true">·</span>
        <span>{isNew ? 'Gravação pedida' : 'Remarcação pedida'}</span><span aria-hidden="true">·</span><span>{ago(r.createdAt)}</span>
      </p>
      <p className="text-[16px] font-semibold leading-snug mt-1 break-words">{r.title}</p>
      {!isNew && r.start && (
        <p className="text-[13px] text-navy/70 mt-1">Marcada hoje para: {dayLong(r.start.slice(0, 10))}{r.start.length > 10 ? ` às ${hhmm(r.start)}` : ' · dia todo'}</p>
      )}
      {r.request && (
        <details className="mt-2 group">
          <summary className="text-[12px] font-semibold text-navy/70 cursor-pointer select-none">O que o cliente escreveu</summary>
          <p className="text-[13px] text-navy/80 leading-relaxed whitespace-pre-wrap break-words mt-1.5">{r.request}</p>
        </details>
      )}
      <p className={`${kicker} mt-3`}>Datas que o cliente pode</p>
      <ul className="flex flex-col gap-2 mt-1.5">
        {r.options.map((o) => (
          <li key={`${o.date}${o.period}`}>
            <button type="button" disabled={busy} onClick={() => setPick({ date: o.date, time: PERIOD_TIME[o.period] ?? '' })}
              className="w-full text-left rounded-xl border border-dashed border-navy/30 px-3.5 py-2.5 text-[14px] font-semibold active:scale-[0.99] transition">
              {optionText(o)} <span className="text-signal">→</span>
            </button>
          </li>
        ))}
        {!r.options.length && <li className="text-[13px] text-navy/60">Nenhuma data no pedido. Veja o texto acima.</li>}
      </ul>
      {pick ? (
        <ConfirmForm r={r} start={pick} busy={busy} onCancel={() => setPick(null)}
          onSend={(v) => act('confirmar', r, v, () => setPick(null))} />
      ) : (
        <div className="flex flex-wrap gap-2.5 mt-3">
          <button type="button" disabled={busy} onClick={() => setPick({ date: r.options[0]?.date ?? '', time: '' })}
            className={`${btn} flex-[1_0_auto] border border-navy/20 text-navy`}>Outra data</button>
          {isNew ? (
            <button type="button" disabled={busy} className={`${btn} flex-[1_0_auto] border border-signal/50 text-signal`}
              onClick={() => window.confirm(`Recusar o pedido de ${r.brand}? A página vai para a lixeira do Notion (dá para recuperar por 30 dias).`) && act('recusar', r)}>
              Recusar
            </button>
          ) : (
            <button type="button" disabled={busy} onClick={() => act('manter', r)} className={`${btn} flex-[1_0_auto] border border-navy/20 text-navy`}>
              Manter a data
            </button>
          )}
        </div>
      )}
      <a href={r.notionUrl} target="_blank" rel="noopener noreferrer" className="inline-block mt-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-navy/50 underline underline-offset-4">
        Abrir no Notion
      </a>
    </li>
  )
}

export default function Admin() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  const load = useCallback(() => {
    setError(null)
    api.admin().then(setData).catch(setError)
  }, [])
  useEffect(() => { load() }, [load])

  const act = async (action, r, extra = {}, done) => {
    setBusy(true)
    setNote('')
    try {
      const res = await api.adminAnswer(action, r.id, extra)
      setData((d) => ({ ...d, requests: res.requests }))
      setNote(res.message)
      done?.()
    } catch (e) {
      if (e.status === 401) setError(e)
      else setNote(e.code === 'entrada_invalida' ? 'Confira o dia e o horário.' : e.message)
    } finally { setBusy(false) }
  }
  const sair = async () => { try { await api.adminLogout() } finally { setData(null); setError({ status: 401 }) } }

  if (error?.status === 401 || error?.status === 404) {
    return (
      <Message kicker="Pedidos dos clientes" title="Entre pelo seu link">
        Abra o seu link de administrador (o que termina em /a/…) e digite o seu PIN.
      </Message>
    )
  }
  if (!data && !error) return <Splash />

  const list = data?.requests ?? []
  return (
    <div className="min-h-dvh bg-paper text-navy flex flex-col">
      <header className="bg-navy text-paper px-5 pt-[max(0.9rem,env(safe-area-inset-top))] pb-3 sticky top-0 z-20">
        <div className="flex items-center justify-between min-h-9">
          <Wordmark variant="inline" size={22} />
          <button type="button" onClick={sair} className="text-[10px] font-semibold uppercase tracking-[0.18em] text-paper/70 py-2">Sair</button>
        </div>
        <p className="text-paper/70 text-[14px] mt-1">Pedidos dos clientes{data ? ` · ${list.length}` : ''}</p>
      </header>

      <main className="flex-1 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {error && (
          <div className="mx-5 mt-5 rounded-xl bg-signal/10 px-4 py-3 text-[13px] text-navy">
            Não foi possível carregar agora. <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button>
          </div>
        )}
        {note && <p role="status" className="mx-5 mt-4 rounded-xl bg-navy text-paper px-4 py-3 text-[13px] font-semibold">{note}</p>}
        {data && (list.length ? (
          <ul className="px-5 pt-4 flex flex-col gap-3">
            {list.map((r) => <RequestCard key={r.id} r={r} busy={busy} act={act} />)}
          </ul>
        ) : (
          <section className="mx-5 mt-5 rounded-2xl border border-navy/10 px-5 py-6 text-center">
            <p className="text-[16px] font-semibold">Nenhum pedido esperando ✓</p>
            <p className="text-[13px] text-navy/60 mt-1">Quando um cliente pedir uma gravação ou uma remarcação, ela aparece aqui.</p>
          </section>
        ))}
        {data && (
          <div className="flex justify-center mt-4">
            <button type="button" onClick={load} disabled={busy} className="text-[11px] font-semibold uppercase tracking-[0.16em] text-navy/50 py-2">Atualizar</button>
          </div>
        )}
        {data?.push && (
          <PushCard status={data.push} text="Um aviso aqui quando um cliente pedir uma gravação ou uma remarcação."
            subscribe={api.adminPushSubscribe} unsubscribe={api.adminPushUnsubscribe} test={api.adminPushTest} />
        )}
      </main>
    </div>
  )
}
