// Task 13 완료 확인: 인원 3을 고르면 "팀 기준 450점"이 보이고, 신청 후 홈에 "이어서 하기"가 나타난다.
// 새로고침해도 신청 상태가 남는다. 결제 완료 전에는 신청 화면에 들어갈 수 없다.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link, MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import { HOME_HEADING, LOGIN_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { FULL_BOX } from '../data/prizes'
import type { AppState, Participation } from '../domain/types'
import { ROUTES } from '../routes'
import { STORAGE_KEY, createInitialState } from '../storage/store'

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
      {/* 앱 안에서 홈으로 가기 (헤더 서비스 이름과 같은 이동) */}
      <Link to={ROUTES.home.path}>테스트: 홈으로</Link>
    </MemoryRouter>,
  )
}
const saved = (): AppState => JSON.parse(localStorage.getItem(STORAGE_KEY)!)
const address = () => screen.getByLabelText('지금 주소').textContent
const heading = (name: string) => screen.queryByRole('heading', { level: 1, name })
const main = () => within(screen.getByRole('main'))

const DONE_HEADING = '참여 신청을 마쳤어요'
const nameBox = () => screen.getByRole('textbox', { name: '볼링장 이름' })
const count = (n: number) => screen.getByRole('radio', { name: `${n}명` })
const applyButton = () => screen.getByRole('button', { name: '신청하기' })
const targetBox = () => screen.getByText(/팀 기준 점수가 나와요|1인당 150점/).closest('.target-box') as HTMLElement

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

/** 회원1로 로그인하고 결제까지 마친 휴대폰에서 결제 완료 → 신청 화면을 연다 */
function openApply(rest: Partial<AppState> = {}) {
  open([ROUTES.pay.path, ROUTES.apply.path], { nickname: '회원1', participations: [paid], ...rest })
}

/** 볼링장 이름과 인원을 넣고 신청한다 */
async function fillAndApply(alley = '○○볼링장', n = 3) {
  await userEvent.type(nameBox(), alley)
  await userEvent.click(count(n))
  await userEvent.click(applyButton())
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('참여 신청 들어가기 (결제 완료 전에는 들어갈 수 없다)', () => {
  it('로그인 안 했으면 로그인 화면으로 가고, 로그인하면 신청 화면으로 돌아온다', async () => {
    open([ROUTES.apply.path], { participations: [paid] })
    expect(address()).toBe(ROUTES.login.path)
    expect(heading(LOGIN_HEADING)).toBeInTheDocument()

    await userEvent.type(screen.getByRole('textbox', { name: '닉네임' }), '회원1')
    await userEvent.click(screen.getByRole('checkbox', { name: '모두 동의' }))
    await userEvent.click(screen.getByRole('button', { name: '시작하기' }))
    expect(address()).toBe(ROUTES.apply.path)
    expect(heading(ROUTES.apply.title)).toBeInTheDocument()
  })

  it('결제하지 않았으면 결제 화면으로 간다 (뒤로 가기에 신청 화면이 남지 않음)', async () => {
    open([ROUTES.eventDetail.path, ROUTES.apply.path], { nickname: '회원1' })
    expect(address()).toBe(ROUTES.pay.path)
    expect(heading(ROUTES.pay.title)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '뒤로 가기' }))
    expect(address()).toBe(ROUTES.eventDetail.path)
  })

  it('로그인 전·결제 전이면 로그인 → 결제 화면 순서로 간다', async () => {
    open([ROUTES.apply.path])
    await userEvent.type(screen.getByRole('textbox', { name: '닉네임' }), '회원1')
    await userEvent.click(screen.getByRole('checkbox', { name: '모두 동의' }))
    await userEvent.click(screen.getByRole('button', { name: '시작하기' }))
    expect(address()).toBe(ROUTES.pay.path)
  })

  it('지난 참여가 판정 결과까지 끝났으면 홈으로 간다 (판정 결과에서 뒤로 가면 이 자리로 옴 — 새 결제 화면을 열지 않음)', () => {
    openApply({ participations: [{ ...applied, resultAt: '2026-12-17T03:00:00.000Z', scenarioId: 'base', ticketsAwarded: 1 }] })
    expect(address()).toBe(ROUTES.home.path)
  })
})

describe('참여 신청 (Task 13 완료 확인)', () => {
  it('처음 화면: 볼링장 이름 칸, 인원 1~6명 버튼(아무것도 안 골라짐), 아직 누를 수 없는 "신청하기"', () => {
    openApply()
    expect(heading('참여 신청')).toBeInTheDocument()
    expect(nameBox()).toHaveValue('')
    expect(nameBox()).toHaveAccessibleDescription('원하는 볼링장 어디든 괜찮아요. 20자까지')
    const group = screen.getByRole('group', { name: '참가 인원 (나 포함)' })
    const radios = within(group).getAllByRole('radio')
    expect(radios.map((r) => r.getAttribute('value'))).toEqual(['1', '2', '3', '4', '5', '6'])
    expect(radios.every((r) => !(r as HTMLInputElement).checked)).toBe(true)
    expect(within(targetBox()).getByText('인원을 고르면 팀 기준 점수가 나와요.')).toBeInTheDocument()
    expect(applyButton()).toBeDisabled()
    expect(applyButton()).toHaveAccessibleDescription('볼링장 이름을 적고 인원을 고르면 누를 수 있어요.')
  })

  it('인원 3을 고르면 "팀 기준 점수 450점"이 보인다 (1인당 150점 × 3명). 6명이면 900점, 1명이면 150점', async () => {
    openApply()
    await userEvent.click(count(3))
    expect(count(3)).toBeChecked()
    expect(targetBox()).toHaveTextContent('팀 기준 점수450점1인당 150점 × 3명 · 체험판 예시')
    expect(targetBox()).toHaveAttribute('aria-live', 'polite')
    // 바뀐 숫자만이 아니라 "팀 기준 점수 600점 …" 전체를 다시 읽게
    expect(targetBox()).toHaveAttribute('aria-atomic', 'true')
    await userEvent.click(count(6))
    expect(targetBox()).toHaveTextContent('900점')
    expect(count(3)).not.toBeChecked()
    await userEvent.click(count(1))
    expect(targetBox()).toHaveTextContent('150점')
  })

  it('인원 네모의 글자를 눌러도 고른다', async () => {
    openApply()
    await userEvent.click(screen.getByText('4명'))
    expect(count(4)).toBeChecked()
  })

  it('못 누르는 까닭은 지금 빠진 것만 알려 준다', async () => {
    openApply()
    await userEvent.click(count(2))
    expect(applyButton()).toHaveAccessibleDescription('볼링장 이름을 적으면 누를 수 있어요.')
    cleanup()
    openApply()
    await userEvent.type(nameBox(), '○○볼링장')
    expect(applyButton()).toHaveAccessibleDescription('참가 인원을 고르면 누를 수 있어요.')
    await userEvent.click(count(2))
    expect(applyButton()).toBeEnabled()
    expect(applyButton()).not.toHaveAccessibleDescription()
  })

  it('빈칸만 적으면 이름이 없는 것으로 본다', async () => {
    openApply()
    await userEvent.type(nameBox(), '   ')
    await userEvent.click(count(3))
    expect(applyButton()).toBeDisabled()
    expect(applyButton()).toHaveAccessibleDescription('볼링장 이름을 적으면 누를 수 있어요.')
  })

  it('20자까지 적을 수 있고, 넘으면 칸 아래에 바로 고칠 방법이 나온다', async () => {
    openApply()
    await userEvent.click(count(3))
    await userEvent.type(nameBox(), '가'.repeat(20))
    expect(applyButton()).toBeEnabled()
    expect(nameBox()).toHaveAttribute('aria-invalid', 'false')

    await userEvent.type(nameBox(), '나')
    expect(nameBox()).toHaveAttribute('aria-invalid', 'true')
    expect(nameBox()).toHaveAccessibleDescription('20자까지 쓸 수 있어요. 지금 21자예요.')
    expect(applyButton()).toBeDisabled()
    expect(applyButton()).toHaveAccessibleDescription('볼링장 이름 칸 아래 안내대로 고치면 누를 수 있어요.')
  })

  it('이름이 너무 길고 인원도 안 골랐으면 두 가지를 함께 알려 준다 (위에서 아래로 채우는 순서)', async () => {
    openApply()
    await userEvent.type(nameBox(), '가'.repeat(21))
    expect(applyButton()).toHaveAccessibleDescription('볼링장 이름 칸 아래 안내대로 고치고 인원을 고르면 누를 수 있어요.')
    await userEvent.type(nameBox(), '{Backspace}')
    expect(applyButton()).toHaveAccessibleDescription('참가 인원을 고르면 누를 수 있어요.')
  })

  it('보이지 않는 글자(한글 채움 글자)만 넣으면 이름이 없는 것으로 본다', async () => {
    openApply()
    await userEvent.type(nameBox(), '\u3164\u3164')
    await userEvent.click(count(3))
    expect(applyButton()).toBeDisabled()
    expect(applyButton()).toHaveAccessibleDescription('볼링장 이름을 적으면 누를 수 있어요.')
  })

  it('신청하면 완료 화면: 체크 표시, 신청 내용(볼링장·인원·팀 기준 점수), 할 일 한 줄, "게임 끝, 인증하기"', async () => {
    openApply()
    await fillAndApply('  ○○   볼링장 ', 3)

    expect(heading(DONE_HEADING)).toHaveFocus()
    expect(address()).toBe(ROUTES.apply.path)
    const summary = within(screen.getByRole('region', { name: '신청 내용' }))
    expect(summary.getByText('볼링장').nextElementSibling).toHaveTextContent('○○ 볼링장')
    expect(summary.getByText('인원').nextElementSibling).toHaveTextContent('3명')
    expect(summary.getByText('팀 기준 점수').nextElementSibling).toHaveTextContent('450점')
    expect(main().getByText('이제 볼링을 치러 가세요. 3게임을 마치면 인증해요.')).toBeInTheDocument()
    expect(main().getByRole('link', { name: '게임 끝, 인증하기' })).toHaveAttribute('href', ROUTES.play.path)
    // 신청 내용은 고치지 않는다 [확정 2026-12-17]
    expect(main().queryByRole('textbox')).not.toBeInTheDocument()
    expect(main().queryByRole('button', { name: /고치기|수정/ })).not.toBeInTheDocument()
  })

  it('신청하면 결제한 참여 1건에 볼링장 이름·인원·신청 시각이 저장된다', async () => {
    openApply()
    await fillAndApply()
    const { participations, tickets } = saved()
    expect(participations).toHaveLength(1)
    expect(participations[0]).toEqual({ ...paid, alleyName: '○○볼링장', headcount: 3, appliedAt: expect.any(String) })
    expect(Number.isNaN(Date.parse(participations[0].appliedAt!))).toBe(false)
    expect(tickets).toBe(0)
  })

  it('키보드 "완료"(Enter)로도 신청한다. 인원을 안 골랐으면 아무 일도 없다', async () => {
    openApply()
    await userEvent.type(nameBox(), '○○볼링장{Enter}')
    expect(saved().participations[0].appliedAt).toBeNull()
    expect(heading('참여 신청')).toBeInTheDocument()
    await userEvent.click(count(2))
    await userEvent.type(nameBox(), '{Enter}')
    expect(heading(DONE_HEADING)).toBeInTheDocument()
    expect(saved().participations[0].headcount).toBe(2)
  })

  it('한 번에 두 번 눌러도 한 번만 신청된다', async () => {
    openApply()
    await userEvent.type(nameBox(), '○○볼링장')
    await userEvent.click(count(3))
    const form = applyButton().closest('form')!
    act(() => {
      fireEvent.submit(form)
      fireEvent.submit(form)
    })
    expect(saved().participations).toHaveLength(1)
    expect(saved().participations[0].alleyName).toBe('○○볼링장')
    expect(heading(DONE_HEADING)).toBeInTheDocument()
  })

  it('새로고침해도 신청 상태가 남는다 (완료 화면, 제목으로 위치를 옮기지 않음)', async () => {
    openApply()
    await fillAndApply()
    const before = saved()
    open([ROUTES.apply.path])
    expect(heading(DONE_HEADING)).toBeInTheDocument()
    expect(heading(DONE_HEADING)).not.toHaveFocus()
    expect(saved()).toEqual(before)
  })

  it('신청 후 홈에 "이어서 하기 · ○○볼링장 · 3명 참여 중"과 "인증하기"가 나온다', async () => {
    openApply()
    await fillAndApply()
    await userEvent.click(screen.getByRole('link', { name: '테스트: 홈으로' }))
    expect(heading(HOME_HEADING)).toBeInTheDocument()
    const resume = within(screen.getByRole('region', { name: '이어서 하기' }))
    expect(resume.getByText('○○볼링장 · 3명 참여 중')).toBeInTheDocument()
    expect(resume.getByRole('link', { name: '인증하기' })).toHaveAttribute('href', ROUTES.play.path)
  })

  it('"게임 끝, 인증하기"를 누르면 경기 인증 화면으로 간다', async () => {
    openApply()
    await fillAndApply()
    await userEvent.click(main().getByRole('link', { name: '게임 끝, 인증하기' }))
    expect(address()).toBe(ROUTES.play.path)
  })

  it('신청 후 결제 화면을 다시 열면 "참여 신청까지 마쳤어요"와 "인증하기"', async () => {
    openApply()
    await fillAndApply()
    open([ROUTES.pay.path])
    expect(main().getByText('참여 신청까지 마쳤어요.')).toBeInTheDocument()
    expect(main().getByRole('link', { name: '인증하기' })).toHaveAttribute('href', ROUTES.play.path)
  })

  it('이미 신청한 기록이 있으면 신청 화면 대신 완료 화면 (다른 이름으로 다시 신청할 수 없음)', () => {
    openApply({ participations: [applied] })
    expect(heading(DONE_HEADING)).toBeInTheDocument()
    expect(screen.queryByRole('textbox', { name: '볼링장 이름' })).not.toBeInTheDocument()
  })
})
