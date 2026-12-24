// 6.9.5 (Bruno 2026-12-24): a post's picture in the client's lists, with the brand's logo on its corner.
// Published without a Drive picture → its Instagram cover (6.9.5.2). No file, a folder or a file that isn't public → a plain
// frame with the format's icon. Never the video player. lg = bigger, where the client decides (6.9.5.3); lg="quadro" is small again on a wide computer, where the columns are narrow.
import { useState } from 'react'
import { capaUrl } from '../lib/api'
import { driveThumb } from '../lib/drive'
import BrandLogo from './BrandLogo'
import CalIcon from './CalIcon'

export default function PostThumb({ item, brand = null, lg = false }) {
  const [bad, setBad] = useState(null) // the picture that failed: a new file gets a new try
  const url = item.thumb ? driveThumb(item.thumb, lg ? 400 : 200) : item.capa ? capaUrl(item.capa) : null
  const src = url !== bad ? url : null
  const stories = item.stories || item.platforms?.join() === 'ig_story'
  return (
    <span data-thumb className={`relative shrink-0 ${lg ? `block h-[105px] w-[84px] ${lg === 'quadro' ? 'xl:h-14 xl:w-11' : ''}` : 'h-14 w-11'}`}>
      <span className="grid h-full w-full place-items-center overflow-hidden rounded-lg bg-navy/[0.07] text-navy/55">
        {src
          ? <img src={src} alt="" loading="lazy" referrerPolicy="no-referrer" draggable={false}
              onError={() => setBad(url)} className="h-full w-full object-cover" />
          : <CalIcon type={stories ? 'stories' : 'post'} size={lg ? 28 : 18} />}
      </span>
      {brand && <span className="absolute -bottom-1 -right-1 flex rounded-full ring-2 ring-paper"><BrandLogo brand={brand} size={lg ? 24 : 18} label /></span>}
    </span>
  )
}
