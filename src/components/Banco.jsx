// 6.9.2.9 The bank of ideas as pictures: liked videos, saved links, pautas, memes and the clients' suggestions, all brands together.
//   Grade           the thumbnails, used by the Ideias page and by the window of Planejamento
//   EscolherIdeia   that window: opens when an empty slot is tapped; one tap on a picture and it goes into the slot
// Bruno's only (admin.php ?view=banco). A client's suggestion is only offered for that client.
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api'
import Sheet from './Sheet'

export const curto = (n) => (n == null ? null : n >= 1e6 ? `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace('.', ',').replace(',0', '')} mi` : n >= 1000 ? `${Math.round(n / 1000)} mil` : String(n))
export const vezesTexto = (v) => (v == null ? null : v >= 100 ? '100x+' : `${(v >= 10 ? Math.round(v) : v).toString().replace('.', ',')}x`)
const REDE = { instagram: 'Instagram', tiktok: 'TikTok', youtube: 'YouTube', pinterest: 'Pinterest', drive: 'Drive', outro: 'Link' }
export const DE = { video: 'Vídeo', meme: 'Meme', link: 'Link', pauta: 'Pauta', cliente: 'Cliente' }
const FILTROS = [['todas', 'Todas', () => true], ['memes', 'Memes', (i) => i.de === 'video' || i.de === 'meme'], ['links', 'Links', (i) => i.de === 'link'], ['pautas', 'Pautas', (i) => i.de === 'pauta'], ['cliente', 'Do cliente', (i) => i.de === 'cliente']]
const dm = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`
const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

/** Only these have a stored picture (admin.php?view=ideia_capa). */
export const comCapa = (origem) => /^(ideia|video|link|pauta):[0-9a-f]{16}$/.test(origem ?? '')

export function useBanco() {
  const [banco, setBanco] = useState(null)
  const [error, setError] = useState(false)
  const load = useCallback(() => { setError(false); return api.adminBanco().then(setBanco, () => setError(true)) }, [])
  useEffect(() => { load() }, [load])
  return { banco, error, load }
}

/** The picture of one idea. Without one (Instagram never gives it), its own words on a coloured tile. */
export function Miniatura({ i, className = '' }) {
  const [broken, setBroken] = useState(false)
  return i.capa && !broken
    ? <img src={api.adminIdeiaCapaUrl(i.origem)} alt="" loading="lazy" onError={() => setBroken(true)} className={`h-full w-full object-cover ${className}`} />
    : <span className={`flex h-full w-full flex-col justify-center gap-1 bg-navy px-2.5 text-paper ${className}`}><span className="text-[12px] font-semibold text-paper/70">{i.rede ? REDE[i.rede] : DE[i.de]}</span><span className="line-clamp-5 break-words text-[13px] font-bold leading-tight">{i.titulo}</span></span>
}

function uso(i, brands, brand) {
  const mine = i.usos.filter((u) => u.brand === brand)
  const u = (mine.length ? mine : i.usos).at(-1)
  return u && `Usada: ${mine.length && brand ? 'aqui' : brands.find((b) => b.key === u.brand)?.name ?? '?'}, ${dm(u.semana)}`
}

/** filtro inicial by the slot's format; brand = the one being planned (null on the Ideias page). */
export function Grade({ banco, brand = null, inicio = 'todas', onPick, children }) {
  const mine = banco.itens.filter((i) => brand === null || i.de !== 'cliente' || i.brand === brand)
  const [filtro, setFiltro] = useState(() => (mine.some(FILTROS.find(([k]) => k === inicio)[2]) ? inicio : 'todas'))
  const [q, setQ] = useState('')
  const has = FILTROS.filter(([k, , f]) => k === 'todas' || mine.some(f))
  const words = semAcento(q).split(/\s+/).filter(Boolean)
  const list = mine.filter(FILTROS.find(([k]) => k === filtro)[2]).filter((i) => words.every((w) => semAcento(`${i.titulo} ${i.nota ?? ''} ${i.autor ?? ''}`).includes(w)))
  if (brand !== null) list.sort((a, b) => a.usos.some((u) => u.brand === brand) - b.usos.some((u) => u.brand === brand))
  if (!mine.length) return children
  return (
    <>
      <div role="group" aria-label="Mostrar" className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {has.map(([k, l, f]) => <button key={k} type="button" aria-pressed={filtro === k} onClick={() => setFiltro(k)} className={`h-10 shrink-0 rounded-full border px-3.5 text-[13px] font-semibold ${filtro === k ? 'border-navy bg-navy text-paper' : 'border-navy/15 bg-white'}`}>{l} <span className="tabular-nums opacity-75">{mine.filter(f).length}</span></button>)}
      </div>
      {mine.length > 12 && <input type="search" aria-label="Procurar no banco" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Procurar" className="mt-2 h-11 w-full rounded-xl border border-navy/15 bg-white px-3 text-[16px] placeholder:text-navy/50 focus:border-navy focus:outline-none sm:text-[14px]" />}
      <ul aria-label="Banco de ideias" className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-x-2.5 gap-y-3.5 sm:grid-cols-[repeat(auto-fill,minmax(132px,1fr))]">
        {list.map((i) => {
          const used = uso(i, banco.brands, brand)
          return (
            <li key={i.origem}>
              <button type="button" data-origem={i.origem} onClick={() => onPick(i, list.map((x) => x.origem))} className="group block w-full rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy">
                <span className={`relative block aspect-[9/16] overflow-hidden rounded-xl bg-navy/[0.08] ${used ? 'opacity-55' : ''}`}>
                  <Miniatura i={i} />
                  {i.vezes >= 2 && <span className="absolute left-1.5 top-1.5 rounded-md bg-paper px-1.5 py-1 text-[12px] font-extrabold leading-none tabular-nums">{vezesTexto(i.vezes)}</span>}
                </span>
                <span className="mt-1.5 line-clamp-2 break-words text-[12px] font-semibold leading-snug">{i.nota && i.de === 'video' ? i.nota : i.titulo}</span>
                <span className="block truncate text-[12px] leading-snug text-navy/70">{used ?? (i.de === 'cliente' || i.de === 'pauta' ? `${DE[i.de]}: ${banco.brands.find((b) => b.key === i.brand)?.name ?? ''}` : i.autor ? `@${i.autor}` : i.rede ? REDE[i.rede] : DE[i.de])}</span>
              </button>
            </li>
          )
        })}
      </ul>
      {!list.length && <p className="mt-2 text-[13px] text-navy/70">Nada com essas palavras.</p>}
    </>
  )
}

/** An idea of the bank → the fields of a planned piece. The words are Bruno's: the caption is only a start to write over. */
export function pecaDaIdeia(i) {
  const mine = (i.de === 'video' && i.nota?.replace(/\s+/g, ' ').trim()) || ''
  return { ideia: (mine || i.titulo).slice(0, 120), nota: mine && mine.length <= 120 ? null : i.nota, link: i.link, origem: i.origem }
}

/** datas = the kept dates of that week, already ideas for this brand: { origem, quando, ideia, nota }. */
export function EscolherIdeia({ brand, formato, semana, datas, onPick, onWrite, onClose }) {
  const { banco, error, load } = useBanco()
  return (
    <Sheet wide label="Escolher uma ideia" onClose={onClose}>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-1 sm:px-6">
        <p className="mb-3 text-[13px] text-navy/70">Para <b className="font-semibold text-navy">{brand.name}</b>, {formato}, semana {semana}.</p>
        {datas.length > 0 && (
          <ul aria-label="Datas da semana" className="mb-3 flex flex-col gap-1.5">
            {datas.map((d) => <li key={d.origem}><button type="button" data-origem={d.origem} onClick={() => onPick({ ideia: d.ideia, nota: d.nota, link: null, origem: d.origem })} className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-navy/15 bg-white px-3 text-left text-[13px] font-semibold"><span className="shrink-0 tabular-nums text-navy/70">{d.quando}</span><span className="min-w-0 truncate">{d.ideia}</span></button></li>)}
          </ul>
        )}
        {error ? <p className="rounded-xl bg-signal/10 px-4 py-3 text-[13px]">Não foi possível abrir o banco agora. <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button></p>
          : !banco ? <div aria-busy="true" aria-label="Carregando" className="h-56 animate-pulse rounded-2xl bg-navy/[0.05]" />
            : <Grade banco={banco} brand={brand.key} inicio={formato === 'Meme' ? 'memes' : 'todas'} onPick={(i, shown) => onPick(pecaDaIdeia(i), shown)}>
              <p className="text-[13px] leading-snug">Seu banco ainda está vazio. Em <Link to="/admin/ideias" className="font-semibold underline underline-offset-2">Ideias</Link> você escolhe os vídeos de que gosta, e eles aparecem aqui.</p>
            </Grade>}
      </div>
      <div className="shrink-0 border-t border-navy/[0.08] px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
        <button type="button" onClick={onWrite} className="h-11 w-full rounded-xl border border-navy/20 bg-white text-[13px] font-semibold">Escrever sem referência</button>
      </div>
    </Sheet>
  )
}
