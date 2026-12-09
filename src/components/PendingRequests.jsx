// Step 2.4, on "Semana": the account's recording requests waiting for Bruno ("Aguardando confirmação") and the way
// in to "Sugerir gravação". A reschedule request keeps its date (tap → the recording); a new request has none yet.
// Neutral colors: these wait for Bruno, not for the client (red = "needs your attention").
import { Link } from 'react-router'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { requestWhen } from '../lib/requests'

const kicker = 'text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50'

function Request({ r, brand }) {
  const body = (
    <>
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-navy/50 flex items-center gap-1.5">
        {brand && <><span className="h-2 w-2 rounded-full" style={{ background: brand.color }} aria-hidden="true" />{brand.name}<span aria-hidden="true">·</span></>}
        {r.status === 'pedido_remarcacao' ? 'Remarcação pedida' : 'Gravação pedida'}
      </p>
      <p className="text-[15px] font-semibold leading-snug mt-0.5 break-words">{r.title}</p>
      <p className="text-[12px] text-navy/60 mt-0.5">{requestWhen(r)}</p>
    </>
  )
  const cls = 'block rounded-xl border border-dashed border-navy/30 px-3.5 py-3'
  return <li>{r.start ? <Link to={`/gravacao/${r.id}`} className={`${cls} active:scale-[0.99] transition`}>{body}</Link> : <div className={cls}>{body}</div>}</li>
}

/** b = useBrands() of the page (the brand chip filters this list too). */
export function PendingRequests({ b }) {
  const { data } = useApi(() => api.requests(), [])
  const items = data ? b.visible(data.items) : []
  if (!items.length) return null
  return (
    <section className="px-5 pt-4" aria-labelledby="pendentes-titulo">
      <h2 id="pendentes-titulo" className={`${kicker} pb-2`}>Aguardando confirmação · {items.length}</h2>
      <ul className="flex flex-col gap-2">
        {items.map((r) => <Request key={r.id} r={r} brand={b.multi ? b.byKey[r.brand] : null} />)}
      </ul>
    </section>
  )
}

/** End of the week list: "Quer gravar algo?" → /gravacao/nova. */
export function SuggestRecording() {
  return (
    <section className="mx-5 mt-6 rounded-2xl border border-navy/10 px-4 py-4">
      <h2 className={kicker}>Quer gravar algo?</h2>
      <p className="text-[15px] leading-snug mt-1.5">Sugira até 3 datas e conte o que quer gravar. O Bruno confirma uma delas com você.</p>
      <Link to="/gravacao/nova"
        className="mt-4 flex items-center justify-center rounded-full h-12 border border-navy/25 text-navy text-[13px] font-semibold uppercase tracking-[0.12em] active:scale-[0.98] transition">
        Sugerir uma gravação
      </Link>
    </section>
  )
}
