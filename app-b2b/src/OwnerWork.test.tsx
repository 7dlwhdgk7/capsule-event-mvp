// 운영자 1. 처음 켜기 완료 확인 [확정 2026-12-29]: 이벤트를 열기 전에는 할 일의 순서와 한 일이 보이고,
// 연 뒤에는 '사장님 일'에 지금 할 수 있는 일만 그 일의 이름으로 나온다.
import { cleanup, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_10, pickFirst, pickLast } from '../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../tests/fixtures/entry'
import { openWindow } from '../tests/windows'
import { EXAMPLE_PRIZES } from './data/examplePrizes'
import { MISSION_CATALOG } from './data/missions'
import { acceptEntry, addEntry, closeResult, drawForEntry, judgeAndStart, pauseEvent, startDrawing } from './domain/entry'
import { cancelOpen, clearRecords, openNextRound } from './domain/event'
import type { AppState } from './domain/types'
import { createInitialState, saveState } from './storage/store'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

const show = (state: AppState, path = '/staff') => {
  expect(saveState(state)).toBe(true)
  return openWindow(path)
}
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const EMPTY = createInitialState()
/** 레인 수는 처음에 비어 있고, 사장님이 적어야 열 수 있다 [확정 2026-12-30] */
const LANES = { ...EMPTY.setup, lanes: 24 }
const PRIZES = { ...EMPTY, prizes: [...EXAMPLE_PRIZES], setup: LANES }
const READY = { ...PRIZES, setup: { ...LANES, missions: MISSION_CATALOG.slice(0, 8) } }

describe('이벤트 준비', () => {
  const steps = () => [...document.querySelectorAll<HTMLElement>('.prep-step')]
  const text = (n: number) => steps()[n - 1].textContent
  /** 파란 버튼: 다음에 할 일 */
  const next = () => [...document.querySelectorAll('.prep-step .button--accent')].map((a) => a.textContent)
  const toOpen = () => screen.queryByRole('link', { name: '최종 확인하기' })

  it('처음 켜면 할 일 셋이 순서대로 보이고, 상품 입력이 다음에 할 일이다', () => {
    show(EMPTY)
    expect(title()).toBe('이벤트 준비')
    expect(screen.getByText('차례대로 정하고 이벤트를 열어 주세요.')).toBeInTheDocument()
    expect(steps().map((s) => within(s).getByRole('heading', { level: 2 }).textContent)).toEqual([
      '상품 입력',
      '미션·달성 점수',
      '최종 확인과 이벤트 열기',
    ])
    expect(text(1)).toContain('캡슐에 넣을 상품과 수량을 적어요.')
    expect(text(2)).toContain('1인당 350점 · 미션 0개레인 수를 적어 주세요.')
    expect(text(3)).toContain('상품, 레인 수, 달성 점수를 정한 뒤 열어요.')
    expect(next()).toEqual(['상품 입력하기'])
    // 할 수 없는 일의 칸은 없다
    expect(toOpen()).toBeNull()
    expect(document.body).not.toHaveTextContent('새 회차')
  })

  it('상품을 넣으면 넣은 만큼과 다 했다는 표시가 나오고, 미션이 다음에 할 일이 된다', () => {
    show(PRIZES)
    expect(text(1)).toContain('상품 입력 다 했어요18종 · 캡슐 500개')
    expect(within(steps()[0]).getByRole('link')).toHaveAccessibleName('상품 고치기')
    expect(next()).toEqual(['미션 정하기'])
    expect(text(2)).not.toContain('다 했어요')
  })

  it('미션 없이도 열 수 있으므로, 켠 미션이 없어도 최종 확인으로 갈 수 있다', async () => {
    show(PRIZES)
    expect(text(2)).toContain('미션 없이도 열 수 있어요.')
    await userEvent.click(toOpen()!)
    expect(title()).toBe('최종 확인과 이벤트 열기')
    await userEvent.click(screen.getByRole('button', { name: '이벤트 열기' }))
    expect(screen.getByRole('dialog', { name: '준비한 상품 수량이 맞나요?' })).toBeInTheDocument()
  })

  it('상품과 미션을 다 정하면 최종 확인이 다음에 할 일이다', () => {
    show(READY)
    expect(text(2)).toContain('미션·달성 점수 다 했어요레인 24개 · 1인당 350점 · 미션 8개')
    expect(within(steps()[1]).getByRole('link')).toHaveAccessibleName('미션·달성 점수 고치기')
    expect(next()).toEqual(['최종 확인하기'])
  })

  it.each([
    ['1등이 없으면', { ...READY, prizes: EXAMPLE_PRIZES.filter((p) => p.grade !== 1) }, 1, '1등 상품을 넣어야 이벤트를 열 수 있어요.', '이어서 입력하기'],
    ['수량이 빠졌으면', { ...READY, prizes: EXAMPLE_PRIZES.map((p, i) => (i === 5 ? { ...p, quantity: 0 } : p)) }, 1, '수량을 적거나 지워야 할 상품이 1개 있어요.', '이어서 입력하기'],
    ['이벤트 이름이 없으면', { ...READY, setup: { ...READY.setup, name: '' } }, 2, '이벤트 이름을 적어 주세요.', '미션 정하기'],
    ['레인 수가 없으면', { ...READY, setup: { ...READY.setup, lanes: 0 } }, 2, '레인 수를 적어 주세요.', '미션 정하기'],
    ['시작 점수가 없으면', { ...READY, setup: { ...READY.setup, basePerPerson: 0 } }, 2, '1인당 시작 점수를 적어 주세요.', '미션 정하기'],
  ])('%s 그 칸에 이유가 나오고, 고칠 때까지 최종 확인으로 가는 버튼이 없다', (_when, state, no, reason, action) => {
    show(state)
    expect(text(no)).toContain(reason)
    expect(text(no)).not.toContain('다 했어요')
    expect(next()).toEqual([action])
    expect(toOpen()).toBeNull()
    expect(text(3)).toContain('상품, 레인 수, 달성 점수를 정한 뒤 열어요.')
  })

  it('저장하지 못한 채 돌아와도 방금 적은 내용이 없어진 것처럼 보이지 않는다', async () => {
    show({ ...EMPTY, setup: LANES }, '/owner/box')
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    await userEvent.click(screen.getByRole('button', { name: '1등 상품 추가' }))
    await userEvent.keyboard('볼{Enter}30')
    await userEvent.click(screen.getByRole('link', { name: '이벤트 준비' }))
    expect(text(1)).toContain('1종 · 캡슐 30개')
    // 최종 확인도 같은 내용을 보여 준다. 저장하기 전에는 열리지 않는다
    await userEvent.click(toOpen()!)
    expect(screen.getByRole('region', { name: '상품' })).toHaveTextContent('1종 · 캡슐 30개')
    expect(document.body).not.toHaveTextContent('아직 상품이 없어요.')
    await userEvent.click(screen.getByRole('button', { name: '이벤트 열기' }))
    expect(document.querySelector('dialog[open]')).toBeNull()
    expect(document.body).toHaveTextContent('아직 저장하지 못했어요.')
  })

  it('연습 기록을 지운 뒤에는 상품을 비웠어도 되돌리러 갈 수 있다', async () => {
    const cleared = clearRecords(addEntry(openEvent(), [[]], NOW)!)
    show({ ...cleared, prizes: [] })
    expect(title()).toBe('이벤트 준비')
    await userEvent.click(toOpen()!)
    expect(screen.getByRole('button', { name: '지운 기록 되돌리기' })).toBeInTheDocument()
  })

  it('신청한 팀이 있는데 열기를 취소했으면, 직원 화면은 그대로이고 다시 여는 순서가 아래에 나온다', () => {
    show(cancelOpen(addEntry(openEvent(), [[]], NOW)!)!)
    expect(title()).toBe('직원 화면')
    expect(within(screen.getByRole('region', { name: /^접수 대기/ })).getByRole('link').textContent).toBe('1명 오후 6:00')
    const again = screen.getByRole('region', { name: '이벤트 다시 열기' })
    expect(within(again).getAllByRole('heading', { level: 3 })).toHaveLength(3)
    expect(within(again).getByRole('link', { name: '최종 확인하기' })).toBeInTheDocument()
    // 신청한 팀이 먼저, 다시 여는 순서는 그 아래. 같은 일을 하는 '사장님 일'은 두지 않는다
    const waiting = screen.getByRole('region', { name: /^접수 대기/ })
    expect(waiting.compareDocumentPosition(again) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: '사장님 일' })).not.toBeInTheDocument()
  })

  it('연습으로 신청한 팀이 남아 있으면 상품을 비웠어도 연습 기록을 지우러 갈 수 있다', async () => {
    show({ ...cancelOpen(addEntry(openEvent(), [[]], NOW)!)!, prizes: [] })
    await userEvent.click(toOpen()!)
    expect(screen.getByRole('button', { name: '연습 기록 지우기' })).toBeInTheDocument()
  })
})

describe("연 뒤의 '사장님 일'", () => {
  const links = () => within(screen.getByRole('navigation', { name: '사장님 일' })).getAllByRole('link')
  const names = () => links().map((a) => a.textContent)
  const join = (state: AppState) => judgeAndStart(acceptEntry(addEntry(state, [[], []], NOW)!, 1, 11)!, 1, {
    passed: true,
    succeeded: [[], []],
    teamSucceeded: [],
  })!
  const OPEN = openEvent()
  const DRAWN = closeResult(drawForEntry(join(OPEN), NOW, pickLast)!)
  /** 1등 3개가 모두 나왔고 11번 레인의 팀에게 1장이 남았다 */
  const AWAITING = closeResult([1, 2, 3].reduce((s) => drawForEntry(s, NOW, pickFirst)!, join(openEvent(PRIZES_10, SETUP))))
  const ROUND_2 = openNextRound(AWAITING)!
  const ROUND_2_DRAWN = drawForEntry(startDrawing(ROUND_2, 1)!, NOW, pickLast)!
  const LOOK = ['남은 상품 보기', '글자·레인 수 고치기']
  const CLEAR = '연 내용 보기·연습 기록 지우기'

  it.each([
    ['아무도 뽑지 않은 제1회차', OPEN, [...LOOK, '연 내용 보기·열기 취소']],
    ['잠시 멈춘 제1회차', pauseEvent(OPEN)!, [...LOOK, '연 내용 보기·열기 취소']],
    ['한 장이라도 뽑은 제1회차', DRAWN, [...LOOK, CLEAR]],
    ['1등이 모두 나온 뒤', AWAITING, ['새 회차 열기', '남은 상품 보기', '미션·달성 점수', CLEAR]],
    ['아무도 뽑지 않은 제2회차', ROUND_2, [...LOOK, CLEAR, '새 회차 열기 취소']],
    ['한 장이라도 뽑은 제2회차', ROUND_2_DRAWN, [...LOOK, CLEAR]],
  ])('%s: 지금 할 수 있는 일만 그 이름으로 나오고, 누르면 같은 제목의 화면이 열린다', (_when, state, expected) => {
    show(state)
    expect(title()).toBe('직원 화면')
    expect(names()).toEqual(expected)
    for (const name of expected) {
      cleanup()
      show(state)
      fireEvent.click(links().find((a) => a.textContent === name)!)
      expect(title()).toBe(name)
    }
  })

  it('연습 기록 지우기라고 적힌 화면에 그 버튼이 있고, 지우면 이벤트 준비로 돌아간다', async () => {
    show(DRAWN)
    await userEvent.click(screen.getByRole('link', { name: CLEAR }))
    await userEvent.click(screen.getByRole('button', { name: '연습 기록 지우기' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '기록 지우기' }))
    await userEvent.click(screen.getByRole('link', { name: '이벤트 준비' }))
    expect(title()).toBe('이벤트 준비')
  })

  it('글자를 고친 뒤에는 더 확인할 것이 없으므로 직원 화면으로 돌아간다', async () => {
    show(OPEN, '/owner/missions')
    expect(screen.queryByRole('button', { name: '최종 확인하기' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '직원 화면으로' }))
    expect(title()).toBe('직원 화면')
  })

  it('1등이 모두 나온 뒤에 고친 이벤트 내용과 미션은 다음 회차의 것이라고 적는다', () => {
    show(DRAWN, '/owner/open')
    expect(screen.getByRole('region', { name: '이벤트 내용' })).toBeInTheDocument()
    cleanup()
    show(AWAITING, '/owner/open')
    expect(screen.getByRole('region', { name: '다음 회차 이벤트 내용' })).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '다음 회차 미션' })).toBeInTheDocument()
  })

  it('열기 취소라고 적힌 화면에는 열기 취소가 있고, 취소하면 이름도 돌아온다', async () => {
    show(OPEN)
    await userEvent.click(screen.getByRole('link', { name: '연 내용 보기·열기 취소' }))
    await userEvent.click(screen.getByRole('button', { name: '열기 취소' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '열기 취소' }))
    expect(title()).toBe('최종 확인과 이벤트 열기')
    expect(screen.getByRole('link', { name: '이벤트 준비' })).toBeInTheDocument()
  })
})
