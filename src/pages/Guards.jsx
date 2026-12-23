// Routes that need a session, and the screens shown when there isn't one.
import { Navigate, useSearchParams } from 'react-router'
import { savedLink, useSession } from '../lib/session'
import { waLink } from '../lib/whatsapp'
import Message, { PillLink } from '../components/Message'
import Shell from '../components/Shell'
import Splash from '../components/Splash'
import { isStandalone } from '../lib/device'
import Install from './Install'
import Pin from './Pin'

export function RequireSession() {
  const { status } = useSession()
  if (status === 'loading') return <Splash />
  if (status === 'in') return <Shell />
  if (status === 'suspended') return <Suspended />
  if (status === 'offline') return <Offline />
  const link = savedLink()
  return link ? <Navigate to={`/c/${link}`} replace /> : <Navigate to="/" replace />
}

// "/" : session → week; else the client's saved link (old private links keep working); else the code login (1.13).
export function Home() {
  const { status } = useSession()
  const [params] = useSearchParams()
  if (status === 'loading') return <Splash />
  // ?instalar=1: the install help for a code login (1.13); the installed icon opens this address
  if (status === 'in') return params.has('instalar') && !isStandalone() ? <Install /> : <Navigate to="/semana" replace />
  if (status === 'suspended') return <Suspended />
  if (status === 'offline') return <Offline />
  const link = savedLink()
  return link ? <Navigate to={`/c/${link}`} replace /> : <Pin code />
}

/** Before 1.13 "/" showed this ("use your link"). Kept for reference; no route uses it now. */
export function Landing() {
  return (
    <Message
      kicker="Área do cliente"
      title={<>Use o link que você recebeu</>}
      action={<PillLink href={waLink('Oi Bruno, preciso do meu link do painel.')}>Pedir meu link</PillLink>}
    >
      Cada cliente tem um link próprio, enviado pelo Bruno no WhatsApp. Abra esse link e digite o seu PIN de 4 dígitos.
    </Message>
  )
}

export function Suspended() {
  return (
    <Message
      kicker="Acesso desativado"
      title="Este painel está pausado"
      action={<PillLink href={waLink('Oi Bruno, meu acesso ao painel aparece como desativado.')}>Falar com o Bruno</PillLink>}
    >
      O acesso deste link foi desativado. Se isso não era esperado, fale com o Bruno no WhatsApp.
    </Message>
  )
}

export function Offline() {
  const { refresh } = useSession()
  return (
    <Message
      kicker="Sem conexão"
      title="Não conseguimos carregar"
      action={<PillLink onClick={refresh}>Tentar de novo</PillLink>}
    >
      Confira sua internet e tente de novo em instantes.
    </Message>
  )
}

export function NotFound() {
  return (
    <Message kicker="Erro 404" title="Página não encontrada" action={<PillLink href={`${import.meta.env.BASE_URL}`}>Ir para o início</PillLink>}>
      Este endereço não existe no painel.
    </Message>
  )
}
