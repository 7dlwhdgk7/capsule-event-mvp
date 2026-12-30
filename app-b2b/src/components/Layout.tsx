import { useLayoutEffect, useRef } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { drawingEntry, resultEntry } from '../domain/entry'
import { ROLE_NAME } from '../role'
import type { Role } from '../role'
import { staffTitle } from '../ownerWork'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { SaveAlert } from './SaveAlert'
import { ClaimAlert, NewTeamAlert, RoundAlert, WaitingCount } from './WaitingCount'
import { mayFocus } from './mayFocus'
import { isStrayPress, pressOf } from './press'
import type { Press } from './press'
import { useDaySweep } from './useDaySweep'

// 모든 화면의 공통 틀.
// 앱 안의 이동은 모두 replace: 앞 볼러가 고르던 화면이나 끝낸 일로 뒤로 가기를 눌러 돌아가지 않게 한다.
export function Layout({ role, children }: { role: Role; children: ReactNode }) {
  const { key, pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const stage = pathname === ROUTES.draw.path
  useDaySweep()

  // 뽑는 팀이 있으면 볼러용 창은 어디에 있든 뽑기 화면으로 간다. 운영자용 창에서 '뽑기 시작'을 누르면 저절로 바뀐다 [확정 2026-12-29].
  // 다 뽑은 뒤의 결과도 닫을 때까지 그렇게 한다: 누군가 '처음으로'를 누르거나 [확정 2026-12-21] 상품을 모두 줄 때 닫힌다 [확정 2026-12-29].
  const { state } = useAppState()
  const toStage =
    role === 'bowler' && !stage && (drawingEntry(state) !== undefined || resultEntry(state) !== undefined)

  // 화면이 바뀌면 맨 위로 올리고, 화면 읽기·키보드 위치도 새 화면의 본문으로 옮긴다.
  // 제목으로 옮기는 화면(뽑기권 알리기 등)보다 먼저 해야 그 자리를 빼앗지 않는다. 그런 화면은 useEffect 에서 옮긴다
  const here = key + pathname
  const lastHere = useRef(here)
  useLayoutEffect(() => {
    if (lastHere.current === here) return
    lastHere.current = here
    window.scrollTo(0, 0)
    if (mayFocus()) mainRef.current?.focus({ preventScroll: true })
  }, [here])

  // 두 번 빨리 누른 것의 두 번째가 새 화면의 버튼에 닿으면 버린다.
  // 막지 않으면 신청하자마자 '처음으로'가 눌려 안내를 못 보거나, 다음 볼러의 차례가 넘어간다.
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
      {role === 'bowler' ? (
        <header className="site-header">
          <p className="brand">
            <span className="brand-mark" aria-hidden="true" />
            볼링장 캡슐 이벤트
          </p>
        </header>
      ) : (
        <header className="site-header site-header--work">
          <p className="brand">{ROLE_NAME.operator}</p>
          {pathname !== ROUTES.staff.path && (
            <nav className="work-nav" aria-label="화면 이동">
              <Link to={ROUTES.staff.path} replace>
                {staffTitle(state)}
                <WaitingCount />
              </Link>
            </nav>
          )}
          <NewTeamAlert />
          <ClaimAlert />
          <RoundAlert />
        </header>
      )}
      <main ref={mainRef} className="app-main" tabIndex={-1}>
        {toStage ? <Navigate to={ROUTES.draw.path} replace /> : children}
      </main>
    </div>
  )
}
