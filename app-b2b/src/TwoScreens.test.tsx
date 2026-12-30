// 볼러용 화면과 운영자용 화면을 함께 켜 둔 모습 [확정 2026-12-29].
// 한쪽에서 저장하면 다른 쪽이 바로 바뀌고, 볼러가 쓰던 것이 운영자의 일로 사라지지 않는다.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { accept, askClaim, sleepUntil } from '../tests/drive'
import { PRIZES_10, PRIZES_500, pickFirst, pickLast } from '../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../tests/fixtures/entry'
import { lookAt, openBoth, openWindow, sync } from '../tests/windows'
import { END_MS } from './components/EndPage'
import { SETTLE_MS } from './components/useSettled'
import { SHEET_SCORE_RULES } from './data/sheetRules'
import { closeJoin } from './domain/closing'
import {
  acceptEntry,
  addEntry,
  addMissed,
  drawForEntry,
  drawRest,
  judgeAndStart,
  judgeEntry,
  pauseEvent,
  resumeEvent,
  startDrawing,
} from './domain/entry'
import { openNextRound } from './domain/event'
import { givePrizes } from './domain/payout'
import type { AppState } from './domain/types'
import { CAPSULE_OPEN_MS, CAPSULE_STOP_MS } from './effects/GachaMachine'
import { IN_USE_KEY, readInUse } from './storage/inUse'
import { STORAGE_KEY, saveState } from './storage/store'

const PASS = { passed: true, succeeded: [[]], teamSucceeded: [] }
const OPEN = openEvent(PRIZES_500, { ...SETUP, scoreGuide: '2게임 합계' })
/** 11번 레인(1명)이 볼링 중 */
const BOWLING = acceptEntry(addEntry(OPEN, [['double']], NOW.toString())!, 1, 11)!
/** 11번 레인이 2장을 받아 뽑는 중. 12번 레인은 1장도 뽑지 않은 채 뽑기 대기 */
const DRAWING = (() => {
  const two = acceptEntry(addEntry(judgeAndStart(BOWLING, 1, PASS)!, [[]], NOW.toString())!, 2, 12)!
  return judgeEntry(two, 2, PASS)!
})()

/** 10개 통의 1등 3개 중 2개가 이미 나왔다. 11번 레인이 받은 4장 중 2장이 남았다 */
const ONE_LEFT = (() => {
  let state = judgeAndStart(acceptEntry(addEntry(openEvent(PRIZES_10), [[], []], NOW.toString())!, 1, 11)!, 1, {
    passed: true,
    succeeded: [[], []],
    teamSucceeded: [],
  })!
  for (let i = 0; i < 2; i++) state = drawForEntry(state, NOW.toString(), pickFirst)!
  return state
})()
/** 마지막 1등이 나와 새로 연 제2회차. 아무도 뽑지 않았고, 11번 레인이 남은 1장을 뽑으려고 한다 */
const ROUND_2 = startDrawing(openNextRound(drawForEntry(ONE_LEFT, NOW.toString(), pickFirst)!)!, 1)!

const title = () => screen.getByRole('heading', { level: 1 }).textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const entry = (no: number) => saved().entries.find((e) => e.no === no)!
const wait = (ms: number) => {
  for (let left = ms; left > 0; left -= 100) {
    act(() => vi.advanceTimersByTime(Math.min(100, left)))
    sync()
  }
}
const press = (name: string | RegExp) => {
  fireEvent.click(button(name))
  sync()
  wait(500)
}
const follow = (name: string | RegExp) => {
  fireEvent.click(screen.getByRole('link', { name }))
  sync()
  wait(500)
}
/** 확인 창의 버튼 */
const confirm = (name: string) => {
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name }))
  sync()
  wait(500)
}
const region = (name: string | RegExp) => screen.getByRole('region', { name })
const group = (name: string) => region(new RegExp(`^${name}`))
const start = (state: AppState) => {
  expect(saveState(state)).toBe(true)
  openBoth()
  toDraw()
}
/** 한 장을 뽑아 닫힌 캡슐이 나올 때까지 */
const drop = () => {
  wait(SETTLE_MS)
  press('한 장 뽑기')
  wait(CAPSULE_STOP_MS)
}
const openCapsule = () => {
  press('캡슐 열기')
  wait(CAPSULE_OPEN_MS + 500)
}
/** 볼러용 화면에 뽑기권을 알리는 화면이 나와 있으면 읽고 뽑기 화면으로 간다 */
const toDraw = () => {
  if (!screen.queryByRole('button', { name: '뽑으러 가기' })) return
  wait(SETTLE_MS)
  press('뽑으러 가기')
}
/** 볼러가 상품과 확률을 지나 미션 고르기까지 */
const toJoin = () => {
  press('도전하기')
  follow('도전하기')
  press('확인했어요')
}
/** 혼자 온 볼러가 신청해 “신청했어요”가 떠 있을 때까지 */
const apply = () => {
  toJoin()
  press('1명')
  press('더블 스타트')
  press('고른 내용 확인')
  press('신청하기')
}

beforeEach(() => {
  localStorage.clear()
  // 예시 팀이 신청한 날의 오후 6시 10분부터 센다 (src/test-setup.ts)
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockImplementation(pickLast)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('신청과 접수', () => {
  it("볼러가 신청하면 바로 접수 대기에 '새 신청'으로 나오고, 저절로 열리지는 않는다", () => {
    start(OPEN)
    lookAt('operator')
    expect(group('접수 대기')).toHaveTextContent('접수할 팀이 없어요.')
    lookAt('bowler')
    apply()
    expect(title()).toBe('신청했어요 1명 · 오후 6:10')

    lookAt('operator')
    expect(title()).toBe('직원 화면')
    const link = within(group('접수 대기')).getByRole('link')
    expect(link).toHaveTextContent('1명 오후 6:10 새 신청')
    expect(link).toHaveClass('entry-link--new')
    // 표시를 볼 수 없는 화면 읽기 프로그램에는 글로 알린다
    expect(document.querySelector('[aria-live="polite"].sr-only')).toHaveTextContent('오후 6:10에 신청한 1명이 접수를 기다려요.')
    // 1~2분 지나면 표시만 사라진다
    wait(120_000)
    expect(within(group('접수 대기')).getByRole('link')).toHaveTextContent(/^1명 오후 6:10$/)
  })

  it('지운 기록을 되돌려 예전 신청이 돌아온 것은 새 신청으로 알리지 않는다', () => {
    start(addEntry(OPEN, [[]], new Date().toISOString())!)
    wait(180_000)
    lookAt('operator')
    const before = saved()
    act(() => void saveState({ ...before, entries: [] }))
    sync()
    act(() => void saveState(before))
    sync()
    expect(within(group('접수 대기')).getByRole('link')).toHaveTextContent(/^1명 오후 6:10$/)
    expect(document.querySelector('[data-alert="new-team"]')).toBeEmptyDOMElement()
  })

  it("직원이 다른 화면을 보고 있어도 오른쪽 위 '직원 화면' 버튼에 접수를 기다리는 팀 수가 나온다 [확정 2026-12-29]", () => {
    start(BOWLING)
    lookAt('operator')
    follow(/^11번 레인/)
    expect(title()).toBe('11번 레인 성공 확인 1명 · 오후 6:00')
    const back = () => screen.getByRole('link', { name: /^직원 화면/ })
    const alert = () => document.querySelector('[data-alert="new-team"]')
    // 기다리는 팀이 없으면 적지 않는다
    expect(back()).toHaveAccessibleName('직원 화면')
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    lookAt('bowler')
    apply()

    lookAt('operator')
    expect(back()).toHaveAccessibleName('직원 화면 접수 대기 1팀')
    expect(screen.getByText('접수 대기 1팀')).toHaveClass('work-count--new')
    expect(alert()).toHaveTextContent('오후 6:10에 신청한 1명이 접수를 기다려요.')
    // 하던 일은 그대로다
    expect(screen.getByRole('radio', { name: '통과' })).toBeChecked()
    // 새로 신청한 팀을 접수하면 앞서 기다리던 팀이 있어도 밝은 표시는 없다
    lookAt('bowler')
    press('처음으로')
    wait(120_000)
    lookAt('operator')
    expect(screen.getByText('접수 대기 1팀')).not.toHaveClass('work-count--new')
    lookAt('bowler')
    apply()
    lookAt('operator')
    expect(screen.getByText('접수 대기 2팀')).toHaveClass('work-count--new')
    act(() => {
      saveState(acceptEntry(saved(), 3, 13)!)
      sync()
    })
    expect(screen.getByText('접수 대기 1팀')).not.toHaveClass('work-count--new')
    expect(alert()).toBeEmptyDOMElement()
    // 새 신청 표시는 1~2분 뒤에 사라지고, 접수할 때까지 팀 수는 남는다
    wait(120_000)
    expect(back()).toHaveAccessibleName('직원 화면 접수 대기 1팀')
    expect(screen.getByText('접수 대기 1팀')).not.toHaveClass('work-count--new')

    fireEvent.click(back())
    sync()
    // 직원 화면에는 묶음에 적혀 있다
    expect(screen.queryByRole('link', { name: /^직원 화면/ })).not.toBeInTheDocument()
    accept('1명 · 오후 6:10', 12)
    expect(alert()).toBeEmptyDOMElement()
    follow(/^11번 레인/)
    expect(back()).toHaveAccessibleName('직원 화면')
  })

  it('접수하면 볼러용 화면이 접수됐다고 바뀌고, 5초 뒤 첫 화면으로 돌아간다', () => {
    start(OPEN)
    apply()
    expect(title()).toBe('신청했어요 1명 · 오후 6:10')
    expect(document.body).toHaveTextContent('직원에게 말해 주세요')
    lookAt('operator')
    follow(/^1명 오후 6:10/)
    press('11번 레인')
    fireEvent.click(button('접수하기'))
    lookAt('bowler')
    expect(title()).toBe('11번 레인 접수됐어요')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByText('볼링을 마치면 여기서 ‘성공 인증하기’를 눌러 주세요.')).toBeInTheDocument()
    expect(screen.getByText('히든 미션에 성공하면 바로 직원에게 알려 주세요.')).toBeInTheDocument()
    expect(region('달성 점수')).toHaveTextContent('2게임 합계 350점 이상')
    expect(document.body).not.toHaveTextContent('더블 스타트')
    expect(document.body).not.toHaveTextContent('직원에게 말해 주세요')
    wait(END_MS - 100)
    expect(title()).toBe('11번 레인 접수됐어요')
    wait(100)
    expect(button('도전하기')).toBeInTheDocument()
  })

  it("기다리지 않고 '처음으로'를 눌러도 된다", () => {
    start(OPEN)
    apply()
    act(() => void saveState(acceptEntry(saved(), 1, 11)!))
    sync()
    press('처음으로')
    expect(button('도전하기')).toBeInTheDocument()
  })

  it('신청한 화면이 떠 있을 때 연습 기록을 지우면 볼러용 화면은 첫 화면으로 간다', () => {
    start(OPEN)
    apply()
    expect(saveState({ ...saved(), status: 'preparing', box: null, entries: [] })).toBe(true)
    sync()
    expect(title()).toBe('이벤트를 준비하고 있어요')
    expect(readInUse()).toBeNull()
  })

  it('떠 있는 신청을 취소하면 볼러용 화면에도 취소됐다고 나온다', () => {
    start(OPEN)
    apply()
    lookAt('operator')
    follow(/^1명 오후 6:10/)
    press('신청 취소')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '신청 취소하기' }))
    lookAt('bowler')
    expect(title()).toBe('1명 · 오후 6:10 취소됐어요')
    expect(screen.getByText('다시 도전하려면 새로 신청해 주세요.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '달성 점수' })).not.toBeInTheDocument()
    wait(END_MS)
    expect(button('도전하기')).toBeInTheDocument()
  })
})

describe('볼러가 성공 인증을 하는 사이에 직원이 레인을 바꾸거나 접수할 때', () => {
  /** 11번 레인(1명)이 볼링 중이고, 두 명이 새로 신청해 접수를 기다린다 */
  const NEXT = addEntry(BOWLING, [[], []], '2026-12-16T09:05:00.000Z')!
  /** 그 두 명을 11번 레인에 접수하면서, 치던 한 명은 취소됐다 */
  const REPLACED = acceptEntry(NEXT, 2, 11)!

  /** “몇 번 레인인가요?”에 나온 레인 */
  const lanes = () => screen.getAllByRole('button', { name: /^\d+번 레인/ }).map((b) => b.textContent)
  /** 직원이 볼링 중인 팀의 레인을 바꾸고, 다시 볼러용 화면을 본다 */
  const move = (from: number, to: number) => {
    lookAt('operator')
    follow(new RegExp(`^${from}번 레인`))
    press('레인 바꾸기')
    confirm(`${to}번 레인`)
    confirm('바꾸기')
    expect(screen.getByRole('status')).toHaveTextContent(`${from}번 레인을 ${to}번 레인으로 바꿨어요.`)
    lookAt('bowler')
  }
  /** 두 명을 11번 레인에 접수하려고 '접수하기'까지 누른다. 앞 팀이 남아 있다는 창이 뜬다 */
  const askBefore = () => {
    lookAt('operator')
    follow(/^2명 오후 6:05/)
    press('11번 레인 볼링 중')
    press('접수하기')
    expect(screen.getByRole('dialog')).toHaveAccessibleName('11번 레인에 앞 팀이 남아 있어요')
  }
  const CLAIMING = '오후 6:00에 신청한 1명이에요. 지금 볼러용 화면에서 인증을 기다리고 있어요. 먼저 확인해 주세요.'
  const inDialog = (role: 'button' | 'link') => within(screen.getByRole('dialog')).getAllByRole(role).map((el) => el.textContent)

  it("레인을 바꾸면 '몇 번 레인인가요?'에도, 이미 연 '맞나요?'에도 새 레인이 바로 나온다 [확정 2026-12-30]", () => {
    start(BOWLING)
    follow('성공 인증하기')
    expect(title()).toBe('몇 번 레인인가요?')
    expect(lanes()).toEqual(['11번 레인'])
    move(11, 19)
    expect(title()).toBe('몇 번 레인인가요?')
    expect(lanes()).toEqual(['19번 레인'])

    press('19번 레인')
    expect(title()).toBe('19번 레인이 맞나요?')
    move(19, 27)
    expect(title()).toBe('27번 레인이 맞나요?')
    expect(document.body).not.toHaveTextContent('19번 레인')
    // 새 레인으로 인증을 요청한다
    press('인증 요청하기')
    expect(title()).toBe('27번 레인 직원이 확인하고 있어요')
    lookAt('operator')
    expect(region('27번 레인이 인증을 기다려요')).toBeInTheDocument()
  })

  it("두 팀의 레인을 서로 바꾸면, '맞나요?'를 연 볼러에게는 자기 팀이 새 레인으로 나온다 [제안]", () => {
    start(acceptEntry(NEXT, 2, 12)!)
    follow('성공 인증하기')
    press('11번 레인')
    lookAt('operator')
    follow(/^12번 레인/)
    press('레인 바꾸기')
    confirm('11번 레인 볼링 중')
    expect(screen.getByRole('dialog')).toHaveTextContent('오후 6:00에 신청한 1명이 11번 레인에서 치고 있어요. 두 팀의 레인을 서로 바꿔요.')
    confirm('서로 바꾸기')
    expect(screen.getByRole('status')).toHaveTextContent('12번 레인과 11번 레인을 서로 바꿨어요.')
    lookAt('bowler')
    expect(title()).toBe('12번 레인이 맞나요?')
    expect(document.body).toHaveTextContent('오후 6:00에 신청한 1명이에요. 맞으면 인증을 요청해 주세요.')
    press('레인 다시 고르기')
    expect(lanes()).toEqual(['11번 레인', '12번 레인'])
    press('11번 레인')
    expect(document.body).toHaveTextContent('오후 6:05에 신청한 2명이에요.')
  })

  it('레인을 서로 바꾸려는 사이에 그 레인의 팀이 인증을 요청하면, 바꾸지 않고 먼저 확인하게 한다 [제안]', () => {
    start(acceptEntry(NEXT, 2, 12)!)
    lookAt('operator')
    follow(/^12번 레인/)
    press('레인 바꾸기')
    confirm('11번 레인 볼링 중')
    expect(inDialog('button')).toContain('서로 바꾸기')
    askClaim('11번 레인')
    lookAt('operator')
    expect(inDialog('button')).not.toContain('서로 바꾸기')
    expect(screen.getByRole('dialog')).toHaveTextContent('오후 6:00에 신청한 1명이 볼러용 화면에서 인증을 기다리고 있어요. 먼저 확인해 주세요.')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('link', { name: '그 팀 먼저 확인하기' }))
    expect(title()).toBe('11번 레인 성공 확인 1명 · 오후 6:00')
    expect(saved().entries.map((e) => e.lane)).toEqual([11, 12])
  })

  it("'서로 바꾸기'를 누르는 순간 그 레인의 팀이 인증을 요청했으면 바꾸지 않는다 [제안]", () => {
    const two = acceptEntry(NEXT, 2, 12)!
    start(two)
    lookAt('operator')
    follow(/^12번 레인/)
    press('레인 바꾸기')
    confirm('11번 레인 볼링 중')
    // 운영자용 화면이 새로 그려지기 전에 볼러용 화면이 알렸다
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 1 }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '서로 바꾸기' }))
    expect(saved().entries).toEqual(two.entries)
  })

  it("인증을 기다리는 팀의 레인에는 새 팀을 접수할 수 없고, '앞 팀 먼저 확인하기'로 그 팀을 확인한 뒤에 접수한다 [제안]", () => {
    start(NEXT)
    askClaim('11번 레인')
    expect(title()).toBe('11번 레인 직원이 확인하고 있어요')
    askBefore()
    expect(screen.getByRole('dialog')).toHaveTextContent(CLAIMING)
    expect(inDialog('button')).toEqual(['레인 바꾸기'])
    expect(inDialog('link')).toEqual(['앞 팀 먼저 확인하기'])
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('link', { name: '앞 팀 먼저 확인하기' }))
    expect(title()).toBe('11번 레인 성공 확인 1명 · 오후 6:00')
    expect(screen.getByText('볼러용 화면에서 기다리고 있어요.')).toBeInTheDocument()
    // 아무도 취소되지 않았고, 볼러는 그대로 기다린다
    expect(saved().entries).toEqual(NEXT.entries)
    lookAt('bowler')
    expect(title()).toBe('11번 레인 직원이 확인하고 있어요')

    lookAt('operator')
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    press('인증 확인')
    lookAt('bowler')
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 2장')
    accept('2명 · 오후 6:05', 11)
    expect(saved().entries.map((e) => [e.status, e.lane])).toEqual([['drawing', 11], ['bowling', 11]])
    // 그 레인에 새 팀이 와도, 뽑으려던 볼러의 화면은 밀리지 않는다
    lookAt('bowler')
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 2장')
  })

  it("앞 팀을 취소하고 접수할지 읽는 사이에 앞 팀이 인증을 요청하면, 창에서 '접수하기'가 없어진다 [제안]", () => {
    start(NEXT)
    askBefore()
    expect(screen.getByRole('dialog')).toHaveTextContent('오후 6:00에 신청한 1명이에요. 접수하면 앞 팀은 취소돼요.')
    expect(inDialog('button')).toEqual(['접수하기', '레인 바꾸기'])
    askClaim('11번 레인')
    lookAt('operator')
    expect(screen.getByRole('dialog')).toHaveTextContent(CLAIMING)
    expect(inDialog('button')).toEqual(['레인 바꾸기'])
    expect(saved().entries).toEqual(NEXT.entries)
  })

  it("'접수하기'를 누르는 순간 앞 팀이 인증을 요청했으면 앞 팀을 취소하지 않는다 [제안]", () => {
    start(NEXT)
    askBefore()
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 1 }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '접수하기' }))
    expect(saved().entries).toEqual(NEXT.entries)
  })

  it("늦게 온 앞 팀이 새 팀의 레인을 눌러 기다려도, 직원이 '앞 팀 확인하기'로 확인하면 앞 팀이 뽑는다 [제안]", () => {
    start(REPLACED)
    askClaim('11번 레인 오후 6:05 신청')
    lookAt('operator')
    follow('성공 확인')
    expect(title()).toBe('11번 레인 성공 확인 2명 · 오후 6:05')
    expect(region('앞 팀')).toHaveTextContent(
      '지금 온 팀이 오후 6:00에 신청한 1명이면 ‘앞 팀 확인하기’를 눌러 주세요. 이 팀을 접수하면서 취소한 팀이에요.',
    )
    follow('앞 팀 확인하기')
    expect(title()).toBe('11번 레인 성공 확인 1명 · 오후 6:00')
    expect(screen.getByText('볼러용 화면에서 기다리고 있어요.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    expect(screen.getByText('확인하면 볼러용 화면에서 바로 뽑아요.')).toBeInTheDocument()
    press('인증 확인')
    expect(screen.getByRole('status')).toHaveTextContent('11번 레인(오후 6:00 신청)의 인증을 확인했어요. 볼러용 화면에서 2장을 뽑아요.')

    // 같은 레인의 두 팀을 가를 수 있게, 뽑기 전에도 뽑는 동안에도 언제 신청한 몇 명인지 적는다
    lookAt('bowler')
    expect(title()).toBe('11번 레인 성공 확인 오후 6:00에 신청한 1명 뽑기권 2장')
    toDraw()
    expect(title()).toBe('11번 레인 캡슐 뽑기 오후 6:00에 신청한 1명')
    drop()
    expect(saved().draws.map((d) => d.entryNo)).toEqual([1])
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 2, drawn: 1 })
    // 새 팀은 그대로 볼링 중이다
    expect(entry(2)).toEqual(REPLACED.entries[1])
  })
})

describe('다 뽑고 상품을 주고받을 때', () => {
  /** 11번 레인이 2장을 뽑아 결과가 떠 있다. 12번 레인은 뽑기 대기 */
  const RESULT = drawRest(DRAWING, NOW.toString(), pickLast)!
  const card = () => screen.queryByRole('region', { name: '11번 레인 뽑기 끝' })

  it('뽑는 중이던 직원 화면 맨 위가 뽑기 끝으로 바뀌고, 그 자리에서 바로 상품 지급으로 간다 [확정 2026-12-29]', () => {
    vi.spyOn(Math, 'random').mockImplementation(pickFirst)
    start(DRAWING)
    drop()
    openCapsule()
    wait(5000)
    lookAt('operator')
    expect(region('11번 레인 뽑는 중')).toBeInTheDocument()
    expect(card()).not.toBeInTheDocument()
    lookAt('bowler')
    vi.mocked(Math.random).mockImplementation(pickLast)
    drop()
    // 마지막 장도 볼러가 열 때까지는 뽑는 중이다
    lookAt('operator')
    expect(region('11번 레인 뽑는 중')).toBeInTheDocument()
    expect(card()).not.toBeInTheDocument()
    lookAt('bowler')
    openCapsule()
    wait(1500)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    lookAt('operator')
    expect(screen.queryByRole('region', { name: '11번 레인 뽑는 중' })).not.toBeInTheDocument()
    expect(card()).toHaveTextContent('11번 레인 뽑기 끝줄 상품 2개 · 1등 1개상품 지급')
    expect(screen.getByText('11번 레인이 뽑기를 마쳤어요.')).toHaveAttribute('aria-live', 'polite')
    // 아래 목록에도 그대로 있다
    expect(within(group('상품 지급')).getByRole('link')).toHaveTextContent('11번 레인 2개 남음')
    fireEvent.click(within(card()!).getByRole('link', { name: '상품 지급' }))
    expect(title()).toBe('11번 레인 상품 지급 2개')
  })

  it("볼러가 '처음으로'를 먼저 눌러도 직원 화면에는 남고, 상품을 다 주거나 다음 팀이 뽑으면 사라진다", () => {
    start(RESULT)
    wait(SETTLE_MS)
    press('처음으로')
    expect(button('도전하기')).toBeInTheDocument()
    lookAt('operator')
    expect(card()).toHaveTextContent('11번 레인 뽑기 끝줄 상품 2개상품 지급')
    follow(/^12번 레인/)
    press('인증 확인')
    expect(region('12번 레인 뽑는 중')).toBeInTheDocument()
    expect(card()).not.toBeInTheDocument()
    expect(within(group('상품 지급')).getByRole('link')).toHaveTextContent('11번 레인 2개 남음')
  })

  it('상품을 모두 주면 볼러용 화면이 모두 드렸다고 알리고, 5초 뒤 첫 화면으로 돌아간다 [확정 2026-12-29]', () => {
    start(RESULT)
    // 주기 전에는 저절로 닫히지 않는다 [확정 2026-12-21]
    wait(60_000)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    lookAt('operator')
    follow('상품 지급')
    fireEvent.click(button('남은 2개 모두 지급'))
    lookAt('bowler')
    expect(title()).toBe('11번 레인 상품을 모두 드렸어요')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByText('함께해 주셔서 고마워요. 못 받은 상품이 있으면 직원에게 말해 주세요.')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('상품을 받으세요')
    wait(END_MS - 100)
    expect(title()).toBe('11번 레인 상품을 모두 드렸어요')
    wait(100)
    expect(button('도전하기')).toBeInTheDocument()
    expect(saved().resultNo).toBeNull()
    lookAt('operator')
    follow('직원 화면으로')
    expect(card()).not.toBeInTheDocument()
  })

  it('잘못 눌러 바로 지급을 취소하면 볼러용 화면은 결과로 돌아가고, 저절로 닫히지 않는다', () => {
    start(RESULT)
    lookAt('operator')
    follow('상품 지급')
    press('남은 2개 모두 지급')
    press(/지급 취소$/)
    confirm('지급 취소하기')
    lookAt('bowler')
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(document.querySelector('.draw-list')).not.toHaveTextContent('지급 완료')
    wait(END_MS * 2)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
  })

  it('1등이 모두 나와 남은 장수가 있으면, 상품을 다 준 뒤에도 보관했다고 알리고 직원에게 할 말을 적어 준다', () => {
    start(drawRest(ONE_LEFT, NOW.toString(), pickFirst)!)
    expect(title()).toBe('1등이 모두 나왔어요 11번 레인')
    expect(screen.getByText('직원에게 레인 번호를 말하고 상품을 받으세요.')).toBeInTheDocument()
    lookAt('operator')
    expect(card()).toHaveTextContent('11번 레인 뽑기 끝줄 상품 3개 · 1등 3개남은 뽑기 1장은 새 회차에서 이어서 뽑아요.상품 지급')
    follow('상품 지급')
    fireEvent.click(button('남은 3개 모두 지급'))
    lookAt('bowler')
    expect(title()).toBe('11번 레인 상품을 모두 드렸어요')
    // 다 끝난 것처럼 인사하지 않고, 닫히기 전에 화면 읽기 프로그램도 읽는다
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleDescription(
      '남은 뽑기 1장은 보관했어요. 새 회차가 열리면 직원에게 ‘11번 레인, 오후 6:00 신청’이라고 말하고 이어서 뽑으세요.',
    )
    expect(document.body).not.toHaveTextContent('고마워요')
    wait(END_MS)
    expect(screen.getByRole('heading', { name: '1등이 모두 나왔어요' })).toBeInTheDocument()
  })

  it('저장하지 못하면 첫 화면으로 가지 않고 알린다. 다시 저장하면 5초 뒤에 돌아간다', () => {
    start(RESULT)
    act(() => void saveState(givePrizes(saved(), 1, NOW.toString())!))
    sync()
    const broken = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('꽉 참', 'QuotaExceededError')
    })
    act(() => vi.advanceTimersByTime(END_MS))
    expect(title()).toBe('11번 레인 상품을 모두 드렸어요')
    expect(screen.getByText(/저장하지 못해 닫지 않았어요/)).toHaveAttribute('role', 'alert')
    broken.mockRestore()
    press('다시 저장하기')
    expect(title()).toBe('11번 레인 상품을 모두 드렸어요')
    expect(screen.queryByText(/저장하지 못해 닫지 않았어요/)).not.toBeInTheDocument()
    wait(END_MS)
    expect(button('도전하기')).toBeInTheDocument()
    expect(saved().resultNo).toBeNull()
  })

  it('다음 팀이 한 장도 뽑지 않고 멈추면 앞 팀의 칸이 다시 보이지만, 방금 마쳤다고 읽지 않는다', () => {
    start(RESULT)
    lookAt('operator')
    follow(/^12번 레인/)
    press('인증 확인')
    press('잠시 멈추기')
    confirm('잠시 멈추기')
    expect(card()).toHaveTextContent('줄 상품 2개')
    expect(screen.queryByText('11번 레인이 뽑기를 마쳤어요.')).not.toBeInTheDocument()
  })
})

describe('볼러용 화면을 쓰는 동안에는 뽑기를 기다린다', () => {
  const passed = () => {
    lookAt('operator')
    follow(/^11번 레인/)
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
  }

  it('다른 팀이 고르는 중이면 저장만 하고, 고르던 것은 그대로다. 비면 시작할 수 있다', () => {
    start(BOWLING)
    toJoin()
    press('1명')
    press('더블 스타트')
    passed()
    expect(document.body).toHaveTextContent('볼러용 화면에서 다른 팀이 고르는 중이라 지금은 저장만 해요. 볼러용 화면이 비면 뽑아요.')
    expect(screen.queryByRole('button', { name: '인증 확인' })).not.toBeInTheDocument()
    press('2장 저장하기')
    expect(entry(1).status).toBe('ready')
    expect(group('뽑기 대기')).toHaveTextContent(
      '볼러용 화면에서 다른 팀이 고르는 중이라 아직 시작할 수 없어요. 볼러용 화면이 비면 시작해 주세요.',
    )
    // 시작할 수 없는 동안에는 레인 옆에도 버튼이 없다
    expect(within(group('뽑기 대기')).queryByRole('button')).not.toBeInTheDocument()

    lookAt('bowler')
    expect(button('더블 스타트')).toHaveAttribute('aria-pressed', 'true')
    press('고른 내용 확인')
    press('신청하기')
    lookAt('operator')
    expect(group('뽑기 대기')).toHaveTextContent('볼러용 화면에 방금 신청한 팀이 떠 있어 아직 시작할 수 없어요. 그 팀을 접수한 뒤에 시작해 주세요.')
    expect(within(group('뽑기 대기')).queryByRole('button')).not.toBeInTheDocument()

    // 접수하면 '접수됐어요'가 떠 있어도 바로 시작할 수 있다
    accept('1명 · 오후 6:10', 12)
    expect(group('뽑기 대기')).not.toHaveTextContent('시작할 수 없어요')
    expect(button('11번 레인 2장 뽑기 시작')).toBeInTheDocument()
    follow(/^11번 레인 2장/)
    press('인증 확인')
    lookAt('bowler')
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 2장')
  })

  it('버튼을 누르는 순간 볼러가 고르기 시작했어도 시작하지 않고 저장만 한다', () => {
    start(BOWLING)
    passed()
    expect(button('인증 확인')).toBeInTheDocument()
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'choosing' }))
    fireEvent.click(button('인증 확인'))
    expect(entry(1).status).toBe('ready')
  })

  it('뽑기 대기의 뽑기 시작도 누르는 순간에 한 번 더 본다', () => {
    start(judgeEntry(BOWLING, 1, PASS)!)
    lookAt('operator')
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'choosing' }))
    fireEvent.click(button('11번 레인 2장 뽑기 시작'))
    expect(entry(1).status).toBe('ready')
    sync()
    expect(group('뽑기 대기')).toHaveTextContent('볼러용 화면에서 다른 팀이 고르는 중이라 아직 시작할 수 없어요.')
    expect(within(group('뽑기 대기')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('앞 팀이 캡슐을 다 열 때까지 다음 팀을 시작할 수 없고, 무엇이 나왔는지도 먼저 보이지 않는다', () => {
    start(DRAWING)
    wait(SETTLE_MS)
    press('한 장 뽑기')
    wait(CAPSULE_STOP_MS)
    lookAt('operator')
    expect(region('11번 레인 뽑는 중')).toHaveTextContent('남은 뽑기 1장 · 1장 뽑음')
    lookAt('bowler')
    press('캡슐 열기')
    wait(CAPSULE_OPEN_MS + 500)
    press('한 장 뽑기')
    wait(CAPSULE_STOP_MS)

    // 마지막 장은 누른 순간 끝났지만, 캡슐은 아직 닫혀 있다
    expect(entry(1).status).toBe('done')
    lookAt('operator')
    expect(region('11번 레인 뽑는 중')).toHaveTextContent('볼러용 화면에서 캡슐을 열고 있어요.')
    expect(group('상품 지급')).toHaveTextContent('0팀')
    expect(screen.queryByRole('region', { name: '끝난 팀' })).not.toBeInTheDocument()
    expect(group('뽑기 대기')).toHaveTextContent('11번 레인이 캡슐을 여는 중이라 아직 시작할 수 없어요. 다 연 뒤에 시작해 주세요.')
    expect(within(group('뽑기 대기')).queryByRole('button')).not.toBeInTheDocument()

    lookAt('bowler')
    press('캡슐 열기')
    wait(CAPSULE_OPEN_MS + 1500)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    lookAt('operator')
    expect(screen.queryByRole('region', { name: '11번 레인 뽑는 중' })).not.toBeInTheDocument()
    expect(within(group('상품 지급')).getByRole('link')).toHaveTextContent('11번 레인 2개 남음')
    expect(group('뽑기 대기')).not.toHaveTextContent('시작할 수 없어요')
  })

  it("레인을 누르려는 순간 그 자리에 '뽑기 시작'이 나와도 바로 시작되지 않는다", () => {
    start(judgeEntry(BOWLING, 1, PASS)!)
    toJoin()
    lookAt('operator')
    expect(within(group('뽑기 대기')).queryByRole('button')).not.toBeInTheDocument()
    localStorage.removeItem(IN_USE_KEY)
    sync()
    fireEvent.click(button('11번 레인 2장 뽑기 시작'))
    expect(entry(1).status).toBe('ready')
    wait(500)
    fireEvent.click(button('11번 레인 2장 뽑기 시작'))
    expect(entry(1).status).toBe('drawing')
  })

  it('쓰던 창을 닫거나 새로고침하면 바로 비고, 갑자기 꺼졌던 것은 다시 켤 때 지운다', () => {
    start(OPEN)
    toJoin()
    expect(readInUse()).toEqual({ at: 'choosing' })
    act(() => void window.dispatchEvent(new Event('pagehide')))
    expect(readInUse()).toBeNull()

    // 갑자기 꺼지면 치울 틈이 없다. 창을 먼저 닫아 두고 남은 것을 흉내 낸다
    cleanup()
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'number', no: 7 }))
    openWindow('/')
    expect(readInUse()).toBeNull()
  })

  it('규칙만 읽는 중이면 기다리지 않는다. 고르다가 규칙을 다시 보는 중이면 기다린다', () => {
    start(OPEN)
    press('도전하기')
    follow('도전하기')
    expect(title()).toBe('도전하기 전에 확인해 주세요')
    expect(readInUse()).toBeNull()
    press('확인했어요')
    expect(readInUse()).toEqual({ at: 'choosing' })
    press('1명')
    press('이전')
    press('규칙 다시 보기')
    expect(title()).toBe('도전하기 전에 확인해 주세요')
    expect(readInUse()).toEqual({ at: 'choosing' })
  })

  it('이벤트가 열려 있지 않으면 미션 고르기 주소에 있어도 쓰는 중이 아니다', () => {
    start(pauseEvent(OPEN)!)
    openWindow('/join')
    expect(readInUse()).toBeNull()
  })
})

describe('뽑는 화면이 열려 있을 때 운영자가 하는 일', () => {
  const pause = () => {
    lookAt('operator')
    press('잠시 멈추기')
    confirm('잠시 멈추기')
    lookAt('bowler')
  }

  it('뽑기 전에 멈추면 바로 첫 화면으로 간다', () => {
    start(DRAWING)
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    pause()
    expect(region('잠시 멈췄어요')).toBeInTheDocument()
  })

  it('다음 장을 기다리던 중에 멈춰도 첫 화면으로 간다', () => {
    start(DRAWING)
    drop()
    openCapsule()
    pause()
    expect(region('잠시 멈췄어요')).toBeInTheDocument()
  })

  it('캡슐이 나온 뒤에 멈추면 연 상품까지 보여 주고 첫 화면으로 간다. 알림에는 멈춘 순간의 장수가 나온다', () => {
    start(DRAWING)
    drop()
    pause()
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    press('캡슐 열기')
    wait(CAPSULE_OPEN_MS - 500)
    expect(document.querySelector('.gacha-result .grade-badge')).toHaveTextContent('4등')
    // 모아 보는 화면이 없으므로 있다고 하지 않는다
    expect(document.body).not.toHaveTextContent('모아서 보여 드려요')
    wait(2000)
    expect(region('잠시 멈췄어요')).toBeInTheDocument()
    lookAt('operator')
    expect(screen.getByRole('status')).toHaveTextContent('이벤트를 멈췄어요. 11번 레인의 남은 뽑기 1장은 뽑기 대기로 옮겼어요.')
  })

  it('캡슐이 나오는 중에 멈춰도 여는 때가 늦어지지 않는다', () => {
    start(DRAWING)
    wait(SETTLE_MS)
    fireEvent.click(button('한 장 뽑기'))
    wait(CAPSULE_STOP_MS - 200)
    act(() => void saveState(pauseEvent(saved())!))
    sync()
    wait(200)
    expect(button('캡슐 열기')).not.toHaveAttribute('aria-disabled')
  })

  it('남은 장수를 취소하면 뽑은 상품을 모아 보여 준다', () => {
    start(DRAWING)
    drop()
    openCapsule()
    lookAt('operator')
    press('남은 1장 취소')
    confirm('1장 취소하기')
    expect(screen.getByRole('status')).toHaveTextContent('11번 레인의 남은 뽑기권 1장을 취소했어요.')
    lookAt('bowler')
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
  })

  it('마지막 캡슐을 여는 동안 빠진 성공을 더하면, 다 연 뒤 그 화면에서 이어서 뽑는다', () => {
    start(DRAWING)
    drop()
    openCapsule()
    lookAt('operator')
    follow('빠진 성공 더하기')
    press(/히든 미션$/)
    press('퍼펙트 늘리기')
    // 그사이 볼러가 마지막 장을 뽑았고, 아직 열지 않았다
    lookAt('bowler')
    drop()
    expect(entry(1)).toMatchObject({ status: 'done', drawn: 2 })
    expect(readInUse()).toMatchObject({ at: 'opening', no: 1 })
    lookAt('operator')
    // 다 열 때까지는 남은 장수를 적지 않는다. 마지막 1등이 나왔을 때와 말이 같아야 한다
    expect(document.querySelector('.join-status')).toHaveTextContent(
      /^더하기 1장11번 레인이 캡슐을 여는 중이라 지금은 더하기만 해요\. 다 연 뒤에 뽑아요\.$/,
    )
    press('1장 더하기')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 3 })
    expect(screen.getByRole('status')).toHaveTextContent('11번 레인에 뽑기권 1장을 더했어요. 캡슐을 다 연 뒤에 이어서 뽑아요.')
    expect(document.body).not.toHaveTextContent('뽑기 끝')
    lookAt('bowler')
    openCapsule()
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(screen.getByText('남은 뽑기')).toHaveTextContent('남은 뽑기 1장')
    drop()
    expect(entry(1)).toMatchObject({ status: 'done', drawn: 3 })
  })

  it("한꺼번에 뽑은 캡슐을 여는 동안 더하면, '뽑는 중' 칸의 장수와 버튼은 다 연 뒤에 나온다", () => {
    vi.mocked(Math.random).mockImplementation(pickLast)
    start(ONE_LEFT)
    lookAt('operator')
    follow('빠진 성공 더하기')
    press('볼러 1 히든 미션')
    press('퍼펙트 늘리기')
    lookAt('bowler')
    wait(SETTLE_MS)
    press('남은 2장 한꺼번에 뽑기')
    wait(CAPSULE_STOP_MS)
    lookAt('operator')
    press('1장 더하기')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 5, drawn: 4 })
    expect(region('11번 레인 뽑는 중')).toHaveTextContent(/^11번 레인 뽑는 중볼러용 화면에서 캡슐을 열고 있어요\.$/)
    lookAt('bowler')
    press('모두 열기')
    wait(10_000)
    lookAt('operator')
    expect(region('11번 레인 뽑는 중')).toHaveTextContent('남은 뽑기 1장 · 4장 뽑음')
    expect(button('나중에 이어 뽑기')).toBeInTheDocument()
  })

  it('이벤트를 멈춘 동안 캡슐을 여는 팀에 더하면, 다시 시작한 뒤 뽑기 대기에서 뽑는다고 알린다', () => {
    start(drawForEntry(DRAWING, NOW.toString())!)
    lookAt('operator')
    follow('빠진 성공 더하기')
    press(/히든 미션$/)
    press('퍼펙트 늘리기')
    lookAt('bowler')
    drop()
    act(() => void saveState(pauseEvent(saved())!))
    sync()
    lookAt('operator')
    expect(document.querySelector('.join-status')).toHaveTextContent('이벤트가 멈춰 있어 지금은 더하기만 해요. 다시 시작한 뒤에 뽑아요.')
    press('1장 더하기')
    expect(entry(1).status).toBe('ready')
    expect(screen.getByRole('status')).toHaveTextContent('11번 레인에 뽑기권 1장을 더했어요. 뽑기 대기에서 이어서 뽑아 주세요.')
  })

  it('마지막 1등을 여는 팀에 더하면 1등을 미리 알리지 않고, 볼러의 결과 화면에는 늘어난 장수를 보관했다고 나온다', () => {
    vi.mocked(Math.random).mockImplementation(pickFirst)
    start(ONE_LEFT)
    lookAt('operator')
    follow('빠진 성공 더하기')
    press('볼러 1 히든 미션')
    press('퍼펙트 늘리기')
    lookAt('bowler')
    drop()
    expect(saved().status).toBe('awaiting-round')
    lookAt('operator')
    // 다른 상품이 나왔을 때처럼 이어서 뽑는 것으로 보인다
    expect(document.body).not.toHaveTextContent('지금은 더하기만 해요')
    expect(document.body).not.toHaveTextContent('새 회차')
    press('1장 더하기')
    expect(entry(1)).toMatchObject({ status: 'ready', awarded: 5, drawn: 3 })
    expect(screen.getByRole('status')).toHaveTextContent('11번 레인에 뽑기권 1장을 더했어요. 볼러용 화면에서 2장을 뽑아요.')
    lookAt('bowler')
    openCapsule()
    // 1등 축하가 끝나면 결과 화면이다
    wait(10_000)
    // 직원 화면도 그때 바뀐다. 이어서 뽑는다던 말은 거둔다
    lookAt('operator')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(within(group('뽑기 대기')).getByRole('link')).toHaveTextContent('11번 레인 2장')
    lookAt('bowler')
    expect(title()).toBe('1등이 모두 나왔어요 11번 레인')
    expect(document.body).toHaveTextContent('남은 뽑기 2장은 보관했어요. 새 회차가 열리면 직원에게 ‘11번 레인, 오후 6:00 신청’이라고 말하고 이어서 뽑으세요.')
    // 결과를 읽는 중에 더해도 그대로 있고 장수만 늘어난다
    openWindow('/staff/check?no=1&add=1')
    lookAt('operator')
    press('볼러 2 히든 미션')
    press('퍼펙트 늘리기')
    expect(document.body).toHaveTextContent('새 회차를 기다리고 있어 지금은 더하기만 해요. 새 회차를 연 뒤에 뽑아요.')
    press('1장 더하기')
    lookAt('bowler')
    expect(title()).toBe('1등이 모두 나왔어요 11번 레인')
    expect(document.body).toHaveTextContent('남은 뽑기 3장은 보관했어요. 새 회차가 열리면 직원에게 ‘11번 레인, 오후 6:00 신청’이라고 말하고 이어서 뽑으세요.')
  })

  it("'나중에 이어 뽑기'를 누르면 첫 화면으로 가고, 이어서 뽑으면 뽑기권 안내 없이 남은 장수부터다", () => {
    start(DRAWING)
    drop()
    openCapsule()
    lookAt('operator')
    press('나중에 이어 뽑기')
    expect(screen.getByRole('status')).toHaveTextContent(/^11번 레인의 남은 뽑기 1장을 뽑기 대기로 옮겼어요\.$/)
    lookAt('bowler')
    expect(button('도전하기')).toBeInTheDocument()
    expect(readInUse()).toBeNull()

    lookAt('operator')
    follow(/^11번 레인 1장/)
    press('1장 이어서 뽑기')
    lookAt('bowler')
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(screen.getByText('남은 뽑기')).toHaveTextContent('남은 뽑기 1장')
  })

  it('열지 않은 캡슐이 있으면 다 열어야 다음 팀이 시작한다고 알리고, 다 열면 그 말도 사라진다', () => {
    start(DRAWING)
    drop()
    lookAt('operator')
    press('나중에 이어 뽑기')
    expect(screen.getByRole('status')).toHaveTextContent(/^11번 레인의 남은 뽑기 1장을 뽑기 대기로 옮겼어요\.$/)
    expect(region('11번 레인 뽑는 중')).toHaveTextContent(
      '볼러용 화면에서 캡슐을 열고 있어요.팀이 자리에 없으면 대신 열어 주세요. 다 열어야 다음 팀이 시작할 수 있어요.',
    )
    lookAt('bowler')
    openCapsule()
    wait(1500)
    expect(button('도전하기')).toBeInTheDocument()
    lookAt('operator')
    expect(screen.queryByRole('region', { name: '11번 레인 뽑는 중' })).not.toBeInTheDocument()
    expect(group('뽑기 대기')).toHaveTextContent('11번 레인 1장')
    expect(screen.getByRole('main')).not.toHaveTextContent('열어 주세요')
  })

  it('누르는 사이에 마지막 1등이 나왔으면 보관한 장수를 알리고, 무엇이 나왔는지는 드러내지 않는다', () => {
    start(ONE_LEFT)
    lookAt('operator')
    expect(saveState(drawForEntry(saved(), NOW.toString(), pickFirst)!)).toBe(true)
    press('나중에 이어 뽑기')
    expect(entry(1)).toMatchObject({ status: 'ready', awarded: 4, drawn: 3 })
    expect(screen.getByRole('status')).toHaveTextContent('11번 레인의 남은 뽑기 1장을 뽑기 대기로 옮겼어요.')
  })

  it('열지 않은 캡슐이 있을 때 이벤트를 멈췄으면 팀이 자리에 없다고 하지 않는다', () => {
    start(DRAWING)
    drop()
    lookAt('operator')
    press('잠시 멈추기')
    confirm('잠시 멈추기')
    expect(region('11번 레인 뽑는 중')).toHaveTextContent('볼러용 화면에서 캡슐을 열고 있어요.')
    expect(region('11번 레인 뽑는 중')).not.toHaveTextContent('자리에 없으면')
  })

  it('누르는 사이에 볼러가 마지막 장을 뽑았으면 옮길 것이 없다고 알린다', () => {
    start(drawForEntry(DRAWING, NOW.toString())!)
    lookAt('operator')
    // 운영자용 화면이 새로 그려지기 전에 볼러용 화면이 저장했다
    expect(saveState(drawForEntry(saved(), NOW.toString())!)).toBe(true)
    press('나중에 이어 뽑기')
    expect(screen.getByRole('status')).toHaveTextContent('그사이 11번 레인이 모두 뽑아 남은 뽑기가 없어요.')
    expect(entry(1).status).toBe('done')
  })

  it.each([
    ['뽑기 대기로 되돌리기', '직원 화면'],
    ['성공 확인 고치기', '11번 레인 성공 확인 1명 · 오후 6:00'],
  ])("'%s'를 누르면 첫 화면으로 가고, 뽑기권은 쓰지 않는다", (name, at) => {
    start(DRAWING)
    lookAt('operator')
    press(name)
    expect(title()).toBe(at)
    lookAt('bowler')
    expect(button('도전하기')).toBeInTheDocument()
    expect(entry(1)).toMatchObject({ status: 'ready', drawn: 0 })
  })

  it('누르는 순간 운영자가 이미 멈췄으면 뽑지 않고, 기계도 돌지 않는다', () => {
    start(DRAWING)
    wait(SETTLE_MS)
    expect(saveState(pauseEvent(saved())!)).toBe(true)
    fireEvent.click(button('한 장 뽑기'))
    expect(saved().draws).toEqual([])
    expect(readInUse()).toBeNull()
    expect(region('잠시 멈췄어요')).toBeInTheDocument()
  })

  it('누르는 순간 다른 팀으로 바뀌었으면 그 팀의 뽑기권을 쓰지 않는다', () => {
    start(DRAWING)
    wait(SETTLE_MS)
    const other = saved()
    other.entries[0].status = 'ready'
    other.entries[1].status = 'drawing'
    expect(saveState(other)).toBe(true)
    fireEvent.click(button(/한꺼번에 뽑기/))
    expect(saved().draws).toEqual([])
    expect(title()).toBe('12번 레인 성공 확인 뽑기권 2장')
  })

  it('캡슐이 닫혀 있을 때 연습 기록을 지우면 첫 화면으로 가고, 되돌려도 그 캡슐이 다시 나오지 않는다', () => {
    start(DRAWING)
    drop()
    const before = saved()
    expect(saveState({ ...before, status: 'preparing', box: null, entries: [], draws: [], resultNo: null })).toBe(true)
    sync()
    expect(title()).toBe('이벤트를 준비하고 있어요')
    expect(readInUse()).toBeNull()

    expect(saveState(before)).toBe(true)
    sync()
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(screen.queryByRole('button', { name: '캡슐 열기' })).not.toBeInTheDocument()
    expect(readInUse()).toBeNull()
  })
})

describe('창을 읽는 사이에 볼러가 뽑았을 때', () => {
  /** 이 말은 화면을 떠날 때까지 남는다. 그사이 회차가 끝나도 틀린 말이 되지 않게 지금 상태는 말하지 않는다 */
  const TOO_LATE = '그사이 볼러가 캡슐을 뽑아 열기를 취소하지 못했어요.'

  /** 볼러용 창에서 한 장을 뽑는다. 운영자용 화면의 창은 그대로 떠 있다 */
  const drawMeanwhile = () => {
    lookAt('bowler')
    wait(SETTLE_MS)
    press('한 장 뽑기')
    lookAt('operator')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  }

  it('최종 확인: 열기를 취소하지 못했다고 알린다', () => {
    start(DRAWING)
    lookAt('operator')
    follow('연 내용 보기·열기 취소')
    press('열기 취소')
    drawMeanwhile()
    confirm('열기 취소')
    expect(saved().status).toBe('open')
    expect(screen.getByRole('status').textContent).toBe(TOO_LATE)
  })

  it('새 회차 열기: 창이 말없이 사라지지 않고, 취소하지 못했다고 알린다', () => {
    start(ROUND_2)
    lookAt('operator')
    follow('새 회차 열기 취소')
    press('열기 취소')
    drawMeanwhile()
    confirm('열기 취소')
    expect(saved().status).toBe('open')
    expect(screen.getByRole('status').textContent).toBe(TOO_LATE)
    expect(screen.queryByRole('button', { name: '열기 취소' })).not.toBeInTheDocument()
  })

  it('남은 장수 취소: 모두 뽑아 취소할 것이 없다고 알린다', () => {
    start(drawForEntry(DRAWING, NOW.toString(), pickLast)!)
    lookAt('operator')
    press('남은 1장 취소')
    drawMeanwhile()
    // 창을 띄운 칸이 남아 있는 동안에는 '캡슐을 열고 있어요' 칸을 하나 더 만들지 않는다
    expect(screen.getAllByRole('region', { name: '11번 레인 뽑는 중' })).toHaveLength(1)
    confirm('1장 취소하기')
    expect(entry(1)).toMatchObject({ drawn: 2, voided: 0 })
    expect(screen.getByRole('status')).toHaveTextContent('그사이 11번 레인이 모두 뽑아 취소할 뽑기권이 없어요.')
    expect(region('11번 레인 뽑는 중')).toHaveTextContent('볼러용 화면에서 캡슐을 열고 있어요.')
  })

  /** 1등이 1개 남은 때 직원이 멈추기 창을 읽는 사이, 볼러가 그 1등을 뽑는다 */
  const lastFirstWhilePausing = () => {
    vi.mocked(Math.random).mockImplementation(pickFirst)
    start(ONE_LEFT)
    lookAt('operator')
    press('잠시 멈추기')
    drawMeanwhile()
    expect(saved().status).toBe('awaiting-round')
  }
  /** 볼러가 닫힌 캡슐을 연다 */
  const openLast = () => {
    lookAt('bowler')
    wait(CAPSULE_STOP_MS)
    press('캡슐 열기')
    wait(CAPSULE_OPEN_MS + 6000)
    lookAt('operator')
  }

  it('잠시 멈추기: 마지막 1등이 나와도 창과 버튼이 그대로 있고, 무엇이 나왔는지 말하지 않은 채 멈추지 못했다고 알린다', () => {
    lastFirstWhilePausing()
    expect(screen.getByRole('dialog').textContent).toBe(
      '이벤트를 잠시 멈출까요?11번 레인의 남은 뽑기 1장은 뽑기 대기로 옮겨요. 멈춘 동안에는 도전과 뽑기를 할 수 없어요. 접수, 성공 확인, 상품 지급은 할 수 있어요.잠시 멈추기닫기',
    )
    confirm('잠시 멈추기')
    expect(saved().status).toBe('awaiting-round')
    expect(screen.getByRole('status').textContent).toBe('볼러가 캡슐을 여는 중이라 지금은 멈추지 못했어요. 다 연 뒤에 다시 확인해 주세요.')
    expect(region('이벤트 상태').textContent).toBe('이벤트 진행 중남은 1등 1 / 3개잠시 멈추기')
    // 다 열면 지난 말은 거두고 까닭이 나온다
    openLast()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(region('이벤트 상태')).toHaveTextContent('1등이 모두 나왔어요.')
    expect(within(region('이벤트 상태')).queryByRole('button')).not.toBeInTheDocument()
  })

  it('잠시 멈추기: 창을 닫지 않은 채 볼러가 다 열면 창을 거두고 까닭을 보여 준다', () => {
    lastFirstWhilePausing()
    openLast()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(region('이벤트 상태')).toHaveTextContent('1등이 모두 나왔어요.')
  })

  it('영업 끝내기: 캡슐을 여는 팀이 있으면 끝내지 않고, 뽑기 대기의 뽑기권도 그대로 둔다 [제안]', () => {
    // 뽑는 팀이 없어야 이 창이 열린다. 멈춘 사이에 창을 열었고, 창을 읽는 사이에 다시 시작했다
    start(pauseEvent(drawForEntry(DRAWING, NOW.toString(), pickLast)!)!)
    lookAt('operator')
    press('영업을 끝낼 때')
    press('영업 끝내기')
    act(() => void saveState(startDrawing(resumeEvent(saved())!, 1)!))
    drawMeanwhile()
    expect(screen.getByRole('dialog')).toHaveTextContent('11번 레인이 캡슐을 여는 중이라 아직 끝낼 수 없어요. 다 연 뒤에 다시 눌러 주세요.')
    confirm('영업 끝내기')
    expect(entry(2)).toMatchObject({ status: 'ready', voided: 0 })
    expect(saved().joinClosedAt).toBeUndefined()
    expect(screen.getByRole('status')).toHaveTextContent('볼러용 화면에서 뽑거나 인증을 기다리는 팀이 있어 영업을 끝내지 못했어요.')
  })
})

describe('영업을 끝낼 때', () => {
  const card = () => region('영업을 끝낼 때')
  /** 접어 둔 칸을 펼친 뒤의 '영업 끝내기'. 끝낼 수 없는 동안에는 없다 */
  const end = () => within(card()).queryByRole('button', { name: '영업 끝내기' })
  const unfold = () => {
    lookAt('operator')
    press('영업을 끝낼 때')
  }
  /** 확인 창에 한 줄씩 적힌 것 */
  const rows = () => within(screen.getByRole('dialog')).queryAllByRole('listitem').map((li) => li.textContent)

  it('뽑거나 캡슐을 여는 팀이 있으면 버튼 대신 까닭을 적고, 다 열면 끝낼 수 있다 [제안]', () => {
    start(DRAWING)
    unfold()
    expect(card()).toHaveTextContent('11번 레인이 뽑는 중이라 아직 끝낼 수 없어요. 11번 레인이 끝난 뒤에 눌러 주세요.')
    expect(end()).not.toBeInTheDocument()

    lookAt('bowler')
    wait(SETTLE_MS)
    press('남은 2장 한꺼번에 뽑기')
    wait(CAPSULE_STOP_MS)
    expect(entry(1).status).toBe('done')
    lookAt('operator')
    expect(card()).toHaveTextContent('11번 레인이 캡슐을 여는 중이라 아직 끝낼 수 없어요. 다 연 뒤에 눌러 주세요.')
    expect(end()).not.toBeInTheDocument()

    lookAt('bowler')
    press('모두 열기')
    wait(2 * CAPSULE_OPEN_MS + 8000)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    lookAt('operator')
    expect(card()).not.toHaveTextContent('끝낼 수 없어요')
    press('영업 끝내기')
    expect(rows()).toEqual(['남은 뽑기권 2장 취소', '줄 상품 2개 그대로 남아요', '새 도전 그만 받아요'])
    confirm('영업 끝내기')
    expect(region('영업을 끝냈어요.')).toHaveTextContent('뽑기권 2장을 취소했어요. 줄 상품은 그대로 있어요.')
    expect(entry(2)).toMatchObject({ status: 'done', voided: 2 })
    // 방금 뽑은 팀은 상품을 받을 수 있게 결과 화면이 남는다
    expect(within(group('상품 지급')).getByRole('link')).toHaveTextContent('11번 레인 2개 남음')
    lookAt('bowler')
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
  })

  it('창을 읽는 사이에 인증을 요청한 팀이 있으면 끝내지 않고 까닭을 적는다. 그 팀이 나가면 끝낼 수 있다 [제안]', () => {
    start(BOWLING)
    unfold()
    press('영업 끝내기')
    expect(rows()).toEqual(['볼링 중 1팀 취소', '새 도전 그만 받아요'])
    askClaim('11번 레인')
    lookAt('operator')
    expect(screen.getByRole('dialog')).toHaveTextContent(
      '볼러용 화면에서 11번 레인이 인증을 기다리고 있어 아직 끝낼 수 없어요. 11번 레인이 끝난 뒤에 다시 눌러 주세요.',
    )
    expect(rows()).toEqual([])
    confirm('영업 끝내기')
    expect(screen.getByRole('status')).toHaveTextContent('볼러용 화면에서 뽑거나 인증을 기다리는 팀이 있어 영업을 끝내지 못했어요.')
    expect(saved()).toEqual(BOWLING)
    expect(card()).toHaveTextContent(
      '볼러용 화면에서 11번 레인이 인증을 기다리고 있어 아직 끝낼 수 없어요. 11번 레인이 끝난 뒤에 눌러 주세요.',
    )
    expect(end()).not.toBeInTheDocument()

    lookAt('bowler')
    expect(title()).toBe('11번 레인 직원이 확인하고 있어요')
    wait(SETTLE_MS)
    press('처음으로')
    lookAt('operator')
    expect(card()).not.toHaveTextContent('끝낼 수 없어요')
    press('영업 끝내기')
    confirm('영업 끝내기')
    expect(region('영업을 끝냈어요.')).toHaveTextContent('1팀을 취소했어요.')
    expect(entry(1).status).toBe('cancelled')
    lookAt('bowler')
    expect(screen.getByText('오늘 도전은 끝났어요')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '성공 인증하기' })).not.toBeInTheDocument()
  })

  it('누르는 순간 볼러가 인증을 요청했어도 끝내지 않는다 [제안]', () => {
    start(BOWLING)
    unfold()
    press('영업 끝내기')
    // 운영자용 화면이 새로 그려지기 전에 볼러용 화면이 알렸다
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 1 }))
    expect(rows()).toEqual(['볼링 중 1팀 취소', '새 도전 그만 받아요'])
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '영업 끝내기' }))
    expect(saved()).toEqual(BOWLING)
  })

  it("'맞나요?'를 읽던 볼러에게는 취소됐다고 알리고, 볼링을 마쳤으면 직원에게 말하라고 한다 [제안]", () => {
    start(BOWLING)
    follow('성공 인증하기')
    press('11번 레인')
    expect(title()).toBe('11번 레인이 맞나요?')
    unfold()
    press('영업 끝내기')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '영업 끝내기' }))
    lookAt('bowler')
    expect(title()).toBe('11번 레인 취소됐어요')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleDescription('볼링을 마쳤으면 직원에게 말해 주세요.')
    expect(screen.queryByRole('button', { name: '인증 요청하기' })).not.toBeInTheDocument()
    wait(END_MS)
    expect(screen.getByText('오늘 도전은 끝났어요')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '성공 인증하기' })).not.toBeInTheDocument()

    // 직원이 되돌려 주면 다시 인증할 수 있다
    lookAt('operator')
    press('되돌리기')
    expect(screen.getByRole('status')).toHaveTextContent('영업 끝내기를 되돌렸어요.')
    askClaim('11번 레인')
    expect(title()).toBe('11번 레인 직원이 확인하고 있어요')
  })
})

describe('두 창을 켜 둔 채 아침이 되면', () => {
  /** 11번 레인은 2장 중 1장만 뽑고 간 채 뽑는 화면이 떠 있다. 12번 레인은 뽑기 대기, 13번 레인은 볼링 중, 두 명은 접수 대기 */
  const NIGHT = (() => {
    const drawn = drawForEntry(DRAWING, NOW.toString(), pickLast)!
    const bowling = acceptEntry(addEntry(drawn, [[]], NOW.toString())!, 3, 13)!
    return addEntry(bowling, [[], []], NOW.toString())!
  })()
  const statuses = () => saved().entries.map((e) => e.status)

  it('어제 남은 팀을 한 번만 정리해 두 창에 똑같이 보이고 [확정 2026-12-30], 되돌리면 그날은 다시 정리하지 않는다 [제안]', () => {
    start(NIGHT)
    // 두 창은 켠 때가 달라, 1분마다 시각을 보는 때도 다르다
    wait(20_000)
    openWindow('/')
    lookAt('bowler')
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    sleepUntil('2026-12-17T05:58:30+09:00')
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    /** 저장된 기록이 몇 번 달라졌는지. 두 창이 같은 것을 저마다 저장해도 한 번이다 */
    const changes = () => new Set(writes.mock.calls.filter(([key]) => key === STORAGE_KEY).map(([, text]) => text)).size
    // 새벽 6시가 되기 전에는 아직 어제다
    wait(60_000)
    expect(changes()).toBe(0)
    expect(title()).toBe('11번 레인 캡슐 뽑기')

    // 한쪽이 정리한 것을 다른 쪽이 아직 전해 듣지 못한 채 정리하려 해도 한 번뿐이다
    act(() => void vi.advanceTimersByTime(120_000))
    expect(changes()).toBe(1)
    sync()
    expect(statuses()).toEqual(['done', 'done', 'cancelled', 'cancelled'])
    expect(saved().entries.map((e) => e.voided)).toEqual([1, 2, 0, 0])
    expect(saved().closing!.teams).toEqual([
      { no: 1, from: 'ready', tickets: 1 },
      { no: 2, from: 'ready', tickets: 2 },
      { no: 3, from: 'bowling', tickets: 0 },
      { no: 4, from: 'waiting', tickets: 0 },
    ])
    // 볼러용 화면은 어제 팀의 뽑기 대신 첫 화면이고, 인증할 팀도 없다
    expect(button('도전하기')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '성공 인증하기' })).not.toBeInTheDocument()
    lookAt('operator')
    expect(region('어제 남은 2팀과 뽑기권 3장을 정리했어요.')).toHaveTextContent('줄 상품은 그대로 있어요. 밤새 치던 팀이 있으면 되돌려 주세요.')
    expect(screen.queryByRole('region', { name: /뽑는 중$/ })).not.toBeInTheDocument()
    for (const name of ['접수 대기', '뽑기 대기', '볼링 중']) expect(group(name)).toHaveTextContent('0팀')
    expect(within(group('상품 지급')).getByRole('link')).toHaveTextContent('11번 레인 1개 남음 12월 16일 오후 6:00 신청')

    // 되돌리면 뽑던 팀은 뽑기 대기로 돌아가고, 볼러용 화면에서도 다시 인증할 수 있다
    press('되돌리기')
    expect(changes()).toBe(2)
    expect(screen.getByRole('status')).toHaveTextContent('정리한 것을 되돌렸어요.')
    const back = ['ready', 'ready', 'bowling', 'waiting']
    expect(statuses()).toEqual(back)
    expect(saved().entries.map((e) => e.voided)).toEqual([0, 0, 0, 0])
    lookAt('bowler')
    follow('성공 인증하기')
    expect(button(/^\d+번 레인/)).toHaveTextContent('13번 레인 12월 16일 오후 6:00 신청')

    // 그날은 두 창 모두 다시 정리하지 않는다. 늦어도 정리하는 낮 12시가 지나도 그대로다
    wait(180_000)
    sleepUntil('2026-12-17T14:00:00+09:00')
    wait(180_000)
    expect(changes()).toBe(2)
    expect(statuses()).toEqual(back)
    lookAt('operator')
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument()

    // 다음 날에는 다시 한 번 정리한다
    sleepUntil('2026-12-18T06:30:00+09:00')
    expect(changes()).toBe(3)
    expect(statuses()).toEqual(['done', 'done', 'cancelled', 'cancelled'])
    expect(region('어제까지 남은 2팀과 뽑기권 3장을 정리했어요.')).toBeInTheDocument()
  })

  it.each<[string, () => void, RegExp]>([
    ['한 장만 뽑고', drop, /^캡슐 열기$/],
    [
      '한꺼번에 뽑고',
      () => {
        wait(SETTLE_MS)
        press('남은 2장 한꺼번에 뽑기')
        wait(CAPSULE_STOP_MS)
      },
      /^모두 열기$/,
    ],
  ])('%s 캡슐을 열지 않은 채 돌아간 팀의 화면은 아침에 닫힌다. 뽑은 상품은 상품 지급에 남는다 [제안]', (_, draw, toOpen) => {
    start(DRAWING)
    draw()
    expect(button(toOpen)).toBeInTheDocument()
    const drawn = saved().draws.length
    sleepUntil('2026-12-17T10:00:00+09:00')
    // 오늘 첫 볼러가 남의 상품을 열지 않는다
    expect(button('도전하기')).toBeInTheDocument()
    expect(readInUse()).toBeNull()
    lookAt('operator')
    expect(screen.queryByRole('region', { name: /뽑는 중$/ })).not.toBeInTheDocument()
    expect(within(group('상품 지급')).getByRole('link')).toHaveTextContent(`11번 레인 ${drawn}개 남음`)
  })

  it('아침에 저절로 정리한 것을 되돌린 어제 팀은, 뽑은 캡슐을 닫히지 않고 열어 본다', () => {
    start(NIGHT)
    sleepUntil('2026-12-17T10:00:00+09:00')
    lookAt('operator')
    press('되돌리기')
    press(/^12번 레인.*뽑기 시작$/)
    lookAt('bowler')
    toDraw()
    drop()
    expect(entry(2).drawn).toBe(1)
    openCapsule()
    expect(document.body).toHaveTextContent('1번째 캡슐')
  })

  it('밤새 영업하는 곳에서 낮 12시에 어제 팀을 정리해도, 오늘 온 팀이 열던 캡슐은 그대로 있다', () => {
    vi.setSystemTime('2026-12-17T11:58:30+09:00')
    // 11번 레인이 온 어젯밤부터 3시간 넘게 쉰 적이 없다. 오전 9시에 온 12번 레인이 마지막 한 장을 뽑는다
    const times = ['16T20:30', '16T23:00', '17T01:30', '17T04:00', '17T06:30', '17T09:00'].map((t) => `2026-12-${t}:00+09:00`)
    const night = acceptEntry(times.reduce((s, at) => addEntry(s, [[]], at)!, BOWLING), 7, 12)!
    start(drawForEntry(judgeAndStart(night, 7, PASS)!, times[5], pickLast)!)
    drop()
    expect(entry(1).status).toBe('bowling')
    wait(120_000)
    expect(entry(1).status).toBe('cancelled')
    expect(button('캡슐 열기')).toBeInTheDocument()
    openCapsule()
    expect(document.body).toHaveTextContent('2번째 캡슐')
  })

  it('셋째 날부터도 한 번만 정리한다. 한 창이 아직 5시 59분인 줄 알아도, 다른 창이 정리한 것과 되돌린 것을 덮어쓰지 않는다', () => {
    start(NIGHT)
    // 두 창이 시각을 보는 때는 20초 차이가 난다
    wait(20_000)
    openWindow('/')
    sleepUntil('2026-12-17T10:00:00+09:00')
    lookAt('operator')
    press('되돌리기')
    const back = ['ready', 'ready', 'bowling', 'waiting']
    expect(statuses()).toEqual(back)

    sleepUntil('2026-12-18T05:58:30+09:00')
    const writes = vi.spyOn(Storage.prototype, 'setItem')
    const changes = () => {
      const texts = writes.mock.calls.filter(([key]) => key === STORAGE_KEY).map(([, text]) => text)
      return texts.filter((text, i) => text !== texts[i - 1]).length
    }
    // 한 창만 6시가 지난 것을 안 때
    for (let i = 0; i < 180 && saved().closing === undefined; i++) wait(1000)
    expect(statuses()).toEqual(['done', 'done', 'cancelled', 'cancelled'])
    expect(changes()).toBe(1)
    expect(region('어제까지 남은 2팀과 뽑기권 3장을 정리했어요.')).toBeInTheDocument()
    press('되돌리기')
    expect(statuses()).toEqual(back)
    wait(120_000)
    expect(statuses()).toEqual(back)
    expect(changes()).toBe(2)
  })
})

describe('고르는 중에 이벤트가 닫혔을 때', () => {
  const toCheck = () => {
    toJoin()
    press('1명')
    press('더블 스타트')
    press('고른 내용 확인')
  }

  it('2회차 열기를 취소해도 처음부터 고른다. 그사이 뺀 미션이 남아 신청하지 못하는 일이 없다', () => {
    start({ ...ROUND_2, entries: ROUND_2.entries.map((e) => ({ ...e, status: 'ready' as const })) })
    toCheck()
    lookAt('operator')
    follow('새 회차 열기 취소')
    press('열기 취소')
    confirm('열기 취소')
    expect(saved().status).toBe('awaiting-round')
    lookAt('bowler')
    expect(document.body).toHaveTextContent('지금은 도전할 수 없어요.')

    const now = saved()
    const setup = { ...now.setup, missions: now.setup.missions.filter((m) => m.id !== 'double') }
    act(() => void saveState(openNextRound({ ...now, setup })!))
    sync()
    expect(title()).toBe('도전하기 전에 확인해 주세요')
    press('확인했어요')
    press('1명')
    press('터키')
    press('고른 내용 확인')
    press('신청하기')
    expect(title()).toBe('신청했어요 1명 · 오후 6:10')
    expect(entry(2)).toMatchObject({ status: 'waiting', players: [{ picks: ['turkey'] }] })
  })

  it('멈추면 고르던 것을 두고 안내로 바뀌고, 다시 시작하면 그 자리에서 이어서 고른다. 키보드 위치도 새 제목으로 옮긴다', () => {
    start(OPEN)
    toCheck()
    const at = title()
    act(() => void saveState(pauseEvent(saved())!))
    sync()
    expect(document.body).toHaveTextContent('이벤트를 잠시 멈췄어요. 고르던 것은 그대로 있어요. 다시 시작하면 이어서 고를 수 있어요.')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    // 고를 수 없는 동안에는 운영자 화면에 고르는 중이라고 알리지 않는다
    expect(readInUse()).toBeNull()
    // 오래 멈춰도 고르던 것을 지우지 않는다. 다시 시작하면 그때부터 시간을 센다
    wait(10 * 60_000)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    act(() => void saveState(resumeEvent(saved())!))
    sync()
    expect(title()).toBe(at)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(document.body).toHaveTextContent('더블 스타트')
  })

  it('새 도전을 마감하면 고르던 볼러는 신청할 수 없고, 접수 대기에 아무도 들어오지 않는다. 다시 받아도 처음부터 고른다 [제안]', () => {
    start(OPEN)
    toCheck()
    expect(title()).toBe('이대로 신청할까요?')
    lookAt('operator')
    press('영업을 끝낼 때')
    press('새 도전 그만 받기')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '그만 받기' }))
    lookAt('bowler')
    expect(title()).toBe('미션 고르기')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByText('오늘 도전은 끝났어요. 고르던 내용은 신청되지 않았어요.')).toBeInTheDocument()
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['처음으로'])
    expect(readInUse()).toBeNull()

    lookAt('operator')
    wait(500)
    expect(screen.getByRole('status')).toHaveTextContent('새 도전을 그만 받아요. 다시 받으려면 ‘다시 받기’를 눌러 주세요.')
    expect(group('접수 대기')).toHaveTextContent('접수할 팀이 없어요.')
    expect(saved().entries).toEqual([])
    press('다시 받기')
    lookAt('bowler')
    expect(title()).toBe('도전하기 전에 확인해 주세요')
    press('확인했어요')
    press('1명')
    expect(button('더블 스타트')).toHaveAttribute('aria-pressed', 'false')
  })

  it("마감한 안내에서 '처음으로'를 누르면 '도전하기'가 없는 첫 화면이다 [확정 2026-12-30]", () => {
    start(OPEN)
    toCheck()
    act(() => void saveState(closeJoin(saved(), new Date().toISOString())!))
    sync()
    press('처음으로')
    expect(screen.getByText('오늘 도전은 끝났어요')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '도전하기' })).not.toBeInTheDocument()
  })

  it("'신청하기'를 누르는 순간 이미 마감했으면 신청하지 않는다 [제안]", () => {
    start(OPEN)
    toCheck()
    expect(saveState(closeJoin(saved(), new Date().toISOString())!)).toBe(true)
    fireEvent.click(button('신청하기'))
    expect(saved().entries).toEqual([])
    expect(title()).toBe('미션 고르기')
    expect(document.body).toHaveTextContent('오늘 도전은 끝났어요.')
  })

  it('상품과 확률을 보다가 멈춘 채 두어도 첫 화면으로 돌아가, 다시 열리면 대기 화면이 나온다', () => {
    start(OPEN)
    press('도전하기')
    act(() => void saveState(pauseEvent(saved())!))
    sync()
    wait(60_000)
    expect(region('잠시 멈췄어요')).toBeInTheDocument()
    act(() => void saveState(resumeEvent(saved())!))
    sync()
    expect(button('도전하기')).toBeInTheDocument()
  })
})

describe('마지막 1등', () => {
  /**
   * 1등이 하나 남았고, 11번 레인이 두 장을 남기고 뽑는 중. 한 팀은 접수 대기, 13번 레인은 뽑기 대기, 14번 레인은 볼링 중,
   * 15번 레인은 다 뽑고 상품을 기다리고, 16번 레인은 상품까지 받았다. 1등이 나올 때마다 점수가 5점 오른다
   */
  const BUSY = (() => {
    const now = NOW.toString()
    let state: AppState = openEvent(PRIZES_10, { ...SETUP, scoreRules: { ...SETUP.scoreRules, rise: 5 } })
    for (let no = 1; no <= 6; no++) state = addEntry(state, no === 1 ? [[], []] : [['double']], now)!
    for (const no of [5, 6]) state = drawRest(judgeAndStart(acceptEntry(state, no, no + 10)!, no, PASS)!, now, pickLast)!
    state = givePrizes(state, 6, now)!
    state = judgeEntry(acceptEntry(state, 3, 13)!, 3, PASS)!
    state = acceptEntry(state, 4, 14)!
    state = judgeAndStart(acceptEntry(state, 1, 11)!, 1, { ...PASS, succeeded: [[], []] })!
    for (let i = 0; i < 2; i++) state = drawForEntry(state, now, pickFirst)!
    return state
  })()

  const PAGES = [
    '/staff',
    '/staff/check?no=1',
    '/staff/check?no=1&add=1',
    '/staff/check?no=2',
    '/staff/check?no=3',
    '/staff/check?no=4',
    '/staff/prizes?no=1',
    '/staff/prizes?no=5',
    '/owner/box',
    '/owner/missions',
    '/owner/open',
    '/owner/round',
    '/owner/round?edit',
  ]

  const look = () => document.body.innerHTML.replace(/_r_\w+_/g, '')
  /** 11번 레인이 뽑고 아직 열지 않았을 때, 켜 두었던 운영자 화면과 새로 들어간 화면 */
  const seenBeforeOpening = (path: string, state: AppState, name: string, pick: () => number) => {
    cleanup()
    localStorage.clear()
    vi.mocked(Math.random).mockImplementation(pick)
    start(state)
    openWindow(path)
    lookAt('bowler')
    wait(SETTLE_MS)
    press(name)
    wait(CAPSULE_STOP_MS)
    lookAt('operator')
    const kept = look()
    openWindow(path)
    lookAt('operator')
    return [saved().status, kept, look()]
  }
  const expectSame = (path: string, state: AppState, name: string) => {
    const [lastFirst, ...first] = seenBeforeOpening(path, state, name, pickFirst)
    const [other, ...snack] = seenBeforeOpening(path, state, name, pickLast)
    expect([lastFirst, other]).toEqual(['awaiting-round', 'open'])
    expect(first).toEqual(snack)
  }

  // 하나라도 다르면 볼러가 열기 전에 1등이 나온 것을 운영자가 먼저 안다. 말하지 않아도 버튼 하나만 사라지면 드러난다 [제안]
  it.each(PAGES)('볼러가 열기 전에는 운영자 화면 %s가 다른 상품이 나왔을 때와 똑같다', (path) => {
    expectSame(path, drawForEntry(BUSY, NOW.toString(), pickLast)!, '한 장 뽑기')
  })

  // 1등이 나오면 남은 장수는 보관된다. 다른 상품이면 남는 장수가 없으므로, 장수가 적혀 있으면 드러난다
  it.each(PAGES)('볼러가 열기 전에는 장수가 남았어도 운영자 화면 %s가 모두 뽑았을 때와 똑같다', (path) => {
    expectSame(path, BUSY, '남은 2장 한꺼번에 뽑기')
  })

  // 한 장씩 뽑는 팀은 여는 동안에도 '뽑는 중'이고 남은 장수가 적혀 있다. 1등이 나온 때만 그 칸이 바뀌면 드러난다
  it.each(PAGES)('장수를 남기고 한 장씩 뽑을 때도, 볼러가 열기 전에는 운영자 화면 %s가 다른 상품이 나왔을 때와 똑같다', (path) => {
    expectSame(path, BUSY, '한 장 뽑기')
  })

  it.each<[string, () => void, string]>([
    ["'나중에 이어 뽑기'를", () => press('나중에 이어 뽑기'), '11번 레인 1장'],
    [
      "'남은 1장 취소'를",
      () => {
        press('남은 1장 취소')
        confirm('1장 취소하기')
      },
      '13번 레인',
    ],
    [
      "'빠진 성공 더하기'를",
      () => {
        follow('빠진 성공 더하기')
        press('볼러 1 히든 미션')
        press('퍼펙트 늘리기')
        press('1장 더하기')
      },
      '11번 레인 2장',
    ],
  ])('볼러가 열기 전에 직원이 %s 눌러도, 마지막 1등이 나왔는지는 다 연 뒤에 드러난다', (_, work, readyAfter) => {
    const seen = [pickLast, pickFirst].map((pick) => {
      cleanup()
      localStorage.clear()
      vi.mocked(Math.random).mockImplementation(pick)
      start(BUSY)
      drop()
      lookAt('operator')
      work()
      return look()
    })
    expect(seen[1]).toBe(seen[0])
    expect(saved().status).toBe('awaiting-round')
    lookAt('bowler')
    openCapsule()
    wait(10_000)
    lookAt('operator')
    expect(region('이벤트 상태')).toHaveTextContent('1등이 모두 나왔어요.')
    expect(within(group('뽑기 대기')).getAllByRole('link')[0]).toHaveTextContent(readyAfter)
  })

  /** 같은 일을 다른 상품이 나왔을 때와 마지막 1등이 나왔을 때 한 번씩 하고, 운영자 화면에서 본 것을 견준다 */
  const expectSameWork = (work: () => string[]) => {
    const [snack, first] = [pickLast, pickFirst].map((pick) => {
      cleanup()
      localStorage.clear()
      vi.mocked(Math.random).mockImplementation(pick)
      return work()
    })
    expect(saved().status).toBe('awaiting-round')
    expect(first).toEqual(snack)
  }

  it.each<[string, AppState, string]>([
    ['장수를 남기고 한 장을', BUSY, '한 장 뽑기'],
    ['마지막 한 장을', drawForEntry(BUSY, NOW.toString(), pickLast)!, '한 장 뽑기'],
    ['남은 장수를 한꺼번에', BUSY, '남은 2장 한꺼번에 뽑기'],
  ])("'빠진 성공 더하기'에서 성공을 눌러 둔 사이에 볼러가 %s 뽑아도, 안내와 더한 뒤의 화면으로 드러나지 않는다", (_, state, name) => {
    expectSameWork(() => {
      start(state)
      lookAt('operator')
      follow('빠진 성공 더하기')
      press('볼러 1 히든 미션')
      press('퍼펙트 늘리기')
      lookAt('bowler')
      wait(SETTLE_MS)
      press(name)
      wait(CAPSULE_STOP_MS)
      lookAt('operator')
      const before = look()
      press('1장 더하기')
      expect(title()).toBe('직원 화면')
      return [before, look()]
    })
  })

  it('남은 장수를 취소하려는 사이에 볼러가 한꺼번에 뽑았으면, 다 열 때까지 그대로 두고 무엇이 나왔는지도 드러내지 않는다 [제안]', () => {
    expectSameWork(() => {
      start(BUSY)
      lookAt('operator')
      press('남은 2장 취소')
      lookAt('bowler')
      wait(SETTLE_MS)
      press('남은 2장 한꺼번에 뽑기')
      wait(CAPSULE_STOP_MS)
      lookAt('operator')
      const before = look()
      confirm('2장 취소하기')
      return [before, look()]
    })
    expect(screen.getByRole('status')).toHaveTextContent('볼러가 캡슐을 여는 중이라 지금은 취소하지 못했어요. 다 연 뒤에 다시 확인해 주세요.')
    // 1등이 나와 보관된 1장은 취소되지 않았고, 다 열면 이 말도 거둔다
    expect(entry(1)).toMatchObject({ status: 'ready', voided: 0 })
    lookAt('bowler')
    press('모두 열기')
    wait(15_000)
    lookAt('operator')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(within(group('뽑기 대기')).getAllByRole('link')[0]).toHaveTextContent('11번 레인 1장')
  })

  it('미뤘던 팀이 돌아와 이어서 뽑다가 마지막 1등이 나와도, 볼러가 열기 전에는 남은 장수와 버튼이 그대로 있다', () => {
    start(addMissed(BUSY, 1, { succeeded: [['perfect'], []], teamSucceeded: [] })!)
    drop()
    lookAt('operator')
    press('나중에 이어 뽑기')
    lookAt('bowler')
    openCapsule()
    wait(3000)
    lookAt('operator')
    press('11번 레인 2장 이어서 뽑기')
    vi.mocked(Math.random).mockImplementation(pickFirst)
    lookAt('bowler')
    drop()
    expect(saved().status).toBe('awaiting-round')
    lookAt('operator')
    expect(region('11번 레인 뽑는 중')).toHaveTextContent('남은 뽑기 1장')
    expect(button('나중에 이어 뽑기')).toBeInTheDocument()
  })

  it("'나중에 이어 뽑기'를 저장하지 못했으면, 그 뒤에 마지막 1등이 나와도 볼러가 열기 전에는 뽑는 중 그대로다", () => {
    start(BUSY)
    lookAt('operator')
    const broken = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('꽉 참', 'QuotaExceededError')
    })
    press('나중에 이어 뽑기')
    expect(region('11번 레인 뽑는 중')).toHaveTextContent('저장하지 못했어요.')
    broken.mockRestore()
    vi.mocked(Math.random).mockImplementation(pickFirst)
    lookAt('bowler')
    drop()
    expect(saved().status).toBe('awaiting-round')
    lookAt('operator')
    expect(region('11번 레인 뽑는 중')).toHaveTextContent('남은 뽑기 1장')
  })

  it('볼러가 열어 볼 때까지 운영자 화면은 진행 중이고, 새 회차도 열 수 없다', () => {
    vi.mocked(Math.random).mockImplementation(pickFirst)
    start(ONE_LEFT)
    openWindow('/owner/round')
    lookAt('bowler')
    wait(SETTLE_MS)
    press('한 장 뽑기')
    wait(CAPSULE_STOP_MS)
    expect(saved().status).toBe('awaiting-round')

    lookAt('operator')
    expect(region('제1회차가 열려 있어요')).toHaveTextContent('남은 1등 1 / 3개')
    expect(screen.queryByRole('button', { name: /이대로 열기/ })).not.toBeInTheDocument()
    follow('직원 화면')
    expect(region('이벤트 상태')).toHaveTextContent('이벤트 진행 중남은 1등 1 / 3개')
    const alert = document.querySelector('[data-alert="round"]')
    expect(alert).toHaveAttribute('aria-live', 'polite')
    expect(alert).toHaveClass('sr-only')
    expect(alert).toBeEmptyDOMElement()
    // '사장님 일'의 칸 이름으로도 드러나지 않는다
    const works = () => within(screen.getByRole('navigation', { name: '사장님 일' })).getAllByRole('link').map((a) => a.textContent)
    expect(works()).toEqual(['남은 상품 보기', '글자·레인 수 고치기', '연 내용 보기·연습 기록 지우기'])
    // 남은 장수가 보관된 것도 아직 드러나지 않는다
    expect(group('뽑기 대기')).toHaveTextContent('0팀')

    lookAt('bowler')
    press('캡슐 열기')
    // 캡슐이 열리는 동안에도, 1등을 축하하는 동안에도 아직 그대로다
    for (const ms of [0, CAPSULE_OPEN_MS]) {
      wait(ms)
      lookAt('operator')
      expect(region('이벤트 상태')).toHaveTextContent('이벤트 진행 중남은 1등 1 / 3개')
      lookAt('bowler')
    }
    wait(6000)
    expect(title()).toBe('1등이 모두 나왔어요 11번 레인')
    lookAt('operator')
    expect(region('이벤트 상태')).toHaveTextContent('1등이 모두 나왔어요.')
    expect(region('이벤트 상태')).not.toHaveTextContent('남은 1등')
    // 화면 읽기 프로그램에는 어느 화면에 있든 글로 알린다
    expect(alert).toHaveTextContent('1등이 모두 나왔어요. 새 회차를 기다려요.')
    expect(works()).toEqual(['새 회차 열기', '남은 상품 보기', '미션·달성 점수', '연 내용 보기·연습 기록 지우기'])
    expect(within(group('뽑기 대기')).getByRole('link')).toHaveTextContent('11번 레인 1장')
  })

  it('최종 확인, 상품 입력, 미션, 성공 확인에서도 볼러가 열기 전에 먼저 드러나지 않는다', () => {
    vi.mocked(Math.random).mockImplementation(pickFirst)
    // 12번 레인은 볼링 중이라 그사이 성공 확인을 한다
    const next = { ...ONE_LEFT.entries[0], no: 2, lane: 12, status: 'bowling' as const, passed: null, awarded: 0, drawn: 0 }
    start({ ...ONE_LEFT, entries: [...ONE_LEFT.entries, next] })
    wait(SETTLE_MS)
    press('한 장 뽑기')
    wait(CAPSULE_STOP_MS)
    expect(saved().status).toBe('awaiting-round')
    /** 운영자용 화면에 그 주소를 열어 둔다 */
    const see = (path: string) => {
      openWindow(path)
      lookAt('operator')
      return document.body
    }
    const judgeNext = () => {
      see('/staff/check?no=2')
      fireEvent.click(screen.getByRole('radio', { name: '통과' }))
      return document.body
    }
    // 남은 장수가 있으므로 다른 상품이 나왔을 때처럼 뽑는 중이라고 한다
    expect(judgeNext()).toHaveTextContent('11번 레인이 뽑는 중이라 지금은 저장만 해요. 11번 레인이 끝난 뒤에 뽑아요.')
    expect(see('/owner/open')).toHaveTextContent('제1회차 · 진행 중')
    expect(document.body).not.toHaveTextContent('새 회차 대기')
    // 여는 동안 새로 들어온 화면에서도 남은 수량은 누르기 전 그대로다
    expect(document.body).toHaveTextContent('남은 캡슐 8 / 10개')
    expect(see('/owner/box')).toHaveTextContent('제1회차가 열려 있어 상품과 수량은 볼 수만 있어요.')
    expect(document.body).toHaveTextContent('가방1 / 2개')
    expect(see('/owner/missions')).toHaveTextContent('글자를 고칠 수 있어요')
    expect(title()).toBe('글자·레인 수 고치기')

    lookAt('bowler')
    press('캡슐 열기')
    wait(CAPSULE_OPEN_MS + 6000)
    expect(judgeNext()).toHaveTextContent('새 회차를 기다리고 있어')
    expect(see('/owner/open')).toHaveTextContent('제1회차 · 새 회차 대기')
    expect(document.body).toHaveTextContent('남은 캡슐 7 / 10개')
    expect(see('/owner/box')).toHaveTextContent('이번 회차가 끝났어요')
  })

  it('1등이 나올 때마다 오르는 달성 점수도 볼러가 연 뒤에 바뀐다. 여는 동안은 무엇이 나왔든 적지 않는다', () => {
    vi.mocked(Math.random).mockImplementation(pickFirst)
    const setup = { ...SETUP, scoreRules: SHEET_SCORE_RULES }
    // 점수는 이번 주에 나온 1등만 센다
    const now = new Date().toISOString()
    const ready = judgeAndStart(acceptEntry(addEntry(openEvent(PRIZES_10, setup), [[], []], now, ['man', 'man'])!, 1, 11)!, 1, {
      passed: true,
      succeeded: [[], []],
      teamSucceeded: [],
    })!
    start(drawForEntry(ready, now, pickFirst)!)
    openWindow('/owner/open')
    lookAt('operator')
    expect(document.body).toHaveTextContent('지금 달성 점수는 5점 올라')
    lookAt('bowler')
    wait(SETTLE_MS)
    press('한 장 뽑기')
    wait(CAPSULE_STOP_MS)
    lookAt('operator')
    expect(document.body).not.toHaveTextContent('지금 달성 점수는')
    lookAt('bowler')
    press('캡슐 열기')
    wait(CAPSULE_OPEN_MS + 6000)
    lookAt('operator')
    expect(document.body).toHaveTextContent('지금 달성 점수는 10점 올라')
  })

  it('한꺼번에 뽑으면 아직 열지 않은 캡슐을 모두 남은 수량에 넣어 둔다', () => {
    start(DRAWING)
    wait(SETTLE_MS)
    fireEvent.click(button(/한꺼번에 뽑기/))
    wait(CAPSULE_STOP_MS)
    expect(saved().draws).toHaveLength(2)
    openWindow('/owner/open')
    lookAt('operator')
    expect(document.body).toHaveTextContent('남은 캡슐 500 / 500개')
    lookAt('bowler')
    press('모두 열기')
    wait(2 * CAPSULE_OPEN_MS + 8000)
    lookAt('operator')
    expect(document.body).toHaveTextContent('남은 캡슐 498 / 500개')
  })

  it('새 회차 열기 화면에 적힌 남은 1등 수도 볼러가 연 뒤에 줄어든다', () => {
    vi.mocked(Math.random).mockImplementation(pickFirst)
    start(DRAWING)
    openWindow('/owner/round')
    lookAt('bowler')
    drop()
    lookAt('operator')
    expect(document.body).toHaveTextContent('남은 1등 11 / 11개')
    lookAt('bowler')
    press('캡슐 열기')
    wait(CAPSULE_OPEN_MS + 6000)
    lookAt('operator')
    expect(document.body).toHaveTextContent('남은 1등 10 / 11개')
  })

  it('최종 확인과 상품 입력의 남은 수량도 볼러가 연 뒤에 줄어든다', () => {
    start(DRAWING)
    lookAt('operator')
    follow('연 내용 보기·열기 취소')
    expect(document.body).toHaveTextContent('남은 캡슐 500 / 500개')
    lookAt('bowler')
    wait(SETTLE_MS)
    press('한 장 뽑기')
    wait(CAPSULE_STOP_MS)
    lookAt('operator')
    expect(document.body).toHaveTextContent('남은 캡슐 500 / 500개')
    lookAt('bowler')
    press('캡슐 열기')
    wait(CAPSULE_OPEN_MS + 500)
    lookAt('operator')
    expect(document.body).toHaveTextContent('남은 캡슐 499 / 500개')
  })
})

describe('사장님이 적는 중에 볼러가 신청했을 때', () => {
  it.each([
    ['/owner/box', '스낵 이름', { ...OPEN, status: 'preparing' as const, box: null, prizes: [{ id: 'snack', name: '스낵', grade: 4 as const, quantity: 68 }] }],
    ['/owner/missions', '이벤트 이름', OPEN],
  ])('%s 에 적던 글자가 그대로 남고, 둘 다 저장된다', (path, name, state) => {
    expect(saveState(state)).toBe(true)
    openWindow(path)
    const box = () => screen.getByRole('textbox', { name: path === '/owner/box' ? /이름$/ : name })
    fireEvent.change(box(), { target: { value: '적는 중' } })
    // 다른 창에서 신청이 하나 저장됐다
    const now = saved()
    const waiting = addEntry({ ...OPEN, entries: [] }, [[]], NOW.toString())!.entries[0]
    act(() => void saveState({ ...now, entries: [...now.entries, waiting] }))
    sync()
    expect(box()).toHaveValue('적는 중')
    fireEvent.change(box(), { target: { value: '적는 중이에요' } })
    expect(saved().entries).toHaveLength(1)
    expect(path === '/owner/box' ? saved().prizes[0].name : saved().setup.name).toBe('적는 중이에요')
  })
})
