import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import CounterHome from './pages/CounterHome'
import Draw from './pages/Draw'
import Join from './pages/Join'
import OwnerBox from './pages/OwnerBox'
import OwnerMissions from './pages/OwnerMissions'
import OwnerOpen from './pages/OwnerOpen'
import OwnerRound from './pages/OwnerRound'
import StaffCheck from './pages/StaffCheck'
import StaffHome from './pages/StaffHome'
import StaffPrizes from './pages/StaffPrizes'
import Welcome from './pages/Welcome'
import { ROUTES } from './routes'
import { AppStateProvider } from './storage/AppStateProvider'
import { WindowGuard } from './storage/WindowGuard'

// 화면 연결. 테스트에서는 이 부분만 따로 띄운다.
export function AppRoutes() {
  return (
    <AppStateProvider>
      <Layout>
        <Routes>
          <Route path={ROUTES.home.path} element={<Welcome />} />
          <Route path={ROUTES.guide.path} element={<CounterHome />} />
          <Route path={ROUTES.join.path} element={<Join />} />
          <Route path={ROUTES.draw.path} element={<Draw />} />
          <Route path={ROUTES.staff.path} element={<StaffHome />} />
          <Route path={ROUTES.check.path} element={<StaffCheck />} />
          <Route path={ROUTES.prizes.path} element={<StaffPrizes />} />
          <Route path={ROUTES.box.path} element={<OwnerBox />} />
          <Route path={ROUTES.missions.path} element={<OwnerMissions />} />
          <Route path={ROUTES.open.path} element={<OwnerOpen />} />
          <Route path={ROUTES.round.path} element={<OwnerRound />} />
          {/* 없는 주소는 카운터 첫 화면으로 */}
          <Route path="*" element={<Navigate to={ROUTES.home.path} replace />} />
        </Routes>
      </Layout>
    </AppStateProvider>
  )
}

export default function App() {
  return (
    <WindowGuard>
      <HashRouter>
        <AppRoutes />
      </HashRouter>
    </WindowGuard>
  )
}
