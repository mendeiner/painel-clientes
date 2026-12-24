// 6.9.5.5 "Resultados": the client's own Instagram numbers, short and plain. The tab exists only when Bruno switched a brand on
// (admin → Clientes); the server answers only with this login's brands. "—" = Instagram didn't give that number.
import { useState } from 'react'
import { api, capaUrl } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useBrands } from '../lib/brands'
import { shortWhen } from '../lib/avisos'
import { change, dayShort, short, signed } from '../lib/metrics'
import BrandLogo from '../components/BrandLogo'

const PERIODS = [['30', '30 dias'], ['mes', 'Este mês'], ['mes_passado', 'Mês passado']]
const box = 'rounded-2xl border border-navy/10 bg-paper'

function Tile({ label, value, sub }) {
  return (
    <div className="min-w-0 rounded-xl bg-navy/[0.04] px-3 py-2">
      <dt className="text-[12px] font-semibold text-navy/70">{label}</dt>
      <dd className="text-[20px] font-extrabold leading-tight tabular-nums">{value}</dd>
      {sub && <dd className="text-[12px] leading-tight text-navy/70">{sub}</dd>}
    </div>
  )
}

const versus = (now, before) => {
  const c = change(now, before)
  return c === null ? null : c === 0 ? 'igual ao período anterior' : `${Math.abs(c)}% ${c > 0 ? 'a mais' : 'a menos'} que antes`
}

function Best({ p }) {
  const [bad, setBad] = useState(false)
  const n = p.views !== null ? [p.views, 'views'] : [p.interacoes, 'interações']
  const body = (
    <>
      <span className="grid aspect-[4/5] w-full place-items-center overflow-hidden rounded-xl bg-navy/[0.07] text-[12px] text-navy/70">
        {p.capa && !bad ? <img src={capaUrl(p.id)} alt="" loading="lazy" onError={() => setBad(true)} className="h-full w-full object-cover" /> : 'Sem capa'}
      </span>
      <span className="mt-1.5 block text-[14px] font-extrabold leading-tight tabular-nums">{short(n[0])} <span className="text-[12px] font-semibold text-navy/70">{n[1]}</span></span>
      <span className="mt-0.5 line-clamp-2 text-[12px] leading-snug">{p.title}</span>
      <span className="block text-[12px] text-navy/70">{shortWhen(p.publicado.slice(0, 10))}</span>
    </>
  )
  return <li data-melhor={p.id} className="min-w-0">{p.link ? <a href={p.link} target="_blank" rel="noopener noreferrer" className="block transition active:opacity-70">{body}</a> : body}</li>
}

function Brand({ m, brand }) {
  const [t, a] = [m.totais, m.anterior]
  return (
    <section aria-label={brand?.name ?? 'Resultados'} data-marca={m.brand} className={`${box} px-3.5 py-3.5`}>
      {brand && <h2 className="mb-2.5 flex items-center gap-2 text-[15px] font-bold"><BrandLogo brand={brand} size={26} />{brand.name}</h2>}
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile label="Views" value={short(t.views)} sub={versus(t.views, a?.views)} />
        <Tile label="Interações" value={short(t.interacoes)} sub={versus(t.interacoes, a?.interacoes)} />
        <Tile label="Posts" value={short(t.posts)} sub={a ? `antes: ${a.posts}` : null} />
        <Tile label="Seguidores" value={short(t.seguidores)} sub={t.seguidoresDelta === null ? null : `${signed(t.seguidoresDelta)} no período`} />
      </dl>
      {m.melhores.length > 0 ? (
        <>
          <h3 className="pb-1.5 pt-3.5 text-[13px] font-bold">{m.melhores.length === 1 ? 'O melhor post' : `Os ${m.melhores.length} melhores posts`}</h3>
          <ul className="grid max-w-[520px] grid-cols-3 gap-2.5">{m.melhores.map((p) => <Best key={p.id} p={p} />)}</ul>
        </>
      ) : <p className="pt-3 text-[13px] text-navy/70">Nenhum post com números neste período.</p>}
      {m.atualizadoEm && <p className="pt-3 text-[12px] text-navy/70">Atualizado {shortWhen(m.atualizadoEm)}</p>}
    </section>
  )
}

export default function Resultados() {
  const [periodo, setPeriodo] = useState('30')
  const { data, error, loading } = useApi(() => api.resultados(periodo), [periodo])
  const b = useBrands()
  return (
    <div className="px-4 pb-6 pt-3.5">
      <h1 className="text-[20px] font-extrabold leading-tight tracking-tight sm:text-2xl">Resultados no Instagram</h1>
      <div role="group" aria-label="Período" className="mt-2.5 flex flex-wrap gap-1.5">
        {PERIODS.map(([k, label]) => (
          <button key={k} type="button" aria-pressed={k === periodo} onClick={() => setPeriodo(k)}
            className={`min-h-11 rounded-xl border px-3 text-[13px] font-semibold ${k === periodo ? 'border-navy bg-navy text-paper' : 'border-navy/15 bg-paper'}`}>{label}</button>
        ))}
      </div>
      {error && <p className="py-6 text-sm font-semibold text-signal">{error.message}</p>}
      {loading && !data && <p className="py-6 text-sm text-navy/70">Carregando…</p>}
      {data && (
        <>
          <p className="pb-2 pt-2.5 text-[12px] text-navy/70">De {dayShort(data.periodo.de)} a {dayShort(data.periodo.ate)}. Interações: curtidas, comentários, compartilhamentos e salvos.</p>
          {data.marcas.length ? <div className="grid items-start gap-3 xl:grid-cols-2">{data.marcas.map((m) => <Brand key={m.brand} m={m} brand={b.multi ? b.byKey[m.brand] : null} />)}</div>
            : <p className="py-4 text-[14px] text-navy/70">Os números ainda não estão disponíveis aqui.</p>}
        </>
      )}
    </div>
  )
}
