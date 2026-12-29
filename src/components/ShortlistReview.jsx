import { Link } from 'react-router'
import { VerClipe } from './Clipe'

const number = (value) => value == null ? 'Não disponível' : new Intl.NumberFormat('pt-BR').format(value)
const date = (iso) => new Date(iso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short' })
const button = 'rounded-full px-4 py-3 text-[12px] font-bold disabled:opacity-50'
const labels = { pendente: 'Pendente', aprovada: 'Aprovada para planejar', descartada: 'Descartada' }

export default function ShortlistReview({ task, brand, busy, message, onReview }) {
  const report = task.shortlist
  const count = (decision) => report.referencias.filter((ref) => ref.decisao === decision).length
  return (
    <div className="px-4 sm:px-6 pt-5 pb-10 max-w-3xl">
      <Link to="/admin" className="inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-4">← Hoje</Link>
      <p className="mt-5 text-[12px] font-semibold text-navy/70">{brand?.name ?? 'Pesquisa de referências'}</p>
      <h1 className="mt-1 text-[24px] font-extrabold leading-tight">Revisar ideias</h1>
      <p className="mt-2 text-[15px] font-semibold break-words">{task.title}</p>
      <p className="mt-1 text-[13px] text-navy/70">Tema: {report.tema}</p>
      <p className="mt-3 text-[13px] leading-relaxed text-navy/70">Abra a referência, veja o vídeo e aprove as ideias que quer levar para o planejamento. A aprovação aqui seleciona a ideia; a aprovação do cliente vem depois.</p>
      <p className="mt-2 rounded-xl bg-navy/5 p-3 text-[12px] leading-relaxed">Métricas públicas do TikTok, ordenadas por visualizações. As adaptações são propostas; o computador não analisou o vídeo nem o áudio. Referências antigas podem aparecer no ranking.</p>
      <p className="mt-3 text-[13px]" data-review-counts>{count('pendente')} pendentes · {count('aprovada')} aprovadas · {count('descartada')} descartadas</p>
      <p className="mt-1 text-[12px] text-navy/70">{report.totalConsultado} consultadas · {report.falhas} sem métricas verificáveis</p>
      <p className="mt-3 min-h-5 text-[13px] font-semibold" role="status">{message}</p>
      <ol className="mt-2 space-y-4">
        {report.referencias.map((ref, index) => (
          <li key={ref.id} data-reference={ref.id} className="rounded-2xl border border-navy/[0.07] bg-white p-4">
            <p className="text-[12px] font-bold text-navy/70" data-decision>{labels[ref.decisao]}</p>
            <h2 className="mt-1 text-[18px] font-bold leading-snug break-words">{index + 1}. {ref.ideia}</h2>
            <a href={ref.url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex rounded-full bg-navy px-4 py-3 text-[13px] font-bold text-paper">Abrir referência ↗</a>
            <div><VerClipe link={ref.url} /></div>
            <p className="mt-2 text-[12px] text-navy/70 break-all">{ref.url}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-[12px]">
              {[['Visualizações', ref.views], ['Curtidas', ref.likes], ['Comentários', ref.comments], ['Compartilhamentos', ref.shares]].map(([label, value]) => (
                <div key={label}><dt className="text-navy/70">{label}</dt><dd className="mt-0.5 font-bold tabular-nums">{number(value)}</dd></div>
              ))}
            </dl>
            <p className="mt-3 text-[12px] text-navy/70">Coletadas em {date(ref.coletadoEm)} · horário de Brasília</p>
            {ref.publicadoEm && <p className="mt-1 text-[12px] text-navy/70">Publicado em {ref.publicadoEm.slice(6, 8)}/{ref.publicadoEm.slice(4, 6)}/{ref.publicadoEm.slice(0, 4)}</p>}
            <h3 className="mt-4 text-[12px] font-bold uppercase tracking-wide">Proposta de adaptação</h3>
            <p className="mt-1 text-[14px] leading-relaxed break-words">{ref.adaptacao}</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" disabled={busy || ref.decisao === 'aprovada'} onClick={() => onReview(task.id, ref.id, 'aprovada')} className={`${button} bg-signal text-paper`}>Aprovar ideia</button>
              <button type="button" disabled={busy || ref.decisao === 'descartada'} onClick={() => onReview(task.id, ref.id, 'descartada')} className={`${button} border border-navy/20`}>Descartar</button>
              {ref.decisao !== 'pendente' && <button type="button" disabled={busy} onClick={() => onReview(task.id, ref.id, 'pendente')} className={`${button} underline`}>Desfazer decisão</button>}
            </div>
            {ref.decididoEm && <p className="mt-2 text-[12px] text-navy/70">Decisão salva em {date(ref.decididoEm)}</p>}
          </li>
        ))}
      </ol>
    </div>
  )
}
