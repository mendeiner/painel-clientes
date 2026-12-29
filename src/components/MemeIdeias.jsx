// 6.9.2 Memes inside Planejamento: ask the PC for a search, judge the ideas, put them in the month's empty weeks.
//   The ideas sit on the page itself, each with its reference's picture. Everything here is Bruno's only; nothing goes to Notion.
//   Which searcher found an idea is shown only after the answer, so the name doesn't influence it.
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, newSendKey } from '../lib/api'
import { full } from '../lib/metrics'
import { card } from './HojeExtras'
import { Player, useClipe } from './Clipe'

const TIPO = { atendimento: 'Atendente e cliente', absurdo: 'Absurdo levado a sério', trabalho: 'Vida de quem trabalha', virada: 'Virada seca', discurso: 'Discurso épico',
  medo: 'Medo em voz alta', pessoa: 'Tipo de pessoa', lista: 'Lista que aumenta', casal: 'Casal e amizade', oficio: 'Mão na massa' }
const POLL = 5000
const MAX_POR_TIPO = 2 // per month, so the memes don't all look the same
const btn = 'inline-flex items-center justify-center rounded-xl h-11 px-4 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const field = 'w-full rounded-xl border border-navy/15 bg-white px-3 h-11 text-[16px] sm:text-[14px] text-navy placeholder:text-navy/50 focus:outline-none focus:border-navy'
const kicker = 'text-[12px] font-semibold text-navy/70'
const RED = 'text-[#C8102E]'
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`
export const open = (b) => b?.estado === 'fila' || b?.estado === 'rodando'

/** One brand's ideas. While a search is open it asks again every few seconds (only with the page visible). field = the list inside the answer. */
export function useIdeas(brand, ask, field) {
  const [state, setState] = useState({ brand: null, data: null, error: false })
  const last = useRef(0)
  const load = useCallback(() => {
    const turn = ++last.current
    return ask(brand).then(
      (data) => turn === last.current && setState({ brand, data, error: false }),
      () => turn === last.current && setState((s) => ({ brand, data: s.brand === brand ? s.data : null, error: true })))
  }, [brand, ask])
  useEffect(() => { if (brand) load(); return () => { last.current++ } }, [brand, load])
  const data = state.brand === brand ? state.data : null
  const waiting = open(data?.busca)
  useEffect(() => {
    if (!waiting) return undefined
    const t = setInterval(() => { if (!document.hidden) load() }, POLL)
    return () => clearInterval(t)
  }, [waiting, load])
  return { data, error: state.brand === brand && state.error, load, patch: (item) => { last.current++; setState((s) => ({ ...s, data: s.data && { ...s.data, [field]: s.data[field].map((i) => (i.id === item.id ? item : i)) } })) } }
}
export const useMemes = (brand) => useIdeas(brand, api.adminMemes, 'ideias')

function statusText(d) {
  const b = d.busca
  if (!b) return null
  if (open(b) && !d.pcLigado) return { text: 'O computador está desligado. A busca começa quando ele ligar.' }
  if (b.estado === 'fila') return b.erro ? { text: `${b.erro} Vai tentar de novo em alguns minutos.` } : { text: 'Na fila. O computador pega em até 2 minutos.', busy: true }
  if (b.estado === 'rodando') return { text: `${b.passos[Math.min(b.passo, b.passos.length - 1)]}… (${Math.min(b.passo + 1, b.passos.length)} de ${b.passos.length})`, busy: true }
  if (b.estado === 'feito') return { text: `"${b.tema}": ${b.resultado ?? 'pronto.'}` }
  return { text: `A busca parou. ${b.erro ?? ''}`, bad: true }
}

export function Status({ data }) {
  const s = statusText(data)
  if (!s) return null
  return (
    <p role="status" data-busca={data.busca.estado} className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-[13px] leading-snug ${s.bad ? 'bg-signal/10' : 'bg-navy/[0.05]'}`}>
      {s.busy && <span aria-hidden="true" className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-navy" />}<span>{s.text}</span>
    </p>
  )
}

function SearchForm({ data, onSearch, onCancel }) {
  const ready = data.buscadores.filter((b) => !b.motivo)
  const [tema, setTema] = useState(data.busca?.tema ?? '')
  const [on, setOn] = useState(ready.map((b) => b.id))
  const [ordem, setOrdem] = useState(data.ordens?.[0]?.id) // ?. : an answer kept from the version before
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const go = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try { await onSearch(tema.trim(), on, ordem) } catch (x) { setErr(x.field === 'text' ? 'Escreva o tema com 3 a 80 letras.' : x.message); setBusy(false) }
  }
  return (
    <form onSubmit={go} aria-label="Buscar memes" className="rounded-2xl border border-navy/10 bg-white px-3.5 py-3">
      <label className="block"><span className={kicker}>Tema</span>
        <input className={`${field} mt-1`} value={tema} maxLength={80} onChange={(e) => setTema(e.target.value)} placeholder="Ex.: pizzaria, atendente e cliente" /></label>
      <p className="mt-1 text-[12px] leading-snug text-navy/70">Diga o tipo de negócio e a situação. Não use o nome do cliente.</p>
      <p className={`${kicker} mt-3`} id="meme-buscador">Buscador</p>
      <div role="group" aria-labelledby="meme-buscador" className="mt-1 grid grid-cols-2 gap-1.5">
        {data.buscadores.map((b) => {
          const sel = on.includes(b.id)
          return (
            <button key={b.id} type="button" data-buscador={b.id} aria-pressed={sel} disabled={Boolean(b.motivo)} onClick={() => setOn(sel ? on.filter((x) => x !== b.id) : [...on, b.id])}
              className={`flex min-h-[52px] flex-col justify-center rounded-xl border px-3 py-1.5 text-left leading-tight ${sel ? 'border-navy bg-navy text-paper' : b.motivo ? 'border-dashed border-navy/25 bg-transparent text-navy/70' : 'border-navy/20 bg-white'}`}>
              <span className="text-[13px] font-semibold">{b.nome}</span><span className={`text-[12px] ${sel ? 'text-paper/80' : 'text-navy/70'}`}>{b.motivo ?? b.sobre}</span>
            </button>
          )
        })}
      </div>
      <details className="mt-1">
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-[13px] font-semibold text-navy/70 underline underline-offset-2">Mais opções</summary>
        <fieldset>
          <legend className={kicker}>Quais vídeos vêm primeiro</legend>
          {(data.ordens ?? []).map((o) => (
            <label key={o.id} className="relative flex min-h-12 items-center gap-2.5 rounded-xl text-[13px] leading-tight focus-within:ring-2 focus-within:ring-navy/40">
              <input type="radio" name="meme-ordem" value={o.id} checked={ordem === o.id} onChange={() => setOrdem(o.id)} className="peer absolute inset-0 h-full min-h-12 w-full cursor-pointer appearance-none rounded-xl focus:outline-none" />
              <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-full border-2 border-navy/40 peer-checked:border-[5px] peer-checked:border-navy" />
              <span><b className="font-semibold">{o.nome}</b><span className="block text-[12px] text-navy/70">{o.sobre}</span></span>
            </label>
          ))}
        </fieldset>
      </details>
      {err && <p role="alert" className={`mt-2 text-[13px] font-semibold ${RED}`}>{err}</p>}
      <div className="mt-3 flex gap-2">
        {onCancel && <button type="button" onClick={onCancel} className={`${btn} flex-1 border border-navy/20 bg-white`}>Cancelar</button>}
        <button type="submit" disabled={busy || tema.trim().length < 3 || !on.length} className={`${btn} flex-1 bg-navy text-paper`}>{busy ? 'Pedindo…' : 'Buscar'}</button>
      </div>
    </form>
  )
}

/** The reference video's picture; tapping it plays the video on the card. */
function Capa({ i, onOpen }) {
  const [broken, setBroken] = useState(false)
  return (
    <button type="button" onClick={onOpen} aria-label="Ver o vídeo de referência" className="relative block h-[128px] w-[72px] shrink-0 overflow-hidden rounded-xl bg-navy/[0.08]">
      {i.capa && !broken && <img src={api.adminMemeCapaUrl(i.id)} alt="" loading="lazy" width="72" height="128" onError={() => setBroken(true)} className="h-full w-full object-cover" />}
      <span aria-hidden="true" className="absolute inset-x-0 bottom-0 bg-navy/75 py-0.5 text-center text-[12px] font-semibold text-paper">▶ Ver</span>
    </button>
  )
}

function Idea({ i, buscadores, onVote, onUse, canUse }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [motivo, setMotivo] = useState(i.motivo ?? '')
  const [playing, setPlaying] = useClipe()
  const vote = async (voto, why) => {
    setBusy(true)
    setErr('')
    try { await onVote(i.id, voto, why) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const pick = (v, label) => (
    <button type="button" aria-pressed={i.voto === v} disabled={busy} onClick={() => vote(i.voto === v ? null : v)}
      className={`${btn} flex-1 border ${i.voto === v ? 'border-navy bg-navy text-paper' : 'border-navy/20 bg-white'}`}>{label}</button>
  )
  const found = i.buscador && buscadores.find((b) => b.id === i.buscador)?.nome
  const ref = i.refs[0]
  return (
    <li data-ideia={i.id} className={`${card} flex flex-col px-3.5 py-3`}>
      {playing && <Player links={i.refs.map((r) => r.link)} onClose={() => setPlaying(false)} />}
      <div className="flex gap-3">
        {!playing && <Capa i={i} onOpen={() => setPlaying(true)} />}
        <div className="min-w-0 flex-1">
          <p className={kicker}>{TIPO[i.tipo]} · {i.segundos} s</p>
          <h3 className="mt-0.5 break-words text-[15px] font-bold leading-snug">{i.gancho}</h3>
          <p className="mt-1.5 text-[12px] leading-snug text-navy/70">Referência{ref.views !== null && ` com ${full(ref.views)} views`}{found && ` · achada no ${found}`}</p>
        </div>
      </div>
      <ol className="mt-2.5 flex flex-col gap-1 text-[13px] leading-snug">
        {i.falas.map((f, n) => <li key={n} className="break-words">{f}</li>)}
        <li className="break-words font-semibold">{i.virada}</li>
      </ol>
      <p className="mt-1.5 text-[12px] leading-snug text-navy/70">Precisa: {i.precisa}</p>
      <div className="mt-auto pt-2.5">
        {err && <p role="alert" className={`mb-1 text-[13px] font-semibold ${RED}`}>{err}</p>}
        {i.usada ? <p className="text-[13px] font-semibold text-[#0B6B48]">Já está no plano ✓</p> : (
          <div className="flex flex-wrap gap-2">
            {pick(true, 'Gostei')}{pick(false, 'Não gostei')}
            {i.voto === true && <button type="button" disabled={!canUse} onClick={() => onUse(i)} className={`${btn} w-full bg-navy text-paper`}>{canUse ? 'Usar numa semana' : 'As semanas deste mês já passaram'}</button>}
          </div>
        )}
        {i.voto !== null && !i.usada && (
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); vote(i.voto, motivo.trim() || null) }}>
            <input aria-label="Por quê?" className={field} value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} placeholder="Por quê? (opcional)" />
            <button type="submit" disabled={busy || motivo.trim() === (i.motivo ?? '')} className={`${btn} border border-navy/20 bg-white`}>{i.motivo && motivo.trim() === i.motivo ? 'Salvo' : 'Salvar'}</button>
          </form>
        )}
      </div>
    </li>
  )
}

/** Liked ideas → the weeks with no meme, oldest week first, at most 2 of a kind among them. */
export function fillPlan(ideias, weeks) {
  const kinds = {}
  const picked = []
  for (const i of ideias.filter((x) => x.voto === true && !x.usada)) {
    if (picked.length === weeks.length) break
    if ((kinds[i.tipo] ?? 0) >= MAX_POR_TIPO) continue
    kinds[i.tipo] = (kinds[i.tipo] ?? 0) + 1
    picked.push(i)
  }
  return picked.map((i, n) => [weeks[n], i])
}
export const memePiece = (i, brand, semana) => ({ id: newSendKey().slice(0, 16), brand, semana, formato: 'meme', ideia: i.gancho, nota: i.nota, link: i.refs[0].link,
  origem: `ideia:${i.id}`, dia: null, hora: null, material: null })

const grid = 'grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3'

/** The Memes part of the Planejamento page. emptyWeeks = this month's weeks, not over, without a meme. */
export function Memes({ memes, brand, emptyWeeks, canUse, onUse, onFilled }) {
  const { data, load, patch, error } = memes
  const [form, setForm] = useState(false)
  const [filling, setFilling] = useState(false)
  const [err, setErr] = useState('')
  const wrap = (children) => <section aria-label="Memes" className="mt-5 flex flex-col gap-2.5">{children}</section>
  if (!data) return wrap(<p className="text-[13px] text-navy/70">{error ? 'Memes: não foi possível carregar agora.' : 'Carregando memes…'}</p>)
  const searching = open(data.busca)
  const showForm = !searching && (form || !data.ideias.length)
  const rank = (i) => (i.usada ? 2 : i.voto === null ? 0 : i.voto ? 1 : 3)
  const list = data.ideias.filter((i) => i.voto !== false).sort((a, b) => rank(a) - rank(b))
  const no = data.ideias.filter((i) => i.voto === false)
  const news = list.filter((i) => i.voto === null && !i.usada).length
  const liked = list.filter((i) => i.voto === true && !i.usada).length
  const fill = fillPlan(data.ideias, emptyWeeks)
  const search = async (tema, buscadores, ordem) => { await api.adminMemesBuscar(brand.key, tema, buscadores, ordem); setForm(false); await load() }
  const vote = async (id, voto, motivo) => { patch((await api.adminMemeVoto(id, voto, motivo)).item); load().catch(() => {}) } // load: the scoreboard
  const fillAll = async () => {
    setFilling(true)
    setErr('')
    let done = 0
    try {
      for (const [w, i] of fill) { await api.adminPlano(memePiece(i, brand.key, w)); done++ }
      onFilled(done)
    } catch (x) {
      setErr(`${done ? `${plural(done, 'meme entrou', 'memes entraram')} no plano. ` : ''}${x.message}`)
      await load()
    }
    setFilling(false)
  }
  const props = { buscadores: data.buscadores, onVote: vote, onUse, canUse }
  return wrap(<>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="min-w-[150px] flex-1">
        <h2 className="text-[18px] font-extrabold leading-tight">Memes</h2>
        <p data-n="memes" className="text-[12px] leading-snug text-navy/70">
          {news || liked ? [news && plural(news, 'ideia para escolher', 'ideias para escolher'), liked && plural(liked, 'guardada', 'guardadas')].filter(Boolean).join(' · ') : 'O computador procura e escreve ideias para você'}
        </p>
      </div>
      {fill.length > 0 && <button type="button" disabled={filling} onClick={fillAll} className={`${btn} w-full bg-navy text-paper sm:w-auto`}>{filling ? 'Colocando…' : `Pôr ${plural(fill.length, 'ideia', 'ideias')} nas semanas vazias`}</button>}
      {!searching && !showForm && <button type="button" onClick={() => setForm(true)} className={`${btn} w-full border border-navy/20 bg-white sm:w-auto`}>Buscar mais memes</button>}
    </div>
    {err && <p role="alert" className={`text-[13px] font-semibold ${RED}`}>{err}</p>}
    <Status data={data} />
    {error && <p className="text-[12px] text-navy/70">Sem resposta agora. Mostrando o que já tinha chegado.</p>}
    {showForm && <div className="max-w-lg"><SearchForm data={data} onSearch={search} onCancel={data.ideias.length ? () => setForm(false) : null} /></div>}
    {data.placar?.length > 0 && <p data-n="placar" className="text-[12px] leading-snug text-navy/70">Você gostou de: {data.placar.map((p) => `${p.gostou} de ${p.total} do ${p.nome}`).join(' · ')}</p>}
    {list.length > 0 && <ul aria-label="Ideias de memes" className={grid}>{list.map((i) => <Idea key={i.id} i={i} {...props} />)}</ul>}
    {no.length > 0 && (
      <details>
        <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-[13px] font-semibold text-navy/70 underline underline-offset-2">Não gostei ({no.length})</summary>
        <ul aria-label="Não gostei" className={`mt-1 ${grid}`}>{no.map((i) => <Idea key={i.id} i={i} {...props} />)}</ul>
      </details>
    )}
  </>)
}
