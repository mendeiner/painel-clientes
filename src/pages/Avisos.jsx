// Step 4.1, the bell's page (/avisos). Layout agreed with Bruno (2026-12-16):
//   PARA RESPONDER · N   posts waiting for the client's answer, oldest date first, red edge, "Atrasado" when the date passed
//                        (up to 7 days after it). An empty section stays, calm: "Nada para responder."
//   NOVIDADES            the last 30 days, newest first, grouped by day (Hoje / Ontem / date): recording booked / moved /
//                        in 2 days, Bruno's answer to a request, post published, suggestion answered. News never lights
//                        the bell (Bruno: the number counts only what waits for an answer).
// The list comes from the shell (same as the bell); it is fetched again when this page opens.
import { Link, useOutletContext } from 'react-router'
import { useBrands } from '../lib/brands'
import { groupNews, newsText, shortWhen } from '../lib/avisos'
import { PLATFORM } from '../lib/labels'
import { Back } from './Detail'

const kicker = 'text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/60'

function Dot({ brand }) {
  if (!brand) return null
  return <span className="inline-block h-2 w-2 rounded-full align-middle mr-1.5 mb-px" style={{ background: brand.color }} aria-label={brand.name} />
}

function PendingRow({ p, brand }) {
  return (
    <li>
      <Link to={`/post/${p.id}`} className="flex items-center gap-3 rounded-xl border border-navy/10 border-l-[5px] border-l-signal px-3.5 py-3 active:scale-[0.99] transition">
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-semibold uppercase tracking-[0.14em] text-navy/60 truncate">
            <Dot brand={brand} />{p.platforms.map((x) => PLATFORM[x]).join(' · ') || 'Post'}
          </span>
          <span className="block text-[15px] font-semibold leading-snug mt-0.5 break-words">{p.title}</span>
          <span className="block text-[13px] text-navy/70 mt-0.5 tabular-nums">Aprovar · {shortWhen(p.start)}</span>
        </span>
        {p.late && <span className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] bg-signal text-paper">Atrasado</span>}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="text-navy/50 shrink-0" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
      </Link>
    </li>
  )
}

function NewsRow({ n, brand }) {
  const t = newsText(n)
  const url = n.kind === 'publicado' ? n.item.publishedUrl : null
  return (
    <li className="flex items-start gap-2">
      <Link to={t.to} className="min-w-0 flex-1 block rounded-xl px-3.5 py-3 bg-navy/[0.035] active:scale-[0.99] transition">
        <span className="block text-[14px] font-bold leading-snug"><Dot brand={brand} />{t.title}</span>
        {t.text && <span className="block text-[13px] text-navy/75 leading-snug mt-0.5 break-words">{t.text}</span>}
      </Link>
      {url && (
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Ver post publicado: ${n.item.title}`}
          className="shrink-0 h-[52px] w-12 rounded-xl border border-navy/15 grid place-items-center text-navy active:bg-navy active:text-paper transition">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" /></svg>
        </a>
      )}
    </li>
  )
}

export default function Avisos() {
  const { avisos } = useOutletContext() ?? {}
  const b = useBrands()
  const brandOf = (it) => (b.multi ? b.byKey[it.brand] || null : null)

  return (
    <>
      <Back />
      <div className="px-5 pt-3 pb-1">
        <h1 className="font-body font-extrabold text-[28px] leading-tight tracking-tight">Avisos</h1>
      </div>
      {!avisos ? (
        <p className="px-5 py-6 text-sm text-navy/60">Carregando…</p>
      ) : (
        <>
          <section className="px-5 pt-4" aria-labelledby="responder-titulo">
            <h2 id="responder-titulo" className={`${kicker} pb-2`}>Para responder{avisos.pending.length ? ` · ${avisos.pending.length}` : ''}</h2>
            {avisos.pending.length ? (
              <ul className="flex flex-col gap-2">{avisos.pending.map((p) => <PendingRow key={p.id} p={p} brand={brandOf(p)} />)}</ul>
            ) : (
              <p className="text-[15px] text-navy/70 py-1">Nada para responder. ✓</p>
            )}
          </section>
          <section className="px-5 pt-7" aria-labelledby="novidades-titulo">
            <h2 id="novidades-titulo" className={`${kicker} pb-1`}>Novidades</h2>
            {avisos.news.length ? groupNews(avisos.news, avisos.today).map((g) => (
              <div key={g.label} className="pt-3">
                <p className="text-[13px] font-bold pb-2">{g.label}</p>
                <ul className="flex flex-col gap-2">{g.items.map((n) => <NewsRow key={`${n.kind}-${n.item.id}-${n.at}`} n={n} brand={brandOf(n.item)} />)}</ul>
              </div>
            )) : (
              <p className="text-[15px] text-navy/70 py-2">Nenhuma novidade nos últimos 30 dias.</p>
            )}
          </section>
        </>
      )}
      <div className="h-6" />
    </>
  )
}
