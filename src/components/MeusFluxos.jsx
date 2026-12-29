// 6.9.9 Meus fluxos: Bruno builds a flow out of ready pieces (lib/pecas.js), moves them, switches it on and sees what it did.
//   MeusFluxos = the page's list and editor. Automacoes = the same flows of one brand, inside Planejamento.
//   On the computer the pieces stay at the side and can be dragged; on the phone "+" opens them and the arrows move them.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { api, newSendKey } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import { DIAS, MAX_PECAS, MODELOS, PECAS, QUANDO, falta, novaPeca, quandoTexto } from '../lib/pecas'
import BrandLogo from './BrandLogo'
import FluxoIcone from './FluxoIcones'
import Sheet from './Sheet'
import { card } from './HojeExtras'

const btn = 'inline-flex items-center justify-center rounded-xl h-11 px-4 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const field = 'block w-full rounded-xl border border-navy/20 bg-white px-3 h-11 text-[16px] font-normal'
const RED = 'text-[#C8102E]'
const DRAG = 'text/x-painel-peca'
const newId = () => newSendKey().slice(0, 16)
const PONTO = { feito: ['bg-[#17A673]', 'Fez tudo'], parou: ['bg-[#D9A400]', 'Parou numa pergunta'], erro: ['bg-signal', 'Algo não deu certo'], rodando: ['bg-[#2F6FED]', 'Rodando'] }

/** The flows, shared by the page and Planejamento. */
function useFluxos() {
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const load = useCallback(() => api.adminReceitas().then((d) => { setData(d); setError(false) }, () => setError(true)), [])
  useEffect(() => { load() }, [load])
  const put = (item) => setData((d) => ({ ...d, receitas: d.receitas.some((r) => r.id === item.id) ? d.receitas.map((r) => (r.id === item.id ? item : r)) : [...d.receitas, item] }))
  const drop = (id) => setData((d) => ({ ...d, receitas: d.receitas.filter((r) => r.id !== id) }))
  return { data, error, load, put, drop }
}

function Liga({ on, busy, label, onChange }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={busy} onClick={() => onChange(!on)} className="grid h-11 w-14 shrink-0 place-items-center disabled:opacity-50">
      <span className={`flex h-7 w-12 items-center rounded-full p-1 transition ${on ? 'justify-end bg-[#17A673]' : 'justify-start bg-navy/25'}`}><span className="h-5 w-5 rounded-full bg-white shadow" /></span>
    </button>
  )
}

/** The flow in one line of icons: what starts it, then each piece. */
function Fita({ r }) {
  return (
    <span className="flex flex-wrap items-center gap-1 text-navy">
      {[QUANDO[r.quando.tipo].ic, ...r.passos.map((p) => PECAS[p.peca].ic)].map((ic, i) => (
        <span key={i} className="flex items-center gap-1">{i > 0 && <span aria-hidden="true" className="text-[12px] text-navy/50">›</span>}
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-navy/[0.06]"><FluxoIcone ic={ic} size={18} /></span></span>
      ))}
    </span>
  )
}

function Vez({ v }) {
  const [dot, text] = PONTO[v.estado]
  const last = v.passos.at(-1)
  return (
    <details data-vez={v.estado} className="w-full">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-[12px] leading-snug text-navy/70">
        <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${dot}`} /><span className="min-w-0 flex-1"><span className="font-semibold text-navy">{text}</span>, {shortWhen(v.at)}{v.estado !== 'feito' && last && `. ${last.texto}`}</span>
        <span className="font-semibold underline underline-offset-2">Ver</span>
      </summary>
      <ol className="mb-2 flex flex-col gap-1">
        {v.passos.map((p, i) => <li key={i} className="flex items-start gap-2 text-[12px] leading-snug"><FluxoIcone ic={PECAS[p.peca].ic} size={16} /><span>{PECAS[p.peca].nome}: <span className={p.ok ? 'text-navy/70' : RED}>{p.texto}</span></span></li>)}
      </ol>
    </details>
  )
}

function Fluxo({ r, brand, put, onEdit, editTo }) {
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const act = async (kind, fn) => {
    setBusy(kind)
    setErr('')
    try { put((await fn()).item) } catch (x) { setErr(x.message) } finally { setBusy('') }
  }
  return (
    <li data-receita={r.id} className={`${card} flex flex-col gap-2 px-3.5 py-3`}>
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h3 className="text-[15px] font-bold leading-tight [overflow-wrap:anywhere]">{r.nome}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[12px] text-navy/70">{brand && <span className="inline-flex items-center gap-1"><BrandLogo brand={brand} size={16} />{brand.name}.</span>}{quandoTexto(r.quando)}</p>
        </div>
        {r.quando.tipo !== 'mao' && <Liga on={r.ligado} busy={busy !== ''} label={`Ligar ${r.nome}`} onChange={(on) => act('liga', () => api.adminReceitaLigar(r.id, on))} />}
      </div>
      <Fita r={r} />
      {r.proxima && <p data-n="proxima" className="text-[12px] text-navy/70">Próxima vez: {shortWhen(r.proxima)}</p>}
      {r.vezes[0] && <Vez v={r.vezes[0]} />}
      {err && <p role="alert" className={`text-[13px] font-semibold ${RED}`}>{err}</p>}
      <div className="mt-auto flex gap-2">
        {editTo ? <Link to={editTo} className={`${btn} flex-1 border border-navy/20 bg-white`}>Mudar</Link>
          : <button type="button" onClick={onEdit} className={`${btn} flex-1 border border-navy/20 bg-white`}>Mudar</button>}
        <button type="button" disabled={busy !== ''} onClick={() => act('roda', () => api.adminReceitaRodar(r.id, newId()))} className={`${btn} flex-1 bg-navy text-paper`}>{busy === 'roda' ? 'Rodando…' : 'Rodar agora'}</button>
      </div>
    </li>
  )
}

const Usa = ({ usa }) => usa.length > 0 && <span className="mt-1 flex items-center gap-1.5">{usa.map((u) => <FluxoIcone key={u} ic={u} size={16} />)}</span>

/** Every piece, with what it does. drag = the computer's side list. */
function Paleta({ onPick, full, drag }) {
  return [['se', 'Perguntas', 'Se a resposta for não, o fluxo para ali.'], ['faz', 'Ações', null]].map(([g, title, sub]) => (
    <div key={g} className="mb-3 last:mb-0">
      <h3 className="text-[14px] font-bold">{title}</h3>
      {sub && <p className="text-[12px] text-navy/70">{sub}</p>}
      <ul className="mt-1.5 flex flex-col gap-1.5">
        {Object.entries(PECAS).filter(([, x]) => x.grupo === g).map(([id, x]) => (
          <li key={id}>
            <button type="button" data-nova={id} disabled={full} draggable={drag && !full} onDragStart={(e) => { e.dataTransfer.setData(DRAG, id); e.dataTransfer.effectAllowed = 'copyMove' }} onClick={() => onPick(id)}
              className={`flex w-full items-start gap-2.5 rounded-xl border bg-white px-3 py-2.5 text-left disabled:opacity-50 ${g === 'se' ? 'border-dashed border-navy/40' : 'border-navy/15'} ${drag ? 'cursor-grab' : ''}`}>
              <FluxoIcone ic={x.ic} size={22} />
              <span className="min-w-0 flex-1"><span className="block text-[13px] font-bold leading-tight">{x.nome}</span><span className="mt-0.5 block text-[12px] leading-snug text-navy/70">{x.sobre}</span><Usa usa={x.usa} /></span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  ))
}

/** The line between two pieces: "+" on the phone, a landing place while something is dragged. */
function Vao({ i, onAdd, onDrop, full }) {
  const [over, setOver] = useState(false)
  return (
    <div data-vao={i} className="flex flex-col items-center" onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); onDrop(e, i) }}>
      <span aria-hidden="true" className="h-2 w-0.5 bg-navy/40" />
      <button type="button" aria-label={`Pôr uma peça aqui, posição ${i + 1}`} disabled={full} onClick={() => onAdd(i)}
        className={`grid h-10 place-items-center rounded-full border text-[20px] font-semibold leading-none transition-all disabled:opacity-40 ${over ? 'w-full border-[#2F6FED] bg-[#2F6FED]/15' : 'w-10 border-navy/25 bg-white'}`}>+</button>
      <span aria-hidden="true" className="h-2 w-0.5 bg-navy/40" />
    </div>
  )
}

function Peca({ p, i, n, set, move, remove }) {
  const x = PECAS[p.peca]
  const tool = 'grid h-10 w-9 place-items-center rounded-lg text-[20px] font-bold leading-none disabled:opacity-25'
  return (
    <div data-peca={p.peca} className={`rounded-2xl border bg-white px-3 py-2 ${x.grupo === 'se' ? 'border-2 border-dashed border-navy/50' : 'border-navy/25'}`}>
      <div className="flex items-center gap-2 lg:cursor-grab" draggable onDragStart={(e) => { e.dataTransfer.setData(DRAG, `de:${i}`); e.dataTransfer.effectAllowed = 'copyMove' }}>
        <FluxoIcone ic={x.ic} size={22} />
        <span className="min-w-0 flex-1 text-[13px] font-bold leading-tight">{x.nome}</span>
        <span className="flex shrink-0">
          <button type="button" aria-label={`Subir: ${x.nome}`} disabled={i === 0} onClick={() => move(i, i - 1)} className={tool}>↑</button>
          <button type="button" aria-label={`Descer: ${x.nome}`} disabled={i === n - 1} onClick={() => move(i, i + 1)} className={tool}>↓</button>
          <button type="button" aria-label={`Tirar: ${x.nome}`} onClick={() => remove(i)} className={tool}>✕</button>
        </span>
      </div>
      <p className="text-[12px] leading-snug text-navy/70">{x.sobre}</p>
      <Usa usa={x.usa} />
      {x.texto && <label className="mb-1 mt-2 block text-[12px] font-semibold">{x.texto[0]}<input className={`${field} mt-1`} value={p.texto ?? ''} maxLength={x.texto[2]} placeholder={x.texto[1]} onChange={(e) => set(i, e.target.value)} /></label>}
      {x.grupo === 'se' && <p className="mt-1 text-[12px] font-semibold">Sim: continua. Não: para aqui.</p>}
    </div>
  )
}

function Editor({ start, isNew, marcas, celular, onSaved, onDeleted, onClose }) {
  const [r, setR] = useState(start)
  const [at, setAt] = useState(null) // where the phone's "+" was tapped
  const [busy, setBusy] = useState(false)
  const [sure, setSure] = useState(false)
  const [err, setErr] = useState('')
  const top = useRef(null)
  const keys = useRef(start.passos.map(newId)) // so a moved piece keeps its own box
  useEffect(() => { top.current?.scrollIntoView({ block: 'start' }) }, [])
  const patch = (x) => { setErr(''); setR((c) => ({ ...c, ...x })) }
  const full = r.passos.length >= MAX_PECAS
  const passos = (fn) => { const list = r.passos.map((p, i) => [p, keys.current[i]]); fn(list); keys.current = list.map((x) => x[1]); patch({ passos: list.map((x) => x[0]) }) }
  const add = (peca, i) => { if (!full) passos((l) => l.splice(i, 0, [novaPeca(peca), newId()])); setAt(null) }
  const move = (from, to) => passos((l) => l.splice(to, 0, ...l.splice(from, 1)))
  const drop = (e, i) => {
    const d = e.dataTransfer.getData(DRAG)
    if (d.startsWith('de:')) { const from = Number(d.slice(3)); if (r.passos[from]) move(from, i > from ? i - 1 : i) } else if (PECAS[d]) add(d, i)
  }
  const day = (n) => patch({ quando: { ...r.quando, dias: r.quando.dias.includes(n) ? r.quando.dias.filter((x) => x !== n) : [...r.quando.dias, n].sort() } })
  const missing = falta(r)
  const save = async (e) => {
    e.preventDefault()
    if (missing) { setErr(missing); return }
    setBusy(true)
    setErr('')
    try { onSaved((await api.adminReceita(r)).item) } catch (x) { setErr(x.message); setBusy(false) }
  }
  const erase = async () => {
    setBusy(true)
    try { await api.adminReceitaApagar(r.id); onDeleted(r.id) } catch (x) { setErr(x.message); setBusy(false) }
  }
  const closeSheet = useCallback(() => setAt(null), [])
  return (
    <form ref={top} onSubmit={save} aria-label={isNew ? 'Novo fluxo' : 'Mudar fluxo'} className="mt-3 grid scroll-mt-4 items-start gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className={`${card} min-w-0 px-3 py-4 sm:px-5`}>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="text-[12px] font-semibold">Nome<input className={`${field} mt-1`} value={r.nome} maxLength={60} onChange={(e) => patch({ nome: e.target.value })} /></label>
          <label className="text-[12px] font-semibold">Marca<select className={`${field} mt-1`} value={r.brand} onChange={(e) => patch({ brand: e.target.value })}>{marcas.map((b) => <option key={b.key} value={b.key}>{b.name}</option>)}</select></label>
        </div>
        <div className="mx-auto mt-4 max-w-[480px]">
          <div data-quando={r.quando.tipo} className="rounded-2xl bg-navy px-3 py-3 text-paper">
            <label className="flex items-center gap-2 text-[13px] font-bold"><FluxoIcone ic={QUANDO[r.quando.tipo].ic} size={22} />Quando
              <select aria-label="Quando começa" className="h-11 min-w-0 flex-1 rounded-xl border-0 bg-white px-2 text-[16px] font-normal text-navy" value={r.quando.tipo}
                onChange={(e) => patch({ quando: e.target.value === 'hora' ? { tipo: 'hora', dias: [1], hora: '08:00' } : { tipo: e.target.value, dias: [], hora: null }, ligado: e.target.value === 'mao' ? false : r.ligado })}>
                {Object.entries(QUANDO).map(([id, q]) => <option key={id} value={id}>{q.nome}</option>)}
              </select></label>
            <p className="mt-1.5 text-[12px] leading-snug text-paper/85">{QUANDO[r.quando.tipo].sobre}</p>
            {r.quando.tipo === 'hora' && (<>
              <div role="group" aria-label="Dias" className="mt-2 grid grid-cols-7 gap-1">
                {DIAS.map(([n, l]) => <button key={n} type="button" aria-pressed={r.quando.dias.includes(n)} onClick={() => day(n)} className={`h-10 rounded-lg text-[12px] font-semibold ${r.quando.dias.includes(n) ? 'bg-paper text-navy' : 'bg-paper/15 text-paper'}`}>{l}</button>)}
              </div>
              <label className="mt-2 flex items-center gap-2 text-[13px] font-semibold">Hora<input type="time" value={r.quando.hora} onChange={(e) => patch({ quando: { ...r.quando, hora: e.target.value } })} className="h-11 rounded-xl bg-white px-3 text-[16px] font-normal text-navy" /></label>
            </>)}
          </div>
          <Vao i={0} full={full} onAdd={setAt} onDrop={drop} />
          {r.passos.map((p, i) => (
            <div key={keys.current[i]}>
              <Peca p={p} i={i} n={r.passos.length} move={move} remove={(k) => passos((l) => l.splice(k, 1))} set={(k, texto) => patch({ passos: r.passos.map((x, j) => (j === k ? { ...x, texto } : x)) })} />
              <Vao i={i + 1} full={full} onAdd={setAt} onDrop={drop} />
            </div>
          ))}
          <p className="text-center text-[12px] font-semibold text-navy/70">{full ? `Fim. O máximo são ${MAX_PECAS} peças.` : 'Fim'}</p>
        </div>
        {!celular && r.passos.some((p) => ['avisar', 'resumo'].includes(p.peca)) && <p className="mt-3 rounded-xl bg-[#D9A400]/15 px-3 py-2 text-[13px]">Nenhum celular seu está com avisos ligados. Ligue em Hoje, pelo celular.</p>}
        {r.quando.tipo !== 'mao' && <div className="mt-3 flex items-center justify-between rounded-xl bg-navy/[0.05] pl-3"><span className="text-[13px] font-semibold">{r.ligado ? 'Ligado: começa sozinho' : 'Desligado: só roda se você tocar'}</span><Liga on={r.ligado} label="Fluxo ligado" onChange={(ligado) => patch({ ligado })} /></div>}
        {err && <p role="alert" className={`mt-2 text-[13px] font-semibold ${RED}`}>{err}</p>}
        <div className="mt-3 flex gap-2">
          <button type="button" onClick={onClose} disabled={busy} className={`${btn} flex-1 border border-navy/20 bg-white`}>Cancelar</button>
          <button type="submit" disabled={busy} className={`${btn} flex-1 bg-signal text-paper`}>{busy ? 'Salvando…' : 'Salvar'}</button>
        </div>
        {!isNew && <button type="button" disabled={busy} onClick={() => (sure ? erase() : setSure(true))} className={`${btn} mt-2 w-full ${sure ? `border border-signal bg-white ${RED}` : 'text-navy/70'}`}>{sure ? 'Toque de novo para apagar' : 'Apagar fluxo'}</button>}
      </div>
      <aside aria-label="Peças" className={`${card} hidden px-3.5 py-3 lg:block`}>
        <p className="mb-3 text-[13px] leading-snug"><strong>Arraste</strong> uma peça para o fluxo, ou clique para pôr no fim.</p>
        <Paleta drag full={full} onPick={(id) => add(id, r.passos.length)} />
      </aside>
      {at !== null && <Sheet label="Adicionar peça" onClose={closeSheet}><div className="min-h-0 flex-1 overflow-y-auto px-4 pb-6 pt-1 sm:px-6"><Paleta onPick={(id) => add(id, at)} /></div></Sheet>}
    </form>
  )
}

function Modelos({ onPick }) {
  return (
    <section aria-label="Modelos" className="mt-5">
      <h2 className="text-[16px] font-extrabold">Comece por um modelo</h2>
      <p className="text-[12px] text-navy/70">Ele abre para você mudar. Só vale depois de salvar.</p>
      <ul className="mt-2 grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {MODELOS.map((m) => (
          <li key={m.id}><button type="button" data-modelo={m.id} onClick={() => onPick(m)} className={`${card} flex h-full w-full flex-col items-start gap-2 px-3.5 py-3 text-left`}>
            <span><span className="block text-[14px] font-bold leading-tight">{m.nome}</span><span className="mt-0.5 block text-[12px] leading-snug text-navy/70">{m.sobre}</span></span><Fita r={m} />
          </button></li>
        ))}
      </ul>
    </section>
  )
}

/** ask = { modelo | editar, marca } from the address: Planejamento and the drawings open the editor directly. */
export default function MeusFluxos({ ask, onAsked }) {
  const { data, error, load, put, drop } = useFluxos()
  const [edit, setEdit] = useState(null) // { r, isNew }
  const [msg, setMsg] = useState('')
  const novo = useCallback((m, marca) => { setMsg(''); setEdit({ isNew: true, r: { id: newId(), brand: marca ?? data.marcas[0]?.key, nome: m?.nome ?? '', ligado: m ? m.quando.tipo !== 'mao' : false, quando: m?.quando ?? { tipo: 'mao', dias: [], hora: null }, passos: m?.passos ?? [] } }) }, [data])
  useEffect(() => {
    if (!data || (!ask.novo && !ask.editar)) return
    const marca = data.marcas.find((b) => b.key === ask.marca)?.key
    const old = data.receitas.find((r) => r.id === ask.editar)
    if (old) setEdit({ r: old, isNew: false })
    else if (ask.novo) novo(MODELOS.find((m) => m.id === ask.novo), marca)
    onAsked()
  }, [data, ask, novo, onAsked])
  if (!data) return error ? <p className="mt-4 rounded-xl bg-signal/10 px-4 py-3 text-[13px]">Não foi possível carregar seus fluxos. <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button></p>
    : <div aria-label="Carregando" className="mt-4 h-64 animate-pulse rounded-2xl bg-navy/[0.05]" />
  if (!data.marcas.length) return <p className="mt-4 text-[13px] text-navy/70">Nenhuma marca ativa.</p>
  if (edit) {
    return <Editor key={edit.r.id} start={edit.r} isNew={edit.isNew} marcas={data.marcas} celular={data.celular} onClose={() => setEdit(null)}
      onSaved={(item) => { put(item); setEdit(null); setMsg(item.quando.tipo === 'mao' ? 'Salvo. Toque em Rodar agora quando quiser.' : item.ligado ? 'Salvo e ligado.' : 'Salvo, desligado.') }}
      onDeleted={(id) => { drop(id); setEdit(null); setMsg('Fluxo apagado. O que ele já criou continua.') }} />
  }
  return (
    <>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="min-w-[220px] flex-1 text-[13px] leading-snug text-navy/70">Monte com peças prontas. Nada daqui publica, aprova ou fala com o cliente.</p>
        <button type="button" onClick={() => novo()} className={`${btn} w-full bg-signal text-paper sm:w-auto`}>Criar do zero</button>
      </div>
      {msg && <p role="status" className="mt-2 rounded-xl bg-[#17A673]/[0.14] px-4 py-2.5 text-[13px]">{msg}</p>}
      {data.receitas.length > 0 && <ul aria-label="Seus fluxos" className="mt-3 grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3">
        {data.receitas.map((r) => <Fluxo key={r.id} r={r} brand={data.marcas.find((b) => b.key === r.brand)} put={put} onEdit={() => { setMsg(''); setEdit({ r, isNew: false }) }} />)}</ul>}
      <Modelos onPick={(m) => novo(m)} />
    </>
  )
}

/** Planejamento: this brand's flows, to run or switch right there. */
export function Automacoes({ brand }) {
  const { data, error, put } = useFluxos()
  const wrap = (x) => <section aria-label="Automações" className="mt-5">{x}</section>
  if (!data) return wrap(<p className="text-[13px] text-navy/70">{error ? 'Automações: não foi possível carregar agora.' : 'Carregando automações…'}</p>)
  const mine = data.receitas.filter((r) => r.brand === brand.key)
  return wrap(<>
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <div className="min-w-[150px] flex-1"><h2 className="text-[18px] font-extrabold leading-tight">Automações</h2><p className="text-[12px] leading-snug text-navy/70">O que o painel faz sozinho para esta marca</p></div>
      <Link to="/admin/fluxograma" className={`${btn} w-full border border-navy/20 bg-white sm:w-auto`}>Ver todos os fluxos</Link>
    </div>
    {mine.length > 0 && <ul aria-label="Fluxos desta marca" className="mt-2.5 grid items-stretch gap-3 md:grid-cols-2 xl:grid-cols-3">{mine.map((r) => <Fluxo key={r.id} r={r} put={put} editTo={`/admin/fluxograma?editar=${r.id}`} />)}</ul>}
    <p className="mt-3 text-[12px] font-semibold text-navy/70">Criar por um modelo</p>
    <div className="mt-1.5 flex flex-wrap gap-1.5">{MODELOS.map((m) => (
      <Link key={m.id} to={`/admin/fluxograma?novo=${m.id}&marca=${brand.key}`} className="inline-flex h-11 items-center gap-1.5 rounded-full border border-navy/15 bg-white pl-2.5 pr-3.5 text-[13px] font-semibold"><FluxoIcone ic={PECAS[m.passos.at(-1).peca === 'avisar' ? m.passos.at(-2).peca : m.passos.at(-1).peca].ic} size={18} />{m.nome}</Link>))}</div>
  </>)
}
