// "Quando sai" on the admin's post page: Bruno chooses the day and time; once the post is approved, "Agendar" puts it on the schedule (Data +
//   Status Agendado in one write). Moving the time never asks the client again: he approves the post, Bruno sets the time (2026-12-28).
import { useState } from 'react'
import { api } from '../lib/api'
import { card } from './HojeExtras'

const kicker = 'text-[12px] font-semibold text-navy/70'
const field = 'mt-1 h-11 w-full min-w-0 rounded-xl border border-navy/15 bg-white px-3 text-[16px] text-navy focus:border-navy focus:outline-none sm:text-[14px]'

function hint(p) {
  if (p.approved) return p.status === 'Agendado' ? 'Agendado. Pode mudar o horário: o cliente não precisa aprovar de novo.' : 'Aprovado. Escolha o horário e agende.'
  if (p.approval === 'Ajuste pedido') return 'O cliente pediu ajuste. Dá para agendar depois que ele aprovar.'
  if (p.status === 'Para aprovar') return 'Falta o cliente aprovar. Você já pode deixar o horário escolhido.'
  return 'Ainda não aprovado. Dá para agendar depois que o cliente aprovar.'
}

/** onDone(answer) · onStale(message): it changed in Notion meanwhile, or isn't approved any more. */
export default function Agendar({ p, onDone, onStale }) {
  const was = { day: p.start?.slice(0, 10) ?? '', time: p.start?.length > 10 ? p.start.slice(11, 16) : '' }
  const [day, setDay] = useState(was.day)
  const [time, setTime] = useState(was.time)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const changed = day !== was.day || time !== was.time
  const schedule = p.approved && p.status !== 'Agendado'
  const ready = day && (time || !p.approved) && (changed || schedule)
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const date = time ? `${day}T${time}` : day
    try {
      const r = p.approved ? await api.adminAgendar(p.id, p.start, date) : await api.adminEditar(p.id, { date: p.start }, { date })
      setBusy(false)
      onDone(r)
    } catch (x) {
      setBusy(false)
      if (x.status === 409) onStale(x.message)
      else setErr(x.message)
    }
  }
  return (
    <form onSubmit={save} aria-label="Quando sai" className={`${card} mt-3 px-3 py-3`}>
      <h2 className="text-[13px] font-bold">Quando sai</h2>
      <p className="mt-0.5 text-[13px] leading-snug text-navy/70">{hint(p)}</p>
      <div className="mt-2 grid grid-cols-2 items-end gap-2 sm:grid-cols-[170px_130px_auto] sm:justify-start">
        <label className="block min-w-0"><span className={kicker}>Dia</span>
          <input type="date" className={field} value={day} onChange={(e) => setDay(e.target.value)} /></label>
        <label className="block min-w-0"><span className={kicker}>Horário</span>
          <input type="time" className={field} value={time} onChange={(e) => setTime(e.target.value)} /></label>
        <button type="submit" disabled={busy || !ready} className={`col-span-2 inline-flex h-11 items-center justify-center whitespace-nowrap rounded-xl px-5 text-[13px] font-semibold transition active:scale-[0.98] disabled:opacity-50 sm:col-span-1 ${p.approved ? 'bg-navy text-paper' : 'border border-navy/20'}`}>
          {busy ? 'Salvando…' : schedule ? 'Agendar' : 'Salvar horário'}
        </button>
      </div>
      {err && <p role="alert" className="mt-2 text-[13px] font-semibold text-[#C8102E]">{err}</p>}
    </form>
  )
}
