// /admin/item/:id — everything about one post or recording on one page (Bruno 2026-12-23: "If I click anything, I cannot see the
// full page of the thing"). Opened from Hoje, Precisa de você, Quadro, Calendário and the search. Status changes ask first,
// like on the board; Pausar is one tap. Data: admin.php ?view=item.
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import { duration, mapsUrl } from '../lib/detail'
import { hhmm } from '../lib/dates'
import BrandLogo from '../components/BrandLogo'
import EditarPost from '../components/EditarPost'
import PostDriveMedia from '../components/PostDriveMedia'
import { card, StatusPill } from '../components/HojeExtras'
import { copyText } from './Detail'
import { ADMIN_STATUSES, ConfirmStatus, PauseButton, StatusMenu } from './AdminPages'

const btn = 'inline-flex h-10 items-center justify-center gap-1.5 rounded-xl px-3.5 text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.98]'
const h2 = 'text-[13px] font-bold'
const STEPS = [['Planejar', ['Ideia', 'Planejado']], ['Gravar', ['Gravação']], ['Editar', ['Em produção']], ['Aprovar', ['Para aprovar']], ['Agendar', ['Aprovado', 'Agendado']], ['No ar', ['Publicado', 'Medido']]]

/** Where the post is on its way. A stuck one (Atrasado, Bloqueado, Travou) or one with no status has no place here. */
function Steps({ status }) {
  const at = STEPS.findIndex(([, st]) => st.includes(status))
  if (at < 0) return null
  return (
    <ol className="mb-3 grid grid-cols-6 gap-1" aria-label="Etapas">
      {STEPS.map(([label], i) => (
        <li key={label} aria-current={i === at ? 'step' : undefined} className={`text-center text-[12px] leading-tight tracking-tight ${i === at ? 'font-extrabold' : 'font-medium text-navy/70'}`}>
          <span className={`mb-1 block h-1.5 rounded-full ${i <= at ? 'bg-navy' : 'bg-navy/10'}`} aria-hidden="true" />{label}
        </li>
      ))}
    </ol>
  )
}

function Caption({ p }) {
  const [done, setDone] = useState('')
  const text = [p.caption, p.hashtags].filter(Boolean).join('\n\n')
  if (!text) return <section className={`${card} px-3 py-2.5`}><h2 className={h2}>Legenda</h2><p className="mt-1 text-[13px] text-navy/70">Ainda sem legenda.</p></section>
  return (
    <section className={`${card} px-3 py-2.5`}>
      <div className="flex items-center justify-between"><h2 className={h2}>Legenda</h2>
        <button type="button" onClick={async () => setDone((await copyText(text)) ? 'Copiada ✓' : 'Não deu')} className="-my-1 h-10 rounded-lg px-2 text-[12px] font-semibold underline underline-offset-4">{done || 'Copiar'}</button>
      </div>
      <p className="mt-1 whitespace-pre-line break-words text-[14px] leading-relaxed">{text}</p>
    </section>
  )
}

function Post({ p, setP, setNote, reload }) {
  const [edit, setEdit] = useState(false)
  const [menu, setMenu] = useState(false)
  const [change, setChange] = useState(null)
  const [busy, setBusy] = useState(false)
  const yes = async () => {
    setBusy(true)
    try { const r = await api.adminStatus(p.id, change.to); setP({ status: r.item.status }); setNote(r.message) } catch (e) { setNote(e.message) } finally { setBusy(false); setChange(null) }
  }
  const closeEdit = useCallback(() => setEdit(false), [])
  const paused = (r) => { setNote(r.message); if (r.item) setP({ paused: r.item.paused }) }
  const format = p.platforms.includes('IG Story') ? 'story' : p.platforms.includes('IG Feed') && !p.platforms.includes('IG Reel') ? 'image' : 'video'
  return (
    <>
      <div className={`${card} mt-3 px-3 py-3`}>
        <Steps status={p.status} />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMenu(true)} className={`${btn} bg-navy text-paper`}>Mudar status</button>
          <button type="button" onClick={() => setEdit(true)} className={`${btn} border border-navy/20`}>Editar</button>
          <PauseButton item={p} onDone={paused} wide />
          <a href={p.notionUrl} target="_blank" rel="noreferrer" className={`${btn} border border-navy/20`}>Notion ↗</a>
          {p.publishedUrl && <a href={p.publishedUrl} target="_blank" rel="noreferrer" className={`${btn} border border-navy/20`}>Ver no ar ↗</a>}
        </div>
      </div>
      <div className={`mt-3 grid items-start gap-3 ${p.driveUrl ? 'lg:grid-cols-[320px_minmax(0,1fr)]' : ''}`}>
        {p.driveUrl && (
          <section aria-label="Mídia" className={`${card} order-last p-3 lg:order-first`}>
            {p.drive?.kind === 'file' ? <div className="mx-auto max-w-[260px]"><PostDriveMedia key={p.driveUrl} media={p.drive} href={p.driveUrl} title={p.title} format={format} admin /></div>
              : <a href={p.driveUrl} target="_blank" rel="noreferrer" className={`${btn} w-full border border-navy/20`}>Abrir no Drive ↗</a>}
          </section>
        )}
        <div className="flex min-w-0 flex-col gap-3">
          {(p.approval || p.comment) && (
            <section className={`${card} px-3 py-2.5`}>
              <h2 className={h2}>Resposta do cliente</h2>
              <p className="mt-1 text-[14px]"><b className="font-semibold">{p.approval ?? 'Comentário'}</b>{p.answeredAt && <span className="text-navy/70"> · {shortWhen(p.answeredAt)}</span>}</p>
              {p.comment && <p className="mt-1.5 whitespace-pre-line break-words rounded-lg bg-navy/[0.04] px-3 py-2 text-[14px]">{p.comment}</p>}
            </section>
          )}
          <Caption p={p} />
          {p.recording && (
            <Link to={`/admin/item/${p.recording.id}`} className={`${card} flex min-h-11 items-center gap-2 px-3 py-2 text-[14px] font-semibold`}>
              <span className="min-w-0 flex-1 truncate"><span className="font-medium text-navy/70">Gravado em </span>{p.recording.title}</span>
              {p.recording.start && <span className="shrink-0 text-[12px] font-medium text-navy/70">{shortWhen(p.recording.start)}</span>}
            </Link>
          )}
          {!p.driveUrl && <p className="px-1 text-[13px] text-navy/70">Sem vídeo ainda. <button type="button" onClick={() => setEdit(true)} className="min-h-11 font-semibold underline underline-offset-2">Pôr o link do Drive</button></p>}
        </div>
      </div>
      <StatusMenu item={menu ? p : null} statuses={ADMIN_STATUSES} onPick={(item, to) => { setMenu(false); setChange({ item, to }) }} onClose={() => setMenu(false)} onPaused={paused} />
      <ConfirmStatus change={change} busy={busy} onYes={yes} onNo={() => setChange(null)} />
      {edit && <EditarPost p={p} onClose={closeEdit} onDone={(r) => { setEdit(false); setP(r.item); setNote(r.message) }} onStale={(text) => { setEdit(false); reload(); setNote(text) }} />}
    </>
  )
}

function Recording({ r }) {
  const minutes = r.start?.length > 10 && r.end?.length > 10 ? Math.round((Date.parse(r.end) - Date.parse(r.start)) / 60000) : 0
  return (
    <div className="mt-3 flex max-w-2xl flex-col gap-3">
      <section className={`${card} px-3 py-2.5 text-[14px]`}>
        <p><b className="font-semibold">{r.start ? shortWhen(r.start) : 'Sem data'}</b>{minutes > 0 && ` – ${hhmm(r.end)} · ${duration(minutes)}`}</p>
        {r.address && <p className="mt-1 break-words">{r.address} <a href={mapsUrl(r.address)} target="_blank" rel="noreferrer" className="whitespace-nowrap font-semibold underline underline-offset-4">Mapa ↗</a></p>}
        <a href={r.notionUrl} target="_blank" rel="noreferrer" className={`${btn} mt-2.5 border border-navy/20`}>Notion ↗</a>
      </section>
      {r.checklist.length > 0 && (
        <section className={`${card} px-3 py-2.5`}><h2 className={h2}>Para o dia</h2>
          <ul className="mt-1 list-disc pl-5 text-[14px] leading-relaxed">{r.checklist.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </section>
      )}
      {r.posts.length > 0 && (
        <section className={`${card} px-3 py-2`}><h2 className={h2}>Posts desta gravação · {r.posts.length}</h2>
          <ul className="mt-1">{r.posts.map((p) => (
            <li key={p.id} className="border-t border-navy/[0.07] first:border-0">
              <Link to={`/admin/item/${p.id}`} className="flex min-h-10 items-center gap-2 py-1">
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{p.title}</span>
                {p.start && <span className="shrink-0 text-[12px] text-navy/70">{shortWhen(p.start.slice(0, 10))}</span>}<StatusPill item={p} />
              </Link>
            </li>
          ))}</ul>
        </section>
      )}
    </div>
  )
}

export default function AdminItem() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [note, setNote] = useState('')
  const load = useCallback(() => { setError(null); return api.adminItem(id).then(setData, setError) }, [id])
  useEffect(() => { setData(null); setNote(''); window.scrollTo(0, 0); load() }, [load])
  const back = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate('/admin'))
  const it = data?.item
  return (
    <div className="max-w-[960px] px-4 pt-2 sm:px-6 lg:pt-5">
      <button type="button" onClick={back} className="-ml-1 inline-flex h-10 items-center gap-1 pr-3 text-[13px] font-semibold text-navy/70"><span aria-hidden="true" className="text-[18px] leading-none">‹</span> Voltar</button>
      {error && (
        <>
          <h1 className="text-[20px] font-extrabold">{error.status === 404 ? 'Não encontrado' : 'Não deu para abrir'}</h1>
          <p className="mt-1 text-[14px] text-navy/70">{error.status === 404 ? 'Este item não existe mais no Notion ou não é de um cliente ativo.' : error.message}</p>
          {error.status !== 404 && <button type="button" onClick={load} className={`${btn} mt-3 border border-navy/20`}>Tentar de novo</button>}
        </>
      )}
      {!data && !error && <div aria-label="Carregando" className="h-64 animate-pulse rounded-2xl bg-navy/[0.05]" />}
      {it && (
        <>
          <div className="flex items-start gap-3">
            <BrandLogo brand={data.brand} size={40} />
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-[19px] font-extrabold leading-tight tracking-tight">{it.title}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-navy/70">
                <span>{data.brand.name} · {data.kind === 'post' ? it.platforms.join(', ') || 'Post' : 'Gravação'}{it.start ? ` · ${shortWhen(it.start)}` : ' · sem data'}</span>
                <StatusPill item={it} />
              </p>
            </div>
          </div>
          {note && <p role="status" className="mt-3 rounded-xl bg-navy px-3 py-2 text-[13px] font-semibold text-paper">{note}</p>}
          {data.kind === 'post' ? <Post p={it} setP={(v) => setData((d) => ({ ...d, item: { ...d.item, ...v } }))} setNote={setNote} reload={load} /> : <Recording r={it} />}
        </>
      )}
    </div>
  )
}
