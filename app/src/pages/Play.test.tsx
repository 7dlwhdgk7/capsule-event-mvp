// Task 14 완료 확인: "기준 + 미션 2개"를 고르면 "3장 획득"이 나오고 보유 뽑기권이 3장이 된다.
// 뒤로 가기로 다시 골라도 뽑기권이 늘지 않는다. "아쉽게 미달"은 0장.
// 경기 인증 화면 순서 [확정 2026-12-17]: 촬영 → 결과 고르기 → 확인 중 → 판정 결과
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOME_HEADING, LOGIN_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { FULL_BOX } from '../data/prizes'
import { SCENARIOS } from '../data/scenarios'
import type { AppState, Participation } from '../domain/types'
import { ROUTES } from '../routes'
import { STORAGE_KEY, createInitialState } from '../storage/store'
import { CHECKING_MS, DIALOG_WAIT_MS } from './Play'
import { PAYING_MS } from './Pay'

type Entry = string | { pathname: string; state?: unknown }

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

/** 저장된 기록이 있는 휴대폰에서 연다 (새로고침도 같은 방법) */
function open(entries: Entry[], saved?: Partial<AppState>) {
  cleanup()
  if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...createInitialState(FULL_BOX), ...saved }))
  render(
    <MemoryRouter initialEntries={entries} initialIndex={entries.length - 1}>
      <AppRoutes />
      <Address />
      <Back />
      <Link to={ROUTES.home.path}>테스트: 홈으로</Link>
    </MemoryRouter>,
  )
}
const saved = (): AppState => JSON.parse(localStorage.getItem(STORAGE_KEY)!)
const address = () => screen.getByLabelText('지금 주소').textContent
const heading = (name: string) => screen.queryByRole('heading', { level: 1, name })
const main = () => within(screen.getByRole('main'))

const PLAY_HEADING = '경기 인증'
const CHECKING_HEADING = '확인 중이에요'
const shootButton = () => screen.getByRole('button', { name: /^(촬영하기|다시 촬영하기)$/ })
const scenario = (name: string) => screen.getByRole('radio', { name: new RegExp(`^${name.replace(/[+]/g, '\\+')} `) })
const submitButton = () => screen.getByRole('button', { name: '제출하기' })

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
const finished: Participation = {
  ...applied,
  resultAt: '2026-12-17T03:00:00.000Z',
  scenarioId: 'base-plus-2',
  ticketsAwarded: 3,
}

/** 회원1로 로그인·결제·신청을 마친 휴대폰에서 신청 완료 → 경기 인증 화면을 연다 */
function openPlay(rest: Partial<AppState> = {}) {
  open([ROUTES.apply.path, ROUTES.play.path], { nickname: '회원1', participations: [applied], ...rest })
}

let user: ReturnType<typeof userEvent.setup>

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.useFakeTimers({ shouldAdvanceTime: true })
  user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
})
afterEach(() => {
  vi.useRealTimers()
})

/** 점수판을 촬영하고, 결과를 고르고, 제출한다 */
async function shootPickSubmit(name: string) {
  await user.click(shootButton())
  await user.click(scenario(name))
  await user.click(submitButton())
}

/** "확인 중"이 끝날 때까지 기다린다 */
const waitChecking = () => act(() => vi.advanceTimersByTime(CHECKING_MS))

describe('경기 인증 들어가기 (신청까지 마쳐야 한다)', () => {
  it('로그인 안 했으면 로그인 화면으로 가고, 로그인하면 경기 인증으로 돌아온다', async () => {
    open([ROUTES.play.path], { participations: [applied] })
    expect(address()).toBe(ROUTES.login.path)
    expect(heading(LOGIN_HEADING)).toBeInTheDocument()
    await user.type(screen.getByRole('textbox', { name: '닉네임' }), '회원1')
    await user.click(screen.getByRole('checkbox', { name: '모두 동의' }))
    await user.click(screen.getByRole('button', { name: '시작하기' }))
    expect(address()).toBe(ROUTES.play.path)
    expect(heading(PLAY_HEADING)).toBeInTheDocument()
  })

  it('결제 전이면 결제 화면, 결제만 했으면 참여 신청 화면으로 간다', () => {
    open([ROUTES.play.path], { nickname: '회원1' })
    expect(address()).toBe(ROUTES.pay.path)
    open([ROUTES.play.path], { nickname: '회원1', participations: [paid] })
    expect(address()).toBe(ROUTES.apply.path)
  })

  it('결과를 이미 받았으면 판정 결과 화면으로 간다 (다시 고를 수 없음)', () => {
    open([ROUTES.play.path], { nickname: '회원1', participations: [finished], tickets: 3 })
    expect(address()).toBe(ROUTES.result.path)
    expect(heading('뽑기권 3장을 받았어요')).toBeInTheDocument()
  })
})

describe('경기 인증 화면', () => {
  it('무엇을 인증하는지, 촬영 버튼, 결과 보기 6개가 보이고 "제출하기"는 아직 누를 수 없다', () => {
    openPlay()
    expect(heading(PLAY_HEADING)).toBeInTheDocument()
    expect(main().getByText('○○볼링장 · 3명 · 팀 기준 점수 450점')).toBeInTheDocument()
    expect(main().getByText('3게임을 모두 마쳤으면 점수판을 촬영하고 결과를 제출해 주세요.')).toBeInTheDocument()
    expect(shootButton()).toHaveTextContent('촬영하기')
    expect(main().getByText('체험판이라 실제 카메라는 켜지 않아요.')).toBeInTheDocument()

    const group = screen.getByRole('group', { name: '체험판: 이번 경기 결과를 골라 주세요' })
    expect(group).toHaveAccessibleDescription('정식 서비스에서는 이 자리에 점수와 달성한 미션을 적어요.')
    const radios = within(group).getAllByRole('radio')
    expect(radios).toHaveLength(SCENARIOS.length)
    expect(radios.every((r) => !(r as HTMLInputElement).checked)).toBe(true)
    expect(submitButton()).toBeDisabled()
    expect(submitButton()).toHaveAccessibleDescription('점수판을 촬영하고 결과를 고르면 누를 수 있어요.')
  })

  it('두 단계 모두 제목으로 찾아갈 수 있다: "점수판 촬영", "체험판: 이번 경기 결과를 골라 주세요"', () => {
    openPlay()
    const titles = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(titles).toEqual(['점수판 촬영', '체험판: 이번 경기 결과를 골라 주세요'])
  })

  it('보기에는 상황 이름·몇 게임 결과인지·설명만 있고, 받을 장수는 적지 않는다', () => {
    openPlay()
    const group = within(screen.getByRole('group', { name: '체험판: 이번 경기 결과를 골라 주세요' }))
    expect(scenario('기준 + 미션 2개')).toHaveAccessibleName('기준 + 미션 2개 1게임 결과 예: 더블, 거터 없는 게임')
    expect(scenario('3게임 모두 최고')).toHaveAccessibleName(
      '3게임 모두 최고 3게임 결과 세 게임 모두 기준 점수를 채우고 미션도 3개 이상 달성했어요.',
    )
    expect(group.queryByText(/\d+장/)).not.toBeInTheDocument()
  })

  it('"촬영하기"를 누르면 같은 버튼이 "다시 촬영하기"가 되고, 촬영한 시각을 알려 준다', async () => {
    openPlay()
    const button = shootButton()
    await user.click(button)
    expect(button).toHaveTextContent('다시 촬영하기')
    expect(button).toHaveFocus()
    expect(button).toHaveAccessibleDescription(/^(오전|오후) \d{1,2}:\d{2}에 촬영했어요\. 체험판이라 실제 카메라는 켜지 않아요\.$/)
    expect(screen.getByText('점수판을 촬영했어요.')).toHaveAttribute('aria-live', 'polite')
    expect(document.querySelector('.camera-stamp')).toHaveTextContent('촬영 완료')
    expect(submitButton()).toHaveAccessibleDescription('결과를 고르면 누를 수 있어요.')
  })

  it('다시 촬영할 때마다 알림 글과 화면 표시가 바뀐다 (움직임 줄이기에서도 알 수 있게)', async () => {
    openPlay()
    await user.click(shootButton())
    await user.click(shootButton())
    const live = screen.getByText('점수판을 다시 촬영했어요. 2번째예요.')
    expect(live).toHaveAttribute('aria-live', 'polite')
    expect(document.querySelector('.camera-stamp')).toHaveTextContent('2번째 촬영')
    await user.click(shootButton())
    expect(live).toHaveTextContent('점수판을 다시 촬영했어요. 3번째예요.')
    expect(document.querySelector('.camera-stamp')).toHaveTextContent('3번째 촬영')
  })

  it('결과만 고르고 촬영하지 않았으면 촬영하라고 알려 준다', async () => {
    openPlay()
    await user.click(scenario('기준 점수 달성'))
    expect(submitButton()).toBeDisabled()
    expect(submitButton()).toHaveAccessibleDescription('점수판을 촬영하면 누를 수 있어요.')
    await user.click(shootButton())
    expect(submitButton()).toBeEnabled()
    expect(submitButton()).not.toHaveAccessibleDescription()
  })

  it('보기의 글자를 눌러도 고른다', async () => {
    openPlay()
    await user.click(screen.getByText('예: 더블'))
    expect(scenario('기준 + 미션 1개')).toBeChecked()
  })
})

describe('제출 → 확인 중 → 판정 결과', () => {
  it('"기준 + 미션 2개"를 고르고 제출하면 확인 중을 거쳐 "뽑기권 3장"이 되고 보유 뽑기권이 3장이 된다', async () => {
    openPlay()
    await shootPickSubmit('기준 + 미션 2개')
    expect(heading(CHECKING_HEADING)).toHaveFocus()
    // 결과는 제출한 순간 저장된다 (확인 중에 화면을 떠나도 그대로)
    expect(saved().tickets).toBe(3)
    expect(saved().participations[0]).toMatchObject({ scenarioId: 'base-plus-2', ticketsAwarded: 3 })
    expect(saved().participations[0].resultAt).not.toBeNull()

    await waitChecking()
    expect(address()).toBe(ROUTES.result.path)
    expect(heading('뽑기권 3장을 받았어요')).toBeInTheDocument()
    // 화면이 바뀌면 키보드·화면 읽기 위치는 본문 처음으로 (다른 화면과 같음)
    expect(screen.getByRole('main')).toHaveFocus()
    expect(document.querySelector('.ticket-stack--live')).not.toBeNull()
    expect(main().getByText('1게임 결과')).toBeInTheDocument()
    expect(main().getByText('기본 1장 + 미션 2장 = 3장')).toBeInTheDocument()
    expect(main().getByText('3장', { selector: '.result-own' })).toBeInTheDocument()
    expect(main().getByRole('link', { name: '캡슐 뽑으러 가기' })).toHaveAttribute('href', ROUTES.draw.path)
  })

  it('뒤로 가도 경기 인증으로 돌아가지 않고(홈으로), 다시 열어도 뽑기권이 늘지 않는다', async () => {
    openPlay()
    await shootPickSubmit('기준 + 미션 2개')
    await waitChecking()
    expect(address()).toBe(ROUTES.result.path)

    // 경기 인증 화면은 방문 기록에 남지 않는다: 뒤로 가면 신청 화면 자리 → 끝난 참여라 새 결제 화면 대신 홈
    await user.click(screen.getByRole('button', { name: '뒤로 가기' }))
    expect(address()).toBe(ROUTES.home.path)
    expect(heading(HOME_HEADING)).toBeInTheDocument()
    // 주소로 경기 인증을 다시 열어도 판정 결과 화면
    open([ROUTES.play.path])
    expect(address()).toBe(ROUTES.result.path)
    expect(saved().tickets).toBe(3)
    expect(saved().participations).toHaveLength(1)
  })

  it('"아쉽게 미달"은 0장: 결과는 받고 "다시 참여하기"·"홈으로"가 나온다', async () => {
    openPlay()
    await shootPickSubmit('아쉽게 미달')
    expect(saved().tickets).toBe(0)
    expect(saved().participations[0]).toMatchObject({ scenarioId: 'miss', ticketsAwarded: 0 })
    await waitChecking()
    expect(heading('아쉽게 미달이에요')).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveFocus()
    expect(main().getByText('이번 참여로 받은 뽑기권은 0장이에요.')).toBeInTheDocument()
    expect(main().getByText('기준 점수에 못 미쳐 0장')).toBeInTheDocument()
    expect(main().getByRole('link', { name: '다시 참여하기' })).toHaveAttribute('href', ROUTES.pay.path)
    expect(main().getByRole('link', { name: '홈으로' })).toHaveAttribute('href', ROUTES.home.path)
    expect(main().queryByRole('link', { name: '캡슐 뽑으러 가기' })).not.toBeInTheDocument()
  })

  it('"3게임 모두 최고"는 12장: 게임마다 한 줄과 합계', async () => {
    openPlay()
    await shootPickSubmit('3게임 모두 최고')
    await waitChecking()
    expect(heading('뽑기권 12장을 받았어요')).toBeInTheDocument()
    expect(main().getAllByText('기본 1장 + 미션 3장 = 4장')).toHaveLength(3)
    expect(main().getByText('합계')).toBeInTheDocument()
    expect(main().getByText('12장', { selector: 'dd' })).toBeInTheDocument()
    expect(main().getByText('미션을 4개 달성했어도 미션 뽑기권은 한 게임에 최대 3장이에요.')).toBeInTheDocument()
    expect(saved().tickets).toBe(12)
  })

  it('이미 가진 뽑기권에 더한다', async () => {
    openPlay({ tickets: 2 })
    await shootPickSubmit('기준 점수 달성')
    await waitChecking()
    expect(saved().tickets).toBe(3)
    expect(main().getByText('3장', { selector: '.result-own' })).toBeInTheDocument()
  })

  it('한 번에 두 번 눌러도 한 번만 받는다', async () => {
    openPlay()
    await user.click(shootButton())
    await user.click(scenario('기준 + 미션 2개'))
    const form = submitButton().closest('form')!
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(saved().tickets).toBe(3)
    expect(heading(CHECKING_HEADING)).toBeInTheDocument()
  })

  it('키보드 Enter로도 제출한다. 아직 찍지 않았으면 아무 일도 없다', async () => {
    openPlay()
    await user.click(scenario('기준 점수 달성'))
    await user.keyboard('{Enter}')
    expect(heading(PLAY_HEADING)).toBeInTheDocument()
    expect(saved().participations[0].resultAt).toBeNull()
  })

  it('확인 중에 화면을 떠나도 결과는 남고, 다시 열면 판정 결과 (연출 없이)', async () => {
    openPlay()
    await shootPickSubmit('기준 + 미션 1개')
    await user.click(screen.getByRole('link', { name: '테스트: 홈으로' }))
    await waitChecking()
    expect(address()).toBe(ROUTES.home.path)
    expect(heading(HOME_HEADING)).toBeInTheDocument()
    // 홈의 진한 카드: 받은 뽑기권으로 뽑으러 가기
    const card = within(screen.getByRole('region', { name: '내 뽑기권' }))
    expect(card.getByText('2')).toBeInTheDocument()
    expect(card.getByRole('link', { name: '뽑으러 가기' })).toHaveAttribute('href', ROUTES.draw.path)

    open([ROUTES.play.path])
    expect(address()).toBe(ROUTES.result.path)
    expect(heading('뽑기권 2장을 받았어요')).toBeInTheDocument()
    expect(document.querySelector('.ticket-stack--live')).toBeNull()
  })
})

describe('확인 중에 메뉴를 열었을 때', () => {
  it('메뉴(≡)를 열어 두었으면 닫을 때까지 판정 결과로 넘어가지 않는다', async () => {
    openPlay()
    await shootPickSubmit('기준 + 미션 2개')
    await user.click(screen.getByRole('button', { name: '메뉴' }))
    const menu = screen.getByRole('dialog', { name: '메뉴' })
    await waitChecking()
    act(() => vi.advanceTimersByTime(DIALOG_WAIT_MS * 3))
    // 열어 둔 메뉴가 저절로 닫히지 않고, 화면도 그대로
    expect(menu).toHaveAttribute('open')
    expect(address()).toBe(ROUTES.play.path)
    await user.click(within(menu).getByRole('button', { name: '닫기' }))
    act(() => vi.advanceTimersByTime(DIALOG_WAIT_MS))
    expect(address()).toBe(ROUTES.result.path)
    expect(heading('뽑기권 3장을 받았어요')).toBeInTheDocument()
  })
})

describe('같은 휴대폰에서 앱을 두 탭(창)에 열어 둔 경우', () => {
  /** 다른 탭이 이 참여의 결과를 먼저 받아 저장한다 (알림을 보낼지 고름: 잠든 탭은 못 받음) */
  function otherTabFinishes(scenarioId: string, ticketsAwarded: number, notify: boolean) {
    const other: AppState = {
      ...saved(),
      participations: [{ ...applied, resultAt: '2026-12-17T03:00:00.000Z', scenarioId, ticketsAwarded }],
      tickets: ticketsAwarded,
    }
    act(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(other))
      if (notify) window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }))
    })
  }

  it('다른 탭에서 결과를 받으면 이 탭도 바로 판정 결과로 간다', () => {
    openPlay()
    otherTabFinishes('base-plus-2', 3, true)
    expect(address()).toBe(ROUTES.result.path)
    expect(heading('뽑기권 3장을 받았어요')).toBeInTheDocument()
  })

  it('알림을 못 받은 탭에서 제출해도 결과를 두 번 받지 않는다 (먼저 받은 결과가 남음)', async () => {
    openPlay()
    await user.click(shootButton())
    await user.click(scenario('3게임 모두 최고'))
    otherTabFinishes('miss', 0, false)
    await user.click(submitButton())
    expect(saved().tickets).toBe(0)
    expect(saved().participations).toHaveLength(1)
    expect(saved().participations[0]).toMatchObject({ scenarioId: 'miss', ticketsAwarded: 0 })
    await waitChecking()
    expect(heading('아쉽게 미달이에요')).toBeInTheDocument()
  })

  it('늦게 누른 탭이 먼저 받은 뽑기권을 지우지 않는다 (예: 로그아웃)', async () => {
    openPlay()
    otherTabFinishes('base-plus-2', 3, false)
    await user.click(screen.getByRole('button', { name: '메뉴' }))
    await user.click(screen.getByRole('button', { name: '로그아웃' }))
    expect(saved().nickname).toBeNull()
    expect(saved().tickets).toBe(3)
    expect(saved().participations[0]).toMatchObject({ scenarioId: 'base-plus-2', ticketsAwarded: 3 })
  })

  it('잠들었다 다시 보인 탭은 그사이 바뀐 것을 따라간다', () => {
    openPlay()
    otherTabFinishes('base', 1, false)
    expect(address()).toBe(ROUTES.play.path)
    act(() => {
      window.dispatchEvent(new Event('pageshow'))
    })
    expect(address()).toBe(ROUTES.result.path)
    expect(heading('뽑기권 1장을 받았어요')).toBeInTheDocument()
  })
})

describe('판정 결과에서 뒤로 가기', () => {
  it('결제 완료 화면의 "인증하기"로 와서 결과를 받은 뒤 뒤로 가면, 새 결제 화면 대신 홈', async () => {
    open([ROUTES.home.path, ROUTES.eventDetail.path, ROUTES.pay.path], { nickname: '회원1', participations: [applied] })
    expect(heading('결제가 완료됐어요')).toBeInTheDocument()
    await user.click(main().getByRole('link', { name: '인증하기' }))
    expect(address()).toBe(ROUTES.play.path)
    await shootPickSubmit('기준 + 미션 2개')
    await waitChecking()
    expect(address()).toBe(ROUTES.result.path)

    await user.click(screen.getByRole('button', { name: '뒤로 가기' }))
    expect(address()).toBe(ROUTES.home.path)
    expect(heading(HOME_HEADING)).toBeInTheDocument()
  })

  it('결제부터 차례로 와서 결과를 받은 뒤 여러 번 뒤로 가도 결제·신청 화면이 아니라 홈, 그다음 이벤트 상세', async () => {
    open([ROUTES.home.path, ROUTES.eventDetail.path, ROUTES.pay.path], { nickname: '회원1' })
    await user.click(screen.getByRole('checkbox', { name: '[필수] 주문 내용과 안내를 확인했고 결제에 동의해요' }))
    await user.click(screen.getByRole('button', { name: '체험 결제하기' }))
    act(() => vi.advanceTimersByTime(PAYING_MS))
    await user.click(main().getByRole('link', { name: '참여 신청하기' }))
    await user.type(screen.getByRole('textbox', { name: '볼링장 이름' }), '○○볼링장')
    await user.click(screen.getByRole('radio', { name: '3명' }))
    await user.click(screen.getByRole('button', { name: '신청하기' }))
    await user.click(main().getByRole('link', { name: '게임 끝, 인증하기' }))
    await shootPickSubmit('기준 점수 달성')
    await waitChecking()
    expect(heading('뽑기권 1장을 받았어요')).toBeInTheDocument()

    const back = () => user.click(screen.getByRole('button', { name: '뒤로 가기' }))
    await back() // 신청 화면 자리
    expect(address()).toBe(ROUTES.home.path)
    await back() // 결제 화면 자리 (그 자리에서 이 참여의 결제 완료를 보여 줬음)
    expect(address()).toBe(ROUTES.home.path)
    await back()
    expect(address()).toBe(ROUTES.eventDetail.path)
    expect(saved().participations).toHaveLength(1)
  })

  /** 결제 화면(이미 열려 있음)에서 결제 → 신청 → 경기 인증 → 판정 결과까지 */
  async function payApplyPlay() {
    await user.click(screen.getByRole('checkbox', { name: '[필수] 주문 내용과 안내를 확인했고 결제에 동의해요' }))
    await user.click(screen.getByRole('button', { name: '체험 결제하기' }))
    act(() => vi.advanceTimersByTime(PAYING_MS))
    await user.click(main().getByRole('link', { name: '참여 신청하기' }))
    await applyPlay()
  }
  /** 신청 화면(이미 열려 있음)에서 신청 → 경기 인증 → 판정 결과까지 */
  async function applyPlay() {
    await user.type(screen.getByRole('textbox', { name: '볼링장 이름' }), '○○볼링장')
    await user.click(screen.getByRole('radio', { name: '3명' }))
    await user.click(screen.getByRole('button', { name: '신청하기' }))
    await user.click(main().getByRole('link', { name: '게임 끝, 인증하기' }))
    await shootPickSubmit('기준 점수 달성')
    await waitChecking()
    expect(heading('뽑기권 1장을 받았어요')).toBeInTheDocument()
  }
  const back = () => user.click(screen.getByRole('button', { name: '뒤로 가기' }))

  it('주소창에서 결제 화면을 바로 열어 시작했어도, 결과를 받은 뒤 뒤로 가면 홈', async () => {
    open([ROUTES.pay.path], { nickname: '회원1' })
    await payApplyPlay()
    await back() // 신청 화면 자리
    expect(address()).toBe(ROUTES.home.path)
    await back() // 처음 연 결제 화면 자리
    expect(address()).toBe(ROUTES.home.path)
    expect(saved().participations).toHaveLength(1)
  })

  it('"결제 중"에 화면을 떠났다가 홈에서 이어서 해도, 결과를 받은 뒤 뒤로 가서 그 결제 자리에 오면 홈', async () => {
    open([ROUTES.home.path, ROUTES.eventDetail.path, ROUTES.pay.path], { nickname: '회원1' })
    await user.click(screen.getByRole('checkbox', { name: '[필수] 주문 내용과 안내를 확인했고 결제에 동의해요' }))
    await user.click(screen.getByRole('button', { name: '체험 결제하기' }))
    // "결제 중"(1초)이 끝나기 전에 머리글의 앱 이름으로 홈
    await user.click(screen.getByRole('link', { name: '볼링 캡슐 미션' }))
    expect(address()).toBe(ROUTES.home.path)
    await user.click(screen.getByRole('link', { name: '신청하기' }))
    await applyPlay()
    await back() // 신청 화면 자리
    await back() // 홈 자리
    await back() // 결제 화면 자리
    expect(address()).toBe(ROUTES.home.path)
    expect(heading('참여권 결제')).not.toBeInTheDocument()
  })

  it('결과를 받고 로그아웃한 뒤 뒤로 가도 로그인·결제 화면이 아니라 홈', async () => {
    open([ROUTES.home.path, ROUTES.eventDetail.path, ROUTES.pay.path], { nickname: '회원1' })
    await payApplyPlay()
    await user.click(screen.getByRole('button', { name: '메뉴' }))
    await user.click(screen.getByRole('button', { name: '로그아웃' }))
    expect(address()).toBe(ROUTES.home.path)
    await back() // 신청 화면 자리
    expect(address()).toBe(ROUTES.home.path)
    await back() // 결제 화면 자리
    expect(address()).toBe(ROUTES.home.path)
    expect(heading(LOGIN_HEADING)).not.toBeInTheDocument()
  })

  it('"다시 참여하기"로 온 결제 화면은 그대로 결제 화면이다', async () => {
    openPlay()
    await shootPickSubmit('아쉽게 미달')
    await waitChecking()
    await user.click(main().getByRole('link', { name: '다시 참여하기' }))
    expect(address()).toBe(ROUTES.pay.path)
    expect(heading('참여권 결제')).toBeInTheDocument()
  })
})

describe('두 탭 중 잠들었던 탭이 다른 참여로 바뀐 경우', () => {
  /** 다른 탭이 저장한 상태를, 잠들었다 다시 보인 이 탭이 따라간다 */
  function wakeWith(participations: Participation[], tickets: number) {
    act(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved(), participations, tickets }))
      window.dispatchEvent(new Event('pageshow'))
    })
  }
  const second: Participation = { ...applied, id: 'p2', alleyName: '△△볼링장', headcount: 2 }

  it('경기 인증: 지난 참여에서 촬영·고른 것이 새 참여에 남지 않는다', async () => {
    openPlay()
    await user.click(shootButton())
    await user.click(scenario('3게임 모두 최고'))
    wakeWith([finished, second], 3)
    expect(heading(PLAY_HEADING)).toBeInTheDocument()
    expect(main().getByText('△△볼링장 · 2명 · 팀 기준 점수 300점')).toBeInTheDocument()
    expect(shootButton()).toHaveTextContent(/^촬영하기$/)
    expect(screen.getAllByRole('radio').every((r) => !(r as HTMLInputElement).checked)).toBe(true)
    expect(submitButton()).toBeDisabled()
  })

  it('참여 신청: 지난 참여의 신청 완료를 보던 탭이 새 참여의 신청 화면을 처음 모습으로 보여 주고 신청할 수 있다', async () => {
    open([ROUTES.pay.path, ROUTES.apply.path], { nickname: '회원1', participations: [paid] })
    await user.type(screen.getByRole('textbox', { name: '볼링장 이름' }), '○○볼링장')
    await user.click(screen.getByRole('radio', { name: '3명' }))
    await user.click(screen.getByRole('button', { name: '신청하기' }))
    expect(heading('참여 신청을 마쳤어요')).toBeInTheDocument()

    wakeWith([finished, { ...paid, id: 'p2' }], 3)
    expect(heading('참여 신청')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: '볼링장 이름' })).toHaveValue('')
    await user.type(screen.getByRole('textbox', { name: '볼링장 이름' }), '△△볼링장')
    await user.click(screen.getByRole('radio', { name: '2명' }))
    await user.click(screen.getByRole('button', { name: '신청하기' }))
    expect(saved().participations[1]).toMatchObject({ id: 'p2', alleyName: '△△볼링장', headcount: 2 })
    expect(saved().participations[1].appliedAt).not.toBeNull()
  })
})
