// 6.11 on the client's first screen, only when Bruno asked something: an idea to approve before it is recorded, or a time to choose for a
//   recording. An answer can be changed until Bruno acts on it. Nothing asked = nothing on the screen.
import { useState } from 'react'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { shortWhen } from '../lib/avisos'
import { addDays, weekRange } from '../lib/dates'
import { duration } from '../lib/detail'
import BrandLogo from './BrandLogo'

const btn = 'inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-[13px] font-semibold active:scale-[0.98] transition disabled:opacity-50'
const FORMATO = { reel: 'Reel', meme: 'Meme', feed: 'Feed' }

/** "Mudar algo" / "Nenhum serve": the client has to say what. */
function Texto({ label, hint, send, cancel, busy }) {
  const [t, setT] = useState('')
  return (
    <form onSubmit={(e) => { e.preventDefault(); send(t.trim()) }} className="mt-2.5">
      <label className="block"><span className="text-[13px] font-semibold">{label}</span>
        <textarea autoFocus value={t} maxLength={500} onChange={(e) => setT(e.target.value)} placeholder={hint}
          className="mt-1 min-h-[84px] w-full rounded-xl border border-navy/20 bg-paper px-3 py-2.5 text-[16px] placeholder:text-navy/50 focus:border-navy focus:outline-none sm:text-[14px]" /></label>
      <div className="mt-2 flex gap-2">
        <button type="button" onClick={cancel} disabled={busy} className={`${btn} flex-1 border border-navy/20`}>Voltar</button>
        <button type="submit" disabled={busy || !t.trim()} className={`${btn} flex-1 bg-navy text-paper`}>{busy ? 'Enviando…' : 'Enviar'}</button>
      </div>
    </form>
  )
}

function Ask({ brand, kicker, title, children }) {
  return (
    <li className="rounded-2xl border border-navy/10 bg-paper px-3.5 py-3">
      <p className="flex items-center gap-1.5 text-[12px] font-semibold text-navy/70">{brand && <BrandLogo brand={brand} size={18} label />}{kicker}</p>
      <h3 className="mt-0.5 break-words text-[15px] font-bold leading-snug">{title}</h3>
      {children}
    </li>
  )
}

function Ideia({ i, brand, answer, busy }) {
  const [mode, setMode] = useState(null) // null | 'texto' | 'mudar' (an answered one, opened again)
  const done = i.estado !== 'enviada' && mode === null
  const say = async (resposta, comentario) => { if (await answer({ tipo: 'ideia', id: i.id, resposta, ...(comentario ? { comentario } : {}) })) setMode(null) }
  return (
    <Ask brand={brand} kicker={`Ideia de ${FORMATO[i.formato]} · ${i.dia ? shortWhen(i.dia) : weekRange(i.semana, addDays(i.semana, 6))}`} title={i.titulo}>
      {i.texto && <p className="mt-1 whitespace-pre-line break-words text-[14px] leading-snug text-navy/80">{i.texto}</p>}
      {done ? (
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-3">
          <p className="text-[13px] font-semibold">{i.estado === 'aprovada' ? <span className="text-[#0B6B48]">Você aprovou ✓</span> : <>Você pediu: <span className="font-medium">{i.comentario}</span></>}</p>
          <button type="button" onClick={() => setMode('mudar')} className="min-h-11 text-[13px] font-semibold text-navy/70 underline underline-offset-2">Mudar resposta</button>
        </div>
      ) : mode === 'texto' ? <Texto label="O que você mudaria?" hint="Ex.: prefiro sem mostrar o preço" send={(t) => say('ajuste', t)} cancel={() => setMode(null)} busy={busy} /> : (
        <div className="mt-2.5 flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={() => say('aprovada')} className={`${btn} flex-[1_0_auto] bg-navy text-paper`}>Gostei, pode fazer</button>
          <button type="button" disabled={busy} onClick={() => setMode('texto')} className={`${btn} flex-[1_0_auto] border border-navy/20`}>Mudar algo</button>
        </div>
      )}
    </Ask>
  )
}

function Horario({ e, brand, answer, busy }) {
  const [mode, setMode] = useState(null)
  const done = e.estado === 'respondida' && mode === null
  const say = async (opcao, comentario) => { if (await answer({ tipo: 'enquete', id: e.id, opcao, ...(comentario ? { comentario } : {}) })) setMode(null) }
  return (
    <Ask brand={brand} kicker={`Escolha o horário da gravação · ${duration(e.minutos)}`} title={e.titulo}>
      {e.endereco && <p className="mt-0.5 break-words text-[13px] text-navy/70">{e.endereco}</p>}
      {done ? (
        <>
          <p className="mt-1.5 text-[14px] font-semibold">{e.escolha >= 0 ? <>Você escolheu {shortWhen(e.opcoes[e.escolha])}</> : <>Nenhum serviu: <span className="font-medium">{e.comentario}</span></>}</p>
          <div className="flex flex-wrap items-center justify-between gap-x-3">
            <p className="text-[13px] text-navy/70">{e.escolha >= 0 ? 'O Bruno ainda vai confirmar.' : 'O Bruno vai mandar outros.'}</p>
            <button type="button" onClick={() => setMode('mudar')} className="min-h-11 text-[13px] font-semibold text-navy/70 underline underline-offset-2">Mudar resposta</button>
          </div>
        </>
      ) : mode === 'texto' ? <Texto label="Que dias e horários servem para você?" hint="Ex.: terça ou quinta, de manhã" send={(t) => say(-1, t)} cancel={() => setMode(null)} busy={busy} /> : (
        <div className="mt-2.5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {e.opcoes.map((o, n) => <button key={o} type="button" data-opcao={n} disabled={busy} onClick={() => say(n)} className={`${btn} border border-navy bg-paper text-[14px] font-bold`}>{shortWhen(o)}</button>)}
          <button type="button" disabled={busy} onClick={() => setMode('texto')} className={`${btn} border border-navy/20 text-navy/75`}>Nenhum serve</button>
        </div>
      )}
    </Ask>
  )
}

export default function Combinar({ b }) {
  const { data } = useApi(() => api.combinar(), [])
  const [now, setNow] = useState(null) // the lists after an answer
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // { text, bad }
  const shown = now ?? data
  const ideias = b.visible(shown?.ideias ?? [])
  const enquetes = b.visible(shown?.enquetes ?? [])
  if (!ideias.length && !enquetes.length && !msg) return null
  const answer = async (body) => {
    setBusy(true)
    setMsg(null)
    try {
      const r = await api.combinarResponder(body)
      setNow(r)
      setMsg({ text: r.message })
      return true
    } catch (x) { setMsg({ text: x.message, bad: true }); return false } finally { setBusy(false) }
  }
  const brandOf = (x) => (b.multi ? b.byKey[x.brand] ?? null : null)
  return (
    <section aria-labelledby="combinar-titulo" className="px-4 pb-4">
      <h2 id="combinar-titulo" className="pb-1.5 text-[14px] font-bold">O Bruno quer saber</h2>
      <ul className="grid items-start gap-2 xl:grid-cols-2">
        {enquetes.map((e) => <Horario key={e.id} e={e} brand={brandOf(e)} answer={answer} busy={busy} />)}
        {ideias.map((i) => <Ideia key={i.id} i={i} brand={brandOf(i)} answer={answer} busy={busy} />)}
      </ul>
      {msg && <p role={msg.bad ? 'alert' : 'status'} className={`mt-2 rounded-xl px-3 py-2.5 text-[13px] font-semibold ${msg.bad ? 'bg-signal/10' : 'bg-[#17A673]/[0.14]'}`}>{msg.text}</p>}
    </section>
  )
}
