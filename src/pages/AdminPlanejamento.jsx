// 6.11 Planejamento: one brand's month, week by week, phone first.
//   Each week has a slot for 1 Reel + 1 Meme + 1 Feed (Stories apart). An empty slot is red. Tapping it opens the bank of ideas
//   as pictures (6.9.2.9, components/Banco.jsx), with that week's kept dates; one tap puts the idea in the slot. From the page Ideias
//   an idea can also come first ("Usar no planejamento") and the slot after. A filled one opens to edit; a post that is already in
//   Notion opens its own page.
//   Drafts are Bruno's only: the client sees nothing until "Mandar para o Notion", always through a confirm, or until Bruno asks
//   about one (6.11 "Perguntar ao cliente"). Below: the recording's date, saved links, profiles, research and memes.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router'
import { api, newSendKey } from '../lib/api'
import { full, times } from '../lib/metrics'
import { EscolherIdeia, comCapa, pecaDaIdeia, useBanco } from '../components/Banco'
import Referencia, { temVideo } from '../components/Referencia'
import BrandLogo from '../components/BrandLogo'
import PostThumb from '../components/PostThumb'
import { Memes, memePiece, useMemes } from '../components/MemeIdeias'
import { Pesquisa, pautaPiece, usePesquisa } from '../components/PesquisaPautas'
import { StatusPill, card } from '../components/HojeExtras'
import { Guardados, Perfis, linkPiece } from '../components/Guardados'
import { CLIENTE, Enquete, PerguntarIdeia } from '../components/PerguntarCliente'
import { Automacoes } from '../components/MeusFluxos'
import Sheet from '../components/Sheet'

const FORMATS = [['reel', 'Reel'], ['meme', 'Meme'], ['feed', 'Feed']]
const LABEL = Object.fromEntries(FORMATS)
const TIPO = { reel: 'Reel', meme: 'Meme', carrossel: 'Carrossel', imagem: 'Imagem' }
const MES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro']
const DIA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
const SEND_AT_ONCE = 5 // the server answers in time even when Notion is slow

const btn = 'inline-flex items-center justify-center rounded-xl h-11 px-4 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const kicker = 'text-[12px] font-semibold text-navy/70'
const field = 'w-full rounded-xl border border-navy/15 bg-white px-3 h-11 text-[16px] sm:text-[14px] text-navy placeholder:text-navy/50 focus:outline-none focus:border-navy'
const RED = 'text-[#C8102E]'

const addDays = (d, n) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10) }
const addMonth = (m, n) => { const x = new Date(`${m}-15T12:00:00Z`); x.setUTCMonth(x.getUTCMonth() + n); return x.toISOString().slice(0, 7) }
const monthName = (m) => `${MES[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}`
const weekday = (d) => DIA[new Date(`${d.slice(0, 10)}T12:00:00Z`).getUTCDay()]
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
const when = (d) => `${weekday(d)} ${dm(d)}${d.length > 10 ? ` · ${d.slice(11, 16)}` : ''}`
const weekName = (w) => { const e = addDays(w, 6); return w.slice(5, 7) === e.slice(5, 7) ? `${Number(w.slice(8))} a ${Number(e.slice(8))}/${e.slice(5, 7)}` : `${dm(w)} a ${dm(e)}` }
const pieces = (n) => `${n} ${n === 1 ? 'peça' : 'peças'}`

/** One brand's weeks: what fills each slot, what is extra, what is missing (weeks that are over don't ask for anything). */
function plan(data, brand) {
  const weeks = data.weeks.map((week) => {
    const items = [
      ...data.posts.filter((p) => p.brand === brand && p.semana === week).map((p) => ({ ...p, post: true })),
      ...data.pieces.filter((p) => p.brand === brand && p.semana === week),
    ]
    const over = addDays(week, 6) < data.today
    const slots = FORMATS.map(([f]) => ({ formato: f, items: items.filter((i) => i.formato === f) }))
    return { week, over, slots, other: items.filter((i) => !LABEL[i.formato]), missing: over ? 0 : slots.filter((s) => !s.items.length).length,
      filled: slots.filter((s) => s.items.length).length }
  })
  return { weeks, missing: weeks.reduce((n, w) => n + w.missing, 0), filled: weeks.reduce((n, w) => n + w.filled, 0), total: weeks.length * FORMATS.length }
}
/** The kept dates of that week, for this brand, not in a plan yet. */
function datasDa(data, brand, semana) {
  const used = new Set(data.used)
  return data.dates.filter((d) => d.brands.includes(brand) && d.date >= semana && d.date <= addDays(semana, 6) && !used.has(`${brand}|data:${d.id}`))
    .map((d) => ({ origem: `data:${d.id}`, quando: when(d.date), ideia: d.name.slice(0, 120), nota: d.idea || null }))
}
/** The small picture of where an idea came from. Nothing when it has none. */
function Capa({ origem }) {
  const [gone, setGone] = useState(null)
  if (!comCapa(origem) || gone === origem) return null
  return <img key={origem} data-capa src={api.adminIdeiaCapaUrl(origem)} alt="" loading="lazy" width="27" height="48" onError={() => setGone(origem)} className="h-12 w-[27px] shrink-0 rounded-md object-cover" />
}
const isReady = (p, today) => Boolean(p.dia) && p.dia >= today

function Badge({ formato, tone = 'bg-navy/[0.06] text-navy' }) {
  return <span className={`w-[46px] shrink-0 rounded-md py-1 text-center text-[12px] font-bold leading-none ${tone}`}>{LABEL[formato] ?? 'Outro'}</span>
}

const rowCls = 'flex w-full min-h-12 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left transition'

function Row({ item, clash, today, grava, onEdit }) {
  const title = item.post ? item.title : item.ideia
  const late = !item.post && item.dia && item.dia < today
  const day = item.post ? when(item.start) : item.dia ? when(item.hora ? `${item.dia}T${item.hora}` : item.dia) : 'Falta o dia'
  const inner = (<>
    <Badge formato={item.formato} />
    {item.post && (item.foto.thumb || item.foto.capa || item.foto.ref) ? <PostThumb item={item.foto} size="mini" /> : <Capa origem={item.origem} />}
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[13px] font-semibold leading-snug">{title}</span>
      <span className="block truncate text-[12px] leading-snug text-navy/70">
        <span className={(!item.post && !item.dia) || late ? `${RED} font-semibold` : ''}>{late ? `${day} já passou` : day}</span>
        {clash && <span className={`${RED} font-semibold`}> · mesmo horário</span>}
        {item.material === false && ' · falta material'}{grava && ` · grava ${dm(grava.start)}`}
      </span>
    </span>
    {item.post ? <StatusPill item={item} /> : <span className={`shrink-0 rounded-md px-1.5 py-0.5 text-[12px] font-semibold leading-tight ${item.cliente ? CLIENTE[item.cliente][1] : 'border border-dashed border-navy/35 text-navy/70'}`}>{item.cliente ? CLIENTE[item.cliente][0] : 'Rascunho'}</span>}
  </>)
  return item.post
    ? <Link to={`/admin/item/${item.id}`} data-row data-post={item.id} className={`${rowCls} hover:bg-navy/[0.04] active:bg-navy/[0.07]`}>{inner}</Link>
    : <button type="button" onClick={() => onEdit(item)} data-row data-piece={item.id} className={`${rowCls} hover:bg-navy/[0.04] active:bg-navy/[0.07]`}>{inner}</button>
}

function Week({ w, data, brand, clash, onNew, onEdit }) {
  const inWeek = (d) => d.slice(0, 10) >= w.week && d.slice(0, 10) <= addDays(w.week, 6)
  const dates = data.dates.filter((d) => inWeek(d.date) && d.brands.includes(brand))
  const recs = data.recordings.filter((r) => inWeek(r.start) && r.brand === brand)
  const row = (i) => <Row key={i.id} item={i} clash={clash.has(i.id)} today={data.today} grava={i.gravacao && data.gravacoes.find((g) => g.id === i.gravacao)} onEdit={onEdit} />
  return (
    <section aria-label={`Semana de ${weekName(w.week)}`} data-week={w.week} className={`${card} px-2 pb-1.5 pt-2.5 ${w.over ? 'opacity-60' : ''}`}>
      <div className="flex items-baseline justify-between gap-2 px-2">
        <h2 className="text-[14px] font-bold">{weekName(w.week)}</h2>
        <span className="text-[12px] font-semibold text-navy/70">{w.over ? 'Já passou' : w.missing ? `${w.filled} de ${FORMATS.length}` : <span className="text-[#0B6B48]">Completa ✓</span>}</span>
      </div>
      {(dates.length > 0 || recs.length > 0) && (
        <ul className="mt-1.5 flex flex-col gap-0.5 px-2" aria-label="Nesta semana">
          {dates.map((d) => <li key={d.id} className="text-[12px] leading-snug text-navy/75"><span className="font-bold">{when(d.date)}</span> · {d.name}</li>)}
          {recs.map((r) => <li key={r.id}><Link to={`/admin/item/${r.id}`} className="flex min-h-11 items-center gap-2 text-[12px] leading-snug text-navy/75"><span className="min-w-0 flex-1"><span className="font-bold">{when(r.start)}</span> · Gravação: {r.title}</span><span className="shrink-0 font-semibold text-navy underline underline-offset-2">O que gravar</span></Link></li>)}
        </ul>
      )}
      <div className="mt-1 flex flex-col">
        {w.slots.map((s) => s.items.length ? s.items.map(row) : w.over
          ? <p key={s.formato} className={`${rowCls} text-[12px] text-navy/70`}><Badge formato={s.formato} />Nada saiu</p>
          : (
            <button key={s.formato} type="button" data-row data-empty={s.formato} onClick={() => onNew(w.week, s.formato)} className={`${rowCls} my-0.5 bg-signal/[0.07] hover:bg-signal/[0.12]`}>
              <Badge formato={s.formato} tone={`bg-white ${RED}`} />
              <span className={`flex-1 text-[13px] font-semibold ${RED}`}>Falta a ideia</span>
              <span aria-hidden="true" className={`pr-1 text-[18px] leading-none ${RED}`}>+</span>
            </button>
          ))}
        {w.other.map(row)}
      </div>
      {!w.over && <button type="button" onClick={() => onNew(w.week, 'reel')} className="ml-2 inline-flex min-h-10 items-center text-[12px] font-semibold text-navy/70">+ Mais uma peça</button>}
    </section>
  )
}

const chip = (on) => `h-11 rounded-xl border text-[13px] font-semibold transition ${on ? 'border-navy bg-navy text-paper' : 'border-navy/20 bg-white text-navy'}`

function PieceForm({ start, order: first = null, isNew, data, brand, onClose, onSaved, onDeleted, onAsked }) {
  const [p, setP] = useState(start)
  const [saved, setSaved] = useState(start) // as the panel has it (6.11: the client is asked about the saved one)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null) // { field, text }
  const [asking, setAsking] = useState(false)
  const [picking, setPicking] = useState(false)
  const stopPick = useCallback(() => setPicking(false), [])
  const { banco } = useBanco()
  const [order, setOrder] = useState(first) // the ideas as the window showed them: ‹ › follows the same order and filter
  const [given, setGiven] = useState({ ideia: isNew ? start.ideia : null, nota: isNew ? start.nota : null }) // the words that came with the reference, not Bruno's
  const set = (patch) => { setP((x) => ({ ...x, ...patch })); setErr(null) }
  const weeks = data.weeks.filter((w) => addDays(w, 6) >= data.today)
  const gravacoes = data.gravacoes.filter((g) => g.brand === brand.key)
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    try {
      const r = await api.adminPlano({ ...p, ideia: p.ideia.trim(), link: p.link?.trim() || null, nota: p.nota?.trim() || null })
      onSaved(r.item)
    } catch (x) {
      const text = { link: 'Use um link do Instagram, TikTok, YouTube, Pinterest ou Google Drive.', date: 'Escolha um dia que ainda não passou.', time: 'Confira o horário.', text: 'Confira a ideia e a nota.' }[x.field] ?? x.message
      setErr({ field: x.field, text })
      setBusy(false)
    }
  }
  const remove = async () => {
    setBusy(true)
    try { await api.adminPlanoApagar(p.id); onDeleted(p) } catch (x) { setErr({ text: x.message }); setBusy(false); setAsking(false) }
  }
  // another reference: what Bruno already wrote stays, only what came from the last reference changes
  const swap = (n, shown) => {
    setPicking(false)
    if (shown) setOrder(shown)
    set({ link: n.link, origem: n.origem, ideia: !p.ideia.trim() || p.ideia === given.ideia ? n.ideia : p.ideia, nota: !p.nota || p.nota === given.nota ? n.nota : p.nota })
    setGiven({ ideia: n.ideia, nota: n.nota })
  }
  const keep = !isNew && /^(cliente|data):/.test(p.origem ?? '') // a saved piece stays tied to the client's suggestion or the date it came from
  const videos = (banco?.itens ?? []).filter((i) => temVideo(i.link) && (i.de !== 'cliente' || i.brand === brand.key) && (!order || order.includes(i.origem)))
  if (order) videos.sort((a, b) => order.indexOf(a.origem) - order.indexOf(b.origem))
  const ref = temVideo(p.link)
  if (picking) return <EscolherIdeia brand={brand} formato={LABEL[p.formato]} semana={weekName(p.semana)} datas={datasDa(data, brand.key, p.semana)} onPick={swap} onWrite={stopPick} onClose={stopPick} />
  return (
    <Sheet wide={ref} label={isNew ? 'Nova peça' : 'Editar peça'} onClose={onClose}>
      <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
        <div className={`min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-1 sm:px-6 ${ref ? 'sm:grid sm:grid-cols-[340px_minmax(0,1fr)] sm:items-start sm:gap-6' : ''}`}>
          {ref && <Referencia link={p.link} origem={p.origem} list={videos} autoplay={isNew} move={keep ? null : (i) => swap(pecaDaIdeia(i))} onAll={keep ? null : () => setPicking(true)} />}
          <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[13px] font-semibold text-navy/70"><BrandLogo brand={brand} size={18} />{brand.name}</p>
          <div role="group" aria-label="Formato" className="mt-3 grid grid-cols-3 gap-1.5">
            {FORMATS.map(([k, l]) => <button key={k} type="button" aria-pressed={p.formato === k} onClick={() => set({ formato: k })} className={chip(p.formato === k)}>{l}</button>)}
          </div>
          <label className="mt-3 block"><span className={kicker}>Ideia</span>
            <input autoFocus={isNew && !start.link} onFocus={(e) => p.ideia === given.ideia && e.target.select()} className={`${field} mt-1`} value={p.ideia} maxLength={120} onChange={(e) => set({ ideia: e.target.value })} placeholder="O que vai ser este post?" /></label>
          {!ref && !keep && (
            <button type="button" onClick={() => setPicking(true)} className="mt-2 flex min-h-12 w-full items-center gap-2.5 rounded-xl border border-navy/15 bg-white px-2.5 py-1.5 text-left text-[13px] font-semibold">
              <Capa origem={p.origem} /><span className="flex-1">{p.origem ? 'Trocar a referência' : 'Escolher do banco'}</span><span aria-hidden="true" className="text-navy/50">›</span>
            </button>
          )}
          <div className="mt-3 flex items-center justify-between gap-2">
            <span className={kicker} id="plano-dia">Dia</span>
            <select aria-label="Semana" value={p.semana} onChange={(e) => set({ semana: e.target.value, dia: null, hora: null })} className="h-10 rounded-lg bg-transparent text-right text-[13px] font-semibold text-navy">
              {(weeks.includes(p.semana) ? weeks : [p.semana, ...weeks]).map((w) => <option key={w} value={w}>Semana {weekName(w)}</option>)}
            </select>
          </div>
          <div role="group" aria-labelledby="plano-dia" className="grid grid-cols-7 gap-1">
            {[0, 1, 2, 3, 4, 5, 6].map((n) => {
              const d = addDays(p.semana, n)
              const on = p.dia === d
              return (
                <button key={d} type="button" aria-pressed={on} aria-label={when(d)} disabled={d < data.today} onClick={() => set(on ? { dia: null, hora: null } : { dia: d })}
                  className={`flex h-12 flex-col items-center justify-center rounded-xl border leading-tight disabled:opacity-40 ${on ? 'border-navy bg-navy text-paper' : 'border-navy/20 bg-white'}`}>
                  <span className="text-[12px]">{weekday(d)}</span><span className="text-[14px] font-bold tabular-nums">{Number(d.slice(8))}</span>
                </button>
              )
            })}
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block"><span className={kicker}>Horário</span>
              <input type="time" className={`${field} mt-1 disabled:opacity-50`} disabled={!p.dia} value={p.hora ?? ''} onChange={(e) => set({ hora: e.target.value || null })} /></label>
            <div><span className={kicker} id="plano-material">Já tem material?</span>
              <div role="group" aria-labelledby="plano-material" className="mt-1 grid grid-cols-2 gap-1.5">
                {[[true, 'Sim'], [false, 'Não']].map(([v, l]) => <button key={l} type="button" aria-pressed={p.material === v} onClick={() => set({ material: p.material === v ? null : v })} className={chip(p.material === v)}>{l}</button>)}
              </div></div>
          </div>
          <label className="mt-3 block"><span className={kicker}>Gravar em</span>
            <select aria-label="Gravar em" className={`${field} mt-1 disabled:opacity-60`} disabled={!gravacoes.length && !p.gravacao} value={p.gravacao ?? ''} onChange={(e) => set({ gravacao: e.target.value || null })}>
              <option value="">{gravacoes.length || p.gravacao ? 'Ainda não sei' : 'Nenhuma gravação marcada'}</option>
              {p.gravacao && !gravacoes.some((g) => g.id === p.gravacao) && <option value={p.gravacao}>Gravação que já passou</option>}
              {gravacoes.map((g) => <option key={g.id} value={g.id}>{when(g.start)} · {g.title}</option>)}
            </select></label>
          <label className="mt-3 block"><span className={kicker}>Link de referência</span>
            <input type="url" inputMode="url" className={`${field} mt-1`} value={p.link ?? ''} maxLength={500} onChange={(e) => set({ link: e.target.value })} placeholder="Instagram, TikTok, Drive…" /></label>
          <label className="mt-3 block"><span className={kicker}>Nota só para você</span>
            <textarea className={`${field} mt-1 h-auto min-h-[72px] py-2.5`} value={p.nota ?? ''} maxLength={500} onChange={(e) => set({ nota: e.target.value })} placeholder="Roteiro, cenas, o que levar" /></label>
          {!isNew && addDays(saved.semana, 6) >= data.today && <PerguntarIdeia p={saved} dirty={p.ideia.trim() !== saved.ideia} onChanged={(item) => { setSaved(item); onAsked() }} />}
          {!isNew && (asking ? (
            <div className="mt-4 rounded-xl bg-signal/10 px-3 py-2.5">
              <p className="text-[13px]">Apagar esta peça? Não dá para desfazer.</p>
              <div className="mt-2 flex gap-2">
                <button type="button" onClick={() => setAsking(false)} className={`${btn} flex-1 border border-navy/20 bg-white`}>Manter</button>
                <button type="button" disabled={busy} onClick={remove} className={`${btn} flex-1 bg-signal text-paper`}>Apagar</button>
              </div>
            </div>
          ) : <button type="button" onClick={() => setAsking(true)} className="mt-2 inline-flex min-h-11 items-center text-[13px] font-semibold text-navy/70 underline underline-offset-2">Apagar peça</button>)}
          </div>
        </div>
        <div className="shrink-0 border-t border-navy/[0.08] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
          {err && <p role="alert" className={`mb-2 text-[13px] font-semibold ${RED}`}>{err.text}</p>}
          <button type="submit" disabled={busy || !p.ideia.trim()} className={`${btn} w-full bg-navy text-paper`}>{busy ? 'Salvando…' : 'Salvar rascunho'}</button>
        </div>
      </form>
    </Sheet>
  )
}

function ConfirmSend({ brand, ready, waiting, onClose, onDone }) {
  const [sent, setSent] = useState(null) // null = not started; else how many were handled
  const go = async () => {
    const total = { enviadas: 0, falhas: 0, puladas: 0 }
    let left = 0
    setSent(0)
    for (let i = 0; i < ready.length; i += SEND_AT_ONCE) {
      const part = ready.slice(i, i + SEND_AT_ONCE)
      try {
        const r = await api.adminPlanoEnviar(part.map((p) => p.id))
        for (const k of Object.keys(total)) total[k] += r[k]
        setSent(i + part.length)
        if (r.falhas) { left = ready.length - i - part.length; break }
      } catch { left = ready.length - i; break }
    }
    onDone({ ...total, falhas: total.falhas + left })
  }
  const close = useCallback(() => { if (sent === null) onClose() }, [sent, onClose])
  return (
    <Sheet label={`Mandar ${pieces(ready.length)}`} onClose={close}>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-3 pt-1 sm:px-6">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold"><BrandLogo brand={brand} size={18} />{brand.name}</p>
        <ul className="mt-2 divide-y divide-navy/[0.07] rounded-xl border border-navy/10 bg-white px-3" aria-label="Vão para o Notion">
          {ready.map((p) => (
            <li key={p.id} className="flex items-center gap-2.5 py-2"><Badge formato={p.formato} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{p.ideia}</span><span className="text-[12px] text-navy/70">{when(p.hora ? `${p.dia}T${p.hora}` : p.dia)}{!p.hora && ' · sem horário'}</span></span></li>
          ))}
        </ul>
        <p className="mt-3 text-[13px] leading-snug">Viram posts com status Planejado no Notion. <strong>A partir daí o cliente vê o título e a data no painel dele.</strong> A nota e o link ficam na página do Notion; o cliente não vê.</p>
        {ready.some((p) => p.origem?.startsWith('cliente:')) && <p className="mt-2 text-[13px] leading-snug">A sugestão que ele mandou passa a mostrar "Vai virar post".</p>}
        {waiting > 0 && <p className="mt-2 text-[13px] text-navy/70">{waiting === 1 ? '1 peça sem dia válido continua' : `${waiting} peças sem dia válido continuam`} no rascunho.</p>}
      </div>
      <div className="flex shrink-0 gap-2 border-t border-navy/[0.08] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
        <button type="button" onClick={onClose} disabled={sent !== null} className={`${btn} flex-1 border border-navy/20 bg-white`}>Cancelar</button>
        <button type="button" onClick={go} disabled={sent !== null} aria-live="polite" className={`${btn} flex-1 bg-signal text-paper`}>{sent === null ? 'Mandar' : `Mandando ${sent}/${ready.length}…`}</button>
      </div>
    </Sheet>
  )
}

function Best({ list }) {
  if (!list.length) return null
  return (
    <section aria-label="O que funcionou" className={`${card} px-4 py-3`}>
      <h2 className="text-[14px] font-bold">O que funcionou</h2>
      <p className="text-[12px] text-navy/70">Mais vistos dos últimos 30 dias</p>
      <ol className="mt-1 divide-y divide-navy/[0.07]">
        {list.map((b) => {
          const inner = <><span className="min-w-0 flex-1"><span className="block truncate text-[13px] font-semibold">{b.title}</span>
            <span className="text-[12px] text-navy/70">{TIPO[b.tipo]}{b.acima >= 2 && ` · ${times(b.acima)} o normal`}</span></span>
            <span className="shrink-0 text-right"><span className="block text-[14px] font-bold tabular-nums leading-tight">{full(b.views)}</span><span className="text-[12px] text-navy/70">views</span></span></>
          const cls = 'flex min-h-12 items-center gap-3 py-1.5'
          return <li key={b.id}>{b.link ? <a href={b.link} target="_blank" rel="noreferrer" className={cls}>{inner}</a> : <div className={cls}>{inner}</div>}</li>
        })}
      </ol>
    </section>
  )
}

export default function Planejamento() {
  const [q, setQ] = useSearchParams()
  const mes = /^\d{4}-\d{2}$/.test(q.get('mes') ?? '') ? q.get('mes') : null
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [form, setForm] = useState(null) // { piece, isNew }
  const [pick, setPick] = useState(null) // { semana, formato }: the window with the ideas
  const { state } = useLocation()
  const [placing, setPlacing] = useState(state?.ideia ?? null) // an idea chosen on the page Ideias, waiting for its slot
  const [sending, setSending] = useState(false)
  const [msg, setMsg] = useState(null) // { text, bad }
  const [turn, setTurn] = useState(0)
  const reload = useCallback(() => setTurn((n) => n + 1), [])
  useEffect(() => {
    let alive = true
    setError(false)
    api.adminPlanejamento(mes).then((d) => alive && setData(d), () => alive && setError(true))
    return () => { alive = false }
  }, [mes, turn])

  // 6.9.3.6 the page opens with the last copy; if the server is reading Notion again, look once more in a moment
  const asked = useRef(null)
  useEffect(() => {
    if (!data?.atualizando || asked.current === data.mes) return undefined
    const t = setTimeout(() => { asked.current = data.mes; reload() }, 3000)
    return () => clearTimeout(t)
  }, [data, reload])

  // ?semana=<monday> (a goal row in Precisa de você): go to that week once and mark it for a moment
  const semana = q.get('semana')
  const went = useRef(null)
  useEffect(() => {
    if (!semana || !data || went.current === semana || (mes && data.mes !== mes)) return undefined
    const el = [...document.querySelectorAll('[data-week]')].find((e) => e.dataset.week === semana)
    if (!el) return undefined
    went.current = semana
    el.scrollIntoView({ block: 'center' })
    el.classList.add('ring-2', 'ring-signal')
    setTimeout(() => el.classList.remove('ring-2', 'ring-signal'), 2500)
    return undefined
  }, [semana, data, mes])

  const brand = data?.brands.find((b) => b.key === q.get('marca')) ?? data?.brands[0]
  const plans = useMemo(() => Object.fromEntries((data?.brands ?? []).map((b) => [b.key, plan(data, b.key)])), [data])
  const go = (patch) => { setMsg(null); setQ((cur) => { const n = new URLSearchParams(cur); n.delete('semana'); for (const [k, v] of Object.entries(patch)) n.set(k, v); return n }, { replace: true }) }
  const memes = useMemes(brand?.key)
  const pesquisa = usePesquisa(brand?.key)
  const closeForm = useCallback(() => setForm(null), [])
  const closePick = useCallback(() => setPick(null), [])
  const placed = () => { setPlacing(null); if (state?.ideia) setQ((cur) => cur, { replace: true, state: null }) }
  const closeSend = useCallback(() => setSending(false), [])

  const shown = mes ?? data?.mes
  const stale = data && data.mes !== shown // the month is changing: keep the old one, faded
  const thisMonth = data?.today.slice(0, 7)
  const arrow = 'grid h-10 w-10 place-items-center rounded-full text-[22px] leading-none text-navy/70 disabled:opacity-30'
  const head = (
    <div className="flex flex-wrap items-center justify-between gap-x-2">
      <h1 className="text-[22px] font-extrabold leading-tight tracking-tight">Planejamento</h1>
      {shown && (
        <div className="-mx-2 flex items-center">
          <button type="button" aria-label="Mês anterior" disabled={!data || shown <= addMonth(thisMonth, -12)} onClick={() => go({ mes: addMonth(shown, -1) })} className={arrow}>‹</button>
          <span data-mes={shown} aria-live="polite" className="min-w-[112px] text-center text-[13px] font-bold">{monthName(shown)}</span>
          <button type="button" aria-label="Próximo mês" disabled={!data || shown >= addMonth(thisMonth, 12)} onClick={() => go({ mes: addMonth(shown, 1) })} className={arrow}>›</button>
        </div>
      )}
    </div>
  )
  const wrap = 'px-4 pb-8 pt-4 sm:px-6'
  if (error && (!data || stale)) return <div className={wrap}>{head}<div className="mt-4 rounded-xl bg-signal/10 px-4 py-3 text-[13px]">Não foi possível carregar agora. <button type="button" onClick={reload} className="font-semibold underline">Tentar de novo</button></div></div>
  if (!data) return <div className={wrap} aria-busy="true">{head}<div className="mt-4 h-64 animate-pulse rounded-2xl bg-navy/[0.05]" aria-label="Carregando" /></div>
  if (!brand) return <div className={wrap}>{head}<p className="mt-4 text-[13px] text-navy/70">Nenhuma marca ativa.</p></div>

  const cur = plans[brand.key]
  const drafts = data.pieces.filter((p) => p.brand === brand.key)
  const seen = drafts.filter((p) => p.cliente).length
  const ready = drafts.filter((p) => isReady(p, data.today))
  const clash = new Set(data.clash)
  const newPiece = ({ semana, formato }, idea, order) => { setPick(null); setForm({ isNew: true, order, piece: { id: newSendKey().slice(0, 16), brand: brand.key, semana, formato, ideia: '', dia: null, hora: null, link: null, nota: null, material: null, origem: null, ...idea } }) }
  const canPlace = placing && (placing.de !== 'cliente' || placing.brand === brand.key)
  const openNew = (semana, formato) => { setMsg(null); if (canPlace) { newPiece({ semana, formato }, pecaDaIdeia(placing)); placed() } else setPick({ semana, formato }) }
  const memeWeeks = cur.weeks.filter((w) => !w.over)
  const emptyMeme = memeWeeks.filter((w) => !w.slots.find((s) => s.formato === 'meme').items.length).map((w) => w.week)
  const putMeme = (i) => { setMsg(null); setForm({ isNew: true, piece: memePiece(i, brand.key, emptyMeme[0] ?? memeWeeks[0].week) }) }
  const putPauta = (p) => { setMsg(null); const w = memeWeeks.find((x) => !x.slots.find((s) => s.formato === p.formato).items.length) ?? memeWeeks[0]; setForm({ isNew: true, piece: pautaPiece(p, brand.key, w.week) }) }
  const putLink = (g) => { setMsg(null); const w = memeWeeks.find((x) => !x.slots.find((s) => s.formato === 'reel').items.length) ?? memeWeeks[0]; setForm({ isNew: true, piece: linkPiece(g, brand.key, w.week) }) }
  const again = () => api.adminPlanejamento(mes).then(setData)
  const filled = (n) => { setMsg({ text: `${n} ${n === 1 ? 'meme entrou' : 'memes entraram'} no plano, em rascunho. Falta escolher o dia.` }); reload(); memes.load() }
  const sent = (r) => {
    setSending(false)
    setMsg(r.falhas ? { bad: true, text: `${r.enviadas ? `${pieces(r.enviadas)} no Notion. ` : ''}${pieces(r.falhas)} não ${r.falhas === 1 ? 'foi' : 'foram'}. Toque em Mandar de novo: nada fica repetido.` }
      : { text: `${pieces(r.enviadas)} no Notion. O cliente já vê no painel.` })
    reload()
  }

  return (
    <div className={wrap}>
      {head}
      <div role="group" aria-label="Marca" className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
        {data.brands.map((b) => {
          const on = b.key === brand.key
          return (
            <button key={b.key} type="button" aria-pressed={on} data-marca={b.key} onClick={() => go({ marca: b.key })}
              className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border pl-2 pr-3 text-[13px] font-semibold ${on ? 'border-navy bg-navy text-paper' : 'border-navy/15 bg-white'}`}>
              <BrandLogo brand={b} size={22} />{b.name}<span className={`tabular-nums text-[12px] ${on ? 'text-paper/80' : 'text-navy/70'}`}>{plans[b.key].filled}/{plans[b.key].total}</span>
            </button>
          )
        })}
      </div>

      <div className={`transition-opacity ${stale ? 'pointer-events-none opacity-50' : ''}`}>
        <section aria-label="Resumo do mês" className={`${card} mt-3 flex flex-wrap items-center gap-x-4 gap-y-2.5 px-4 py-3`}>
          <div className="min-w-[150px] flex-1">
            <p data-n="faltam" className={`text-[16px] font-extrabold leading-tight ${cur.missing ? RED : ''}`}>{cur.missing ? `${cur.missing === 1 ? 'Falta' : 'Faltam'} ${pieces(cur.missing)}` : 'Mês completo ✓'}</p>
            <p className="text-[12px] leading-snug text-navy/70">{drafts.length ? `${drafts.length} em rascunho, ${seen ? `${seen} com o cliente` : 'só você vê'}` : 'Por semana: 1 Reel, 1 Meme, 1 Feed'}</p>
          </div>
          {drafts.length > 0 && (
            <button type="button" disabled={!ready.length} onClick={() => { setMsg(null); setSending(true) }} className={`${btn} w-full bg-navy text-paper sm:w-auto`}>
              {ready.length ? `Mandar ${ready.length} para o Notion` : 'Escolha o dia para mandar'}
            </button>
          )}
        </section>
        {msg && <p role={msg.bad ? 'alert' : 'status'} className={`mt-2 rounded-xl px-4 py-2.5 text-[13px] ${msg.bad ? 'bg-signal/10' : 'bg-[#17A673]/[0.14]'}`}>{msg.text}</p>}
        {data.datesOpen > 0 && (
          <Link to="/admin/calendario/datas" className="mt-2 flex min-h-11 items-center justify-between gap-2 rounded-xl border border-navy/10 bg-white px-4 text-[13px] font-semibold">
            <span>{data.datesOpen === 1 ? '1 data especial sem resposta' : `${data.datesOpen} datas especiais sem resposta`}</span><span aria-hidden="true" className="text-navy/50">›</span>
          </Link>
        )}
        {canPlace && (
          <div role="status" className="sticky top-[4.25rem] z-10 mt-2 flex items-center gap-2.5 rounded-xl bg-navy py-1.5 pl-2.5 pr-1 text-paper lg:top-2">
            <Capa origem={placing.origem} />
            <p className="min-w-0 flex-1 text-[13px] leading-snug"><b className="font-bold">Toque numa vaga</b><span className="block truncate text-paper/80">{pecaDaIdeia(placing).ideia}</span></p>
            <button type="button" onClick={placed} className="h-11 px-3 text-[13px] font-semibold">Cancelar</button>
          </div>
        )}
        <div className="mt-3 grid grid-cols-1 items-start gap-3 md:grid-cols-2 xl:grid-cols-3">
          {cur.weeks.map((w) => <Week key={w.week} w={w} data={data} brand={brand.key} clash={clash} onNew={openNew} onEdit={(piece) => { setMsg(null); setForm({ piece, isNew: false }) }} />)}
          <Best list={data.best.filter((b) => b.brand === brand.key)} />
        </div>
        <Automacoes key={`a-${brand.key}`} brand={brand} />
        <Enquete key={`e-${brand.key}`} data={data} brand={brand} reload={again} onMsg={(text) => setMsg({ text })} />
        <Guardados key={`g-${brand.key}`} data={data} brand={brand} canUse={memeWeeks.length > 0} onUse={putLink} reload={again} />
        <Perfis key={`f-${brand.key}`} data={data} brand={brand} reload={again} />
        <Pesquisa key={`p-${brand.key}`} pesquisa={pesquisa} brand={brand} canUse={memeWeeks.length > 0} onUse={putPauta} />
        <Memes key={brand.key} memes={memes} brand={brand} emptyWeeks={emptyMeme} canUse={memeWeeks.length > 0} onUse={putMeme} onFilled={filled} />
      </div>

      {pick && <EscolherIdeia brand={brand} formato={LABEL[pick.formato]} semana={weekName(pick.semana)} datas={datasDa(data, brand.key, pick.semana)} onPick={(idea, order) => newPiece(pick, idea, order)} onWrite={() => newPiece(pick)} onClose={closePick} />}
      {form && <PieceForm key={form.piece.id} start={form.piece} order={form.order} isNew={form.isNew} data={data} brand={brand} onClose={closeForm} onAsked={again}
        onSaved={() => { setForm(null); reload(); memes.load(); pesquisa.load() }} onDeleted={() => { setForm(null); setMsg({ text: 'Peça apagada.' }); reload(); memes.load(); pesquisa.load() }} />}
      {sending && <ConfirmSend brand={brand} ready={ready} waiting={drafts.length - ready.length} onClose={closeSend} onDone={sent} />}
    </div>
  )
}
