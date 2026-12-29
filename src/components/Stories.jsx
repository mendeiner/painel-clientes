// Stories as on Instagram: a row of the brands' pictures with a coloured ring (new), a grey ring (already seen) or none
// (nothing on air), and a full-screen player. "No ar" = what Instagram shows now, the last 24 h.
// Seen / not seen belongs to the person who logged in. Bruno's row also says who saw each one.
// While Bruno has not approved it, it only shows in the preview (vite.stories.config.js sets VITE_STORIES).
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { api, viewingAs } from '../lib/api'
import BrandLogo from './BrandLogo'

export const STORIES_ON = import.meta.env.VITE_STORIES === '1'
const IMAGE_MS = 5000
const HOLD_MS = 250
const RING = 'linear-gradient(45deg, #F9CE34, #EE2A7B 55%, #6228D7)'

/** "há 12 min" · "há 3 h", by the server's clock. */
export function ago(at, now) {
  const min = Math.max(1, Math.round((Date.parse(now) - Date.parse(at)) / 60000))
  return min < 60 ? `há ${min} min` : `há ${Math.floor(min / 60)} h`
}

export default function StoriesTray({ brands, admin = false, className = '' }) {
  const [data, setData] = useState(null)
  const [open, setOpen] = useState(null)
  const load = useCallback(() => (admin ? api.adminStories() : api.stories()).then(setData).catch(() => { /* no row is better than an error here */ }), [admin])
  useEffect(() => {
    load()
    const back = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [load])
  const seen = useCallback((id) => {
    setData((d) => d && { ...d, marcas: d.marcas.map((m) => ({ ...m, stories: m.stories.map((s) => (s.id === id ? { ...s, visto: true } : s)) })) })
    if (!viewingAs()) (admin ? api.adminStoryVisto(id) : api.storyVisto(id)).catch(() => { /* asked again next time */ })
  }, [admin])
  const close = useCallback(() => { setOpen(null); load() }, [load])
  if (!data) return null

  const groups = brands.map((brand) => ({ brand, stories: data.marcas.find((m) => m.brand === brand.key)?.stories ?? [] }))
  const show = (g) => {
    const live = groups.filter((x) => x.stories.length)
    const s = g.stories.findIndex((x) => !x.visto)
    setOpen({ groups: live, now: data.agora, start: { g: live.indexOf(g), s: Math.max(0, s) } })
  }
  return (
    <section aria-label="Stories no ar" className={className}>
      <ul className="flex gap-3 overflow-x-auto [scrollbar-width:none]">
        {groups.map((g) => {
          const n = g.stories.length
          const fresh = g.stories.filter((s) => !s.visto).length
          const label = !n ? `${g.brand.name}: nenhum story no ar` : `${g.brand.name}: ${n} ${n === 1 ? 'story' : 'stories'} no ar, ${fresh ? `${fresh} para ver` : 'todos vistos'}`
          return (
            <li key={g.brand.key} className="w-[80px] shrink-0">
              <button type="button" disabled={!n} onClick={() => show(g)} aria-label={label} data-ring={!n ? 'nenhum' : fresh ? 'novo' : 'visto'}
                className="block w-full text-center transition enabled:active:scale-95">
                <span className="mx-auto grid h-[76px] w-[76px] place-items-center rounded-full"
                  style={{ background: !n ? 'transparent' : fresh ? RING : 'rgba(1,34,77,.22)' }}>
                  <span className={`grid place-items-center rounded-full bg-mist ${fresh || !n ? 'h-[70px] w-[70px]' : 'h-[72px] w-[72px]'}`}>
                    <BrandLogo brand={g.brand} size={64} ring={false} className={n ? '' : 'opacity-45 grayscale'} />
                  </span>
                </span>
                <span className={`mt-1 block truncate text-[12px] leading-tight ${fresh ? 'font-bold' : 'font-medium text-navy/70'}`}>{g.brand.name}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {open && <StoryPlayer {...open} admin={admin} onSeen={seen} onClose={close} />}
    </section>
  )
}

/** One picture or video. A new key per story, so every one starts from zero. */
function Slide({ story, paused, muted, bar, onDone, onNeedMute }) {
  const video = useRef(null)
  const spent = useRef(0)
  const done = useRef(onDone)
  done.current = onDone
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const film = story.tipo === 'video' && !failed

  useEffect(() => {
    const v = video.current
    if (!v) return
    v.muted = muted
    if (paused) v.pause()
    else v.play().catch((e) => { if (e.name === 'NotAllowedError' && !muted) onNeedMute() })
  }, [paused, muted, film, onNeedMute])

  useEffect(() => {
    let raf
    let last = null
    const tick = (t) => {
      const v = video.current
      if (!v && ready && !paused && last !== null) spent.current += t - last
      last = t
      const p = v ? (v.duration ? v.currentTime / v.duration : 0) : spent.current / IMAGE_MS
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, p)})`
      if (!v && p >= 1) done.current()
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [ready, paused, bar])

  if (failed) {
    return <p className="grid h-full place-items-center px-10 text-center text-[15px] font-semibold">Este story não carregou aqui. Veja no Instagram.</p>
  }
  return (
    <>
      {film
        ? <video ref={video} src={story.url} poster={story.capa ?? undefined} playsInline preload="auto" onPlaying={() => setReady(true)} onEnded={onDone} onError={() => { setFailed(true); setReady(true) }} className="h-full w-full object-contain" />
        : <img src={story.url} alt="" draggable={false} referrerPolicy="no-referrer" onLoad={() => setReady(true)} onError={() => { setFailed(true); setReady(true) }} className="h-full w-full object-contain" />}
      {!ready && <span role="status" aria-label="Carregando" className="absolute left-1/2 top-1/2 -ml-4 -mt-4 h-8 w-8 animate-spin rounded-full border-2 border-paper/30 border-t-paper" />}
    </>
  )
}

const icon = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2.2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true }
const round = 'grid h-11 w-11 shrink-0 place-items-center rounded-full text-paper transition hover:bg-paper/15'

function StoryPlayer({ groups, now, start, admin, onSeen, onClose }) {
  const [at, setAt] = useState(start)
  const [held, setHeld] = useState(false)
  const [stopped, setStopped] = useState(false)
  const [muted, setMuted] = useState(false)
  const dialog = useRef(null)
  const bar = useRef(null)
  const press = useRef(null)
  const { brand, stories } = groups[at.g]
  const story = stories[at.s]
  const needMute = useCallback(() => setMuted(true), [])

  const next = () => {
    if (at.s + 1 < stories.length) setAt({ g: at.g, s: at.s + 1 })
    else jump(1)
  }
  const prev = () => {
    if (at.s > 0) setAt({ g: at.g, s: at.s - 1 })
    else if (at.g > 0) setAt({ g: at.g - 1, s: groups[at.g - 1].stories.length - 1 })
  }
  /** To the next / previous brand; after the last one the player closes. */
  const jump = (d) => {
    if (at.g + d >= groups.length) onClose()
    else if (at.g + d >= 0) setAt({ g: at.g + d, s: 0 })
  }

  useEffect(() => {
    const d = dialog.current
    if (!d.open) d.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = '' }
  }, [])
  useEffect(() => { onSeen(story.id) }, [story.id, onSeen])

  const down = (e) => { if (e.button === 0) { press.current = { x: e.clientX, y: e.clientY, t: performance.now() }; e.currentTarget.setPointerCapture(e.pointerId); setHeld(true) } }
  const up = (e) => {
    const p = press.current
    press.current = null
    setHeld(false)
    if (!p) return
    const dx = e.clientX - p.x
    const dy = e.clientY - p.y
    if (dy > 90 && dy > Math.abs(dx)) onClose()
    else if (Math.abs(dx) > 60) jump(dx < 0 ? 1 : -1)
    else if (performance.now() - p.t < HOLD_MS) {
      const box = e.currentTarget.getBoundingClientRect()
      if (e.clientX - box.left < box.width / 3) prev()
      else next()
    }
  }
  const key = (e) => {
    if (e.key === 'ArrowRight') next()
    else if (e.key === 'ArrowLeft') prev()
    else if (e.key === ' ' && e.target === dialog.current) { e.preventDefault(); setStopped((x) => !x) }
  }
  const names = story.vistoPor?.map((n) => n.split(' ')[0]) ?? []
  const pill = 'inline-flex h-10 items-center rounded-full border border-paper/50 px-4 text-[13px] font-semibold text-paper transition hover:bg-paper/15'

  return (
    <dialog ref={dialog} aria-label={`Stories de ${brand.name}`} onCancel={(e) => { e.preventDefault(); onClose() }} onKeyDown={key}
      className="m-0 h-[100dvh] max-h-none w-screen max-w-none select-none bg-[#0B0F16] p-0 text-paper outline-none">
      <div className="flex h-full items-center justify-center gap-3">
        <button type="button" onClick={prev} aria-label="Story anterior" className={`${round} hidden bg-paper/10 sm:grid ${at.g || at.s ? '' : 'invisible'}`}><svg {...icon}><path d="m15 6-6 6 6 6" /></svg></button>
        <div className="flex h-full w-full flex-col sm:h-[min(94dvh,860px)] sm:w-[calc((min(94dvh,860px)-64px)*9/16)]">
          <div data-stage className="relative min-h-0 flex-1 overflow-hidden bg-black sm:rounded-2xl">
            <Slide key={`${at.g}-${story.id}`} story={story} paused={held || stopped} muted={muted} bar={bar} onDone={next} onNeedMute={needMute} />
            <div className="absolute inset-0 touch-none" data-tap onPointerDown={down} onPointerUp={up} onPointerCancel={() => { press.current = null; setHeld(false) }} onContextMenu={(e) => e.preventDefault()} />
            <div className={`pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/65 to-transparent px-2.5 pb-8 pt-[max(0.6rem,env(safe-area-inset-top))] transition-opacity ${held ? 'opacity-0' : ''}`}>
              <div className="flex gap-1" aria-hidden="true">
                {stories.map((s, i) => {
                  const state = i < at.s ? 1 : 0
                  return (
                    <span key={`${brand.key}-${i}-${i === at.s ? 'agora' : state}`} className="h-[3px] flex-1 overflow-hidden rounded-full bg-paper/35">
                      <span ref={i === at.s ? bar : undefined} className="block h-full origin-left bg-paper" style={{ transform: `scaleX(${state})` }} />
                    </span>
                  )
                })}
              </div>
              <div className="mt-1.5 flex items-center gap-2 pl-0.5">
                <BrandLogo brand={brand} size={34} ring={false} />
                <p className="min-w-0 flex-1 truncate text-[14px] font-bold">{brand.name} <span className="font-medium text-paper/80">{ago(story.at, now)}</span></p>
                <span className="pointer-events-auto flex">
                  {story.tipo === 'video' && (
                    <button type="button" onClick={() => setMuted((m) => !m)} aria-label={muted ? 'Ligar o som' : 'Desligar o som'} className={round}>
                      <svg {...icon}><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />{muted ? <path d="m16 9.500 5 5m0-5-5 5" /> : <path d="M15.500 9a4.200 4.200 0 0 1 0 6M18.200 6.500a8 8 0 0 1 0 11" />}</svg>
                    </button>
                  )}
                  <button type="button" onClick={() => setStopped((x) => !x)} aria-label={stopped ? 'Continuar' : 'Pausar'} className={round}>
                    <svg {...icon}>{stopped ? <path d="M8 5.500v13l10.500-6.500z" fill="currentColor" /> : <path d="M9 6v12M15 6v12" />}</svg>
                  </button>
                  <button type="button" onClick={onClose} aria-label="Fechar" className={round}><svg {...icon}><path d="M6 6l12 12M18 6 6 18" /></svg></button>
                </span>
              </div>
            </div>
          </div>
          <div className="flex min-h-[64px] shrink-0 flex-wrap items-center gap-2 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
            {admin && <p className="min-w-0 flex-1 text-[13px] font-semibold" data-visto-por>{names.length ? `Visto por ${names.join(', ')}` : 'Ninguém do cliente viu ainda'}</p>}
            {story.post && <Link to={admin ? `/admin/item/${story.post}` : `/post/${story.post}`} className={pill}>Ver este post</Link>}
            {story.link && <a href={story.link} target="_blank" rel="noopener noreferrer" className={pill}>Abrir no Instagram</a>}
          </div>
        </div>
        <button type="button" onClick={next} aria-label="Próximo story" className={`${round} hidden bg-paper/10 sm:grid`}><svg {...icon}><path d="m9 6 6 6-6 6" /></svg></button>
      </div>
    </dialog>
  )
}
