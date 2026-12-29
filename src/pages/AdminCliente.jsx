// 6.9.2.11 Página do cliente (/admin/clientes/:id): everything about one client in one place, instead of tab by tab.
//   What needs Bruno (the shell's own Precisa de você rows), the weeks against the target, the stages, what goes out next and what each
//   post still misses, recordings, ideas, Instagram and this client's settings. Each block opens its tab already on this client.
import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext, useParams } from 'react-router'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import { addDays, mondayOf } from '../lib/dates'
import { change, dayShort, full, short, signed } from '../lib/metrics'
import { PROBLEM, STAGES, StatusPill, card, quadro } from '../components/HojeExtras'
import BrandLogo from '../components/BrandLogo'
import PostThumb from '../components/PostThumb'
import { BrandMeta, BrandNumeros, NeedRow, SuasTarefas } from './AdminPages'

const ROWS = 5 // needs and posts shown before "Ver mais"
const row = 'flex min-h-14 items-center gap-2.5 py-1.5 active:bg-navy/5'
const link = 'inline-flex min-h-11 shrink-0 items-center text-[13px] font-semibold underline underline-offset-2'
const vazio = 'pb-2 text-[13px] text-navy/70'
const Chevron = () => <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-navy/45" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>

function Bloco({ titulo, n = null, to = null, abrir, children }) {
  return (
    <section aria-label={titulo} className={`${card} px-3 pb-1`}>
      <div className="flex min-h-11 items-center gap-2">
        <h2 className="min-w-0 flex-1 text-[14px] font-bold">{titulo}{n === null ? '' : ` · ${n}`}</h2>
        {to && <Link to={to} className={link}>{abrir}</Link>}
      </div>
      {children}
    </section>
  )
}
const Mais = ({ all, total, onClick }) => total > ROWS && (
  <button type="button" onClick={onClick} aria-expanded={all} className="h-11 w-full border-t border-navy/[0.07] text-[13px] font-semibold text-navy/70">{all ? 'Ver menos' : `Ver mais ${total - ROWS}`}</button>
)

/** One week: a square per post of the target. Full = post, half = draft, dashed red = nothing yet. */
function Semana({ s, i, meta, brand }) {
  const falta = Math.max(0, meta - s.posts - s.rascunhos)
  const marks = [...Array(s.posts).fill('bg-navy'), ...Array(s.rascunhos).fill('bg-navy/25'), ...Array(falta).fill('border border-dashed border-signal/60')].slice(0, 7)
  const say = [s.rascunhos > 0 && `${s.rascunhos} ${s.rascunhos === 1 ? 'rascunho' : 'rascunhos'}`, meta > 0 && (falta ? `${falta === 1 ? 'falta' : 'faltam'} ${falta}` : s.posts > meta ? `${s.posts - meta} a mais` : 'completa')].filter(Boolean).join(' · ')
  return (
    <li className="border-t border-navy/[0.07]">
      <Link data-semana={s.semana} to={`/admin/planejamento?marca=${brand}&mes=${addDays(s.semana, 3).slice(0, 7)}&semana=${s.semana}`} className="flex min-h-12 items-center gap-2 py-1.5 active:bg-navy/5">
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] font-semibold leading-tight">{['Esta semana', 'Próxima semana'][i] ?? `Semana de ${dayShort(s.semana)}`}</span>
          <span className={`block text-[12px] leading-tight ${falta ? 'font-semibold text-[#C8102E]' : 'text-navy/70'}`}>{say || (s.posts ? 'Sem meta por semana' : 'Nada marcado')}</span>
        </span>
        <span aria-hidden="true" className="flex shrink-0 gap-1">{marks.map((c, n) => <span key={n} className={`h-4 w-3 rounded-[3px] ${c}`} />)}</span>
        <span className="min-w-12 shrink-0 text-right text-[13px] font-bold tabular-nums">{meta ? `${s.posts} de ${meta}` : `${s.posts} ${s.posts === 1 ? 'post' : 'posts'}`}</span>
        <Chevron />
      </Link>
    </li>
  )
}

function Post({ p }) {
  const falta = p.falta.length ? `Falta ${p.falta.join(', ').replace(/, ([^,]*)$/, ' e $1')}` : 'Pronto para sair'
  return (
    <li className="border-t border-navy/[0.07]">
      <Link to={`/admin/item/${p.id}`} data-post={p.id} className={row}>
        <PostThumb item={p.foto} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[13.5px] font-semibold leading-tight">{p.title}</span>
          <span className="mt-0.5 block text-[12px] leading-tight text-navy/70">{shortWhen(p.start)} · <span className={p.falta.length ? 'font-semibold text-navy' : ''}>{falta}</span></span>
        </span>
        <StatusPill item={p} />
      </Link>
    </li>
  )
}

function Gravacao({ r, today }) {
  const hoje = r.start.slice(0, 10) <= today
  const itens = r.itens === 0 ? 'Nada escolhido para gravar' : r.feitos === r.itens ? `${r.itens} de ${r.itens} gravados` : `${r.itens - r.feitos} para gravar`
  return (
    <li className="flex items-center gap-2 border-t border-navy/[0.07]">
      <Link to={`/admin/item/${r.id}`} className={`${row} min-w-0 flex-1`}>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[13.5px] font-semibold leading-tight">{r.title}</span>
          <span className="mt-0.5 block text-[12px] leading-tight text-navy/70">{shortWhen(r.start)} · {itens}</span>
        </span>
        {!hoje && <Chevron />}
      </Link>
      {hoje && r.itens > 0 && <Link to={`/admin/gravar/${r.id}`} aria-label={`Gravar: ${r.title}`} className="inline-flex h-11 shrink-0 items-center rounded-xl bg-signal px-4 text-[14px] font-extrabold text-paper">Gravar</Link>}
    </li>
  )
}

/** An idea opens Planejamento on this client, waiting for its place (same as "Usar no planejamento" in Ideias). */
function Ideia({ i, brand }) {
  const [bad, setBad] = useState(false)
  return (
    <li className="min-w-0">
      <Link to={`/admin/planejamento?marca=${brand}`} state={{ ideia: i }} data-ideia={i.origem} aria-label={`Planejar: ${i.titulo}`} className="block active:opacity-80">
        <span className="grid aspect-[3/4] place-items-center overflow-hidden rounded-xl bg-navy/[0.07] p-2">
          {i.capa && !bad ? <img src={api.adminIdeiaCapaUrl(i.origem)} alt="" loading="lazy" draggable={false} onError={() => setBad(true)} className="-m-2 h-[calc(100%+1rem)] w-[calc(100%+1rem)] max-w-none object-cover" />
            : <span className="line-clamp-4 text-center text-[12px] font-semibold leading-tight text-navy/70">{{ cliente: 'Ideia do cliente', pauta: 'Pauta', meme: 'Meme', link: 'Link salvo', video: 'Vídeo' }[i.de]}</span>}
        </span>
        <span className="mt-1 line-clamp-2 text-[12px] font-semibold leading-tight">{i.titulo}</span>
      </Link>
    </li>
  )
}

function Instagram({ r, brand }) {
  const k = r.totais.views === null ? 'interacoes' : 'views'
  const pct = change(r.totais[k], r.anterior?.[k])
  const num = (label, value, sub) => (
    <div className="min-w-0 rounded-xl bg-navy/[0.04] px-2 py-2 text-center">
      <dt className="truncate text-[12px] text-navy/70">{label}</dt>
      <dd className="text-[17px] font-extrabold leading-tight tabular-nums">{value}</dd>
      <dd className="min-h-4 text-[12px] font-semibold tabular-nums text-navy/70">{sub}</dd>
    </div>
  )
  return (
    <Bloco titulo="Instagram, últimos 30 dias" to={`/admin/desempenho?periodo=30&marca=${brand}`} abrir="Desempenho">
      <dl className="grid grid-cols-3 gap-1.5 pb-2">
        {num(k === 'views' ? 'Views' : 'Interações', short(r.totais[k]), pct === null ? '' : `${pct > 0 ? '▲' : pct < 0 ? '▼' : '='} ${full(Math.abs(pct))}%`)}
        {num('Posts', full(r.totais.posts), '')}
        {num('Seguidores', short(r.totais.seguidores), r.totais.seguidoresDelta === null ? '' : signed(r.totais.seguidoresDelta))}
      </dl>
      {r.melhores.length > 0 && (
        <ol aria-label="Melhores posts">
          {r.melhores.map((p) => {
            const body = (
              <>
                <PostThumb item={{ capa: p.capa ? p.id : null }} size="sm" />
                <span className="line-clamp-2 min-w-0 flex-1 text-[13px] font-semibold leading-tight">{p.title}</span>
                <span className="shrink-0 text-[12px] text-navy/70"><b className="text-[14px] font-extrabold tabular-nums text-navy">{short(p[k])}</b> {k === 'views' ? 'views' : 'interações'}</span>
              </>
            )
            return (
              <li key={p.id} data-melhor={p.id} className="border-t border-navy/[0.07]">
                {p.post ? <Link to={`/admin/item/${p.post}`} className={row}>{body}<Chevron /></Link>
                  : p.link ? <a href={p.link} target="_blank" rel="noreferrer" aria-label={`${p.title}, abrir no Instagram`} className={row}>{body}<span aria-hidden="true" className="w-[15px] shrink-0 text-navy/45">↗</span></a>
                    : <div className={row}>{body}</div>}
              </li>
            )
          })}
        </ol>
      )}
    </Bloco>
  )
}

function Pagina({ id }) {
  const { hoje, reloadHoje } = useOutletContext()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [all, setAll] = useState({})
  const load = useCallback(() => { setError(null); return api.adminCliente(id).then(setData, setError) }, [id])
  useEffect(() => { load() }, [load])
  const more = (k) => setAll((a) => ({ ...a, [k]: !a[k] }))

  if (error && !data) {
    const gone = error.status === 404 || error.status === 400
    return (
      <div className="px-4 sm:px-6 pt-5">
        <h1 className="text-[22px] font-extrabold tracking-tight">{gone ? 'Cliente não encontrado' : 'Cliente'}</h1>
        <p className="mt-1 text-[14px] text-navy/70">{gone ? 'Ele pode ter saído do painel, ou o acesso está desativado.' : 'Não foi possível carregar agora.'}</p>
        {!gone && <button type="button" onClick={load} className={`${link} mr-5`}>Tentar de novo</button>}
        <Link to="/admin/clientes" className={link}>Ver todos os clientes</Link>
      </div>
    )
  }
  if (!data) return <div aria-busy="true" aria-label="Carregando" className="px-3 sm:px-6 pt-5"><div className="h-12 animate-pulse rounded-2xl bg-navy/[0.05]" /><div className="mt-3 grid gap-3 lg:grid-cols-2">{[0, 1, 2, 3].map((n) => <div key={n} className="h-44 animate-pulse rounded-2xl bg-navy/[0.05]" />)}</div></div>

  const { brand } = data
  // a clash can be with this client's post or recording as the second one
  const mine = new Set([...data.proximos, ...data.gravacoes].map((x) => x.id))
  const needs = (hoje?.needs ?? []).filter((n) => n.brand === id || n.key.split(':').slice(1).some((k) => mine.has(k)))
  const tasks = (hoje?.tasks ?? []).filter((t) => t.brand === id)
  const count = (st) => data.etapas.filter((e) => st.includes(e.status)).reduce((n, e) => n + e.n, 0)
  const stuck = count([...PROBLEM])
  const { dele, livres, itens } = data.ideias
  return (
    <div className="max-w-[1280px] px-3 sm:px-6 pt-3 lg:pt-6">
      {data.brands.length > 1 && (
        <nav aria-label="Trocar de cliente" className="-mx-3 flex gap-1 overflow-x-auto px-2 pb-2 [scrollbar-width:none] sm:mx-0 sm:px-0">
          {data.brands.map((b) => (
            <Link key={b.key} to={`/admin/clientes/${b.key}`} replace aria-label={b.name} aria-current={b.key === id ? 'page' : undefined}
              className={`grid h-12 w-12 shrink-0 place-items-center rounded-full border-2 ${b.key === id ? 'border-navy' : 'border-transparent opacity-70 hover:opacity-100'}`}><BrandLogo brand={b} size={34} /></Link>
          ))}
        </nav>
      )}
      <div className="flex items-center gap-3">
        <BrandLogo brand={brand} size={48} />
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-[22px] font-extrabold leading-tight tracking-tight">{brand.name}</h1>
          {data.conta.name !== brand.name && <p className="truncate text-[13px] text-navy/70">Conta de {data.conta.name}</p>}
        </div>
        <Link to={`/admin/ver/${data.conta.id}`} className="inline-flex h-11 shrink-0 items-center rounded-xl border border-navy/20 bg-white px-3 text-[13px] font-semibold whitespace-nowrap">Ver como cliente</Link>
      </div>
      {error && <p role="alert" className="mt-2 text-[13px] font-semibold text-[#C8102E]">Não atualizou agora. <button type="button" onClick={load} className={link}>Tentar de novo</button></p>}

      <div className="mt-3 grid items-start gap-2.5 lg:grid-cols-2 lg:gap-4">
        <div className="flex min-w-0 flex-col gap-2.5 lg:gap-4">
          <section aria-label="Precisa de você" className={`${card} overflow-hidden`}>
            <h2 className="flex min-h-11 items-center px-3 text-[14px] font-bold">Precisa de você{hoje ? ` · ${needs.length}` : ''}</h2>
            {needs.length > 0 ? <ul className="border-t border-navy/[0.07]">{(all.needs ? needs : needs.slice(0, ROWS)).map((n) => <NeedRow key={n.key} n={n} brands={{}} fora />)}</ul>
              : <p className={`${vazio} px-3`}>{hoje ? 'Nada esperando você neste cliente ✓' : 'Carregando…'}</p>}
            <Mais all={all.needs} total={needs.length} onClick={() => more('needs')} />
          </section>
          <SuasTarefas tasks={tasks} brands={{}} reload={reloadHoje} />
          <Bloco titulo="Próximos posts" n={data.proximosTotal} to={`/admin/quadro?marca=${id}`} abrir="Quadro">
            {data.proximos.length > 0 ? <ul>{(all.posts ? data.proximos : data.proximos.slice(0, ROWS)).map((p) => <Post key={p.id} p={p} />)}</ul>
              : <p className={vazio}>Nada marcado daqui para a frente. <Link to={`/admin/planejamento?marca=${id}`} className={link}>Planejar</Link></p>}
            <Mais all={all.posts} total={data.proximos.length} onClick={() => more('posts')} />
            {all.posts && data.proximosTotal > data.proximos.length && <p className={vazio}>E mais {data.proximosTotal - data.proximos.length} no Quadro.</p>}
          </Bloco>
          <Bloco titulo="Gravações" n={data.gravacoesTotal} to={`/admin/planejamento?marca=${id}`} abrir="Combinar data">
            {data.gravacoes.length > 0 ? <ul>{data.gravacoes.map((r) => <Gravacao key={r.id} r={r} today={data.today} />)}</ul> : <p className={vazio}>Nenhuma gravação marcada.</p>}
          </Bloco>
        </div>
        <div className="flex min-w-0 flex-col gap-2.5 lg:gap-4">
          <Bloco titulo="Semanas" to={`/admin/planejamento?marca=${id}&mes=${addDays(mondayOf(data.today), 3).slice(0, 7)}`} abrir="Planejamento">
            <ul>{data.semanas.map((s, i) => <Semana key={s.semana} s={s} i={i} meta={data.ajustes.perWeek} brand={id} />)}</ul>
          </Bloco>
          <section aria-label="Andamento" className={`${card} px-3 pb-3`}>
            <div className="flex min-h-11 items-center gap-2">
              <h2 className="min-w-0 flex-1 text-[14px] font-bold">Andamento</h2>
              {stuck > 0 && <Link to={quadro([...PROBLEM], id)} data-parados className="inline-flex min-h-11 items-center text-[13px] font-bold text-[#C8102E] underline underline-offset-2">{stuck} {stuck === 1 ? 'parado' : 'parados'}</Link>}
            </div>
            <ul className="grid grid-cols-4 gap-1.5">
              {STAGES.map(([label, st]) => {
                const n = count(st)
                const cls = `block rounded-xl py-2 text-center ${!n ? 'bg-navy/[0.03] text-navy/65' : label === 'Aprovar' ? 'bg-signal/10 text-[#C8102E]' : label === 'Pronto' ? 'bg-[#17A673]/[0.14] text-[#0B6B48]' : 'bg-navy/[0.07]'}`
                const body = <><span className="block text-[18px] font-extrabold leading-tight tabular-nums">{n}</span><span className="block text-[12px] font-semibold">{label}</span></>
                return <li key={label}>{n ? <Link to={quadro(st, id)} data-etapa={label} aria-label={`${n} em ${label}`} className={cls}>{body}</Link> : <span className={cls}>{body}</span>}</li>
              })}
            </ul>
          </section>
          <Bloco titulo="Ideias" n={dele + livres} to="/admin/ideias?aba=banco" abrir="Banco">
            {itens.length > 0 ? (
              <>
                <p className="pb-2 text-[12px] text-navy/70">{[dele > 0 && `${dele} só deste cliente`, livres > 0 && `${livres} para qualquer cliente`].filter(Boolean).join(' · ')}. Toque para planejar.</p>
                <ul className="grid grid-cols-3 gap-2 pb-2 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6">{itens.map((i) => <Ideia key={i.origem} i={i} brand={id} />)}</ul>
              </>
            ) : <p className={vazio}>Nenhuma ideia guardada. <Link to="/admin/ideias" className={link}>Escolher vídeos</Link></p>}
          </Bloco>
          {data.resultados ? <Instagram r={data.resultados} brand={id} /> : (
            <Bloco titulo="Instagram"><p className={vazio}>Ainda não está conectado, por isso não há números aqui.</p></Bloco>
          )}
          <Bloco titulo="Ajustes">
            <ul className="border-t border-navy/[0.07]">
              <BrandMeta brand={{ ...brand, perWeek: data.ajustes.perWeek }} active onSaved={() => { load(); reloadHoje() }} />
              {data.ajustes.conectada && <li><BrandNumeros brand={{ ...brand, numeros: data.ajustes.numeros }} /></li>}
            </ul>
          </Bloco>
        </div>
      </div>
    </div>
  )
}

export default function AdminCliente() {
  const { id } = useParams()
  return <Pagina key={id} id={id} />
}
