// Task 12 완료 확인: "체험 결제하기"를 누르면 결제 완료 화면이 나오고 실제 결제창은 뜨지 않는다.
// 로그인 안 한 상태로 결제 주소에 들어가면 로그인 화면으로 간다.
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOME_HEADING, LOGIN_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { BASIC_EVENT } from '../data/events'
import { FULL_BOX } from '../data/prizes'
import type { AppState, Participation } from '../domain/types'
import { ROUTES } from '../routes'
import { STORAGE_KEY, createInitialState } from '../storage/store'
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
    </MemoryRouter>,
  )
}
const saved = (): AppState => JSON.parse(localStorage.getItem(STORAGE_KEY)!)
const address = () => screen.getByLabelText('지금 주소').textContent
const heading = (name: string) => screen.queryByRole('heading', { level: 1, name })
const main = () => within(screen.getByRole('main'))

const DONE_HEADING = '결제가 완료됐어요'
const agree = () => screen.getByRole('checkbox', { name: '[필수] 주문 내용과 안내를 확인했고 결제에 동의해요' })
const payButton = () => screen.getByRole('button', { name: /체험 결제하기|결제 중/ })

/** 회원1로 로그인한 휴대폰에서 상세 → 결제 화면을 연다 */
function openPay(rest: Partial<AppState> = {}) {
  open([ROUTES.eventDetail.path, ROUTES.pay.path], { nickname: '회원1', ...rest })
}

/** "결제 중" 표시가 끝날 때까지 기다린다 */
const finishPaying = () => act(() => new Promise<void>((done) => setTimeout(done, PAYING_MS + 50)))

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

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})
afterEach(() => vi.restoreAllMocks())

describe('참여권 결제 (Task 12 완료 확인)', () => {
  it('로그인 안 한 상태로 결제 주소에 들어가면 로그인 화면으로 가고, 로그인하면 결제 화면으로 돌아온다', async () => {
    open([ROUTES.pay.path])
    expect(address()).toBe(ROUTES.login.path)
    expect(heading(LOGIN_HEADING)).toBeInTheDocument()

    await userEvent.type(screen.getByRole('textbox', { name: '닉네임' }), '회원1')
    await userEvent.click(screen.getByRole('checkbox', { name: '모두 동의' }))
    await userEvent.click(screen.getByRole('button', { name: '시작하기' }))
    expect(address()).toBe(ROUTES.pay.path)
    expect(heading(ROUTES.pay.title)).toBeInTheDocument()
  })

  it('동의하고 "체험 결제하기" → 결제 중 → 결제 완료 화면. 실제 결제창은 뜨지 않는다', async () => {
    const popup = vi.spyOn(window, 'open')
    openPay()
    await userEvent.click(agree())
    await userEvent.click(payButton())

    // 결제 중: 다시 눌러도 처리되지 않고, 화면 읽기 프로그램에도 알린다.
    // 버튼을 아예 끄지(disabled) 않아서 키보드·화면 읽기 위치가 버튼에 남는다
    expect(payButton()).toHaveTextContent('결제 중…')
    expect(payButton()).toHaveAttribute('aria-disabled', 'true')
    expect(payButton()).toHaveAttribute('aria-busy', 'true')
    expect(payButton()).not.toBeDisabled()
    expect(payButton()).toHaveFocus()
    expect(screen.getByText('결제 중이에요.')).toBeInTheDocument()
    // 결제 기록은 누른 순간 저장된다
    expect(saved().participations).toHaveLength(1)

    await finishPaying()
    expect(heading(DONE_HEADING)).toBeInTheDocument()
    expect(heading(DONE_HEADING)).toHaveFocus()
    expect(main().getByRole('link', { name: '참여 신청하기' })).toHaveAttribute('href', ROUTES.apply.path)
    expect(address()).toBe(ROUTES.pay.path)
    expect(popup).not.toHaveBeenCalled()
  })

  it('결제하면 참여 1건이 결제 완료 상태로 저장된다 (볼링장·인원은 신청에서 적음)', async () => {
    openPay()
    await userEvent.click(agree())
    await userEvent.click(payButton())
    const [p] = saved().participations
    expect(p).toMatchObject({
      eventId: BASIC_EVENT.id,
      appliedAt: null,
      alleyName: '',
      headcount: 0,
      resultAt: null,
      scenarioId: null,
      ticketsAwarded: 0,
    })
    expect(Number.isNaN(Date.parse(p.paidAt!))).toBe(false)
    expect(saved().tickets).toBe(0)
    await finishPaying()
  })

  it('결제 중에 다른 곳으로 옮겨 갔으면 완료 후에도 그 자리를 빼앗지 않는다', async () => {
    openPay()
    await userEvent.click(agree())
    await userEvent.click(payButton())
    const terms = within(screen.getByRole('contentinfo')).getByRole('link', { name: '이용약관' })
    act(() => terms.focus())
    await finishPaying()
    expect(heading(DONE_HEADING)).toBeInTheDocument()
    expect(terms).toHaveFocus()
  })

  it('"참여 신청하기"를 누르면 참여 신청 화면으로 간다', async () => {
    openPay()
    await userEvent.click(agree())
    await userEvent.click(payButton())
    await finishPaying()
    await userEvent.click(main().getByRole('link', { name: '참여 신청하기' }))
    expect(address()).toBe(ROUTES.apply.path)
  })
})

describe('결제 화면 내용 (사용자가 정한 것 2026-12-17)', () => {
  it('주문 내용: 이벤트 이름, 참여권 1장, 정가 5,000원에 줄을 긋고 체험판 0원', () => {
    openPay()
    const order = within(screen.getByRole('region', { name: '주문 내용' }))
    expect(order.getByText(BASIC_EVENT.name)).toBeInTheDocument()
    expect(order.getByText('참여권 1장')).toBeInTheDocument()
    // 줄 그은 정가: 화면 읽기 프로그램은 "정가 5,000원"으로 읽는다
    const was = order.getByText('5,000원', { exact: false, selector: 'del' })
    expect(was).toHaveTextContent(/^정가 5,000원$/)
    expect(order.getByText('체험판 0원')).toBeInTheDocument()
    expect(order.getByText('참여권은 1인 1장이에요. 함께 치는 팀원도 각자 결제해요.')).toBeInTheDocument()
  })

  it('결제 수단 고르기와 카드 정보 칸이 없다 — 버튼 하나', () => {
    openPay()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(screen.queryAllByRole('textbox')).toHaveLength(0)
    expect(screen.queryAllByRole('spinbutton')).toHaveLength(0)
    expect(main().getAllByRole('checkbox')).toHaveLength(1)
    expect(main().getAllByRole('button')).toHaveLength(1)
  })

  it('결제 전 확인: 기준 미달이면 뽑기권 없음, 리셋 가능성, 체험판이라 실제 결제 없음', () => {
    openPay()
    const items = within(screen.getByRole('region', { name: '결제 전 확인' }))
      .getAllByRole('listitem')
      .map((li) => li.textContent)
    expect(items).toEqual([
      '팀 합계가 기준 점수에 못 미친 게임은 미션을 달성해도 뽑기권이 없어요.',
      'S등급 상품이 모두 나오면 캡슐통이 다시 채워져 상품과 확률이 바뀔 수 있어요.',
      '체험판이라 실제로 결제되지 않고, 뽑은 상품도 실제로 드리지 않아요.',
    ])
  })

  it('[필수] 동의 전에는 누를 수 없고, 왜 못 누르는지 버튼에 이어서 읽힌다', async () => {
    openPay()
    expect(payButton()).toBeDisabled()
    expect(payButton()).toHaveAccessibleDescription('결제 전 확인에 동의하면 누를 수 있어요.')

    await userEvent.click(agree())
    expect(payButton()).toBeEnabled()
    expect(payButton()).not.toHaveAttribute('aria-describedby')
    expect(screen.queryByText('결제 전 확인에 동의하면 누를 수 있어요.')).not.toBeInTheDocument()

    await userEvent.click(agree()) // 체크를 다시 풀면 다시 막힌다
    expect(payButton()).toBeDisabled()
    await userEvent.click(payButton())
    expect(saved().participations ?? []).toHaveLength(0)
  })

  it('글자 "[필수] …"를 눌러도 체크된다', async () => {
    openPay()
    await userEvent.click(screen.getByText('주문 내용과 안내를 확인했고 결제에 동의해요', { exact: false }))
    expect(agree()).toBeChecked()
  })
})

describe('두 번 처리되지 않음', () => {
  it('화면이 바뀌기 전에 두 번 눌러도 참여는 1건', async () => {
    openPay()
    await userEvent.click(agree())
    const button = payButton()
    act(() => {
      button.click()
      button.click()
    })
    expect(saved().participations).toHaveLength(1)
    await finishPaying()
    expect(saved().participations).toHaveLength(1)
  })

  it('결제 중에 다시 누르거나 Enter를 눌러도 그대로', async () => {
    openPay()
    await userEvent.click(agree())
    await userEvent.dblClick(payButton())
    await userEvent.click(payButton())
    await userEvent.keyboard('{Enter}')
    expect(saved().participations).toHaveLength(1)
    await finishPaying()
    expect(saved().participations).toHaveLength(1)
    expect(heading(DONE_HEADING)).toBeInTheDocument()
  })

  it('결제 후 새로고침하면 결제 화면이 아니라 완료 화면 (다시 결제할 수 없음)', async () => {
    openPay()
    await userEvent.click(agree())
    await userEvent.click(payButton())
    await finishPaying()

    openPay(saved()) // 저장된 기록으로 다시 연다
    expect(heading(DONE_HEADING)).toBeInTheDocument()
    expect(heading(DONE_HEADING)).not.toHaveFocus() // 다시 열었을 때는 위치를 옮기지 않는다
    expect(screen.queryByRole('button', { name: '체험 결제하기' })).not.toBeInTheDocument()
    expect(saved().participations).toHaveLength(1)
  })

  it('결제 중에 화면을 떠나도 결제는 1건 저장되고, 홈에 "참여권 결제 완료 · 신청하기"가 나온다', async () => {
    openPay()
    await userEvent.click(agree())
    await userEvent.click(payButton())
    await userEvent.click(screen.getByRole('link', { name: '볼링 캡슐 미션' }))
    expect(heading(HOME_HEADING)).toBeInTheDocument()
    await finishPaying() // 떠난 화면의 시계가 멈춰 있어도 문제없다
    const resume = within(screen.getByRole('region', { name: '이어서 하기' }))
    expect(resume.getByText('참여권 결제 완료')).toBeInTheDocument()
    expect(resume.getByRole('link', { name: '신청하기' })).toHaveAttribute('href', ROUTES.apply.path)
    expect(saved().participations).toHaveLength(1)
  })

  it('완료 화면에서 뒤로 가면 이벤트 상세 (결제가 다시 되지 않음)', async () => {
    openPay()
    await userEvent.click(agree())
    await userEvent.click(payButton())
    await finishPaying()
    await userEvent.click(screen.getByRole('button', { name: '뒤로 가기' }))
    expect(address()).toBe(ROUTES.eventDetail.path)
    expect(saved().participations).toHaveLength(1)
  })
})

describe('이미 결제한 참여가 있을 때', () => {
  it('결제만 했으면 완료 화면과 "참여 신청하기"', () => {
    openPay({ participations: [paid] })
    expect(heading(DONE_HEADING)).toBeInTheDocument()
    expect(main().getByRole('link', { name: '참여 신청하기' })).toHaveAttribute('href', ROUTES.apply.path)
  })

  it('신청까지 했으면 완료 화면과 "인증하기"', () => {
    openPay({ participations: [{ ...paid, appliedAt: '2026-12-17T01:05:00.000Z', alleyName: '○○볼링장', headcount: 3 }] })
    expect(heading(DONE_HEADING)).toBeInTheDocument()
    expect(screen.getByText('참여 신청까지 마쳤어요.')).toBeInTheDocument()
    expect(main().getByRole('link', { name: '인증하기' })).toHaveAttribute('href', ROUTES.play.path)
  })

  it('판정 결과까지 받은 참여만 있으면 새 참여권을 결제할 수 있다 (다시 참여하기)', async () => {
    const finished = { ...paid, appliedAt: paid.paidAt, alleyName: '○○볼링장', headcount: 3, resultAt: paid.paidAt, scenarioId: 'miss' }
    openPay({ participations: [finished], tickets: 2 })
    expect(heading(ROUTES.pay.title)).toBeInTheDocument()
    await userEvent.click(agree())
    await userEvent.click(payButton())
    await finishPaying()
    expect(heading(DONE_HEADING)).toBeInTheDocument()
    expect(saved().participations).toHaveLength(2)
    expect(saved().participations[0]).toEqual(finished)
    expect(saved().tickets).toBe(2)
  })
})

describe('같은 휴대폰에서 앱을 두 탭(창)에 열어 둔 경우', () => {
  /** 다른 탭이 저장한 상태를 이 탭이 따라간다 (잠들었다 다시 보이는 경우) */
  function wakeWith(next: Partial<AppState>) {
    act(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved(), ...next }))
      window.dispatchEvent(new Event('pageshow'))
    })
  }

  it('결제 완료를 보던 탭은, 다른 탭에서 그 참여의 결과까지 받으면 홈으로 간다 (새 결제 화면을 열지 않음)', async () => {
    openPay()
    await userEvent.click(agree())
    await userEvent.click(payButton())
    await finishPaying()
    expect(heading(DONE_HEADING)).toBeInTheDocument()

    const mine = saved().participations[0]
    wakeWith({
      participations: [
        {
          ...mine,
          appliedAt: '2026-12-17T01:05:00.000Z',
          alleyName: '○○볼링장',
          headcount: 3,
          resultAt: '2026-12-17T03:00:00.000Z',
          scenarioId: 'base',
          ticketsAwarded: 1,
        },
      ],
      tickets: 1,
    })
    expect(address()).toBe(ROUTES.home.path)
    expect(heading(HOME_HEADING)).toBeInTheDocument()
  })

  it('다른 탭에서 "처음부터 다시 체험"하고 다시 로그인했으면, 결제 화면이 처음 모습으로 다시 보이고 결제할 수 있다', async () => {
    openPay()
    await userEvent.click(agree())
    await userEvent.click(payButton())
    await finishPaying()
    expect(heading(DONE_HEADING)).toBeInTheDocument()

    wakeWith({ ...createInitialState(FULL_BOX), nickname: '회원1' })
    expect(heading(ROUTES.pay.title)).toBeInTheDocument()
    // 지난 결제의 동의 체크·누른 기록이 남지 않는다
    expect(agree()).not.toBeChecked()
    await userEvent.click(agree())
    await userEvent.click(payButton())
    expect(saved().participations).toHaveLength(1)
    await finishPaying()
    expect(heading(DONE_HEADING)).toBeInTheDocument()
  })
})
