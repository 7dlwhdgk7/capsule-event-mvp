// 대기 화면 [확정 2026-12-24]: 진행 중인 카운터 첫 화면은 캡슐 기계와 1등 상품만 크게 보여 주고, 누르면 이벤트 안내로 간다.
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { EXAMPLE_PRIZES } from '../data/examplePrizes'
import { pauseEvent } from '../domain/entry'
import type { AppState, Prize } from '../domain/types'
import indexCss from '../index.css?raw'
import { createInitialState, saveState } from '../storage/store'
import { SETUP, openEvent } from '../../tests/fixtures/entry'

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const show = (state: AppState) => {
  saveState(state)
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes />
      </MemoryRouter>
    </StrictMode>,
  )
}
const OPEN = openEvent(EXAMPLE_PRIZES, SETUP)
const leave = (state: AppState, left: Record<string, number>): AppState => ({
  ...state,
  box: { ...state.box!, remaining: { ...state.box!.remaining, ...left } },
})
const START = '화면을 누르면 시작해요'
const start = () => screen.queryByRole('button', { name: START })
const prizes = () => within(screen.getByRole('region', { name: /^1등 상품이/ })).getAllByRole('listitem').map((li) => li.textContent)
const machine = () => document.querySelector('.welcome-machine')

describe('진행 중', () => {
  it('이벤트 이름과 1등 상품의 남은 수만 보이고, 표와 도전하기는 없다', () => {
    show(OPEN)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('연습 이벤트')
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('1등 상품이 20개 남았어요')
    expect(prizes()).toEqual(['S사 최신형볼 2개', 'P사 최신형볼 2개', '지정볼 16개'])
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '도전하기' })).not.toBeInTheDocument()
  })

  it('다 나간 1등 상품은 빼고 남은 것만 센다', () => {
    show(leave(OPEN, { 's-latest-ball': 0, 'designated-ball': 15 }))
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('1등 상품이 17개 남았어요')
    expect(prizes()).toEqual(['P사 최신형볼 2개', '지정볼 15개'])
  })

  it('1등 상품이 네 가지가 넘으면 세 가지만 적고 나머지는 몇 종인지 알린다', () => {
    const many: Prize[] = [1, 2, 3, 4, 5].map((n) => ({ id: `ball-${n}`, name: `볼 ${n}`, grade: 1, quantity: n }))
    show(openEvent([...many, { id: 'snack', name: '스낵', grade: 4, quantity: 10 }], SETUP))
    expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('1등 상품이 15개 남았어요')
    expect(prizes()).toEqual(['볼 1 1개', '볼 2 2개', '볼 3 3개', '외 2종'])
  })

  it('누르면 이벤트 안내로 가고, 거기서 도전하기를 누를 수 있다', async () => {
    show(OPEN)
    await userEvent.click(start()!)
    expect(start()).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: '이렇게 진행해요' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '도전하기' })).toBeInTheDocument()
  })

  it('버튼이 위쪽 막대를 뺀 화면 전체에 깔려 있어 기계나 이름을 눌러도 시작한다', () => {
    show(OPEN)
    // 누르는 자리의 크기는 스타일로만 정해져 이 시험 환경에서는 잴 수 없다. 실제 크기는 브라우저에서 확인한다
    expect(indexCss).toMatch(/\.welcome-start::after \{[^}]*position: absolute;[^}]*inset: 0;/)
    // 막대까지 덮으면 '직원' 버튼이 눌리지 않는다
    expect(indexCss).toMatch(/\.app-main:has\(\.welcome\) \{[^}]*position: relative;/)
    expect(screen.getByRole('main')).toContainElement(start())
    expect(screen.getByRole('main')).not.toContainElement(screen.getByRole('button', { name: /^직원/ }))
  })

  it('오래 눌러도 시작하고, 기기의 메뉴는 뜨지 않는다', () => {
    show(OPEN)
    expect(fireEvent.contextMenu(start()!)).toBe(false)
    expect(screen.getByRole('region', { name: '이렇게 진행해요' })).toBeInTheDocument()
  })

  it("빠르게 두 번 눌러도 같은 자리에 나온 '도전하기'까지 눌리지 않는다", () => {
    show(OPEN)
    const at = { clientX: 200, clientY: 700 }
    fireEvent.click(start()!, { ...at, detail: 1 })
    fireEvent.click(screen.getByRole('link', { name: '도전하기' }), { ...at, detail: 2 })
    expect(screen.getByRole('region', { name: '이렇게 진행해요' })).toBeInTheDocument()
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
