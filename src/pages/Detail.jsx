// Post and recording detail (step 1.6). Actions: talking to Bruno on WhatsApp; on posts "Para aprovar",
// Aprovar / Pedir ajuste (step 2.2, POST approve.php), then "Desfazer" for 1 minute (4.1); on recordings that haven't started, "Pedir remarcação"
// (step 2.4, POST reschedule.php: the date only changes when Bruno confirms).
//   Post:      when, platforms, status (long label), brand, stories count, caption + hashtags (copy), Drive / published links,
//              the recording it comes from.
//   Recording: when, duration, address + Google Maps, checklist, the posts it feeds.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useOutletContext, useParams } from 'react-router'
import { api, viewingAs } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useBrands } from '../lib/brands'
import { answerText, commentLeft, duration, mapsUrl, postWhen, recordingWhen, whatsappText } from '../lib/detail'
import { useSession } from '../lib/session'
import { PLATFORM, POST_STATUS, RECORDING_STATUS } from '../lib/labels'
import { waLink } from '../lib/whatsapp'
import { canReschedule } from '../lib/requests'
import { undoLeft } from '../lib/avisos'
import ItemRow from '../components/ItemRow'
import BrandLogo from '../components/BrandLogo'
import PostDriveMedia from '../components/PostDriveMedia'
import RequestForm from '../components/RequestForm'

// ── building blocks ─────────────────────────────────────────────────────────
export function Back() {
  const navigate = useNavigate()
  // Came from inside the app → go back (keeps the week/month and scroll). Opened directly → the week.
  const canGoBack = (window.history.state?.idx ?? 0) > 0
  return (
    <div className="px-4 pt-4">
      <button type="button" onClick={() => (canGoBack ? navigate(-1) : navigate('/semana'))}
        className="flex items-center gap-1 text-[12px] font-semibold text-navy/70 py-1">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
        Voltar
      </button>
    </div>
  )
}

function Head({ kicker, title, chip, brand }) {
  return (
    <div className="px-4 pt-3 pb-4">
      <p className="text-[12px] font-semibold text-navy/70 flex items-center gap-1.5 flex-wrap">
        {brand && <><BrandLogo brand={brand} size={24} /><span className="text-navy/70">{brand.name}</span><span>·</span></>}
        {kicker}
      </p>
      <h1 className="font-body font-extrabold text-[20px] leading-[1.1] tracking-tight mt-1.5">{title}</h1>
      {chip && <div className="mt-3">{chip}</div>}
    </div>
  )
}

const Chip = ({ cls, children }) => (
  <span className={`inline-block rounded-full px-3 py-1.5 text-[12px] font-semibold ${cls}`}>{children}</span>
)

function Section({ title, children, action }) {
  return (
    <section className="px-4 pt-3.5">
      <div className="flex items-baseline justify-between pb-2">
        <h2 className="text-[12px] font-semibold text-navy/70">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function Fact({ icon, children }) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-navy/10 last:border-b-0">
      <span className="text-navy/70 pt-0.5 shrink-0" aria-hidden="true">{icon}</span>
      <div className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{children}</div>
    </div>
  )
}

const ico = (d) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{d}</svg>
)
const ICON = {
  when: ico(<><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" /></>),
  time: ico(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  place: ico(<><path d="M12 21s-7-6.2-7-11a7 7 0 1 1 14 0c0 4.8-7 11-7 11Z" /><circle cx="12" cy="10" r="2.5" /></>),
  stories: ico(<><rect x="7" y="2" width="10" height="20" rx="2" /><path d="M11 18h2" /></>),
}

function LinkButton({ href, children, solid }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer"
      className={`flex-1 inline-flex items-center justify-center gap-2 rounded-xl h-11 px-4 text-[13px] font-semibold active:scale-[0.98] transition ${
        solid ? 'bg-navy text-paper' : 'border border-navy/20 text-navy'}`}>
      {children}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" /></svg>
    </a>
  )
}

function WhatsApp({ item }) {
  return (
    <div className="px-4 pt-4 pb-4">
      <a href={waLink(whatsappText(item))} target="_blank" rel="noopener noreferrer"
        className="flex items-center justify-center gap-2.5 rounded-xl h-11 px-4 whitespace-nowrap bg-signal text-paper text-[13px] font-semibold active:scale-[0.98] transition">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3Z" />
        </svg>
        Falar sobre {item.kind === 'post' ? 'este post' : 'esta gravação'}
      </a>
      <p className="text-center text-[12px] text-navy/70 mt-2">Abre o WhatsApp do Bruno com a mensagem começada.</p>
    </div>
  )
}

/** Copies text; works on iPhone/Android over https and on localhost. Falls back to a hidden textarea. */
export async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true } catch { /* fall back */ }
  const ta = document.createElement('textarea')
  ta.value = text
  ta.setAttribute('readonly', '')
  ta.style.position = 'fixed'
  ta.style.opacity = '0'
  document.body.appendChild(ta)
  ta.select()
  let ok = false
  try { ok = document.execCommand('copy') } catch { ok = false }
  ta.remove()
  return ok
}

function Caption({ caption, hashtags }) {
  const [copied, setCopied] = useState(null) // null | 'ok' | 'erro'
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const text = [caption, hashtags].filter(Boolean).join('\n\n')
  const copy = async () => {
    setCopied((await copyText(text)) ? 'ok' : 'erro')
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setCopied(null), 2200)
  }
  return (
    <Section title="Legenda" action={
      <button type="button" onClick={copy} aria-live="polite"
        className={`text-[12px] font-semibold py-1 ${copied === 'erro' ? 'text-signal' : 'text-navy'}`}>
        {copied === 'ok' ? 'Copiado ✓' : copied === 'erro' ? 'Não deu: segure o texto' : 'Copiar'}
      </button>
    }>
      <div className="rounded-2xl border border-navy/10 bg-paper px-3.5 py-3 select-text">
        {caption && <p className="text-[15px] leading-relaxed whitespace-pre-line">{caption}</p>}
        {hashtags && <p className={`text-[14px] leading-relaxed text-navy/70 break-words ${caption ? 'mt-3' : ''}`}>{hashtags}</p>}
      </div>
    </Section>
  )
}

function StoriesFact({ stories }) {
  const { total, posted } = stories
  return (
    <Fact icon={ICON.stories}>
      {total} {total === 1 ? 'story' : 'stories'} no dia
      <span className="block text-[13px] font-normal text-navy/70 mt-0.5">
        {posted >= total ? (total === 1 ? 'Postado ✓' : 'Todos postados ✓') : `${posted} de ${total} ${total === 1 ? 'postado' : 'postados'}`}
      </span>
    </Fact>
  )
}

// 6.9.5.4 where the post is, with the same names as the board on Andamento
const STAGES = [['Gravar', ['gravacao']], ['Edição', ['em_producao', 'ajuste_pedido']], ['Aprovar', ['para_aprovar']], ['Pronto', ['aprovado', 'agendado']], ['No ar', ['publicado']]]
function StageBar({ status }) {
  const at = STAGES.findIndex(([, codes]) => codes.includes(status))
  if (at < 0) return null
  return (
    <ol className="mx-4 mb-3.5 grid grid-cols-5 gap-1" aria-label="Etapas do post">
      {STAGES.map(([label], i) => (
        <li key={label} aria-current={i === at ? 'step' : undefined} className={`border-t-4 pt-1 text-center text-[12px] leading-tight tracking-tight ${i < at ? 'border-[#17A673] text-navy/70' : i === at ? 'border-navy font-bold' : 'border-navy/15 text-navy/70'}`}>{label}</li>
      ))}
    </ol>
  )
}

// ── approval (step 2.2) ─────────────────────────────────────────────────────
/** Only on posts "Para aprovar": Aprovar (comment optional) / Pedir ajuste (comment required). */
function ApprovalBox({ p, onAnswered }) {
  const { lost } = useSession()
  const [mode, setMode] = useState(null) // null | 'aprovar' | 'ajuste'
  const [comment, setComment] = useState('')
  const [blocked, setBlocked] = useState(false) // 6.4 "Não pode ser publicado assim"
  const [sending, setSending] = useState(false)
  const [error, setError] = useState(null)
  const area = useRef(null)
  useEffect(() => { if (mode) area.current?.focus() }, [mode])

  const left = commentLeft(comment)
  const needsText = mode === 'ajuste' && comment.trim() === ''
  const send = async () => {
    if (needsText) { setError('Escreva o que precisa mudar.'); return }
    if (left < 0) { setError('O comentário passou do limite.'); return }
    setSending(true)
    setError(null)
    try {
      const res = await api.approve(p.id, mode, comment.trim() || undefined, mode === 'ajuste' && blocked)
      onAnswered(res)
    } catch (e) {
      lost(e)
      setError(e.code === 'limite_acoes' ? 'Muitas ações em pouco tempo. Tente de novo daqui a pouco.' : e.message)
      setSending(false)
    }
  }

  if (!mode) {
    return (
      <section className="mx-4 mt-3 rounded-2xl bg-signal/[0.07] border border-signal/25 px-3.5 py-3">
        <h2 className="text-[12px] font-semibold text-signal">Sua aprovação</h2>
        <p className="text-[15px] leading-snug mt-1.5">O Bruno está esperando sua resposta para seguir com este post.</p>
        <div className="flex gap-2.5 mt-4">
          <button type="button" onClick={() => setMode('aprovar')}
            className="flex-1 rounded-xl h-11 bg-signal text-paper text-[13px] font-semibold active:scale-[0.98] transition">
            Aprovar
          </button>
          <button type="button" onClick={() => setMode('ajuste')}
            className="flex-1 rounded-xl h-11 border border-navy/25 text-navy text-[13px] font-semibold active:scale-[0.98] transition">
            Pedir ajuste
          </button>
        </div>
      </section>
    )
  }
  const ajuste = mode === 'ajuste'
  return (
    <section className="mx-4 mt-3 rounded-2xl bg-signal/[0.07] border border-signal/25 px-3.5 py-3">
      <h2 className="text-[12px] font-semibold text-signal">{ajuste ? 'Pedir ajuste' : 'Aprovar este post'}</h2>
      <label htmlFor="approval-comment" className="block text-[15px] leading-snug mt-1.5">
        {ajuste ? 'O que precisa mudar?' : 'Quer deixar um recado? (opcional)'}
      </label>
      <textarea id="approval-comment" ref={area} value={comment} rows={4} disabled={sending}
        onChange={(e) => { setComment(e.target.value); setError(null) }}
        placeholder={ajuste ? 'Ex.: trocar a música do começo' : 'Ex.: ficou ótimo!'}
        aria-invalid={Boolean(error)} aria-describedby="approval-help"
        className={`mt-2.5 w-full rounded-xl bg-paper border px-3.5 py-3 text-[16px] leading-snug outline-none focus:border-navy/50 ${
          error ? 'border-signal' : 'border-navy/20'}`} />
      <p id="approval-help" aria-live="polite" className={`text-[12px] mt-1 flex justify-between gap-3 ${error ? 'text-signal' : 'text-navy/70'}`}>
        <span>{error || (ajuste ? 'O Bruno recebe seu pedido e manda uma nova versão.' : '')}</span>
        {left < 100 && <span className={`shrink-0 tabular-nums ${left < 0 ? 'text-signal' : ''}`}>{left}</span>}
      </p>
      {ajuste && (
        <label className="mt-3 flex items-start gap-3 rounded-xl bg-paper border border-navy/15 px-3.5 py-3 cursor-pointer">
          <input type="checkbox" checked={blocked} disabled={sending} onChange={(e) => setBlocked(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[#FE214D]" />
          <span className="text-[14px] leading-snug">
            <span className="block font-semibold">Não pode ser publicado assim</span>
            <span className="block text-[12.5px] text-navy/70 mt-0.5">Marque se este post não pode sair na data de jeito nenhum. O Bruno é avisado na hora.</span>
          </span>
        </label>
      )}
      {/* side by side; on a narrow phone one under the other, never a label on 2 lines (2.4 review) */}
      <div className="flex flex-wrap gap-2.5 mt-3">
        <button type="button" onClick={send} disabled={sending}
          className="flex-[1_0_auto] whitespace-nowrap px-4 rounded-xl h-11 bg-signal text-paper text-[13px] font-semibold active:scale-[0.98] transition disabled:opacity-60">
          {sending ? 'Enviando…' : ajuste ? 'Enviar pedido' : 'Confirmar aprovação'}
        </button>
        <button type="button" onClick={() => { setMode(null); setComment(''); setBlocked(false); setError(null) }} disabled={sending}
          className="flex-[1_0_auto] whitespace-nowrap rounded-xl h-11 px-4 border border-navy/20 text-navy text-[13px] font-semibold disabled:opacity-60">
          Cancelar
        </button>
      </div>
    </section>
  )
}

/** 4.1: "Desfazer · 42 s" while the answer is less than a minute old (seconds counted on this phone). */
function UndoButton({ undo }) {
  if (!undo || undo.left <= 0) return undo?.error ? <p className="text-[13px] font-semibold text-signal mt-2.5">{undo.error}</p> : null
  return (
    <div className="mt-3">
      <button type="button" onClick={undo.run} disabled={undo.busy}
        className="w-full rounded-xl h-11 border border-navy/25 text-navy text-[13px] font-semibold active:scale-[0.98] transition disabled:opacity-60">
        {undo.busy ? 'Desfazendo…' : <>Desfazer <span className="tabular-nums text-navy/70">· {undo.left} s</span></>}
      </button>
      {undo.error && <p className="text-[13px] font-semibold text-signal mt-2">{undo.error}</p>}
    </div>
  )
}

/** The client's answer, once given (aprovado / ajuste_pedido). */
function AnswerBox({ p, notice, undo }) {
  const { session } = useSession()
  const ajuste = p.status === 'ajuste_pedido'
  return (
    <section className="mx-4 mt-3 rounded-2xl border border-navy/10 bg-paper px-3.5 py-3" aria-live="polite">
      {notice && <p className="text-[15px] font-semibold leading-snug pb-3 mb-3 border-b border-navy/10">{notice}</p>}
      <h2 className="text-[12px] font-semibold text-navy/70">{p.answer?.por ? 'Resposta' : 'Sua resposta'}</h2>
      <p className="text-[15px] font-semibold leading-snug mt-1.5">{answerText(p.status, p.answer, session?.pessoa?.id)}</p>
      {p.answer?.comment && (
        <p className="mt-2.5 rounded-xl bg-navy/[0.04] px-3.5 py-3 text-[15px] leading-relaxed whitespace-pre-line">{p.answer.comment}</p>
      )}
      <p className="text-[13px] text-navy/70 mt-2.5 leading-snug">
        {ajuste ? 'O Bruno vai ajustar e te mandar uma nova versão para aprovar.' : 'Obrigado! O Bruno segue com a publicação.'}
      </p>
      <UndoButton undo={undo} />
    </section>
  )
}

// ── recording requests (step 2.4) ───────────────────────────────────────────
/** A recording that hasn't started: "Precisa mudar a data?" → reason + 1–3 dates. Neutral colors: nothing is late. */
function RescheduleBox({ r, onSent }) {
  const [open, setOpen] = useState(false)
  if (!open) {
    return (
      <section className="mx-4 mt-3 rounded-2xl border border-navy/10 bg-paper px-3.5 py-3">
        <h2 className="text-[12px] font-semibold text-navy/70">Precisa mudar a data?</h2>
        <p className="text-[15px] leading-snug mt-1.5">Mande outras datas para o Bruno. A data marcada continua valendo até ele confirmar a nova.</p>
        <button type="button" onClick={() => setOpen(true)}
          className="mt-4 w-full rounded-xl h-11 border border-navy/25 text-navy text-[13px] font-semibold active:scale-[0.98] transition">
          Pedir remarcação
        </button>
      </section>
    )
  }
  return (
    <RequestForm id="remarcar" title="Pedir remarcação" autoFocus
      textLabel="Por que precisa mudar?" placeholder="Ex.: vou viajar nesse dia" emptyText="Conte o motivo para o Bruno."
      datesLabel="Que datas funcionam para você?" datesHelp="Até 3 opções. O Bruno escolhe uma e confirma com você."
      submitLabel="Enviar pedido" send={(reason, options) => api.reschedule(r.id, reason, options)}
      onSent={onSent} onCancel={() => setOpen(false)} />
  )
}

/** Status "Pedido de remarcação": waiting for Bruno. The date shown above still holds. */
function PendingBox({ notice }) {
  return (
    <section className="mx-4 mt-3 rounded-2xl border border-dashed border-navy/30 bg-paper px-3.5 py-3" aria-live="polite">
      {notice && <p className="text-[15px] font-semibold leading-snug pb-3 mb-3 border-b border-navy/10">{notice}</p>}
      <h2 className="text-[12px] font-semibold text-navy/70">Aguardando confirmação</h2>
      <p className="text-[15px] leading-snug mt-1.5">
        Você pediu para remarcar. O Bruno vai ver as datas que você mandou e confirmar a nova. Até lá, continua valendo a data acima.
      </p>
    </section>
  )
}

// ── pages ───────────────────────────────────────────────────────────────────
function PostDetail({ p: initial, brand }) {
  const { reloadAvisos } = useOutletContext() ?? {}
  const { lost, session } = useSession()
  const [p, setP] = useState(initial)
  const [notice, setNotice] = useState(null)
  // 4.1 undo: when the answer was given (phone clock). Opened again within the minute → the server's "Respondido em".
  const [answeredMs, setAnsweredMs] = useState(() => (initial.answer?.at ? Date.parse(initial.answer.at) : null))
  const [now, setNow] = useState(() => Date.now())
  const [undoState, setUndoState] = useState({ busy: false, error: null })
  useEffect(() => {
    setP(initial); setNotice(null); setUndoState({ busy: false, error: null })
    setAnsweredMs(initial.answer?.at ? Date.parse(initial.answer.at) : null)
  }, [initial])
  const left = undoLeft(answeredMs, now)
  useEffect(() => {
    if (left <= 0) return undefined
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [left > 0]) // eslint-disable-line react-hooks/exhaustive-deps
  const fresh = async (res) => {
    // Fresh copy (the server put the answer into its cache), so the answer and its time show at once.
    try { setP((await api.item(p.id)).item) } catch { if (res.item) setP((cur) => ({ ...cur, ...res.item, answer: null })) }
    reloadAvisos?.()
  }
  const answered = async (res) => {
    setNotice(res.message)
    setAnsweredMs(Date.now())
    setNow(Date.now())
    setUndoState({ busy: false, error: null })
    await fresh(res)
  }
  const undo = async () => {
    setUndoState({ busy: true, error: null })
    try {
      const res = await api.approve(p.id, 'desfazer')
      if (res.result === 'ok') {
        setAnsweredMs(null)
        setNotice(null)
        setUndoState({ busy: false, error: null, done: res.message })
        await fresh(res)
      } else {
        setAnsweredMs(null)
        setUndoState({ busy: false, error: res.message })
      }
    } catch (e) {
      lost(e)
      setUndoState({ busy: false, error: e.code === 'limite_acoes' ? 'Muitas ações em pouco tempo. Tente de novo daqui a pouco.' : e.message })
    }
  }
  const st = POST_STATUS[p.status]
  const other = p.answer?.por && p.answer.por.id !== session?.pessoa?.id ? p.answer.por.nome.split(' ')[0] : null // someone else of the same account answered
  const kicker = p.platforms.map((x) => PLATFORM[x]).join(' · ') || 'Post'
  const driveFile = p.driveUrl && p.drive?.kind === 'file' ? p.drive : null
  const driveFolder = p.drive?.kind === 'folder'
  const adminView = Boolean(viewingAs())
  const reel = p.platforms.includes('ig_reel')
  const format = p.platforms.includes('ig_story') ? 'story'
    : p.platforms.includes('ig_feed') && !reel ? 'image' : 'video'
  const exportFolder = format === 'story' ? `Stories/${p.start.slice(0, 10)}/`
    : `${reel ? 'Reels/R' : 'Posts/P'}${p.id.slice(-8).toUpperCase()}/`
  return (
    <>
      <Head kicker={kicker} title={p.title} brand={brand} chip={st && <Chip cls={st.cls}>{other ? (p.status === 'aprovado' ? `Aprovado por ${other} ✓` : `${other} pediu ajuste`) : st.long || st.label}</Chip>} />
      {!p.stories && <StageBar status={p.status} />}
      <div className="mx-4 rounded-2xl border border-navy/10 bg-paper px-4 py-1">
        <Fact icon={ICON.when}>{postWhen(p)}</Fact>
        {p.stories && <StoriesFact stories={p.stories} />}
      </div>
      {adminView && <p className="mx-4 mt-3 text-[13px] text-navy/75">
        Pasta de exportação <code className="font-semibold">{exportFolder}</code>
      </p>}
      {driveFile && (
        <Section title="Mídia">
          <PostDriveMedia key={p.driveUrl} media={driveFile} href={p.driveUrl} title={p.title} format={format} admin={adminView} />
        </Section>
      )}
      {driveFolder && adminView && (
        <p className="mx-4 mt-4 rounded-xl bg-navy/[0.04] px-4 py-3 text-[13px] text-navy/75">
          O Link Drive aponta para uma pasta. Cole o link do arquivo para mostrar a prévia aqui.
        </p>
      )}
      {p.status === 'para_aprovar' && !notice && undoState.done && (
        <p className="mx-4 mt-3 rounded-2xl border border-navy/10 bg-paper px-4 py-3.5 text-[15px] font-semibold leading-snug" aria-live="polite">{undoState.done}</p>
      )}
      {p.status === 'para_aprovar' && !notice && <ApprovalBox p={p} onAnswered={answered} />}
      {(p.status === 'aprovado' || p.status === 'ajuste_pedido') && (
        <AnswerBox p={p} notice={notice} undo={{ left, run: undo, busy: undoState.busy, error: undoState.error }} />
      )}
      {notice && p.status !== 'aprovado' && p.status !== 'ajuste_pedido' && (
        <p className="mx-4 mt-3 rounded-2xl border border-navy/10 bg-paper px-4 py-4 text-[15px] font-semibold leading-snug" aria-live="polite">{notice}</p>
      )}
      {(p.caption || p.hashtags) && <Caption caption={p.caption} hashtags={p.hashtags} />}
      {((p.driveUrl && !driveFile) || p.publishedUrl) && (
        <div className="px-4 pt-5 flex gap-2.5">
          {p.driveUrl && !driveFile && (
            <LinkButton href={p.driveUrl} solid={!p.publishedUrl}>{driveFolder ? 'Abrir pasta no Drive' : 'Ver vídeo'}</LinkButton>
          )}
          {p.publishedUrl && <LinkButton href={p.publishedUrl} solid>Ver post</LinkButton>}
        </div>
      )}
      {p.recording && (
        <Section title="Gravado em">
          <div className="rounded-2xl border border-navy/10 bg-paper px-3"><ItemRow item={p.recording} day={p.recording.start.slice(0, 10)} /></div>
        </Section>
      )}
      <WhatsApp item={p} />
    </>
  )
}

function RecordingDetail({ r: initial, brand, brandOf }) {
  const [r, setR] = useState(initial)
  const [notice, setNotice] = useState(null)
  useEffect(() => { setR(initial); setNotice(null) }, [initial])
  const sent = async (res) => {
    setNotice(res.message)
    // Fresh copy (the server put the new status into its cache); if that fails, the answer's own copy.
    try { setR((await api.item(r.id)).item) } catch { if (res.item) setR((cur) => ({ ...cur, ...res.item })) }
  }
  const st = RECORDING_STATUS[r.status]
  return (
    <>
      <Head kicker="Gravação" title={r.title} brand={brand} chip={st && <Chip cls={st.cls}>{st.label}</Chip>} />
      <div className="mx-4 rounded-2xl border border-navy/10 bg-paper px-4 py-1">
        <Fact icon={ICON.when}>{recordingWhen(r)}</Fact>
        {r.durationMinutes && <Fact icon={ICON.time}>{duration(r.durationMinutes)} de gravação</Fact>}
        {r.address && (
          <Fact icon={ICON.place}>
            {r.address}
            <a href={mapsUrl(r.address)} target="_blank" rel="noopener noreferrer"
              className="block mt-1 text-[12px] font-semibold text-signal">Abrir no Google Maps →</a>
          </Fact>
        )}
      </div>
      {r.status === 'pedido_remarcacao' && <PendingBox notice={notice} />}
      {r.status !== 'pedido_remarcacao' && notice && (
        <p className="mx-4 mt-3 rounded-2xl border border-navy/10 bg-paper px-4 py-4 text-[15px] font-semibold leading-snug" aria-live="polite">{notice}</p>
      )}
      {!notice && canReschedule(r) && <RescheduleBox key={r.id} r={r} onSent={sent} />}
      {r.checklist.length > 0 && (
        <Section title="Para o dia">
          <ul className="rounded-2xl border border-navy/10 bg-paper px-4 py-1">
            {r.checklist.map((c, i) => (
              <li key={i} className="flex items-start gap-3 py-2.5 border-b border-navy/10 last:border-b-0">
                <span className="mt-0.5 h-[18px] w-[18px] shrink-0 rounded-[5px] border-2 border-navy/30" aria-hidden="true" />
                <span className="text-[15px] leading-snug">{c}</span>
              </li>
            ))}
          </ul>
        </Section>
      )}
      {r.posts.length > 0 && (
        <Section title={r.posts.length === 1 ? 'Vira este post' : `Vira ${r.posts.length} posts`}>
          <div className="divide-y divide-navy/[0.07] rounded-2xl border border-navy/10 bg-paper px-3">
            {r.posts.map((p) => <ItemRow key={p.id} item={p} day={p.start.slice(0, 10)} brand={brandOf(p)} />)}
          </div>
        </Section>
      )}
      <WhatsApp item={r} />
    </>
  )
}

export default function Detail() {
  const { id } = useParams()
  const { data, error, loading } = useApi(() => api.item(id), [id])
  const b = useBrands()
  const brandOf = (it) => (b.multi ? b.byKey[it.brand] || null : null)

  if (error) {
    const missing = error.code === 'nao_encontrado' || error.code === 'parametro_invalido'
    return (
      <>
        <Back />
        <div className="px-4 pt-6">
          <h1 className="font-extrabold text-[24px] tracking-tight">{missing ? 'Não encontrado' : 'Não deu para abrir'}</h1>
          <p className="text-[15px] text-navy/70 mt-2 leading-relaxed">
            {missing ? 'Este item não existe mais ou o link está errado. Ele pode ter sido apagado ou mudado de data.' : error.message}
          </p>
          <Link to="/semana" className="inline-block mt-5 text-[12px] font-semibold text-signal">Ir para o início</Link>
        </div>
      </>
    )
  }
  if (loading || !data) {
    return (
      <>
        <Back />
        <div className="px-4 pt-4 animate-pulse" aria-label="Carregando">
          <div className="h-3 w-24 rounded bg-navy/10" />
          <div className="h-7 w-3/4 rounded bg-navy/10 mt-3" />
          <div className="h-24 rounded-2xl bg-navy/[0.06] mt-6" />
          <div className="h-32 rounded-2xl bg-navy/[0.06] mt-4" />
        </div>
      </>
    )
  }
  return (
    <div className="mx-auto max-w-2xl">
      <Back />
      {data.kind === 'post'
        ? <PostDetail p={data.item} brand={brandOf(data.item)} />
        : <RecordingDetail r={data.item} brand={brandOf(data.item)} brandOf={brandOf} />}
    </div>
  )
}
