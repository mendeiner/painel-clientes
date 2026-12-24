// 6.9.7 Fluxograma: every automatic path drawn, with what is happening right now. ?fluxo=<id> opens one (links from Tarefas and Planejamento).
//   The drawing goes top to bottom, so it fits a phone; the lines are an SVG behind the boxes. It asks again every 10 s while visible.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'
import { ESTADO, fluxos, rows } from '../lib/fluxos'
import { card } from '../components/HojeExtras'

const POLL = 10000
const BOX_H = 72
const GAP = 40
const MAX_W = 250
const TIPO = { voce: 'Você', hora: 'Horário', painel: 'Painel', pc: 'Computador', ia: 'Claude', cliente: 'Cliente', fora: 'Fora do painel', n8n: 'n8n', escolha: 'Decisão', fim: 'Fim' }
const LOOK = {
  voce: 'bg-navy text-paper border-navy', cliente: 'bg-[#E3EAF5] border-navy/25', hora: 'bg-white border-navy/25 border-dashed', escolha: 'bg-white border-navy border-2',
  fim: 'bg-navy/[0.05] border-transparent', painel: 'bg-white border-navy/25', pc: 'bg-white border-navy/25', ia: 'bg-white border-navy/25', fora: 'bg-white border-navy/25', n8n: 'bg-white border-navy/25',
}
const DOT = { ok: 'bg-[#17A673]', rodando: 'bg-[#2F6FED] animate-pulse', espera: 'bg-[#D9A400]', erro: 'bg-signal', precisa: 'bg-signal', desligado: 'bg-navy/25' }

function Box({ n, style }) {
  const cls = `absolute flex flex-col justify-center rounded-xl border px-2.5 text-left leading-tight ${LOOK[n.tipo]} ${n.estado === 'rodando' ? 'ring-2 ring-[#2F6FED]' : n.estado === 'erro' ? 'ring-2 ring-signal' : ''}`
  const inner = (<>
    <span className="line-clamp-3 text-[13px] font-bold">{n.nome}</span>
    <span className={`flex items-center gap-1.5 text-[12px] ${n.tipo === 'voce' ? 'text-paper/85' : 'text-navy/70'}`}>
      {n.estado && <span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT[n.estado]}`} />}
      <span className="truncate">{n.estado && !['ok', 'precisa'].includes(n.estado) ? ESTADO[n.estado] : n.sub ?? TIPO[n.tipo]}</span>
    </span>
    {n.estado && <span className="sr-only">{ESTADO[n.estado]}</span>}
  </>)
  const p = { className: cls, style, 'data-no': n.id, 'data-estado': n.estado ?? undefined, title: `${n.nome} · ${n.sub ?? TIPO[n.tipo]}` }
  return n.to ? <Link to={n.to} {...p}>{inner}</Link> : <div {...p}>{inner}</div>
}

/** Boxes placed by row, lines measured from the same numbers: nothing is read back from the page. */
function Drawing({ flow }) {
  const ref = useRef(null)
  const [w, setW] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current
    const ro = new ResizeObserver(() => setW(el.clientWidth))
    ro.observe(el)
    setW(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const lines = useMemo(() => rows(flow), [flow])
  const at = {}
  lines.forEach((line, y) => line.forEach((n, i) => { at[n.id] = { row: y, first: i === 0 } }))
  const jumps = (a, b) => at[b].row - at[a].row > 1
  const edge = flow.edges.some(([a, b]) => jumps(a, b)) ? 14 : 0   // room at the sides for the lines that go round the boxes
  lines.forEach((line, y) => line.forEach((n, i) => {
    const col = (w - 2 * edge) / line.length
    Object.assign(at[n.id], { x: edge + col * i + col / 2, y: y * (BOX_H + GAP), bw: Math.min(MAX_W, col - 8) })
  }))
  const height = lines.length * (BOX_H + GAP) - GAP
  return (
    <div ref={ref} className="relative mx-auto w-full max-w-[560px]" style={{ height }} role="group" aria-label={`Desenho: ${flow.nome}`}>
      {w > 0 && (
        <svg width={w} height={height} className="absolute inset-0" aria-hidden="true">
          <defs><marker id="seta" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0 8 4 0 8z" fill="#01224D" /></marker></defs>
          {flow.edges.map(([a, b, label]) => {
            const [p, q] = [at[a], at[b]]
            const [y1, y2] = [p.y + BOX_H, q.y - 1]
            // a line that jumps rows goes round the side of the boxes, never behind them: s = -1 left, 1 right
            const far = jumps(a, b)
            const s = p.first ? -1 : 1
            const side = s < 0 ? 5 : w - 5
            const [m1, m2] = [p.y + BOX_H / 2, q.y + BOX_H / 2]
            const d = far
              ? `M${p.x + (s * p.bw) / 2} ${m1} H${side - s * 8} Q${side} ${m1} ${side} ${m1 + 8} V${m2 - 8} Q${side} ${m2} ${side - s * 8} ${m2} H${q.x + s * (q.bw / 2 + 1)}`
              : `M${p.x} ${y1} C${p.x} ${y1 + GAP * 0.55} ${q.x} ${y2 - GAP * 0.55} ${q.x} ${y2}`
            const [lx, ly] = far ? [side - s * 16, p.y + BOX_H + 14] : [(p.x + q.x) / 2 + (q.x < p.x ? -14 : 14), (y1 + y2) / 2 + 4]
            return (
              <g key={`${a}-${b}`} data-linha={`${a}>${b}`}>
                <path d={d} fill="none" stroke="#01224D" strokeOpacity="0.55" strokeWidth="1.6" markerEnd="url(#seta)" />
                {label && <text x={lx} y={ly} textAnchor="middle" fontSize="12" fontWeight="700" fill="#01224D" stroke="#fff" strokeWidth="4" paintOrder="stroke">{label}</text>}
              </g>
            )
          })}
        </svg>
      )}
      {w > 0 && flow.nodes.map((n) => <Box key={n.id} n={n} style={{ left: at[n.id].x - at[n.id].bw / 2, top: at[n.id].y, width: at[n.id].bw, height: BOX_H }} />)}
    </div>
  )
}

function Engine({ nome, e, off }) {
  const estado = e.ok ? 'ok' : e.at ? 'erro' : 'desligado'
  return (
    <li data-motor={nome} data-estado={estado} className={`${card} flex min-w-0 flex-col px-2 py-2 sm:px-3`}>
      <span className="flex items-center gap-1 text-[13px] font-bold"><span aria-hidden="true" className={`h-2 w-2 shrink-0 rounded-full ${DOT[estado]}`} />{nome}</span>
      <span className="text-[12px] leading-snug text-navy/70">{e.at ? `${e.ok ? 'Ligado' : 'Parado'}, ${shortWhen(e.at)}` : off}</span>
    </li>
  )
}

export default function Fluxograma() {
  const [q, setQ] = useSearchParams()
  const [state, setState] = useState(null)
  const [error, setError] = useState(false)
  const load = useCallback(() => api.adminFluxos().then((s) => { setState(s); setError(false) }, () => setError(true)), [])
  useEffect(() => {
    load()
    const t = setInterval(() => { if (!document.hidden) load() }, POLL)
    return () => clearInterval(t)
  }, [load])
  const list = useMemo(() => (state ? fluxos(state) : []), [state])
  const flow = list.find((f) => f.id === q.get('fluxo')) ?? list[0]
  const chip = (f) => (
    <button key={f.id} type="button" aria-pressed={f === flow} data-fluxo={f.id} onClick={() => setQ({ fluxo: f.id }, { replace: true })}
      className={`inline-flex h-11 shrink-0 items-center rounded-full border px-3.5 text-[13px] font-semibold ${f === flow ? 'border-navy bg-navy text-paper' : 'border-navy/15 bg-white'}`}>{f.nome}</button>
  )
  const wrap = 'px-4 pb-8 pt-4 sm:px-6'
  const head = <h1 className="text-[22px] font-extrabold leading-tight tracking-tight">Fluxograma</h1>
  if (!state) {
    return <div className={wrap}>{head}{error
      ? <p className="mt-4 rounded-xl bg-signal/10 px-4 py-3 text-[13px]">Não foi possível carregar agora. <button type="button" onClick={load} className="font-semibold underline">Tentar de novo</button></p>
      : <div aria-label="Carregando" className="mt-4 h-64 animate-pulse rounded-2xl bg-navy/[0.05]" />}</div>
  }
  const t = flow.tarefa
  return (
    <div className={`${wrap} max-w-[1100px]`}>
      {head}
      <ul aria-label="Motores" className="mt-3 grid grid-cols-3 gap-2">
        <Engine nome="Servidor" e={state.cron} off="Nunca rodou" />
        <Engine nome="Computador" e={state.pc} off="Nunca ligou" />
        <Engine nome="n8n" e={state.n8n} off={state.n8n.chave ? 'Falta ativar' : 'Falta ligar'} />
      </ul>
      {error && <p className="mt-2 text-[12px] text-navy/70">Sem resposta agora. Mostrando o último estado.</p>}
      <div className="mt-3 grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div className="min-w-0">
          <div role="group" aria-label="Fluxos do painel" className="flex flex-wrap gap-1.5">{list.filter((f) => !f.n8n).map(chip)}</div>
          <p className="mt-3 text-[12px] font-semibold text-navy/70" id="fx-n8n">No n8n</p>
          <div role="group" aria-labelledby="fx-n8n" className="mt-1 flex flex-wrap gap-1.5">{list.filter((f) => f.n8n).map(chip)}</div>
          <section aria-label={flow.nome} data-aberto={flow.id} className={`${card} mt-3 px-3 py-4 sm:px-5`}>
            <h2 className="text-[16px] font-extrabold leading-tight">{flow.nome}</h2>
            <p className="mt-0.5 text-[13px] leading-snug text-navy/70">{flow.sobre}</p>
            {t && <p data-n="tarefa" className="mt-2 text-[13px] leading-snug"><Link to={`/admin/tarefas#tarefa-${t.id}`} className="font-semibold underline underline-offset-2">{t.title}</Link>{t.erro && t.estado !== 'feito' && <span className="text-[#C8102E]">. {t.erro}</span>}</p>}
            {flow.n8n && <p data-n="visto" className="mt-2 text-[13px] text-navy/70">{flow.visto ? `Falou com o painel ${shortWhen(flow.visto)}` : 'Ainda não falou com o painel.'}</p>}
            <div className="mt-4"><Drawing key={flow.id} flow={flow} /></div>
          </section>
        </div>
        <div className="flex flex-col gap-3">
          <section aria-label="Cores" className={`${card} px-3.5 py-3`}>
            <h2 className="text-[14px] font-bold">O que cada cor diz</h2>
            <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5 lg:flex-col">
              {Object.entries({ ok: 'Pronto', rodando: 'Rodando agora', espera: 'Na fila', erro: 'Parou, ou espera você', desligado: 'Desligado' }).map(([k, l]) => (
                <li key={k} className="flex items-center gap-2 text-[13px]"><span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${DOT[k].replace(' animate-pulse', '')}`} />{l}</li>))}
            </ul>
          </section>
          {state.faltando.length > 0 && (
            <section aria-label="Falta ligar" className={`${card} px-3.5 py-3`}>
              <h2 className="text-[14px] font-bold">Falta ligar</h2>
              <ul className="mt-1 divide-y divide-navy/[0.07]">{state.faltando.map((f) => <li key={f.id} data-falta={f.id} className="py-1.5 text-[13px] leading-snug">{f.texto}</li>)}</ul>
            </section>
          )}
        </div>
      </div>
    </div>
  )
}
