// The admin's sheet: from the bottom on the phone, a box in the middle on the computer. Esc, "Fechar" and a tap outside close it.
import { useEffect } from 'react'

export default function Sheet({ label, wide = false, onClose, children }) {
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [onClose])
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy/40 sm:items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={label} onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-3xl bg-paper text-navy sm:rounded-3xl ${wide ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}>
        <div className="flex shrink-0 items-center justify-between pl-4 pr-2 pt-3 sm:pl-6">
          <p className="text-[17px] font-extrabold">{label}</p>
          <button type="button" onClick={onClose} className="inline-flex h-11 items-center px-3 text-[13px] font-semibold text-navy/70">Fechar</button>
        </div>
        {children}
      </div>
    </div>
  )
}
