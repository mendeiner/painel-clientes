// Post / recording detail: placeholder inside the shell. Real content in step 1.6.
import { Link, useParams } from 'react-router'
import { api } from '../lib/api'
import { useApi } from '../lib/useApi'

function PageHead({ kicker, title }) {
  return (
    <div className="px-5 pt-6 pb-4">
      <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50">{kicker}</p>
      <h1 className="font-body font-extrabold text-[28px] leading-tight tracking-tight mt-1">{title}</h1>
    </div>
  )
}

function Soon({ children, error }) {
  return (
    <div className="mx-5 rounded-2xl border-2 border-dashed border-navy/15 px-5 py-8 text-center">
      {error ? <p className="text-sm text-signal font-semibold">{error.message}</p> : <p className="text-sm text-navy/70 leading-relaxed">{children}</p>}
      <p className="mt-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-navy/35">Conteúdo completo na etapa 1.6</p>
    </div>
  )
}

export function Detalhe({ kind }) {
  const { id } = useParams()
  const { data, error } = useApi(() => api.item(id), [id])
  return (
    <>
      <div className="px-5 pt-4">
        <Link to="/semana" className="text-[10px] font-semibold uppercase tracking-[0.2em] text-navy/50">← Voltar</Link>
      </div>
      <PageHead kicker={kind === 'post' ? 'Post' : 'Gravação'} title={data ? data.item.title : '…'} />
      <Soon error={error}>{data ? 'Detalhes, legenda, links e botão de WhatsApp.' : 'Carregando…'}</Soon>
    </>
  )
}
