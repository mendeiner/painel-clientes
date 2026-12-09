// Post and recording detail (step 1.6). Read-only; the only action is talking to Bruno on WhatsApp.
//   Post:      when, platforms, status (long label), brand, stories count, caption + hashtags (copy), Drive / published links,
//              the recording it comes from.
//   Recording: when, duration, address + Google Maps, checklist, the posts it feeds.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useBrands } from '../lib/brands'
import { duration, mapsUrl, postWhen, recordingWhen, whatsappText } from '../lib/detail'
import { PLATFORM, POST_STATUS, RECORDING_STATUS } from '../lib/labels'
import { waLink } from '../lib/whatsapp'
import ItemRow from '../components/ItemRow'

// ── building blocks ─────────────────────────────────────────────────────────
function Back() {
  const navigate = useNavigate()
  // Came from inside the app → go back (keeps the week/month and scroll). Opened directly → the week.
  const canGoBack = (window.history.state?.idx ?? 0) > 0
  return (
    <div className="px-5 pt-4">
      <button type="button" onClick={() => (canGoBack ? navigate(-1) : navigate('/semana'))}
        className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.2em] text-navy/55 py-1">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
        Voltar
      </button>
    </div>
  )
}

function Head({ kicker, title, chip, brand }) {
  return (
    <div className="px-5 pt-3 pb-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50 flex items-center gap-1.5 flex-wrap">
        {brand && <><span className="h-2.5 w-2.5 rounded-full" style={{ background: brand.color }} /><span className="text-navy/70">{brand.name}</span><span>·</span></>}
        {kicker}
      </p>
      <h1 className="font-body font-extrabold text-[28px] leading-[1.1] tracking-tight mt-1.5">{title}</h1>
      {chip && <div className="mt-3">{chip}</div>}
    </div>
  )
}

const Chip = ({ cls, children }) => (
  <span className={`inline-block rounded-full px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] ${cls}`}>{children}</span>
)

function Section({ title, children, action }) {
  return (
    <section className="px-5 pt-5">
      <div className="flex items-baseline justify-between pb-2">
        <h2 className="text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

function Fact({ icon, children }) {
  return (
    <div className="flex items-start gap-3 py-2.5 border-b border-navy/10 last:border-b-0">
      <span className="text-navy/45 pt-0.5 shrink-0" aria-hidden="true">{icon}</span>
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
      className={`flex-1 inline-flex items-center justify-center gap-2 rounded-full h-12 px-5 text-[13px] font-semibold uppercase tracking-[0.12em] active:scale-[0.98] transition ${
        solid ? 'bg-navy text-paper' : 'border border-navy/20 text-navy'}`}>
      {children}
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8" /></svg>
    </a>
  )
}

function WhatsApp({ item }) {
  return (
    <div className="px-5 pt-7 pb-6">
      <a href={waLink(whatsappText(item))} target="_blank" rel="noopener noreferrer"
        className="flex items-center justify-center gap-2.5 rounded-full h-14 bg-signal text-paper text-[13px] font-semibold uppercase tracking-[0.14em] active:scale-[0.98] transition">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.8-1.2 2.2 2.2 0 0 0 .1-1.3c0-.1-.2-.2-.5-.3Z" />
        </svg>
        Falar sobre {item.kind === 'post' ? 'este post' : 'esta gravação'}
      </a>
      <p className="text-center text-[11px] text-navy/45 mt-2">Abre o WhatsApp do Bruno com a mensagem começada.</p>
    </div>
  )
}

/** Copies text; works on iPhone/Android over https and on localhost. Falls back to a hidden textarea. */
async function copyText(text) {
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
        className={`text-[11px] font-semibold uppercase tracking-[0.16em] py-1 ${copied === 'erro' ? 'text-signal' : 'text-navy'}`}>
        {copied === 'ok' ? 'Copiado ✓' : copied === 'erro' ? 'Não deu: segure o texto' : 'Copiar'}
      </button>
    }>
      <div className="rounded-xl bg-navy/[0.04] px-4 py-3.5 select-text">
        {caption && <p className="text-[15px] leading-relaxed whitespace-pre-line">{caption}</p>}
        {hashtags && <p className={`text-[14px] leading-relaxed text-navy/60 break-words ${caption ? 'mt-3' : ''}`}>{hashtags}</p>}
      </div>
    </Section>
  )
}

function StoriesFact({ stories }) {
  const { total, posted } = stories
  return (
    <Fact icon={ICON.stories}>
      {total} {total === 1 ? 'story' : 'stories'} no dia
      <span className="block text-[13px] font-normal text-navy/60 mt-0.5">
        {posted >= total ? (total === 1 ? 'Postado ✓' : 'Todos postados ✓') : `${posted} de ${total} ${total === 1 ? 'postado' : 'postados'}`}
      </span>
    </Fact>
  )
}

// ── pages ───────────────────────────────────────────────────────────────────
function PostDetail({ p, brand }) {
  const st = POST_STATUS[p.status]
  const kicker = p.platforms.map((x) => PLATFORM[x]).join(' · ') || 'Post'
  return (
    <>
      <Head kicker={kicker} title={p.title} brand={brand} chip={st && <Chip cls={st.cls}>{st.long || st.label}</Chip>} />
      <div className="mx-5 rounded-2xl border border-navy/10 px-4 py-1">
        <Fact icon={ICON.when}>{postWhen(p)}</Fact>
        {p.stories && <StoriesFact stories={p.stories} />}
      </div>
      {(p.caption || p.hashtags) && <Caption caption={p.caption} hashtags={p.hashtags} />}
      {(p.driveUrl || p.publishedUrl) && (
        <div className="px-5 pt-5 flex gap-2.5">
          {p.driveUrl && <LinkButton href={p.driveUrl} solid={!p.publishedUrl}>Ver vídeo</LinkButton>}
          {p.publishedUrl && <LinkButton href={p.publishedUrl} solid>Ver post</LinkButton>}
        </div>
      )}
      {p.recording && (
        <Section title="Gravado em">
          <ItemRow item={p.recording} day={p.recording.start.slice(0, 10)} />
        </Section>
      )}
      <WhatsApp item={p} />
    </>
  )
}

function RecordingDetail({ r, brand, brandOf }) {
  const st = RECORDING_STATUS[r.status]
  return (
    <>
      <Head kicker="Gravação" title={r.title} brand={brand} chip={st && <Chip cls={st.cls}>{st.label}</Chip>} />
      <div className="mx-5 rounded-2xl border border-navy/10 px-4 py-1">
        <Fact icon={ICON.when}>{recordingWhen(r)}</Fact>
        {r.durationMinutes && <Fact icon={ICON.time}>{duration(r.durationMinutes)} de gravação</Fact>}
        {r.address && (
          <Fact icon={ICON.place}>
            {r.address}
            <a href={mapsUrl(r.address)} target="_blank" rel="noopener noreferrer"
              className="block mt-1 text-[11px] font-semibold uppercase tracking-[0.16em] text-signal">Abrir no Google Maps →</a>
          </Fact>
        )}
      </div>
      {r.checklist.length > 0 && (
        <Section title="Para o dia">
          <ul className="rounded-2xl border border-navy/10 px-4 py-1">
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
          <div className="flex flex-col gap-2">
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
        <div className="px-5 pt-6">
          <h1 className="font-extrabold text-[24px] tracking-tight">{missing ? 'Não encontrado' : 'Não deu para abrir'}</h1>
          <p className="text-[15px] text-navy/70 mt-2 leading-relaxed">
            {missing ? 'Este item não existe mais ou o link está errado. Ele pode ter sido apagado ou mudado de data.' : error.message}
          </p>
          <Link to="/semana" className="inline-block mt-5 text-[11px] font-semibold uppercase tracking-[0.18em] text-signal">Ir para a semana</Link>
        </div>
      </>
    )
  }
  if (loading || !data) {
    return (
      <>
        <Back />
        <div className="px-5 pt-4 animate-pulse" aria-label="Carregando">
          <div className="h-3 w-24 rounded bg-navy/10" />
          <div className="h-7 w-3/4 rounded bg-navy/10 mt-3" />
          <div className="h-24 rounded-2xl bg-navy/[0.06] mt-6" />
          <div className="h-32 rounded-2xl bg-navy/[0.06] mt-4" />
        </div>
      </>
    )
  }
  return (
    <>
      <Back />
      {data.kind === 'post'
        ? <PostDetail p={data.item} brand={brandOf(data.item)} />
        : <RecordingDetail r={data.item} brand={brandOf(data.item)} brandOf={brandOf} />}
    </>
  )
}
