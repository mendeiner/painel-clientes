import { useEffect, useState } from 'react'
import AsterMark from './components/AsterMark'

// Step 0.4 placeholder: proves the build, the brand and the dev proxy to PHP.
// Real routes arrive in step 1.5.
export default function App() {
  const [api, setApi] = useState('verificando…')

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}api/health.php`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d) => setApi(d.ok ? `ok · PHP ${d.php}` : 'erro'))
      .catch(() => setApi('sem conexão com a API'))
  }, [])

  return (
    <main className="min-h-screen flex flex-col items-center justify-center gap-6 px-6 text-center">
      <AsterMark size={56} color="#FE214D" />
      <h1 className="font-display text-4xl tracking-tight uppercase">
        brunoedita<span className="text-signal">.</span> painel
      </h1>
      <p className="font-editorial italic text-paper/70">Em construção.</p>
      <p className="font-body text-[10px] tracking-widest uppercase text-paper/40">API: {api}</p>
    </main>
  )
}
