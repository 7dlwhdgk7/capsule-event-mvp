import { useEffect, useRef } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { matchPath, useLocation } from 'react-router-dom'
import { ROUTES } from '../routes'
import { Footer } from './Footer'
import { Header } from './Header'
import { TrialBanner } from './TrialBanner'
import { UnsavedNotice } from './UnsavedNotice'
import { isSecondPress } from './secondPress'

/** 손가락으로 같은 자리를 두 번 눌렀다고 볼 거리(px) */
const SAME_SPOT = 30

// 모든 화면의 공통 틀 (Task 7).
// 밝은 화면은 체험판 띠가 위쪽 막대 아래, 뽑기 무대는 맨 아래 — Design_guide 6장
export function Layout({ children }: { children: ReactNode }) {
  const { key, pathname } = useLocation()
  // 뽑기 화면과 그 아래 주소(이펙트 확인용 화면)
  const stage = matchPath({ path: ROUTES.draw.path, end: false }, pathname) !== null
  const mainRef = useRef<HTMLElement>(null)

  // 화면이 바뀌면 맨 위로 올리고, 화면 읽기·키보드 위치도 새 화면의 본문으로 옮긴다
  const here = key + pathname
  const lastHere = useRef(here)
  useEffect(() => {
    if (lastHere.current === here) return
    lastHere.current = here
    window.scrollTo(0, 0)
    mainRef.current?.focus({ preventScroll: true })
  }, [here])

  // 화면을 옮기는 버튼을 두 번 누르면, 두 번째가 새 화면에서 같은 자리에 있는 다른 버튼에 닿는다. 그 누름은 버린다.
  // 같은 화면이라도 버튼을 눌러 화면이 짧아지면 아래 링크가 그 자리로 올라온다. 그 링크에 닿은 누름도 버린다.
  // 메뉴나 확인 창을 닫는 누름이었으면, 뒤에 있던 무엇에 닿았든 버린다 (참여 신청이나 뽑기가 저절로 눌리지 않게)
  const lastPress = useRef({
    here,
    x: 0,
    y: 0,
    time: 0,
    movedAway: (): boolean => false,
    closedSheet: (): boolean => false,
  })
  const dropSecondPress = (e: MouseEvent) => {
    const last = lastPress.current
    const target = e.target as Element
    const sameSpot = Math.hypot(e.clientX - last.x, e.clientY - last.y) < SAME_SPOT
    const changed = last.here !== here || (last.closedSheet() && target.closest('dialog') === null)
    if (sameSpot && isSecondPress(e, last.time) && (changed || last.movedAway())) {
      // 쉬지 않고 이어서 누르는 동안은, 사이에 빈 곳에 닿았어도 처음 누른 것을 기준으로 계속 버린다
      last.time = e.timeStamp
      if (changed || target.closest('a, [data-leaves]') !== null) {
        e.preventDefault()
        e.stopPropagation()
      }
      return
    }
    const { left, top } = target.getBoundingClientRect()
    /** 방금 누른 것이 사라졌거나 다른 자리로 옮겨 갔는지 */
    const movedAway = () => {
      const now = target.getBoundingClientRect()
      return !target.isConnected || Math.hypot(now.left - left, now.top - top) > SAME_SPOT
    }
    const sheet = target.closest('dialog')
    const closedSheet = () => sheet !== null && !(sheet.isConnected && sheet.open)
    lastPress.current = { here, x: e.clientX, y: e.clientY, time: e.timeStamp, movedAway, closedSheet }
  }

  return (
    <div className={stage ? 'app-frame app-frame--stage' : 'app-frame'} onClickCapture={dropSecondPress}>
      <Header />
      {!stage && <TrialBanner />}
      {!stage && <UnsavedNotice />}
      <main ref={mainRef} className="app-main" tabIndex={-1}>
        {children}
      </main>
      {/* 뽑기 무대는 기계와 버튼이 첫 화면에 꼭 맞게 들어가므로, 저장 알림을 위에 끼우지 않는다 */}
      {stage && <UnsavedNotice />}
      <Footer />
      {stage && <TrialBanner />}
    </div>
  )
}
