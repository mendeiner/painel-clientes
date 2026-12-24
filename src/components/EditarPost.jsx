// 6.9.3.5 "Editar" on the admin's post page: title, caption, date and time, video link → Notion. Only the changed fields are sent, with what
//   Bruno saw before; if Notion has something else by now the server writes nothing (409) and the page shows the fresh version.
import { useCallback, useState } from 'react'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import Sheet from './Sheet'

const btn = 'inline-flex items-center justify-center rounded-xl h-11 px-4 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const kicker = 'text-[12px] font-semibold text-navy/70'
const field = 'w-full rounded-xl border border-navy/15 bg-white px-3 h-11 text-[16px] sm:text-[14px] text-navy placeholder:text-navy/50 focus:outline-none focus:border-navy disabled:opacity-50'
const LABEL = { title: 'Título', caption: 'Legenda', date: 'Data', driveUrl: 'Link do vídeo' }
const ERR = { text: 'Confira o título e a legenda (até 2.200 letras).', link: 'Use um link do Google Drive.', date: 'Confira a data.' }

const out = (p) => ['Publicado', 'Medido'].includes(p.status)
/** A new date or video sends an approved post back to its client. */
export const reopens = (p) => ['Aprovado', 'Agendado'].includes(p.status) || (p.status === 'Para aprovar' && p.approval === 'Aprovado')
const show = (k, v) => (v === null ? 'vazio' : k === 'date' ? shortWhen(v) : v.length > 90 ? `${v.slice(0, 90)}…` : v)

/** only = just the date ("Remarcar" in the weekly review). onDone(answer) · onStale(message): somebody changed it in Notion. */
export default function EditarPost({ p, only = false, onClose, onDone, onStale }) {
  const [title, setTitle] = useState(p.title)
  const [caption, setCaption] = useState(p.caption ?? '')
  const [day, setDay] = useState(p.start?.slice(0, 10) ?? '')
  const [time, setTime] = useState(p.start?.length > 10 ? p.start.slice(11, 16) : '')
  const [link, setLink] = useState(p.driveUrl ?? '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const close = useCallback(() => { if (!busy) onClose() }, [busy, onClose])
  const antes = { title: p.title, caption: p.caption ?? null, date: p.start, driveUrl: p.driveUrl }
  const now = { title: title.trim().replace(/\s+/g, ' '), caption: caption.trim() || null, date: day ? (time ? `${day}T${time}` : day) : null, driveUrl: link.trim() || null }
  const same = (k) => (k === 'date' ? (now.date ?? '') === (p.start ? p.start.slice(0, p.start.length > 10 ? 16 : 10) : '') : now[k] === antes[k])
  const changed = (only ? ['date'] : Object.keys(now)).filter((k) => !same(k))
  const back = reopens(p) && changed.some((k) => k === 'date' || k === 'driveUrl')
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    const pick = (o) => Object.fromEntries(changed.map((k) => [k, o[k]]))
    try { onDone(await api.adminEditar(p.id, pick(antes), pick(now))) } catch (x) {
      if (x.status === 409) onStale(x.message)
      else { setErr(ERR[x.field] ?? x.message); setBusy(false) }
    }
  }
  return (
    <Sheet label={only ? 'Remarcar post' : 'Editar post'} onClose={close}>
      <form onSubmit={save} className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-1 sm:px-6">
          {only ? <p className="text-[14px] font-semibold leading-snug">{p.title}</p> : (<>
            <label className="block"><span className={kicker}>Título</span>
              <input className={`${field} mt-1`} value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} /></label>
            <label className="mt-3 block"><span className={kicker}>Legenda</span>
              <textarea className={`${field} mt-1 h-auto min-h-[130px] py-2.5 leading-relaxed`} value={caption} maxLength={2200} onChange={(e) => setCaption(e.target.value)} /></label>
          </>)}
          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block min-w-0"><span className={kicker}>Dia</span>
              <input type="date" className={`${field} mt-1`} disabled={out(p)} value={day} onChange={(e) => setDay(e.target.value)} /></label>
            <label className="block min-w-0"><span className={kicker}>Horário</span>
              <input type="time" className={`${field} mt-1`} disabled={out(p) || !day} value={time} onChange={(e) => setTime(e.target.value)} /></label>
          </div>
          {!only && (
            <label className="mt-3 block"><span className={kicker}>Link do vídeo no Drive</span>
              <input type="url" inputMode="url" className={`${field} mt-1`} disabled={out(p)} value={link} maxLength={500} onChange={(e) => setLink(e.target.value)} placeholder="https://drive.google.com/…" /></label>
          )}
          {out(p) && <p className="mt-2 text-[12px] text-navy/70">Este post já saiu: a data e o vídeo não mudam mais.</p>}
          {changed.length > 0 && (
            <section aria-label="O que muda" className="mt-4 rounded-xl bg-navy/[0.04] px-3 py-2.5 text-[13px]">
              <h2 className="font-bold">O que muda no Notion</h2>
              <dl className="mt-1 flex flex-col gap-1.5">
                {changed.map((k) => (
                  <div key={k} data-muda={k}><dt className={kicker}>{LABEL[k]}</dt>
                    <dd className="break-words leading-snug"><span className="text-navy/70 line-through decoration-navy/30">{show(k, antes[k])}</span> → <span className="font-semibold">{show(k, now[k])}</span></dd></div>
                ))}
              </dl>
            </section>
          )}
          {back && <p data-volta className="mt-2.5 rounded-xl bg-signal/10 px-3 py-2.5 text-[13px] leading-snug">Este post já está aprovado. Com data ou vídeo novo, ele <strong>volta para o cliente aprovar</strong>.</p>}
        </div>
        <div className="shrink-0 border-t border-navy/[0.08] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
          {err && <p role="alert" className="mb-2 text-[13px] font-semibold text-[#C8102E]">{err}</p>}
          <button type="submit" disabled={busy || !changed.length || !now.title} className={`${btn} w-full bg-navy text-paper`}>{busy ? 'Salvando…' : changed.length ? 'Salvar no Notion' : 'Nada mudou'}</button>
        </div>
      </form>
    </Sheet>
  )
}
