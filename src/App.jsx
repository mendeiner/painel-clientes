// Routes (basename /painel):
//   /c/:token        private link → PIN → /semana
//   /a/:token → PIN → /admin   Bruno's own link and his "Pedidos" page (3.6)
//   /semana /mes /sugestoes /conta   logged in (shell)
//   /post/:id  /gravacao/:id  /gravacao/nova (2.4 "Sugerir gravação")
//   /                session → /semana; else the saved link; else "use o link que você recebeu"
//   *                404
import { Route, Routes } from 'react-router'
import { SessionProvider } from './lib/session'
import Pin from './pages/Pin'
import { Home, NotFound, RequireSession } from './pages/Guards'
import Detail from './pages/Detail'
import Conta from './pages/Conta'
import Sugestoes from './pages/Sugestoes'
import PedirGravacao from './pages/PedirGravacao'
import { Mes, Semana } from './pages/Calendar'
import Admin from './pages/Admin'

export default function App() {
  return (
    <SessionProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/c/:token" element={<Pin />} />
        <Route path="/a/:token" element={<Pin admin />} />
        <Route path="/admin" element={<Admin />} />
        <Route element={<RequireSession />}>
          <Route path="/semana" element={<Semana />} />
          <Route path="/mes" element={<Mes />} />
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
