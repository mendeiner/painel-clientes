// 6.9.2.9 Ideias. Escolher: one video at a time, swipe right = in the bank, left = never again. Banco: everything Bruno kept, as pictures.
//   Judging is about the video only: nothing here writes an idea, and no client is chosen (that happens in Planejamento).
//   Phone: swipe the picture, or its lower strip while the video plays (the player keeps its own touches). Computer: ← → and Z.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { Grade, Miniatura, curto, useBanco, vezesTexto } from '../components/Banco'
import BuscarVideos from '../components/BuscarVideos'
import { Player, clipe } from '../components/Clipe'
import Sheet from '../components/Sheet'

const POLL = 5000
const FAR = 90 // px dragged that count as an answer
const field = 'h-11 w-full min-w-0 rounded-xl border border-navy/15 bg-white px-3 text-[16px] placeholder:text-navy/50 focus:border-navy focus:outline-none sm:text-[14px]'
const btn = 'inline-flex h-11 items-center justify-center rounded-xl px-4 text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-50'
const isOpen = (b) => b.estado === 'fila' || b.estado === 'rodando'
const origem = (c) => `${c.de}:${c.id}`

function Numeros({ c }) {
  const views = curto(c.views)
  return (
    <div className="flex min-w-0 items-center gap-3">
      {c.vezes !== null && <p className="shrink-0 text-center"><span className="block text-[24px] font-black leading-none tabular-nums">{vezesTexto(c.vezes)}</span><span className="text-[12px] leading-none text-navy/70">o normal</span></p>}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-bold">{c.de === 'pauta' ? c.titulo : `@${c.autor}`}</p>
        <p className="truncate text-[12px] text-navy/70">{c.de === 'pauta' ? c.veio : [views && `${views} views`, c.duracao && `${c.duracao} s`, c.veio].filter(Boolean).join(' · ')}</p>
      </div>
    </div>
  )
}

/** The card on top. out = 1 | -1 while it leaves. */
function Cartao({ c, brands, playing, onPlay, onAnswer, out }) {
  const [dx, setDx] = useState(0)
  const drag = useRef(null)
  const moved = useRef(false)
  const player = playing && clipe(c.link)
  const start = (e) => { if (out || (e.pointerType === 'mouse' && e.button)) return; drag.current = { x: e.clientX, id: e.pointerId, t: e.timeStamp }; moved.current = false }
  const move = (e) => {
    if (drag.current?.id !== e.pointerId) return
    const d = e.clientX - drag.current.x
    if (!moved.current && Math.abs(d) < 8) return
    if (!moved.current) { moved.current = true; e.currentTarget.setPointerCapture(e.pointerId) }
    setDx(d)
  }
  const end = (e) => {
    if (drag.current?.id !== e.pointerId) return
    const d = e.type === 'pointercancel' ? 0 : e.clientX - drag.current.x
    const fast = Math.abs(d) > 40 && Math.abs(d) / Math.max(1, e.timeStamp - drag.current.t) > 0.6
    drag.current = null
    setDx(0)
    if (moved.current && (Math.abs(d) > FAR || fast)) onAnswer(d > 0, d)
  }
  const hold = { onPointerDown: start, onPointerMove: move, onPointerUp: end, onPointerCancel: end }
  const x = out ? out * 520 : dx
  const pull = Math.min(1, Math.abs(x) / FAR)
  return (
    <article data-cartao={c.id} aria-label={c.de === 'pauta' ? c.titulo : `Vídeo de ${c.autor}`} style={{ transform: x ? `translateX(${x}px) rotate(${x / 26}deg)` : undefined, transition: drag.current ? 'none' : 'transform .2s ease-out, opacity .2s', opacity: out ? 0 : 1 }}
      className="absolute inset-0 flex select-none flex-col overflow-hidden rounded-3xl bg-white shadow-[0_6px_24px_rgba(1,34,77,.16)] motion-reduce:!transition-none">
      <div {...(player ? {} : hold)} className="relative min-h-0 flex-1 touch-pan-y bg-navy">
        {player ? <iframe key={c.link} src={player.src} title={`Vídeo de ${c.autor}`} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="block h-full w-full border-0" />
          : (
            <button type="button" disabled={!clipe(c.link)} aria-label="Ver o vídeo" onClick={() => { if (!moved.current) onPlay() }} className="relative block h-full w-full">
              {c.de === 'pauta' && !c.capa ? <span className="flex h-full flex-col justify-center gap-3 px-6 text-left text-paper"><span className="text-[13px] font-semibold text-paper/75">Pauta para {brands.find((b) => b.key === c.brand)?.name}</span><span className="text-[24px] font-extrabold leading-tight">{c.texto}</span></span>
                : <span className="pointer-events-none block h-full" onDragStart={(e) => e.preventDefault()}><Miniatura i={{ ...c, origem: origem(c), titulo: c.titulo || `@${c.autor}` }} /></span>}
              {clipe(c.link) && <span aria-hidden="true" className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-paper/95"><svg width="26" height="26" viewBox="0 0 24 24" fill="#01224D"><path d="M7 4.5v15l13-7.5z" /></svg></span>}
            </button>
          )}
        {pull > 0.15 && <span aria-hidden="true" style={{ opacity: pull }} className={`absolute top-5 rounded-xl px-4 py-2 text-[20px] font-black ${x > 0 ? 'left-5 bg-[#17A673] text-paper' : 'right-5 bg-signal text-paper'}`}>{x > 0 ? 'Gostei' : 'Não'}</span>}
      </div>
      <div {...hold} data-faixa className="shrink-0 cursor-grab touch-pan-y px-4 py-3"><Numeros c={c} /></div>
    </article>
  )
}

/** Bruno's own line about a video just liked. It goes with it into the plan. */
function Anotar({ c, onDone, onError, onSkip }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try { await api.adminVideoVoto(c.id, true, text.trim()); onDone('Anotado ✓') } catch (x) { onError(x.message); setBusy(false) }
  }
  return (
    <form onSubmit={save} aria-label="Anotar" className="mt-3 flex max-w-xl gap-2">
      <input aria-label="Sua ideia para este vídeo" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="No banco ✓ Anotar uma ideia?" className={field} />
      <button type="submit" disabled={busy || !text.trim()} className={`${btn} bg-navy text-paper`}>Salvar</button>
      <button type="button" aria-label="Não anotar" onClick={onSkip} className="-ml-1 grid h-11 w-9 shrink-0 place-items-center text-[20px] leading-none text-navy/70">×</button>
    </form>
  )
}

function Comentarios({ c }) {
  if (c.de === 'pauta') return null
  return (
    <section aria-label="Comentários" className="mt-5 lg:mt-0">
      {c.titulo && <p className="mb-4 break-words text-[14px] leading-snug">{c.titulo}</p>}
      <h2 className="text-[13px] font-bold">Comentários mais curtidos</h2>
      {c.top?.length ? <ul className="mt-1 divide-y divide-navy/[0.08]">{c.top.map((t, n) => <li key={n} className="flex items-baseline justify-between gap-3 py-2 text-[13px] leading-snug"><span className="min-w-0 break-words">{t.texto}</span><span className="shrink-0 text-[12px] tabular-nums text-navy/70">{curto(t.curtidas)} ♥</span></li>)}</ul>
        : <p className="mt-1 text-[13px] text-navy/70">{c.rede === 'youtube' ? 'No YouTube, veja no próprio vídeo.' : c.top ? 'Nenhum comentário em texto.' : 'O TikTok não mostrou os comentários.'}</p>}
      <a href={c.link} target="_blank" rel="noreferrer" className="mt-1 inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-2">Abrir o original ↗</a>
    </section>
  )
}

function Escolher({ data, load, setData, onBank }) {
  const [deck, setDeck] = useState(data.baralho)
  const judged = useRef(new Set())
  const [playing, setPlaying] = useState(false)
  const [out, setOut] = useState(0)
  const [last, setLast] = useState(null) // { c, voto }
  const [msg, setMsg] = useState(null) // { text, bad }
  const [search, setSearch] = useState(false)
  const closeSearch = useCallback(() => setSearch(false), [])
  useEffect(() => { // new videos go to the end: the card being watched never changes by itself
    setDeck((d) => { const have = new Set(d.map((c) => c.id)); return [...d, ...data.baralho.filter((c) => !have.has(c.id) && !judged.current.has(c.id))] })
  }, [data])
  useEffect(() => { if (!deck.length && data.esperando > judged.current.size) load() }, [deck.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const send = (c, voto) => (c.de === 'pauta' ? api.adminPautaVoto(c.id, voto) : api.adminVideoVoto(c.id, voto))
  const top = deck[0]
  const answer = useCallback((yes) => {
    if (!top || out) return
    setMsg(null)
    setOut(yes ? 1 : -1)
    judged.current.add(top.id)
    const left = new Promise((done) => { setTimeout(() => { setDeck((d) => d.filter((c) => c.id !== top.id)); setOut(0); setLast({ c: top, voto: yes }); done() }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 190) })
    send(top, yes).then(() => yes && onBank(), async (x) => { await left; judged.current.delete(top.id); setDeck((d) => (d.some((c) => c.id === top.id) ? d : [top, ...d])); setLast((l) => (l?.c.id === top.id ? null : l)); setMsg({ bad: true, text: x.message }) })
  }, [top, out, onBank])
  const undo = useCallback(async () => {
    if (!last || out) return
    try {
      await send(last.c, null)
      judged.current.delete(last.c.id)
      setDeck((d) => [last.c, ...d.filter((c) => c.id !== last.c.id)])
      setLast(null)
      setMsg(null)
      onBank()
    } catch (x) { setMsg({ bad: true, text: x.message }) }
  }, [last, out, onBank])
  useEffect(() => {
    const k = (e) => {
      if (e.target.closest?.('input, textarea, select') || document.querySelector('[role="dialog"]') || e.ctrlKey || e.metaKey || e.altKey) return
      if (e.key === 'ArrowRight') answer(true)
      else if (e.key === 'ArrowLeft') answer(false)
      else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [answer, undo])

  const run = async (p) => { setMsg(null); try { await api.adminVideosBuscar(p.tipo, p.alvo); await load() } catch (x) { setMsg({ bad: true, text: x.message }) } }
  const noted = () => setLast((l) => ({ ...l, voto: null }))
  const open = data.buscas.filter(isOpen)
  const ended = data.buscas.find((b) => !isOpen(b))
  const status = open.length ? { busy: true, text: data.pcLigado ? `${open.some((b) => b.estado === 'rodando') ? 'Buscando' : 'Na fila'}: ${open.map((b) => b.nome).join(', ')}` : 'O computador está desligado. A busca começa quando ele ligar.', erro: open.find((b) => b.erro)?.erro }
    : ended?.estado === 'travou' ? { bad: true, text: `"${ended.nome}" parou. ${ended.erro ?? ''}` } : ended && !deck.length ? { text: `"${ended.nome}": ${ended.resultado ?? 'pronto.'}` } : null
  const round = 'grid place-items-center rounded-full border bg-white shadow-sm transition active:scale-95 disabled:opacity-35'

  return (
    <>
      {/* after a like, one line to write takes the place of the searches: the card below never moves */}
      {last?.voto && last.c.de === 'video' ? <Anotar key={last.c.id} c={last.c} onSkip={noted} onDone={() => { noted(); onBank() }} onError={(text) => setMsg({ bad: true, text })} />
        : <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden" role="group" aria-label="Buscas prontas">
        <button type="button" onClick={() => setSearch(true)} className="h-11 shrink-0 rounded-full bg-navy px-4 text-[13px] font-semibold text-paper">Nova busca</button>
        {data.prontas.map((p) => { const on = open.some((b) => b.nome === p.nome); return <button key={p.id} type="button" disabled={on} onClick={() => run(p)} className="h-11 shrink-0 rounded-full border border-navy/15 bg-white px-3.5 text-[13px] font-semibold disabled:opacity-55">{p.nome}{on && '…'}</button> })}
      </div>}
      {status && <p role="status" className={`mt-2 flex items-center gap-2 rounded-xl px-3 py-2 text-[13px] leading-snug ${status.bad ? 'bg-signal/10' : 'bg-navy/[0.05]'}`}>{status.busy && <span aria-hidden="true" className="h-2 w-2 shrink-0 animate-pulse rounded-full bg-navy" />}<span className="min-w-0 break-words">{status.text}{status.erro && ` ${status.erro} Vai tentar de novo.`}</span></p>}
      {msg && <p role={msg.bad ? 'alert' : 'status'} className={`mt-2 rounded-xl px-3 py-2 text-[13px] ${msg.bad ? 'bg-signal/10' : 'bg-[#17A673]/[0.14]'}`}>{msg.text}</p>}

      {!top ? (
        <div className="mt-6 max-w-md">
          <h2 className="text-[20px] font-extrabold leading-tight">{open.length ? 'Os vídeos já vêm' : 'Nada para escolher agora'}</h2>
          <p className="mt-1 text-[14px] leading-snug text-navy/75">{open.length ? 'Uma busca leva cerca de 1 minuto. Pode sair desta página: eles ficam esperando aqui.' : 'Toque numa busca pronta acima, ou faça a sua.'}</p>
          {last && <button type="button" onClick={undo} className={`${btn} mt-3 border border-navy/20 bg-white`}>Desfazer a última</button>}
        </div>
      ) : (
        <div className="mt-3 lg:grid lg:grid-cols-[360px_minmax(0,420px)] lg:gap-10">
          <div className="mx-auto w-full max-w-[380px]">
            <div className="relative h-[clamp(240px,calc(100dvh-24rem),640px)] lg:h-[clamp(400px,calc(100dvh-17rem),700px)]">
              {deck[1] && <div aria-hidden="true" className="absolute inset-x-3 bottom-[-6px] top-3 overflow-hidden rounded-3xl bg-navy opacity-60">{deck[1].capa && <img src={api.adminIdeiaCapaUrl(origem(deck[1]))} alt="" className="h-full w-full object-cover" />}</div>}
              <Cartao key={top.id} c={top} brands={data.brands} playing={playing} onPlay={() => setPlaying(true)} onAnswer={answer} out={out} />
            </div>
            <div className="mt-5 flex items-center justify-center gap-6">
              <button type="button" aria-label="Não gostei" title="Não gostei (←)" disabled={Boolean(out)} onClick={() => answer(false)} className={`${round} h-16 w-16 border-signal/40 text-signal`}><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg></button>
              <button type="button" aria-label="Desfazer" title="Desfazer (Z)" disabled={!last || Boolean(out)} onClick={undo} className={`${round} h-11 w-11 border-navy/15`}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9h10a6 6 0 0 1 0 12h-3M4 9l5-5M4 9l5 5" /></svg></button>
              <button type="button" aria-label="Gostei" title="Gostei (→)" disabled={Boolean(out)} onClick={() => answer(true)} className={`${round} h-16 w-16 border-[#17A673]/50 text-[#0F8A5F]`}><svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 20.5S3.5 15.6 3.5 9.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 8.5 2.4c0 6.2-8.5 11.1-8.5 11.1z" /></svg></button>
            </div>
          </div>
          <Comentarios c={top} />
        </div>
      )}
      {search && <BuscarVideos data={data} onClose={closeSearch} onProntas={(prontas) => setData((d) => ({ ...d, prontas }))} onAsked={() => { setSearch(false); load() }} />}
    </>
  )
}

const TIRAR = { video: (id) => api.adminVideoVoto(id, false), meme: (id) => api.adminMemeVoto(id, false), pauta: (id) => api.adminPautaVoto(id, false), link: (id) => api.adminGuardarApagar(id) }

function Detalhe({ i, brands, onClose, onChanged }) {
  const go = useNavigate()
  const [nota, setNota] = useState(i.nota ?? '')
  const [err, setErr] = useState('')
  const id = i.origem.split(':')[1]
  const act = async (fn) => { setErr(''); try { await fn(); onChanged() } catch (x) { setErr(x.message) } }
  const usos = i.usos.map((u) => `${brands.find((b) => b.key === u.brand)?.name} (${u.semana.slice(8)}/${u.semana.slice(5, 7)})`).join(', ')
  return (
    <Sheet label={i.autor ? `@${i.autor}` : i.titulo.slice(0, 40)} onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-5 pt-1 sm:px-6">
        {clipe(i.link) ? <Player key={i.link} links={[i.link]} onClose={onClose} /> : i.link && <a href={i.link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-2">Abrir o original ↗</a>}
        <p className="break-words text-[14px] leading-snug">{i.titulo}</p>
        {i.views !== null && <p className="mt-1 text-[12px] text-navy/70">{curto(i.views)} views{i.vezes !== null && ` · ${vezesTexto(i.vezes)} o normal do criador`}</p>}
        {usos && <p className="mt-1 text-[12px] font-semibold text-navy/70">Já usada: {usos}</p>}
        {i.de === 'video' ? (
          <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); act(() => api.adminVideoVoto(id, true, nota.trim() || null)) }}>
            <input aria-label="Sua ideia para este vídeo" value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} placeholder="Sua ideia para este vídeo" className={field} />
            <button type="submit" disabled={nota.trim() === (i.nota ?? '')} className={`${btn} border border-navy/20 bg-white`}>Salvar</button>
          </form>
        ) : i.nota && <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-navy/[0.05] px-3 py-2.5 text-[13px] leading-snug">{i.nota}</p>}
        {i.top?.length > 0 && <ul aria-label="Comentários" className="mt-3 divide-y divide-navy/[0.08]">{i.top.map((t, n) => <li key={n} className="flex items-baseline justify-between gap-3 py-2 text-[13px] leading-snug"><span className="min-w-0 break-words">{t.texto}</span><span className="shrink-0 text-[12px] tabular-nums text-navy/70">{curto(t.curtidas)} ♥</span></li>)}</ul>}
        {TIRAR[i.de] && <button type="button" onClick={() => act(() => TIRAR[i.de](id))} className="mt-2 inline-flex min-h-11 items-center text-[13px] font-semibold text-navy/70 underline underline-offset-2">Tirar do banco</button>}
      </div>
      <div className="shrink-0 border-t border-navy/[0.08] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
        {err && <p role="alert" className="mb-2 text-[13px] font-semibold text-[#C8102E]">{err}</p>}
        <button type="button" onClick={() => go(`/admin/planejamento${i.de === 'cliente' ? `?marca=${i.brand}` : ''}`, { state: { ideia: i } })} className={`${btn} w-full bg-navy text-paper`}>Usar no planejamento</button>
      </div>
    </Sheet>
  )
}

function Banco({ banco, error, load }) {
  const [seen, setSeen] = useState(null)
  const [link, setLink] = useState('')
  const [msg, setMsg] = useState(null)
  const close = useCallback(() => setSeen(null), [])
  const add = async (e) => {
    e.preventDefault()
    setMsg(null)
    const v = link.trim()
    try { await api.adminGuardar(null, /^https?:\/\//i.test(v) ? v : `https://${v}`, null); setLink(''); await load(); setMsg({ text: 'No banco ✓ A miniatura chega em alguns minutos, quando o site dela deixa.' }) } catch (x) { setMsg({ bad: true, text: x.field === 'link' ? 'Use um link do Instagram, TikTok, YouTube, Pinterest ou Google Drive.' : x.message }) }
  }
  return (
    <div className="mt-3">
      <form onSubmit={add} aria-label="Colar link" className="mb-3 flex max-w-xl gap-2">
        <input aria-label="Link" inputMode="url" autoCapitalize="none" value={link} maxLength={500} onChange={(e) => setLink(e.target.value)} placeholder="Colar link do Instagram, TikTok…" className={field} />
        <button type="submit" disabled={!link.trim()} className={`${btn} bg-navy text-paper`}>Guardar</button>
      </form>
      {msg && <p role={msg.bad ? 'alert' : 'status'} className={`mb-3 rounded-xl px-3 py-2 text-[13px] ${msg.bad ? 'bg-signal/10' : 'bg-[#17A673]/[0.14]'}`}>{msg.text}</p>}
      {error && <p className="mb-3 rounded-xl bg-signal/10 px-4 py-3 text-[13px]">Não foi possível carregar agora. <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button></p>}
      {!banco ? !error && <div aria-busy="true" aria-label="Carregando" className="h-64 animate-pulse rounded-2xl bg-navy/[0.05]" />
        : <Grade banco={banco} onPick={(i) => setSeen(i)}><p className="text-[14px] text-navy/75">Ainda vazio. Escolha vídeos na outra aba, ou cole um link acima.</p></Grade>}
      {seen && <Detalhe key={seen.origem} i={seen} brands={banco.brands} onClose={close} onChanged={() => { setSeen(null); load() }} />}
    </div>
  )
}

export default function Ideias() {
  const [q, setQ] = useSearchParams()
  const aba = q.get('aba') === 'banco' ? 'banco' : 'escolher'
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const { banco, error: bankError, load: loadBank } = useBanco()
  const load = useCallback(() => api.adminIdeias().then((d) => { setData(d); setError(false) }, () => setError(true)), [])
  useEffect(() => { load() }, [load])
  const waiting = data?.buscas.some(isOpen)
  useEffect(() => {
    if (!waiting) return undefined
    const t = setInterval(() => { if (!document.hidden) load() }, POLL)
    return () => clearInterval(t)
  }, [waiting, load])
  return (
    <div className="px-4 pb-8 pt-4 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h1 className="text-[22px] font-extrabold leading-tight tracking-tight">Ideias</h1>
        <div role="group" aria-label="Ver" className="flex rounded-full border border-navy/15 bg-white p-0.5">
          {[['escolher', 'Escolher'], ['banco', 'Banco', banco?.itens.length]].map(([k, l, n]) => <button key={k} type="button" aria-pressed={aba === k} onClick={() => setQ(k === 'banco' ? { aba: k } : {}, { replace: true })} className={`h-10 rounded-full px-4 text-[13px] font-semibold ${aba === k ? 'bg-navy text-paper' : ''}`}>{l}{n ? <span className="ml-1.5 tabular-nums opacity-75">{n}</span> : null}</button>)}
        </div>
      </div>
      {aba === 'banco' ? <Banco banco={banco} error={bankError} load={loadBank} />
        : data ? <Escolher data={data} setData={setData} load={load} onBank={loadBank} />
          : error ? <p className="mt-4 rounded-xl bg-signal/10 px-4 py-3 text-[13px]">Não foi possível carregar agora. <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button></p>
            : <div aria-busy="true" aria-label="Carregando" className="mx-auto mt-4 h-[60dvh] max-w-[380px] animate-pulse rounded-3xl bg-navy/[0.05] lg:mx-0" />}
    </div>
  )
}
