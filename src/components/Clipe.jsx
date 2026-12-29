// 6.9.2.7.2 A reference clip played inside the panel, in the network's own official player (YouTube, TikTok, Instagram).
//   The player is only loaded after a tap (many iframes make the phone slow) and only one is open at a time, so two clips never
//   play over each other. The link to the original always stays: a video its owner doesn't let play elsewhere still opens there.
import { useEffect, useState } from 'react'

const NOME = { youtube: 'YouTube', tiktok: 'TikTok', instagram: 'Instagram' }

/** A link → its player, or null when it can't be played here (a short link, a profile, Drive…). Only the id is used, never the link itself. */
export function clipe(link) {
  let u
  try { u = new URL(link) } catch { return null }
  if (u.protocol !== 'https:') return null
  const host = u.hostname.replace(/^(www|m)\./, '')
  const yt = host === 'youtu.be' ? u.pathname.match(/^\/([\w-]{11})\/?$/)?.[1] : host === 'youtube.com' ? u.pathname.match(/^\/shorts\/([\w-]{11})\/?$/)?.[1] ?? (u.pathname === '/watch' ? u.searchParams.get('v')?.match(/^[\w-]{11}$/)?.[0] : null) : null
  if (yt) return { rede: 'youtube', src: `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&playsinline=1&rel=0`, forma: u.pathname.startsWith('/shorts/') ? 'aspect-[9/16]' : 'aspect-video' }
  const tk = host === 'tiktok.com' && u.pathname.match(/^\/@[\w.]+\/video\/(\d{5,30})\/?$/)?.[1]
  if (tk) return { rede: 'tiktok', src: `https://www.tiktok.com/player/v1/${tk}?autoplay=1&rel=0`, forma: 'aspect-[9/16]' }
  const ig = host === 'instagram.com' && u.pathname.match(/^\/(?:[\w.]+\/)?(p|reels?|tv)\/([\w-]{5,30})\/?$/)
  if (ig) return { rede: 'instagram', src: `https://www.instagram.com/${ig[1] === 'reels' ? 'reel' : ig[1]}/${ig[2]}/embed/`, forma: 'h-[600px]' }
  return null
}

let closeLast = null
/** [open, setOpen]: opening one clip closes the one that was playing. */
export function useClipe() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!open) return undefined
    const close = () => setOpen(false)
    closeLast?.()
    closeLast = close
    return () => { if (closeLast === close) closeLast = null }
  }, [open])
  return [open, setOpen]
}

const bar = 'inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-2'

/** links: the clip, or up to three of them (the idea's references). */
export function Player({ links, onClose }) {
  const [n, setN] = useState(0)
  const link = links[n]
  const c = clipe(link)
  return (
    <div data-clipe={c?.rede ?? 'fora'} className="mx-auto w-full max-w-[320px]">
      {links.length > 1 && (
        <div role="group" aria-label="Vídeos de referência" className="mb-2 flex gap-1.5">
          {links.map((l, i) => <button key={l} type="button" aria-pressed={i === n} onClick={() => setN(i)} className={`h-10 flex-1 rounded-xl border text-[13px] font-semibold ${i === n ? 'border-navy bg-navy text-paper' : 'border-navy/20 bg-white'}`}>Vídeo {i + 1}</button>)}
        </div>
      )}
      {c ? <iframe key={c.src} src={c.src} title={`Vídeo no ${NOME[c.rede]}`} allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
        className={`block w-full rounded-xl border-0 bg-navy ${c.forma}`} />
        : <p className="rounded-xl bg-navy/[0.05] px-3 py-3 text-[13px]">Este vídeo só abre no site dele.</p>}
      <div className="flex items-center justify-between gap-3">
        <a href={link} target="_blank" rel="noreferrer" className={bar}>{c ? `Abrir no ${NOME[c.rede]} ↗` : 'Abrir o vídeo ↗'}</a>
        <button type="button" onClick={onClose} className={bar}>Fechar vídeo</button>
      </div>
    </div>
  )
}

/** A line "▶ Ver o vídeo" that turns into the player. Nothing when the link can't be played here. */
export function VerClipe({ link, className = '' }) {
  const [open, setOpen] = useClipe()
  if (!link || !clipe(link)) return null
  return open ? <div className="py-2"><Player key={link} links={[link]} onClose={() => setOpen(false)} /></div>
    : <button type="button" onClick={() => setOpen(true)} className={`inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-2 ${className}`}>▶ Ver o vídeo</button>
}
