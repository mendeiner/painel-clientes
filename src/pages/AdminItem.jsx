// /admin/item/:id — everything about one post or recording on one page (Bruno 2026-12-23: "If I click anything, I cannot see the
// full page of the thing"). Opened from Hoje, Precisa de você, Quadro, Calendário and the search. Status changes ask first,
// like on the board; Pausar is one tap. Data: admin.php ?view=item.
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import Agendar from '../components/Agendar'
import BrandLogo from '../components/BrandLogo'
import EditarPost from '../components/EditarPost'
import GravacaoRelatorio from '../components/GravacaoRelatorio'
import PostDriveMedia from '../components/PostDriveMedia'
import PostThumb from '../components/PostThumb'
import Referencia, { temVideo } from '../components/Referencia'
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

/** The video the idea came from (chosen in Planejamento): its picture first, playing here on tap. */
function VideoReferencia({ r }) {
  const [open, setOpen] = useState(false)
  const [bad, setBad] = useState(false)
  return (
    <section aria-label="Referência" className={`${card} p-3`}>
      <h2 className={`${h2} mb-2`}>Referência</h2>
      {open ? <Referencia link={r.link} origem={r.origem} list={[]} autoplay move={null} /> : (<>
        <button type="button" aria-label="Ver a referência" onClick={() => setOpen(true)} className="relative mx-auto block aspect-[9/16] w-full max-w-[200px] overflow-hidden rounded-xl bg-navy">
          {r.capa && !bad && <img src={api.adminIdeiaCapaUrl(r.origem)} alt="" onError={() => setBad(true)} className="h-full w-full object-cover" />}
          <span aria-hidden="true" className="absolute left-1/2 top-1/2 grid h-14 w-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-paper/95"><svg width="22" height="22" viewBox="0 0 24 24" fill="#01224D"><path d="M8 5v14l11-7z" /></svg></span>
        </button>
        <a href={r.link} target="_blank" rel="noreferrer" className="mt-1 flex min-h-11 items-center justify-center text-[13px] font-semibold underline underline-offset-2">Abrir o original ↗</a>
      </>)}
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
    try { const r = await api.adminStatus(p.id, change.to); setP({ status: r.item.status, approved: r.item.approved }); setNote(r.message) } catch (e) { setNote(e.message) } finally { setBusy(false); setChange(null) }
  }
  const closeEdit = useCallback(() => setEdit(false), [])
  const paused = (r) => { setNote(r.message); if (r.item) setP({ paused: r.item.paused }) }
  const ref = p.referencia?.link ? p.referencia : null
  const refVideo = !p.driveUrl && ref && temVideo(ref.link)
  const format = p.platforms.includes('IG Story') ? 'story' : p.platforms.includes('IG Feed') && !p.platforms.includes('IG Reel') ? 'image' : 'video'
  return (
    <>
      <div className={`${card} mt-3 px-3 py-3`}>
        <Steps status={p.status} />
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMenu(true)} className={`${btn} border border-navy/20`}>Mudar status</button>
          <button type="button" onClick={() => setEdit(true)} className={`${btn} border border-navy/20`}>Editar</button>
          <PauseButton item={p} onDone={paused} wide />
          <a href={p.notionUrl} target="_blank" rel="noreferrer" className={`${btn} border border-navy/20`}>Notion ↗</a>
          {p.publishedUrl && <a href={p.publishedUrl} target="_blank" rel="noreferrer" className={`${btn} border border-navy/20`}>Ver no ar ↗</a>}
        </div>
      </div>
      {!['Publicado', 'Medido'].includes(p.status) && (
        <Agendar key={`${p.start}|${p.status}`} p={p} onDone={(r) => { setP(r.item); setNote(r.message) }} onStale={(text) => { reload(); setNote(text) }} />
      )}
      <div className={`mt-3 grid items-start gap-3 ${p.driveUrl || refVideo ? 'lg:grid-cols-[320px_minmax(0,1fr)]' : ''}`}>
        {p.driveUrl && (
          <section aria-label="Mídia" className={`${card} order-last p-3 lg:order-first`}>
            {p.drive?.kind === 'file' ? <div className="mx-auto max-w-[260px]"><PostDriveMedia key={p.driveUrl} media={p.drive} href={p.driveUrl} title={p.title} format={format} admin /></div>
              : <a href={p.driveUrl} target="_blank" rel="noreferrer" className={`${btn} w-full border border-navy/20`}>Abrir no Drive ↗</a>}
          </section>
        )}
        {refVideo && <VideoReferencia key={ref.origem} r={ref} />}
        <div className="flex min-w-0 flex-col gap-3">
          {(p.approval || p.comment) && (
            <section className={`${card} px-3 py-2.5`}>
              <h2 className={h2}>Resposta do cliente</h2>
              <p className="mt-1 text-[14px]"><b className="font-semibold">{p.approval ?? 'Comentário'}{p.respondidoPor && ` por ${p.respondidoPor}`}</b>{p.answeredAt && <span className="text-navy/70"> · {shortWhen(p.answeredAt)}</span>}</p>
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
          {ref && !refVideo && <a href={ref.link} target="_blank" rel="noreferrer" className={`${card} flex min-h-11 items-center px-3 text-[13px] font-semibold`}>Ver a referência ↗</a>}
          {!p.driveUrl && <p className="px-1 text-[13px] text-navy/70">Sem vídeo ainda. <button type="button" onClick={() => setEdit(true)} className="min-h-11 font-semibold underline underline-offset-2">Pôr o link do Drive</button></p>}
        </div>
      </div>
      <StatusMenu item={menu ? p : null} statuses={ADMIN_STATUSES} onPick={(item, to) => { setMenu(false); setChange({ item, to }) }} onClose={() => setMenu(false)} onPaused={paused} />
      <ConfirmStatus change={change} busy={busy} onYes={yes} onNo={() => setChange(null)} />
      {edit && <EditarPost p={p} onClose={closeEdit} onDone={(r) => { setEdit(false); setP(r.item); setNote(r.message) }} onStale={(text) => { setEdit(false); reload(); setNote(text) }} />}
    </>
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
            {data.kind === 'post' && (it.foto.thumb || it.foto.capa || it.foto.ref) ? <PostThumb item={it.foto} brand={data.brand} /> : <BrandLogo brand={data.brand} size={40} />}
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-[19px] font-extrabold leading-tight tracking-tight">{it.title}</h1>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[13px] text-navy/70">
                <span><Link to={`/admin/clientes/${data.brand.key}`} className="-my-3 inline-block py-3 font-semibold text-navy underline underline-offset-2">{data.brand.name}</Link> · {data.kind === 'post' ? it.platforms.join(', ') || 'Post' : 'Gravação'}{it.start ? ` · ${shortWhen(it.start)}` : ' · sem data'}</span>
                <StatusPill item={it} />
              </p>
            </div>
          </div>
          {note && <p role="status" className="mt-3 rounded-xl bg-navy px-3 py-2 text-[13px] font-semibold text-paper">{note}</p>}
          {data.kind === 'post' ? <Post p={it} setP={(v) => setData((d) => ({ ...d, item: { ...d.item, ...v } }))} setNote={setNote} reload={load} /> : <GravacaoRelatorio r={it} onChange={(v) => setData((d) => ({ ...d, item: { ...d.item, ...v } }))} />}
        </>
      )}
    </div>
  )
}
