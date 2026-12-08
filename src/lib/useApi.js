import { useEffect, useState } from 'react'
import { useSession } from './session'

// Loads fn() when deps change. A 401/403 sends the app back to the PIN / "desativado" screen.
export function useApi(fn, deps) {
  const { lost } = useSession()
  const [state, setState] = useState({ data: null, error: null, loading: true })
  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, error: null, loading: true }))
    fn()
      .then((data) => alive && setState({ data, error: null, loading: false }))
      .catch((error) => { if (!alive) return; lost(error); setState({ data: null, error, loading: false }) })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  return state
}
