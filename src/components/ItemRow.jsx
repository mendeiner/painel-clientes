// The client panel's one row, used by every list (Andamento, Mês, a day's sheet, "vira estes posts"): time · picture or logo ·
// title, with the status under it, short lines (Bruno 2026-12-23: tighter, logos instead of coloured dots). Taps open the detail.
// The logo shows only when the account has several brands. Red = "Para aprovar" (needs the client); green = ready or out.
import { useState } from 'react'
import { Link } from 'react-router'
import { hhmm } from '../lib/dates'
import { PLATFORM, POST_STATUS, RECORDING_STATUS } from '../lib/labels'
import BrandLogo from './BrandLogo'
import CalIcon from './CalIcon'
import PostThumb from './PostThumb'

const PILL = { para_aprovar: 'bg-signal text-paper', ajuste_pedido: 'bg-signal/10 text-[#C8102E]', aprovado: 'bg-[#17A673]/[0.14] text-[#0B6B48]',
  agendado: 'bg-[#17A673]/[0.14] text-[#0B6B48]', publicado: 'bg-[#17A673]/[0.14] text-[#0B6B48]' }
export function Pill({ children, code }) {
  return <span className={`shrink-0 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[12px] font-semibold leading-tight ${PILL[code] ?? 'bg-navy/[0.07] text-navy'}`}>{children}</span>
}

const rowCls = 'flex w-full min-h-11 items-center gap-2.5 py-1.5 text-left'
/** left = date or time (small), then lead (a post's picture) or the brand's logo, title + sub (status first), right = anything. */
export function RowBody({ left, brand, lead, title, sub, right }) {
  return (
    <>
      <span className="w-[4.1rem] shrink-0 text-[13px] font-bold leading-tight tabular-nums">{left}</span>
      {lead ?? (brand && <BrandLogo brand={brand} size={26} label />)}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words text-[14px] font-semibold leading-tight">{title}</span>
        {sub && <span className="mt-0.5 block truncate text-[12px] leading-tight text-navy/70">{sub}</span>}
      </span>
      {right}
    </>
  )
}
export function RowLink({ to, ...body }) {
  return <Link to={to} className={`${rowCls} transition active:bg-navy/5`}><RowBody {...body} /></Link>
}

/** "Gravação · Confirmada · Rua …": what a recording says under its title. */
export function recordingSub(item) {
  const st = RECORDING_STATUS[item.status]
  return <><CalIcon type="gravacao" size={14} className="mr-1 inline-block align-[-2px]" />Gravação{st && <> · <span className="font-semibold text-navy">{st.label}</span></>}{item.address && ` · ${item.address}`}</>
}

/** "Reel · TikTok · Marca", with the post's icon. */
const postSub = (item, brand) => (
  <><CalIcon type={item.status === 'para_aprovar' ? 'aprovar' : item.platforms.join() === 'ig_story' ? 'stories' : 'post'} size={14} className={`mr-1 inline-block align-[-2px] ${item.status === 'para_aprovar' ? 'text-signal' : ''}`} />
    {[...item.platforms.map((p) => PLATFORM[p]), brand?.name].filter(Boolean).join(' · ') || 'Post'}</>
)

/** A "stories of the day" row (Notion "Stories" ≥ 1): how many, how many already posted. Nothing to open. */
function StoriesDayRow({ item, brand }) {
  const { total, posted } = item.stories
  const done = posted >= total
  return (
    <div className={rowCls}>
      <RowBody left="No dia" lead={<PostThumb item={item} brand={brand} />} title={`${total} ${total === 1 ? 'story' : 'stories'}`}
        sub={<><Pill code={done ? 'publicado' : null}>{done ? (total === 1 ? 'Postado ✓' : 'Postados ✓') : `${posted} de ${total} ${total === 1 ? 'postado' : 'postados'}`}</Pill>{' '}{brand?.name ?? 'Stories do dia'}</>} />
    </div>
  )
}

export default function ItemRow({ item, day, brand = null }) {
  if (item.kind === 'post' && item.stories) return <StoriesDayRow item={item} brand={brand} />
  const rec = item.kind === 'recording'
  let time
  if (item.allDay) time = rec ? 'Dia todo' : 'A definir'
  else if (rec) {
    const startsToday = item.start.slice(0, 10) === day
    const endsToday = item.end && item.end.slice(0, 10) === day
    time = `${startsToday ? hhmm(item.start) : '…'}–${item.end ? (endsToday ? hhmm(item.end) : '…') : ''}`
  } else time = hhmm(item.start)
  const status = rec ? null : POST_STATUS[item.status]
  // Same width for a recording's logo and a post's picture, so titles line up in mixed lists
  const lead = rec ? <span className="grid w-11 shrink-0 place-items-center">{brand ? <BrandLogo brand={brand} size={26} label /> : <CalIcon type="gravacao" size={18} className="text-navy/55" />}</span> : <PostThumb item={item} brand={brand} />
  return (
    <RowLink to={rec ? `/gravacao/${item.id}` : `/post/${item.id}`} left={time} lead={lead} title={item.title}
      sub={rec ? recordingSub(item) : <>{status && <><Pill code={item.status}>{status.label}</Pill>{' '}</>}{postSub(item, brand)}</>} />
  )
}

const shortTime = (iso) => { const h = String(Number(iso.slice(11, 13))); const m = iso.slice(14, 16); return m === '00' ? `${h}h` : `${h}h${m}` }

// "2 publicados · 4 agendados" (status words that agree in number)
const COUNT_LABEL = { gravacao: ['a gravar', 'a gravar'], em_producao: ['em produção', 'em produção'], agendado: ['agendado', 'agendados'], publicado: ['publicado', 'publicados'],
  aprovado: ['aprovado', 'aprovados'], ajuste_pedido: ['com ajuste pedido', 'com ajuste pedido'] }
const countLabel = (k, n) => COUNT_LABEL[k]?.[n === 1 ? 0 : 1] ?? k

/** "6 stories · 9h–21h": one row for a day's stories; tap to open the list. */
export function StoriesRow({ group, day, brand = null }) {
  const [open, setOpen] = useState(false)
  const { items } = group
  const counts = {}
  for (const it of items) if (it.status) counts[it.status] = (counts[it.status] || 0) + 1
  const toApprove = counts.para_aprovar || 0
  const summary = Object.entries(counts).filter(([k]) => k !== 'para_aprovar').map(([k, n]) => `${n} ${countLabel(k, n)}`).join(' · ')
  return (
    <div>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className={`${rowCls} transition active:bg-navy/5`}>
        <RowBody left={`${shortTime(items[0].start)}–${shortTime(items[items.length - 1].start)}`} lead={<PostThumb item={items[0]} brand={brand} />} title={`${items.length} stories`} sub={<>{toApprove > 0 && <><Pill code="para_aprovar">{toApprove} para aprovar</Pill>{' '}</>}{summary}</>}
          right={(
            <span className="flex shrink-0 items-center">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"
                className={`text-navy/50 transition ${open ? 'rotate-180' : ''}`} aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </span>
          )} />
      </button>
      {open && (
        <div className="divide-y divide-navy/[0.07] border-t border-navy/[0.07] pl-3">
          {items.map((it) => <ItemRow key={it.id} item={it} day={day} brand={null} />)}
        </div>
      )}
    </div>
  )
}
