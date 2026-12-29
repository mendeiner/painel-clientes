// 6.9.2.7.4 + 6.9.2.2 inside Planejamento, one brand at a time, Bruno's only (nothing goes to Notion or to a client):
//   Links guardados  what Bruno found alone (Instagram included). It waits here and is offered when a new piece is opened.
//   Perfis           who the PC reads ahead every day: paste the profile's link, pause, remove.
import { useState } from 'react'
import { api, newSendKey } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import { VerClipe } from './Clipe'
import { card } from './HojeExtras'

const REDE = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', pinterest: 'Pinterest', drive: 'Drive', outro: 'Link' }
const btn = 'inline-flex items-center justify-center rounded-xl h-11 px-4 text-[13px] font-semibold whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'
const small = 'inline-flex min-h-11 items-center text-[13px] font-semibold text-navy/70 underline underline-offset-2 disabled:opacity-50'
const field = 'w-full min-w-0 rounded-xl border border-navy/15 bg-white px-3 h-11 text-[16px] sm:text-[14px] text-navy placeholder:text-navy/50 focus:outline-none focus:border-navy'
const RED = 'text-[#C8102E]'
const FIRST = 4

export const linkPiece = (g, brand, semana) => ({ id: newSendKey().slice(0, 16), brand, semana, formato: 'reel', ideia: g.nota?.replace(/\s+/g, ' ').slice(0, 120) ?? '', nota: null, link: g.link, origem: `link:${g.id}`, dia: null, hora: null, material: null })
const paste = (s) => (/^https?:\/\//i.test(s) || !s ? s : `https://${s}`)

/** One action at a time: busy, the error, and the page read again after. */
function useAct(reload) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const act = async (fn, texts = {}) => {
    setBusy(true)
    setErr('')
    try { await fn(); await reload(); return true } catch (x) { setErr(texts[x.field] ?? x.message); return false } finally { setBusy(false) }
  }
  return { busy, err, act }
}

export function Guardados({ data, brand, canUse, onUse, reload }) {
  const list = data.guardados.filter((g) => g.brand === brand.key).sort((a, b) => a.usada - b.usada)
  const [link, setLink] = useState('')
  const [nota, setNota] = useState('')
  const [all, setAll] = useState(false)
  const { busy, err, act } = useAct(reload)
  const add = async (e) => {
    e.preventDefault()
    if (await act(() => api.adminGuardar(brand.key, paste(link.trim()), nota.trim() || null), { link: 'Use um link do Instagram, TikTok, YouTube, Pinterest ou Google Drive.', text: 'A nota pode ter até 300 letras.' })) { setLink(''); setNota('') }
  }
  return (
    <section aria-label="Links guardados" className="mt-5">
      <h2 className="text-[18px] font-extrabold leading-tight">Links guardados</h2>
      <p className="text-[12px] leading-snug text-navy/70">Viu algo bom? Cole aqui. Ele aparece quando você criar uma peça.</p>
      <form onSubmit={add} aria-label="Colar link" className="mt-2 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
        <input aria-label="Link" inputMode="url" autoCapitalize="none" className={field} value={link} maxLength={500} onChange={(e) => setLink(e.target.value)} placeholder="Colar link do Instagram, TikTok…" />
        <input aria-label="Nota" className={field} value={nota} maxLength={300} onChange={(e) => setNota(e.target.value)} placeholder="O que gostou nele? (opcional)" />
        <button type="submit" disabled={busy || !link.trim()} className={`${btn} bg-navy text-paper`}>Guardar</button>
      </form>
      {err && <p role="alert" className={`mt-1.5 text-[13px] font-semibold ${RED}`}>{err}</p>}
      {list.length > 0 && (
        <ul className={`${card} mt-2 divide-y divide-navy/[0.07] px-3.5`} aria-label="Guardados">
          {(all ? list : list.slice(0, FIRST)).map((g) => (
            <li key={g.id} data-guardado={g.id} className="py-2">
              <a href={g.link} target="_blank" rel="noreferrer" className="flex min-h-11 items-center text-[13px] leading-snug"><span><span className="font-semibold">{g.nota ?? 'Sem nota'}</span> <span className="whitespace-nowrap text-navy/70">{REDE[g.rede]} ↗</span></span></a>
              <VerClipe link={g.link} />
              <div className="flex items-center gap-x-4">
                {g.usada ? <span className="inline-flex min-h-11 items-center text-[13px] font-semibold text-[#0B6B48]">Já está no plano ✓</span>
                  : canUse && <button type="button" onClick={() => onUse(g)} className={small}>Usar numa semana</button>}
                <button type="button" disabled={busy} aria-label={`Apagar o link: ${g.nota ?? REDE[g.rede]}`} onClick={() => act(() => api.adminGuardarApagar(g.id))} className={small}>Apagar</button>
              </div>
            </li>
          ))}
          {!all && list.length > FIRST && <li><button type="button" onClick={() => setAll(true)} className="h-11 w-full text-[13px] font-semibold text-navy/70">Ver todos ({list.length})</button></li>}
        </ul>
      )}
    </section>
  )
}

function state(p) {
  if (!p.ativo) return 'Pausado'
  if (p.erro) return `${p.erro}${p.lido ? ` Última leitura boa: ${shortWhen(p.lido)}.` : ''}`
  return p.lido ? `Lido ${shortWhen(p.lido)}${p.videos !== null ? ` · ${p.videos} ${p.videos === 1 ? 'vídeo' : 'vídeos'}` : ''}` : 'O computador lê na próxima vez'
}

export function Perfis({ data, brand, reload }) {
  const list = data.perfis.filter((p) => p.brand === brand.key)
  const [link, setLink] = useState('')
  const { busy, err, act } = useAct(reload)
  const add = async (e) => {
    e.preventDefault()
    if (await act(() => api.adminPerfil(brand.key, paste(link.trim())), { link: 'Cole o link da página do perfil no YouTube, TikTok ou Instagram, não o de um vídeo.' })) setLink('')
  }
  return (
    <details className="mt-3" data-perfis>
      <summary className="inline-flex min-h-11 cursor-pointer list-none items-center text-[13px] font-semibold text-navy/70 underline underline-offset-2">Perfis que o computador acompanha ({list.length})</summary>
      <p className="max-w-lg text-[12px] leading-snug text-navy/70">Uma vez por dia ele olha os vídeos novos destes perfis. A busca de memes usa esta lista.</p>
      <form onSubmit={add} aria-label="Adicionar perfil" className="mt-2 flex max-w-lg gap-2">
        <input aria-label="Link do perfil" inputMode="url" autoCapitalize="none" className={field} value={link} maxLength={300} onChange={(e) => setLink(e.target.value)} placeholder="youtube.com/@perfil" />
        <button type="submit" disabled={busy || !link.trim()} className={`${btn} bg-navy text-paper`}>Adicionar</button>
      </form>
      {err && <p role="alert" className={`mt-1.5 text-[13px] font-semibold ${RED}`}>{err}</p>}
      {list.length > 0 && (
        <ul className={`${card} mt-2 max-w-lg divide-y divide-navy/[0.07] px-3.5`} aria-label="Perfis">
          {list.map((p) => (
            <li key={p.id} data-perfil={p.id} className="py-2">
              <a href={p.link} target="_blank" rel="noreferrer" className={`flex min-h-11 items-center gap-1.5 text-[13px] font-semibold ${p.ativo ? '' : 'text-navy/70'}`}><span className="break-all">{p.nome}</span> <span className="font-medium text-navy/70">{REDE[p.rede]} ↗</span></a>
              <p className={`text-[12px] leading-snug ${p.ativo && p.erro ? RED : 'text-navy/70'}`}>{state(p)}</p>
              <div className="flex gap-x-4">
                <button type="button" disabled={busy} aria-label={`${p.ativo ? 'Pausar' : 'Voltar a ler'} ${p.nome}`} onClick={() => act(() => api.adminPerfilAtivo(p.id, !p.ativo))} className={small}>{p.ativo ? 'Pausar' : 'Voltar a ler'}</button>
                <button type="button" disabled={busy} aria-label={`Remover ${p.nome}`} onClick={() => act(() => api.adminPerfilApagar(p.id))} className={small}>Remover</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </details>
  )
}
