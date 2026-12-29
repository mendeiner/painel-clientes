// Clientes → the people of one login account: each has a name and a 6-digit code of their own, sees all of the account's brands,
// and every answer carries their name. The code shows once, when it is made. Preview only until Bruno approves (see Stories.jsx).
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../lib/api'
import { shortWhen } from '../lib/avisos'

const small = 'inline-flex h-10 items-center rounded-xl border border-navy/20 px-3 text-[13px] font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-50'

export default function Pessoas({ conta }) {
  const [data, setData] = useState(null)
  const [name, setName] = useState(null) // null = the form is closed
  const [code, setCode] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => api.adminPessoas(conta).then(setData).catch((e) => setError(e.message)), [conta])
  useEffect(() => { load() }, [load])
  const run = async (op, extra) => {
    setBusy(true)
    setError('')
    try {
      const r = await api.adminPessoa(op, { conta, ...extra })
      setCode(r.codigo ? { nome: r.nome, codigo: r.codigo } : null)
      setName(null)
      await load()
    } catch (e) { setError(e.message) } finally { setBusy(false) }
  }
  if (!data) return error ? <p className="mt-3 text-[13px] font-semibold text-[#C8102E]">{error}</p> : null
  return (
    <section aria-label="Pessoas com acesso" className="mt-3 border-t border-navy/10 pt-3">
      <div className="flex items-center gap-2">
        <h2 className="flex-1 text-[14px] font-bold">Pessoas com acesso</h2>
        {name === null && <button type="button" onClick={() => { setName(''); setCode(null) }} className={small}>Adicionar pessoa</button>}
      </div>
      {name !== null && (
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) run('pessoa_nova', { nome: name.trim() }) }} className="mt-2 flex flex-wrap gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus maxLength={40} aria-label="Nome da pessoa" placeholder="Nome" className="h-10 min-w-0 flex-1 rounded-xl border border-navy/20 px-3 text-[16px]" />
          <button type="submit" disabled={busy || !name.trim()} className={`${small} border-navy bg-navy text-paper`}>Criar código</button>
          <button type="button" onClick={() => setName(null)} className={small}>Cancelar</button>
        </form>
      )}
      {code && (
        <p role="status" className="mt-2 rounded-xl bg-navy px-3 py-2.5 text-[13px] text-paper">
          Código de {code.nome}: <b className="text-[17px] tracking-[0.12em] tabular-nums">{code.codigo}</b><br />Aparece só agora. Mande para a pessoa antes de sair desta tela.
        </p>
      )}
      {error && <p role="alert" className="mt-2 text-[13px] font-semibold text-[#C8102E]">{error}</p>}
      <ul className="mt-1.5 divide-y divide-navy/[0.07]">
        {data.pessoas.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="min-w-[9rem] flex-1">
              <span className="block text-[14px] font-semibold">{p.nome}{!p.ativo && <span className="text-[#C8102E]"> · sem acesso</span>}</span>
              <span className="block text-[12px] text-navy/70">{p.ultimoAcesso ? `Entrou ${shortWhen(p.ultimoAcesso)}` : 'Ainda não entrou'}{data.stories > 0 && ` · viu ${p.vistos} de ${data.stories} stories no ar`}</span>
            </span>
            <button type="button" disabled={busy} onClick={() => run('pessoa_codigo', { id: p.id })} className={small}>Novo código</button>
            <button type="button" disabled={busy} onClick={() => run('pessoa_ativa', { id: p.id, on: !p.ativo })} className={small}>{p.ativo ? 'Tirar acesso' : 'Devolver acesso'}</button>
          </li>
        ))}
      </ul>
      {data.acoes.length > 0 && (
        <>
          <h3 className="mt-2 text-[13px] font-bold">Quem fez o quê</h3>
          <ul aria-label="Quem fez o quê" className="mt-0.5">
            {data.acoes.map((a, i) => (
              <li key={i} className="py-1 text-[13px] leading-snug">
                <b className="font-semibold">{a.nome}</b> {a.texto} {a.id ? <Link to={`/admin/item/${a.id}`} className="font-semibold underline underline-offset-2">{a.title}</Link> : a.title}
                <span className="text-navy/70"> · {shortWhen(a.at)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
