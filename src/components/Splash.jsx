import Wordmark from './Wordmark'

// First paint while the session is checked.
export default function Splash() {
  return (
    <main className="min-h-dvh bg-navy grid place-items-center" aria-busy="true" aria-label="Carregando">
      <Wordmark size={48} className="animate-pulse" />
    </main>
  )
}
