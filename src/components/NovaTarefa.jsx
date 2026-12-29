// "Criar tarefa" (Revisão semanal): something Bruno does by hand. It shows in Hoje, under "Suas tarefas", until he taps Feito.
import { useState } from 'react'
import { api } from '../lib/api'
import BrandLogo from './BrandLogo'

const label = 'text-[12px] font-semibold text-navy/70'

/** start = { title, brand, post }: what it was opened from. */
export default function NovaTarefa({ brands, start = {}, onClose, onCreated }) {
  const [title, setTitle] = useState(start.title ?? '')
  const [brand, setBrand] = useState(start.brand ?? null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      const r = await api.adminTarefa({ tipo: 'outro', manual: true, title: title.trim(), post: start.post ?? null, passos: [title.trim()], brand })
      onCreated(r.task)
    } catch (x) {
      setErr(x.message || 'Não deu para criar. Confira e tente de novo.')
      setBusy(false)
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-navy/40" onClick={onClose}>
      <form role="dialog" aria-modal="true" aria-label="Nova tarefa" onSubmit={save} onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-paper px-4 sm:px-6 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-navy">
        <div className="flex items-center justify-between">
          <p className="text-[18px] font-extrabold">Nova tarefa</p>
          <button type="button" onClick={onClose} className="-my-2 -mr-2 inline-flex h-11 items-center px-2 text-[13px] font-semibold text-navy/70">Fechar</button>
        </div>
        <p className="mt-1 text-[13px] text-navy/70">Fica em Hoje até você tocar em Feito.</p>
        <label className="block mt-4"><span className={label}>O que fazer</span>
          <input className="mt-1.5 w-full rounded-xl border border-navy/15 bg-paper px-3 py-2.5 text-[16px] text-navy placeholder:text-navy/35 focus:outline-none focus:border-navy"
            value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} placeholder="Ex.: conferir a capa do Reel" /></label>
        {brands.length > 0 && <>
          <p className={`${label} mt-4`}>Cliente (opcional)</p>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {brands.map((b) => (
              <button key={b.key} type="button" aria-pressed={brand === b.key} onClick={() => setBrand(brand === b.key ? null : b.key)}
                className={`h-11 rounded-full px-3 text-[12.5px] font-semibold border inline-flex items-center gap-1.5 ${brand === b.key ? 'bg-navy text-paper border-navy' : 'border-navy/20'}`}>
                <BrandLogo brand={b} size={18} />{b.name}
              </button>
            ))}
          </div>
        </>}
        {err && <p className="mt-3 text-[13px] text-signal" role="alert">{err}</p>}
        <button type="submit" disabled={!title.trim() || busy}
          className="mt-5 inline-flex h-12 w-full items-center justify-center rounded-xl bg-signal px-4 text-[13px] font-semibold text-paper transition active:scale-[0.98] disabled:opacity-50">{busy ? 'Criando…' : 'Criar tarefa'}</button>
      </form>
    </div>
  )
}
