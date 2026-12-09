// "Avisos no celular" on /conta (step 3.3). Hidden when the server has push off (no VAPID keys).
// Permission is asked only after the tap on "Ativar avisos". Red is not used here (nothing needs attention).
import { useEffect, useState } from 'react'
import { api } from '../lib/api'
import { pushSupport, permission, currentSubscription, enablePush, disablePush } from '../lib/push'

const btn = 'inline-flex items-center justify-center rounded-full h-11 px-5 text-[12px] font-semibold uppercase tracking-[0.12em] whitespace-nowrap active:scale-[0.98] transition disabled:opacity-50'

const CLIENT_TEXT = 'Post esperando sua aprovação, lembrete 2 dias antes de cada gravação e o resumo da semana na segunda.'

// Bruno's "Pedidos" page (3.7) passes his own status and API calls; the client's Conta page uses the defaults.
export default function PushCard({
  status = null, text = CLIENT_TEXT,
  subscribe = api.pushSubscribe, unsubscribe = api.pushUnsubscribe, test = api.pushTest,
}) {
  const [fetched, setServer] = useState(null)     // {enabled, publicKey} | null while loading (client page only)
  const server = status ?? fetched
  const [sub, setSub] = useState(undefined)       // PushSubscription | null | undefined (checking)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const support = pushSupport()

  useEffect(() => {
    if (status) return undefined
    let alive = true
    api.pushStatus().then((s) => alive && setServer(s)).catch(() => alive && setServer({ enabled: false }))
    return () => { alive = false }
  }, [status])
  useEffect(() => {
    if (!server?.enabled || support !== 'ok') return
    let alive = true
    currentSubscription(server.publicKey).then((s) => alive && setSub(s)).catch(() => alive && setSub(null))
    return () => { alive = false }
  }, [server, support])

  if (!server?.enabled) return null

  const run = async (fn) => {
    setBusy(true)
    setNote('')
    try { await fn() } catch (e) {
      setNote(e.code === 'denied' ? 'Avisos bloqueados. Libere nas configurações do navegador para este site.'
        : e.code === 'default' ? 'Sem permissão ainda. Toque em "Ativar avisos" e escolha "Permitir".'
          : e.message || 'Não foi possível agora. Tente de novo.')
    } finally { setBusy(false) }
  }
  const ativar = () => run(async () => setSub(await enablePush(server.publicKey, subscribe)))
  const desativar = () => run(async () => { await disablePush(sub, unsubscribe); setSub(null); setNote('Avisos desativados neste celular.') })
  const testar = () => run(async () => {
    const r = await test()
    setNote(r.sent ? 'Aviso de teste enviado. Deve chegar em alguns segundos.' : 'Nenhum aparelho recebeu. Desative e ative de novo.')
  })

  return (
    <section className="mx-5 mt-5 rounded-2xl border border-navy/10 px-5 py-5" aria-label="Avisos no celular">
      <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-navy/50">Avisos no celular</p>
      <p className="text-[15px] font-semibold leading-snug mt-1.5">{text}</p>
      {support === 'ios_instalar' && (
        <p className="text-[13px] text-navy/70 leading-relaxed mt-3">
          No iPhone, os avisos só funcionam com o painel instalado: toque em Compartilhar → "Adicionar à Tela de Início" e abra o painel por lá.
        </p>
      )}
      {support === 'sem_suporte' && (
        <p className="text-[13px] text-navy/70 leading-relaxed mt-3">Este navegador não recebe avisos. Use o Chrome (Android) ou o painel instalado (iPhone).</p>
      )}
      {support === 'ok' && sub === null && permission() === 'denied' && (
        <p className="text-[13px] text-navy/70 leading-relaxed mt-3">Os avisos estão bloqueados neste celular. Libere nas configurações do navegador para este site.</p>
      )}
      {support === 'ok' && sub === null && permission() !== 'denied' && (
        <button type="button" onClick={ativar} disabled={busy} className={`${btn} bg-navy text-paper mt-4 w-full`}>
          {busy ? 'Ativando…' : 'Ativar avisos'}
        </button>
      )}
      {support === 'ok' && sub && (
        <>
          <p className="text-[13px] font-semibold text-navy mt-3">✓ Avisos ativados neste celular</p>
          <div className="flex flex-wrap gap-2.5 mt-3">
            <button type="button" onClick={testar} disabled={busy} className={`${btn} flex-[1_0_auto] bg-navy text-paper`}>Enviar um teste</button>
            <button type="button" onClick={desativar} disabled={busy} className={`${btn} flex-[1_0_auto] border border-navy/20 text-navy`}>Desativar</button>
          </div>
        </>
      )}
      {note && <p role="status" className="text-[12px] text-navy/70 leading-relaxed mt-3">{note}</p>}
    </section>
  )
}
