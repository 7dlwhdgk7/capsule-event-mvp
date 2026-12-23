// Task 20 완료 확인: 3번 뽑은 뒤 마이페이지에 상품 3개가 등급 순서로 보이고 아직 받지 않은 것으로 나온다. 상품이 없으면 빈 상태 문구가 보인다.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOME_HEADING, LOGIN_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { FULL_BOX } from '../data/prizes'
import type { AppState, DrawRecord, Participation } from '../domain/types'
import { ROUTES } from '../routes'
import { STORAGE_KEY, createInitialState } from '../storage/store'
import { RECENT_COUNT } from './MyPage'

function Address() {
  return <output aria-label="지금 주소">{useLocation().pathname}</output>
}

/** 브라우저의 뒤로 가기 */
function Back() {
  const navigate = useNavigate()
  return (
    <button type="button" onClick={() => void navigate(-1)}>
      뒤로 가기
    </button>
  )
}

/** 회원1로 로그인한 휴대폰에서 홈을 거쳐 마이페이지를 연다 */
function open(rest: Partial<AppState> = {}) {
  cleanup()
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...createInitialState(FULL_BOX), nickname: '회원1', ...rest } satisfies AppState),
  )
  render(
    <MemoryRouter initialEntries={[ROUTES.home.path, ROUTES.my.path]} initialIndex={1}>
      <AppRoutes />
      <Address />
      <Back />
    </MemoryRouter>,
  )
}
const saved = (): AppState => JSON.parse(localStorage.getItem(STORAGE_KEY)!)
const address = () => screen.getByLabelText('지금 주소').textContent
const heading = (name: string) => screen.queryByRole('heading', { level: 1, name })
const main = () => within(screen.getByRole('main'))
const tab = (name: string) => screen.getByRole('tab', { name })
const panel = () => screen.getByRole('tabpanel')
const rows = () => within(panel()).getAllByRole('listitem')
const texts = () => rows().map((row) => [...row.children].map((el) => el.textContent))

/** 휴대폰의 시간대와 상관없이 같은 날짜로 보이게, 현지 시각으로 만든다 */
const at = (day: number, hour: number, minute = 0) => new Date(2026, 11, day, hour, minute).toISOString()

const draw = (id: string, grade: DrawRecord['grade'], prizeName: string, rest: Partial<DrawRecord> = {}): DrawRecord => ({
  id,
  prizeId: id,
  prizeName,
  grade,
  round: 1,
  drawnAt: at(22, 14, 4),
  shipping: 'none',
  ...rest,
})
// 스낵 이용권은 현장에서, 나머지는 택배로 받는다
const THREE = [
  draw('d1', 4, '스낵 이용권', { prizeId: 'snack-voucher' }),
  draw('d2', 1, '지정볼', { prizeId: 'designated-ball' }),
  draw('d3', 3, '볼타올', { prizeId: 'ball-towel' }),
]

const joined = (id: string, day: number, rest: Partial<Participation> = {}): Participation => ({
  id,
  eventId: 'basic',
  paidAt: at(day, 10),
  appliedAt: at(day, 10, 5),
  alleyName: '○○볼링장',
  headcount: 3,
  resultAt: at(day, 12),
  scenarioId: 'base-plus-2',
  ticketsAwarded: 3,
  ...rest,
})
const playing = (id: string, day: number, rest: Partial<Participation> = {}) =>
  joined(id, day, { resultAt: null, scenarioId: null, ticketsAwarded: 0, ...rest })

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

describe('마이페이지 (F-15, Task 20)', () => {
  it('로그인 전에 열면 로그인을 거쳐 마이페이지로 온다', async () => {
    open({ nickname: null, draws: THREE })
    expect(heading(LOGIN_HEADING)).toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox', { name: '닉네임' }), '회원1')
    await userEvent.click(screen.getByRole('checkbox', { name: '모두 동의' }))
    await userEvent.click(screen.getByRole('button', { name: '시작하기' }))
    expect(heading('회원1님 마이페이지')).toBeInTheDocument()
    expect(rows()).toHaveLength(3)
  })

  it('로그인하지 않고 뒤로 가면 다시 로그인 화면에 갇히지 않고 홈으로 간다', async () => {
    open({ nickname: null })
    expect(heading(LOGIN_HEADING)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '뒤로 가기' }))
    expect(heading(HOME_HEADING)).toBeInTheDocument()
  })

  it('뽑기권이 있으면 장수와 "뽑으러 가기"가 맨 위에 있다', () => {
    open({ tickets: 3 })
    const card = main().getByRole('region', { name: '내 뽑기권' })
    expect(card).toHaveTextContent('내 뽑기권3장')
    expect(card.compareDocumentPosition(screen.getByRole('tablist')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(within(card).getByRole('link', { name: '뽑으러 가기' })).toHaveAttribute('href', ROUTES.draw.path)
  })

  it('참여하는 중이면 이어서 할 단계로 가는 버튼이 있고, 뽑기권이 0장인 것도 보인다', () => {
    open({ participations: [playing('p1', 22)] })
    const card = main().getByRole('region', { name: '이어서 하기' })
    expect(within(card).getByRole('link', { name: '인증하기' })).toHaveAttribute('href', ROUTES.play.path)
    expect(main().getByRole('region', { name: '내 뽑기권' })).toHaveTextContent('내 뽑기권 0장')
    // 이미 참여 중이라 또 참여하라고 하지 않는다
    expect(main().queryByRole('link', { name: '이벤트 참여하기' })).not.toBeInTheDocument()
  })

  it('뽑기권을 남긴 채 다시 참여했으면 "뽑으러 가기"와 이어서 할 버튼이 함께 있다', () => {
    open({ tickets: 2, participations: [joined('p1', 20), playing('p2', 22, { appliedAt: null })] })
    const cards = main().getAllByRole('region').slice(0, 2)
    expect(cards.map((card) => within(card).getByRole('link').textContent)).toEqual(['뽑으러 가기', '신청하기'])
    expect(cards[0]).toHaveTextContent('내 뽑기권2장')
    // 지금 할 일 하나만 진한 카드다
    expect(cards.map((card) => card.classList.contains('resume-card--quiet'))).toEqual([false, true])
    expect(within(cards[1]).getByRole('link')).toHaveAttribute('href', ROUTES.apply.path)
  })

  it('뽑기권도 이어서 할 일도 없으면 0장이라고 알리고 이벤트 상세로 보낸다', () => {
    open({ participations: [joined('p1', 22)] })
    const card = main().getByRole('region', { name: '내 뽑기권' })
    expect(card).toHaveTextContent('내 뽑기권 0장')
    expect(within(card).getByRole('link', { name: '이벤트 참여하기' })).toHaveAttribute('href', ROUTES.eventDetail.path)
  })
})

describe('두 칸으로 나눠 보기 [확정 2026-12-22]', () => {
  it('처음에는 내 상품함이 보이고, 누르면 참여 내역으로 바뀐다', async () => {
    open({ draws: THREE, participations: [joined('p1', 22)] })
    expect(tab('내 상품함')).toHaveAttribute('aria-selected', 'true')
    expect(panel()).toHaveAccessibleName('내 상품함')
    expect(panel()).toHaveTextContent('지정볼')
    await userEvent.click(tab('참여 내역'))
    expect(tab('참여 내역')).toHaveAttribute('aria-selected', 'true')
    expect(tab('내 상품함')).toHaveAttribute('aria-selected', 'false')
    expect(panel()).toHaveAccessibleName('참여 내역')
    expect(panel()).not.toHaveTextContent('지정볼')
    expect(tab('참여 내역')).toHaveAttribute('aria-controls', panel().id)
  })

  it('키보드는 고른 칸에서 멈추고, 화살표·Home·End 키로 옮긴다', async () => {
    const user = userEvent.setup()
    open()
    act(() => tab('내 상품함').focus())
    await user.keyboard('{ArrowRight}')
    expect(tab('참여 내역')).toHaveFocus()
    expect(tab('참여 내역')).toHaveAttribute('aria-selected', 'true')
    // 끝에서 한 번 더 가면 처음으로 돌아온다
    await user.keyboard('{ArrowRight}')
    expect(tab('내 상품함')).toHaveFocus()
    await user.keyboard('{ArrowLeft}')
    expect(tab('참여 내역')).toHaveFocus()
    await user.keyboard('{Home}')
    expect(tab('내 상품함')).toHaveFocus()
    await user.keyboard('{End}')
    expect(tab('참여 내역')).toHaveFocus()
    // Tab 키는 다른 칸이 아니라 내용으로 간다
    await user.tab()
    expect(panel()).toHaveFocus()
    await user.tab({ shift: true })
    expect(tab('참여 내역')).toHaveFocus()
    // Alt+← 는 브라우저의 뒤로 가기라 가로채지 않는다
    expect(fireEvent.keyDown(tab('참여 내역'), { key: 'ArrowLeft', altKey: true })).toBe(true)
    expect(tab('참여 내역')).toHaveAttribute('aria-selected', 'true')
  })
})

describe('내 상품함', () => {
  it('뽑은 상품이 높은 등급부터 보이고, 이름·회차·뽑은 시각·받은 상태가 함께 나온다', () => {
    open({ draws: THREE })
    expect(texts()).toEqual([
      ['지정볼', '신청 전', '제1회차 · 12월 22일 오후 2:04'],
      ['볼타올', '신청 전', '제1회차 · 12월 22일 오후 2:04'],
      ['스낵 이용권', '현장 지급 전', '제1회차 · 12월 22일 오후 2:04'],
    ])
    expect(within(panel()).getAllByRole('heading').map((h) => h.textContent)).toEqual([
      '당첨 상품 3개',
      'S등급 1개',
      'B등급 1개',
      'C등급 1개',
    ])
  })

  it('같은 등급은 최근에 뽑은 것이 먼저다', () => {
    open({
      draws: [
        draw('d1', 3, '볼타올', { prizeId: 'ball-towel', drawnAt: at(20, 9) }),
        draw('d2', 3, '볼크리너', { prizeId: 'ball-cleaner', round: 2 }),
      ],
    })
    expect(texts()).toEqual([
      ['볼크리너', '신청 전', '제2회차 · 12월 22일 오후 2:04'],
      ['볼타올', '신청 전', '제1회차 · 12월 20일 오전 9:00'],
    ])
  })

  it('받는 방법별 남은 개수와 "상품 받기"가 목록보다 먼저 나온다', async () => {
    open({ draws: [...THREE, draw('d4', 2, 'P사 티셔츠', { shipping: 'requested' })] })
    expect(panel()).toHaveTextContent('택배로 받을 상품 2개 · 현장에서 받을 상품 1개')
    const link = within(panel()).getByRole('link', { name: '상품 받기' })
    expect(link.compareDocumentPosition(rows()[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(texts()[1]).toEqual(['P사 티셔츠', '신청 완료(체험)', '제1회차 · 12월 22일 오후 2:04'])
    await userEvent.click(link)
    expect(address()).toBe(ROUTES.shipping.path)
  })

  it('한 가지 방법만 남았으면 그 개수만 알린다', () => {
    open({ draws: [THREE[0]] })
    expect(within(panel()).getByText('현장에서 받을 상품 1개')).toBeInTheDocument()
    expect(within(panel()).getByText('체험판이라 실제로 드리지는 않아요.')).toBeInTheDocument()
    open({ draws: [THREE[1]] })
    expect(within(panel()).getByText('택배로 받을 상품 1개')).toBeInTheDocument()
  })

  it('모두 신청했거나 받았으면 버튼이 없고 다 끝났다고 알린다', () => {
    open({ draws: [{ ...THREE[0], shipping: 'handed' }, { ...THREE[1], shipping: 'requested' }] })
    expect(texts().map((row) => row[1])).toEqual(['신청 완료(체험)', '지급 완료(체험)'])
    expect(panel()).toHaveTextContent('모두 신청했거나 받았어요.')
    expect(within(panel()).queryByRole('link')).not.toBeInTheDocument()
  })

  it('뽑은 상품이 없으면 빈 상태를 알린다', () => {
    open({ tickets: 2 })
    expect(within(panel()).getByRole('heading', { name: '아직 당첨 상품이 없어요' })).toBeInTheDocument()
    expect(within(panel()).queryByRole('listitem')).not.toBeInTheDocument()
    expect(within(panel()).queryByRole('link')).not.toBeInTheDocument()
  })
})

describe('참여 내역', () => {
  const openHistory = async (participations: Participation[]) => {
    open({ participations })
    await userEvent.click(tab('참여 내역'))
  }

  it('최근 것부터 볼링장·인원·달성 상황·받은 뽑기권이 나오고, 진행 중인 참여는 맨 위에 "참여 중"이다', async () => {
    await openHistory([
      joined('p1', 18, { headcount: 1, scenarioId: 'miss', ticketsAwarded: 0 }),
      joined('p2', 20),
      playing('p3', 22, { alleyName: '△△볼링장', headcount: 6 }),
    ])
    expect(texts()).toEqual([
      ['△△볼링장\u00a0· 6명', '참여 중', '12월 22일'],
      ['○○볼링장\u00a0· 3명', '뽑기권 3장 받음', '12월 20일 · 기준 + 미션 2개'],
      ['○○볼링장\u00a0· 1명', '뽑기권 0장 받음', '12월 18일 · 아쉽게 미달'],
    ])
    expect(screen.queryByRole('button', { name: /더 보기/ })).not.toBeInTheDocument()
  })

  it('결제만 하고 아직 신청하지 않았으면 볼링장 대신 "참여권 결제 완료"', async () => {
    await openHistory([playing('p1', 22, { appliedAt: null, alleyName: '', headcount: 0 })])
    expect(texts()).toEqual([['참여권 결제 완료', '참여 중', '12월 22일']])
  })

  it('최근 3번만 보이고, "더 보기"를 누르면 모두 펼쳐지고 다시 접을 수 있다', async () => {
    const days = [15, 16, 17, 18, 19]
    await openHistory(days.map((day) => joined(`p${day}`, day)))
    const shownDays = () => texts().map((t) => t[2]!.split(' · ')[0])
    expect(shownDays()).toEqual(['12월 19일', '12월 18일', '12월 17일'])
    expect(rows()).toHaveLength(RECENT_COUNT)
    const more = screen.getByRole('button', { name: '더 보기 (2)' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(more)
    expect(shownDays()).toEqual(['12월 19일', '12월 18일', '12월 17일', '12월 16일', '12월 15일'])
    // 누른 버튼이 사라지지 않고 "접기"가 되어 키보드 위치를 잃지 않는다
    const fold = screen.getByRole('button', { name: '접기' })
    expect(fold).toHaveFocus()
    expect(fold).toHaveAttribute('aria-expanded', 'true')
    await userEvent.click(fold)
    expect(rows()).toHaveLength(RECENT_COUNT)
  })

  it('"접기"를 두 번 눌러 그 자리로 올라온 "로그아웃"에 닿아도 로그아웃되지 않는다', async () => {
    await openHistory([15, 16, 17, 18].map((day) => joined(`p${day}`, day)))
    const more = screen.getByRole('button', { name: '더 보기 (1)' })
    await userEvent.click(more)
    const place = vi.spyOn(more, 'getBoundingClientRect').mockReturnValue(new DOMRect(20, 640, 335, 48))
    const press = (el: Element) => fireEvent.click(el, { detail: 1, clientX: 120, clientY: 664 })
    press(more)
    expect(more).toHaveTextContent('더 보기 (1)')
    // 한 줄이 접혀 버튼이 70px쯤 위로 올라갔다
    place.mockReturnValue(new DOMRect(20, 570, 335, 48))
    press(main().getByRole('button', { name: '로그아웃' }))
    expect(saved().nickname).toBe('회원1')
    expect(address()).toBe(ROUTES.my.path)
  })

  it('참여한 적이 없으면 빈 상태를 알린다', async () => {
    await openHistory([])
    expect(within(panel()).getByRole('heading', { name: '아직 참여한 이벤트가 없어요' })).toBeInTheDocument()
  })
})

describe('로그아웃과 처음부터 다시 체험', () => {
  const resetButton = () => main().getByRole('button', { name: '처음부터 다시 체험' })
  const confirm = () => screen.getByRole('dialog', { name: '처음부터 다시 체험할까요?' })
  const eraseButton = () => within(confirm()).getByRole('button', { name: '모두 지우고 다시 체험' })

  it('로그아웃하면 로그인 화면이 아니라 홈으로 가고, 기록은 남는다', async () => {
    open({ draws: THREE, tickets: 2 })
    await userEvent.click(main().getByRole('button', { name: '로그아웃' }))
    expect(heading(HOME_HEADING)).toBeInTheDocument()
    expect(saved()).toMatchObject({ nickname: null, tickets: 2, draws: THREE })
  })

  it('확인 창에서 지우면 기록이 모두 지워지고 홈으로 간다', async () => {
    open({ draws: THREE, tickets: 2 })
    await userEvent.click(resetButton())
    expect(saved().draws).toEqual(THREE)
    // 손가락을 떼었다가 다시 누를 만큼 지난 뒤
    await act(() => new Promise<void>((done) => setTimeout(done, 450)))
    fireEvent.click(eraseButton(), { detail: 1, clientX: 180, clientY: 700 })
    expect(saved()).toEqual(createInitialState(FULL_BOX))
    expect(heading(HOME_HEADING)).toBeInTheDocument()
  })

  it.each([
    ['PC', 2],
    ['휴대폰', 1],
  ])('여는 버튼을 빠르게 두 번 눌러 지우기 버튼에 닿아도 지워지지 않는다 (%s 방식: detail %i)', (_device, detail) => {
    open({ draws: THREE })
    fireEvent.click(resetButton(), { detail: 1, clientX: 180, clientY: 700 })
    fireEvent.click(eraseButton(), { detail, clientX: 180, clientY: 700 })
    expect(saved().draws).toEqual(THREE)
    expect(confirm()).toBeInTheDocument()
  })

  it('쉬지 않고 여러 번 이어서 눌러도 지워지지 않는다', async () => {
    open({ draws: THREE })
    fireEvent.click(resetButton(), { detail: 1, clientX: 180, clientY: 700 })
    // 처음 누른 때부터 0.4초가 넘게 지나도, 사이에 버튼 옆의 빈 곳에 닿았어도, 이어서 누르는 중이면 세지 않는다
    const gap = eraseButton().parentElement!
    for (const el of [eraseButton(), gap, gap, gap, eraseButton()]) {
      await act(() => new Promise<void>((done) => setTimeout(done, 150)))
      fireEvent.click(el, { detail: 1, clientX: 180, clientY: 700 })
    }
    expect(saved().draws).toEqual(THREE)
  })

  it('"닫기"를 두 번 눌러 뒤에 있던 "로그아웃"에 닿아도 로그아웃되지 않는다', async () => {
    open({ draws: THREE })
    await userEvent.click(resetButton())
    const press = (el: Element) => fireEvent.click(el, { detail: 1, clientX: 120, clientY: 740 })
    press(within(confirm()).getByRole('button', { name: '닫기' }))
    press(main().getByRole('button', { name: '로그아웃' }))
    expect(saved().nickname).toBe('회원1')
  })

  it('확인 창은 목록 틀 밖에 있어, 메뉴에서 연 창과 글 간격이 같다', async () => {
    open()
    await userEvent.click(resetButton())
    expect(confirm().closest('.page-stack')).toBeNull()
  })

  it('"닫기"를 누르면 그대로이고, 키보드 위치가 누른 버튼으로 돌아온다', async () => {
    open({ draws: THREE })
    await userEvent.click(resetButton())
    await userEvent.click(within(confirm()).getByRole('button', { name: '닫기' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(resetButton()).toHaveFocus()
    expect(saved().draws).toEqual(THREE)
  })
})
