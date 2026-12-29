// Routes (basename /painel):
//   /c/:token        private link → PIN → /semana
//   /a/:token → PIN → /admin   Bruno's own link (3.6) → the admin (6.2): /admin (Hoje) /admin/precisa (the old Pedidos)
//                    /admin/quadro /admin/clientes /admin/ver/:id ("Ver como cliente", read-only frame) + the 6.x sections
//   /semana /mes /sugestoes /conta   logged in (shell). /semana = Andamento (4.1; the path stays for old links + pushes)
//   /avisos          the bell's page (4.1) · /resultados the client's own Instagram numbers (6.9.5.5, when switched on)
//   /post/:id  /gravacao/:id  /gravacao/nova (2.4 "Sugerir gravação")
//   /                session → /semana; else the saved link; else the code login (1.13: one address, 6-digit code)
//   /tv              6.13 the TV's own screen (admin cookie): four pages that change by themselves. In TV mode /admin opens it.
//   /admin/clientes/:id  6.9.2.11 one client (brand key): everything about it, each block opens its tab on that client
//   /admin/gravar/:id  6.9.2.10 the shooting mode: the whole screen, no admin bars around it
//   *                404
import { Navigate, Route, Routes } from 'react-router'
import { SessionProvider } from './lib/session'
import Pin from './pages/Pin'
import { Home, NotFound, RequireSession } from './pages/Guards'
import Detail from './pages/Detail'
import Conta from './pages/Conta'
import Sugestoes from './pages/Sugestoes'
import PedirGravacao from './pages/PedirGravacao'
import { Mes } from './pages/Calendar'
import Andamento from './pages/Andamento'
import Avisos from './pages/Avisos'
import Resultados from './pages/Resultados'
import Precisa from './pages/Admin'
import AdminShell from './pages/AdminShell'
import Datas from './pages/AdminDatas'
import AdminItem from './pages/AdminItem'
import Fluxograma from './pages/AdminFluxograma'
import Revisao from './pages/AdminRevisao'
import ComoFunciona from './pages/AdminComoFunciona'
import Postar from './pages/AdminPostar'
import Revisar, { TarefasAntiga } from './pages/AdminRevisar'
import AdminGravar from './pages/AdminGravar'
import AdminCliente from './pages/AdminCliente'
import Tv from './pages/Tv'
import { Calendario, Clientes, Desempenho, Hoje, Ideias, Planejamento, Quadro, VerComo } from './pages/AdminPages'

const tvMode = () => document.documentElement.classList.contains('tv') // set by main.jsx (?tv=1)

export default function App() {
  return (
    <SessionProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/c/:token" element={<Pin />} />
        <Route path="/a/:token" element={<Pin admin />} />
        <Route path="/admin" element={<AdminShell />}>
          <Route index element={tvMode() ? <Navigate to="/tv" replace /> : <Hoje />} />
          <Route path="precisa" element={<Precisa />} />
          <Route path="quadro" element={<Quadro />} />
          <Route path="calendario" element={<Calendario />} />
          <Route path="calendario/datas" element={<Datas />} />
          <Route path="revisao" element={<Revisao />} />
          <Route path="planejamento" element={<Planejamento />} />
          <Route path="ideias" element={<Ideias />} />
          <Route path="desempenho" element={<Desempenho />} />
          <Route path="postar" element={<Postar />} />
          <Route path="revisar/:id" element={<Revisar />} />
          <Route path="tarefas" element={<TarefasAntiga />} />
          <Route path="fluxograma" element={<Fluxograma />} />
          <Route path="ajuda" element={<ComoFunciona />} />
          <Route path="clientes" element={<Clientes />} />
          <Route path="clientes/:id" element={<AdminCliente />} />
          <Route path="item/:id" element={<AdminItem />} />
          <Route path="ver/:id" element={<VerComo />} />
        </Route>
        <Route path="/admin/gravar/:id" element={<AdminGravar />} />
        <Route path="/tv" element={<Tv />} />
        <Route element={<RequireSession />}>
          <Route path="/semana" element={<Andamento />} />
          <Route path="/avisos" element={<Avisos />} />
          <Route path="/mes" element={<Mes />} />
          <Route path="/resultados" element={<Resultados />} />
          <Route path="/sugestoes" element={<Sugestoes />} />
          <Route path="/conta" element={<Conta />} />
          <Route path="/post/:id" element={<Detail />} />
          <Route path="/gravacao/nova" element={<PedirGravacao />} />
          <Route path="/gravacao/:id" element={<Detail />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </SessionProvider>
  )
}
