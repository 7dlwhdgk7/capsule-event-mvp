// Task 22 완료 확인: 어느 단계에서 어느 화면을 열어도 이상한 화면이 나오지 않고, 새로고침해도 그대로이며,
// 닉네임을 바꿔 로그인하면 그 사람의 기록만 보인다.
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { AppRoutes } from './App'
import { FULL_BOX } from './data/prizes'
import type { AppState, DrawRecord, Participation } from './domain/types'
import { ROUTES } from './routes'
import type { RouteKey } from './routes'
import { STORAGE_KEY, createInitialState } from './storage/store'

function Address() {
  return <output aria-label="지금 주소">{useLocation().pathname}</output>
}
const address = () => screen.getByLabelText('지금 주소').textContent
const heading = () => screen.getByRole('heading', { level: 1 }).textContent

/** 저장된 기록 그대로 그 주소를 새로 연다 (새로고침도 같다) */
function openAt(path: string) {
  cleanup()
  render(
    <MemoryRouter initialEntries={[path]}>
      <AppRoutes />
      <Address />
    </MemoryRouter>,
  )
}
const save = (state: Partial<AppState>) =>
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...createInitialState(FULL_BOX), ...state }))
const saved = (): AppState => JSON.parse(localStorage.getItem(STORAGE_KEY)!)

const paid: Participation = {
  id: 'p1',
  eventId: 'basic',
  paidAt: '2026-12-22T01:00:00.000Z',
  appliedAt: null,
  alleyName: '',
  headcount: 0,
  resultAt: null,
  scenarioId: null,
  ticketsAwarded: 0,
}
const applied: Participation = { ...paid, appliedAt: '2026-12-22T01:01:00.000Z', alleyName: '○○볼링장', headcount: 3 }
const won: Participation = {
  ...applied,
  resultAt: '2026-12-22T03:00:00.000Z',
  scenarioId: 'base-plus-2',
  ticketsAwarded: 3,
}
const missed: Participation = { ...won, scenarioId: 'miss', ticketsAwarded: 0 }
const prize: DrawRecord = {
  id: 'd1',
  prizeId: 'ball-towel',
  prizeName: '볼타올',
  grade: 3,
  round: 1,
  drawnAt: '2026-12-22T03:01:00.000Z',
  shipping: 'none',
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

/** 로그인한 사람만 여는 화면들 */
const MEMBER_ROUTES = ['pay', 'apply', 'play', 'result', 'draw', 'my', 'shipping'] as const satisfies RouteKey[]
type Lands = Partial<Record<(typeof MEMBER_ROUTES)[number], RouteKey>>

/** 단계마다: 저장된 기록과, 다른 화면으로 보내는 주소 (적지 않은 화면은 그대로 열린다) */
const STAGES: [string, Partial<AppState>, Lands][] = [
  ['로그인만 함', {}, { apply: 'pay', play: 'pay', result: 'pay' }],
  ['결제까지', { participations: [paid] }, { play: 'apply', result: 'apply' }],
  ['신청까지', { participations: [applied] }, { result: 'play' }],
  ['뽑기권을 받음', { participations: [won], tickets: 3 }, { apply: 'home', play: 'result' }],
  ['미달', { participations: [missed] }, { apply: 'home', play: 'result' }],
  ['다 뽑음', { participations: [won], draws: [prize] }, { apply: 'home', play: 'result' }],
  ['뽑기권을 남기고 다시 결제', { participations: [won, { ...paid, id: 'p2' }], tickets: 3 }, { play: 'apply', result: 'apply' }],
]
const VISITS = STAGES.flatMap(([stage, state, lands]) =>
  MEMBER_ROUTES.map((key) => ({ stage, state, key, land: (lands as Lands)[key] ?? key })),
)

describe('화면 접근 조건', () => {
  it.each(MEMBER_ROUTES)('로그인 전에 %s 화면을 열면 로그인을 거쳐 온다', async (key) => {
    openAt(ROUTES[key].path)
    expect(address()).toBe(ROUTES.login.path)
    await userEvent.type(screen.getByRole('textbox', { name: '닉네임' }), '회원1')
    await userEvent.click(screen.getByRole('checkbox', { name: '모두 동의' }))
    await userEvent.click(screen.getByRole('button', { name: '시작하기' }))
    // 처음 온 사람은 참여 전이라, 신청·인증·결과는 결제부터
    expect(address()).toBe(ROUTES[['apply', 'play', 'result'].includes(key) ? 'pay' : key].path)
  })

  it.each(VISITS)('$stage → $key 주소를 열면 $land 화면이고, 새로고침해도 같다', ({ state, key, land }) => {
    save({ nickname: '회원1', ...state })
    openAt(ROUTES[key].path)
    expect(address()).toBe(ROUTES[land].path)
    const [title, before] = [heading(), saved()]
    openAt(address()!)
    expect([address(), heading()]).toEqual([ROUTES[land].path, title])
    // 열어 보기만 했으므로 기록은 그대로다
    expect(saved()).toEqual(before)
  })

  it('뽑기권이 없으면 뽑기 화면에서 알리고 이벤트로 보낸다', () => {
    save({ nickname: '회원1' })
    openAt(ROUTES.draw.path)
    expect(screen.getByRole('main')).toHaveTextContent('뽑기권이 없어요')
    expect(screen.getByRole('link', { name: '이벤트 참여하기' })).toHaveAttribute('href', ROUTES.eventDetail.path)
  })
})

describe('닉네임마다 따로 보관 [확정 2026-12-22]', () => {
  async function logInAs(nickname: string) {
    await userEvent.click(screen.getByRole('link', { name: '로그인' }))
    await userEvent.type(screen.getByRole('textbox', { name: '닉네임' }), nickname)
    await userEvent.click(screen.getByRole('checkbox', { name: '모두 동의' }))
    await userEvent.click(screen.getByRole('button', { name: '시작하기' }))
  }
  async function logOut() {
    await userEvent.click(screen.getByRole('button', { name: '메뉴' }))
    await userEvent.click(screen.getByRole('button', { name: '로그아웃' }))
  }
  const todos = () => screen.queryAllByRole('region', { name: /이어서 하기|내 뽑기권|받을 상품/ }).map((c) => c.textContent)

  it('다른 닉네임으로 로그인하면 앞사람 것이 보이지 않고, 앞사람이 다시 로그인하면 그대로 나온다', async () => {
    const box = { round: 1, remaining: { ...FULL_BOX, 'ball-towel': FULL_BOX['ball-towel'] - 1 } }
    save({ nickname: '회원1', participations: [won], tickets: 2, draws: [prize], box })
    openAt(ROUTES.home.path)
    const mine = todos()
    expect(mine).toEqual(['내 뽑기권2장뽑으러 가기', '받을 상품1개상품 받기'])

    await logOut()
    expect(todos()).toEqual([])
    await logInAs('회원2')
    expect(address()).toBe(ROUTES.home.path)
    expect(todos()).toEqual([])
    // 캡슐통은 한 휴대폰에서 함께 쓴다
    expect(screen.getByRole('main')).toHaveTextContent('499/500')
    // 새로고침해도 회원2 그대로다
    openAt(ROUTES.my.path)
    expect(heading()).toContain('회원2님')
    expect(screen.getByRole('main')).not.toHaveTextContent('볼타올')

    openAt(ROUTES.home.path)
    await logOut()
    await logInAs('회원1')
    expect(todos()).toEqual(mine)
  })

  it.each([
    ['결제만 했으면 참여 신청', paid, 'apply'],
    ['신청까지 했으면 경기 인증', applied, 'play'],
  ] as const)('로그아웃했다가 "참여하기"로 돌아오면 결제 완료 화면을 거치지 않는다: %s', async (_when, open, key) => {
    save({ nickname: null, leftBy: '회원1', participations: [open] })
    openAt(ROUTES.eventDetail.path)
    await userEvent.click(screen.getByRole('link', { name: '참여하기' }))
    await userEvent.type(screen.getByRole('textbox', { name: '닉네임' }), '회원1')
    await userEvent.click(screen.getByRole('checkbox', { name: '모두 동의' }))
    await userEvent.click(screen.getByRole('button', { name: '시작하기' }))
    expect(address()).toBe(ROUTES[key].path)
  })

  it('이 기기에 기록이 있을 때만, 쓰던 닉네임을 넣으면 이어진다고 알린다', () => {
    const hint = '이 기기에서 쓰던 닉네임을 넣으면 그 기록이 이어져요.'
    openAt(ROUTES.login.path)
    expect(screen.queryByText(hint)).not.toBeInTheDocument()
    save({ nickname: null, leftBy: '회원1', participations: [won], tickets: 2 })
    openAt(ROUTES.login.path)
    expect(screen.getByText(hint)).toBeInTheDocument()
    // 마지막 사람은 기록이 없어도, 그 전에 쓴 사람의 기록이 있으면 알린다
    save({ nickname: null, leftBy: '회원2', others: [{ nickname: '회원1', participations: [won], tickets: 2, draws: [] }] })
    openAt(ROUTES.login.path)
    expect(screen.getByText(hint)).toBeInTheDocument()
  })

  it('다른 닉네임의 기록이 있으면 "처음부터 다시 체험"이 함께 지운다고 알리고, 모두 지운다', async () => {
    const others = [{ nickname: '회원2', participations: [won], tickets: 1, draws: [prize] }]
    const note = '다른 닉네임으로 체험한 기록도 함께 지워져요.'
    const openReset = async () => {
      await userEvent.click(screen.getByRole('button', { name: '메뉴' }))
      await userEvent.click(screen.getByRole('button', { name: '처음부터 다시 체험' }))
      return within(screen.getByRole('dialog'))
    }
    save({ nickname: '회원1' })
    openAt(ROUTES.home.path)
    expect((await openReset()).queryByText(note)).not.toBeInTheDocument()

    // 로그아웃하면 화면에 보이지 않는 앞사람 기록이 있다
    save({ nickname: null, leftBy: '회원1', participations: [won], tickets: 2 })
    openAt(ROUTES.home.path)
    expect((await openReset()).getByText('로그아웃한 닉네임의 기록도 함께 지워져요.')).toBeInTheDocument()

    save({ nickname: '회원1', others })
    openAt(ROUTES.home.path)
    const sheet = await openReset()
    expect(sheet.getByText(note)).toBeInTheDocument()
    await userEvent.click(sheet.getByRole('button', { name: '모두 지우고 다시 체험' }))
    expect(saved()).toEqual(createInitialState(FULL_BOX))
  })
})
