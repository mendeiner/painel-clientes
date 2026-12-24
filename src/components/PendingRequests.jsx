// Step 2.4, on "Andamento": the account's recording requests waiting for Bruno ("Aguardando confirmação").
// A reschedule request keeps its date (tap → the recording); a new request has none yet.
// Neutral colors: these wait for Bruno, not for the client (red = "needs your attention").
import { Link } from 'react-router'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { requestWhen } from '../lib/requests'
import BrandLogo from './BrandLogo'

function Request({ r, brand }) {
  const body = (
    <>
      {brand && <BrandLogo brand={brand} size={26} />}
      <span className="min-w-0 flex-1">
        <span className="block break-words text-[14px] font-semibold leading-tight">{r.title}</span>
        <span className="mt-0.5 block text-[12px] leading-tight text-navy/70">
          {brand && `${brand.name} · `}{r.status === 'pedido_remarcacao' ? 'Remarcação pedida' : 'Gravação pedida'} · {requestWhen(r)}
        </span>
      </span>
    </>
  )
  const cls = 'flex min-h-11 items-center gap-2.5 py-1.5'
  return <li>{r.start ? <Link to={`/gravacao/${r.id}`} className={`${cls} transition active:bg-navy/5`}>{body}</Link> : <div className={cls}>{body}</div>}</li>
}

/** b = useBrands() of the page (the brand chip filters this list too). */
export function PendingRequests({ b }) {
  const { data } = useApi(() => api.requests(), [])
  const items = data ? b.visible(data.items) : []
  if (!items.length) return null
  return (
    <section className="px-4 pt-4 xl:pt-0" aria-labelledby="pendentes-titulo">
      <h2 id="pendentes-titulo" className="pb-1.5 text-[14px] font-bold">Aguardando confirmação · {items.length}</h2>
      <ul className="divide-y divide-navy/[0.07] rounded-2xl border border-dashed border-navy/25 bg-paper px-3">
        {items.map((r) => <Request key={r.id} r={r} brand={b.multi ? b.byKey[r.brand] : null} />)}
      </ul>
    </section>
  )
}
