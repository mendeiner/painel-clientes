// The brunoedita logo: lowercase Montserrat Black, tight, with a round signal-red dot.
//   stacked → "bruno / edita●" (as in the brand logo): PIN and message screens
//   inline  → "brunoedita●": the compact app header
export default function Wordmark({ variant = 'stacked', size = 44, className = '' }) {
  const dot = (
    <span
      aria-hidden="true"
      className="inline-block rounded-full bg-signal align-baseline"
      style={{ width: '0.25em', height: '0.25em', marginLeft: '0.04em' }}
    />
  )
  const base = 'font-body font-black lowercase tracking-[-0.045em] text-paper select-none'
  if (variant === 'inline') {
    return (
      <span className={`${base} leading-none ${className}`} style={{ fontSize: size }} aria-label="brunoedita.">
        brunoedita{dot}
      </span>
    )
  }
  return (
    <span className={`${base} inline-flex flex-col leading-[0.84] ${className}`} style={{ fontSize: size }} aria-label="brunoedita.">
      <span>bruno</span>
      <span>edita{dot}</span>
    </span>
  )
}
