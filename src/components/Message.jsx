// Full-screen message on navy: landing (no link), 404, access suspended, offline.
import Wordmark from './Wordmark'

export default function Message({ kicker, title, children, action }) {
  return (
    <main className="min-h-dvh bg-navy text-paper flex flex-col px-7 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(2rem,env(safe-area-inset-bottom))]">
      <div><Wordmark size={40} /></div>
      <section className="flex-1 flex flex-col justify-center max-w-sm">
        {kicker && <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper/60">{kicker}</p>}
        <h1 className="font-body font-extrabold text-[34px] leading-[1.05] tracking-tight mt-3">{title}</h1>
        <div className="mt-5 text-[15px] leading-relaxed text-paper/80">{children}</div>
        {action && <div className="mt-8">{action}</div>}
      </section>
    </main>
  )
}

export function PillLink({ href, to, children, onClick }) {
  const cls = 'inline-flex items-center gap-2 rounded-full bg-signal text-paper px-6 h-12 font-body text-sm font-semibold uppercase tracking-[0.14em] active:scale-[0.98] transition'
  if (onClick) return <button type="button" onClick={onClick} className={cls}>{children}</button>
  return <a href={href || to} className={cls}>{children}</a>
}
