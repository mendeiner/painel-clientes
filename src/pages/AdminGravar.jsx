// /admin/gravar/:id — the shooting mode (6.9.2.10). Bruno holds the phone in one hand, shows the reference to the people on set and films it.
//   One idea at a time, one official player at a time, the whole screen. "Gravado ✓" goes to the next one still missing.
//   On a bad connection nothing is lost: a mark is kept on the phone (localStorage), sent again by itself, and the screen says it isn't saved yet.
//   A draft's mark = "já tem material"; a Notion post's mark stays in the panel (server: lib/gravar.php).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { comCapa } from '../components/Banco'
import { clipe } from '../components/Clipe'
import { FORMATO, Quadro } from '../components/GravacaoRelatorio'

const RETRY = 20_000
const key = (id) => `gravar:${id}`
const read = (store, k) => { try { return JSON.parse(window[store].getItem(k)) } catch { return null } }
const write = (store, k, v) => { try { window[store].setItem(k, JSON.stringify(v)) } catch { /* full or blocked: only the memory of this visit */ } }
/** The reference repeats until he moves on. Instagram's player has no such option. */
const emLoop = (c) => c.rede === 'tiktok' ? `${c.src}&loop=1` : c.rede === 'youtube' ? `${c.src}&loop=1&playlist=${c.src.match(/embed\/([\w-]+)/)[1]}` : c.src

/** The screen stays on while this page is open (where the phone allows it). The lock is lost when the app is hidden: ask again. */
function useTelaAcesa() {
  useEffect(() => {
    let lock = null
    let off = false
    const ask = async () => {
      if (off || document.visibilityState !== 'visible' || (lock && !lock.released)) return
      try { lock = await navigator.wakeLock?.request('screen'); if (off) lock?.release() } catch { /* battery saver: the phone decides */ }
    }
    ask()
    document.addEventListener('visibilitychange', ask)
    document.addEventListener('pointerdown', ask) // some phones only allow it after a touch
    return () => { off = true; document.removeEventListener('visibilitychange', ask); document.removeEventListener('pointerdown', ask); lock?.release?.().catch(() => {}) }
  }, [])
}

/** Swipe outside the player (the player keeps its own touches). */
function useSwipe(go) {
  const from = useRef(null)
  return {
    onTouchStart: (e) => { from.current = e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null },
    onTouchEnd: (e) => {
      if (!from.current) return
      const [x, y] = [e.changedTouches[0].clientX - from.current[0], e.changedTouches[0].clientY - from.current[1]]
      from.current = null
      if (Math.abs(x) > 50 && Math.abs(x) > 1.5 * Math.abs(y)) go(x < 0 ? 1 : -1)
    },
  }
}

/** TikTok's player always starts muted, and a meme is half sound: turn it on once it plays (its documented messages).
 *  A phone that refuses sound without a tap in the player pauses it: then it goes on muted, and the player's own button is there. */
function useSom(on) {
  const frame = useRef(null)
  useEffect(() => {
    if (!on) return undefined
    let asked = 0
    const say = (type) => frame.current?.contentWindow?.postMessage({ 'x-tiktok-player': true, type }, 'https://www.tiktok.com')
    const hear = (e) => {
      if (e.origin !== 'https://www.tiktok.com' || e.source !== frame.current?.contentWindow || e.data?.type !== 'onStateChange') return
      if (e.data.value === 1 && !asked) { asked = Date.now(); say('unMute') }
      else if (e.data.value === 2 && asked > 1 && Date.now() - asked < 1500) { asked = 1; say('mute'); say('play') }
    }
    window.addEventListener('message', hear)
    return () => window.removeEventListener('message', hear)
  }, [on])
  return frame
}

function Video({ i, c }) {
  const [play, setPlay] = useState(() => navigator.onLine && Boolean(navigator.userActivation?.hasBeenActive)) // after a reload the browser wants a tap first
  const [offline, setOffline] = useState(!navigator.onLine)
  const [gone, setGone] = useState(false)
  const frame = useSom(play && c.rede === 'tiktok')
  useEffect(() => {
    const f = () => setOffline(!navigator.onLine)
    window.addEventListener('online', f)
    window.addEventListener('offline', f)
    return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f) }
  }, [])
  if (play) return <iframe ref={frame} src={emLoop(c)} title="Vídeo de referência" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className={`block h-full w-full border-0 ${c.rede === 'instagram' ? 'mx-auto max-w-[540px] bg-white' : 'bg-black'}`} />
  return (
    <button type="button" aria-label="Ver o vídeo" onClick={() => { if (navigator.onLine) setPlay(true); else setOffline(true) }} className="relative grid h-full w-full touch-pan-y place-items-center overflow-hidden bg-black">
      {comCapa(i.origem) && !gone && <img src={api.adminIdeiaCapaUrl(i.origem)} alt="" onError={() => setGone(true)} className="absolute inset-0 h-full w-full object-contain" />}
      {offline ? <span className="relative mx-6 rounded-2xl bg-navy px-4 py-3 text-[16px] font-semibold text-paper">Sem internet: o vídeo volta a tocar quando ela voltar.</span>
        : <span aria-hidden="true" className="relative grid h-20 w-20 place-items-center rounded-full bg-paper/95"><svg width="32" height="32" viewBox="0 0 24 24" fill="#01224D"><path d="M7 4.5v15l13-7.5z" /></svg></span>}
    </button>
  )
}

/** No video to show: the idea's own words, big enough for everybody on set. */
function Palavras({ i }) {
  const [gone, setGone] = useState(false)
  return (
    <div className="flex h-full flex-col overflow-y-auto px-5 py-4">
      <div className="m-auto w-full max-w-[640px]">
        {comCapa(i.origem) && !gone && <img src={api.adminIdeiaCapaUrl(i.origem)} alt="" onError={() => setGone(true)} className="mb-4 max-h-[36dvh] rounded-2xl object-contain" />}
        <p className="break-words text-[clamp(28px,8.5vw,44px)] font-extrabold leading-[1.1]">{i.titulo}</p>
        {i.nota && <p className="mt-4 whitespace-pre-line break-words text-[clamp(20px,5.6vw,28px)] font-medium leading-snug">{i.nota}</p>}
        {i.link && <a href={i.link} target="_blank" rel="noreferrer" className="mt-3 inline-flex min-h-12 items-center text-[17px] font-semibold underline underline-offset-4">Abrir o link ↗</a>}
      </div>
    </div>
  )
}

function Lista({ itens, done, onGo, id, start }) {
  const n = itens.length
  return (
    <div className="mx-auto h-full w-full max-w-[640px] overflow-y-auto px-4 py-4">
      <h1 data-fim className="text-[32px] font-extrabold leading-tight">{done} de {n} {n === 1 ? 'gravado' : 'gravados'}</h1>
      <p className="mt-1 text-[17px] font-medium">{done === n ? 'Tudo gravado. Bom trabalho!' : n - done === 1 ? 'Falta 1. Toque nela para abrir.' : `Faltam ${n - done}. Toque em uma para abrir.`}</p>
      <ul aria-label="Ideias desta gravação" className="mt-4 flex flex-col gap-2">
        {itens.map((i, k) => (
          <li key={i.id}>
            <button type="button" onClick={() => onGo(k)} className={`flex w-full items-center gap-3 rounded-2xl p-2 text-left ${i.feito ? 'bg-paper/[0.07]' : 'bg-paper/15'}`}>
              <Quadro i={i} className="h-16 w-[46px]" />
              <span className="line-clamp-2 min-w-0 flex-1 break-words text-[16px] font-semibold leading-snug">{i.titulo}</span>
              <span className={`shrink-0 text-[14px] font-bold ${i.feito ? 'text-[#7BE0B4]' : ''}`}>{i.feito ? 'Gravado ✓' : 'Falta'}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="mt-4 flex flex-wrap gap-2 pb-4">
        {done < n && <button type="button" onClick={start} className="inline-flex min-h-14 flex-1 items-center justify-center rounded-2xl bg-signal px-4 text-[17px] font-extrabold whitespace-nowrap">Gravar o que falta</button>}
        <Link to={`/admin/item/${id}`} replace className="inline-flex min-h-14 flex-1 items-center justify-center rounded-2xl border border-paper/40 px-4 text-[16px] font-bold whitespace-nowrap">Página da gravação</Link>
      </div>
    </div>
  )
}

const top = 'inline-flex h-11 shrink-0 items-center rounded-xl px-3 text-[14px] font-semibold whitespace-nowrap'
const arrow = 'grid h-16 w-16 shrink-0 place-items-center rounded-2xl bg-paper/15 text-[36px] leading-none transition active:scale-95 disabled:opacity-30'

export default function AdminGravar() {
  const { id } = useParams()
  return <Gravar key={id} id={id} />
}

function Gravar({ id }) {
  const navigate = useNavigate()
  const [q, setQ] = useSearchParams()
  const [saved] = useState(() => read('localStorage', key(id)) ?? {})
  const [rec, setRec] = useState(() => read('sessionStorage', key(id)))
  const [error, setError] = useState(null) // the page itself didn't load
  const [pos, setPos] = useState(() => q.get('em') ?? saved.pos ?? null) // an item's id, 'fim' = the list; null = the first still missing
  const [pend, setPend] = useState(saved.pend ?? {}) // item id → on: marks the server doesn't have yet
  const [fail, setFail] = useState(null) // the last answer that kept a mark from being saved
  const [last, setLast] = useState(null) // the last mark, for "Desfazer"
  const [note, setNote] = useState('')
  const [so, setSo] = useState(false) // only the video
  const pendRef = useRef(pend)
  const running = useRef(false)
  useTelaAcesa()

  const load = useCallback(() => api.adminItem(id).then((d) => {
    setError(null)
    if (d.kind !== 'recording') return setError({ status: 404 })
    setRec(d.item)
    return write('sessionStorage', key(id), d.item)
  }, setError), [id])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (q.has('em')) setQ({}, { replace: true }) }, [q, setQ])
  useEffect(() => { write('localStorage', key(id), { pos, pend }) }, [id, pos, pend])

  const setPending = useCallback((f) => { pendRef.current = f(pendRef.current); setPend(pendRef.current) }, [])
  const mudar = useCallback((item, feito) => setRec((r) => {
    if (!r) return r
    const n = { ...r, itens: r.itens.map((i) => (i.id === item ? { ...i, feito } : i)) }
    write('sessionStorage', key(id), n)
    return n
  }), [id])
  const send = useCallback(async () => {
    if (running.current) return
    running.current = true
    try {
      for (let e; (e = Object.entries(pendRef.current)[0]);) {
        const [item, on] = e
        const drop = () => setPending((p) => { const n = { ...p }; if (n[item] === on) delete n[item]; return n })
        try {
          await api.adminGravado(id, item, on)
          mudar(item, on)
          drop()
          setFail(null)
        } catch (x) {
          if (x.status !== 404 && x.status !== 400) { setFail(x); break }
          drop()
          setNote('Uma ideia saiu desta gravação, e a marca dela não foi salva.')
          load()
        }
      }
    } finally { running.current = false }
  }, [id, load, mudar, setPending])
  const waiting = Object.keys(pend).length
  useEffect(() => {
    const again = () => { if (document.visibilityState === 'visible' && Object.keys(pendRef.current).length) send() }
    again()
    const t = setInterval(again, RETRY)
    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => { clearInterval(t); window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again) }
  }, [send])
  useEffect(() => {
    if (!error || error.status === 401 || error.status === 404) return undefined
    window.addEventListener('online', load)
    return () => window.removeEventListener('online', load)
  }, [error, load])

  const itens = (rec?.itens ?? []).map((i) => ({ ...i, feito: pend[i.id] ?? i.feito }))
  const n = itens.length
  const done = itens.filter((i) => i.feito).length
  const missing = itens.findIndex((i) => !i.feito)
  const found = itens.findIndex((i) => i.id === pos)
  const at = pos === 'fim' ? n : found >= 0 ? found : missing >= 0 ? missing : n // n = the list
  const cur = itens[at]
  const go = (k) => { if (k >= 0 && k <= n) { setPos(k === n ? 'fim' : itens[k].id); setNote(''); setLast(null) } }
  const mark = (item, on) => {
    setPending((p) => ({ ...p, [item.id]: on }))
    setNote('')
    send()
  }
  const gravado = () => {
    mark(cur, true)
    setLast(cur)
    const next = [...itens.slice(at + 1), ...itens.slice(0, at)].find((i) => !i.feito)
    setPos(next ? next.id : 'fim')
  }
  const desfazer = (item) => { mark(item, false); setLast(null); setPos(item.id) }
  const swipe = useSwipe((d) => go(at + d))
  useEffect(() => {
    const k = (e) => { if (e.key === 'ArrowRight') go(at + 1); else if (e.key === 'ArrowLeft') go(at - 1) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })
  const capas = itens.map((i) => i.origem).filter(comCapa).join(' ')
  useEffect(() => { capas.split(' ').filter(Boolean).forEach((o) => { new Image().src = api.adminIdeiaCapaUrl(o) }) }, [capas]) // seen even if the internet drops later

  const sair = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate(`/admin/item/${id}`, { replace: true }))
  const c = cur?.link ? clipe(cur.link) : null
  const marcas = `${waiting} ${waiting === 1 ? 'marcação ainda não foi salva' : 'marcações ainda não foram salvas'}`
  const aviso = waiting > 0 && fail ? (fail.status === 401 ? `Sua sessão acabou: ${marcas}. Entre pelo seu link e volte aqui.` : `${fail.status === 0 ? 'Sem internet' : 'O painel não respondeu'}: ${marcas}. Vou tentar de novo sozinho.`)
    : note || (rec && error?.status === 0 ? 'Sem internet: mostrando o que já estava aberto.' : rec && error?.status === 401 ? 'Sua sessão acabou. Entre pelo seu link para salvar as marcas.' : '')

  if (!rec || error?.status === 404) {
    return (
      <main className="grid h-dvh place-items-center bg-navy px-6 text-center text-paper">
        {error ? (
          <div>
            <h1 className="text-[24px] font-extrabold">{error.status === 404 ? 'Gravação não encontrada' : error.status === 401 ? 'Entre pelo seu link' : 'Não deu para abrir'}</h1>
            <p className="mt-1 text-[15px]">{error.status === 404 ? 'Ela pode ter sido apagada no Notion.' : error.status === 401 ? 'Sua sessão acabou.' : error.message}</p>
            <div className="mt-4 flex justify-center gap-2">
              {![401, 404].includes(error.status) && <button type="button" onClick={load} className={`${top} bg-paper text-navy`}>Tentar de novo</button>}
              <Link to="/admin" className={`${top} border border-paper/40`}>Ir para Hoje</Link>
            </div>
          </div>
        ) : <p role="status" className="text-[16px] font-semibold">Abrindo a gravação…</p>}
      </main>
    )
  }
  return (
    <main data-gravar={cur ? cur.id : 'fim'} className={`gravar bg-navy text-paper ${so ? 'so-video' : ''}`}>
      <header className="gravar-topo px-2 pt-[max(0.25rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-1">
          <button type="button" onClick={sair} className={top}>✕&nbsp; Sair</button>
          {cur && <button type="button" onClick={() => go(n)} aria-label={`${at + 1} de ${n}. Ver a lista`} className={`${top} text-[17px] font-extrabold tabular-nums`}>{at + 1} de {n}<span aria-hidden="true" className="ml-1.5 text-[13px]">☰</span></button>}
          {cur && c ? <button type="button" aria-pressed={so} onClick={() => setSo((x) => !x)} className={`gravar-so ${top}`}>{so ? 'Com o texto' : 'Só o vídeo'}</button> : <span className="w-[92px]" />}
        </div>
        {n > 0 && <div aria-hidden="true" className="flex gap-1 px-1 pb-1.5">{itens.map((i, k) => <span key={i.id} className={`h-1.5 flex-1 rounded-full ${i.feito ? 'bg-[#7BE0B4]' : k === at ? 'bg-paper' : 'bg-paper/25'}`} />)}</div>}
        {aviso && <p role="status" data-aviso className="mb-1.5 rounded-xl bg-paper px-3 py-2 text-[14px] font-semibold leading-snug text-navy">{aviso}</p>}
      </header>
      {n === 0 ? (
        <div className="gravar-tudo grid place-items-center px-6 text-center">
          <div>
            <h1 className="text-[26px] font-extrabold leading-tight">Nada escolhido para gravar</h1>
            <p className="mt-1 text-[16px]">Escolha as ideias na página desta gravação.</p>
            <Link to={`/admin/item/${id}`} replace className="mt-4 inline-flex min-h-14 items-center rounded-2xl bg-signal px-5 text-[17px] font-extrabold">Escolher o que gravar</Link>
          </div>
        </div>
      ) : !cur ? (
        <div className="gravar-tudo min-h-0"><Lista itens={itens} done={done} onGo={go} id={id} start={() => go(missing)} /></div>
      ) : (
        <>
          <div key={cur.id} className={`gravar-video min-h-0 overflow-hidden ${c ? 'bg-black' : ''}`} {...swipe}>{c ? <Video i={cur} c={c} /> : <Palavras i={cur} />}</div>
          {c && (
            <div {...swipe} className="gravar-texto touch-pan-y overflow-y-auto px-4 pt-3">
              <h1 className="break-words text-[23px] font-extrabold leading-tight">{cur.titulo}</h1>
              {cur.nota && <p className="mt-1.5 whitespace-pre-line break-words text-[19px] font-medium leading-snug">{cur.nota}</p>}
            </div>
          )}
        </>
      )}
      {cur && (
        <footer {...swipe} className="gravar-botoes touch-pan-y px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2">
          <div className="flex min-h-11 items-center justify-between gap-2 px-1 text-[14px]">
            {last && last.id !== cur.id ? (
              <><span aria-live="polite" className="min-w-0 truncate"><b className="font-bold text-[#7BE0B4]">Gravado ✓</b> {last.titulo}</span>
                <button type="button" onClick={() => desfazer(last)} className="inline-flex min-h-11 shrink-0 items-center px-2 font-bold underline underline-offset-4">Desfazer</button></>
            ) : (
              <><span className="text-paper/80">{[FORMATO[cur.formato], cur.feito ? 'já gravado ✓' : `${done} de ${n} ${n === 1 ? 'gravado' : 'gravados'}`].filter(Boolean).join(' · ')}</span>
                {c && <a href={cur.link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 shrink-0 items-center px-2 font-semibold underline underline-offset-4">Original ↗</a>}</>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" aria-label="Ideia anterior" disabled={at === 0} onClick={() => go(at - 1)} className={arrow}>‹</button>
            {cur.feito
              ? <button type="button" onClick={() => desfazer(cur)} className="h-16 min-w-0 flex-1 rounded-2xl border-2 border-[#7BE0B4] text-[17px] font-extrabold text-[#7BE0B4]">Desfazer gravado</button>
              : <button type="button" onClick={gravado} className="h-16 min-w-0 flex-1 rounded-2xl bg-signal text-[20px] font-extrabold transition active:scale-[0.98]">Gravado ✓</button>}
            <button type="button" aria-label={at === n - 1 ? 'Ver a lista' : 'Próxima ideia'} onClick={() => go(at + 1)} className={arrow}>›</button>
          </div>
        </footer>
      )}
    </main>
  )
}
