// /gravacao/nova, "Sugerir gravação" (step 2.4). The client says what to record and offers 1–3 dates; the panel
// creates a Gravação "Solicitada pelo cliente" with NO date: it only goes on the calendar when Bruno confirms one.
// API: POST requests.php.
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { api, newSendKey } from '../lib/api'
import { useBrands } from '../lib/brands'
import { requestWhen } from '../lib/requests'
import RequestForm from '../components/RequestForm'
import { Back } from './Detail'

export default function PedirGravacao() {
  const navigate = useNavigate()
  const b = useBrands()
  const [brand, setBrand] = useState(b.filter || b.brands[0]?.key)
  const [sent, setSent] = useState(null) // the server's answer
  const [sendKey] = useState(newSendKey) // 2.6: same key on every try of this request
  const leave = () => ((window.history.state?.idx ?? 0) > 0 ? navigate(-1) : navigate('/semana'))

  if (sent) {
    const brandOf = sent.item && b.multi ? b.byKey[sent.item.brand] : null
    return (
      <>
        <Back />
        <div className="px-5 pt-3" aria-live="polite">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50">Sugerir gravação</p>
          <h1 className="font-body font-extrabold text-[28px] leading-[1.1] tracking-tight mt-1.5">Pedido enviado</h1>
          <p className="text-[15px] leading-snug mt-2">{sent.message}</p>
          {sent.item && (
            <div className="mt-4 rounded-xl border border-dashed border-navy/30 px-3.5 py-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-navy/50 flex items-center gap-1.5">
                {brandOf && <><span className="h-2 w-2 rounded-full" style={{ background: brandOf.color }} aria-hidden="true" />{brandOf.name}<span aria-hidden="true">·</span></>}
                Aguardando confirmação
              </p>
              <p className="text-[15px] font-semibold leading-snug mt-0.5 break-words">{sent.item.title}</p>
              <p className="text-[12px] text-navy/60 mt-0.5">{requestWhen(sent.item)}</p>
            </div>
          )}
          <Link to="/semana"
            className="mt-6 flex items-center justify-center rounded-full h-12 bg-navy text-paper text-[13px] font-semibold uppercase tracking-[0.12em] active:scale-[0.98] transition">
            Voltar para a semana
          </Link>
        </div>
      </>
    )
  }

  return (
    <>
      <Back />
      <div className="px-5 pt-3">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-navy/50">Gravação</p>
        <h1 className="font-body font-extrabold text-[28px] leading-[1.1] tracking-tight mt-1.5">Sugerir gravação</h1>
        <p className="text-[15px] text-navy/70 leading-snug mt-2">
          Conte o que você quer gravar e mande até 3 datas. Ela só entra no calendário quando o Bruno confirmar.
        </p>
      </div>
      <RequestForm id="pedido" title="Seu pedido"
        textLabel="O que você quer gravar?" placeholder="Ex.: lançamento da coleção de verão" emptyText="Conte o que você quer gravar."
        datesLabel="Que datas funcionam para você?" datesHelp="Até 3 opções. O Bruno escolhe uma e confirma com você."
        submitLabel="Enviar pedido" send={(note, options) => api.request({ brand: b.multi ? brand : undefined, note, options, key: sendKey })}
        onSent={setSent} onCancel={leave}>
        {b.multi && (
          <fieldset className="mt-3">
            <legend className="text-[15px] font-semibold">Para qual marca?</legend>
            <div className="flex flex-wrap gap-2 mt-2">
              {b.brands.map((x) => (
                <button key={x.key} type="button" aria-pressed={brand === x.key} onClick={() => setBrand(x.key)}
                  className={`rounded-full h-10 px-4 text-[13px] font-semibold flex items-center gap-1.5 transition active:scale-[0.97] ${
                    brand === x.key ? 'bg-navy text-paper' : 'border border-navy/20 text-navy'}`}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: x.color }} aria-hidden="true" />{x.name}
                </button>
              ))}
            </div>
          </fieldset>
        )}
      </RequestForm>
      <div className="h-6" />
    </>
  )
}
