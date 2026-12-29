// 6.13 /tv: the TV's own screen (Bruno's drawing, 2026-12-22). Nobody touches it: four pages that slide to the right by
//   themselves, 30 s each: Postagens (today, tomorrow: what is missing) · Desempenho (one brand per lap, views then
//   followers) · Calendário (four weeks) · Resumo (week, urgent, recordings).
//   Same admin cookie as /admin. Data every 60 s; a failed refresh keeps the last good data and says so at the bottom.
//   With a remote or keyboard: ← → page, ↑ ↓ brand on the chart (stays on it), Enter / space pause.
//   For testing: ?tela=1…4 opens on that page, ?seg=5…300 changes the seconds per page.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api } from '../lib/api'
import { DIAS_CURTOS, addDays, dayLong, dayNum, hhmm, weekdayIndex } from '../lib/dates'
import { change, dayShort, full, short, signed } from '../lib/metrics'
import { alarms, calendarDays, chartBrands, dayPosts, doNow, isReady, isUrgent, kindOf, missing, nextRecordings, postBars } from '../lib/tv'
import { reloadIfNew } from '../lib/version'
import BrandLogo from '../components/BrandLogo'
import CalIcon from '../components/CalIcon'
import Message from '../components/Message'
import Splash from '../components/Splash'
import '../tv.css'

const TITLES = ['Postagens', 'Desempenho', 'Calendário', 'Resumo']
const TICK = 5 // seconds; the clock and the turns inside a page follow it
const REFRESH_MS = 60000
const PERF_MS = 30 * 60000 // Instagram's numbers change a few times a day
const PER_ROW = 4
const VERSION_MS = 5 * 60000
const SYSTEM = { cron: 'Cron', pc: 'Computador', tarefas: 'Fila do PC', notion: 'Notion', instagram: 'Instagram' }
const TURN = 10 // seconds each group stays when a page has more than fits

const query = new URLSearchParams(window.location.search)
const clamp = (v, lo, hi, otherwise) => (Number.isFinite(v) && v >= lo && v <= hi ? v : otherwise)
const SECONDS = clamp(Number(query.get('seg') || NaN), 5, 300, 30)
const FIRST = clamp(Number(query.get('tela') || NaN), 1, TITLES.length, 1) - 1

/** Pixels of n em of the TV's base size (BrandLogo and CalIcon take pixels). */
const useEm = () => {
  const read = () => Math.min(window.innerWidth * 0.015625, window.innerHeight * 0.025)
  const [em, setEm] = useState(read)
  useEffect(() => {
    const on = () => setEm(read())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return (n) => Math.round(em * n)
}
const when = (it) => (it.start.length > 10 ? hhmm(it.start) : 'dia todo')
/** A list that doesn't fit takes turns; only as many groups as the page's time allows, the rest is counted. */
function turns(list, room, elapsed) {
  const groups = Math.min(Math.max(1, Math.ceil(list.length / room)), Math.max(1, Math.floor(SECONDS / TURN)))
  const g = Math.floor(elapsed / TURN) % groups
  const hidden = Math.max(0, list.length - groups * room)
  return { rows: list.slice(g * room, (g + 1) * room), note: groups > 1 ? ` · parte ${g + 1} de ${groups}${hidden ? ` · e mais ${hidden}` : ''}` : '' }
}
const dayName = (ymd) => DIAS_CURTOS[weekdayIndex(ymd)]

// ── 1 Postagens ──────────────────────────────────────────────────────────────────────────────────────────────────────
function PostCard({ p, brand, today, now, tight, px }) {
  const m = missing(p)
  const urgent = today && isUrgent(p, now)
  const cls = m.state === 'ready' || m.state === 'done' ? 'ok' : m.state === 'stuck' || (today && m.state === 'todo') ? 'red' : m.state === 'none' ? 'quiet' : ''
  return (
    <li className={`tv-card ${urgent ? 'urgent' : ''}`} data-post={p.id}>
      <p className="who"><BrandLogo brand={brand} size={px(2.4)} /><span className="t cut">{brand?.name}</span></p>
      <p className="what"><span className="t2">{kindOf(p)}</span><span className="t">{when(p)}</span></p>
      {!tight && <p className="title t cut soft">{p.title}</p>}
      <p className={`tv-state ${cls}`}>{urgent ? '⚠ ' : ''}{m.text}</p>
    </li>
  )
}

function StoriesCard({ stories, brands, elapsed, tight, px }) {
  const { rows } = turns(stories, tight ? 3 : 4, elapsed)
  return (
    <li className="tv-card" data-stories>
      <p className="t2">Stories</p>
      <ul>
        {rows.map((s) => (
          <li key={s.id}>
            <BrandLogo brand={brands[s.brands[0]]} size={px(1.9)} />
            <span className="t cut" style={{ flex: 1 }}>{brands[s.brands[0]]?.name}</span>
            <b className="t">{s.stories ? `${s.stories.posted}/${s.stories.total}` : isReady(s) ? '✓' : '–'}</b>
          </li>
        ))}
      </ul>
    </li>
  )
}

function Day({ label, day, cal, brands, today, now, elapsed, tight, px }) {
  const { posts, stories, ready } = dayPosts(cal, day)
  const { rows, note } = turns(posts, stories.length ? PER_ROW - 1 : PER_ROW, elapsed)
  return (
    <section className="tv-day" aria-label={label}>
      <h2>{label}<small className="soft">{posts.length ? `${ready} de ${posts.length} prontos` : ''}{note}</small></h2>
      {posts.length + stories.length === 0 ? <p className="tv-empty t2">Nenhum post marcado</p> : (
        <ul className="tv-cards">
          {rows.map((p) => <PostCard key={p.id} p={p} brand={brands[p.brands[0]]} today={today} now={now} tight={tight} px={px} />)}
          {stories.length > 0 && <StoriesCard stories={stories} brands={brands} elapsed={elapsed} tight={tight} px={px} />}
        </ul>
      )}
    </section>
  )
}

function Postagens({ cal, hoje, brands, now, elapsed, px }) {
  const tight = alarms(hoje.needs).length > 0 // the red strip takes a line from the cards
  const rest = { cal, brands, now, elapsed, tight, px }
  return <><Day label="Hoje" day={cal.today} today {...rest} /><Day label="Amanhã" day={addDays(cal.today, 1)} {...rest} /></>
}

// ── 2 Desempenho ─────────────────────────────────────────────────────────────────────────────────────────────────────
const LINE = { views: 'views', seguidores: 'seguidores', interacoes: 'interações' }

function Line({ days, field, color }) {
  const [W, H, L, B, T, R] = [640, 330, 82, 40, 12, 16]
  const known = days.map((d) => d[field]).filter((v) => v !== null)
  const min = field === 'seguidores' ? Math.min(...known) : 0
  const max = Math.max(...known, min + 1)
  const x = (i) => L + (i / Math.max(1, days.length - 1)) * (W - L - R)
  const y = (v) => H - B - ((v - min) / (max - min)) * (H - B - T)
  const runs = [] // a day without a number is a gap, never a zero
  days.forEach((d, i) => { if (d[field] === null) return; if (i && days[i - 1][field] !== null) runs.at(-1).push(i); else runs.push([i]) })
  const last = days.findLastIndex((d) => d[field] !== null)
  const text = { fontSize: 24, fontWeight: 600, fill: '#BFCBDD' }
  return (
    <svg className="line" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${LINE[field]} por dia`}>
      {[...new Set([min, Math.round((min + max) / 2), max])].map((v) => (
        <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="#FFFEFE" strokeOpacity="0.2" strokeWidth="1.5" /><text x={L - 10} y={y(v) + 8} textAnchor="end" {...text}>{short(v).replace(' mil', 'k')}</text></g>
      ))}
      {runs.map((r) => {
        const d = r.map((i) => `${x(i)},${y(days[i][field])}`).join('L')
        return <g key={`${field}${r[0]}`} className="tv-draw"><path d={`M${x(r[0])},${H - B}L${d}L${x(r.at(-1))},${H - B}Z`} fill={color} fillOpacity="0.35" /><path d={`M${d}`} pathLength="1" fill="none" stroke="#FFFEFE" strokeWidth="5" strokeLinejoin="round" /></g>
      })}
      {last >= 0 && <circle cx={x(last)} cy={y(days[last][field])} r="8" fill="#FE214D" stroke="#FFFEFE" strokeWidth="3" />}
      <text x={L} y={H - 8} {...text}>{dayShort(days[0].dia)}</text>
      <text x={W - R} y={H - 8} textAnchor="end" {...text}>{dayShort(days.at(-1).dia)}</text>
    </svg>
  )
}

function Bars({ bars, k }) {
  const [W, H, B, T] = [640, 330, 40, 40]
  const max = Math.max(...bars.map((p) => p[k]), 1)
  const step = W / Math.max(bars.length, 4)
  const w = Math.min(64, step * 0.7)
  return (
    <svg className="line" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${LINE[k]} por post`}>
      <line x1="0" x2={W} y1={H - B} y2={H - B} stroke="#FFFEFE" strokeOpacity="0.35" strokeWidth="2" />
      {bars.map((p, i) => {
        const h = Math.max(4, (p[k] / max) * (H - B - T))
        const x = step * (i + 0.5)
        const best = p[k] === max && bars.length > 1
        return (
          <g key={p.id} data-barra={p[k]}>
            <rect className="tv-grow" style={{ animationDelay: `${0.45 + i * 0.07}s` }} x={x - w / 2} y={H - B - h} width={w} height={h} rx="6" fill={best ? '#2FD494' : '#FFFEFE'} />
            <text x={x} y={H - B - h - 10} textAnchor="middle" fontSize="25" fontWeight="800" fill="#FFFEFE">{short(p[k]).replace(' mil', 'k')}</text>
            <text x={x} y={H - 8} textAnchor="middle" fontSize="24" fontWeight="600" fill="#BFCBDD">{dayShort(p.publicado)}</text>
          </g>
        )
      })}
    </svg>
  )
}

function Desempenho({ perf, perfFailed, brandTurn, elapsed, px }) {
  const list = chartBrands(perf)
  if (!list.length) return <p className="tv-empty t2">{perf ? 'O Instagram ainda não deu números.' : perfFailed ? 'Os números não carregaram. Tentando de novo…' : 'Carregando os números…'}</p>
  const at = ((brandTurn % list.length) + list.length) % list.length
  const m = list[at]
  const line = m.lines[Math.min(m.lines.length - 1, Math.floor(elapsed / (SECONDS / m.lines.length)))]
  const { k, bars } = postBars(m)
  const field = line === 'posts' ? k : line
  const pct = field === 'seguidores' ? null : change(m.totais[field], m.anterior?.[field])
  const from = Math.max(0, Math.min(at - 2, list.length - 5)) // five brands fit; the current one is always among them
  return (
    <div className="tv-perf" data-marca={m.key} data-linha={line}>
      <div className="plot">
        <div className="head">
          <BrandLogo brand={m} size={px(5)} />
          <div style={{ minWidth: 0 }}><p className="t2 cut">{m.name}</p><p className="t soft">{LINE[field]}{line === 'posts' ? ' por post' : ' por dia'}</p></div>
          <div style={{ marginLeft: 'auto', textAlign: 'right', whiteSpace: 'nowrap' }}>
            <p className="big tv-pop" key={field}>{short(m.totais[field])}</p>
            <p className="t soft">{field === 'seguidores' ? (m.totais.seguidoresDelta === null ? '' : `${signed(m.totais.seguidoresDelta)} no período`)
              : `em 30 dias${pct === null ? '' : ` · ${pct > 0 ? '▲' : pct < 0 ? '▼' : '='} ${full(Math.abs(pct))}%`}`}</p>
          </div>
        </div>
        {line === 'posts' ? <Bars bars={bars} k={k} /> : <Line days={m.dias} field={field} color={m.color} />}
      </div>
      <ul className="tv-brands">
        {list.slice(from, from + 5).map((b) => (
          <li key={b.key} className={b.key === m.key ? 'on' : ''}>
            <BrandLogo brand={b} size={px(2.4)} /><span className="t cut" style={{ flex: 1 }}>{b.name}</span><b className="t">{short(b.totais[field]).replace(' mil', 'k')}</b>
          </li>
        ))}
        {m.totais.seguidores !== null && <li className="fans"><span className="t soft" style={{ flex: 1 }}>Seguidores</span><b className="t2">{short(m.totais.seguidores)}</b></li>}
      </ul>
    </div>
  )
}

// ── 3 Calendário ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Red dot: waits for Bruno and goes out by tomorrow, or is stuck. Not what waits for the client. */
function needsMe(it, today) {
  if (it.type !== 'post') return false
  const { state } = missing(it)
  return state === 'stuck' || (state === 'todo' && it.start.slice(0, 10) <= addDays(today, 1))
}

function Mark({ it, brand, today, px }) {
  if (it.type === 'gravacao') return <span className="tv-rec"><CalIcon type="gravacao" size={px(1.5)} /></span>
  const ready = isReady(it)
  const red = needsMe(it, today)
  return <span className="tv-mark"><BrandLogo brand={brand} size={px(2.1)} />{(ready || red) && <em className={ready ? 'ok' : 'red'} />}</span>
}

function Calendario({ cal, brands, px }) {
  return (
    <>
      <div className="tv-cal">
        {DIAS_CURTOS.map((d) => <p key={d} className="dow t soft">{d}</p>)}
        {calendarDays(cal.today).map((day) => {
          const items = cal.items.filter((i) => (i.type === 'post' || i.type === 'gravacao') && i.start.slice(0, 10) === day)
            .sort((a, b) => (a.type === 'post') - (b.type === 'post') || needsMe(b, cal.today) - needsMe(a, cal.today)) // recordings, then what needs Bruno
          const fit = items.length > 3 ? 2 : 3
          return (
            <div key={day} data-dia={day} className={`tv-cell ${day < cal.today ? 'past' : day === cal.today ? 'today' : ''}`}>
              <p className="t">{day === cal.today ? 'Hoje' : dayNum(day) === 1 ? dayShort(day) : dayNum(day)}</p>
              <div className="row">
                {items.slice(0, fit).map((it) => <Mark key={it.id} it={it} brand={brands[it.brands[0]]} today={cal.today} px={px} />)}
                {items.length > fit && <b className="t">+{items.length - fit}</b>}
              </div>
            </div>
          )
        })}
      </div>
      <p className="tv-legend t soft">
        <span><i style={{ background: '#2FD494' }} />pronto</span><span><i style={{ background: '#FE214D' }} />precisa de você</span>
        <span><CalIcon type="gravacao" size={px(1.5)} />gravação</span>
      </p>
    </>
  )
}

// ── 4 Resumo ─────────────────────────────────────────────────────────────────────────────────────────────────────────
function Agora({ cal, hoje, brands, now, px }) {
  const a = doNow(cal, hoje.needs, now)
  if (!a) return <p className="tv-now ok t2">Nada para fazer agora ✓</p>
  const brand = brands[a.post ? a.post.brands[0] : a.need.brand]
  const d = a.post?.start.slice(0, 10)
  const day = !d ? '' : d === cal.today ? 'hoje' : d === addDays(cal.today, 1) ? 'amanhã' : `${dayName(d)} ${dayNum(d)}`
  return (
    <div className={`tv-now ${a.urgent || a.late ? 'red' : ''}`} data-agora={a.post?.id ?? a.need.key}>
      <span className="t2">Agora</span>
      {brand && <BrandLogo brand={brand} size={px(3)} />}
      <div style={{ minWidth: 0, flex: 1 }}>
        <p className="t2 cut">{a.text}{a.post && brand ? ` · ${brand.name}` : ''}</p>
        <p className="t cut">{a.post ? `${a.late ? 'era para sair' : 'sai'} ${day}${a.post.start.length > 10 ? ` às ${hhmm(a.post.start)}` : ''} · ${a.post.title}` : a.need.detail}</p>
      </div>
    </div>
  )
}

function Resumo({ cal, hoje, brands, now, elapsed, px }) {
  const all = hoje.needs.filter((n) => n.priority !== 'depois') // urgent ones come first from the server
  const { rows, note } = turns(all, 3, elapsed)
  const recs = nextRecordings(cal)
  return (
    <>
      <Agora cal={cal} hoje={hoje} brands={brands} now={now} px={px} />
      <ul className="tv-week" aria-label="Semana">
        {Array.from({ length: 7 }, (_, n) => addDays(cal.today, n)).map((day, n) => {
          const { posts, ready } = dayPosts(cal, day)
          return (
            <li key={day} className={n === 0 ? 'now' : ''}>
              <p className="t">{n === 0 ? 'Hoje' : `${dayName(day)} ${dayNum(day)}`}</p>
              <p className="t2" style={{ fontWeight: 900 }}>{posts.length ? `${ready}/${posts.length}` : '–'}{n === 0 && posts.length > 0 && <span className="t" style={{ fontSize: '.84em' }}> ok</span>}</p>
            </li>
          )
        })}
      </ul>
      <div className="tv-two">
        <section aria-label="Precisa de você">
          <h2>Precisa de você{note && <span className="soft" style={{ fontSize: '.85em', fontWeight: 600 }}>{note}</span>}</h2>
          {all.length === 0 ? <p className="tv-empty t2">Nada esperando você ✓</p> : (
            <ul className="tv-list">
              {rows.map((n) => (
                <li key={n.key} className={n.priority === 'urgente' ? 'red' : ''} data-need={n.priority}>
                  {brands[n.brand] && <BrandLogo brand={brands[n.brand]} size={px(2.6)} />}
                  <div><p className="t cut">{n.title}</p><p className="t cut soft">{n.detail}</p></div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section aria-label="Gravações">
          <h2>Gravações da semana</h2>
          {recs.length === 0 ? <p className="tv-empty t2">Nenhuma nos próximos 7 dias</p> : (
            <ul className="tv-list">
              {recs.slice(0, recs.length > 3 ? 2 : 3).map((r) => {
                const d = r.start.slice(0, 10)
                return (
                  <li key={r.id}>
                    <BrandLogo brand={brands[r.brands[0]]} size={px(2.6)} />
                    <div><p className="t cut">{d <= cal.today ? 'Hoje' : `${dayName(d)} ${dayNum(d)}`} · {when(r)}</p><p className="t cut soft">{r.title}</p></div>
                  </li>
                )
              })}
              {recs.length > 3 && <li><p className="t">e mais {recs.length - 2}</p></li>}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}

// ── The frame ────────────────────────────────────────────────────────────────────────────────────────────────────────
const PAGES = [Postagens, Desempenho, Calendario, Resumo]

export default function Tv() {
  const [data, setData] = useState(null) // { cal, hoje, at }
  const [perf, setPerf] = useState(null)
  const [perfFailed, setPerfFailed] = useState(false)
  const [error, setError] = useState(null)
  const [now, setNow] = useState(() => new Date())
  const [s, setS] = useState({ page: FIRST, prev: null, dir: 'next', elapsed: 0, brand: 0, pinned: false, paused: false })
  const px = useEm()
  const ready = Boolean(data)

  useLayoutEffect(() => { // this screen sizes itself: no page zoom from the TV mode
    document.documentElement.classList.add('tv-tela')
    return () => document.documentElement.classList.remove('tv-tela')
  }, [])

  const load = useCallback(() => Promise.all([api.adminCalendario(), api.adminHoje()])
    .then(([cal, hoje]) => { setData({ cal, hoje, at: new Date() }); setError(null) }, setError), [])
  useEffect(() => { // the first load is tried again sooner: the stick's Wi-Fi may still be waking up
    load()
    const id = setInterval(load, ready ? REFRESH_MS : 10000)
    return () => clearInterval(id)
  }, [load, ready])
  useEffect(() => {
    if (!ready) return undefined
    const get = () => api.adminDesempenho({ periodo: '30', escopo: 'todos' }).then((p) => { setPerf(p); setPerfFailed(false) }, () => setPerfFailed(true))
    get()
    const id = setInterval(get, perfFailed ? REFRESH_MS : PERF_MS)
    return () => clearInterval(id)
  }, [ready, perfFailed])

  useEffect(() => { // after Publicar, the open screen takes the new version by itself
    const id = setInterval(reloadIfNew, VERSION_MS)
    return () => clearInterval(id)
  }, [])

  const go = useCallback((step) => setS((x) => {
    const page = (x.page + step + PAGES.length) % PAGES.length
    const leftChart = PAGES[x.page] === Desempenho
    return { ...x, page, prev: x, dir: step > 0 ? 'next' : 'back', elapsed: 0, brand: leftChart && !x.pinned ? x.brand + 1 : x.brand }
  }), [])
  const paused = useRef(false)
  paused.current = s.paused
  const elapsed = useRef(0)
  elapsed.current = s.elapsed
  useEffect(() => {
    if (!ready) return undefined
    const id = setInterval(() => {
      setNow(new Date())
      if (paused.current) return
      if (elapsed.current + TICK >= SECONDS) go(1)
      else setS((x) => ({ ...x, elapsed: x.elapsed + TICK }))
    }, TICK * 1000)
    return () => clearInterval(id)
  }, [ready, go])
  useEffect(() => {
    const on = (e) => {
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') setS((x) => (PAGES[x.page] === Desempenho ? { ...x, elapsed: 0, pinned: true, brand: x.brand + (e.key === 'ArrowDown' ? 1 : -1) } : x))
      else if (e.key === 'Enter' || e.key === ' ') setS((x) => ({ ...x, paused: !x.paused }))
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [go])

  if (error?.status === 401 || error?.status === 404) {
    return <Message kicker="Painel do Bruno" title="Entre pelo seu link">Abra o seu link de administrador (o que termina em /a/…) e digite o seu PIN.</Message>
  }
  if (!data) return error ? <Message kicker="Painel do Bruno" title="Sem conexão">Tentando de novo sozinho…</Message> : <Splash />

  const { cal, hoje, at } = data
  const brands = Object.fromEntries(cal.brands.map((b) => [b.key, b]))
  const urgent = hoje.needs.filter((n) => n.priority === 'urgente').length
  const alarm = alarms(hoje.needs)
  const broken = hoje.saude.filter((c) => c.state === 'vermelho').map((c) => SYSTEM[c.key] ?? c.key)
  const show = (x, cls, key) => {
    const Page = PAGES[x.page]
    return (
      <div key={key} className={`tv-page ${cls}`} aria-hidden={cls.startsWith('out') || undefined} onAnimationEnd={cls.startsWith('in') ? (e) => { if (e.target === e.currentTarget) setS((y) => ({ ...y, prev: null })) } : undefined}>
        <Page cal={cal} hoje={hoje} brands={brands} perf={perf} perfFailed={perfFailed} brandTurn={x.brand} elapsed={x.elapsed} now={now} px={px} />
      </div>
    )
  }
  return (
    <main className="tvs" data-tela={s.page + 1}>
      <header className="tv-top">
        <h1>{TITLES[s.page]}</h1>
        {urgent > 0 && <span className="tv-pill">{urgent} {urgent === 1 ? 'urgente' : 'urgentes'}</span>}
        <div className="right"><span className="t soft">{dayLong(cal.today)}</span><span className="clock">{now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}</span></div>
      </header>
      {alarm.length > 0 && (
        <p className="tv-alarm" role="alert">
          <b className="t">⚠ {alarm[0].kind === 'bloqueado' ? 'Bloqueado' : 'Não foi publicado'}</b><span className="t cut">{alarm[0].title}</span>
          {alarm.length > 1 && <b className="t" style={{ marginLeft: 'auto', whiteSpace: 'nowrap' }}>+{alarm.length - 1}</b>}
        </p>
      )}
      <div className="tv-stage">
        {s.prev && show(s.prev, `out-${s.dir}`, `p${s.prev.page}`)}
        {show(s, s.prev ? `in-${s.dir}` : '', `p${s.page}`)}
      </div>
      <footer className="tv-foot">
        <span className={`sys t cut ${broken.length ? 'bad' : 'soft'}`} data-sistema={broken.length ? 'falha' : 'ok'}>
          {s.paused ? 'Parado' : <><u style={{ background: broken.length ? '#FE214D' : '#2FD494' }} />{!broken.length ? 'Sistema ok' : broken.length > 2 ? `${broken.length} falhas no sistema` : broken.join(', ')}</>}
        </span>
        {TITLES.map((t, i) => <i key={t} className={i === s.page ? 'on' : ''} />)}
        <span className={`at t ${error ? 'bad' : 'soft'}`}>{error ? 'sem conexão · ' : ''}atualizado {at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })}</span>
      </footer>
    </main>
  )
}
