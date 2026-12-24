// 6.9 Desempenho: what each brand's Instagram did in a period (admin.php ?view=desempenho, lib/metricas.php).
//   One row of filters (period, organic / ads) → the brands side by side → the chosen brand: its numbers against the period
//   before and its own average, the days, the engagement split, best and worst posts, results by type, Stories.
//   The address keeps the choice (?periodo=…&escopo=…&marca=…). "—" = Instagram didn't give that number.
//   First screen in the new look: soft page, white cards, text from 12 px up, 44 px targets, a skeleton while loading.
import BrandLogo from '../components/BrandLogo'
import { useCallback, useEffect, useState } from 'react'
import { useOutletContext, useSearchParams } from 'react-router'
import { api, capaUrl } from '../lib/api'
import DayChart from '../components/DayChart'
import { TYPES, change, dayLong, dayShort, full, percent, rankKey, ranked, short, signed, times } from '../lib/metrics'

const PERIODS = [['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['90', 'Últimos 90 dias'], ['semana', 'Semana passada'],
  ['mes', 'Este mês'], ['mes_passado', 'Mês passado'], ['livre', 'Escolher datas']]
const SCOPES = [['todos', 'Todos'], ['organico', 'Orgânico'], ['anuncios', 'Anúncios']]
// Checked for colour-blind readers (dataviz validator, 2026-12-23). Fixed order; every part also has its name and number.
const PARTS = [['likes', 'Curtidas', '#2F6FED', '#fff'], ['comments', 'Comentários', '#F08A24', '#01224D'], ['shares', 'Compartilhamentos', '#7B4FD6', '#fff'], ['saves', 'Salvos', '#17A673', '#01224D']]
const TILES = [['views', 'Views', short], ['seguidores', 'Seguidores', short], ['reach', 'Alcance', short], ['likes', 'Curtidas', short],
  ['comments', 'Comentários', short], ['shares', 'Compartilhamentos', short], ['saves', 'Salvos', short], ['engajamento', 'Engajamento', percent]]

const card = 'rounded-2xl bg-white border border-navy/[0.07] shadow-[0_1px_2px_rgba(1,34,77,0.05)]'
const control = 'h-11 rounded-xl border border-navy/15 bg-white px-3 text-[14px] font-semibold text-navy focus:outline-none focus-visible:ring-2 focus-visible:ring-navy/40'

function Card({ title, note, right, children, className = '', ...rest }) {
  return (
    <section className={`${card} p-4 sm:p-5 min-w-0 ${className}`} {...rest}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div className="min-w-0">
          <h2 className="text-[16px] font-bold leading-snug">{title}</h2>
          {note && <p className="text-[13px] text-navy/65 mt-0.5 leading-snug">{note}</p>}
        </div>
        {right}
      </div>
      {children}
    </section>
  )
}

function Segmented({ options, value, onChange, label }) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-xl bg-navy/[0.07] p-1">
      {options.map(([k, name]) => (
        <button key={k} type="button" aria-pressed={value === k} onClick={() => onChange(k)}
          className={`h-11 px-3.5 rounded-lg text-[13px] font-semibold whitespace-nowrap transition ${value === k ? 'bg-white text-navy shadow-sm' : 'text-navy/70 hover:text-navy'}`}>
          {name}
        </button>
      ))}
    </div>
  )
}

function Delta({ pct }) {
  if (pct === null) return null
  const up = pct > 0
  return (
    <span role="img" aria-label={`${up ? 'subiu' : pct < 0 ? 'caiu' : 'igual'} ${Math.abs(pct)}%`} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[12px] font-bold tabular-nums whitespace-nowrap ${up ? 'bg-[#17A673]/[0.14] text-[#0B6B48]' : 'bg-navy/[0.07] text-navy/80'}`}>
      <span aria-hidden="true">{up ? '▲' : pct < 0 ? '▼' : '='}</span>
      {full(Math.abs(pct))}%
    </span>
  )
}

/** The brands side by side; tapping one opens it below. */
function BrandCard({ b, on, onPick }) {
  const t = b.totais
  const k = t.views === null ? 'interacoes' : 'views'
  return (
    <button type="button" data-row data-marca={b.key} aria-pressed={on} onClick={onPick}
      className={`${card} w-full min-w-0 text-left p-4 transition ${on ? 'ring-2 ring-navy' : 'hover:border-navy/25'}`}>
      <span className="flex items-center gap-2 min-w-0">
        <BrandLogo brand={b} size={26} />
        <span className="truncate text-[15px] font-bold">{b.name}</span>
      </span>
      <span className="mt-2 flex items-baseline gap-2 flex-wrap">
        <span className="text-[28px] font-extrabold leading-none tracking-tight" data-n="principal">{short(t[k])}</span>
        <span className="text-[13px] text-navy/70">{k === 'views' ? 'views' : t.shares === null ? 'curtidas + comentários' : 'interações'}</span>
        <Delta pct={change(t[k], b.anterior?.[k])} />
      </span>
      <span className="mt-3 grid grid-cols-3 gap-2 border-t border-navy/[0.07] pt-3">
        {[['Posts', full(t.posts)], ['Seguidores', short(t.seguidores)], ['Engajam.', percent(t.engajamento)]].map(([name, v]) => (
          <span key={name} className="min-w-0">
            <span className="block text-[15px] font-bold tabular-nums whitespace-nowrap">{v}</span>
            <span className="block text-[12px] text-navy/65 whitespace-nowrap">{name}</span>
          </span>
        ))}
      </span>
    </button>
  )
}

function Tile({ b, k, label, fmt }) {
  const v = b.totais[k]
  let sub = null
  if (k === 'seguidores') sub = b.totais.seguidoresDelta !== null ? `${signed(b.totais.seguidoresDelta)} desde ${dayShort(b.totais.seguidoresDesde)}` : null
  else if (k === 'reach') sub = v === null ? null : 'da conta, no período'
  else if (b.media && b.media[k] !== null) sub = `média: ${fmt(b.media[k])}`
  if (k === 'engajamento' && v !== null && !sub) sub = 'interações ÷ views'
  return (
    <div className={`${card} p-4 min-w-0`} data-tile={k}>
      <p className="text-[13px] font-semibold text-navy/70 truncate">{label}</p>
      <p className="mt-1.5 flex items-baseline gap-2 flex-wrap">
        <span className={`text-[24px] font-extrabold leading-none tracking-tight ${v === null ? 'text-navy/35' : ''}`}>{fmt(v)}</span>
        <Delta pct={k === 'seguidores' ? null : change(v, b.anterior?.[k])} />
      </p>
      <p className="mt-1.5 text-[12px] text-navy/65 min-h-4">{sub}</p>
    </div>
  )
}

function Split({ t }) {
  const parts = PARTS.map(([k, name, bg, ink]) => ({ k, name, bg, ink, v: t[k], pct: t.interacoes ? ((t[k] ?? 0) / t.interacoes) * 100 : 0 }))
  return (
    <>
      <p className="mb-3 flex items-baseline gap-2"><span className="text-[28px] font-extrabold leading-none tracking-tight">{short(t.interacoes)}</span><span className="text-[13px] text-navy/70">interações nos posts do período</span></p>
      {t.interacoes > 0 && (
        <div className="flex gap-0.5 h-7" role="img" aria-label={parts.map((p) => `${p.name}: ${full(p.v)}`).join(', ')}>
          {parts.filter((p) => p.v > 0).map((p) => (
            <span key={p.k} title={`${p.name}: ${full(p.v)} (${Math.round(p.pct)}%)`} className="h-full rounded min-w-1 flex items-center px-2 text-[12px] font-bold"
              style={{ background: p.bg, color: p.ink, flex: `${p.v} 1 0`, paddingInline: p.pct >= 18 ? undefined : 0 }}>
              {p.pct >= 18 ? `${Math.round(p.pct)}%` : ''}
            </span>
          ))}
        </div>
      )}
      <ul className="mt-3">
        {parts.map((p) => (
          <li key={p.k} className="flex items-center gap-2.5 py-2 border-b border-navy/[0.07] last:border-0 text-[14px]">
            <span className="h-3 w-3 rounded-[4px] shrink-0" style={{ background: p.bg }} />
            <span className="flex-1 min-w-0 truncate">{p.name}</span>
            <span className="font-bold tabular-nums">{full(p.v)}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

function Cover({ p }) {
  const [bad, setBad] = useState(!p.capa)
  if (bad) return <span aria-hidden="true" className="h-14 w-11 shrink-0 rounded-lg bg-navy/[0.07] grid place-items-center text-[15px] font-extrabold text-navy/45">{TYPES[p.tipo][0]}</span>
  return <img src={capaUrl(p.id)} alt="" loading="lazy" onError={() => setBad(true)} className="h-14 w-11 shrink-0 rounded-lg object-cover bg-navy/[0.07]" />
}

function PostRow({ p, n, k }) {
  const Tag = p.link ? 'a' : 'div'
  return (
    <li className="border-b border-navy/[0.07] last:border-0">
      <Tag {...(p.link ? { href: p.link, target: '_blank', rel: 'noreferrer' } : {})} data-post={p.id} className="flex items-center gap-3 py-2.5 rounded-lg hover:bg-navy/[0.03]">
        <span className="w-5 shrink-0 text-center text-[13px] font-bold text-navy/60 tabular-nums">{n}</span>
        <Cover key={p.id} p={p} />
        <span className="flex-1 min-w-0">
          <span className="block truncate text-[14px] font-semibold">{p.title}</span>
          <span className="block truncate text-[12px] text-navy/65 mt-0.5">{TYPES[p.tipo]} · {dayLong(p.publicado)}{k === 'views' && p.interacoes !== null ? ` · ${short(p.interacoes)} interações` : ''}</span>
          {p.acima >= 2 && <span className="mt-1 inline-block rounded-full bg-[#17A673]/[0.14] text-[#0B6B48] px-2 py-0.5 text-[12px] font-bold whitespace-nowrap">{times(p.acima)} o normal</span>}
        </span>
        <span className="text-right shrink-0">
          <span className="block text-[16px] font-extrabold tabular-nums leading-tight">{short(p[k])}</span>
          <span className="block text-[12px] text-navy/65">{k === 'views' ? 'views' : 'interações'}</span>
        </span>
      </Tag>
    </li>
  )
}

function Posts({ posts }) {
  const [side, setSide] = useState('melhores')
  const list = ranked(posts)
  const k = rankKey(posts)
  const low = list.slice(5).slice(-5) // never repeats one of the five best
  const worst = side === 'piores' && low.length > 0
  const rows = worst ? low : list.slice(0, 5)
  return (
    <Card title="Posts" note={k === 'views' ? 'Ordenados por views' : 'Ordenados por interações, enquanto não há views'} data-bloco="posts"
      right={low.length > 0 && <Segmented label="Quais posts" options={[['melhores', 'Melhores'], ['piores', 'Piores']]} value={worst ? 'piores' : 'melhores'} onChange={setSide} />}>
      {rows.length ? <ol>{rows.map((p) => <PostRow key={p.id} p={p} k={k} n={list.indexOf(p) + 1} />)}</ol> : <Empty>Nenhum post com números neste período.</Empty>}
      {posts.length > 0 && (
        <details className="mt-1">
          <summary className="cursor-pointer list-none inline-flex items-center min-h-11 text-[13px] font-semibold text-navy/70 underline underline-offset-4">{posts.length === 1 ? 'Ver o post em tabela' : `Ver os ${posts.length} posts em tabela`}</summary>
          <div className="overflow-x-auto rounded-lg border border-navy/10">
            <table className="w-full text-[13px] whitespace-nowrap">
              <thead><tr className="text-left text-navy/70 bg-navy/[0.04]">{['Post', 'Tipo', 'Dia', 'Views', 'Alcance', 'Curtidas', 'Coment.', 'Compart.', 'Salvos', 'Engajam.', 'Tempo médio'].map((h, i) => <th key={h} className={`px-3 py-2 font-semibold ${i > 2 ? 'text-right' : ''}`}>{h}</th>)}</tr></thead>
              <tbody>
                {posts.map((p) => (
                  <tr key={p.id} className="border-t border-navy/[0.07]">
                    <td className="px-3 py-2 font-semibold max-w-[14rem] truncate">{p.title}</td><td className="px-3 py-2">{TYPES[p.tipo]}</td><td className="px-3 py-2">{dayLong(p.publicado)}</td>
                    {[full(p.views), full(p.reach), full(p.likes), full(p.comments), full(p.shares), full(p.saves), percent(p.engajamento), p.watchMs === null ? '—' : `${(p.watchMs / 1000).toFixed(1).replace('.', ',')} s`]
                      .map((v, i) => <td key={i} className="px-3 py-2 text-right tabular-nums">{v}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </Card>
  )
}

function ByType({ tipos }) {
  const k = tipos.some((t) => t.views !== null) ? 'views' : 'interacoes'
  const rows = tipos.map((t) => ({ ...t, avg: t[k] === null ? null : Math.round(t[k] / t.posts) })).sort((a, b) => (b.avg ?? -1) - (a.avg ?? -1))
  const max = Math.max(1, ...rows.map((r) => r.avg ?? 0))
  return (
    <Card title="Por tipo de post" note={k === 'views' ? 'Média de views por post' : 'Média de interações por post'} data-bloco="tipos">
      {rows.length === 0 ? <Empty>Nenhum post neste período.</Empty> : (
        <ul className="flex flex-col gap-3">
          {rows.map((r) => (
            <li key={r.tipo} title={`${TYPES[r.tipo]}: ${full(r.avg)} por post`}>
              <p className="flex items-baseline justify-between gap-2 text-[14px]">
                <span><span className="font-semibold">{TYPES[r.tipo]}</span> <span className="text-[12px] text-navy/65">{r.posts} {r.posts === 1 ? 'post' : 'posts'}{r.engajamento !== null && ` · ${percent(r.engajamento)} engajam.`}</span></span>
                <span className="font-bold tabular-nums">{short(r.avg)}</span>
              </p>
              <span className="mt-1 block h-2.5"><span className="block h-full rounded-r bg-[#2F6FED]" style={{ width: `${((r.avg ?? 0) / max) * 100}%` }} /></span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

function Stories({ s, access }) {
  let note = 'Contados à parte: não entram nas views acima.'
  if (s.total > 0 && !access) note = 'O Instagram ainda não liberou os números dos Stories.'
  else if (s.poucos > 0) note += ` ${s.poucos} ${s.poucos === 1 ? 'teve' : 'tiveram'} menos de 5 espectadores: o Instagram não dá os números.`
  return (
    <Card title="Stories" note={note} data-bloco="stories">
      <dl className="grid grid-cols-4 gap-2">
        {[['Stories', s.total], ['Views', s.views], ['Respostas', s.replies], ['Compart.', s.shares]].map(([name, v]) => (
          <div key={name} className="min-w-0 flex flex-col-reverse justify-end">
            <dt className="text-[12px] text-navy/65 truncate">{name}</dt>
            <dd className={`text-[20px] font-extrabold tracking-tight whitespace-nowrap ${v === null ? 'text-navy/35' : ''}`}>{short(v)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

const Empty = ({ children }) => <p className="rounded-xl bg-navy/[0.04] px-4 py-6 text-center text-[14px] text-navy/70">{children}</p>

function Brand({ b, escopo }) {
  const access = b.acesso === 'ok'
  const tiles = [...TILES].sort((x, y) => (b.totais[x[0]] === null) - (b.totais[y[0]] === null)) // numbers first, "—" after
  const views = b.dias.filter((d) => d.views !== null).length > 1
  const followers = b.dias.filter((d) => d.seguidores !== null).length > 1
  return (
    <div className="mt-6" data-detalhe={b.key}>
      <div className="flex items-center gap-2.5 mb-3">
        <BrandLogo brand={b} size={30} />
        <h2 className="text-[20px] font-extrabold tracking-tight truncate">{b.name}</h2>
      </div>
      {!access && (
        <p data-n="sem-acesso" className={`${card} mb-3 px-4 py-3 text-[14px] leading-snug`}>
          <span className="font-bold">{b.acesso === 'aguardando' ? 'A primeira leitura ainda não aconteceu.' : 'O Instagram ainda não liberou todos os números.'}</span>{' '}
          {b.acesso === 'recusado' && b.manualEm && `Views, alcance, salvos e compartilhamentos dos posts foram lidos no Meta Business Suite em ${dayShort(b.manualEm.slice(0, 10))} e não mudam sozinhos. Eles somam o Facebook, então em “Orgânico” e “Anúncios” faltam posts.`}
          {b.acesso === 'recusado' && !b.manualEm && 'Por enquanto só chegam curtidas, comentários e seguidores. O painel tenta de novo a cada hora.'}
        </p>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{tiles.map(([k, label, fmt]) => <Tile key={k} b={b} k={k} label={label} fmt={fmt} />)}</div>
      <p className="mt-2 text-[13px] text-navy/65">
        {b.anterior ? '▲▼ contra o período anterior.' : b.desde ? `Sem comparação: o painel guarda números desde ${dayShort(b.desde)}.` : ''}{b.media ? ' Média = a média da própria marca, no mesmo número de dias.' : ''}
      </p>

      <div className="mt-4 grid lg:grid-cols-3 gap-3 items-start">
        <div className="lg:col-span-2 grid gap-3 min-w-0">
          {views && escopo !== 'anuncios'
            ? <Card title="Views por dia" note="Tudo o que foi visto na conta, também em posts antigos" data-bloco="dias"><DayChart days={b.dias} field="views" unit="Views" color="#2F6FED" /></Card>
            : <Card title="Interações por dia" note="Somadas no dia em que o post foi publicado" data-bloco="dias">
              {b.totais.interacoes ? <DayChart days={b.dias} field="interacoes" unit="Interações" color="#2F6FED" bars /> : <Empty>Nenhuma interação neste período.</Empty>}
            </Card>}
          <Posts key={b.key} posts={b.posts} />
        </div>
        <div className="grid gap-3 min-w-0">
          <Card title="Engajamento" data-bloco="engajamento"><Split t={b.totais} /></Card>
          <Card title="Seguidores por dia" data-bloco="seguidores">
            {followers ? <DayChart days={b.dias} field="seguidores" unit="Seguidores" color="#2F6FED" /> : <Empty>O Instagram só dá o número de hoje. A linha aparece depois de dois dias de leitura.</Empty>}
          </Card>
          <ByType tipos={b.tipos} />
          <Stories s={b.stories} access={access} />
        </div>
      </div>
    </div>
  )
}

function Skeleton() {
  const block = `${card} animate-pulse bg-navy/[0.05] border-transparent shadow-none`
  return (
    <div aria-busy="true" aria-label="Carregando" className="mt-5">
      <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">{[0, 1, 2].map((i) => <div key={i} className={`${block} h-36`} />)}</div>
      <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map((i) => <div key={i} className={`${block} h-24`} />)}</div>
      <div className={`${block} h-64 mt-4`} />
    </div>
  )
}

export default function Desempenho() {
  const { signedOut } = useOutletContext()
  const [q, setQ] = useSearchParams()
  const periodo = PERIODS.some(([k]) => k === q.get('periodo')) ? q.get('periodo') : '30'
  const escopo = SCOPES.some(([k]) => k === q.get('escopo')) ? q.get('escopo') : 'todos'
  const [de, ate] = [q.get('de') ?? '', q.get('ate') ?? '']
  const [data, setData] = useState(null)
  const [state, setState] = useState('loading') // loading | ok | error
  const [tries, setTries] = useState(0)
  const today = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10)
  const ready = periodo !== 'livre' || (de && ate && de <= ate && ate <= today)

  const change_ = useCallback((v) => setQ((old) => {
    const n = new URLSearchParams(old)
    for (const [k, x] of Object.entries(v)) n.set(k, x)
    return n
  }, { replace: true }), [setQ])

  useEffect(() => {
    if (!ready) { setState('ok'); return undefined }
    let alive = true
    setState('loading')
    api.adminDesempenho({ periodo, de, ate, escopo })
      .then((d) => { if (alive) { setData(d); setState('ok') } })
      .catch((e) => { if (!alive) return; if (e.status === 401) signedOut(); else setState('error') })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [periodo, escopo, de, ate, ready, tries])

  const pickPeriod = (k) => change_(k === 'livre' && data ? { periodo: k, de: de || data.periodo.de, ate: ate || data.periodo.ate } : { periodo: k })
  const on = data?.marcas.filter((m) => m.conectada) ?? []
  const off = data?.marcas.filter((m) => !m.conectada) ?? []
  const brand = on.find((m) => m.key === q.get('marca')) ?? on[0]
  const updated = on.map((m) => m.atualizadoEm).filter(Boolean).sort()[0]

  return (
    <div className="bg-mist min-h-dvh">
      <div className="px-4 sm:px-6 py-5 lg:py-7 max-w-[1280px]">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div>
            <h1 className="text-[26px] font-extrabold tracking-tight leading-tight">Desempenho</h1>
            <p className="text-[14px] text-navy/70 mt-0.5" data-n="periodo">
              {data ? <>{dayLong(data.periodo.de)} a {dayLong(data.periodo.ate)}{updated && ` · lido em ${dayShort(updated)} às ${updated.slice(11, 16)}`}</> : 'Instagram'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Período" value={periodo} onChange={(e) => pickPeriod(e.target.value)} className={control}>
              {PERIODS.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
            </select>
            <Segmented label="Orgânico ou anúncios" options={SCOPES} value={escopo} onChange={(k) => change_({ escopo: k })} />
          </div>
        </div>
        {periodo === 'livre' && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[14px]">
            <label className="flex items-center gap-2">De <input type="date" value={de} max={ate || today} onChange={(e) => change_({ de: e.target.value })} className={control} /></label>
            <label className="flex items-center gap-2">até <input type="date" value={ate} min={de} max={today} onChange={(e) => change_({ ate: e.target.value })} className={control} /></label>
            {!ready && <p className="text-navy/70">Escolha as duas datas.</p>}
          </div>
        )}

        {state === 'error' && (
          <div role="alert" className={`${card} mt-5 p-4 flex flex-wrap items-center gap-3`}>
            <p className="flex-1 min-w-[12rem] text-[14px]">Não foi possível carregar os números.{data && ' Abaixo, os últimos que chegaram.'}</p>
            <button type="button" onClick={() => setTries((n) => n + 1)} className="h-11 px-5 rounded-full bg-navy text-paper text-[14px] font-semibold whitespace-nowrap">Tentar de novo</button>
          </div>
        )}
        {!data && state === 'loading' && <Skeleton />}
        {data && (
          <div className={`transition-opacity ${state === 'loading' ? 'opacity-50' : ''}`} aria-busy={state === 'loading'}>
            {on.length === 0 ? <div className="mt-5"><Empty>Nenhuma marca com Instagram ligado.</Empty></div> : (
              <>
                <div className="mt-5 grid sm:grid-cols-2 xl:grid-cols-3 gap-3" aria-label="Marcas">
                  {on.map((m) => <BrandCard key={m.key} b={m} on={m === brand} onPick={() => change_({ marca: m.key })} />)}
                </div>
                {escopo === 'todos' && brand.acesso === 'ok' && <p className="mt-2 text-[13px] text-navy/65">Todos = orgânico + anúncios, incluindo as views no Facebook.</p>}
                {escopo === 'anuncios' && <p className="mt-2 text-[13px] text-navy/65">O Instagram separa só views, curtidas e comentários dos anúncios.</p>}
                <Brand b={brand} escopo={escopo} />
              </>
            )}
            {off.length > 0 && <p className="mt-6 text-[13px] text-navy/65">Sem Instagram ligado: {off.map((m) => m.name).join(', ')}.</p>}
          </div>
        )}
      </div>
    </div>
  )
}
