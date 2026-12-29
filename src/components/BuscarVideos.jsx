// 6.9.2.9 Every kind of search for videos, and the ready ones (Ideias page). The PC does the search; this only asks.
import { useState } from 'react'
import { api } from '../lib/api'
import Sheet from './Sheet'

const RED = 'text-[#C8102E]'
const pill = (on) => `h-11 rounded-full border px-3.5 text-[13px] font-semibold ${on ? 'border-navy bg-navy text-paper' : 'border-navy/20 bg-white'}`
const ERRO = { link: { criador: 'Cole o link do perfil no TikTok ou YouTube, ou escreva @nome. O Instagram não deixa ler sem login.', x: 'Cole o link de um vídeo do TikTok.' },
  text: { hashtag: 'Escreva uma hashtag só, sem espaços.', x: 'Escreva de 3 a 80 letras.' } }

/** A switch: this ready search runs every morning. */
function TodoDia({ p, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={p.auto} aria-label={`Todo dia: ${p.nome}`} onClick={() => onChange(!p.auto)} className="inline-flex h-11 shrink-0 items-center gap-2 text-[12px] font-semibold text-navy/70">
      Todo dia
      <span aria-hidden="true" className={`flex h-6 w-10 items-center rounded-full p-0.5 transition ${p.auto ? 'justify-end bg-navy' : 'justify-start bg-navy/25'}`}><span className="h-5 w-5 rounded-full bg-paper" /></span>
    </button>
  )
}

export default function BuscarVideos({ data, onClose, onAsked, onProntas }) {
  const [tipo, setTipo] = useState(data.tipos[0].id)
  const [alvo, setAlvo] = useState('')
  const [cat, setCat] = useState(data.categorias[0].id)
  const [guardar, setGuardar] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const t = data.tipos.find((x) => x.id === tipo)
  const what = tipo === 'alta' ? cat : alvo.trim()
  const go = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await api.adminVideosBuscar(tipo, what)
      if (guardar) onProntas((await api.adminBuscaPronta(tipo, what, false)).prontas)
      onAsked()
    } catch (x) {
      setErr(ERRO[x.field] ? ERRO[x.field][tipo] ?? ERRO[x.field].x : x.message)
      setBusy(false)
    }
  }
  const change = async (fn) => { setErr(''); try { onProntas((await fn()).prontas) } catch (x) { setErr(x.message) } }
  return (
    <Sheet label="Buscar vídeos" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-1 sm:px-6">
        <form onSubmit={go} aria-label="Nova busca">
          <div role="group" aria-label="Tipo de busca" className="flex flex-wrap gap-1.5">
            {data.tipos.map((x) => <button key={x.id} type="button" aria-pressed={tipo === x.id} onClick={() => { setTipo(x.id); setErr('') }} className={pill(tipo === x.id)}>{x.nome}</button>)}
          </div>
          <p className="mt-3 text-[13px] text-navy/70">{t.sobre}</p>
          {tipo === 'alta' ? (
            <div role="group" aria-label="Assunto" className="mt-2 flex flex-wrap gap-1.5">
              {data.categorias.map((c) => <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)} className={pill(cat === c.id)}>{c.nome}</button>)}
            </div>
          ) : (
            <input aria-label={t.nome} value={alvo} maxLength={500} autoCapitalize="none" onChange={(e) => { setAlvo(e.target.value); setErr('') }} placeholder={t.campo}
              className="mt-2 h-12 w-full rounded-xl border border-navy/15 bg-white px-3 text-[16px] placeholder:text-navy/50 focus:border-navy focus:outline-none" />
          )}
          {err && <p role="alert" className={`mt-2 text-[13px] font-semibold ${RED}`}>{err}</p>}
          <label className="mt-1 flex min-h-11 items-center gap-2.5 text-[13px]"><input type="checkbox" checked={guardar} onChange={(e) => setGuardar(e.target.checked)} className="h-5 w-5 accent-navy" />Guardar nas buscas prontas</label>
          <button type="submit" disabled={busy || !what} className="mt-1 h-12 w-full rounded-xl bg-navy text-[14px] font-semibold text-paper disabled:opacity-50">{busy ? 'Pedindo…' : 'Buscar'}</button>
        </form>
        <h3 className="mt-6 text-[15px] font-extrabold">Buscas prontas</h3>
        <p className="text-[12px] leading-snug text-navy/70">As de todo dia rodam de manhã, se houver poucos vídeos para escolher.</p>
        <ul aria-label="Buscas prontas" className="mt-1 divide-y divide-navy/[0.08]">
          {data.prontas.map((p) => (
            <li key={p.id} data-pronta={p.id} className="flex flex-wrap items-center gap-x-4">
              <span className="min-w-[130px] flex-1 break-words py-1.5 text-[13px] font-semibold">{p.nome}</span>
              <TodoDia p={p} onChange={(auto) => change(() => api.adminBuscaPronta(p.tipo, p.alvo, auto))} />
              <button type="button" aria-label={`Apagar a busca: ${p.nome}`} onClick={() => change(() => api.adminBuscaProntaApagar(p.id))} className="h-11 text-[12px] font-semibold text-navy/70 underline underline-offset-2">Apagar</button>
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  )
}
