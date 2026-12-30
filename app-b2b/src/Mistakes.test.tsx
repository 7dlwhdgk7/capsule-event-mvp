// Task 17 완료 확인: 새로고침, 뒤로 가기, 계속 두드리기에도 신청과 기록이 틀어지지 않는다 (PRD_B2B 5.7~5.9).
// 실제 앱과 같은 라우터(HashRouter)로 띄우고, 새로고침은 화면을 내렸다가 같은 이동 기록으로 다시 띄워 흉내 낸다.
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { StrictMode } from 'react'
import { HashRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from './App'
import { PRIZES_500, pickFirst } from '../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../tests/fixtures/entry'
import { roleAt } from '../tests/windows'
import { SETTLE_MS } from './components/useSettled'
import { acceptEntry, addEntry, drawForEntry, judgeAndStart, judgeEntry, pauseEvent } from './domain/entry'
import { givePrizes } from './domain/payout'
import { cancelOpen, changeSetup } from './domain/event'
import type { AppState } from './domain/types'
import { stayInApp } from './stayInApp'
import { STORAGE_KEY, saveState } from './storage/store'

const OPEN = openEvent(PRIZES_500, SETUP)
const PASS = { passed: true, succeeded: [[]], teamSucceeded: [] }
/** 1명이 접수를 마치고 11번 레인에서 볼링 중. 앱 안의 신청 번호(no)는 1이다 */
const BOWLING = acceptEntry(addEntry(OPEN, [['double']], NOW)!, 1, 11)!

const app = () =>
  render(
    <StrictMode>
      <HashRouter>
        <AppRoutes role={roleAt(window.location.hash.slice(1))} />
      </HashRouter>
    </StrictMode>,
  )
/** 화면을 연다. '/join' 이면 규칙을 확인하고 인원 고르기부터 시작한다 */
const show = (state: AppState, path: string) => {
  expect(saveState(state)).toBe(true)
  window.history.replaceState(null, '', `#${path}`)
  const view = app()
  if (path === '/join') fireEvent.click(screen.getByRole('button', { name: '확인했어요' }))
  return view
}
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => void fireEvent.click(button(name))
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

/** 화면 아래의 큰 버튼 자리. 태블릿처럼 몇 번을 눌러도 detail 은 1 이다 */
const mainButton = () => document.querySelector<HTMLElement>('.action-bar .button--accent, .action-bar .action-next')!
/** at 밀리초마다 그때 그 자리에 있는 버튼을 누른다 */
const tapAt = (times: readonly number[], target: () => HTMLElement = mainButton) => {
  let now = 0
  for (const at of times) {
    wait(at - now)
    now = at
    const e = createEvent.click(target(), { detail: 1, clientX: 180, clientY: 770 })
    Object.defineProperty(e, 'timeStamp', { value: 10_000 + at })
    fireEvent.pointerDown(target())
    fireEvent(target(), e)
  }
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  window.history.replaceState(null, '', '#/')
})

describe('새로고침', () => {
  const signUp = (people: string) => {
    press(people)
    press('더블 스타트')
    for (let i = 1; i < Number(people[0]); i++) press(`볼러 ${i + 1} 고르기`)
    press(/^고른 내용 확인$|^고르지 않고 넘어가기$/)
    press('신청하기')
  }

  it('신청한 화면과 고른 미션이 다시 나온다. 한 번 더 신청하지 않는다', () => {
    const before = show(OPEN, '/join')
    signUp('2명')
    expect(title()).toBe('신청했어요 2명 · 오후 6:10')
    before.unmount()

    app()
    expect(title()).toBe('신청했어요 2명 · 오후 6:10')
    expect(screen.getByRole('region', { name: '달성 점수와 고른 미션' })).toHaveTextContent(/볼러 1더블 스타트/)
    expect(saved().entries).toHaveLength(1)
  })

  it('그사이 이벤트를 멈추고 규칙을 바꿨어도, 신청한 화면에는 신청할 때의 점수와 미션이 나온다', () => {
    const before = show(OPEN, '/join')
    signUp('1명')
    before.unmount()
    const missions = SETUP.missions.filter((m) => m.id !== 'double')
    expect(saveState(changeSetup(cancelOpen(saved())!, { ...SETUP, basePerPerson: 400, missions }))).toBe(true)

    app()
    expect(title()).toBe('신청했어요 1명 · 오후 6:10')
    expect(saved().entries).toHaveLength(1)
    expect(screen.getByRole('region', { name: '달성 점수와 고른 미션' })).toHaveTextContent(/ 350점 이상고른 미션더블 스타트$/)
  })

  it("'처음으로'를 누르면 앞 팀이 신청한 화면은 다시 나오지 않는다", () => {
    const before = show(OPEN, '/join')
    signUp('1명')
    wait(SETTLE_MS)
    press('처음으로')
    press('도전하기')
    fireEvent.click(screen.getByRole('link', { name: '도전하기' }))
    expect(title()).toBe('도전하기 전에 확인해 주세요')
    before.unmount()

    app()
    expect(title()).toBe('도전하기 전에 확인해 주세요')
  })

  it('직원이 이미 접수한 신청은 다시 보여 주지 않는다', () => {
    const before = show(OPEN, '/join')
    signUp('1명')
    before.unmount()
    saveState(acceptEntry(saved(), 1, 11)!)

    app()
    expect(title()).toBe('도전하기 전에 확인해 주세요')
  })

  it('직원 화면에 지난 일의 결과가 방금 한 일처럼 다시 나오지 않는다', () => {
    const before = show(pauseEvent(BOWLING)!, '/staff/check?no=1')
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    press('2장 저장하기')
    wait(100)
    expect(screen.getByRole('status')).toHaveTextContent('11번 레인의 뽑기권 2장을 저장했어요.')
    before.unmount()

    app()
    wait(100)
    expect(title()).toBe('직원 화면')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })
})

describe('계속 두드리기 (태블릿)', () => {
  it.each([
    ['0.2초마다 세 번', [0, 200, 400]],
    ['0.15초마다 네 번', [0, 150, 300, 450]],
    ['0.45초 간격으로 두 번', [0, 450]],
    ['1초 간격으로 세 번', [0, 1000, 2000]],
    // 버려진 누름도 손을 멈춘 것이 아니다. 마지막에 누른 때부터 다시 1.5초를 센다
    ['0.3초마다 여섯 번, 0.5초 쉬고 한 번', [0, 300, 600, 900, 1200, 1500, 2000]],
  ])("'신청하기'를 %s 눌러도 한 번만 신청하고, 신청한 화면이 그대로 보인다", (_, times) => {
    show(OPEN, '/join')
    press('1명')
    press('고르지 않고 넘어가기')
    tapAt(times)
    expect(title()).toBe('신청했어요 1명 · 오후 6:10')
    expect(saved().entries).toHaveLength(1)
    expect(button('처음으로')).toHaveAttribute('aria-disabled', 'true')
    wait(SETTLE_MS)
    expect(button('처음으로')).not.toHaveAttribute('aria-disabled')
    press('처음으로')
    expect(title()).toBe('연습 이벤트')
  })

  it('다음 볼러의 차례를 건너뛰고 신청까지 해 버리지 않는다', () => {
    show(OPEN, '/join')
    press('2명')
    press('더블 스타트')
    tapAt([0, 200, 400, 600, 800, 1000, 1200])
    expect(title()).toBe('볼러 2 / 2명')
    expect(saved().entries).toEqual([])
  })

  it("'인증 확인'을 세 번 눌러도 한 번만 시작하고 직원 화면에 남는다", () => {
    show(BOWLING, '/staff/check?no=1')
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    const start = mainButton()
    tapAt([0, 200, 400], () => (start.isConnected ? start : document.querySelector<HTMLElement>('.staff-actions button')!))
    expect(title()).toBe('직원 화면')
    expect(saved().entries[0]).toMatchObject({ status: 'drawing', awarded: 2, drawn: 0 })
  })

  it("뽑기 대기의 '뽑기 시작'을 세 번 눌러도 그 자리에 나온 '뽑기 대기로 되돌리기'는 눌리지 않는다", () => {
    show(judgeEntry(BOWLING, 1, PASS)!, '/staff')
    const start = button('11번 레인 2장 뽑기 시작')
    tapAt([0, 200, 400], () => (start.isConnected ? start : button('뽑기 대기로 되돌리기')))
    expect(title()).toBe('직원 화면')
    expect(saved().entries[0]).toMatchObject({ status: 'drawing', awarded: 2, drawn: 0, voided: 0 })
  })

  it('확인 창을 읽기 전에 영업이 끝나 뽑기권이 취소되지 않고, 읽고 나서 누르면 끝난다', () => {
    const state = pauseEvent(judgeEntry(BOWLING, 1, PASS)!)!
    show(state, '/staff')
    fireEvent.click(button('영업을 끝낼 때'))
    const target = () => {
      const dialog = document.querySelector<HTMLElement>('dialog[open]')
      return within(dialog ?? document.body).getByRole('button', { name: '영업 끝내기' })
    }
    tapAt([0, 200, 400, 600], target)
    expect(screen.getByRole('dialog', { name: '영업을 끝낼까요?' })).toBeInTheDocument()
    expect(saved()).toEqual(state)
    tapAt([2000], target)
    expect(saved().entries[0]).toMatchObject({ status: 'done', voided: 2 })
  })

  it('지급을 취소한 상품이 다시 지급한 것으로 바뀌지 않는다', () => {
    const drawn = pauseEvent(drawForEntry(judgeAndStart(BOWLING, 1, PASS)!, NOW, pickFirst)!)!
    show(givePrizes(drawn, 1, NOW)!, '/staff/prizes?no=1')
    fireEvent.click(screen.getByRole('button', { name: /지급 취소/ }))
    const target = () => {
      const dialog = document.querySelector<HTMLElement>('dialog[open]')
      return dialog ? within(dialog).getByRole('button', { name: '지급 취소하기' }) : button('남은 1개 지급')
    }
    tapAt([1000, 1200, 1400], target)
    expect(saved().draws.map((d) => d.givenAt)).toEqual([null])
  })

  it('미션 칸을 두 번 눌러도 켜진 채로 있고, 잠시 뒤 누르면 꺼진다', () => {
    show(OPEN, '/join')
    press('1명')
    const cell = () => button('더블 스타트')
    tapAt([0, 180], cell)
    expect(cell()).toHaveAttribute('aria-pressed', 'true')
    tapAt([1000], cell)
    expect(cell()).toHaveAttribute('aria-pressed', 'false')
  })

  it('사장님이 묶음의 모두 켜기를 두 번 눌러도 켜진 채로 있고, 잠시 뒤 누르면 모두 꺼진다', () => {
    show(cancelOpen(OPEN)!, '/owner/missions')
    const all = () => button(/^히든 미션 · 팀 모두 (켜|끄)기$/)
    const on = () => saved().setup.missions.filter((m) => m.kind === 'team').length
    tapAt([0, 180], all)
    expect(all()).toHaveAccessibleName('히든 미션 · 팀 모두 끄기')
    expect(on()).toBeGreaterThan(3)
    tapAt([1000], all)
    expect(on()).toBe(0)
  })

  it('휴대폰에서 두 번째 누름이 방금 나온 되돌리기에 닿아도 되돌리지 않고, 잠시 뒤 누르면 되돌린다', () => {
    show(cancelOpen(OPEN)!, '/owner/missions')
    const before = saved().setup.missions
    const undo = () => button('되돌리기')
    tapAt([0], () => button('히든 미션 · 팀 모두 켜기'))
    const on = saved().setup.missions
    expect(on.length).toBeGreaterThan(before.length)
    tapAt([180], undo)
    expect(saved().setup.missions).toEqual(on)
    tapAt([1000], undo)
    expect(saved().setup.missions).toEqual(before)
  })
})

describe('기기의 뒤로 가기', () => {
  let stop = () => {}
  beforeEach(() => {
    // 진짜 시계로 기다리되 날짜만 멈춰 둔다. 실제 날짜로 돌리면 치고 있는 팀을 어제 남은 팀으로 보고 저절로 정리한다
    const now = Date.now()
    vi.useRealTimers()
    vi.setSystemTime(now)
  })
  afterEach(() => stop())
  /** 뒤로 가기를 누르고, 앞으로 되돌아올 때까지 기다린다 */
  const goBack = async () => {
    const moves: unknown[] = []
    const watch = (e: PopStateEvent) => void moves.push(e.state)
    window.addEventListener('popstate', watch, { capture: true })
    act(() => window.history.back())
    await waitFor(() => expect(moves).toHaveLength(2))
    window.removeEventListener('popstate', watch, { capture: true })
  }

  it('여러 번 눌러도 고르던 화면과 고른 미션이 그대로 있고, 이어서 신청한다', async () => {
    stop = stayInApp(true)
    show(OPEN, '/')
    press('도전하기')
    fireEvent.click(screen.getByRole('link', { name: '도전하기' }))
    press('확인했어요')
    press('2명')
    press('더블 스타트')
    press('볼러 2 고르기')
    for (let i = 0; i < 3; i++) {
      await goBack()
      expect(window.location.hash).toBe('#/join')
      expect(title()).toBe('볼러 2 / 2명')
    }
    press('고르지 않고 넘어가기')
    press('신청하기')
    expect(saved().entries.map((e) => e.players.map((p) => p.picks))).toEqual([[['double'], []]])
    await goBack()
    expect(title()).toBe('신청했어요 2명 · 오후 6:10')
    // 화면이 바뀐 것이 아니므로 키보드와 화면 읽기 위치도 제목에 그대로 있다
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('신청한 화면을 새로고침해 누르고 다시 새로고침해도 그 화면이 나온다. 자리는 처음 누를 때 한 번만 만든다', () => {
    stop = stayInApp(true)
    const push = vi.spyOn(window.history, 'pushState')
    show(OPEN, '/join')
    press('1명')
    press('고르지 않고 넘어가기')
    press('신청하기')
    expect(push).toHaveBeenCalledTimes(1)
    cleanup()
    stop()

    stop = stayInApp(true)
    app()
    fireEvent.click(screen.getByRole('heading', { level: 1 }))
    expect(push).toHaveBeenCalledTimes(2)
    cleanup()

    app()
    expect(title()).toBe('신청했어요 1명 · 오후 6:10')
    expect(saved().entries).toHaveLength(1)
  })

  it('뽑는 중에도 뽑기 화면이 그대로 있다', async () => {
    stop = stayInApp(true)
    show(judgeAndStart(BOWLING, 1, PASS)!, '/draw')
    await goBack()
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 2장')
    press('뽑으러 가기')
    press(/뽑은 상품 0개/)
    await goBack()
    expect(title()).toBe('11번 레인 캡슐 뽑기')
  })

  it('앱을 열고 맨 먼저 길게 눌렀다 떼도 막힌다. 오래 누르기는 click 이 오지 않는다', async () => {
    stop = stayInApp(true)
    const push = vi.spyOn(window.history, 'pushState')
    show(BOWLING, '/staff')
    fireEvent.pointerDown(document.body, { button: 0 })
    fireEvent.pointerUp(document.body)
    expect(push).toHaveBeenCalledTimes(1)
    await goBack()
    expect(title()).toBe('직원 화면')
    fireEvent.click(document.body)
    expect(push).toHaveBeenCalledTimes(1)
  })

  it('개발 서버에서는 하지 않는다 (발표 때 뒤로 가기로 시연 도우미에 돌아간다)', () => {
    const push = vi.spyOn(window.history, 'pushState')
    stop = stayInApp()
    show(OPEN, '/')
    press('도전하기')
    fireEvent.click(screen.getByRole('link', { name: '도전하기' }))
    expect(push).not.toHaveBeenCalled()
  })
})
