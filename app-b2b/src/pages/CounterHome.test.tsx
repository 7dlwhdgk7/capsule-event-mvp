// Task 8 완료 확인: 이벤트 안내 (B-05). 진행 중에는 대기 화면(Welcome.test)을 눌러야 나온다. 처음에는 1등 "20/20 · 4.0%", 4번 뽑으면 남은 캡슐 496,
// 상태(준비 중 / 진행 중 / 잠시 멈춤 / 새 회차 준비 중)마다 안내가 다르고 '도전하기'는 진행 중에만 보인다.
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { EXAMPLE_PRIZES } from '../data/examplePrizes'
import { MISSION_CATALOG } from '../data/missions'
import { acceptEntry, addEntry, closeResult, drawForEntry, judgeEntry, pauseEvent, startDrawing, voidTickets } from '../domain/entry'
import { cancelOpen, changeSetup, openEvent as openAgain } from '../domain/event'
import type { AppState, Prize } from '../domain/types'
import { createInitialState, saveState } from '../storage/store'
import { pickLast } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'

beforeEach(() => localStorage.clear())

const showHome = (state: AppState) => {
  saveState(state)
  return render(
    <StrictMode>
      <MemoryRouter initialEntries={['/guide']}>
        <AppRoutes />
      </MemoryRouter>
    </StrictMode>,
  )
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

/** 2명 팀이 기준 점수를 넘어 뽑기권 4장을 받고, 목록 마지막 상품(총점 + 핸디)만 times 번 뽑고 결과까지 닫았다. 그 전에는 첫 화면으로 올 수 없다 */
function drawn(times: number, state: AppState = OPEN): AppState {
  const joined = acceptEntry(addEntry(state, [[], []], NOW)!, 1)!
  let next = startDrawing(judgeEntry(joined, 1, { passed: true, succeeded: [[], []], teamSucceeded: [] })!, 1)!
  for (let i = 0; i < times; i++) next = drawForEntry(next, NOW, pickLast)!
  return closeResult(voidTickets(next, 1) ?? next)
}

const h1 = () => screen.getByRole('heading', { level: 1 }).textContent
const jar = () => screen.getByRole('region', { name: '캡슐통' })
const prizeTable = () => screen.getByRole('table')
/** 표의 한 줄 (등급 줄은 '1등', 상품 줄은 상품 이름). 칸 글자를 순서대로 */
const row = (name: string) =>
  within(prizeTable())
    .getByRole('rowheader', { name })
    .closest('tr')!
const cells = (name: string) => [...row(name).querySelectorAll('th, td')].map((c) => c.textContent)
const challenge = () => screen.queryByRole('link', { name: '도전하기' })
const notice = () => screen.queryByRole('region', { name: /잠시 멈췄어요|1등이 모두 나왔어요/ })
/** 캡슐통 그림 속 등급별 캡슐 수 [1등, 2등, 3등, 4등] */
const jarIcons = () => [1, 2, 3, 4].map((g) => document.querySelectorAll(`.capsule-jar .jar-cap--${g}`).length)
const rules = () => screen.getByRole('heading', { name: '이벤트 규칙' }).parentElement!
const ruleValue = (term: string) => within(rules()).getByText(term).nextElementSibling?.textContent

describe('캡슐통과 상품 확률 (Task 8 완료 확인)', () => {
  it('처음 열면 1등은 20/20 · 4.0%, 남은 캡슐은 제1회차 500/500', () => {
    showHome(OPEN)
    expect(h1()).toBe('연습 이벤트')
    expect(jar()).toHaveTextContent('제1회차 남은 캡슐500/500')
    expect(jar()).toHaveTextContent('모든 캡슐에 상품이 있어요.')
    expect(jar()).toHaveTextContent('그림은 10개를 1개로 줄여 그렸고, 색은 등급이에요.')
    expect(cells('1등')).toEqual(['1등', '20/20', '4.0%'])
    expect(cells('S사 최신형볼')).toEqual(['S사 최신형볼', '2/2', '0.4%'])
    expect(cells('4등')).toEqual(['4등', '308/308', '61.6%'])
  })

  it('4번 뽑으면 남은 캡슐이 496이 되고, 수량과 확률이 지금 남은 수로 바뀐다', () => {
    showHome(drawn(4))
    expect(jar()).toHaveTextContent('제1회차 남은 캡슐496/500')
    // 1등은 그대로 20개지만 전체가 줄어 확률이 20/496
    expect(cells('1등')).toEqual(['1등', '20/20', '4.0%'])
    expect(cells('4등')).toEqual(['4등', '304/308', '61.3%'])
    expect(cells('총점 + 핸디')).toEqual(['총점 + 핸디', '66/70', '13.3%'])
  })

  it('다 나간 상품은 흐린 글자로 남기고 확률은 0.0%', () => {
    const state = drawn(0)
    showHome({ ...state, box: { ...state.box!, remaining: { ...state.box!.remaining, 'cash-10000': 0 } } })
    expect(row('현금 10,000원')).toHaveClass('prize-gone')
    expect(cells('현금 10,000원')).toEqual(['현금 10,000원', '0/10', '0.0%'])
    expect(row('볼타올')).not.toHaveClass('prize-gone')
    expect(jar()).toHaveTextContent('490/500')
    // 3등이 154 → 144개로 줄어 그림도 16 → 15개
    expect(jarIcons()).toEqual([2, 2, 15, 31])
  })

  it('상품은 1등부터 등급별로 묶여 있다', () => {
    showHome(OPEN)
    const grades = within(prizeTable())
      .getAllByRole('rowheader')
      .map((h) => h.textContent)
      .filter((t) => /^\d등$/.test(t ?? ''))
    expect(grades).toEqual(['1등', '2등', '3등', '4등'])
    expect(within(prizeTable()).getAllByRole('rowgroup')).toHaveLength(5) // 머리줄 + 4등급
  })
})

describe('캡슐통 그림', () => {
  it('500개면 그림 1개가 캡슐 10개, 등급별로 [2, 2, 16, 31]개', () => {
    showHome(OPEN)
    expect(jarIcons()).toEqual([2, 2, 16, 31])
    expect(jar()).toHaveTextContent('그림은 10개를 1개로 줄여 그렸고, 색은 등급이에요.')
  })

  it('1등이 모두 나가면 그림에서도 1등 색이 없다', () => {
    showHome(AWAITING)
    expect(jarIcons()[0]).toBe(0)
  })

  it('1개라도 남은 등급은 그림에 꼭 보인다', () => {
    const state = drawn(0)
    showHome({ ...state, box: { ...state.box!, remaining: { ...state.box!.remaining, 's-latest-ball': 0, 'p-latest-ball': 0, 'designated-ball': 1 } } })
    expect(cells('1등')).toEqual(['1등', '1/20', '0.2%'])
    expect(jarIcons()[0]).toBe(1)
  })

  it('캡슐이 적어도 갓 연 통은 가득 찬 그림 (60개 → 그림 50개), 범례는 비율로', () => {
    const small: Prize[] = [
      { id: 'ball', name: '볼', grade: 1, quantity: 6 },
      { id: 'snack', name: '스낵', grade: 4, quantity: 54 },
    ]
    showHome(openEvent(small, SETUP))
    expect(jarIcons()).toEqual([5, 0, 0, 45])
    expect(jar()).toHaveTextContent('60/60')
    expect(jar()).toHaveTextContent('그림은 남은 비율대로 그렸고, 색은 등급이에요.')
  })

  it('50개면 그림 1개가 캡슐 1개', () => {
    showHome(openEvent([{ id: 'ball', name: '볼', grade: 1, quantity: 50 }], SETUP))
    expect(jarIcons()).toEqual([50, 0, 0, 0])
    expect(jar()).toHaveTextContent('그림의 색은 등급이에요.')
  })

  it('1,000개면 쉼표를 넣어 1,000/1,000, 그림 1개가 캡슐 20개', () => {
    const big = EXAMPLE_PRIZES.map((p) => (p.id === 'snack-voucher' ? { ...p, quantity: p.quantity + 500 } : p))
    showHome(openEvent(big, SETUP))
    expect(jar()).toHaveTextContent('제1회차 남은 캡슐1,000/1,000')
    expect(jar()).toHaveTextContent('그림은 20개를 1개로 줄여 그렸고, 색은 등급이에요.')
    expect(jarIcons().reduce((a, b) => a + b)).toBeLessThanOrEqual(52)
  })
})

describe('상품이 없는 등급', () => {
  it('2등 상품이 없으면 표에 2등 줄도 없다', () => {
    showHome(openEvent(EXAMPLE_PRIZES.filter((p) => p.grade !== 2), SETUP))
    expect(within(prizeTable()).queryByRole('rowheader', { name: '2등' })).not.toBeInTheDocument()
    expect(within(prizeTable()).getAllByRole('rowgroup')).toHaveLength(4) // 머리줄 + 3등급
    expect(cells('1등')).toEqual(['1등', '20/20', '4.1%']) // 20 ÷ 482
  })
})

describe('상태마다 다른 안내 (Task 8 완료 확인)', () => {
  it('준비 중에는 준비 안내만 보이고 상품·규칙·도전하기는 없다', () => {
    showHome(createInitialState())
    expect(h1()).toBe('이벤트를 준비하고 있어요')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '이벤트 규칙' })).not.toBeInTheDocument()
    expect(challenge()).not.toBeInTheDocument()
  })

  it('진행 중에는 안내 없이 도전하기가 보이고, 누르면 미션 고르기로 간다', async () => {
    showHome(OPEN)
    expect(notice()).not.toBeInTheDocument()
    await userEvent.click(challenge()!)
    expect(h1()).toBe('몇 명이 함께 도전하나요?')
  })

  it('잠시 멈추면 맨 위에 멈춤 안내, 상품과 규칙은 그대로, 도전하기만 숨긴다', () => {
    showHome(pauseEvent(OPEN)!)
    expect(notice()).toHaveAccessibleName('잠시 멈췄어요')
    expect(notice()).toHaveTextContent('다시 열리면 도전하고 캡슐을 뽑을 수 있어요.')
    // 뽑기권은 그날까지만 [확정 2026-12-21]. 다음 날에도 이 안내가 남아 있을 수 있어 '오늘'이라고 쓰지 않는다
    expect(notice()).toHaveTextContent('남은 뽑기권도 그때 이어서 뽑고, 받은 날 영업이 끝날 때까지만 쓸 수 있어요.')
    expect(cells('1등')).toEqual(['1등', '20/20', '4.0%'])
    expect(screen.getByRole('heading', { name: '이벤트 규칙' })).toBeInTheDocument()
    expect(challenge()).not.toBeInTheDocument()
  })

  it('1등이 모두 나오면 새 회차 준비 안내, 다 나간 1등은 흐린 글자, 도전하기는 숨긴다', () => {
    showHome(AWAITING)
    expect(notice()).toHaveAccessibleName('1등이 모두 나왔어요')
    expect(notice()).toHaveTextContent('남은 뽑기권은 새 회차가 열리면 이어서 뽑고, 받은 날 영업이 끝날 때까지만 쓸 수 있어요.')
    expect(cells('1등')).toEqual(['1등', '0/20', '0.0%'])
    expect(row('S사 최신형볼')).toHaveClass('prize-gone')
    expect(jar()).toHaveTextContent('제1회차 남은 캡슐480/500')
    expect(challenge()).not.toBeInTheDocument()
  })

  it('대기 번호와 남은 장수는 어느 상태에서도 볼러에게 보여 주지 않는다 [확정 2026-12-21]', () => {
    // 1번이 4장을 받고 뽑기 대기에 있다
    const joined = acceptEntry(addEntry(OPEN, [[], []], NOW)!, 1)!
    const ready = judgeEntry(joined, 1, { passed: true, succeeded: [[], []], teamSucceeded: [] })!
    expect(ready.entries[0]).toMatchObject({ no: 1, status: 'ready', awarded: 4 })
    for (const state of [ready, pauseEvent(ready)!, { ...ready, status: AWAITING.status, box: AWAITING.box }]) {
      const view = showHome(state)
      expect(jar()).toBeInTheDocument()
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

describe('참여하는 순서 [확정 2026-12-24]', () => {
  const steps = () => {
    const box = screen.getByRole('region', { name: '이렇게 진행해요' })
    return within(box).getAllByRole('listitem').map((li) => li.textContent)
  }

  it('네 단계와 기준 점수, 참가비는 직원에게 묻는다는 안내를 보여 준다', () => {
    showHome(OPEN)
    expect(steps()).toEqual([
      '미션 고르고 번호 받기',
      '볼링 치기2게임 합계 1인당 350점 이상, 팀은 합계로 봐요',
      '직원에게 확인받기',
      '받은 뽑기권만큼 캡슐 뽑기',
    ])
    expect(screen.getByText('참가비가 있는지는 직원에게 물어봐 주세요.')).toBeInTheDocument()
  })

  it.each([
    ['미션이 없으면', []],
    ['히든 미션만 켰으면', SETUP.missions.filter((m) => m.kind !== 'personal')],
  ])('%s 고르라는 말 없이 번호 받기부터', (_, missions) => {
    showHome(openEvent(EXAMPLE_PRIZES, { ...SETUP, missions }))
    expect(steps()[0]).toBe('번호 받기')
  })

  it('새 회차 준비 중에 사장님이 고치다 만 쓸 수 없는 점수는 순서에도 보이지 않는다', () => {
    showHome({ ...AWAITING, setup: { ...AWAITING.setup, basePerPerson: 0 } })
    expect(steps()[1]).toBe('볼링 치기')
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
  const start = () => screen.queryByRole('button', { name: '화면을 누르면 시작해요' })

  it('진행 중이면 1분 뒤 대기 화면으로. 읽느라 화면을 움직이면 처음부터 다시 센다', () => {
    showHome(OPEN)
    wait(59_000)
    act(() => void window.dispatchEvent(new Event('scroll')))
    wait(59_999)
    expect(jar()).toBeInTheDocument()
    wait(1)
    expect(start()).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: '캡슐통' })).not.toBeInTheDocument()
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

describe('이벤트 규칙', () => {
  it('기준 점수와 팀 합계, 기본 뽑기권, 미션 뽑기권, 새 회차 규칙을 보여 준다', () => {
    showHome(OPEN)
    const rules = screen.getByRole('heading', { name: '이벤트 규칙' }).parentElement!
    const values = Object.fromEntries(
      within(rules)
        .getAllByRole('term')
        .map((dt) => [dt.textContent, dt.nextElementSibling?.textContent]),
    )
    expect(values).toEqual({
      '기준 점수': '2게임 합계 1인당 350점 이상팀은 합계로 봐요. 2명 700점 · 3명 1,050점 · 4명 1,400점',
      // 기준 점수와 같아도 통과하므로 '넘으면'이 아니라 '이상이면' [확정 2026-12-22]
      '기본 뽑기권': '기준 점수 이상이면 1인당 2장',
      '미션 뽑기권': '기준 점수 이상이어야 성공한 미션의 뽑기권도 받아요',
      '사용 기한': '뽑기권은 받은 날 영업이 끝날 때까지만 쓸 수 있어요',
      '새 회차': '1등이 모두 나오면 캡슐통을 새로 채워 다음 회차를 열어요',
    })
  })

  it('미션이나 기준 점수가 바뀌기 전에 받은 번호가 남아 있는 동안만, 그 팀은 받을 때의 내용으로 확인한다고 알린다', () => {
    const LABEL = '먼저 받은 번호'
    const before = cancelOpen(acceptEntry(addEntry(OPEN, [[]], NOW)!, 1)!)!
    const reopen = (setup: typeof SETUP) => openAgain(changeSetup(before, setup))!
    const changed = reopen({ ...before.setup, basePerPerson: 400 })
    const finished = judgeEntry(changed, 1, { passed: false, succeeded: [[]], teamSucceeded: [] })!
    const onlyName = reopen({ ...before.setup, name: '연말 이벤트' })
    for (const [state, shown] of [[changed, true], [finished, false], [onlyName, false], [OPEN, false]] as [AppState, boolean][]) {
      const view = showHome(state)
      if (shown) expect(ruleValue(LABEL)).toBe('미션이나 기준 점수가 바뀌기 전에 번호를 받은 팀은 받을 때의 내용으로 확인해요')
      else expect(within(rules()).queryByText(LABEL)).not.toBeInTheDocument()
      view.unmount()
    }
  })

  it('기준 점수 안내 글이 없으면 점수만, 미션이 없으면 미션 뽑기권 줄도 없다', () => {
    showHome(openEvent(EXAMPLE_PRIZES, { ...SETUP, scoreGuide: '  ', missions: [] }))
    expect(ruleValue('기준 점수')).toMatch(/^1인당 350점 이상팀은/)
    expect(within(rules()).queryByText('미션 뽑기권')).not.toBeInTheDocument()
    expect(screen.getByText('이번 이벤트에는 미션이 없어요.')).toBeInTheDocument()
  })

  it('새 회차 준비 중에 사장님이 고치다 만 쓸 수 없는 점수는 보이지 않고 직원에게 물어보라고 한다', () => {
    // 1등이 모두 나온 뒤에는 미션·기준 점수 화면에서 다음 회차 값을 고칠 수 있다 (칸을 비우면 0점으로 저장)
    for (const basePerPerson of [0, 5000]) {
      const view = showHome({ ...AWAITING, setup: { ...AWAITING.setup, basePerPerson } })
      expect(ruleValue('기준 점수')).toBe('직원에게 물어봐 주세요')
      expect(screen.queryByText(/0점 · 3명/)).not.toBeInTheDocument()
      view.unmount()
    }
  })

  it('이름을 비운 미션은 볼러에게 보이지 않고 미션 수에도 넣지 않는다', () => {
    const blank = { ...SETUP.missions[0], id: 'blank', name: '  ' }
    showHome({ ...AWAITING, setup: { ...AWAITING.setup, missions: [blank, ...SETUP.missions] } })
    expect(screen.getByRole('heading', { name: '미션 9개' })).toBeInTheDocument()
    expect(screen.queryByText('이름 없는 미션')).not.toBeInTheDocument()
  })
})

describe('미션 [확정 2026-12-17: 시트처럼 뜻까지]', () => {
  const group = (name: string) => screen.getByRole('group', { name })
  const names = (name: string) =>
    [...group(name).querySelectorAll('.counter-mission-name')].map((n) => n.textContent)

  it('켠 미션만 사이드 / 히든 · 개인 / 히든 · 팀으로 나눠 이름·뜻·난이도·뽑기권을 보여 준다', () => {
    const turkey = MISSION_CATALOG.find((m) => m.id === 'side-turkey')!
    showHome(openEvent(EXAMPLE_PRIZES, { ...SETUP, missions: [turkey, ...SETUP.missions] }))
    expect(screen.getByRole('heading', { name: '미션 10개' })).toBeInTheDocument()
    expect(names('사이드 미션')).toEqual(['XXX', '더블 스타트', '터키', '끝자리 0', '5프레임 X', '1 1'])
    expect(names('히든 미션 · 개인')).toEqual(['칠 텐', '퍼펙트'])
    expect(names('히든 미션 · 팀')).toEqual(['2인 480점 이상', '팀 퍼펙트'])

    const card = within(group('사이드 미션')).getByText('XXX').closest('li')!
    expect(card).toHaveTextContent('3프레임 연속 스트라이크 (터키)')
    expect(card).toHaveTextContent('고급')
    expect(card).toHaveTextContent('뽑기권 1장')
    const perfect = [...group('히든 미션 · 팀').querySelectorAll('li')].find((li) => li.textContent?.startsWith('팀 퍼펙트'))
    // 히든(팀) 미션 뽑기권은 인원만큼 곱하지 않고 팀에 준다
    expect(perfect).toHaveTextContent(/^팀 퍼펙트중급팀에 뽑기권 2장$/)
    expect(group('히든 미션 · 팀')).not.toHaveTextContent(/(^|[^에] )뽑기권 \d장/)
    // 혼자 하는 히든 미션은 성공한 사람이 받으므로 '팀에'를 붙이지 않는다
    expect(group('히든 미션 · 개인')).toHaveTextContent(/퍼펙트중급뽑기권 2장$/)
    // 켜지 않은 추천 미션은 보이지 않는다
    expect(screen.queryByText('XXXXX')).not.toBeInTheDocument()
  })

  it('사이드는 미리 고른 것만·최대 개수, 히든은 고르지 않아도·성공할 때마다라고 알린다', () => {
    showHome(OPEN)
    expect(group('사이드 미션')).toHaveTextContent('미리 고른 미션만 인정해요. 1인당 3개까지 고르고, 같은 미션은 한 번만 줘요.')
    expect(group('히든 미션 · 개인')).toHaveTextContent(
      '고르지 않아도 성공하면 줘요. 성공할 때마다 주고, 2장짜리는 한 사람에게 한 번만 줘요.',
    )
    expect(group('히든 미션 · 팀')).toHaveTextContent('고르지 않아도 2명 이상인 팀이 함께 성공하면 줘요.')
    expect(group('히든 미션 · 팀')).toHaveTextContent('성공할 때마다 주고, 2장짜리는 한 번만 줘요.')
    expect(screen.getByText('모든 미션은 한 게임 안에서 판정해요.')).toBeInTheDocument()
  })

  it('켠 사이드 미션이 최대 개수보다 적으면 그 수까지만 고를 수 있다고 알린다', () => {
    showHome(openEvent(EXAMPLE_PRIZES, { ...SETUP, maxPicks: 3, missions: SETUP.missions.slice(0, 2) }))
    expect(group('사이드 미션')).toHaveTextContent('1인당 2개까지 고르고')
    expect(screen.queryByRole('group', { name: /히든 미션/ })).not.toBeInTheDocument()
  })

  it('팀 미션만 켰으면 사이드 칸이 없다', () => {
    showHome(openEvent(EXAMPLE_PRIZES, { ...SETUP, missions: SETUP.missions.filter((m) => m.kind === 'team') }))
    expect(screen.queryByRole('group', { name: '사이드 미션' })).not.toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '히든 미션 · 개인' })).not.toBeInTheDocument()
    expect(names('히든 미션 · 팀')).toEqual(['2인 480점 이상', '팀 퍼펙트'])
  })
})
