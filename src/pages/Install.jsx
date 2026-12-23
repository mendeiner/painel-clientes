// /c/<token>?instalar=1 (link login) or /?instalar=1 (code login, 1.13), while logged in (step 1.8). The app is installed FROM THIS ADDRESS, so the home-screen icon
// opens the client's own link (R1): the first time it asks the PIN once (the installed app on iPhone has its own,
// empty storage), then it goes straight to the week.
import { Link } from 'react-router'
import Message, { PillLink } from '../components/Message'
import { platformOf } from '../lib/device'
import { savedLink } from '../lib/session'
import { runInstallPrompt, useInstallPrompt } from '../lib/pwa'

const Share = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="inline -mt-1" aria-label="Compartilhar">
    <path d="M12 3v12M8 7l4-4 4 4" /><path d="M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1" />
  </svg>
)

function Steps({ items }) {
  return (
    <ol className="flex flex-col gap-3 mt-1">
      {items.map((t, i) => (
        <li key={i} className="flex gap-3 items-start">
          <span className="h-6 w-6 shrink-0 rounded-full bg-paper text-navy text-[12px] font-bold grid place-items-center">{i + 1}</span>
          <span className="pt-0.5">{t}</span>
        </li>
      ))}
    </ol>
  )
}

export default function Install() {
  const p = platformOf()
  const deferred = useInstallPrompt()
  const back = <Link to="/semana" className="inline-block mt-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-paper/70">Voltar ao painel</Link>

  if (p === 'ios') {
    return (
      <Message kicker="Instalar o painel" title="Tenha o painel na tela inicial" action={back}>
        <Steps items={[
          <>No Safari, toque em <b className="text-paper">Compartilhar</b> <Share /> (embaixo, no meio).</>,
          <>Role e toque em <b className="text-paper">Adicionar à Tela de Início</b>.</>,
          <>Toque em <b className="text-paper">Adicionar</b>. Na primeira vez que abrir pelo ícone, digite o seu {savedLink() ? 'PIN' : 'código'}.</>,
        ]} />
      </Message>
    )
  }
  if (p === 'android') {
    return (
      <Message kicker="Instalar o painel" title="Tenha o painel na tela inicial"
        action={<>{deferred && <PillLink onClick={() => runInstallPrompt()}>Instalar</PillLink>}<div>{back}</div></>}>
        {deferred
          ? <>Toque em <b className="text-paper">Instalar</b>. O ícone do painel aparece na tela inicial, como um app.</>
          : <Steps items={[
            <>No Chrome, toque no menu <b className="text-paper">⋮</b> (em cima, à direita).</>,
            <>Toque em <b className="text-paper">Instalar app</b> ou <b className="text-paper">Adicionar à tela inicial</b>.</>,
            <>Confirme. O ícone do painel aparece na tela inicial.</>,
          ]} />}
      </Message>
    )
  }
  return (
    <Message kicker="Instalar o painel" title="Abra o painel no celular" action={back}>
      O painel foi feito para o celular. Abra este endereço no iPhone ou Android e siga as instruções para colocá-lo na tela inicial.
    </Message>
  )
}
