import { Suspense, lazy } from 'react'
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ErrorBoundary } from './components/ErrorScreen'
import { Layout } from './components/Layout'
import { EFFECT_PREVIEW_PATH, ROUTES } from './routes'
import { AppStateProvider } from './storage/AppStateProvider'
import Apply from './pages/Apply'
import Draw from './pages/Draw'
import EventDetail from './pages/EventDetail'
import Home from './pages/Home'
import InfoPage from './pages/InfoPage'
import Login from './pages/Login'
import MyPage from './pages/MyPage'
import Pay from './pages/Pay'
import Play from './pages/Play'
import Result from './pages/Result'
import Shipping from './pages/Shipping'

// 당첨 이펙트 확인용 화면은 개발 서버에서만 연다. 배포 파일에는 이 화면의 코드가 들어가지 않는다 [확정 2026-12-22]
const EffectPreview = import.meta.env.DEV ? lazy(() => import('./dev/EffectPreview')) : null

// 화면 연결 (Task 1). 테스트에서는 이 부분만 따로 띄운다.
export function AppRoutes() {
  const { key, pathname } = useLocation()
  return (
    <ErrorBoundary place={key + pathname}>
      <AppStateProvider>
        <Layout>
          <Routes>
            <Route path={ROUTES.home.path} element={<Home />} />
            <Route path={ROUTES.eventDetail.path} element={<EventDetail />} />
            <Route path={ROUTES.info.path} element={<InfoPage />} />
            <Route path={ROUTES.login.path} element={<Login />} />
            <Route path={ROUTES.pay.path} element={<Pay />} />
            <Route path={ROUTES.apply.path} element={<Apply />} />
            <Route path={ROUTES.play.path} element={<Play />} />
            <Route path={ROUTES.result.path} element={<Result />} />
            <Route path={ROUTES.draw.path} element={<Draw />} />
            <Route path={ROUTES.my.path} element={<MyPage />} />
            <Route path={ROUTES.shipping.path} element={<Shipping />} />
            {EffectPreview && (
              <Route
                path={EFFECT_PREVIEW_PATH}
                element={
                  <Suspense>
                    <EffectPreview />
                  </Suspense>
                }
              />
            )}
            {/* 없는 주소는 홈으로 */}
            <Route path="*" element={<Navigate to={ROUTES.home.path} replace />} />
          </Routes>
        </Layout>
      </AppStateProvider>
    </ErrorBoundary>
  )
}

export default function App() {
  return (
    <HashRouter>
      <AppRoutes />
    </HashRouter>
  )
}
