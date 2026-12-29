// 6.9.2.9 The reference of a planned piece, playing inside its form. ‹ › (or ← → on the keyboard) goes through the bank without closing it.
//   Only the reference changes; what Bruno wrote is the form's business. Instagram and wide videos need the whole width: arrows go below.
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { curto, vezesTexto } from './Banco'
import { clipe } from './Clipe'

const arrow = 'grid h-11 w-11 shrink-0 place-items-center rounded-full border border-navy/15 bg-white text-[24px] leading-none disabled:opacity-35'
export const temVideo = (link) => Boolean(link && clipe(link))

/** list = the ideas with a video, in the bank's order; move = null when this piece must keep its reference. */
export default function Referencia({ link, origem, list, autoplay, move, onAll }) {
  const [playing, setPlaying] = useState(autoplay)
  const c = clipe(link)
  const at = list.findIndex((i) => i.origem === origem && i.link === link)
  const cur = list[at]
  const can = Boolean(move) && list.length > (at < 0 ? 0 : 1)
  const go = (n) => move(list[at < 0 ? (n > 0 ? 0 : list.length - 1) : (at + n + list.length) % list.length])
  useEffect(() => {
    if (!can) return undefined
    const k = (e) => {
      if (e.target.closest?.('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return
      e.preventDefault()
      go(e.key === 'ArrowRight' ? 1 : -1)
    }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  })
  const tall = c.forma === 'aspect-[9/16]'
  const show = playing || !cur?.capa
  const views = curto(cur?.views)
  return (
    <section aria-label="Vídeo de referência" data-referencia={origem ?? ''} className="flex flex-col items-center">
      <div className={`flex w-full items-center justify-center gap-2 ${tall ? '' : 'flex-wrap'}`}>
        {can && <button type="button" aria-label="Vídeo anterior" onClick={() => go(-1)} className={arrow}>‹</button>}
        <div className={`relative overflow-hidden rounded-xl bg-navy ${tall ? 'aspect-[9/16] h-[min(42dvh,380px)] sm:h-[min(56dvh,400px)]' : `order-first w-full ${c.rede === 'instagram' ? 'h-[440px]' : 'aspect-video'}`}`}>
          {show ? <iframe key={c.src} src={c.src} title="Vídeo de referência" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" className="block h-full w-full border-0" />
            : (
              <button type="button" aria-label="Ver o vídeo" onClick={() => setPlaying(true)} className="block h-full w-full">
                <img src={api.adminIdeiaCapaUrl(origem)} alt="" className="h-full w-full object-cover" />
                <span aria-hidden="true" className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-paper/95"><svg width="22" height="22" viewBox="0 0 24 24" fill="#01224D"><path d="M7 4.5v15l13-7.5z" /></svg></span>
              </button>
            )}
        </div>
        {can && <button type="button" aria-label="Próximo vídeo" onClick={() => go(1)} className={arrow}>›</button>}
      </div>
      <p aria-live="polite" className="mt-2 max-w-full truncate text-[12px] text-navy/70">{[can && at >= 0 && `${at + 1} de ${list.length}`, cur?.autor && `@${cur.autor}`, views && `${views} views`, cur?.vezes >= 2 && `${vezesTexto(cur.vezes)} o normal`].filter(Boolean).join(' · ')}</p>
      <div className="flex items-center gap-5">
        {onAll && <button type="button" onClick={onAll} className="inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-2">Ver o banco</button>}
        <a href={link} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-2">Abrir o original ↗</a>
      </div>
    </section>
  )
}
