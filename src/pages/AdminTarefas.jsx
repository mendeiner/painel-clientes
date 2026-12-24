// 6.6 Tarefas: the queue the PC worker (6.7) works through, phone first.
//   A task is Bruno's own ("Você", with a Feito button, never taken by the PC: 6.9.3.2) or the computer's.
//   Groups: Para você fazer · Precisa de você · Travou (red, with Retomar) · Rodando · Na fila · Feitas (last 20).
//   Each card: step N of M with a bar, attempt N of 3, the wait before the next try, the last error, and "Passos e
//   histórico" (the numbered steps ticked + the step log). "Nova tarefa" opens a sheet (tipo, título, passos, material).
import { useEffect, useState } from 'react'
import { Link, useOutletContext, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import BrandLogo from '../components/BrandLogo'
import ShortlistReview from '../components/ShortlistReview'

const h1 = 'text-[26px] font-extrabold tracking-tight leading-tight'
const pill = 'inline-flex items-center justify-center rounded-xl h-11 px-4 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const kickerCls = 'text-[12px] font-semibold text-navy/70'
const field = 'w-full rounded-xl border border-navy/15 bg-paper px-3 py-2.5 text-[14px] text-navy placeholder:text-navy/35 focus:outline-none focus:border-navy'

const GROUPS = [
  ['voce', 'Para você fazer'],
  ['precisa', 'Precisa de você'],
  ['travou', 'Travou'],
  ['rodando', 'Rodando'],
  ['fila', 'Na fila'],
  ['feito', 'Feitas'],
]
const group = (t) => (t.manual && t.estado !== 'feito' ? 'voce' : t.estado)
const TIPOS = [['render', 'Render'], ['exportar', 'Exportar'], ['publicar', 'Publicar'], ['medir', 'Medir'], ['n8n', 'n8n'], ['outro', 'Outro']]
const TIPO = { ...Object.fromEntries(TIPOS), memes: 'Memes', pesquisa: 'Pesquisa' } // memes, pesquisa: asked for in Planejamento, not here
const FLUXO = { memes: 'memes', pesquisa: 'pesquisa', n8n: 'tarefas-do-n8n' } // its drawing in /admin/fluxograma
const hm = (iso) => iso?.slice(11, 16)
const dm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

function Card({ t, brand, onRetomar, onFeito, busy }) {
  const n = t.passos.length
  const red = t.estado === 'travou' || t.estado === 'precisa'
  return (
    <li id={`tarefa-${t.id}`} data-task={t.id} data-estado={t.estado}
      className={`rounded-2xl border ${red ? 'border-signal/40 border-l-4 border-l-signal' : 'border-navy/[0.07]'} bg-white px-4 py-3`}>
      <p className={`text-[12px] font-semibold ${red ? 'text-signal' : 'text-navy/70'}`}>
        {t.manual ? 'Você faz' : TIPO[t.tipo]}{brand && <> · <span className="inline-flex items-center gap-1 align-middle"><BrandLogo brand={brand} size={18} />{brand.name}</span></>}
      </p>
      <p className="text-[15px] font-bold leading-tight mt-0.5 break-words">{t.title}</p>
      <div className="mt-2 flex items-center gap-2" aria-label={`Passo ${t.passo} de ${n}`}>
        <span className="h-1.5 flex-1 rounded-full bg-navy/10 overflow-hidden">
          <span className={`block h-full rounded-full ${red ? 'bg-signal' : 'bg-navy'}`} style={{ width: `${(t.estado === 'feito' ? n : t.passo) / n * 100}%` }} />
        </span>
        <span className="text-[12px] font-semibold tabular-nums text-navy/70 whitespace-nowrap" data-n="passo">
          {t.estado === 'feito' ? `${n} de ${n} passos` : `${t.passo} de ${n} passos`}
        </span>
      </div>
      <p className="mt-1 text-[12px] text-navy/70 leading-snug" data-n="linha">
        {t.estado === 'rodando' && <>Tentativa {t.tentativa} de {t.maxTentativas} · prazo {hm(t.ate)}</>}
        {t.estado === 'fila' && (t.manual ? <>Criada em {dm(t.criado)}</> : t.espera ? <>Tenta de novo às {hm(t.espera)} · {t.tentativa} de {t.maxTentativas} tentativas</> : t.tentativa ? <>Esperando o computador · {t.tentativa} de {t.maxTentativas} tentativas</> : <>Esperando o computador</>)}
        {t.estado === 'travou' && <>Parou depois de {t.tentativa} tentativas, no passo {Math.min(t.passo + 1, n)}</>}
        {t.estado === 'precisa' && <>Parada no passo {Math.min(t.passo + 1, n)}, esperando a sua resposta</>}
        {t.estado === 'feito' && <>Feita em {dm(t.at)} às {hm(t.at)}</>}
      </p>
      {t.erro && t.estado !== 'feito' && (
        <p className={`mt-1.5 rounded-lg px-2.5 py-1.5 text-[12.5px] leading-snug ${red ? 'bg-signal/10 text-navy' : 'bg-navy/5 text-navy/70'}`} data-n="erro">
          {t.estado === 'precisa' ? 'Pergunta: ' : 'Último erro: '}{t.erro}
        </p>
      )}
      {t.resultado && <p className="mt-1.5 text-[12.5px] text-navy/70 break-all" data-n="resultado">Resultado: {t.resultado}</p>}
      {t.shortlist && <Link to={`/admin/tarefas?revisar=${t.id}`} className={`${pill} mt-3 bg-navy text-paper`}>Revisar {t.shortlist.referencias.length} ideias</Link>}
      {t.manual && t.estado === 'fila' && <button type="button" disabled={busy} onClick={() => onFeito(t)} className={`${pill} mt-2.5 w-full bg-navy text-paper`}>{busy ? 'Salvando…' : 'Feito'}</button>}
      {red && (
        <button type="button" disabled={busy} onClick={() => onRetomar(t)} className={`${pill} mt-2.5 w-full bg-signal text-paper`}>
          {busy ? 'Retomando…' : `Retomar do passo ${Math.min(t.passo + 1, n)}`}
        </button>
      )}
      {!t.manual && !FLUXO[t.tipo] && ['fila', 'precisa', 'travou'].includes(t.estado) && <button type="button" disabled={busy} onClick={() => onFeito(t)} className="mt-2 mr-4 inline-flex min-h-11 items-center text-[13px] font-semibold text-navy/70 underline underline-offset-2">Já fiz à mão</button>}
      {FLUXO[t.tipo] && <Link to={`/admin/fluxograma?fluxo=${FLUXO[t.tipo]}`} className="mt-2 mr-4 inline-flex min-h-11 items-center text-[13px] font-semibold text-navy/70 underline underline-offset-2">Ver o fluxograma</Link>}
      <details className="mt-2 group">
        <summary className="cursor-pointer list-none inline-flex items-center min-h-11 text-[13px] font-semibold text-navy/70 underline underline-offset-2">Passos e histórico</summary>
        <ol className="mt-2 flex flex-col gap-1">
          {t.passos.map((p, i) => {
            const done = t.estado === 'feito' || i < t.passo
            return (
              <li key={i} className="flex items-start gap-2 text-[13px]">
                <span className={`mt-0.5 h-4 w-4 shrink-0 rounded-full grid place-items-center text-[12px] font-bold ${done ? 'bg-navy text-paper' : 'border border-navy/25 text-navy/70'}`}>{done ? '✓' : i + 1}</span>
                <span className={done ? 'text-navy/70' : ''}>{p}</span>
              </li>
            )
          })}
        </ol>
        {t.material.length > 0 && (
          <div className="mt-2"><p className={kickerCls}>Material</p>{t.material.map((m, i) => <p key={i} className="text-[12px] text-navy/70 break-all">{m}</p>)}</div>
        )}
        {t.esperado && <div className="mt-2"><p className={kickerCls}>Resultado esperado</p><p className="text-[12.5px] text-navy/70">{t.esperado}</p></div>}
        <ul className="mt-2 flex flex-col gap-0.5 border-t border-navy/10 pt-2" aria-label="Histórico">
          {[...t.log].reverse().map((l, i) => (
            <li key={i} className="text-[12px] text-navy/70 leading-snug"><span className="tabular-nums font-semibold">{dm(l.at)} {hm(l.at)}</span> · {l.texto}</li>
          ))}
        </ul>
      </details>
    </li>
  )
}

/** start = { title, brand, post } when it opens from another page (the weekly review). */
export function NovaTarefa({ brands, start = {}, onClose, onCreated }) {
  const [manual, setManual] = useState(true)
  const [tipo, setTipo] = useState('render')
  const [title, setTitle] = useState(start.title ?? '')
  const [passos, setPassos] = useState('')
  const [material, setMaterial] = useState('')
  const [esperado, setEsperado] = useState('')
  const [brand, setBrand] = useState(start.brand ?? null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const lines = (s) => s.split('\n').map((x) => x.trim()).filter(Boolean)
  const steps = lines(passos)
  const ok = title.trim() && (manual || steps.length >= 1) && steps.length <= 20
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const r = await api.adminTarefa({ tipo: manual ? 'outro' : tipo, manual, title: title.trim(), post: start.post ?? null, passos: steps.length ? steps : [title.trim()], material: lines(material), esperado: esperado.trim(), brand })
      onCreated(r.task)
    } catch (x) {
      setErr(x.message || 'Não deu para criar. Confira e tente de novo.')
      setBusy(false)
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-navy/40" onClick={onClose}>
      <form role="dialog" aria-modal="true" aria-label="Nova tarefa" onSubmit={save} onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-paper px-4 sm:px-6 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-navy">
        <div className="flex items-center justify-between">
          <p className="text-[18px] font-extrabold">Nova tarefa</p>
          <button type="button" onClick={onClose} className="-my-2 -mr-2 inline-flex h-11 items-center px-2 text-[13px] font-semibold text-navy/70">Fechar</button>
        </div>
        <p className={`${kickerCls} mt-4`} id="quem-faz">Quem faz</p>
        <div role="group" aria-labelledby="quem-faz" className="mt-1.5 grid grid-cols-2 gap-1.5">
          {[[true, 'Você'], [false, 'O computador']].map(([v, l]) => (
            <button key={l} type="button" aria-pressed={manual === v} onClick={() => setManual(v)}
              className={`h-11 rounded-xl border text-[13px] font-semibold ${manual === v ? 'border-navy bg-navy text-paper' : 'border-navy/20'}`}>{l}</button>
          ))}
        </div>
        {!manual && <p className={`${kickerCls} mt-4`}>Tipo</p>}
        {!manual && <div className="mt-1.5 flex flex-wrap gap-1.5">
          {TIPOS.map(([k, l]) => (
            <button key={k} type="button" aria-pressed={tipo === k} onClick={() => setTipo(k)}
              className={`h-11 rounded-full px-3.5 text-[12.5px] font-semibold border ${tipo === k ? 'bg-navy text-paper border-navy' : 'border-navy/20'}`}>{l}</button>
          ))}
        </div>}
        {brands.length > 0 && <>
          <p className={`${kickerCls} mt-4`}>Cliente (opcional)</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {brands.map((b) => (
              <button key={b.key} type="button" aria-pressed={brand === b.key} onClick={() => setBrand(brand === b.key ? null : b.key)}
                className={`h-11 rounded-full px-3 text-[12.5px] font-semibold border inline-flex items-center gap-1.5 ${brand === b.key ? 'bg-navy text-paper border-navy' : 'border-navy/20'}`}>
                <BrandLogo brand={b} size={18} />{b.name}
              </button>
            ))}
          </div>
        </>}
        <label className="block mt-4"><span className={kickerCls}>Título</span>
          <input className={`${field} mt-1.5`} value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: Reel da pizza — render final" /></label>
        <label className="block mt-4"><span className={kickerCls}>{manual ? 'Passos (opcional) · um por linha' : `Passos · um por linha (${steps.length} de 20)`}</span>
          <textarea className={`${field} mt-1.5 min-h-[110px]`} value={passos} onChange={(e) => setPassos(e.target.value)} placeholder={'Abrir o projeto\nRenderizar\nExportar para a pasta'} /></label>
        <label className="block mt-4"><span className={kickerCls}>Material (opcional)</span>
          <textarea className={`${field} mt-1.5 min-h-[64px]`} value={material} onChange={(e) => setMaterial(e.target.value)} placeholder="Links ou pastas, um por linha" /></label>
        <label className="block mt-4"><span className={kickerCls}>Resultado esperado (opcional)</span>
          <input className={`${field} mt-1.5`} value={esperado} maxLength={500} onChange={(e) => setEsperado(e.target.value)} placeholder="Ex.: MP4 na pasta de exportação" /></label>
        {err && <p className="mt-3 text-[13px] text-signal" role="alert">{err}</p>}
        <button type="submit" disabled={!ok || busy} className={`${pill} mt-5 w-full h-12 bg-signal text-paper`}>{busy ? 'Criando…' : manual ? 'Criar tarefa' : 'Pôr na fila'}</button>
      </form>
    </div>
  )
}

export default function Tarefas() {
  const [search] = useSearchParams()
  const reviewId = search.get('revisar')
  const ctx = useOutletContext() ?? {}
  const brandList = ctx.hoje?.brands ?? []
  const brands = Object.fromEntries(brandList.map((b) => [b.key, b]))
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [busy, setBusy] = useState(null)
  const [msg, setMsg] = useState('')
  const [nova, setNova] = useState(false)
  const load = () => (reviewId ? api.adminTarefaDetalhe(reviewId).then((d) => ({ tasks: [d.task] })) : api.adminTarefas())
    .then((d) => { setData(d); setError(false) }, () => setError(true))
  useEffect(() => { setData(null); load() }, [reviewId])
  useEffect(() => { // a link from Hoje (#tarefa-<id>): scroll to it once loaded
    if (!data || !location.hash.startsWith('#tarefa-')) return
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' })
  }, [data])

  const retomar = async (t) => {
    setBusy(t.id)
    try {
      await api.adminRetomar(t.id)
      setMsg(`"${t.title}" voltou para a fila.`)
      await load()
      ctx.reloadHoje?.()
    } catch (e) {
      setMsg(e.message || 'Não deu para retomar agora.')
    } finally {
      setBusy(null)
    }
  }

  const feito = async (t) => {
    setBusy(t.id)
    try {
      await api.adminTarefaFeito(t.id)
      setMsg(`"${t.title}" feita ✓`)
      await load()
      ctx.reloadHoje?.()
    } catch (e) {
      setMsg(e.message)
    } finally {
      setBusy(null)
    }
  }

  const mine = data?.tasks.filter((t) => group(t) === 'voce').length ?? 0
  const c = data?.count && { ...data.count, voce: mine, fila: data.count.fila - data.tasks.filter((t) => t.manual && t.estado === 'fila').length }
  const review = async (id, reference, decision) => {
    setBusy(id)
    setMsg('')
    try {
      const response = await api.adminRevisarReferencia(id, reference, decision)
      setData((previous) => ({ ...previous, tasks: previous.tasks.map((task) => task.id === id ? response.task : task) }))
      setMsg(decision === 'pendente' ? 'Decisão desfeita.' : 'Decisão salva.')
    } catch (error) {
      setMsg(error.message || 'Não foi possível salvar. Tente de novo.')
    } finally {
      setBusy(null)
    }
  }
  if (reviewId && data) {
    const task = data.tasks.find((task) => task.id === reviewId)
    if (!task?.shortlist) return <div className="p-5"><Link to="/admin/tarefas" className="underline">Voltar às tarefas</Link><p className="mt-4">Esta tarefa não tem referências disponíveis para revisão.</p></div>
    return <ShortlistReview task={task} brand={brands[task.brand]} busy={busy === task.id} message={msg} onReview={review} />
  }
  return (
    <div className="px-4 sm:px-6 pt-5 pb-8 max-w-3xl">
      <div className="flex items-center justify-between gap-3">
        <h1 className={h1}>Tarefas</h1>
        <button type="button" onClick={() => setNova(true)} className={`${pill} bg-navy text-paper`}>+ Nova tarefa</button>
      </div>
      <p className="mt-1 text-[13px] text-navy/70">O que você tem a fazer e o que o computador faz sozinho.</p>
      {error && <p className="mt-4 rounded-xl bg-signal/10 px-4 py-3 text-[13px]">Não foi possível carregar agora. <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button></p>}
      {!data && !error && <p className="mt-6 text-[13px] text-navy/70">Carregando…</p>}
      {data && c && (
        <>
          <div className="mt-4 grid grid-cols-3 sm:grid-cols-6 gap-2 text-center" aria-label="Contagem">
            {GROUPS.map(([k, l]) => (
              <a key={k} href={`#grupo-${k}`} className={`rounded-xl py-2 ${(k === 'travou' || k === 'precisa') && c[k] ? 'bg-signal text-paper' : 'bg-white border border-navy/[0.07]'}`}>
                <span className="block text-[18px] font-extrabold tabular-nums leading-none" data-count={k}>{c[k]}</span>
                <span className="block text-[12px] font-semibold mt-1 leading-tight">{l}</span>
              </a>
            ))}
          </div>
          <p className="mt-3 text-[13px] font-semibold min-h-[1.25rem]" aria-live="polite" data-n="msg">{msg}</p>
          {!data.tasks.length && <p className="mt-4 text-[13.5px] text-navy/70">Nenhuma tarefa aberta. Crie uma para você, ou para o computador, em "Nova tarefa".</p>}
          {GROUPS.map(([k, l]) => {
            const list = data.tasks.filter((t) => group(t) === k)
            if (!list.length) return null
            return (
              <section key={k} id={`grupo-${k}`} aria-label={l} className="mt-5">
                <p className={kickerCls}>{l} · {k === 'feito' ? `últimas ${list.length}` : list.length}</p>
                <ul className="mt-2 flex flex-col gap-2">
                  {list.map((t) => <Card key={t.id} t={t} brand={brands[t.brand]} busy={busy === t.id} onRetomar={retomar} onFeito={feito} />)}
                </ul>
              </section>
            )
          })}
        </>
      )}
      {nova && <NovaTarefa brands={brandList} onClose={() => setNova(false)}
        onCreated={(t) => { setNova(false); setMsg(t.manual ? `"${t.title}" criada.` : `"${t.title}" está na fila.`); load(); ctx.reloadHoje?.() }} />}
    </div>
  )
}
