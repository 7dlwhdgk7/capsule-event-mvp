// Task 8 완료 확인: 상품과 확률 (B-05). 진행 중에는 대기 화면(Welcome.test)을 눌러야 나온다. 처음에는 1등 "11/11 · 2.2%", 4번 뽑으면 남은 캡슐 496,
// 상태(준비 중 / 진행 중 / 잠시 멈춤 / 새 회차 준비 중)마다 안내가 다르고 '도전하기'는 진행 중에만 보인다.
// 규칙과 미션은 여기에 없고 '도전하기'를 누르면 나온다 [확정 2026-12-24] (components/EventRules.test).
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EXAMPLE_PRIZES } from '../data/examplePrizes'
import { acceptEntry, addEntry, closeResult, drawForEntry, judgeEntry, pauseEvent, startDrawing, voidTickets } from '../domain/entry'
import type { AppState, Prize } from '../domain/types'
import { createInitialState, saveState } from '../storage/store'
import { pickLast } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { openWindow, sync } from '../../tests/windows'

beforeEach(() => localStorage.clear())

const showHome = (state: AppState) => {
  saveState(state)
  return openWindow('/guide')
}

/** 시트처럼 '2게임 합계'를 적고 연 1회차 (예시 상품 18종 500개) */
const OPEN = openEvent(EXAMPLE_PRIZES, { ...SETUP, scoreGuide: '2게임 합계' })

/** 1등이 모두 나간 통 (마지막 1등을 뽑으면 이 상태가 되는 것은 domain/entry 테스트에서 확인). 1등이 남아 있으면 저장된 기록으로 인정하지 않는다 */
const AWAITING: AppState = {
  ...OPEN,
  status: 'awaiting-round',
  box: {
    ...OPEN.box!,
    remaining: { ...OPEN.box!.remaining, ...Object.fromEntries(EXAMPLE_PRIZES.filter((p) => p.grade === 1).map((p) => [p.id, 0])) },
  },
}

/** 2명 팀이 달성 점수를 넘어 뽑기권 4장을 받고, 목록 마지막 상품(총점 + 핸디)만 times 번 뽑고 결과까지 닫았다. 그 전에는 첫 화면으로 올 수 없다 */
function drawn(times: number, state: AppState = OPEN): AppState {
  const joined = acceptEntry(addEntry(state, [[], []], NOW)!, 1)!
  let next = startDrawing(judgeEntry(joined, 1, { passed: true, succeeded: [[], []], teamSucceeded: [] })!, 1)!
  for (let i = 0; i < times; i++) next = drawForEntry(next, NOW, pickLast)!
  return closeResult(voidTickets(next, 1) ?? next)
}

const h1 = () => screen.getByRole('heading', { level: 1 }).textContent
/** "제1회차 남은 캡슐 500/500개" */
const left = () => document.querySelector('.prize-left')?.textContent
/** 표의 한 줄 (등급 줄은 '1등', 상품 줄은 상품 이름). 칸 글자를 순서대로 */
const row = (name: string) => screen.getByRole('rowheader', { name }).closest('tr')!
/** 표마다 들어 있는 등급 */
const gradesByTable = () =>
  screen.getAllByRole('table').map((table) =>
    within(table)
      .getAllByRole('rowheader')
      .map((h) => h.textContent)
      .filter((name) => /^\d등$/.test(name ?? '')),
  )
const cells = (name: string) => [...row(name).querySelectorAll('th, td')].map((c) => c.textContent)
const challenge = () => screen.queryByRole('link', { name: '도전하기' })
const notice = () => screen.queryByRole('region', { name: /잠시 멈췄어요|1등이 모두 나왔어요/ })

describe('상품과 확률 (Task 8 완료 확인)', () => {
  it('처음 열면 1등은 11/11 · 2.2%, 남은 캡슐은 제1회차 500/500', () => {
    showHome(OPEN)
    expect(h1()).toBe('상품과 확률')
    expect(left()).toBe('제1회차 남은 캡슐 500/500개')
    expect(screen.getByText(/^모든 캡슐에 상품이 있어요/)).toHaveTextContent('확률은 지금 남은 수량으로 계산했어요.')
    expect(cells('1등')).toEqual(['1등', '11/11', '2.2%'])
    expect(cells('S사 최신형볼')).toEqual(['S사 최신형볼', '2/2', '0.4%'])
    expect(cells('4등')).toEqual(['4등', '317/317', '63.4%'])
  })

  it('이벤트 이름, 캡슐통 그림, 진행 순서, 규칙, 미션은 없다 [확정 2026-12-24]', () => {
    showHome(OPEN)
    const text = screen.getByRole('main').textContent
    for (const word of ['연습 이벤트', '이렇게 진행해요', '달성 점수', '기본 뽑기권', '더블 스타트', '칠 텐']) {
      expect(text).not.toContain(word)
    }
    expect(screen.getByRole('main').querySelector('svg')).toBeNull()
  })

  it('4번 뽑으면 남은 캡슐이 496이 되고, 수량과 확률이 지금 남은 수로 바뀐다', () => {
    showHome(drawn(4))
    expect(left()).toBe('제1회차 남은 캡슐 496/500개')
    // 2등은 그대로 18개지만 전체가 줄어 확률이 18/496
    expect(cells('2등')).toEqual(['2등', '18/18', '3.6%'])
    expect(cells('4등')).toEqual(['4등', '313/317', '63.1%'])
    expect(cells('총점 + 핸디')).toEqual(['총점 + 핸디', '66/70', '13.3%'])
  })

  it('다 나간 상품은 흐린 글자로 남기고 확률은 0.0%', () => {
    const state = drawn(0)
    showHome({ ...state, box: { ...state.box!, remaining: { ...state.box!.remaining, 'cash-10000': 0 } } })
    expect(row('현금 10,000원')).toHaveClass('prize-gone')
    expect(cells('현금 10,000원')).toEqual(['현금 10,000원', '0/10', '0.0%'])
    expect(row('볼타올')).not.toHaveClass('prize-gone')
    expect(left()).toBe('제1회차 남은 캡슐 490/500개')
  })

  it('상품은 1등부터 등급별로 묶여 있고, 표는 1·2등과 3·4등으로 나뉜다', () => {
    showHome(OPEN)
    expect(gradesByTable()).toEqual([['1등', '2등'], ['3등', '4등']])
  })

  it('1,000개면 쉼표를 넣어 1,000/1,000', () => {
    const big = EXAMPLE_PRIZES.map((p) => (p.id === 'snack-voucher' ? { ...p, quantity: p.quantity + 500 } : p))
    showHome(openEvent(big, SETUP))
    expect(left()).toBe('제1회차 남은 캡슐 1,000/1,000개')
  })
})

describe('상품이 없는 등급', () => {
  it('2등 상품이 없으면 표에 2등 줄도 없다', () => {
    showHome(openEvent(EXAMPLE_PRIZES.filter((p) => p.grade !== 2), SETUP))
    expect(gradesByTable()).toEqual([['1등'], ['3등', '4등']])
    expect(cells('1등')).toEqual(['1등', '11/11', '2.3%']) // 11 ÷ 482
  })

  it('3등과 4등이 모두 없으면 빈 표를 두지 않는다', () => {
    const prizes: Prize[] = [{ id: 'ball', name: '볼', grade: 1, quantity: 50 }]
    showHome(openEvent(prizes, SETUP))
    expect(gradesByTable()).toEqual([['1등']])
    expect(cells('볼')).toEqual(['볼', '50/50', '100.0%'])
  })
})

describe('상태마다 다른 안내 (Task 8 완료 확인)', () => {
  it('준비 중에는 준비 안내만 보이고 상품과 도전하기는 없다', () => {
    showHome(createInitialState())
    expect(h1()).toBe('이벤트를 준비하고 있어요')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(challenge()).not.toBeInTheDocument()
  })

  it('진행 중에는 안내 없이 도전하기가 보이고, 누르면 규칙부터 확인한다', async () => {
    showHome(OPEN)
    expect(notice()).not.toBeInTheDocument()
    await userEvent.click(challenge()!)
    expect(h1()).toBe('도전하기 전에 확인해 주세요')
  })

  it('잠시 멈추면 맨 위에 멈춤 안내, 상품은 그대로, 도전하기만 숨긴다', () => {
    showHome(pauseEvent(OPEN)!)
    expect(notice()).toHaveAccessibleName('잠시 멈췄어요')
    // 제목보다도 위에 있다
    expect(screen.getByRole('main').querySelector('h1, h2')).toHaveTextContent('잠시 멈췄어요')
    expect(notice()).toHaveTextContent('볼링을 마쳤거나 받을 상품이 있으면 직원에게 번호를 말해 주세요.')
    // 뽑기권은 그날까지만 [확정 2026-12-21]. 다음 날에도 이 안내가 남아 있을 수 있어 '오늘'이라고 쓰지 않는다
    expect(notice()).toHaveTextContent('남은 뽑기권은 다시 열리면 이어서 뽑고, 받은 날 영업이 끝날 때까지만 쓸 수 있어요.')
    expect(cells('1등')).toEqual(['1등', '11/11', '2.2%'])
    expect(challenge()).not.toBeInTheDocument()
  })

  it('아래를 읽던 중에 멈추면 맨 위의 안내가 보이게 올린다', () => {
    showHome(OPEN)
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    act(() => void saveState(pauseEvent(OPEN)!))
    sync()
    expect(notice()).toHaveAccessibleName('잠시 멈췄어요')
    expect(scroll).toHaveBeenCalledWith(0, 0)
    scroll.mockRestore()
  })

  it('1등이 모두 나오면 새 회차 준비 안내, 다 나간 1등은 흐린 글자, 도전하기는 숨긴다', () => {
    showHome(AWAITING)
    expect(notice()).toHaveAccessibleName('1등이 모두 나왔어요')
    expect(notice()).toHaveTextContent('남은 뽑기권은 새 회차가 열리면 이어서 뽑고, 받은 날 영업이 끝날 때까지만 쓸 수 있어요.')
    expect(cells('1등')).toEqual(['1등', '0/11', '0.0%'])
    expect(row('S사 최신형볼')).toHaveClass('prize-gone')
    expect(left()).toBe('제1회차 남은 캡슐 489/500개')
    expect(challenge()).not.toBeInTheDocument()
  })

  it('대기 번호와 남은 장수는 어느 상태에서도 볼러에게 보여 주지 않는다 [확정 2026-12-21]', () => {
    // 1번이 4장을 받고 뽑기 대기에 있다
    const joined = acceptEntry(addEntry(OPEN, [[], []], NOW)!, 1)!
    const ready = judgeEntry(joined, 1, { passed: true, succeeded: [[], []], teamSucceeded: [] })!
    expect(ready.entries[0]).toMatchObject({ no: 1, status: 'ready', awarded: 4 })
    for (const state of [ready, pauseEvent(ready)!, { ...ready, status: AWAITING.status, box: AWAITING.box }]) {
      const view = showHome(state)
      expect(left()).toBeTruthy()
      // 번호가 없는 첫 화면과 글자가 똑같은지 본다
      const text = screen.getByRole('main').textContent
      view.unmount()
      const without = showHome({ ...state, entries: [] })
      expect(text).toBe(screen.getByRole('main').textContent)
      without.unmount()
    }
  })

  it('네 상태의 안내 글은 서로 다르다', () => {
    const seen = new Set<string>()
    for (const state of [createInitialState(), OPEN, pauseEvent(OPEN)!, AWAITING]) {
      const view = showHome(state)
      const text = notice()?.textContent ?? h1() ?? ''
      seen.add(text)
      view.unmount()
    }
    expect(seen.size).toBe(4)
  })
})

describe('오래 그대로 두면 [제안 2026-12-24]', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  const start = () => screen.queryByRole('button', { name: '도전하기' })

  it('진행 중이면 1분 뒤 대기 화면으로. 읽느라 화면을 움직이면 처음부터 다시 센다', () => {
    showHome(OPEN)
    wait(59_000)
    act(() => void window.dispatchEvent(new Event('scroll')))
    wait(59_999)
    expect(h1()).toBe('상품과 확률')
    wait(1)
    expect(start()).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it.each([
    ['잠시 멈춤', pauseEvent(OPEN)!],
    ['새 회차 준비 중', AWAITING],
  ])('%s이면 안내를 그대로 두고 맨 위로 올린다', (_, state) => {
    showHome(state)
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {})
    wait(60_000)
    expect(scrollTo).toHaveBeenCalledWith(0, 0)
    expect(notice()).toBeInTheDocument()
    expect(start()).not.toBeInTheDocument()
  })
})
