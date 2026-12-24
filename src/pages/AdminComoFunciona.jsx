// 6.9.3.8 "Como funciona": a post's way through the panel, one step at a time, each with the page where it happens.
import { Link } from 'react-router'
import { card } from '../components/HojeExtras'

const PASSOS = [
  ['Planejar', 'Uma vez por mês, cada marca ganha 1 Reel, 1 Meme e 1 Feed por semana. Tudo é rascunho: só você vê, até tocar em Mandar para o Notion.', '/admin/planejamento', 'Abrir o Planejamento'],
  ['Combinar', 'No rascunho dá para perguntar ao cliente se ele gosta da ideia, e mandar horários para ele escolher o da gravação.', '/admin/planejamento', null],
  ['Gravar', 'As gravações aparecem no Calendário. O cliente recebe um lembrete antes.', '/admin/calendario', 'Abrir o Calendário'],
  ['Editar', 'Ponha o link do vídeo no Drive e a legenda no post. O que o computador ou você têm a fazer fica em Tarefas.', '/admin/tarefas', 'Abrir as Tarefas'],
  ['Aprovar', 'Mude o status para Para aprovar: o cliente vê o vídeo no painel e aprova, ou pede ajuste. A resposta chega em Precisa de você.', '/admin/precisa', 'Abrir Precisa de você'],
  ['Publicar', 'Aprovado e com horário, o post vira Agendado. Se a data ou o vídeo mudar depois, ele volta para aprovação. Pausar segura qualquer post.', '/admin/quadro', 'Abrir o Quadro'],
  ['Medir', 'Os números do Instagram chegam sozinhos. O que foi melhor aparece no Planejamento do mês seguinte.', '/admin/desempenho', 'Abrir o Desempenho'],
]
const ROTINA = [
  ['Todo dia', 'Hoje mostra o que sai. Precisa de você mostra o que está parado, com o urgente primeiro.', '/admin'],
  ['Toda semana', 'Na Revisão semanal você passa por uma marca de cada vez e vê o que falta para a semana seguinte.', '/admin/revisao'],
  ['Todo mês', 'Até o dia 10, feche o Planejamento do mês seguinte.', '/admin/planejamento'],
]

export default function ComoFunciona() {
  return (
    <div className="max-w-[900px] px-4 pb-8 pt-4 sm:px-6">
      <h1 className="text-[22px] font-extrabold leading-tight tracking-tight">Como funciona</h1>
      <p className="mt-1 text-[14px] text-navy/70">O caminho de um post, da ideia aos números.</p>
      <ol className="mt-4 grid gap-3 sm:grid-cols-2" aria-label="Caminho de um post">
        {PASSOS.map(([nome, texto, to, abrir], n) => (
          <li key={nome} className={`${card} px-4 py-3`}>
            <h2 className="text-[15px] font-extrabold">{n + 1}. {nome}</h2>
            <p className="mt-1 text-[14px] leading-snug">{texto}</p>
            {abrir && <Link to={to} className="inline-flex min-h-11 items-center text-[13px] font-semibold underline underline-offset-2">{abrir}</Link>}
          </li>
        ))}
      </ol>
      <h2 className="mt-6 text-[16px] font-extrabold">Sua rotina</h2>
      <ul className={`${card} mt-2 divide-y divide-navy/[0.07] px-4`}>
        {ROTINA.map(([quando, texto, to]) => (
          <li key={quando}><Link to={to} className="block min-h-11 py-2.5 text-[14px] leading-snug"><strong className="font-bold">{quando}.</strong> {texto}</Link></li>
        ))}
      </ul>
      <p className="mt-4 text-[14px] leading-snug">Quer ver o que acontece sozinho, passo a passo? <Link to="/admin/fluxograma" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2">Abrir o Fluxograma</Link></p>
    </div>
  )
}
