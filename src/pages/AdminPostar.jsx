// Hoje → Postar: finished videos and photos go from the phone to Instagram, with the PC off. Nothing is edited here.
//   Story (several videos or photos) or Reel (one video, its caption and, if wanted, a cover).
//   Brand → files (several: they go out in this order, one a minute) → Agora or a time → send. The upload goes in pieces:
//   a lost signal waits and goes on from where it stopped. Below: what was sent, and where each one is.
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { api, newSendKey } from '../lib/api'
import BrandLogo from '../components/BrandLogo'

const pill = 'inline-flex items-center justify-center rounded-xl h-11 px-4 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const kicker = 'text-[12px] font-semibold text-navy/70'
const field = 'w-full rounded-xl border border-navy/15 bg-paper px-3 py-2.5 text-[16px] text-navy placeholder:text-navy/35 focus:outline-none focus:border-navy'
const link = 'inline-flex min-h-11 items-center text-[13px] font-semibold text-navy/70 underline underline-offset-2'
const MB = 1048576
const MAX = 10
const LEGENDA = 2200
const LIMITE = { story: { mb: 100, min: 0, s: 60.5 }, reel: { mb: 300, min: 3, s: 900.5 } } // Instagram's own limits
const letras = (t) => [...t.trim()].length // an emoji counts as one, as on the server
const hashtags = (t) => (t.match(/#[\p{L}\p{N}_]+/gu) ?? []).length
const ESTADO = { agendado: 'Agendado', preparando: 'Saindo', no_ar: 'No ar', falhou: 'Não saiu' }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const two = (n) => String(n).padStart(2, '0')
const localInput = (d) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`
const plusMinutes = (s, n) => { const d = new Date(`${s}:00Z`); d.setUTCMinutes(d.getUTCMinutes() + n); return d.toISOString().slice(0, 16) }
const when = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)} às ${iso.slice(11, 16)}`

/** Seconds of a video, or null when this phone can't read it (the server and Instagram still check it). */
function videoSeconds(file) {
  return new Promise((resolve) => {
    const v = document.createElement('video')
    const url = URL.createObjectURL(file)
    const done = (s) => { clearTimeout(t); URL.revokeObjectURL(url); resolve(s) }
    const t = setTimeout(() => done(null), 6000)
    v.preload = 'metadata'
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null)
    v.onerror = () => done(null)
    v.src = url
  })
}

/** Instagram only takes JPG: any photo the phone can open becomes one, at most 1920 px tall. */
async function toJpeg(file) {
  const img = await createImageBitmap(file)
  const k = Math.min(1, 1080 / img.width, 1920 / img.height)
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  const g = c.getContext('2d')
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(img, 0, 0, c.width, c.height)
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('foto'))), 'image/jpeg', 0.92))
}

/** The file ready to send, or why it can't go. */
async function prepare(file, kind) {
  const lim = LIMITE[kind]
  if (!file.type.startsWith('video/')) {
    if (kind === 'reel') return { erro: 'Um Reel precisa de um vídeo.' }
    try { return { blob: await toJpeg(file) } } catch { return { erro: 'Este celular não abriu a foto. Salve em JPG e escolha de novo.' } }
  }
  if (file.size > lim.mb * MB) return { erro: `Tem ${Math.ceil(file.size / MB)} MB. O limite do Instagram para ${kind === 'reel' ? 'Reel' : 'story'} é ${lim.mb} MB.` }
  const s = await videoSeconds(file)
  if (s !== null && s > lim.s) return { erro: kind === 'reel' ? `Tem ${Math.ceil(s / 60)} minutos. O limite do Reel é 15.` : `Tem ${Math.round(s)} segundos. O limite do story é 60.` }
  if (s !== null && s < lim.min) return { erro: 'Um Reel precisa ter pelo menos 3 segundos.' }
  return { blob: file }
}

const retry = (e) => e.status === 0 || e.status >= 500

/** Sends one file and makes its post. Goes on from where it stopped; gives up after about 2 min without signal. */
async function sendFile(item, { brand, quando, formato }, onProgress) {
  const again = async (fn) => {
    for (let n = 0; ; n++) {
      try { return await fn() } catch (e) {
        if (!retry(e) || n >= 8) throw e
        onProgress({ espera: true })
        await wait(Math.min(20000, 1000 * 2 ** n))
      }
    }
  }
  const { blob, capa } = item
  const reel = formato === 'reel' ? { formato, legenda: item.legenda.trim(), capa: capa?.size ?? 0 } : {}
  const start = await again(() => api.adminPostarOp('inicio', { key: item.key, brand, tamanho: blob.size, titulo: item.titulo.trim(), quando, ...reel }))
  const pieces = async (file, from, cover) => {
    for (let at = from; at < file.size;) {
      if (!cover) onProgress({ pct: Math.floor(at / file.size * 100), espera: false })
      at = (await again(() => api.adminPostarParte(start.id, at, file.slice(at, at + start.parte), cover))).recebido
    }
  }
  if (capa) await pieces(capa, start.capa, true)
  await pieces(blob, start.recebido, false)
  onProgress({ pct: 100, espera: false })
  return (await again(() => api.adminPostarOp('fim', { id: start.id }))).envio
}

function Sent({ e, brand, onChange }) {
  const [moving, setMoving] = useState(null)
  const [sure, setSure] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const act = async (op, body) => {
    setBusy(true)
    setErr('')
    try {
      await api.adminPostarOp(op, { id: e.id, ...body })
      setMoving(null)
      setSure(false)
      await onChange()
    } catch (x) { setErr(x.message) } finally { setBusy(false) }
  }
  const red = e.estado === 'falhou'
  return (
    <li data-envio={e.id} data-estado={e.estado} className={`rounded-2xl border bg-white px-4 py-3 ${red ? 'border-signal/40 border-l-4 border-l-signal' : 'border-navy/[0.07]'}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold"><BrandLogo brand={brand} size={18} /><span className="truncate">{brand?.name}</span></p>
        <span className={`shrink-0 rounded-full px-2.5 py-1 text-[12px] font-bold ${red ? 'bg-signal text-paper' : e.estado === 'no_ar' ? 'bg-navy text-paper' : 'bg-navy/10'}`}>{ESTADO[e.estado]}{e.estado === 'no_ar' && ' ✓'}</span>
      </div>
      <p className="mt-0.5 text-[15px] font-bold leading-tight break-words">{e.titulo || (e.formato === 'reel' ? 'Reel' : e.video ? 'Vídeo' : 'Foto')}</p>
      <p className="mt-0.5 text-[13px] text-navy/70 tabular-nums">{e.formato === 'reel' ? 'Reel' : 'Story'} · {when(e.quando)}</p>
      {e.erro && <p className={`mt-1.5 rounded-lg px-2.5 py-1.5 text-[13px] leading-snug ${red ? 'bg-signal/10' : 'bg-navy/5 text-navy/70'}`} data-n="erro">{e.erro}</p>}
      {e.estado === 'no_ar' ? e.link && <a href={e.link} target="_blank" rel="noreferrer" className={link}>Ver no Instagram</a> : (
        <div className="flex flex-wrap gap-x-4">
          {e.estado !== 'preparando' && <button type="button" disabled={busy} onClick={() => act('horario', { quando: null })} className={link}>{red ? 'Tentar agora' : 'Postar agora'}</button>}
          {e.estado !== 'preparando' && <button type="button" disabled={busy} onClick={() => setMoving(moving === null ? e.quando.slice(0, 16) : null)} className={link}>Mudar horário</button>}
          <button type="button" disabled={busy} onClick={() => (sure ? act('cancelar', {}) : setSure(true))} className={`${link} ${sure ? 'text-signal' : ''}`}>{sure ? 'Confirmar cancelamento' : 'Cancelar'}</button>
        </div>
      )}
      {moving !== null && (
        <div className="mt-1 flex flex-col gap-2 sm:flex-row">
          <input type="datetime-local" aria-label="Novo horário" className={field} value={moving} onChange={(x) => setMoving(x.target.value)} />
          <button type="button" disabled={busy || !moving} onClick={() => act('horario', { quando: moving })} className={`${pill} bg-navy text-paper`}>Salvar horário</button>
        </div>
      )}
      {err && <p className="mt-1.5 text-[13px] text-signal" role="alert">{err}</p>}
    </li>
  )
}

/** The Reel's own fields: the caption that goes with it and an optional cover. */
function ReelCampos({ x, set, sending }) {
  const file = useRef(null)
  const [err, setErr] = useState('')
  const n = letras(x.legenda)
  const tags = hashtags(x.legenda)
  const pickCapa = async (f) => {
    if (!f) return
    setErr('')
    try {
      const capa = await toJpeg(f)
      if (x.capaUrl) URL.revokeObjectURL(x.capaUrl)
      set({ capa, capaUrl: URL.createObjectURL(capa), key: newSendKey() }) // another cover = another send
    } catch { setErr('Este celular não abriu a foto. Salve em JPG e escolha de novo.') }
    if (file.current) file.current.value = ''
  }
  const tirar = () => { URL.revokeObjectURL(x.capaUrl); set({ capa: null, capaUrl: null, key: newSendKey() }) }
  return (
    <>
      <label className="mt-5 block"><span className={kicker}>Legenda (opcional)</span>
        <textarea className={`${field} mt-1.5 min-h-[140px]`} value={x.legenda} disabled={sending} onChange={(e) => set({ legenda: e.target.value })} placeholder="O texto do post, com as hashtags" /></label>
      <p data-n="conta" className={`mt-1 text-[12px] tabular-nums ${n > LEGENDA || tags > 30 ? 'font-semibold text-[#C8102E]' : 'text-navy/70'}`}>{n} de {LEGENDA} letras · {tags} de 30 hashtags</p>
      <p className={`${kicker} mt-4`}>Capa (opcional)</p>
      <div className="mt-1.5 flex items-center gap-3">
        {x.capaUrl && <img src={x.capaUrl} alt="Capa escolhida" className="h-[104px] w-[58px] shrink-0 rounded-lg object-cover" />}
        <div className="min-w-0 flex-1">
          {!x.capa && <p className="text-[13px] leading-snug text-navy/70">Sem capa, o Instagram usa o começo do vídeo.</p>}
          {!sending && <div className="flex gap-4">
            <button type="button" onClick={() => file.current?.click()} className={link}>{x.capa ? 'Trocar capa' : 'Escolher capa'}</button>
            {x.capa && <button type="button" onClick={tirar} className={link}>Tirar capa</button>}
          </div>}
          {err && <p className="text-[13px] text-signal" role="alert">{err}</p>}
        </div>
      </div>
      <input ref={file} type="file" accept="image/*" hidden data-n="capa" onChange={(e) => pickCapa(e.target.files[0])} />
    </>
  )
}

export default function Postar() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [brand, setBrand] = useState(null)
  const [kind, setKind] = useState('story')
  const [lists, setLists] = useState({ story: [], reel: [] }) // each kind keeps what was chosen
  const items = lists[kind]
  const setItems = (fn) => setLists((l) => ({ ...l, [kind]: fn(l[kind]) }))
  const reel = kind === 'reel'
  const max = reel ? 1 : MAX
  const [agora, setAgora] = useState(true)
  const [quando, setQuando] = useState('')
  const [sending, setSending] = useState(false)
  const [reading, setReading] = useState(false)
  const [msg, setMsg] = useState('')
  const input = useRef(null)
  const lote = useRef({ de: '', foram: 0 }) // a batch that stopped halfway goes on from the next minute, not from the first one again

  const load = () => api.adminPostar().then((d) => { setData(d); setError(''); setBrand((b) => b ?? (d.marcas.length === 1 ? d.marcas[0].key : null)) }, (e) => setError(e.message))
  useEffect(() => { load() }, [])
  const moving = data?.envios.some((e) => e.estado === 'preparando')
  useEffect(() => { // while something is going out, look again by itself
    if (!moving) return
    const t = setInterval(load, 15000)
    return () => clearInterval(t)
  }, [moving])
  useEffect(() => { // closing the page stops an upload: the browser asks first
    if (!sending) return
    const stop = (e) => e.preventDefault()
    window.addEventListener('beforeunload', stop)
    return () => window.removeEventListener('beforeunload', stop)
  }, [sending])

  const set = (key, v) => setItems((l) => l.map((x) => (x.key === key ? { ...x, ...v } : x)))
  const pick = async (files) => {
    setMsg('')
    setReading(true)
    const room = max - items.length
    for (const f of [...files].slice(0, room)) {
      const p = await prepare(f, kind)
      setItems((l) => [...l, { key: newSendKey(), nome: f.name, video: f.type.startsWith('video/'), url: p.blob ? URL.createObjectURL(p.blob) : null, titulo: '', legenda: '', ...p }])
    }
    if (files.length > room) setMsg(reel ? 'Um Reel por vez. Os outros ficaram de fora.' : `Até ${MAX} por vez. Os outros ficaram de fora.`)
    setReading(false)
    if (input.current) input.current.value = ''
  }
  const remove = (x) => { for (const u of [x.url, x.capaUrl]) if (u) URL.revokeObjectURL(u); setItems((l) => l.filter((y) => y.key !== x.key)) }
  const up = (i) => setItems((l) => { const n = [...l]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; return n })

  const good = items.filter((x) => x.blob)
  const ready = brand && good.length > 0 && good.length === items.length && (agora || quando) && !sending && !reading
    && good.every((x) => letras(x.legenda) <= LEGENDA && hashtags(x.legenda) <= 30)
  const send = async () => {
    setSending(true)
    setMsg('')
    let sent = 0
    const de = agora ? '' : `${kind}|${brand}|${quando}`
    if (lote.current.de !== de) lote.current = { de, foram: 0 }
    const { foram } = lote.current
    for (const [i, x] of good.entries()) {
      set(x.key, { falha: null, pct: 0 })
      try {
        await sendFile(x, { brand, formato: kind, quando: agora ? null : plusMinutes(quando, foram + i) }, (p) => set(x.key, p))
        sent++
        lote.current.foram++
        remove(x)
        await load()
      } catch (e) {
        set(x.key, { falha: e.message, pct: undefined, espera: false })
        break // the order matters: the next ones wait for this one
      }
    }
    setSending(false)
    const all = sent === good.length
    if (all) lote.current = { de: '', foram: 0 }
    else load() // the one that failed may be there already
    setMsg(all ? (agora ? 'Enviado. Vai ao ar em cerca de 2 minutos.' : 'Agendado.') : `${sent} de ${good.length} enviados. Toque de novo para continuar.`)
  }

  const brands = Object.fromEntries((data?.marcas ?? []).map((b) => [b.key, b]))
  const label = sending ? 'Enviando…' : `${agora ? 'Postar' : 'Agendar'} ${reel ? 'Reel' : good.length > 1 ? `${good.length} stories` : 'story'}`
  return (
    <div className="px-4 sm:px-6 pt-5 pb-8 max-w-xl">
      <Link to="/admin" className={link}>← Hoje</Link>
      <h1 className="text-[26px] font-extrabold tracking-tight leading-tight">Postar</h1>
      <p className="mt-1 text-[13px] text-navy/70">Sai no Instagram mesmo com o computador desligado.</p>
      {error && <p className="mt-4 rounded-xl bg-signal/10 px-4 py-3 text-[13px]" role="alert">{error} <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button></p>}
      {!data && !error && <p className="mt-6 text-[13px] text-navy/70">Carregando…</p>}
      {data && !data.marcas.length && <p className="mt-6 text-[14px]">Nenhuma marca com Instagram conectado.</p>}
      {data && data.marcas.length > 0 && (
        <>
          <div role="group" aria-label="O que postar" className="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-navy/[0.07] p-1">
            {[['story', 'Story'], ['reel', 'Reel']].map(([k, l]) => (
              <button key={k} type="button" disabled={sending || reading} aria-pressed={kind === k} onClick={() => { setKind(k); setMsg('') }}
                className={`h-11 rounded-lg text-[14px] font-bold ${kind === k ? 'bg-white shadow-sm' : 'text-navy/70'}`}>{l}</button>
            ))}
          </div>
          <p className={`${kicker} mt-5`} id="marca">Marca</p>
          <div role="group" aria-labelledby="marca" className="mt-1.5 flex flex-wrap gap-1.5">
            {data.marcas.map((b) => (
              <button key={b.key} type="button" disabled={sending} aria-pressed={brand === b.key} onClick={() => setBrand(b.key)}
                className={`h-11 rounded-full px-3.5 text-[13px] font-semibold border inline-flex items-center gap-1.5 ${brand === b.key ? 'bg-navy text-paper border-navy' : 'border-navy/20'}`}><BrandLogo brand={b} size={18} />{b.name}</button>
            ))}
          </div>

          <p className={`${kicker} mt-5`}>{reel ? 'Vídeo' : 'Vídeos e fotos'}{items.length > 1 && ' · saem nesta ordem'}</p>
          <ul className="mt-1.5 flex flex-col gap-2">
            {items.map((x, i) => (
              <li key={x.key} data-arquivo={x.nome} className="flex gap-3 rounded-2xl border border-navy/[0.07] bg-white p-2.5">
                <div className="h-[104px] w-[58px] shrink-0 overflow-hidden rounded-lg bg-navy/10">
                  {x.url && (x.video ? <video src={`${x.url}#t=0.5`} muted playsInline preload="metadata" className="h-full w-full object-cover" /> : <img src={x.url} alt="" className="h-full w-full object-cover" />)}
                </div>
                <div className="min-w-0 flex-1">
                  {x.erro ? <p className="text-[13px] leading-snug text-signal" role="alert"><b className="block truncate">{x.nome}</b>{x.erro}</p>
                    : <input className={field} aria-label={`O que é ${x.nome}`} placeholder="O que é? (opcional)" maxLength={80} value={x.titulo} disabled={sending} onChange={(e) => set(x.key, { titulo: e.target.value })} />}
                  {x.pct !== undefined && (
                    <div className="mt-2" role="progressbar" aria-label="Envio" aria-valuenow={x.pct} aria-valuemin={0} aria-valuemax={100}>
                      <span className="block h-1.5 overflow-hidden rounded-full bg-navy/10"><span className="block h-full rounded-full bg-navy" style={{ width: `${x.pct}%` }} /></span>
                      <span className="mt-1 block text-[12px] text-navy/70 tabular-nums">{x.espera ? 'Sem sinal. Continua sozinho…' : `${x.pct}%`}</span>
                    </div>
                  )}
                  {x.falha && <p className="mt-1.5 text-[13px] text-signal" role="alert">{x.falha}</p>}
                  {!sending && (
                    <div className="flex gap-4">
                      {i > 0 && <button type="button" onClick={() => up(i)} className={link}>Subir</button>}
                      <button type="button" onClick={() => remove(x)} className={link}>Tirar</button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
          <input ref={input} type="file" accept={reel ? 'video/*' : 'video/*,image/*'} multiple={!reel} hidden data-n="arquivos" onChange={(e) => pick(e.target.files)} />
          {items.length < max && <button type="button" disabled={sending || reading} onClick={() => input.current?.click()} className={`${pill} mt-2 w-full border border-navy/20`}>{reading ? 'Abrindo…' : items.length ? '+ Mais arquivos' : reel ? 'Escolher o vídeo' : 'Escolher vídeos ou fotos'}</button>}
          {reel && items[0]?.blob && <ReelCampos x={items[0]} set={(v) => set(items[0].key, v)} sending={sending} />}

          <p className={`${kicker} mt-5`} id="quando">Quando</p>
          <div role="group" aria-labelledby="quando" className="mt-1.5 grid grid-cols-2 gap-1.5">
            {[[true, 'Agora'], [false, 'Escolher horário']].map(([v, l]) => (
              <button key={l} type="button" disabled={sending} aria-pressed={agora === v} onClick={() => { setAgora(v); if (!v && !quando) setQuando(localInput(new Date(Date.now() + 3600e3))) }}
                className={`h-11 rounded-xl border text-[13px] font-semibold ${agora === v ? 'border-navy bg-navy text-paper' : 'border-navy/20'}`}>{l}</button>
            ))}
          </div>
          {!agora && <input type="datetime-local" aria-label="Horário" className={`${field} mt-2`} value={quando} disabled={sending} onChange={(e) => setQuando(e.target.value)} />}

          <button type="button" disabled={!ready} onClick={send} className={`${pill} mt-5 h-12 w-full bg-signal text-[15px] text-paper`}>{label}</button>
          {sending && <p className="mt-2 text-[13px] text-navy/70">Deixe esta tela aberta até terminar o envio.</p>}
          <p className="mt-2 min-h-[1.25rem] text-[13px] font-semibold" aria-live="polite" data-n="msg">{msg}</p>

          {data.envios.length > 0 && (
            <section aria-label="Enviados" className="mt-4">
              <p className={kicker}>Enviados</p>
              <ul className="mt-2 flex flex-col gap-2">{data.envios.map((e) => <Sent key={e.id} e={e} brand={brands[e.brand]} onChange={load} />)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  )
}
