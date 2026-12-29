// "Revisar ideias": the references the computer collected for one task, approved or discarded one by one. Opened from "Suas tarefas" in Hoje.
import { useEffect, useState } from 'react'
import { Link, Navigate, useOutletContext, useParams, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import ShortlistReview from '../components/ShortlistReview'

/** The Tarefas page left on 2026-12-28; its old links (a notification, a saved address) still arrive somewhere useful. */
export function TarefasAntiga() {
  const id = useSearchParams()[0].get('revisar')
  return <Navigate to={id ? `/admin/revisar/${encodeURIComponent(id)}` : '/admin/precisa'} replace />
}

export default function Revisar() {
  const { id } = useParams()
  const ctx = useOutletContext() ?? {}
  const [task, setTask] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const load = () => { setError(''); api.adminTarefaDetalhe(id).then((d) => setTask(d.task), (e) => setError(e.message || 'Não foi possível carregar agora.')) }
  useEffect(() => { setTask(null); load() }, [id])

  const review = async (_, reference, decision) => {
    setBusy(true)
    setMsg('')
    try {
      setTask((await api.adminRevisarReferencia(id, reference, decision)).task)
      setMsg(decision === 'pendente' ? 'Decisão desfeita.' : 'Decisão salva.')
      ctx.reloadHoje?.()
    } catch (e) {
      setMsg(e.message || 'Não foi possível salvar. Tente de novo.')
    } finally {
      setBusy(false)
    }
  }
  if (task?.shortlist) return <ShortlistReview task={task} brand={ctx.hoje?.brands.find((b) => b.key === task.brand)} busy={busy} message={msg} onReview={review} />
  return (
    <div className="px-4 sm:px-6 pt-5">
      <Link to="/admin" className="inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-4">← Hoje</Link>
      {error ? <p className="mt-3 rounded-xl bg-signal/10 px-4 py-3 text-[13px]" role="alert">{error} <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button></p>
        : <p className="mt-3 text-[13px] text-navy/70">{task ? 'Esta tarefa não tem referências para revisar.' : 'Carregando…'}</p>}
    </div>
  )
}
