// Task 8 완료 확인: 로그인 없이 남은 캡슐이 보이고, 뽑으면 줄어 있고, 볼린이 카드는 눌러도 이동하지 않는다.
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { HOME_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { FULL_BOX } from '../data/prizes'
import type { AppState, DrawRecord, Participation } from '../domain/types'
import { STORAGE_KEY, createInitialState } from '../storage/store'

const initial = createInitialState(FULL_BOX)

const applied: Participation = {
  id: 'p1',
  eventId: 'basic',
  paidAt: '2026-12-15T01:00:00.000Z',
  appliedAt: '2026-12-15T01:01:00.000Z',
  alleyName: '○○볼링장',
  headcount: 2,
  resultAt: null,
  scenarioId: null,
  ticketsAwarded: 0,
}

const prize: DrawRecord = {
  id: 'd1',
  prizeId: 'ball-towel',
  prizeName: '볼타올',
  grade: 3,
  round: 1,
  drawnAt: '2026-12-15T04:00:00.000Z',
  shipping: 'none',
}

function Address() {
  return <output aria-label="지금 주소">{useLocation().pathname}</output>
}
const address = () => screen.getByLabelText('지금 주소').textContent

/** 저장된 기록이 있는 휴대폰에서 홈을 연다 */
function openHome(saved?: Partial<AppState>) {
  if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...initial, ...saved }))
  render(
    <MemoryRouter>
      <AppRoutes />
      <Address />
    </MemoryRouter>,
  )
}

/** 이벤트 이름으로 카드 찾기 */
const card = (name: string) => screen.getByRole('heading', { level: 3, name }).closest('article')!
const basic = () => card('기본 캡슐 이벤트')
const gradeTags = () =>
  within(within(basic()).getByRole('list', { name: '등급별 남은 수량' }))
    .getAllByRole('listitem')
    .map((li) => li.textContent)
const barWidth = () => basic().querySelector<HTMLElement>('.capsule-bar div')!.style.width

beforeEach(() => localStorage.clear())

describe('홈 (F-01)', () => {
  it('로그인 없이 제목, 이벤트 카드 2개가 순서대로 보인다', () => {
    openHome()
    expect(screen.getByRole('heading', { level: 1, name: HOME_HEADING })).toBeInTheDocument()
    expect(screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)).toEqual([
      '기본 캡슐 이벤트',
      '볼린이 캡슐 이벤트',
    ])
  })

  it('처음에는 1회차, 남은 캡슐 500/500, 등급별로 가득', () => {
    openHome()
    expect(basic()).toHaveTextContent('1~6인 참여')
    expect(basic()).toHaveTextContent('제1회차')
    expect(basic()).toHaveTextContent('남은 캡슐 500/500')
    // 화면에는 "S 20/20"이고, 보이지 않는 "등급"이 붙어 화면 읽기 프로그램은 "S등급 20/20"으로 읽는다
    expect(gradeTags()).toEqual(['S등급 20/20', 'A등급 18/18', 'B등급 154/154', 'C등급 308/308'])
    expect(barWidth()).toBe('100%')
  })

  it('뽑은 뒤에는 줄어든 수량과 회차가 보인다', () => {
    const remaining = { ...FULL_BOX, 'designated-ball': 15, 'snack-voucher': 132 }
    openHome({ box: { round: 2, remaining } })
    expect(basic()).toHaveTextContent('제2회차')
    expect(basic()).toHaveTextContent('남은 캡슐 493/500')
    expect(gradeTags()).toEqual(['S등급 19/20', 'A등급 18/18', 'B등급 154/154', 'C등급 302/308'])
    expect(barWidth()).toBe('98.6%')
  })

  it('상품 수량이 바뀌기 전에 저장된 휴대폰도 새 수량으로 가득 찬 1회차로 열린다', () => {
    const old = { ...FULL_BOX, 'snack-voucher': 100 }
    openHome({ box: { round: 3, remaining: { ...old, 'snack-voucher': 90 } }, filledWith: old })
    expect(basic()).toHaveTextContent('제1회차')
    expect(basic()).toHaveTextContent('남은 캡슐 500/500')
  })

  it('기본 이벤트 카드를 누르면 이벤트 상세로 간다', async () => {
    openHome()
    await userEvent.click(within(basic()).getByRole('link', { name: '기본 캡슐 이벤트 자세히 보기' }))
    expect(address()).toBe('/event/basic')
  })

  it("볼린이 카드는 '오픈 예정'이고 눌러도 이동하지 않는다", async () => {
    openHome()
    const bowlini = card('볼린이 캡슐 이벤트')
    expect(bowlini).toHaveTextContent('개인 참여')
    expect(bowlini).toHaveTextContent('오픈 예정')
    expect(within(bowlini).queryByRole('link')).not.toBeInTheDocument()
    expect(within(bowlini).queryByRole('button')).not.toBeInTheDocument()
    await userEvent.click(within(bowlini).getByRole('heading'))
    await userEvent.click(within(bowlini).getByText('오픈 예정'))
    expect(address()).toBe('/')
  })
})

describe('이어서 하기', () => {
  it('처음 온 사람에게는 보이지 않는다', () => {
    openHome()
    expect(screen.queryByRole('region', { name: /이어서 하기|내 뽑기권|받을 상품/ })).not.toBeInTheDocument()
  })

  it.each<[string, Partial<AppState>, string, string, string, string]>([
    ['뽑기권이 남았으면', { tickets: 1 }, '내 뽑기권', '내 뽑기권1장', '뽑으러 가기', '/draw'],
    [
      '결제만 했으면',
      { participations: [{ ...applied, appliedAt: null }] },
      '이어서 하기',
      '참여권 결제 완료',
      '신청하기',
      '/event/basic/apply',
    ],
    [
      '참여 신청까지 했으면',
      { participations: [applied] },
      '이어서 하기',
      '○○볼링장 · 2명 참여 중',
      '인증하기',
      '/event/basic/play',
    ],
    ['받을 상품이 남았으면', { draws: [prize] }, '받을 상품', '받을 상품1개', '상품 받기', '/my/shipping'],
  ])('%s 남은 단계로 보낸다', async (_when, saved, region, text, link, path) => {
    openHome({ nickname: '회원1', ...saved })
    const resume = screen.getByRole('region', { name: region })
    expect(resume).toHaveTextContent(text)
    // 지금 할 일이 하나면 언제나 진한 카드다
    expect(resume).not.toHaveClass('resume-card--quiet')
    await userEvent.click(within(resume).getByRole('link', { name: link }))
    expect(address()).toBe(path)
  })

  it('할 일이 여러 개면 모두 보이고, 맨 위 하나만 진한 카드다 [확정 2026-12-22]', () => {
    openHome({ nickname: '회원1', tickets: 3, participations: [applied], draws: [prize] })
    const cards = screen.getAllByRole('region', { name: /이어서 하기|내 뽑기권|받을 상품/ })
    expect(cards.map((c) => within(c).getByRole('link').textContent)).toEqual(['뽑으러 가기', '인증하기', '상품 받기'])
    expect(cards.map((c) => c.classList.contains('resume-card--quiet'))).toEqual([false, true, true])
  })

  it('로그아웃하면 할 일을 보이지 않는다', () => {
    openHome({ nickname: null, tickets: 3, participations: [applied], draws: [prize] })
    expect(screen.queryByRole('region', { name: /이어서 하기|내 뽑기권|받을 상품/ })).not.toBeInTheDocument()
  })
})
