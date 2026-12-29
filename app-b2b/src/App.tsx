import { useEffect } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { ChooseScreen } from './pages/ChooseScreen'
import Claim from './pages/Claim'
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
import { ROLE_NAME, roleOf } from './role'
import type { Role } from './role'
import { ROUTES, homeOf } from './routes'
import { AppStateProvider } from './storage/AppStateProvider'
import { WindowGuard } from './storage/WindowGuard'

const PAGES = {
  bowler: (
    <>
      <Route path={ROUTES.home.path} element={<Welcome />} />
      <Route path={ROUTES.guide.path} element={<CounterHome />} />
      <Route path={ROUTES.join.path} element={<Join />} />
      <Route path={ROUTES.claim.path} element={<Claim />} />
      <Route path={ROUTES.draw.path} element={<Draw />} />
    </>
  ),
  operator: (
    <>
      <Route path={ROUTES.staff.path} element={<StaffHome />} />
      <Route path={ROUTES.check.path} element={<StaffCheck />} />
      <Route path={ROUTES.prizes.path} element={<StaffPrizes />} />
      <Route path={ROUTES.box.path} element={<OwnerBox />} />
      <Route path={ROUTES.missions.path} element={<OwnerMissions />} />
      <Route path={ROUTES.open.path} element={<OwnerOpen />} />
      <Route path={ROUTES.round.path} element={<OwnerRound />} />
    </>
  ),
}

// 화면 연결. 볼러용 창에는 볼러 화면만, 운영자용 창에는 직원과 사장님 화면만 있다 [확정 2026-12-29].
// 테스트에서는 이 부분만 따로 띄운다.
export function AppRoutes({ role }: { role: Role }) {
  return (
    <AppStateProvider>
      <Layout role={role}>
        <Routes>
          {PAGES[role]}
          {/* 없는 주소와 다른 쪽 화면의 주소는 그 창의 첫 화면으로 */}
          <Route path="*" element={<Navigate to={homeOf(role)} replace />} />
        </Routes>
      </Layout>
    </AppStateProvider>
  )
}

export default function App() {
  const role = roleOf(window.location.search)
  // 창 두 개를 함께 켜 두므로 창 이름으로도 가른다
  useEffect(() => {
    if (role) document.title = `${ROLE_NAME[role]} · 볼링장 캡슐 이벤트`
  }, [role])
  if (role === null) return <ChooseScreen />
  return (
    <WindowGuard role={role}>
      <HashRouter>
        <AppRoutes role={role} />
      </HashRouter>
    </WindowGuard>
  )
}
