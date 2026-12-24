// The calendars' icons, the same on the admin and the client side.
// Icons with words, not dots (Bruno 2026-12-22: "ícones ao invés dessas bolinhas e escrever… eu me perco"; client too, 2026-12-23).
const PATHS = {
  post: <><rect x="4" y="4" width="16" height="16" rx="3" /><circle cx="9" cy="9.5" r="1.6" /><path d="m20 15-4.5-4.5L6 20" /></>,
  stories: <><rect x="7" y="3" width="10" height="18" rx="2.5" /><path d="M3 7v10M21 7v10" /></>,
  gravacao: <><rect x="3" y="6.5" width="12.5" height="11" rx="2.5" /><path d="m15.5 10.5 5-3v9l-5-3z" /></>,
  aprovar: <><circle cx="12" cy="12" r="8.5" /><path d="m8 12.3 2.8 2.7L16 9.6" /></>,
  data: <path d="m12 3.5 2.6 5.3 5.8.8-4.2 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z" />,
  agenda: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  conflito: <><path d="M12 4 2.8 19.5h18.4z" /><path d="M12 10v4.2" /><path d="M12 17.2v.1" /></>,
}
export default function CalIcon({ type, size = 14, className = '' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"
      strokeLinejoin="round" className={`shrink-0 ${className}`} aria-hidden="true">{PATHS[type]}</svg>
  )
}
