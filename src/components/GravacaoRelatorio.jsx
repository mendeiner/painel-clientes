// 6.9.2.10 The recording's page (/admin/item/:id): when, where, what to bring and everything that will be filmed that day, with the way
//   into the shooting mode (pages/AdminGravar.jsx). "Escolher o que gravar" ties drafts of the plan to it, in the panel only.
import { useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import { hhmm } from '../lib/dates'
import { duration, mapsUrl } from '../lib/detail'
import { comCapa } from './Banco'
import { card } from './HojeExtras'
import Sheet from './Sheet'

export const FORMATO = { reel: 'Reel', meme: 'Meme', feed: 'Feed' }
const btn = 'inline-flex h-11 items-center justify-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-50'
const h2 = 'text-[13px] font-bold'
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`

/** The idea's picture; without one, its format on navy, so every row keeps the same shape. */
export function Quadro({ i, className = 'h-[72px] w-[46px]' }) {
  const [gone, setGone] = useState(false)
  return comCapa(i.origem) && !gone
    ? <img data-capa src={api.adminIdeiaCapaUrl(i.origem)} alt="" loading="lazy" onError={() => setGone(true)} className={`shrink-0 rounded-lg bg-navy/10 object-cover ${className}`} />
    : <span aria-hidden="true" className={`grid shrink-0 place-items-center rounded-lg bg-navy text-[12px] font-semibold text-paper ${className}`}>{FORMATO[i.formato] ?? '·'}</span>
}

function Escolher({ r, onSaved, onClose }) {
  const [on, setOn] = useState(() => new Set(r.escolha.filter((e) => e.aqui).map((e) => e.id)))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const por = r.escolha.filter((e) => !e.aqui && on.has(e.id)).map((e) => e.id)
  const tirar = r.escolha.filter((e) => e.aqui && !on.has(e.id)).map((e) => e.id)
  const flip = (id) => setOn((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n })
  const save = async () => {
    if (!por.length && !tirar.length) return onClose()
    setBusy(true)
    try { onSaved(await api.adminGravarEscolher(r.id, por, tirar)) } catch (e) { setErr(e.message); setBusy(false) }
  }
  return (
    <Sheet wide label="Escolher o que gravar" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-1 sm:px-6">
        <ul aria-label="Rascunhos desta marca" className="grid gap-1.5 sm:grid-cols-2">
          {r.escolha.map((e) => {
            const sel = on.has(e.id)
            return (
              <li key={e.id}>
                <button type="button" aria-pressed={sel} data-escolha={e.id} onClick={() => flip(e.id)} className={`flex w-full items-center gap-3 rounded-2xl border p-2 text-left transition ${sel ? 'border-navy bg-navy/[0.06]' : 'border-navy/15 bg-white'}`}>
                  <Quadro i={e} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 break-words text-[14px] font-semibold leading-snug">{e.titulo}</span>
                    <span className="mt-0.5 block text-[12px] leading-snug text-navy/70">{FORMATO[e.formato]} · semana de {dm(e.semana)}{e.temMaterial && ' · já tem material'}</span>
                    {e.outra && <span className="block text-[12px] font-semibold leading-snug text-[#C8102E]">Já está na gravação de {dm(e.outra)}</span>}
                  </span>
                  <span aria-hidden="true" className={`grid h-7 w-7 shrink-0 place-items-center rounded-full border text-[14px] font-bold ${sel ? 'border-navy bg-navy text-paper' : 'border-navy/30 text-transparent'}`}>✓</span>
                </button>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="shrink-0 border-t border-navy/[0.08] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
        {err && <p role="alert" className="mb-2 text-[13px] font-semibold text-[#C8102E]">{err}</p>}
        <button type="button" disabled={busy} onClick={save} className={`${btn} w-full bg-navy text-paper`}>{busy ? 'Salvando…' : on.size ? `Gravar ${on.size === 1 ? 'esta ideia' : `estas ${on.size} ideias`}` : 'Salvar sem nenhuma'}</button>
      </div>
    </Sheet>
  )
}

function Itens({ r }) {
  return (
    <ul aria-label="O que gravar" className="mt-1">
      {r.itens.map((i) => (
        <li key={i.id} data-item={i.id} className="flex items-center gap-1 border-t border-navy/[0.07] first:border-0">
          <Link to={`/admin/gravar/${r.id}?em=${i.id}`} className="flex min-h-[88px] min-w-0 flex-1 items-center gap-3 py-2">
            <Quadro i={i} />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 break-words text-[14px] font-semibold leading-snug">{i.titulo}</span>
              {i.nota && <span className="mt-0.5 line-clamp-2 break-words text-[13px] leading-snug text-navy/75">{i.nota}</span>}
              <span className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12px] leading-snug text-navy/70">
                <span className={`rounded-md px-1.5 py-1 font-semibold leading-none ${i.feito ? 'bg-[#0B6B48]/10 text-[#0B6B48]' : 'bg-navy/[0.06] text-navy'}`}>{i.feito ? 'Gravado ✓' : 'Falta'}</span>
                {[FORMATO[i.formato], i.quando ? `sai ${dm(i.quando)}` : null].filter(Boolean).join(' · ')}
              </span>
            </span>
          </Link>
          {i.de === 'post' && <Link to={`/admin/item/${i.id}`} aria-label={`Abrir o post ${i.titulo}`} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center px-1.5 text-[12px] font-semibold underline underline-offset-2">Post</Link>}
        </li>
      ))}
    </ul>
  )
}

export default function GravacaoRelatorio({ r, onChange }) {
  const [choosing, setChoosing] = useState(false)
  const [presas, setPresas] = useState([]) // on their way to Notion when Bruno saved: not changed
  const minutes = r.start?.length > 10 && r.end?.length > 10 ? Math.round((Date.parse(r.end) - Date.parse(r.start)) / 60000) : 0
  const n = r.itens.length
  const done = r.itens.filter((i) => i.feito).length
  const escolher = r.escolha?.length > 0 && <button type="button" onClick={() => setChoosing(true)} className={`${btn} border border-navy/20 bg-white`}>Escolher o que gravar</button>
  return (
    <div className="mt-3 flex max-w-2xl flex-col gap-3">
      <section aria-label="Quando e onde" className={`${card} px-3 py-2.5 text-[14px]`}>
        <p><b className="font-semibold">{r.start ? shortWhen(r.start) : 'Sem data'}</b>{minutes > 0 && ` – ${hhmm(r.end)} · ${duration(minutes)}`}</p>
        {r.address && <p className="mt-1 break-words">{r.address}</p>}
        <div className="mt-2 flex flex-wrap gap-2">
          {r.address && <a href={mapsUrl(r.address)} target="_blank" rel="noreferrer" className={`${btn} border border-navy/20`}>Mapa ↗</a>}
          <a href={r.notionUrl} target="_blank" rel="noreferrer" className={`${btn} border border-navy/20`}>Notion ↗</a>
        </div>
      </section>
      {n > 0 && (
        <Link to={`/admin/gravar/${r.id}`} className="flex min-h-14 items-center justify-center rounded-2xl bg-signal px-4 text-[17px] font-extrabold text-paper transition active:scale-[0.98]">
          {done === n ? 'Rever o que foi gravado' : done ? `Continuar gravação · faltam ${n - done}` : 'Começar gravação'}
        </Link>
      )}
      <section aria-label="O que gravar" className={`${card} px-3 py-2.5`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className={h2}>O que gravar · {n}{done > 0 && <span className="font-semibold text-navy/70"> · {done} {done === 1 ? 'gravado' : 'gravados'}</span>}</h2>
          {n > 0 && escolher}
        </div>
        {presas.length > 0 && <p role="alert" className="mt-1.5 rounded-xl bg-signal/10 px-3 py-2 text-[13px] leading-snug"><b className="font-semibold">Não mudou: {presas.join(', ')}.</b> Está indo para o Notion ou já é um post. Se faltar aqui, escolha a gravação na página dele no Notion.</p>}
        {n > 0 ? <Itens r={r} /> : (
          <>
            <p className="mt-1 text-[13px] text-navy/75">{escolher ? 'Nada escolhido ainda. Escolha entre os rascunhos desta marca.' : r.escolha ? 'Esta marca ainda não tem rascunhos. Crie as peças no Planejamento e escolha aqui.' : 'Nada foi ligado a esta gravação.'}</p>
            {r.escolha && <div className="mt-2">{escolher || <Link to="/admin/planejamento" className={`${btn} border border-navy/20 bg-white`}>Abrir o Planejamento</Link>}</div>}
          </>
        )}
      </section>
      {r.checklist.length > 0 && (
        <section className={`${card} px-3 py-2.5`}><h2 className={h2}>Para o dia</h2>
          <ul className="mt-1 list-disc pl-5 text-[14px] leading-relaxed">{r.checklist.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </section>
      )}
      {choosing && <Escolher r={r} onClose={() => setChoosing(false)} onSaved={(x) => { setChoosing(false); setPresas(x.presas); onChange({ itens: x.itens, escolha: x.escolha }) }} />}
    </div>
  )
}
