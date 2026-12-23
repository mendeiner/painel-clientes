// /sugestoes, "Minhas sugestões" (step 2.3). The client sends Bruno a link (a reel, a trend, an áudio…) or an idea, for
// one of the account's brands, and follows its status: Recebida → Em análise → Vai virar post / Não desta vez.
// When Bruno links "Post gerado", the card shows that post. API: GET / POST suggestions.php.
import { useEffect, useState } from 'react'
import { api, newSendKey } from '../lib/api'
import { useApi } from '../lib/useApi'
import { useBrands } from '../lib/brands'
import { useSession } from '../lib/session'
import { SUGGESTION_STATUS, SUGGESTION_TYPE } from '../lib/labels'
import { LINK_HELP, checkSuggestion, linkSource, normalizeLink, noteExtra, noteLeft, sentLabel } from '../lib/suggest'
import ItemRow from '../components/ItemRow'

const kicker = 'text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50'
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

function Choice({ on, onClick, children, disabled }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick} disabled={disabled}
      className={`rounded-full h-10 px-4 text-[13px] font-semibold flex items-center gap-1.5 transition active:scale-[0.97] ${
        on ? 'bg-navy text-paper' : 'border border-navy/20 text-navy'}`}>
      {children}
    </button>
  )
}

// ── the form ────────────────────────────────────────────────────────────────
function NewSuggestion({ onSent, onCancel }) {
  const { lost } = useSession()
  const b = useBrands()
  const [brand, setBrand] = useState(b.filter || b.brands[0]?.key)
  const [type, setType] = useState(null)
  const [link, setLink] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState(null) // { field: 'type' | 'link' | 'note' | 'form', message }
  const [sending, setSending] = useState(false)
  const [sendKey] = useState(newSendKey) // 2.6: same key on every try of this form
  const left = noteLeft(note)
  const errorOn = (field) => error?.field === field && error.message

  const send = async (e) => {
    e.preventDefault()
    const bad = checkSuggestion({ type, link, note })
    if (bad) { setError(bad); return }
    setSending(true)
    setError(null)
    const l = normalizeLink(link)
    try {
      onSent(await api.suggest({ brand: b.multi ? brand : undefined, type, link: l || undefined, note: note.trim() || undefined, key: sendKey }))
    } catch (err) {
      lost(err)
      setError(err.code === 'entrada_invalida'
        ? (err.field === 'link' ? { field: 'link', message: LINK_HELP } : { field: 'note', message: 'Cole um link ou escreva sua ideia (até 1000 letras).' })
        : { field: 'form', message: err.code === 'limite_acoes' ? 'Muitas ações em pouco tempo. Tente de novo daqui a pouco.'
          : err.code === 'sem_permissao' ? 'Esta marca não está mais na sua conta. Fale com o Bruno.' : err.message })
      setSending(false)
    }
  }
  const edit = (set) => (e) => { set(e.target.value); setError(null) }
  const fieldCls = (field) => `mt-2 w-full rounded-xl bg-paper border px-3.5 py-3 text-[16px] leading-snug outline-none focus:border-navy/50 ${
    errorOn(field) ? 'border-signal' : 'border-navy/20'}`

  return (
    <form noValidate onSubmit={send} className="mx-5 mt-4 rounded-2xl border border-navy/10 px-4 py-4" aria-label="Nova sugestão">
      <h2 className={kicker}>Nova sugestão</h2>

      {b.multi && (
        <fieldset className="mt-3">
          <legend className="text-[15px] font-semibold">Para qual marca?</legend>
          <div className="flex flex-wrap gap-2 mt-2">
            {b.brands.map((x) => (
              <Choice key={x.key} on={brand === x.key} onClick={() => setBrand(x.key)} disabled={sending}>
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: x.color }} aria-hidden="true" />{x.name}
              </Choice>
            ))}
          </div>
        </fieldset>
      )}

      <fieldset className="mt-4" aria-describedby={errorOn('type') ? 'sug-type-error' : undefined}>
        <legend className="text-[15px] font-semibold">O que você quer sugerir?</legend>
        <div className="flex flex-wrap gap-2 mt-2">
          {Object.entries(SUGGESTION_TYPE).map(([code, label]) => (
            <Choice key={code} on={type === code} onClick={() => { setType(code); setError(null) }} disabled={sending}>{label}</Choice>
          ))}
        </div>
        {errorOn('type') && <p id="sug-type-error" className="text-[12px] text-signal mt-1.5">{error.message}</p>}
      </fieldset>

      <label htmlFor="sug-link" className="block text-[15px] font-semibold mt-4">Link</label>
      <input id="sug-link" type="url" inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
        value={link} onChange={edit(setLink)} disabled={sending} placeholder="Cole o link aqui"
        aria-invalid={Boolean(errorOn('link'))} aria-describedby="sug-link-help" className={fieldCls('link')} />
      <p id="sug-link-help" aria-live="polite" className={`text-[12px] mt-1 ${errorOn('link') ? 'text-signal' : 'text-navy/50'}`}>
        {errorOn('link') || 'Instagram, TikTok, YouTube, Pinterest ou Google Drive.'}
      </p>

      <label htmlFor="sug-note" className="block text-[15px] font-semibold mt-4">Sua ideia ou recado</label>
      <textarea id="sug-note" rows={4} value={note} onChange={edit(setNote)} disabled={sending}
        placeholder="Ex.: gostei do ritmo dos cortes e da música"
        aria-invalid={Boolean(errorOn('note'))} aria-describedby="sug-note-help" className={fieldCls('note')} />
      <p id="sug-note-help" aria-live="polite" className={`text-[12px] mt-1 flex justify-between gap-3 ${errorOn('note') ? 'text-signal' : 'text-navy/50'}`}>
        <span>{errorOn('note') || 'Pode mandar só o link, só a ideia, ou os dois.'}</span>
        {left < 100 && <span className={`shrink-0 tabular-nums ${left < 0 ? 'text-signal' : ''}`}>{left}</span>}
      </p>

      {errorOn('form') && <p role="alert" className="text-[13px] font-semibold text-signal mt-3">{error.message}</p>}
      {/* side by side; on a narrow phone one under the other, never a label on 2 lines (2.4 review) */}
      <div className="flex flex-wrap gap-2.5 mt-4">
        <button type="submit" disabled={sending}
          className="flex-[1_0_auto] whitespace-nowrap px-5 rounded-full h-12 bg-signal text-paper text-[13px] font-semibold uppercase tracking-[0.12em] active:scale-[0.98] transition disabled:opacity-60">
          {sending ? 'Enviando…' : 'Enviar sugestão'}
        </button>
        <button type="button" onClick={onCancel} disabled={sending}
          className="flex-[1_0_auto] whitespace-nowrap rounded-full h-12 px-4 border border-navy/20 text-navy text-[13px] font-semibold uppercase tracking-[0.12em] disabled:opacity-60">
          Cancelar
        </button>
      </div>
    </form>
  )
}

// ── the list ────────────────────────────────────────────────────────────────
function SuggestionCard({ s, brand, brandOf }) {
  const st = SUGGESTION_STATUS[s.status]
  const extra = noteExtra(s)
  const link = s.link && /^https:\/\//.test(s.link) ? s.link : null
  return (
    <li className="rounded-2xl border border-navy/10 px-4 py-3.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-navy/50">{SUGGESTION_TYPE[s.type] || 'Sugestão'}</span>
        {st && <span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em] ${st.cls}`}>{st.label}</span>}
      </div>
      <p className="text-[16px] font-bold leading-snug mt-1.5 break-words">{s.title}</p>
      {extra && <p className="text-[14px] text-navy/70 leading-relaxed mt-1 whitespace-pre-line break-words line-clamp-4">{extra}</p>}
      {link && (
        <a href={link} target="_blank" rel="noopener noreferrer"
          className="inline-block mt-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-signal">
          Abrir no {linkSource(link) || 'link'} →
        </a>
      )}
      {s.post && (
        <div className="mt-3">
          <p className="text-[12px] font-semibold text-navy/60 mb-1.5">Virou este post · {ddmm(s.post.start)}</p>
          <ItemRow item={s.post} day={s.post.start.slice(0, 10)} brand={brandOf(s.post)} />
        </div>
      )}
      <p className="text-[12px] text-navy/45 mt-2.5 flex items-center gap-1.5">
        {brand && <><span className="h-2 w-2 rounded-full" style={{ background: brand.color }} aria-hidden="true" />{brand.name} ·</>}
        {' '}{sentLabel(s.createdAt)}
      </p>
    </li>
  )
}

export default function Sugestoes() {
  const [reload, setReload] = useState(0)
  const { data, error, loading } = useApi(() => api.suggestions(), [reload])
  const b = useBrands()
  const brandOf = (it) => (b.multi ? b.byKey[it.brand] || null : null)
  const [added, setAdded] = useState([]) // sent here, shown at once (the reload brings the server's copy)
  const [open, setOpen] = useState(false)
  const [notice, setNotice] = useState(null)

  // The last list the server sent stays on screen if a reload fails (e.g. the connection drops right after sending).
  const [lastGood, setLastGood] = useState(null)
  useEffect(() => { if (data) setLastGood(data.items) }, [data])
  const fromServer = data?.items ?? lastGood
  const items = fromServer ? [...added.filter((a) => !fromServer.some((x) => x.id === a.id)), ...fromServer] : added.length ? added : null
  const sent = (res) => {
    setOpen(false)
    setNotice(res.message)
    if (res.item) setAdded((cur) => [res.item, ...cur])
    setReload((n) => n + 1)
  }

  return (
    <>
      <div className="px-5 pt-5 pb-1">
        <p className={kicker}>Sugestões</p>
        <h1 className="font-body font-extrabold text-[28px] leading-tight tracking-tight mt-1">Minhas sugestões</h1>
        <p className="text-[15px] text-navy/70 leading-relaxed mt-2">
          Viu um reel, uma trend ou um áudio que combina com você? Mande para o Bruno.
        </p>
      </div>

      {notice && !open && (
        <p role="status" className="mx-5 mt-4 rounded-2xl bg-navy text-paper px-4 py-3.5 text-[15px] font-semibold leading-snug">{notice}</p>
      )}
      {open
        ? <NewSuggestion onSent={sent} onCancel={() => setOpen(false)} />
        : (
          <div className="px-5 pt-4">
            <button type="button" onClick={() => { setOpen(true); setNotice(null) }}
              className="w-full rounded-full h-12 bg-signal text-paper text-[13px] font-semibold uppercase tracking-[0.12em] active:scale-[0.98] transition">
              + Nova sugestão
            </button>
          </div>
        )}

      <section className="px-5 pt-7 pb-6" aria-busy={loading}>
        {items ? (
          <>
            <h2 className={kicker}>{items.length === 1 ? '1 sugestão' : `${items.length} sugestões`}</h2>
            {items.length === 0 ? (
              <p className="text-[15px] text-navy/60 leading-relaxed mt-2.5">
                Você ainda não mandou nenhuma sugestão. Quando mandar, ela aparece aqui com o status:
                Recebida, Em análise, Vai virar post ou Não desta vez.
              </p>
            ) : (
              <ul className="flex flex-col gap-2.5 mt-2.5">
                {items.map((s) => <SuggestionCard key={s.id} s={s} brand={brandOf(s)} brandOf={brandOf} />)}
              </ul>
            )}
          </>
        ) : error ? (
          <div>
            <p className="text-[15px] text-navy/70 leading-relaxed">{error.message}</p>
            <button type="button" onClick={() => setReload((n) => n + 1)}
              className="mt-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-signal">Tentar de novo</button>
          </div>
        ) : (
          <div className="animate-pulse" aria-label="Carregando">
            <div className="h-3 w-24 rounded bg-navy/10" />
            <div className="h-28 rounded-2xl bg-navy/[0.06] mt-3" />
            <div className="h-28 rounded-2xl bg-navy/[0.06] mt-2.5" />
          </div>
        )}
      </section>
    </>
  )
}
