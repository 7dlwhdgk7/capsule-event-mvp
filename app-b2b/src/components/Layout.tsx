import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { drawingEntry, resultEntry } from '../domain/entry'
import { ROUTE_LIST, ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { HoldButton } from './HoldButton'
import { SaveAlert } from './SaveAlert'
import { isStrayPress, pressOf } from './press'
import type { Press } from './press'

// 모든 화면의 공통 틀.
// 앱 안의 이동은 모두 replace: 기기 1대를 함께 쓰므로, 볼러가 뒤로 가기를 눌러 직원 화면으로 들어가지 않게 한다.
export function Layout({ children }: { children: ReactNode }) {
  const { key, pathname } = useLocation()
  const navigate = useNavigate()
  const mainRef = useRef<HTMLElement>(null)
  const area = ROUTE_LIST.find((r) => r.path === pathname)?.area ?? 'bowler'
  const stage = pathname === ROUTES.draw.path

  // 뽑는 팀이 있으면 어느 주소로 들어와도 뽑기 화면으로 보낸다. 볼러가 뒤로 가기나 주소를 바꿔 장수를 고치지 못하게.
  // 다 뽑은 뒤의 결과도 누군가 '처음으로'를 누를 때까지 그렇게 한다 [확정 2026-12-21].
  // 직원이 '직원' 버튼을 길게 눌러 들어온 동안만 직원 화면을 쓸 수 있고, 뽑기 화면으로 돌아가면 다시 막는다
  const { state } = useAppState()
  const stageInUse = drawingEntry(state) !== undefined || resultEntry(state) !== undefined
  const [byStaff, setByStaff] = useState(false)
  const [wasStage, setWasStage] = useState(stage)
  if (stage !== wasStage) {
    setWasStage(stage)
    if (stage) setByStaff(false)
  }
  const toStage = stageInUse && !stage && (area === 'bowler' || !byStaff)

  // 화면이 바뀌면 맨 위로 올리고, 화면 읽기·키보드 위치도 새 화면의 본문으로 옮긴다
  const here = key + pathname
  const lastHere = useRef(here)
  useEffect(() => {
    if (lastHere.current === here) return
    lastHere.current = here
    window.scrollTo(0, 0)
    mainRef.current?.focus({ preventScroll: true })
  }, [here])

  // 두 번 빨리 누른 것의 두 번째가 새 화면의 버튼에 닿으면 버린다.
  // 막지 않으면 번호가 나오자마자 '처음으로'가 눌려 번호를 못 보거나, 다음 볼러의 차례가 넘어간다.
  // 버릴 때마다 시간을 다시 재서, 세 번 네 번 이어서 누르는 것도 손을 멈출 때까지 버린다
  const lastPress = useRef<Press | null>(null)
  const dropStrayPress = (e: MouseEvent) => {
    if (isStrayPress(e, lastPress.current)) {
      e.preventDefault()
      e.stopPropagation()
      if (lastPress.current) lastPress.current = { ...lastPress.current, time: e.timeStamp }
      return
    }
    lastPress.current = pressOf(e)
  }

  return (
    <div className={stage ? 'app-frame app-frame--stage' : 'app-frame'} onClickCapture={dropStrayPress}>
      <SaveAlert />
      {area === 'bowler' ? (
        <header className="site-header">
          <p className="brand">
            <span className="brand-mark" aria-hidden="true" />
            볼링장 캡슐 이벤트
          </p>
          <HoldButton
            label="직원 화면 열기, 2초 동안 누르기"
            onHold={() => {
              setByStaff(true)
              void navigate(ROUTES.staff.path, { replace: true })
            }}
          >
            직원
          </HoldButton>
        </header>
      ) : (
        <header className="site-header site-header--work">
          <p className="brand">{area === 'staff' ? '직원용' : '사장님용'}</p>
          <nav className="work-nav" aria-label="화면 이동">
            {pathname !== ROUTES.staff.path && (
              <Link to={ROUTES.staff.path} replace>
                직원 화면
              </Link>
            )}
            <Link to={ROUTES.home.path} replace>
              볼러 화면
            </Link>
          </nav>
        </header>
      )}
      <main ref={mainRef} className="app-main" tabIndex={-1}>
        {toStage ? <Navigate to={ROUTES.draw.path} replace /> : children}
      </main>
    </div>
  )
}
