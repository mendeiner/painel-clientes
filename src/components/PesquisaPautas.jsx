// 6.9.6 Pesquisa da semana inside Planejamento: the PC reads what people ask and type, and writes pautas with the proof beside them.
//   Bruno says yes / no; a chosen one opens the new-piece form ready. Bruno's only: nothing here goes to Notion or to a client.
import { useState } from 'react'
import { Link } from 'react-router'
import { api, newSendKey } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import { VerClipe } from './Clipe'
import { card } from './HojeExtras'
import { Status, open, useIdeas } from './MemeIdeias'

const FONTE = { casa: 'Da casa', pergunta: 'Pergunta', busca: 'Buscam', video: 'Vídeo', alta: 'Em alta' }
const btn = 'inline-flex items-center justify-center rounded-xl h-11 px-4 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const field = 'w-full rounded-xl border border-navy/15 bg-white px-3 h-11 text-[16px] sm:text-[14px] text-navy placeholder:text-navy/50 focus:outline-none focus:border-navy'
const kicker = 'text-[12px] font-semibold text-navy/70'
const RED = 'text-[#C8102E]'
const link = 'inline-flex min-h-11 items-center text-[13px] font-semibold text-navy/70 underline underline-offset-2'
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`

export const usePesquisa = (brand) => useIdeas(brand, api.adminPesquisa, 'pautas')
export const pautaPiece = (p, brand, semana) => ({ id: newSendKey().slice(0, 16), brand, semana, formato: p.formato, ideia: p.titulo, nota: p.nota,
  link: p.fontes.find((f) => f.link)?.link ?? null, origem: `pauta:${p.id}`, dia: null, hora: null, material: null })

function Fonte({ f }) {
  const text = <><span className="font-semibold">{FONTE[f.tipo]}:</span> {f.texto}{f.numero && <span className="text-navy/70"> · {f.numero}</span>}</>
  return (
    <li className="text-[12px] leading-snug break-words">
      {f.link ? <a href={f.link} target="_blank" rel="noreferrer" className="flex min-h-10 items-center py-1 underline decoration-navy/30 underline-offset-2"><span className="min-w-0">{text}</span></a> : <span className="block py-1.5">{text}</span>}
      <VerClipe link={f.link} />
    </li>
  )
}

function Pauta({ p, onVote, onUse, canUse }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [motivo, setMotivo] = useState(p.motivo ?? '')
  const vote = async (voto, why) => {
    setBusy(true)
    setErr('')
    try { await onVote(p.id, voto, why) } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const pick = (v, label) => (
    <button type="button" aria-pressed={p.voto === v} disabled={busy} onClick={() => vote(p.voto === v ? null : v)}
      className={`${btn} flex-1 border ${p.voto === v ? 'border-navy bg-navy text-paper' : 'border-navy/20 bg-white'}`}>{label}</button>
  )
  return (
    <li data-pauta={p.id} className={`${card} flex flex-col px-3.5 py-3`}>
      <p className={kicker}>{p.formato === 'reel' ? 'Reel' : 'Feed'}</p>
      <h3 className="mt-0.5 break-words text-[15px] font-bold leading-snug">{p.titulo}</h3>
      <p className="mt-1 text-[13px] leading-snug text-navy/70">{p.porque}</p>
      <ol className="mt-2.5 flex flex-col gap-1 text-[13px] leading-snug">
        <li className="break-words font-semibold">{p.gancho}</li>
        {p.roteiro.map((r, n) => <li key={n} className="break-words">{r}</li>)}
        <li className="break-words font-semibold">{p.chamada}</li>
      </ol>
      <ul aria-label="De onde veio" className="mt-2 border-t border-navy/[0.08] pt-1">{p.fontes.map((f, n) => <Fonte key={n} f={f} />)}</ul>
      <div className="mt-auto pt-2">
        {err && <p role="alert" className={`mb-1 text-[13px] font-semibold ${RED}`}>{err}</p>}
        {p.usada ? <p className="text-[13px] font-semibold text-[#0B6B48]">Já está no plano ✓</p> : (
          <div className="flex flex-wrap gap-2">
            {pick(true, 'Gostei')}{pick(false, 'Não gostei')}
            {p.voto === true && <button type="button" disabled={!canUse} onClick={() => onUse(p)} className={`${btn} w-full bg-navy text-paper`}>{canUse ? 'Usar numa semana' : 'As semanas deste mês já passaram'}</button>}
          </div>
        )}
        {p.voto !== null && !p.usada && (
          <form className="mt-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); vote(p.voto, motivo.trim() || null) }}>
            <input aria-label="Por quê?" className={field} value={motivo} maxLength={200} onChange={(e) => setMotivo(e.target.value)} placeholder="Por quê? (opcional)" />
            <button type="submit" disabled={busy || motivo.trim() === (p.motivo ?? '')} className={`${btn} border border-navy/20 bg-white`}>{p.motivo && motivo.trim() === p.motivo ? 'Salvo' : 'Salvar'}</button>
          </form>
        )}
      </div>
    </li>
  )
}

function Check({ on, busy, onChange }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[13px] font-semibold">
      <input type="checkbox" checked={on} disabled={busy} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-[#01224D]" />Repetir toda segunda
    </label>
  )
}

function Form({ data, onSearch, onCancel }) {
  const [tema, setTema] = useState(data.tema ?? '')
  const [semanal, setSemanal] = useState(data.semanal || data.tema === null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const go = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try { await onSearch(tema.trim(), semanal) } catch (x) { setErr(x.field === 'text' ? 'Escreva o tema com 3 a 80 letras.' : x.message); setBusy(false) }
  }
  return (
    <form onSubmit={go} aria-label="Fazer pesquisa" className="max-w-lg rounded-2xl border border-navy/10 bg-white px-3.5 py-3">
      <label className="block"><span className={kicker}>Tema</span>
        <input className={`${field} mt-1`} value={tema} maxLength={80} onChange={(e) => setTema(e.target.value)} placeholder="Ex.: pizzaria" /></label>
      <p className="mt-1 text-[12px] leading-snug text-navy/70">Uma ou duas palavras que o cliente final digitaria. Não use o nome do cliente. O computador também olha o que esta marca já postou e planejou.</p>
      {/\bmemes?\b/i.test(tema) && <p className="mt-1 text-[13px] font-semibold leading-snug">Quer piada? Use Memes, logo abaixo. A pesquisa procura dúvidas e assuntos.</p>}
      <Check on={semanal} busy={busy} onChange={setSemanal} />
      {err && <p role="alert" className={`mt-1 text-[13px] font-semibold ${RED}`}>{err}</p>}
      <div className="mt-2 flex gap-2">
        {onCancel && <button type="button" onClick={onCancel} className={`${btn} flex-1 border border-navy/20 bg-white`}>Cancelar</button>}
        <button type="submit" disabled={busy || tema.trim().length < 3} className={`${btn} flex-1 bg-navy text-paper`}>{busy ? 'Pedindo…' : 'Pesquisar'}</button>
      </div>
    </form>
  )
}

const grid = 'grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3'

export function Pesquisa({ pesquisa, brand, canUse, onUse }) {
  const { data, load, patch, error } = pesquisa
  const [form, setForm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const wrap = (children) => <section aria-label="Pesquisa da semana" className="mt-5 flex flex-col gap-2.5">{children}</section>
  if (!data) return wrap(<p className="text-[13px] text-navy/70">{error ? 'Pesquisa: não foi possível carregar agora.' : 'Carregando pesquisa…'}</p>)
  const searching = open(data.busca)
  const showForm = !searching && (form || !data.pautas.length)
  const rank = (p) => (p.usada ? 2 : p.voto === null ? 0 : 1)
  // no answer and from a search before the last one: out of the way, so the page follows what the brand does now
  const old = data.pautas.filter((p) => p.voto === null && !p.usada && data.relatorio && Date.parse(p.at) < Date.parse(data.relatorio.at) - 6e5)
  const list = data.pautas.filter((p) => p.voto !== false && !old.includes(p)).sort((a, b) => rank(a) - rank(b))
  const no = data.pautas.filter((p) => p.voto === false)
  const news = list.filter((p) => p.voto === null && !p.usada).length
  const search = async (tema, semanal) => { await api.adminPesquisaBuscar(brand.key, tema, semanal); setForm(false); await load() }
  const vote = async (id, voto, motivo) => patch((await api.adminPautaVoto(id, voto, motivo)).item)
  const repeat = async (on) => {
    setBusy(true)
    setErr('')
    try { await api.adminPesquisaSemanal(brand.key, on); await load() } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const props = { onVote: vote, onUse, canUse }
  const r = data.relatorio
  return wrap(<>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <div className="min-w-[150px] flex-1">
        <h2 className="text-[18px] font-extrabold leading-tight">Pesquisa da semana</h2>
        <p data-n="pautas" className="text-[12px] leading-snug text-navy/70">{news ? plural(news, 'pauta para escolher', 'pautas para escolher') : 'O computador lê o que as pessoas perguntam e escreve pautas'}</p>
      </div>
      {data.tema !== null && !showForm && <Check on={data.semanal} busy={busy} onChange={repeat} />}
      {!searching && !showForm && <button type="button" onClick={() => setForm(true)} className={`${btn} w-full border border-navy/20 bg-white sm:w-auto`}>Fazer nova pesquisa</button>}
    </div>
    {err && <p role="alert" className={`text-[13px] font-semibold ${RED}`}>{err}</p>}
    <Status data={data} />
    {error && <p className="text-[12px] text-navy/70">Sem resposta agora. Mostrando o que já tinha chegado.</p>}
    {showForm && <Form data={data} onSearch={search} onCancel={data.pautas.length ? () => setForm(false) : null} />}
    {list.length > 0 && <ul aria-label="Pautas" className={grid}>{list.map((p) => <Pauta key={p.id} p={p} {...props} />)}</ul>}
    <div className="flex flex-col items-start">
      {r && r.achados.length > 0 && (
        <details className="w-full">
          <summary className={`${link} cursor-pointer list-none`}>Tudo o que foi achado ({r.achados.length})</summary>
          <div className={`${card} max-w-2xl px-3.5 py-2`}>
            <p className="text-[12px] text-navy/70">"{r.tema}", {shortWhen(r.at)}{r.avisos.length > 0 && `. ${r.avisos.join(' ')}`}</p>
            <ul className="mt-1 divide-y divide-navy/[0.06]">{r.achados.map((f, n) => <Fonte key={n} f={f} />)}</ul>
          </div>
        </details>
      )}
      {old.length > 0 && (
        <details className="w-full">
          <summary className={`${link} cursor-pointer list-none`}>De pesquisas anteriores ({old.length})</summary>
          <ul aria-label="Pautas de pesquisas anteriores" className={`mt-1 ${grid}`}>{old.map((p) => <Pauta key={p.id} p={p} {...props} />)}</ul>
        </details>
      )}
      {no.length > 0 && (
        <details className="w-full">
          <summary className={`${link} cursor-pointer list-none`}>Não gostei ({no.length})</summary>
          <ul aria-label="Pautas de que não gostei" className={`mt-1 ${grid}`}>{no.map((p) => <Pauta key={p.id} p={p} {...props} />)}</ul>
        </details>
      )}
      <Link to="/admin/fluxograma?fluxo=pesquisa" className={link}>Ver o fluxograma</Link>
    </div>
  </>)
}
