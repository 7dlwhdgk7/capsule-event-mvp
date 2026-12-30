// 대기 화면 [확정 2026-12-24]: 진행 중인 카운터 첫 화면은 달성 점수, 캡슐 기계, 1등 상품만 크게 보여 주고, 누르면 상품과 확률로 간다.
// 새 도전을 마감하면 '도전하기'와 달성 점수가 없어지고, 볼링 중인 팀의 '성공 인증하기'만 남는다 [확정 2026-12-30].
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EXAMPLE_PRIZES } from '../data/examplePrizes'
import { SHEET_SCORE_RULES } from '../data/sheetRules'
import { closeJoin } from '../domain/closing'
import { acceptEntry, addEntry, pauseEvent } from '../domain/entry'
import type { AppState, DrawRecord, Prize } from '../domain/types'
import indexCss from '../index.css?raw'
import { createInitialState, saveState } from '../storage/store'
import { sleepUntil } from '../../tests/drive'
import { NOW as SIGNED_UP, SETUP, openEvent } from '../../tests/fixtures/entry'
import { openWindow, sync } from '../../tests/windows'

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const show = (state: AppState) => {
  saveState(state)
  return openWindow('/')
}
const OPEN = openEvent(EXAMPLE_PRIZES, SETUP)
const leave = (state: AppState, left: Record<string, number>): AppState => ({
  ...state,
  box: { ...state.box!, remaining: { ...state.box!.remaining, ...left } },
})
const START = '도전하기'
const start = () => screen.queryByRole('button', { name: START })
const prizes = () => within(screen.getByRole('region', { name: /^1등 상품이/ })).getAllByRole('listitem').map((li) => li.textContent)
const machine = () => document.querySelector('.welcome-machine')

describe('진행 중', () => {
  it('이벤트 이름과 1등 상품의 남은 수만 보이고, 상품과 확률의 표는 없다', () => {
    show(OPEN)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('연습 이벤트')
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('1등 상품이 11개 남았어요')
    expect(prizes()).toEqual(['S사 최신형볼 2개', 'P사 최신형볼 2개', '지정볼 7개'])
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
  })

  it('다 나간 1등 상품은 빼고 남은 것만 센다', () => {
    show(leave(OPEN, { 's-latest-ball': 0, 'designated-ball': 6 }))
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('1등 상품이 8개 남았어요')
    expect(prizes()).toEqual(['P사 최신형볼 2개', '지정볼 6개'])
  })

  it('1등 상품이 네 가지가 넘으면 세 가지만 적고 나머지는 몇 종인지 알린다', () => {
    const many: Prize[] = [1, 2, 3, 4, 5].map((n) => ({ id: `ball-${n}`, name: `볼 ${n}`, grade: 1, quantity: n }))
    show(openEvent([...many, { id: 'snack', name: '스낵', grade: 4, quantity: 10 }], SETUP))
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('1등 상품이 15개 남았어요')
    expect(prizes()).toEqual(['볼 1 1개', '볼 2 2개', '볼 3 3개', '외 2종'])
  })

  it('누르면 상품과 확률로 가고, 거기서 도전하기를 누를 수 있다', async () => {
    show(OPEN)
    await userEvent.click(start()!)
    expect(start()).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '상품과 확률' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '도전하기' })).toBeInTheDocument()
  })

  it('버튼이 위쪽 막대를 뺀 화면 전체에 깔려 있어 기계나 이름을 눌러도 시작한다', () => {
    show(OPEN)
    // 누르는 자리의 크기는 스타일로만 정해져 이 시험 환경에서는 잴 수 없다. 실제 크기는 브라우저에서 확인한다
    expect(indexCss).toMatch(/\.welcome-start::after \{[^}]*position: absolute;[^}]*inset: 0;/)
    // 막대까지 덮으면 저장하지 못했을 때의 '다시 저장하기'가 눌리지 않는다
    expect(indexCss).toMatch(/\.app-main:has\(\.welcome\) \{[^}]*position: relative;/)
    expect(screen.getByRole('main')).toContainElement(start())
    expect(screen.getByRole('main')).not.toContainElement(screen.getByRole('banner'))
  })

  it('오래 눌러도 시작하고, 기기의 메뉴는 뜨지 않는다', () => {
    show(OPEN)
    expect(fireEvent.contextMenu(start()!)).toBe(false)
    expect(screen.getByRole('heading', { name: '상품과 확률' })).toBeInTheDocument()
  })

  it("빠르게 두 번 눌러도 같은 자리에 나온 '도전하기'까지 눌리지 않는다", () => {
    show(OPEN)
    const at = { clientX: 200, clientY: 700 }
    fireEvent.click(start()!, { ...at, detail: 1 })
    fireEvent.click(screen.getByRole('link', { name: '도전하기' }), { ...at, detail: 2 })
    expect(screen.getByRole('heading', { name: '상품과 확률' })).toBeInTheDocument()
  })
})

describe('달성 점수 [확정 2026-12-24]', () => {
  const NOW = new Date(2026, 11, 24, 12)
  const SHEET = openEvent(EXAMPLE_PRIZES, { ...SETUP, scoreRules: SHEET_SCORE_RULES })
  const score = () => document.querySelector('.welcome-score')?.textContent
  /** 이 날 1등이 하나 나온 기록 */
  const wonOn = (day: number, n = 0): DrawRecord => ({
    id: `d${day}-${n}`,
    entryNo: 1,
    prizeId: 'designated-ball',
    prizeName: '지정볼',
    grade: 1,
    round: 1,
    drawnAt: new Date(2026, 11, day, 12).toISOString(),
    givenAt: null,
  })
  /** 1등을 뽑은 팀까지 있어야 저장된 기록으로 인정한다 */
  const after = (draws: DrawRecord[], state = SHEET): AppState => {
    const added = addEntry(state, [[]], NOW.toISOString(), state.setup.scoreRules.womanHandicap > 0 ? ['man'] : [])!
    return {
      ...added,
      draws,
      entries: added.entries.map((e) => ({ ...e, status: 'done', passed: true, awarded: draws.length, drawn: draws.length })),
      box: { ...added.box!, remaining: { ...added.box!.remaining, 'designated-ball': 7 - draws.length } },
    }
  }
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
  })

  it('이벤트 이름 바로 아래, 캡슐 기계 위에 나온다', () => {
    show(SHEET)
    expect(score()).toBe('달성 점수: 1인 기준 350점')
    expect(screen.getByText('1등 상품이 나올 때마다 1인당 5점씩 올라요.')).toBeInTheDocument()
    const line = document.querySelector('.welcome-score')!
    expect(line.previousElementSibling).toBe(screen.getByRole('heading', { level: 1 }))
    expect(line.compareDocumentPosition(machine()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('1등이 2개 나왔으면 360점이 저절로 나온다', () => {
    show(after([wonOn(22), wonOn(23)]))
    expect(score()).toBe('달성 점수: 1인 기준 360점')
  })

  it('화면을 켜 둔 채 월요일이 되면 시작 점수로 돌아간다', () => {
    vi.setSystemTime(new Date(2026, 11, 27, 23, 59, 30))
    show(after([wonOn(23)]))
    expect(score()).toBe('달성 점수: 1인 기준 355점')
    act(() => vi.advanceTimersByTime(60_000))
    expect(score()).toBe('달성 점수: 1인 기준 350점')
  })

  it('점수가 오르지 않는 이벤트면 오른다는 말도 없다', () => {
    show(after([wonOn(23)], OPEN))
    expect(score()).toBe('달성 점수: 1인 기준 350점')
    expect(screen.queryByText(/씩 올라요/)).not.toBeInTheDocument()
  })
})

describe('새 도전을 마감했을 때', () => {
  /** 1등이 나올 때마다 점수가 오르는 이벤트. 마감하기 전에는 달성 점수와 오른다는 말이 모두 있다 */
  const SHEET = openEvent(EXAMPLE_PRIZES, { ...SETUP, scoreRules: SHEET_SCORE_RULES })
  /** 한 팀이 접수를 기다린다 */
  const WAITING = addEntry(SHEET, [[]], SIGNED_UP, ['man'])!
  const closed = (state: AppState) => closeJoin(state, SIGNED_UP)!
  /** 운영자용 창에서 한 일이 저장되고, 이 창에 전해진다 */
  const change = (state: AppState) => {
    expect(saveState(state)).toBe(true)
    sync()
  }
  const guide = () => screen.queryByRole('heading', { name: '상품과 확률' })
  /** 화면 전체를 덮은 링크 */
  const cover = () => screen.getByRole('link', { name: '상품과 확률 보기' })
  const claim = () => screen.queryByRole('link', { name: '성공 인증하기' })
  const claimNote = () => screen.queryByText('볼링을 마친 팀은 영업이 끝나기 전에 인증해 주세요.')

  it('도전하기와 달성 점수가 없어지고 오늘 도전은 끝났다고 알린다. 다시 받으면 돌아온다 [확정 2026-12-30]', () => {
    show(SHEET)
    expect(start()).toBeInTheDocument()
    // '도전하기'가 화면 전체에 깔려 있는 동안에는 같은 자리를 덮는 다른 링크가 없다
    expect(screen.queryByRole('link', { name: '상품과 확률 보기' })).not.toBeInTheDocument()
    expect(document.body).toHaveTextContent('달성 점수: 1인 기준 350점')
    change(closed(SHEET))
    expect(screen.getByText('오늘 도전은 끝났어요')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(/도전하기|달성 점수|\d점/)
    // 이벤트 이름, 캡슐 기계, 1등 상품은 그대로다
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('연습 이벤트')
    expect(machine()).toBeInTheDocument()
    expect(prizes()).toEqual(['S사 최신형볼 2개', 'P사 최신형볼 2개', '지정볼 7개'])
    change(SHEET)
    expect(start()).toBeInTheDocument()
    expect(document.body).toHaveTextContent('달성 점수: 1인 기준 350점')
    expect(document.body).not.toHaveTextContent('끝났어요')
  })

  it('화면을 누르거나 오래 누르면 상품과 확률을 볼 수 있고, 기기의 메뉴는 뜨지 않는다', async () => {
    const view = show(closed(SHEET))
    await userEvent.click(cover())
    expect(guide()).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('도전하기')
    view.unmount()
    show(closed(SHEET))
    expect(fireEvent.contextMenu(cover())).toBe(false)
    expect(guide()).toBeInTheDocument()
  })

  it('누르는 자리가 위쪽 막대를 뺀 화면 전체다', () => {
    show(closed(SHEET))
    // 자리의 크기는 스타일로만 정해진다. 실제 크기는 브라우저에서 확인한다
    expect(indexCss).toMatch(/\.welcome-cover \{[^}]*position: absolute;[^}]*inset: 0;/)
    expect(indexCss).toMatch(/\.welcome-cover \{[^}]*-webkit-touch-callout: none;/)
    expect(screen.getByRole('main')).toContainElement(cover())
    expect(screen.getByRole('main')).not.toContainElement(screen.getByRole('banner'))
  })

  it("빠르게 두 번 눌러도 같은 자리에 나온 '처음으로'까지 눌리지 않는다", () => {
    show(closed(SHEET))
    const at = { clientX: 200, clientY: 700 }
    fireEvent.click(cover(), { ...at, detail: 1 })
    fireEvent.click(screen.getByRole('link', { name: '처음으로' }), { ...at, detail: 2 })
    expect(guide()).toBeInTheDocument()
  })

  it("볼링 중인 팀이 있으면 '성공 인증하기'가 남고, 없으면 인증하라는 말도 없다", async () => {
    // 접수를 기다리는 팀은 아직 인증할 것이 없다
    show(closed(WAITING))
    expect(screen.getByText('오늘 도전은 끝났어요')).toBeInTheDocument()
    expect(claim()).not.toBeInTheDocument()
    expect(claimNote()).not.toBeInTheDocument()
    // 마감한 뒤에도 이미 신청한 팀은 접수한다
    change(acceptEntry(closed(WAITING), 1, 11)!)
    expect(screen.getByText('오늘 도전은 끝났어요')).toBeInTheDocument()
    expect(start()).not.toBeInTheDocument()
    expect(claimNote()).toBeInTheDocument()
    // 화면 전체를 덮은 링크보다 앞에 있어야 눌린다
    expect(indexCss).toMatch(/\.welcome-claim \{[^}]*position: relative;[^}]*z-index: 1;/)
    await userEvent.click(claim()!)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('몇 번 레인인가요?')
    expect(screen.getByRole('button', { name: '11번 레인' })).toBeInTheDocument()
  })

  it('켜 둔 채 다음 날이 되면 오늘 끝났다고 하지 않는다. 어제 남은 팀이 정리되어 성공 인증하기도 없다', () => {
    vi.useFakeTimers()
    show(acceptEntry(closed(WAITING), 1, 11)!)
    expect(screen.getByText('오늘 도전은 끝났어요')).toBeInTheDocument()
    expect(claim()).toBeInTheDocument()
    sleepUntil('2026-12-17T14:00:00+09:00')
    expect(screen.getByText('지금은 도전을 받지 않아요')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('오늘')
    expect(start()).not.toBeInTheDocument()
    expect(claim()).not.toBeInTheDocument()
    expect(claimNote()).not.toBeInTheDocument()
  })
})

describe('진행 중이 아닐 때는 누르지 않아도 안내가 보인다', () => {
  it.each([
    ['준비 중', createInitialState(), '이벤트를 준비하고 있어요'],
    ['잠시 멈춤', pauseEvent(OPEN)!, '잠시 멈췄어요'],
    [
      '새 회차 준비 중',
      { ...leave(OPEN, Object.fromEntries(EXAMPLE_PRIZES.filter((p) => p.grade === 1).map((p) => [p.id, 0]))), status: 'awaiting-round' },
      '1등이 모두 나왔어요',
    ],
  ] as [string, AppState, string][])('%s', (_, state, text) => {
    show(state)
    expect(screen.getByRole('heading', { name: text })).toBeInTheDocument()
    expect(start()).not.toBeInTheDocument()
  })
})

describe('기계가 가끔 흔들린다 [제안]', () => {
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  const shaking = () => machine()!.classList.contains('gacha--running')

  it('5초마다 0.9초씩', () => {
    vi.useFakeTimers()
    show(OPEN)
    expect(shaking()).toBe(false)
    wait(5000)
    expect(shaking()).toBe(true)
    wait(900)
    expect(shaking()).toBe(false)
    wait(5000)
    expect(shaking()).toBe(true)
  })

  it('기기에서 동작 줄이기를 켰으면 흔들리지 않는다', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }))
    show(OPEN)
    wait(20_000)
    expect(shaking()).toBe(false)
  })
})
