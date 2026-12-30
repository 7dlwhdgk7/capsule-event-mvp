// 볼러용 화면과 운영자용 화면을 함께 켜 둔 모습 [확정 2026-12-29].
// 한쪽에서 저장하면 다른 쪽이 바로 바뀌고, 볼러가 쓰던 것이 운영자의 일로 사라지지 않는다.
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_10, PRIZES_500, pickFirst, pickLast } from '../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../tests/fixtures/entry'
import { lookAt, openBoth, openWindow, sync } from '../tests/windows'
import { END_MS } from './components/EndPage'
import { SETTLE_MS } from './components/useSettled'
import { SHEET_SCORE_RULES } from './data/sheetRules'
import {
  acceptEntry,
  addEntry,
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
/** 1번(1명)이 볼링 중 */
const BOWLING = acceptEntry(addEntry(OPEN, [['double']], NOW.toString())!, 1)!
/** 1번이 2장을 받아 뽑는 중. 2번은 1장도 뽑지 않은 채 뽑기 대기 */
const DRAWING = (() => {
  const two = acceptEntry(addEntry(judgeAndStart(BOWLING, 1, PASS)!, [[]], NOW.toString())!, 2)!
  return judgeEntry(two, 2, PASS)!
})()

/** 10개 통의 1등 3개 중 2개가 이미 나왔다. 1번이 받은 4장 중 2장이 남았다 */
const ONE_LEFT = (() => {
  let state = judgeAndStart(acceptEntry(addEntry(openEvent(PRIZES_10), [[], []], NOW.toString())!, 1)!, 1, {
    passed: true,
    succeeded: [[], []],
    teamSucceeded: [],
  })!
  for (let i = 0; i < 2; i++) state = drawForEntry(state, NOW.toString(), pickFirst)!
  return state
})()
/** 마지막 1등이 나와 새로 연 제2회차. 아무도 뽑지 않았고, 1번이 남은 1장을 뽑으려고 한다 */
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
const getNumber = () => {
  toJoin()
  press('1명')
  press('더블 스타트')
  press('고른 내용 확인')
  press('번호 받기')
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ now: new Date('2026-12-29T19:00:00+09:00') })
  vi.spyOn(Math, 'random').mockImplementation(pickLast)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('번호와 접수', () => {
  it("볼러가 받은 번호가 바로 접수 대기에 '새 번호'로 나오고, 저절로 열리지는 않는다", () => {
    start(OPEN)
    lookAt('operator')
    expect(group('접수 대기')).toHaveTextContent('접수할 팀이 없어요.')
    lookAt('bowler')
    getNumber()
    expect(title()).toBe('내 번호 1번')

    lookAt('operator')
    expect(title()).toBe('직원 화면')
    const link = within(group('접수 대기')).getByRole('link')
    expect(link).toHaveTextContent('1번 1명 새 번호')
    expect(link).toHaveClass('entry-link--new')
    // 표시를 볼 수 없는 화면 읽기 프로그램에는 글로 알린다
    expect(document.querySelector('[aria-live="polite"].sr-only')).toHaveTextContent('1번이 접수 대기에 들어왔어요.')
    // 1~2분 지나면 표시만 사라진다
    wait(120_000)
    expect(within(group('접수 대기')).getByRole('link')).toHaveTextContent(/^1번 1명$/)
  })

  it('지운 기록을 되돌려 예전 번호가 돌아온 것은 새 번호로 알리지 않는다', () => {
    start(addEntry(OPEN, [[]], new Date().toISOString())!)
    wait(180_000)
    lookAt('operator')
    const before = saved()
    act(() => void saveState({ ...before, entries: [] }))
    sync()
    act(() => void saveState(before))
    sync()
    expect(within(group('접수 대기')).getByRole('link')).toHaveTextContent(/^1번 1명$/)
    expect(document.querySelector('[data-alert="new-number"]')).toBeEmptyDOMElement()
  })

  it("직원이 다른 화면을 보고 있어도 오른쪽 위 '직원 화면' 버튼에 접수를 기다리는 팀 수가 나온다 [확정 2026-12-29]", () => {
    start(BOWLING)
    lookAt('operator')
    follow(/^1번/)
    expect(title()).toBe('1번 성공 확인 1명')
    const back = () => screen.getByRole('link', { name: /^직원 화면/ })
    const alert = () => document.querySelector('[data-alert="new-number"]')
    // 기다리는 팀이 없으면 적지 않는다
    expect(back()).toHaveAccessibleName('직원 화면')
    fireEvent.click(screen.getByRole('radio', { name: '통과' }))
    lookAt('bowler')
    getNumber()

    lookAt('operator')
    expect(back()).toHaveAccessibleName('직원 화면 접수 대기 1팀')
    expect(screen.getByText('접수 대기 1팀')).toHaveClass('work-count--new')
    expect(alert()).toHaveTextContent('2번이 접수 대기에 들어왔어요.')
    // 하던 일은 그대로다
    expect(screen.getByRole('radio', { name: '통과' })).toBeChecked()
    // 새 번호를 접수하면 앞서 기다리던 팀이 있어도 밝은 표시는 없다
    lookAt('bowler')
    press('처음으로')
    wait(120_000)
    lookAt('operator')
    expect(screen.getByText('접수 대기 1팀')).not.toHaveClass('work-count--new')
    lookAt('bowler')
    getNumber()
    lookAt('operator')
    expect(screen.getByText('접수 대기 2팀')).toHaveClass('work-count--new')
    act(() => {
      saveState(acceptEntry(saved(), 3)!)
      sync()
    })
    expect(screen.getByText('접수 대기 1팀')).not.toHaveClass('work-count--new')
    expect(alert()).toBeEmptyDOMElement()
    // 새 번호 표시는 1~2분 뒤에 사라지고, 접수할 때까지 팀 수는 남는다
    wait(120_000)
    expect(back()).toHaveAccessibleName('직원 화면 접수 대기 1팀')
    expect(screen.getByText('접수 대기 1팀')).not.toHaveClass('work-count--new')

    fireEvent.click(back())
    sync()
    // 직원 화면에는 묶음에 적혀 있다
    expect(screen.queryByRole('link', { name: /^직원 화면/ })).not.toBeInTheDocument()
    follow(/^2번/)
    press('접수하기')
    expect(alert()).toBeEmptyDOMElement()
    follow(/^1번/)
    expect(back()).toHaveAccessibleName('직원 화면')
  })

  it('접수하면 볼러용 화면이 접수됐다고 바뀌고, 5초 뒤 첫 화면으로 돌아간다', () => {
    start(OPEN)
    getNumber()
    lookAt('operator')
    follow(/^1번/)
    fireEvent.click(button('접수하기'))
    lookAt('bowler')
    expect(title()).toBe('1번 접수됐어요')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByText('볼링을 마치면 여기서 ‘성공 인증하기’를 눌러 주세요.')).toBeInTheDocument()
    expect(screen.getByText('히든 미션에 성공하면 바로 직원에게 알려 주세요.')).toBeInTheDocument()
    expect(region('달성 점수')).toHaveTextContent('2게임 합계 350점 이상')
    expect(document.body).not.toHaveTextContent('더블 스타트')
    expect(document.body).not.toHaveTextContent('직원에게 이 번호를 보여 주세요')
    wait(END_MS - 100)
    expect(title()).toBe('1번 접수됐어요')
    wait(100)
    expect(button('도전하기')).toBeInTheDocument()
  })

  it("기다리지 않고 '처음으로'를 눌러도 된다", () => {
    start(OPEN)
    getNumber()
    act(() => void saveState(acceptEntry(saved(), 1)!))
    sync()
    press('처음으로')
    expect(button('도전하기')).toBeInTheDocument()
  })

  it('떠 있는 번호를 취소하면 볼러용 화면에도 취소됐다고 나온다', () => {
    start(OPEN)
    getNumber()
    lookAt('operator')
    follow(/^1번/)
    press('번호 취소')
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '번호 취소하기' }))
    lookAt('bowler')
    expect(title()).toBe('1번 취소됐어요')
    expect(screen.getByText('다시 도전하려면 번호를 새로 받아 주세요.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '달성 점수' })).not.toBeInTheDocument()
    wait(END_MS)
    expect(button('도전하기')).toBeInTheDocument()
  })
})

describe('다 뽑고 상품을 주고받을 때', () => {
  /** 1번이 2장을 뽑아 결과가 떠 있다. 2번은 뽑기 대기 */
  const RESULT = drawRest(DRAWING, NOW.toString(), pickLast)!
  const card = () => screen.queryByRole('region', { name: '1번 뽑기 끝' })

  it('뽑는 중이던 직원 화면 맨 위가 뽑기 끝으로 바뀌고, 그 자리에서 바로 상품 지급으로 간다 [확정 2026-12-29]', () => {
    vi.spyOn(Math, 'random').mockImplementation(pickFirst)
    start(DRAWING)
    drop()
    openCapsule()
    wait(5000)
    lookAt('operator')
    expect(region('1번 뽑는 중')).toBeInTheDocument()
    expect(card()).not.toBeInTheDocument()
    lookAt('bowler')
    vi.mocked(Math.random).mockImplementation(pickLast)
    drop()
    // 마지막 장도 볼러가 열 때까지는 뽑는 중이다
    lookAt('operator')
    expect(region('1번 뽑는 중')).toBeInTheDocument()
    expect(card()).not.toBeInTheDocument()
    lookAt('bowler')
    openCapsule()
    wait(1500)
    expect(title()).toBe('뽑기를 마쳤어요 1번')
    lookAt('operator')
    expect(screen.queryByRole('region', { name: '1번 뽑는 중' })).not.toBeInTheDocument()
    expect(card()).toHaveTextContent('1번 뽑기 끝줄 상품 2개 · 1등 1개상품 지급')
    expect(screen.getByText('1번이 뽑기를 마쳤어요.')).toHaveAttribute('aria-live', 'polite')
    // 아래 목록에도 그대로 있다
    expect(within(group('상품 지급')).getByRole('link')).toHaveTextContent('1번 2개 남음')
    fireEvent.click(within(card()!).getByRole('link', { name: '상품 지급' }))
    expect(title()).toBe('1번 상품 지급 2개')
  })

  it("볼러가 '처음으로'를 먼저 눌러도 직원 화면에는 남고, 상품을 다 주거나 다음 팀이 뽑으면 사라진다", () => {
    start(RESULT)
    wait(SETTLE_MS)
    press('처음으로')
    expect(button('도전하기')).toBeInTheDocument()
    lookAt('operator')
    expect(card()).toHaveTextContent('1번 뽑기 끝줄 상품 2개상품 지급')
    follow(/^2번/)
    press('인증 확인')
    expect(region('2번 뽑는 중')).toBeInTheDocument()
    expect(card()).not.toBeInTheDocument()
    expect(within(group('상품 지급')).getByRole('link')).toHaveTextContent('1번 2개 남음')
  })

  it('상품을 모두 주면 볼러용 화면이 모두 드렸다고 알리고, 5초 뒤 첫 화면으로 돌아간다 [확정 2026-12-29]', () => {
    start(RESULT)
    // 주기 전에는 저절로 닫히지 않는다 [확정 2026-12-21]
    wait(60_000)
    expect(title()).toBe('뽑기를 마쳤어요 1번')
    lookAt('operator')
    follow('상품 지급')
    fireEvent.click(button('남은 2개 모두 지급'))
    lookAt('bowler')
    expect(title()).toBe('1번 상품을 모두 드렸어요')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByText('함께해 주셔서 고마워요. 못 받은 상품이 있으면 직원에게 말해 주세요.')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('상품을 받으세요')
    wait(END_MS - 100)
    expect(title()).toBe('1번 상품을 모두 드렸어요')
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
    expect(title()).toBe('뽑기를 마쳤어요 1번')
    expect(document.querySelector('.draw-list')).not.toHaveTextContent('지급 완료')
    wait(END_MS * 2)
    expect(title()).toBe('뽑기를 마쳤어요 1번')
  })

  it('1등이 모두 나와 남은 장수가 있으면, 상품을 다 준 뒤에도 번호로 보관했다고 알린다', () => {
    start(drawRest(ONE_LEFT, NOW.toString(), pickFirst)!)
    expect(title()).toBe('1등이 모두 나왔어요 1번')
    expect(screen.getByText('직원에게 번호를 말하고 상품을 받으세요.')).toBeInTheDocument()
    lookAt('operator')
    expect(card()).toHaveTextContent('1번 뽑기 끝줄 상품 3개 · 1등 3개남은 뽑기 1장은 새 회차에서 이어서 뽑아요.상품 지급')
    follow('상품 지급')
    fireEvent.click(button('남은 3개 모두 지급'))
    lookAt('bowler')
    expect(title()).toBe('1번 상품을 모두 드렸어요')
    // 다 끝난 것처럼 인사하지 않고, 닫히기 전에 화면 읽기 프로그램도 읽는다
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleDescription(
      '남은 뽑기 1장은 1번으로 보관했어요. 새 회차가 열리면 이어서 뽑아요.',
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
    expect(title()).toBe('1번 상품을 모두 드렸어요')
    expect(screen.getByText(/저장하지 못해 닫지 않았어요/)).toHaveAttribute('role', 'alert')
    broken.mockRestore()
    press('다시 저장하기')
    expect(title()).toBe('1번 상품을 모두 드렸어요')
    expect(screen.queryByText(/저장하지 못해 닫지 않았어요/)).not.toBeInTheDocument()
    wait(END_MS)
    expect(button('도전하기')).toBeInTheDocument()
    expect(saved().resultNo).toBeNull()
  })

  it('다음 팀이 한 장도 뽑지 않고 멈추면 앞 팀의 칸이 다시 보이지만, 방금 마쳤다고 읽지 않는다', () => {
    start(RESULT)
    lookAt('operator')
    follow(/^2번/)
    press('인증 확인')
    press('잠시 멈추기')
    confirm('잠시 멈추기')
    expect(card()).toHaveTextContent('줄 상품 2개')
    expect(screen.queryByText('1번이 뽑기를 마쳤어요.')).not.toBeInTheDocument()
  })
})

describe('볼러용 화면을 쓰는 동안에는 뽑기를 기다린다', () => {
  const passed = () => {
    lookAt('operator')
    follow(/^1번/)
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
    // 시작할 수 없는 동안에는 번호 옆에도 버튼이 없다
    expect(within(group('뽑기 대기')).queryByRole('button')).not.toBeInTheDocument()

    lookAt('bowler')
    expect(button('더블 스타트')).toHaveAttribute('aria-pressed', 'true')
    press('고른 내용 확인')
    press('번호 받기')
    lookAt('operator')
    expect(group('뽑기 대기')).toHaveTextContent('볼러용 화면에 2번이 떠 있어 아직 시작할 수 없어요. 2번을 접수한 뒤에 시작해 주세요.')
    expect(within(group('뽑기 대기')).queryByRole('button')).not.toBeInTheDocument()

    // 접수하면 '접수됐어요'가 떠 있어도 바로 시작할 수 있다
    follow(/^2번/)
    press('접수하기')
    expect(group('뽑기 대기')).not.toHaveTextContent('시작할 수 없어요')
    expect(button('1번 2장 뽑기 시작')).toBeInTheDocument()
    follow(/^1번 2장/)
    press('인증 확인')
    lookAt('bowler')
    expect(title()).toBe('1번 성공 확인 뽑기권 2장')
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
    fireEvent.click(button('1번 2장 뽑기 시작'))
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
    expect(region('1번 뽑는 중')).toHaveTextContent('남은 뽑기 1장 · 1장 뽑음')
    lookAt('bowler')
    press('캡슐 열기')
    wait(CAPSULE_OPEN_MS + 500)
    press('한 장 뽑기')
    wait(CAPSULE_STOP_MS)

    // 마지막 장은 누른 순간 끝났지만, 캡슐은 아직 닫혀 있다
    expect(entry(1).status).toBe('done')
    lookAt('operator')
    expect(region('1번 뽑는 중')).toHaveTextContent('볼러용 화면에서 캡슐을 열고 있어요.')
    expect(group('상품 지급')).toHaveTextContent('0팀')
    expect(screen.queryByRole('region', { name: '끝난 번호' })).not.toBeInTheDocument()
    expect(group('뽑기 대기')).toHaveTextContent('1번이 캡슐을 여는 중이라 아직 시작할 수 없어요. 다 연 뒤에 시작해 주세요.')
    expect(within(group('뽑기 대기')).queryByRole('button')).not.toBeInTheDocument()

    lookAt('bowler')
    press('캡슐 열기')
    wait(CAPSULE_OPEN_MS + 1500)
    expect(title()).toBe('뽑기를 마쳤어요 1번')
    lookAt('operator')
    expect(screen.queryByRole('region', { name: '1번 뽑는 중' })).not.toBeInTheDocument()
    expect(within(group('상품 지급')).getByRole('link')).toHaveTextContent('1번 2개 남음')
    expect(group('뽑기 대기')).not.toHaveTextContent('시작할 수 없어요')
  })

  it("번호를 누르려는 순간 그 자리에 '뽑기 시작'이 나와도 바로 시작되지 않는다", () => {
    start(judgeEntry(BOWLING, 1, PASS)!)
    toJoin()
    lookAt('operator')
    expect(within(group('뽑기 대기')).queryByRole('button')).not.toBeInTheDocument()
    localStorage.removeItem(IN_USE_KEY)
    sync()
    fireEvent.click(button('1번 2장 뽑기 시작'))
    expect(entry(1).status).toBe('ready')
    wait(500)
    fireEvent.click(button('1번 2장 뽑기 시작'))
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
    expect(title()).toBe('1번 캡슐 뽑기')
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
    expect(title()).toBe('1번 캡슐 뽑기')
    press('캡슐 열기')
    wait(CAPSULE_OPEN_MS - 500)
    expect(document.querySelector('.gacha-result .grade-badge')).toHaveTextContent('4등')
    // 모아 보는 화면이 없으므로 있다고 하지 않는다
    expect(document.body).not.toHaveTextContent('모아서 보여 드려요')
    wait(2000)
    expect(region('잠시 멈췄어요')).toBeInTheDocument()
    lookAt('operator')
    expect(screen.getByRole('status')).toHaveTextContent('이벤트를 멈췄어요. 1번의 남은 뽑기 1장은 뽑기 대기로 옮겼어요.')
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
    expect(screen.getByRole('status')).toHaveTextContent('1번의 남은 뽑기권 1장을 취소했어요.')
    lookAt('bowler')
    expect(title()).toBe('뽑기를 마쳤어요 1번')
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
    expect(document.body).toHaveTextContent('남은 0장 + 더하기 1장 = 1장')
    expect(document.body).toHaveTextContent('더하면 볼러용 화면에서 바로 뽑아요.')
    press('1장 더하기')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 3 })
    expect(screen.getByRole('status')).toHaveTextContent('1번에 뽑기권 1장을 더했어요. 볼러용 화면에서 1장을 뽑아요.')
    expect(document.body).not.toHaveTextContent('뽑기 끝')
    lookAt('bowler')
    openCapsule()
    expect(title()).toBe('1번 캡슐 뽑기')
    expect(screen.getByText('남은 뽑기')).toHaveTextContent('남은 뽑기 1장')
    drop()
    expect(entry(1)).toMatchObject({ status: 'done', drawn: 3 })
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
    expect(document.body).toHaveTextContent('1번이 캡슐을 여는 중이라 지금은 더하기만 해요. 다 연 뒤에 뽑아요.')
    expect(document.body).not.toHaveTextContent('새 회차')
    press('1장 더하기')
    expect(entry(1)).toMatchObject({ status: 'ready', awarded: 5, drawn: 3 })
    lookAt('bowler')
    openCapsule()
    // 1등 축하가 끝나면 결과 화면이다
    wait(10_000)
    expect(title()).toBe('1등이 모두 나왔어요 1번')
    expect(document.body).toHaveTextContent('남은 뽑기 2장은 1번으로 보관했어요')
    // 결과를 읽는 중에 더해도 그대로 있고 장수만 늘어난다
    openWindow('/staff/check?no=1&add=1')
    lookAt('operator')
    press('볼러 2 히든 미션')
    press('퍼펙트 늘리기')
    expect(document.body).toHaveTextContent('새 회차를 기다리고 있어 지금은 더하기만 해요. 새 회차를 연 뒤에 뽑아요.')
    press('1장 더하기')
    lookAt('bowler')
    expect(title()).toBe('1등이 모두 나왔어요 1번')
    expect(document.body).toHaveTextContent('남은 뽑기 3장은 1번으로 보관했어요')
  })

  it("'나중에 이어 뽑기'를 누르면 첫 화면으로 가고, 이어서 뽑으면 뽑기권 안내 없이 남은 장수부터다", () => {
    start(DRAWING)
    drop()
    openCapsule()
    lookAt('operator')
    press('나중에 이어 뽑기')
    expect(screen.getByRole('status')).toHaveTextContent(/^1번의 남은 뽑기 1장을 뽑기 대기로 옮겼어요\.$/)
    lookAt('bowler')
    expect(button('도전하기')).toBeInTheDocument()
    expect(readInUse()).toBeNull()

    lookAt('operator')
    follow(/^1번 1장/)
    press('1장 이어서 뽑기')
    lookAt('bowler')
    expect(title()).toBe('1번 캡슐 뽑기')
    expect(screen.getByText('남은 뽑기')).toHaveTextContent('남은 뽑기 1장')
  })

  it('열지 않은 캡슐이 있으면 다 열어야 다음 팀이 시작한다고 알리고, 다 열면 그 말도 사라진다', () => {
    start(DRAWING)
    drop()
    lookAt('operator')
    press('나중에 이어 뽑기')
    expect(screen.getByRole('status')).toHaveTextContent(/^1번의 남은 뽑기 1장을 뽑기 대기로 옮겼어요\.$/)
    expect(region('1번 뽑는 중')).toHaveTextContent(
      '볼러용 화면에서 캡슐을 열고 있어요.팀이 자리에 없으면 대신 열어 주세요. 다 열어야 다음 팀이 시작할 수 있어요.',
    )
    lookAt('bowler')
    openCapsule()
    wait(1500)
    expect(button('도전하기')).toBeInTheDocument()
    lookAt('operator')
    expect(screen.queryByRole('region', { name: '1번 뽑는 중' })).not.toBeInTheDocument()
    expect(group('뽑기 대기')).toHaveTextContent('1번 1장')
    expect(screen.getByRole('main')).not.toHaveTextContent('열어 주세요')
  })

  it('누르는 사이에 마지막 1등이 나왔으면 보관한 장수를 알리고, 무엇이 나왔는지는 드러내지 않는다', () => {
    start(ONE_LEFT)
    lookAt('operator')
    expect(saveState(drawForEntry(saved(), NOW.toString(), pickFirst)!)).toBe(true)
    press('나중에 이어 뽑기')
    expect(entry(1)).toMatchObject({ status: 'ready', awarded: 4, drawn: 3 })
    expect(screen.getByRole('status')).toHaveTextContent('1번의 남은 뽑기 1장을 뽑기 대기로 옮겼어요.')
  })

  it('열지 않은 캡슐이 있을 때 이벤트를 멈췄으면 팀이 자리에 없다고 하지 않는다', () => {
    start(DRAWING)
    drop()
    lookAt('operator')
    press('잠시 멈추기')
    confirm('잠시 멈추기')
    expect(region('1번 뽑는 중')).toHaveTextContent('볼러용 화면에서 캡슐을 열고 있어요.')
    expect(region('1번 뽑는 중')).not.toHaveTextContent('자리에 없으면')
  })

  it('누르는 사이에 볼러가 마지막 장을 뽑았으면 옮길 것이 없다고 알린다', () => {
    start(drawForEntry(DRAWING, NOW.toString())!)
    lookAt('operator')
    // 운영자용 화면이 새로 그려지기 전에 볼러용 화면이 저장했다
    expect(saveState(drawForEntry(saved(), NOW.toString())!)).toBe(true)
    press('나중에 이어 뽑기')
    expect(screen.getByRole('status')).toHaveTextContent('그사이 1번이 모두 뽑아 남은 뽑기가 없어요.')
    expect(entry(1).status).toBe('done')
  })

  it.each([
    ['뽑기 대기로 되돌리기', '직원 화면'],
    ['성공 확인 고치기', '1번 성공 확인 1명'],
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

  it('누르는 순간 다른 번호로 바뀌었으면 그 번호의 뽑기권을 쓰지 않는다', () => {
    start(DRAWING)
    wait(SETTLE_MS)
    const other = saved()
    other.entries[0].status = 'ready'
    other.entries[1].status = 'drawing'
    expect(saveState(other)).toBe(true)
    fireEvent.click(button(/한꺼번에 뽑기/))
    expect(saved().draws).toEqual([])
    expect(title()).toBe('2번 성공 확인 뽑기권 2장')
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
    expect(title()).toBe('1번 캡슐 뽑기')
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
    confirm('1장 취소하기')
    expect(entry(1)).toMatchObject({ drawn: 2, voided: 0 })
    expect(screen.getByRole('status')).toHaveTextContent('그사이 1번이 모두 뽑아 취소할 뽑기권이 없어요.')
    expect(region('1번 뽑는 중')).toHaveTextContent('볼러용 화면에서 캡슐을 열고 있어요.')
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
      '이벤트를 잠시 멈출까요?멈춘 동안에는 도전과 뽑기를 할 수 없어요. 접수, 성공 확인, 상품 지급은 할 수 있어요.잠시 멈추기닫기',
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

  it('영업을 끝낼 때: 다른 팀이 캡슐을 여는 중이어도 뽑기 대기의 뽑기권은 취소할 수 있다', () => {
    start(drawForEntry(DRAWING, NOW.toString(), pickLast)!)
    lookAt('operator')
    press('영업을 끝낼 때')
    press('남은 뽑기권 2장 모두 취소')
    drawMeanwhile()
    confirm('2장 취소하기')
    expect(entry(2)).toMatchObject({ status: 'done', voided: 2 })
    expect(screen.getByRole('status')).toHaveTextContent('남은 뽑기권 2장을 모두 취소했어요.')
  })
})

describe('고르는 중에 이벤트가 닫혔을 때', () => {
  const toCheck = () => {
    toJoin()
    press('1명')
    press('더블 스타트')
    press('고른 내용 확인')
  }

  it('2회차 열기를 취소해도 처음부터 고른다. 그사이 뺀 미션이 남아 번호를 못 받는 일이 없다', () => {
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
    press('번호 받기')
    expect(title()).toBe('내 번호 2번')
  })

  it('멈추면 고르던 것을 두고 안내로 바뀌고, 다시 시작하면 그 자리에서 이어서 고른다. 키보드 위치도 새 제목으로 옮긴다', () => {
    start(OPEN)
    toCheck()
    const at = title()
    act(() => void saveState(pauseEvent(saved())!))
    sync()
    expect(document.body).toHaveTextContent('이벤트를 잠시 멈췄어요. 고르던 것은 그대로 있어요. 다시 시작하면 이어서 고를 수 있어요.')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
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
   * 1등이 하나 남았고, 1번이 두 장을 남기고 뽑는 중. 2번은 접수 대기, 3번은 뽑기 대기, 4번은 볼링 중,
   * 5번은 다 뽑고 상품을 기다리고, 6번은 상품까지 받았다. 1등이 나올 때마다 점수가 5점 오른다
   */
  const BUSY = (() => {
    const now = NOW.toString()
    let state: AppState = openEvent(PRIZES_10, { ...SETUP, scoreRules: { ...SETUP.scoreRules, rise: 5 } })
    for (let no = 1; no <= 6; no++) state = addEntry(state, no === 1 ? [[], []] : [['double']], now)!
    for (const no of [5, 6]) state = drawRest(judgeAndStart(acceptEntry(state, no)!, no, PASS)!, now, pickLast)!
    state = givePrizes(state, 6, now)!
    state = judgeEntry(acceptEntry(state, 3)!, 3, PASS)!
    state = acceptEntry(state, 4)!
    state = judgeAndStart(acceptEntry(state, 1)!, 1, { ...PASS, succeeded: [[], []] })!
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

  /** 1번이 뽑고 아직 열지 않았을 때, 켜 두었던 운영자 화면과 새로 들어간 화면 */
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
    const look = () => document.body.innerHTML.replace(/_r_\w+_/g, '')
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
  // 아무것도 누르지 않은 화면끼리 견준다. '빠진 성공 더하기'에서 성공을 눌러 둔 때는 안내가 다르다(위의 '뽑는 화면이 열려 있을 때 운영자가 하는 일')
  it.each(PAGES)('볼러가 열기 전에는 운영자 화면 %s가 다른 상품이 나왔을 때와 똑같다', (path) => {
    expectSame(path, drawForEntry(BUSY, NOW.toString(), pickLast)!, '한 장 뽑기')
  })

  // 1등이 나오면 남은 장수는 보관된다. 그 번호의 성공 확인에는 장수가 적히지만, 여는 동안에는 들어가는 길이 없다
  it.each(PAGES.filter((path) => path !== '/staff/check?no=1'))(
    '볼러가 열기 전에는 장수가 남았어도 운영자 화면 %s가 모두 뽑았을 때와 똑같다',
    (path) => expectSame(path, BUSY, '남은 2장 한꺼번에 뽑기'),
  )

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
    expect(works()).toEqual(['남은 상품 보기', '이벤트·미션 글자 고치기', '연 내용 보기·연습 기록 지우기'])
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
    expect(title()).toBe('1등이 모두 나왔어요 1번')
    lookAt('operator')
    expect(region('이벤트 상태')).toHaveTextContent('1등이 모두 나왔어요.')
    expect(region('이벤트 상태')).not.toHaveTextContent('남은 1등')
    // 화면 읽기 프로그램에는 어느 화면에 있든 글로 알린다
    expect(alert).toHaveTextContent('1등이 모두 나왔어요. 새 회차를 기다려요.')
    expect(works()).toEqual(['새 회차 열기', '남은 상품 보기', '미션·달성 점수', '연 내용 보기·연습 기록 지우기'])
    expect(within(group('뽑기 대기')).getByRole('link')).toHaveTextContent('1번 1장')
  })

  it('최종 확인, 상품 입력, 미션, 성공 확인에서도 볼러가 열기 전에 먼저 드러나지 않는다', () => {
    vi.mocked(Math.random).mockImplementation(pickFirst)
    // 2번은 볼링 중이라 그사이 성공 확인을 한다
    const next = { ...ONE_LEFT.entries[0], no: 2, status: 'bowling' as const, passed: null, awarded: 0, drawn: 0 }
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
    expect(judgeNext()).toHaveTextContent('1번이 캡슐을 여는 중이라 지금은 저장만 해요. 다 연 뒤에 뽑아요.')
    expect(see('/owner/open')).toHaveTextContent('제1회차 · 진행 중')
    expect(document.body).not.toHaveTextContent('새 회차 대기')
    // 여는 동안 새로 들어온 화면에서도 남은 수량은 누르기 전 그대로다
    expect(document.body).toHaveTextContent('남은 캡슐 8 / 10개')
    expect(see('/owner/box')).toHaveTextContent('제1회차가 열려 있어 상품과 수량은 볼 수만 있어요.')
    expect(document.body).toHaveTextContent('가방1 / 2개')
    expect(see('/owner/missions')).toHaveTextContent('글자를 고칠 수 있어요')
    expect(title()).toBe('이벤트·미션 글자 고치기')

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
    const ready = judgeAndStart(acceptEntry(addEntry(openEvent(PRIZES_10, setup), [[], []], now, ['man', 'man'])!, 1)!, 1, {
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

describe('사장님이 적는 중에 볼러가 번호를 받았을 때', () => {
  it.each([
    ['/owner/box', '스낵 이름', { ...OPEN, status: 'preparing' as const, box: null, prizes: [{ id: 'snack', name: '스낵', grade: 4 as const, quantity: 68 }] }],
    ['/owner/missions', '이벤트 이름', OPEN],
  ])('%s 에 적던 글자가 그대로 남고, 둘 다 저장된다', (path, name, state) => {
    expect(saveState(state)).toBe(true)
    openWindow(path)
    const box = () => screen.getByRole('textbox', { name: path === '/owner/box' ? /이름$/ : name })
    fireEvent.change(box(), { target: { value: '적는 중' } })
    // 다른 창에서 번호가 하나 저장됐다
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
