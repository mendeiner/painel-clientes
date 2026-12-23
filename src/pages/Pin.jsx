// /c/:token: the client's private link. Asks the 4-digit PIN, then goes to /semana.
// /a/:token (admin): Bruno's own link (step 3.6): same screen, logs in to admin.php, then goes to /admin.
// / (code, step 1.13): the ONE login address for every client: a 6-digit code, then /semana.
import { useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { useSession } from '../lib/session'
import { waLink } from '../lib/whatsapp'
import Wordmark from '../components/Wordmark'
import Splash from '../components/Splash'
import Install from './Install'
import { isStandalone } from '../lib/device'
import { pointManifest } from '../lib/pwa'
import { api } from '../lib/api'

const lockKey = (t) => (t ? `painel_lock_${t.slice(0, 8)}` : 'painel_lock_codigo')

function readLock(token) {
  try { const v = Number(sessionStorage.getItem(lockKey(token))); return v > Date.now() ? v : 0 } catch { return 0 }
}
function fmtWait(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

export default function Pin({ admin = false, code = false }) {
  const LEN = code ? 6 : 4
  const params0 = useParams()
  const token = code ? '' : (params0.token || '')
  const { status, login, loginCode } = useSession()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [shake, setShake] = useState(0)
  const [lockedUntil, setLockedUntil] = useState(() => readLock(token))
  const [now, setNow] = useState(Date.now())
  const submitting = useRef(false)

  const locked = lockedUntil > now
  useEffect(() => {
    if (!lockedUntil) return
    const t = setInterval(() => {
      setNow(Date.now())
      if (Date.now() >= lockedUntil) { setLockedUntil(0); setError(null) }
    }, 1000)
    return () => clearInterval(t)
  }, [lockedUntil])

  const submit = useCallback(async (value) => {
    if (submitting.current) return
    submitting.current = true
    setBusy(true)
    setError(null)
    try {
      if (admin) {
        await api.adminLogin(token, value)
        navigate('/admin', { replace: true })
      } else if (code) {
        await loginCode(value)
        navigate('/semana', { replace: true })
      } else {
        await login(token, value)
        navigate('/semana', { replace: true })
      }
    } catch (e) {
      setPin('')
      setShake((n) => n + 1)
      if (e.code === 'bloqueado') {
        const until = Date.now() + (e.retryAfter || 900) * 1000
        try { sessionStorage.setItem(lockKey(token), String(until)) } catch { /* ignore */ }
        setLockedUntil(until)
        setNow(Date.now())
        setError({ kind: 'lock' })
      } else if (e.code === 'codigo_invalido') {
        setError({ kind: 'pin', text: 'Código incorreto. Confira e tente de novo.' })
      } else if (e.code === 'acesso_suspenso') {
        setError({ kind: 'other', text: 'Este acesso está desativado. Fale com o Bruno.' })
      } else if (e.code === 'pin_invalido') {
        setError({ kind: 'pin', text: e.triesLeft === 1 ? 'PIN incorreto. Resta 1 tentativa.' : `PIN incorreto. Restam ${e.triesLeft} tentativas.` })
      } else {
        setError({ kind: 'other', text: e.message })
      }
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }, [admin, code, login, loginCode, navigate, token])

  const press = useCallback((d) => {
    if (busy || locked) return
    setError((er) => (er?.kind === 'lock' ? er : null))
    setPin((p) => (p.length >= LEN ? p : p + d))
  }, [busy, locked, LEN])

  // last digit typed → send it (once).
  useEffect(() => { if (pin.length === LEN) submit(pin) }, [pin, submit, LEN])

  const back = useCallback(() => { if (!busy && !locked) setPin((p) => p.slice(0, -1)) }, [busy, locked])

  useEffect(() => { pointManifest(code ? null : token, admin) }, [code, token, admin]) // installing from here keeps this link (R1); code → "/"

  // Bruno's installed icon opens /a/<token>: already logged in → straight to the Pedidos page.
  const [adminChecked, setAdminChecked] = useState(!admin)
  useEffect(() => {
    if (!admin) return undefined
    let alive = true
    api.admin().then(() => alive && navigate('/admin', { replace: true })).catch(() => alive && setAdminChecked(true))
    return () => { alive = false }
  }, [admin, navigate])

  // Physical keyboard (computer) works too.
  useEffect(() => {
    const onKey = (e) => {
      if (/^\d$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') back()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press, back])

  if (admin ? !adminChecked : status === 'loading') return <Splash />
  // ?instalar=1: the install help, shown ON this address so the installed icon keeps the client's link (R1).
  // Bruno's link (admin) ignores the client session.
  if (!admin && status === 'in') return params.has('instalar') && !isStandalone() ? <Install /> : <Navigate to="/semana" replace />
  if (!code && !/^[A-Za-z0-9]{1,64}$/.test(token)) return <Navigate to="/" replace />

  return (
    <main className="min-h-dvh bg-navy text-paper flex flex-col items-center px-6 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <Wordmark size={40} className="mt-2" />

      <section className="flex-1 flex flex-col items-center justify-center w-full max-w-xs">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper/60">{admin ? 'Pedidos dos clientes' : 'Área do cliente'}</p>
        <h1 className="font-body font-extrabold text-[30px] leading-tight tracking-tight mt-3">{code ? 'Digite seu código' : 'Digite seu PIN'}</h1>
        {code && <p className="text-sm text-paper/70 mt-2 text-center">O código de 6 dígitos que o Bruno te mandou.</p>}

        <div
          key={shake}
          className={`flex ${code ? 'gap-3.5' : 'gap-5'} mt-9 ${shake ? 'animate-shake' : ''}`}
          role="status"
          aria-label={`${pin.length} de ${LEN} dígitos`}
        >
          {Array.from({ length: LEN }, (_, i) => (
            <span
              key={i}
              className={`h-4 w-4 rounded-full border-2 transition-all duration-150 ${
                i < pin.length ? 'bg-signal border-signal scale-110' : 'border-paper/50'
              } ${busy ? 'animate-pulse' : ''}`}
            />
          ))}
        </div>

        <div className="h-14 mt-5 flex items-start justify-center text-center" aria-live="polite">
          {locked ? (
            <p className="text-sm leading-snug">
              <span className="text-signal font-semibold">Muitas tentativas.</span><br />
              <span className="text-paper/70">Tente de novo em <b className="text-paper tabular-nums">{fmtWait(lockedUntil - now)}</b></span>
            </p>
          ) : error ? (
            <p className="text-sm text-signal font-semibold leading-snug">{error.text}</p>
          ) : null}
        </div>

        <div className={`grid grid-cols-3 gap-x-6 gap-y-4 mt-2 ${locked ? 'opacity-30 pointer-events-none' : ''}`}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <Key key={d} onClick={() => press(d)} disabled={busy || locked}>{d}</Key>
          ))}
          <span />
          <Key onClick={() => press('0')} disabled={busy || locked}>0</Key>
          <button
            type="button"
            onClick={back}
            disabled={busy || locked || !pin}
            aria-label="Apagar"
            className="h-[72px] w-[72px] rounded-full grid place-items-center text-paper/70 active:bg-paper/10 disabled:opacity-0 transition"
          >
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 5h11a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H9l-6-7 6-7Z" /><path d="m12 9 6 6m0-6-6 6" />
            </svg>
          </button>
        </div>
      </section>

      {!admin && <a
        href={waLink(code ? 'Oi Bruno, preciso do meu código do painel.' : 'Oi Bruno, preciso de ajuda para entrar no painel.')}
        className="text-xs uppercase tracking-[0.18em] text-paper/60 hover:text-paper py-3"
      >
        {code ? 'Esqueceu o código?' : 'Esqueceu o PIN?'} <span className="text-paper underline underline-offset-4 decoration-signal">Fale com o Bruno</span>
      </a>}
    </main>
  )
}

function Key({ children, ...props }) {
  return (
    <button
      type="button"
      {...props}
      className="h-[72px] w-[72px] rounded-full bg-paper/[0.07] border border-paper/10 font-body text-[28px] font-semibold tabular-nums
                 active:bg-signal active:border-signal active:scale-95 transition duration-100 select-none disabled:opacity-60"
    >
      {children}
    </button>
  )
}
