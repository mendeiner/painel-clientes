// One post or recording in a day list. Left edge = same color as its calendar bar
// (light navy post, red "Para aprovar"); recordings are solid navy cards. Taps open the detail.
import { Link } from 'react-router'
import { hhmm } from '../lib/dates'
import { PLATFORM, POST_STATUS, RECORDING_STATUS } from '../lib/labels'

export default function ItemRow({ item, day }) {
  const rec = item.kind === 'recording'
  const status = (rec ? RECORDING_STATUS : POST_STATUS)[item.status]
  let time
  if (item.allDay) time = rec ? 'Dia todo' : 'A definir'
  else if (rec) {
    const startsToday = item.start.slice(0, 10) === day
    const endsToday = item.end && item.end.slice(0, 10) === day
    time = `${startsToday ? hhmm(item.start) : '…'}–${item.end ? (endsToday ? hhmm(item.end) : '…') : ''}`
  } else time = hhmm(item.start)

  return (
    <Link
      to={rec ? `/gravacao/${item.id}` : `/post/${item.id}`}
      className={`flex items-stretch gap-3 rounded-xl px-3 py-3 active:scale-[0.99] transition ${
        rec
          ? 'bg-navy text-paper'
          : `bg-paper border border-navy/10 border-l-[5px] text-navy ${item.status === 'para_aprovar' ? 'border-l-signal' : 'border-l-navy/25'}`
      }`}
    >
      <div className={`w-[52px] shrink-0 text-[13px] font-semibold tabular-nums leading-tight pt-0.5 ${rec ? 'text-paper' : 'text-navy'}`}>
        {time}
      </div>
      <div className="min-w-0 flex-1">
        <p className={`text-[10px] font-semibold uppercase tracking-[0.16em] ${rec ? 'text-signal' : 'text-navy/50'}`}>
          {rec ? 'Gravação' : item.platforms.map((p) => PLATFORM[p]).join(' · ') || 'Post'}
        </p>
        <p className="text-[15px] font-semibold leading-snug line-clamp-2 mt-0.5">{item.title}</p>
        {rec && item.address && <p className="text-xs text-paper/70 truncate mt-0.5">{item.address}</p>}
      </div>
      {status && (
        <span className={`self-center shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] ${
          rec ? (item.status === 'confirmada' ? 'bg-paper text-navy' : 'border border-dashed border-paper/50 text-paper') : status.cls
        }`}>
          {status.label}
        </span>
      )}
    </Link>
  )
}
