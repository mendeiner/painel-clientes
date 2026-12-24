// 6.11 in Planejamento: what Bruno asks the client before anything is in Notion.
//   PerguntarIdeia  on a saved draft: shows its title, week and Bruno's words to the client, who approves or asks for a change.
//   Enquete         2 to 6 times for a recording; the client picks one; nothing is booked until "Marcar gravação".
//   The panel sends a push by itself; "Copiar mensagem" is the text for the WhatsApp group.
import { useCallback, useState } from 'react'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import { addDays } from '../lib/dates'
import { copyText } from '../pages/Detail'
import { card } from './HojeExtras'
import Sheet from './Sheet'

const btn = 'inline-flex items-center justify-center rounded-xl h-11 px-4 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const ghost = `${btn} border border-navy/20 bg-white`
const kicker = 'text-[12px] font-semibold text-navy/70'
const field = 'w-full min-w-0 rounded-xl border border-navy/15 bg-white px-3 h-11 text-[16px] sm:text-[14px] text-navy placeholder:text-navy/50 focus:outline-none focus:border-navy'
const RED = 'text-[#C8102E]'
const PAINEL = 'https://brunoedita.com.br/painel'
const HORAS = [[60, '1 h'], [90, '1 h 30'], [120, '2 h'], [180, '3 h'], [240, '4 h'], [360, '6 h']]

export function CopyMsg({ text }) {
  const [done, setDone] = useState('')
  return <button type="button" onClick={async () => setDone((await copyText(text)) ? 'Copiada ✓' : 'Não deu para copiar')} className={`${ghost} w-full`} aria-live="polite">{done || 'Copiar mensagem para o WhatsApp'}</button>
}

export const CLIENTE = { enviada: ['Com o cliente', 'bg-navy/[0.07] text-navy'], aprovada: ['Cliente aprovou', 'bg-[#17A673]/[0.14] text-[#0B6B48]'], ajuste: ['Cliente quer mudar', 'bg-signal/10 text-[#C8102E]'] }

/** p = the draft as saved. dirty = the title on screen isn't the saved one yet. */
export function PerguntarIdeia({ p, dirty, onChanged }) {
  const [texto, setTexto] = useState(p.clienteTexto ?? '')
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const send = async (on) => {
    setBusy(true)
    setErr('')
    try { onChanged((await api.adminPlanoCliente(p.id, on, texto.trim() || null)).item); setOpen(false) } catch (x) { setErr(x.field === 'text' ? 'Até 500 letras.' : x.message) } finally { setBusy(false) }
  }
  return (
    <section aria-label="Perguntar ao cliente" data-cliente={p.cliente ?? 'nao'} className="mt-4 rounded-xl border border-navy/10 bg-white px-3 py-3">
      <h2 className="text-[13px] font-bold">{p.cliente ? CLIENTE[p.cliente][0] : 'O cliente ainda não viu esta ideia'}</h2>
      {p.clienteNota && <p className="mt-1.5 whitespace-pre-line break-words rounded-lg bg-navy/[0.05] px-3 py-2 text-[13px]">{p.clienteNota}</p>}
      {p.cliente && p.clienteTexto && !open && <p className="mt-1 break-words text-[12px] text-navy/70">Você escreveu: {p.clienteTexto}</p>}
      {open ? (<>
        <label className="mt-2 block"><span className={kicker}>O que ele vai ler, além do título e da semana</span>
          <textarea className={`${field} mt-1 h-auto min-h-[72px] py-2.5`} value={texto} maxLength={500} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: Gravamos no balcão, uns 20 minutos. Fica bom?" /></label>
        <div className="mt-2 flex gap-2">
          <button type="button" onClick={() => setOpen(false)} className={`${ghost} flex-1`}>Cancelar</button>
          <button type="button" disabled={busy} onClick={() => send(true)} className={`${btn} flex-1 bg-navy text-paper`}>{busy ? 'Enviando…' : 'Enviar'}</button>
        </div>
      </>) : (
        <div className="mt-2 flex flex-col gap-2">
          {p.cliente === 'enviada' && <CopyMsg text={`Oi! Coloquei uma ideia no painel para vocês verem: "${p.ideia}". Dá para aprovar ou pedir mudança por lá: ${PAINEL}`} />}
          <div className="flex flex-wrap gap-2">
            <button type="button" disabled={dirty} onClick={() => setOpen(true)} className={`${ghost} flex-1`}>{p.cliente ? 'Perguntar de novo' : 'Perguntar ao cliente'}</button>
            {p.cliente === 'enviada' && <button type="button" disabled={busy} onClick={() => send(false)} className={`${ghost} flex-1`}>Tirar do painel dele</button>}
          </div>
          {dirty && <p className="text-[12px] text-navy/70">Salve o rascunho antes de perguntar.</p>}
        </div>
      )}
      {!p.cliente && !open && <p className="mt-1.5 text-[12px] leading-snug text-navy/70">Ele vê só o título, a semana e o que você escrever. A nota e o link continuam seus.</p>}
      {err && <p role="alert" className={`mt-2 text-[13px] font-semibold ${RED}`}>{err}</p>}
    </section>
  )
}

function EnqueteForm({ brand, today, start, onClose, onSaved }) {
  const [titulo, setTitulo] = useState(start?.titulo ?? 'Gravação')
  const [minutos, setMinutos] = useState(start?.minutos ?? 120)
  const [endereco, setEndereco] = useState(start?.endereco ?? '')
  const [ops, setOps] = useState([['', ''], ['', '']])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (n, i, v) => { setOps((o) => o.map((x, k) => (k === n ? x.map((y, j) => (j === i ? v : y)) : x))); setErr('') }
  const full = ops.filter(([d, h]) => d && h).map(([d, h]) => `${d}T${h}`)
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try { onSaved((await api.adminEnquete({ brand: brand.key, titulo: titulo.trim(), minutos, endereco: endereco.trim() || null, opcoes: full })).item) } catch (x) {
      setErr({ options: 'Dê pelo menos 2 horários diferentes.', date: 'Use dias que ainda não passaram, até 4 meses à frente.', text: 'Confira o nome da gravação.' }[x.field] ?? x.message)
      setBusy(false)
    }
  }
  return (
    <Sheet label="Perguntar o horário" onClose={onClose}>
      <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-1 sm:px-6">
          <label className="block"><span className={kicker}>Nome da gravação, o cliente vê</span>
            <input className={`${field} mt-1`} value={titulo} maxLength={80} onChange={(e) => setTitulo(e.target.value)} /></label>
          <fieldset className="mt-3"><legend className={kicker}>Horários que servem para você</legend>
            <ul className="mt-1 flex flex-col gap-2">
              {ops.map(([d, h], n) => (
                <li key={n} className="grid grid-cols-[minmax(0,1fr)_104px] gap-2">
                  <input type="date" aria-label={`Dia da opção ${n + 1}`} min={today} max={addDays(today, 119)} className={field} value={d} onChange={(e) => set(n, 0, e.target.value)} />
                  <input type="time" aria-label={`Horário da opção ${n + 1}`} className={field} value={h} onChange={(e) => set(n, 1, e.target.value)} />
                </li>
              ))}
            </ul>
            {ops.length < 6 && <button type="button" onClick={() => setOps((o) => [...o, ['', '']])} className="mt-1 inline-flex min-h-11 items-center text-[13px] font-semibold text-navy/70">+ Mais um horário</button>}
          </fieldset>
          <label className="mt-2 block"><span className={kicker}>Duração</span>
            <select className={`${field} mt-1`} value={minutos} onChange={(e) => setMinutos(Number(e.target.value))}>{HORAS.map(([m, l]) => <option key={m} value={m}>{l}</option>)}</select></label>
          <label className="mt-3 block"><span className={kicker}>Endereço (opcional)</span>
            <input className={`${field} mt-1`} value={endereco} maxLength={300} onChange={(e) => setEndereco(e.target.value)} /></label>
          <p className="mt-2 text-[12px] leading-snug text-navy/70">O painel confere as gravações e a sua agenda antes de perguntar, e de novo quando você marcar.</p>
        </div>
        <div className="shrink-0 border-t border-navy/[0.08] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
          {err && <p role="alert" className={`mb-2 text-[13px] font-semibold ${RED}`}>{err}</p>}
          <button type="submit" disabled={busy || full.length < 2 || !titulo.trim()} className={`${btn} w-full bg-navy text-paper`}>{busy ? 'Conferindo…' : 'Perguntar ao cliente'}</button>
        </div>
      </form>
    </Sheet>
  )
}

/** One brand's question about the recording's date. */
export function Enquete({ data, brand, reload, onMsg }) {
  const e = data.enquetes.find((x) => x.brand === brand.key)
  const [form, setForm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const close = useCallback(() => setForm(false), [])
  const act = async (fn, text) => {
    setBusy(true)
    setErr('')
    try { const r = await fn(); await reload(); onMsg(r.message ?? text) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const picked = e?.estado === 'respondida' && e.escolha >= 0
  return (
    <section aria-label="Horário da gravação" data-enquete={e?.estado ?? 'nenhuma'} className="mt-5">
      <h2 className="text-[18px] font-extrabold leading-tight">Horário da gravação</h2>
      {!e ? (
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="min-w-[200px] flex-1 text-[12px] leading-snug text-navy/70">Mande alguns horários e o cliente escolhe um pelo painel.</p>
          <button type="button" onClick={() => setForm(true)} className={`${ghost} w-full sm:w-auto`}>Perguntar o horário</button>
        </div>
      ) : (
        <div className={`${card} mt-2 max-w-lg px-3.5 py-3`}>
          <p className="text-[14px] font-bold leading-snug">{e.titulo}</p>
          <p className="text-[12px] text-navy/70">{e.estado === 'aberta' ? 'Esperando o cliente escolher' : picked ? 'O cliente escolheu' : 'Nenhum horário serviu'}</p>
          <ul className="mt-1.5 flex flex-col gap-1 text-[13px]" aria-label="Horários">
            {e.opcoes.map((o, n) => <li key={o} data-escolhido={picked && n === e.escolha ? '' : undefined} className={picked ? (n === e.escolha ? 'font-bold text-[#0B6B48]' : 'text-navy/70') : 'font-semibold'}>{shortWhen(o)}{picked && n === e.escolha && ' ✓'}</li>)}
          </ul>
          {e.comentario && <p className="mt-2 whitespace-pre-line break-words rounded-lg bg-navy/[0.05] px-3 py-2 text-[13px]">{e.comentario}</p>}
          <div className="mt-3 flex flex-col gap-2">
            {picked && <button type="button" disabled={busy} onClick={() => act(() => api.adminEnqueteMarcar(e.id))} className={`${btn} w-full bg-signal text-paper`}>{busy ? 'Marcando…' : 'Marcar gravação'}</button>}
            {e.estado === 'aberta' && <CopyMsg text={`Oi! Para a gravação ("${e.titulo}") tenho estes horários:\n${e.opcoes.map((o) => `• ${shortWhen(o)}`).join('\n')}\nEscolham o melhor no painel: ${PAINEL}`} />}
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={busy} onClick={() => setForm(true)} className={`${ghost} flex-1`}>Outros horários</button>
              <button type="button" disabled={busy} onClick={() => act(() => api.adminEnqueteCancelar(e.id), 'Pergunta retirada do painel do cliente.')} className={`${ghost} flex-1`}>Cancelar pergunta</button>
            </div>
          </div>
          {err && <p role="alert" className={`mt-2 text-[13px] font-semibold ${RED}`}>{err}</p>}
        </div>
      )}
      {form && <EnqueteForm brand={brand} today={data.today} start={e} onClose={close} onSaved={async () => { setForm(false); await reload(); onMsg('Pergunta enviada. O cliente já vê no painel.') }} />}
    </section>
  )
}
