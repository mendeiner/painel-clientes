// Search everything in the admin (Ctrl K, "/" or the magnifier): pages, brands and every post on the board.
//   Only reads: the board is asked once when the box opens. A post opens its own page, a brand opens it filtered.
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import BrandLogo from './BrandLogo'

const plain = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export default function AdminSearch({ pages, onClose }) {
  const [q, setQ] = useState('')
  const [board, setBoard] = useState(null)
  const [failed, setFailed] = useState(false)
  const [at, setAt] = useState(0)
  const nav = useNavigate()
  const list = useRef(null)
  useEffect(() => {
    let alive = true
    api.adminBoard().then((b) => alive && setBoard(b), () => alive && setFailed(true))
    const before = document.activeElement
    return () => { alive = false; before?.focus?.() }
  }, [])

  const rows = useMemo(() => {
    const words = plain(q).split(/\s+/).filter(Boolean)
    const hit = (s) => words.every((w) => plain(s).includes(w))
    const out = pages.filter(([, name]) => hit(name)).map(([to, name]) => ({ key: to, group: 'Páginas', title: name, to }))
    if (!words.length || !board) return out
    const brands = Object.fromEntries(board.brands.map((b) => [b.key, b]))
    for (const b of board.brands) if (hit(b.name)) out.push({ key: b.key, group: 'Marcas', title: b.name, sub: 'Ver só esta marca no quadro', brand: b, to: `/admin/quadro?marca=${b.key}` })
    const posts = board.columns.flatMap((c) => c.items).filter((i) => hit(`${i.title} ${brands[i.brand]?.name ?? ''} ${i.status ?? ''} ${i.platforms.join(' ')}`))
    for (const i of posts.slice(0, 30)) {
      out.push({ key: i.id, group: 'Posts', title: i.title, sub: [brands[i.brand]?.name, i.status ?? 'Sem status', i.start && shortWhen(i.start)].filter(Boolean).join(' · '), brand: brands[i.brand], to: `/admin/item/${i.id}` })
    }
    return out
  }, [q, board, pages])
  const cur = Math.min(at, rows.length - 1)
  const go = (r) => { onClose(); nav(r.to) }
  const onKey = (e) => {
    if (e.key === 'Escape') onClose()
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      const n = Math.max(0, Math.min(rows.length - 1, cur + (e.key === 'ArrowDown' ? 1 : -1)))
      setAt(n)
      list.current?.querySelectorAll('[role="option"]')[n]?.scrollIntoView({ block: 'nearest' })
    } else if (e.key === 'Enter' && rows[cur]) go(rows[cur])
  }

  return (
    <div className="fixed inset-0 z-[60] bg-navy/50 flex justify-center items-start sm:pt-[12vh]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label="Buscar" onClick={(e) => e.stopPropagation()} onKeyDown={onKey}
        className="w-full sm:max-w-xl h-dvh sm:h-auto sm:max-h-[70vh] flex flex-col bg-white text-navy sm:rounded-2xl shadow-2xl overflow-hidden pt-[env(safe-area-inset-top)]">
        <div className="flex items-center gap-2 border-b border-navy/10 px-3">
          <input autoFocus type="text" role="combobox" aria-expanded="true" aria-controls="busca-lista" aria-label="Buscar"
            aria-activedescendant={rows[cur] ? `busca-${cur}` : undefined}
            value={q} onChange={(e) => { setQ(e.target.value); setAt(0) }} placeholder="Post, marca ou página"
            className="flex-1 min-w-0 h-14 bg-transparent px-2 text-[16px] font-medium placeholder:text-navy/50 focus:outline-none" />
          <button type="button" onClick={onClose} className="h-11 px-3 text-[13px] font-semibold text-navy/70">Fechar</button>
        </div>
        <ul id="busca-lista" ref={list} role="listbox" aria-label="Resultados" className="flex-1 overflow-y-auto p-2">
          {rows.map((r, i) => (
            <li key={r.key} role="presentation">
              {r.group !== rows[i - 1]?.group && <p className="px-3 pt-2 pb-1 text-[12px] font-semibold text-navy/65">{r.group}</p>}
              <div role="option" id={`busca-${i}`} aria-selected={i === cur} onClick={() => go(r)} onMouseMove={() => setAt(i)}
                className={`cursor-pointer flex items-center gap-3 min-h-11 rounded-xl px-3 py-2 ${i === cur ? 'bg-navy/[0.07]' : ''}`}>
                {r.brand && <BrandLogo brand={r.brand} size={24} />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{r.title}</span>
                  {r.sub && <span className="block truncate text-[12px] text-navy/65">{r.sub}</span>}
                </span>
              </div>
            </li>
          ))}
          {!rows.length && <li className="px-3 py-6 text-center text-[14px] text-navy/70">{failed ? 'Os posts não carregaram. Feche e tente de novo.' : board ? 'Nada encontrado.' : 'Procurando…'}</li>}
        </ul>
      </div>
    </div>
  )
}