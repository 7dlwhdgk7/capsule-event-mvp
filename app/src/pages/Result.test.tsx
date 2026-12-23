// Task 14 — 판정 결과 · 뽑기권 획득 화면: 들어가는 순서, 계산 설명, 표가 쌓이는 연출, 다음 할 일
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LOGIN_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { FULL_BOX } from '../data/prizes'
import { DROP_MS, STACK_LIMIT_MS, STACK_MS, stackStepMs } from '../domain/result'
import type { AppState, Participation } from '../domain/types'
import { ROUTES } from '../routes'
import type { ResultState } from '../routes'
import { STORAGE_KEY, createInitialState } from '../storage/store'

type Entry = string | { pathname: string; state?: unknown }

function Address() {
  return <output aria-label="지금 주소">{useLocation().pathname}</output>
}

function open(entries: Entry[], saved?: Partial<AppState>) {
  cleanup()
  if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...createInitialState(FULL_BOX), ...saved }))
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <AppRoutes />
      <Address />
      <Link to={ROUTES.home.path}>테스트: 홈으로</Link>
    </MemoryRouter>,
  )
}
const address = () => screen.getByLabelText('지금 주소').textContent
const heading = (name: string) => screen.queryByRole('heading', { level: 1, name })
const main = () => within(screen.getByRole('main'))
/** 화면에 보이는(꾸밈 포함) 뽑기권 표 수 */
const ticketsOnScreen = () => document.querySelectorAll('.ticket:not(.ticket--empty)').length

const paid: Participation = {
  id: 'p1',
  eventId: 'basic',
  paidAt: '2026-12-17T01:00:00.000Z',
  appliedAt: null,
  alleyName: '',
  headcount: 0,
  resultAt: null,
  scenarioId: null,
  ticketsAwarded: 0,
}
const applied: Participation = { ...paid, appliedAt: '2026-12-17T01:05:00.000Z', alleyName: '○○볼링장', headcount: 3 }
const result = (scenarioId: string, ticketsAwarded: number): Participation => ({
  ...applied,
  resultAt: '2026-12-17T03:00:00.000Z',
  scenarioId,
  ticketsAwarded,
})
/** 이 참여의 결과를 경기 인증에서 막 제출하고 넘어왔다 */
const fresh = (p: Participation): ResultState => ({ fresh: true, participationId: p.id })

/** 표가 다 쌓일 때까지 시계를 한 칸씩 돌린다. 돌린 시간 합계를 돌려준다 */
function runStack(total: number): number {
  let spent = 0
  for (let i = 1; i < total; i++) {
    act(() => vi.advanceTimersByTime(stackStepMs(total)))
    spent += stackStepMs(total)
  }
  return spent
}

/** 결과를 받은 휴대폰에서 판정 결과 화면을 연다 (fresh: 경기 인증에서 막 넘어옴) */
function openResult(p: Participation, rest: Partial<AppState> = {}, justSubmitted = false) {
  open([{ pathname: ROUTES.result.path, state: justSubmitted ? fresh(p) : undefined }], {
    nickname: '회원1',
    participations: [p],
    tickets: p.ticketsAwarded,
    ...rest,
  })
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.useFakeTimers({ shouldAdvanceTime: true })
})
afterEach(() => {
  vi.useRealTimers()
})

describe('판정 결과 들어가기', () => {
  it('로그인 안 했으면 로그인 화면으로 간다', () => {
    open([ROUTES.result.path], { participations: [result('base', 1)] })
    expect(address()).toBe(ROUTES.login.path)
    expect(heading(LOGIN_HEADING)).toBeInTheDocument()
  })

  it('결과를 받은 참여가 없으면 결제 화면으로 간다', () => {
    open([ROUTES.result.path], { nickname: '회원1' })
    expect(address()).toBe(ROUTES.pay.path)
  })

  it('끝나지 않은 참여가 있으면 그 참여의 다음 단계로 간다 (지난 결과 대신)', () => {
    open([ROUTES.result.path], { nickname: '회원1', participations: [result('miss', 0), { ...paid, id: 'p2' }] })
    expect(address()).toBe(ROUTES.apply.path)
    open([ROUTES.result.path], { nickname: '회원1', participations: [result('miss', 0), { ...applied, id: 'p2' }] })
    expect(address()).toBe(ROUTES.play.path)
  })

  it('여러 번 참여했으면 가장 최근 결과를 보여 준다', () => {
    open([ROUTES.result.path], {
      nickname: '회원1',
      participations: [result('miss', 0), { ...result('base-plus-1', 2), id: 'p2' }],
      tickets: 2,
    })
    expect(heading('뽑기권 2장을 받았어요')).toBeInTheDocument()
    expect(main().getByText('기준 + 미션 1개')).toBeInTheDocument()
  })
})

describe('판정 결과 화면', () => {
  it('고른 상황 이름, 계산 설명, 지금 가진 뽑기권', () => {
    openResult(result('base-plus-2', 3))
    expect(heading('뽑기권 3장을 받았어요')).toBeInTheDocument()
    expect(main().getByText('기준 + 미션 2개')).toBeInTheDocument()
    const calc = within(screen.getByRole('region', { name: '이렇게 계산했어요' }))
    expect(calc.getByText('1게임 결과')).toBeInTheDocument()
    expect(calc.getByText('기본 1장 + 미션 2장 = 3장')).toBeInTheDocument()
    expect(calc.queryByText('합계')).not.toBeInTheDocument()
    expect(calc.getByText('지금 가진 뽑기권')).toBeInTheDocument()
    expect(calc.getByText('3장')).toBeInTheDocument()
  })

  it('미션을 상한보다 많이 달성했으면 한 게임 최대 장수를 알려 준다', () => {
    openResult(result('base-plus-3', 4))
    expect(main().getByText('기본 1장 + 미션 3장 = 4장')).toBeInTheDocument()
    expect(main().getByText('미션을 4개 달성했어도 미션 뽑기권은 한 게임에 최대 3장이에요.')).toBeInTheDocument()
  })

  it('기준 점수만 달성했으면 "기본 1장"', () => {
    openResult(result('base', 1))
    expect(main().getByText('기본 1장')).toBeInTheDocument()
    expect(main().queryByText(/최대 3장/)).not.toBeInTheDocument()
  })

  it('받은 뽑기권을 이미 다 썼으면 "캡슐 뽑으러 가기" 대신 "다시 참여하기"', () => {
    openResult(result('base-plus-2', 3), { tickets: 0 })
    expect(main().getByText('0장', { selector: '.result-own' })).toBeInTheDocument()
    expect(main().getByRole('link', { name: '다시 참여하기' })).toHaveAttribute('href', ROUTES.pay.path)
    expect(main().queryByRole('link', { name: '캡슐 뽑으러 가기' })).not.toBeInTheDocument()
  })

  it('미달이면 빈 표 하나와 "다시 참여하기"를 누르면 새 참여권을 결제할 수 있다 (기록은 그대로)', async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    openResult(result('miss', 0))
    expect(heading('아쉽게 미달이에요')).toBeInTheDocument()
    expect(ticketsOnScreen()).toBe(0)
    expect(document.querySelector('.ticket--empty')).not.toBeNull()
    await user.click(main().getByRole('link', { name: '다시 참여하기' }))
    expect(address()).toBe(ROUTES.pay.path)
    expect(heading(ROUTES.pay.title)).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /결제에 동의해요/ }))
    await user.click(screen.getByRole('button', { name: '체험 결제하기' }))
    const after: AppState = JSON.parse(localStorage.getItem(STORAGE_KEY)!)
    expect(after.participations).toHaveLength(2)
    expect(after.participations[0]).toMatchObject({ scenarioId: 'miss' })
  })
})

describe('뽑기권이 쌓이는 연출', () => {
  it('막 넘어왔으면 표가 한 장씩 쌓이고, 화면 읽기 프로그램에는 처음부터 다 받은 장수를 알린다', () => {
    openResult(result('base-plus-2', 3), {}, true)
    const title = heading('뽑기권 3장을 받았어요')!
    expect(ticketsOnScreen()).toBe(1)
    expect(title.querySelector('.result-count')).toHaveTextContent('1')

    act(() => vi.advanceTimersByTime(stackStepMs(3)))
    expect(ticketsOnScreen()).toBe(2)
    runStack(2)
    expect(ticketsOnScreen()).toBe(3)
    expect(title.querySelector('.result-count')).toHaveTextContent('3')
    expect(document.querySelector('.ticket-stack--live')).not.toBeNull()
  })

  it('12장이어도 2초 안에 다 쌓인다', () => {
    openResult(result('best-3-games', 12), {}, true)
    // 마지막 표가 나타난 뒤 떨어지는 시간까지 더해도 2초 안
    expect(runStack(12) + DROP_MS).toBeLessThan(STACK_LIMIT_MS)
    // 표가 떨어지는 길이는 화면이 이 값으로 정한다
    expect(document.querySelector<HTMLElement>('.ticket-stack')!.style.getPropertyValue('--drop')).toBe(`${DROP_MS}ms`)
    expect(ticketsOnScreen()).toBe(12)
    // 다 쌓이면 더 늘지 않는다
    act(() => vi.advanceTimersByTime(STACK_MS))
    expect(ticketsOnScreen()).toBe(12)
  })

  it('연출은 결과마다 한 번만: 새로고침하면(같은 기록으로 다시 열어도) 다 쌓인 모습', () => {
    openResult(result('base-plus-2', 3), {}, true)
    expect(document.querySelector('.ticket-stack--live')).not.toBeNull()
    openResult(result('base-plus-2', 3), {}, true)
    expect(document.querySelector('.ticket-stack--live')).toBeNull()
    expect(ticketsOnScreen()).toBe(3)
    // 새로 참여해 받은 다음 결과는 다시 연출
    openResult({ ...result('base', 1), id: 'p2', resultAt: '2026-12-17T05:00:00.000Z' }, {}, true)
    expect(document.querySelector('.ticket-stack--live')).not.toBeNull()
  })

  it('주소로 다시 열었으면 처음부터 다 쌓인 모습', () => {
    openResult(result('base-plus-2', 3))
    expect(ticketsOnScreen()).toBe(3)
    expect(document.querySelector('.ticket-stack--live')).toBeNull()
  })

  it('휴대폰에서 움직임 줄이기를 켰으면 처음부터 다 쌓인 모습', () => {
    const matchMedia = vi.fn((query: string) => ({ matches: query.includes('reduce') }) as MediaQueryList)
    vi.stubGlobal('matchMedia', matchMedia)
    try {
      openResult(result('base-plus-2', 3), {}, true)
      expect(ticketsOnScreen()).toBe(3)
      expect(document.querySelector('.ticket-stack--live')).toBeNull()
      expect(heading('뽑기권 3장을 받았어요')).toBeInTheDocument()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})

describe('같은 휴대폰에서 앱을 두 탭(창)에 열어 둔 경우', () => {
  it('판정 결과를 띄워 둔 탭이 다른 탭의 새 결과를 따라가면, 장수·표·설명이 모두 새 결과로 바뀐다', () => {
    const first = result('best-3-games', 12)
    openResult(first)
    expect(heading('뽑기권 12장을 받았어요')).toBeInTheDocument()
    expect(ticketsOnScreen()).toBe(12)

    const second: Participation = { ...result('base', 1), id: 'p2', resultAt: '2026-12-17T05:00:00.000Z' }
    act(() => {
      const other: AppState = { ...createInitialState(FULL_BOX), nickname: '회원1', participations: [first, second], tickets: 13 }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(other))
      // 잠들었던 탭이 다시 보인다 (그사이의 알림은 받지 못함)
      window.dispatchEvent(new Event('pageshow'))
    })
    expect(heading('뽑기권 1장을 받았어요')).toBeInTheDocument()
    // 눈에 보이는 숫자도 새 결과
    expect(document.querySelector('.result-count')).toHaveTextContent('1')
    expect(ticketsOnScreen()).toBe(1)
    expect(main().getByText('기준 점수 달성')).toBeInTheDocument()
    // 이 탭에서 막 제출한 결과가 아니라 연출 없이
    expect(document.querySelector('.ticket-stack--live')).toBeNull()
  })
})
