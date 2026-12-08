// Routes (basename /painel):
//   /c/:token        private link → PIN → /semana
//   /semana /mes     logged in (shell)
//   /post/:id  /gravacao/:id
//   /                session → /semana; else the saved link; else "use o link que você recebeu"
//   *                404
import { Route, Routes } from 'react-router'
import { SessionProvider } from './lib/session'
import Pin from './pages/Pin'
import { Home, NotFound, RequireSession } from './pages/Guards'
import { Detalhe } from './pages/Placeholders'
import { Mes, Semana } from './pages/Calendar'

export default function App() {
  return (
    <SessionProvider>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/c/:token" element={<Pin />} />
        <Route element={<RequireSession />}>
          <Route path="/semana" element={<Semana />} />
          <Route path="/mes" element={<Mes />} />
          <Route path="/post/:id" element={<Detalhe kind="post" />} />
          <Route path="/gravacao/:id" element={<Detalhe kind="recording" />} />
        </Route>
        <Route path="*" element={<NotFound />} />
      </Routes>
    </SessionProvider>
  )
}
