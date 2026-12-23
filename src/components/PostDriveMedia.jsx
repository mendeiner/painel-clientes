import { useRef, useState } from 'react'

export default function PostDriveMedia({ media, href, title, format, admin }) {
  const [playing, setPlaying] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const dialog = useRef(null)
  const thumbnail = new URL('https://drive.google.com/thumbnail')
  thumbnail.searchParams.set('id', media.id)
  thumbnail.searchParams.set('sz', 'w1080')
  const player = new URL(`https://drive.google.com/file/d/${encodeURIComponent(media.id)}/preview`)
  if (media.resourceKey) {
    thumbnail.searchParams.set('resourcekey', media.resourceKey)
    player.searchParams.set('resourcekey', media.resourceKey)
  }
  const thumb = thumbnail.toString()
  const image = format === 'image'
  const label = { video: 'Assistir vídeo', image: 'Ampliar imagem', story: 'Abrir prévia do Story' }[format]
  const unavailableText = { video: 'Vídeo', image: 'Imagem', story: 'Prévia' }[format]
  const frame = image ? 'mx-auto aspect-[4/5] max-w-[26rem]' : 'mx-auto aspect-[9/16] max-w-[22rem]'

  return (
    <div>
      {unavailable ? (
        <div role="status" className="rounded-xl bg-navy/[0.04] px-4 py-4 text-[14px] text-navy/75">
          <p>{unavailableText} ainda não disponível aqui.</p>
          {admin && <p className="mt-1 text-[13px]">Confira se o arquivo está disponível no Drive para quem tem o link.</p>}
        </div>
      ) : playing ? (
        <iframe src={player.toString()} title={`Prévia de ${title}`} allowFullScreen referrerPolicy="no-referrer"
          className={`${frame} block w-full rounded-2xl bg-navy`} />
      ) : (
        <button type="button" aria-label={label} onClick={() => image ? dialog.current.showModal() : setPlaying(true)}
          className={`${frame} relative block w-full overflow-hidden rounded-2xl bg-navy/[0.05] focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy`}>
          <img src={thumb} alt="" referrerPolicy="no-referrer" onError={() => setUnavailable(true)}
            className="h-full w-full object-contain" />
          {!image && <span aria-hidden="true"
            className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-navy text-xl text-paper">
            {format === 'story' ? '↗' : '▶'}
          </span>}
        </button>
      )}
      {image && !unavailable && (
        <dialog ref={dialog} aria-label={`Imagem de ${title}`}
          className="m-auto w-[min(94vw,60rem)] max-w-none rounded-2xl bg-navy p-3 text-paper backdrop:bg-navy/80">
          <button type="button" onClick={() => dialog.current.close()}
            className="ml-auto mb-3 block rounded-full border border-paper/40 px-4 py-2 text-sm font-semibold">Fechar imagem</button>
          <img src={thumb} alt={title} loading="lazy" referrerPolicy="no-referrer" className="max-h-[78dvh] w-full object-contain" />
        </dialog>
      )}
      <a href={href} target="_blank" rel="noopener noreferrer"
        className="mt-2 inline-block py-2 text-[13px] font-semibold underline underline-offset-4">
        {unavailable ? 'Ver no Google Drive' : 'Não abriu? Ver no Google Drive'}
      </a>
    </div>
  )
}
