// Task 23 완료 확인: 처음 온 사람이 홈에서 상품 받기까지 10단계를 끊기지 않고 끝까지 간다.
// 저장된 기록을 넣어 주지 않고, 화면에 보이는 버튼만 눌러서 간다. 화면마다 새로고침해도 똑같이 끝난다.
import { StrictMode } from 'react'
import { act, cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HOME_HEADING, LOGIN_HEADING } from '../tests/fixtures/home'
import App from './App'
import { FULL_BOX, PRIZES, findPrize, gradeLabel } from './data/prizes'
import { countAll } from './domain/capsule'
import type { AppState } from './domain/types'
import { ROUTES } from './routes'
import { STORAGE_KEY, createInitialState } from './storage/store'

/** 주소까지 실제와 같은 앱을 연다. 같은 탭에서 다시 열면 새로고침이다 */
function openApp() {
  cleanup()
  render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}
const address = () => window.location.hash.slice(1) || '/'
const heading = () => screen.getByRole('heading', { level: 1 }).textContent!.replace(/\s+/g, ' ')
const main = () => within(screen.getByRole('main'))
const saved = (): AppState => JSON.parse(localStorage.getItem(STORAGE_KEY)!)

let user: ReturnType<typeof userEvent.setup>
/** 다음에 뽑을 상품. 무엇이 나올지만 정해 두고, 그 밖의 무작위(캡슐 색, 폭죽)는 그대로 둔다 */
let nextPrize: string | null = null
const realRandom = Math.random

/** 이 상품의 캡슐이 나오는 무작위 값: 통에 차례로 놓인 캡슐 중 이 상품이 있는 칸 */
function chanceOf(prizeId: string): number {
  const { remaining } = saved().box
  const before = countAll(PRIZES.slice(0, PRIZES.findIndex((p) => p.id === prizeId)), remaining)
  return (before + realRandom() * remaining[prizeId]) / countAll(PRIZES, remaining)
}

/** 코드로 바깥에 보내는 길(fetch, sendBeacon, XMLHttpRequest, 새 창)을 지켜본다: 체험판은 아무것도 보내지 않는다 */
const outside = { fetch: vi.fn(), beacon: vi.fn(), popup: vi.fn(), xhr: vi.fn() }

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  window.location.hash = ''
  nextPrize = null
  vi.spyOn(Math, 'random').mockImplementation(() => (nextPrize === null ? realRandom() : chanceOf(nextPrize)))
  vi.stubGlobal('fetch', outside.fetch)
  vi.stubGlobal('open', outside.popup)
  Object.defineProperty(navigator, 'sendBeacon', { configurable: true, value: outside.beacon })
  vi.spyOn(XMLHttpRequest.prototype, 'send').mockImplementation(outside.xhr)
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
  user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  for (const watch of Object.values(outside)) watch.mockReset()
})

/** 기다리게 하는 화면(결제 중, 확인 중, 뽑기 연출)이 끝날 때까지 시계를 조금씩 돌린다 */
function until(what: string, seen: () => unknown) {
  for (let t = 0; t < 10_000; t += 50) {
    if (seen()) return
    act(() => vi.advanceTimersByTime(50))
  }
  throw new Error(`10초를 기다려도 나오지 않았다: ${what}`)
}
/** 지금 누를 수 있는 버튼 (막 바뀐 뒤에는 잠깐 눌리지 않는다) */
const ready = (name: string) => {
  const found = main().queryByRole('button', { name })
  return found?.matches(':not(:disabled, [aria-disabled="true"])') && found
}
/** 뽑기권을 다 쓴 뒤의 마무리 */
const summary = () => main().queryByRole('region', { name: '모두 뽑았어요!' })
const press = (name: string | RegExp) => user.click(main().getByRole('button', { name }))
const follow = (name: string | RegExp) => user.click(main().getByRole('link', { name }))

/** 뽑기권 1장: 돌리고, 캡슐이 멈추면 열고, 상품이 나올 때까지 본다 */
async function drawOne(prizeId: string) {
  nextPrize = prizeId
  await press(/^(돌리기|한 번 더 돌리기)$/)
  nextPrize = null
  until('멈춘 캡슐', () => ready('캡슐 열기'))
  await press('캡슐 열기')
  const { name, grade } = findPrize(prizeId)!
  if (grade === 1) until('대박!', () => document.querySelector('.jackpot')?.textContent?.includes('대박!'))
  until(`상품 ${name}`, () => main().getByRole('status').textContent?.includes(name))
  expect(main().getByRole('status')).toHaveTextContent(gradeLabel(grade))
}

/** 처음부터 다시 체험 */
async function restart() {
  await user.click(screen.getByRole('button', { name: '메뉴' }))
  await user.click(screen.getByRole('button', { name: '처음부터 다시 체험' }))
  await user.click(screen.getByRole('button', { name: '모두 지우고 다시 체험' }))
}

/**
 * 1~8단계: 홈 → 이벤트 상세 → 로그인 → 결제 → 신청(3명) → 인증 → "기준 + 미션 2개" → 뽑기권 3장 → 뽑기 화면.
 * here: 화면에 닿을 때마다 부른다 (새로고침하며 가는 사람은 여기서 새로고침한다)
 */
async function goToDraw(here: (path: string, title: string) => void) {
  here(ROUTES.home.path, HOME_HEADING)
  await follow('기본 캡슐 이벤트 자세히 보기')

  here(ROUTES.eventDetail.path, '기본 캡슐 이벤트')
  await follow('참여하기')

  here(ROUTES.login.path, LOGIN_HEADING)
  await user.type(main().getByRole('textbox', { name: '닉네임' }), '회원1')
  await user.click(main().getByRole('checkbox', { name: '모두 동의' }))
  await press('시작하기')

  here(ROUTES.pay.path, '참여권 결제')
  await user.click(main().getByRole('checkbox', { name: /결제에 동의해요$/ }))
  await press('체험 결제하기')
  until('결제 완료', () => heading() === '결제가 완료됐어요')
  here(ROUTES.pay.path, '결제가 완료됐어요')
  await follow('참여 신청하기')

  here(ROUTES.apply.path, '참여 신청')
  await user.type(main().getByRole('textbox', { name: '볼링장 이름' }), '○○볼링장')
  await user.click(main().getByRole('radio', { name: '3명' }))
  expect(main().getByText('450점')).toBeInTheDocument()
  await press('신청하기')
  here(ROUTES.apply.path, '참여 신청을 마쳤어요')
  await follow('게임 끝, 인증하기')

  here(ROUTES.play.path, '경기 인증')
  await press('촬영하기')
  await user.click(main().getByRole('radio', { name: /^기준 \+ 미션 2개 / }))
  await press('제출하기')
  until('판정 결과', () => address() === ROUTES.result.path)
  until('쌓인 뽑기권 3장', () => document.querySelector('.result-count')?.textContent === '3')
  here(ROUTES.result.path, '뽑기권 3장을 받았어요뽑기권 3장을 받았어요')
  await follow('캡슐 뽑으러 가기')

  here(ROUTES.draw.path, '캡슐 뽑기')
}

/** 뽑기 화면 위쪽 두 칸: 내 뽑기권, 남은 캡슐 */
const figures = () => main().getAllByRole('definition').map((el) => el.textContent)

describe('신규 유저 흐름 10단계 (Task 23)', () => {
  it.each([
    ['한 번에 이어서', false],
    ['화면마다 새로고침하며', true],
  ])('홈에서 상품 받기까지: %s', async (_how, refresh) => {
    openApp()
    const here = (path: string, title: string) => {
      expect([address(), heading()]).toEqual([path, title])
      if (!refresh) return
      const before = localStorage.getItem(STORAGE_KEY)
      openApp()
      expect([address(), heading()]).toEqual([path, title])
      expect(localStorage.getItem(STORAGE_KEY)).toBe(before)
    }
    await goToDraw(here)

    // 9단계: 3번 뽑기 — 택배 상품 2개, 현장에서 받는 상품 1개
    for (const [i, prizeId] of ['snack-voucher', 'designated-ball', 'ball-towel'].entries()) {
      expect(figures()).toEqual([`${3 - i}장`, `${500 - i}/500`])
      await drawOne(prizeId)
      until('다음 할 일', () => (i < 2 ? ready('한 번 더 돌리기') : summary()?.matches(':not([inert])')))
      here(ROUTES.draw.path, '캡슐 뽑기')
    }
    expect(figures()).toEqual(['0장', '497/500'])
    if (refresh) {
      // 마무리는 새로고침하면 사라지므로 위쪽 닉네임으로 간다
      await user.click(screen.getByRole('link', { name: '회원1님 마이페이지' }))
    } else {
      expect(summary()).toHaveTextContent('이번에 뽑은 캡슐 3개')
      await follow('내 상품함 보기')
    }

    // 10단계: 내 상품함 → 상품 받기
    here(ROUTES.my.path, '회원1님 마이페이지')
    const prizes = () => within(main().getByRole('tabpanel')).getAllByRole('listitem').map((li) => li.textContent)
    expect(prizes()).toHaveLength(3)
    expect(prizes()[0]).toMatch(/^지정볼신청 전/)
    expect(prizes()[1]).toMatch(/^볼타올신청 전/)
    expect(prizes()[2]).toMatch(/^스낵 이용권현장 지급 전/)
    await follow('상품 받기')

    here(ROUTES.shipping.path, '상품 받기')
    await user.click(main().getByRole('checkbox', { name: 'S등급 지정볼' }))
    await user.click(main().getByRole('checkbox', { name: 'B등급 볼타올' }))
    await press('배송 신청하기')
    expect(heading()).toBe('배송 신청을 마쳤어요')
    expect(main().getAllByRole('listitem').map((li) => li.textContent)).toEqual(['S등급 지정볼', 'B등급 볼타올'])
    await follow('내 상품함 보기')
    here(ROUTES.my.path, '회원1님 마이페이지')
    expect(prizes()[0]).toMatch(/^지정볼신청 완료\(체험\)/)
    expect(prizes()[1]).toMatch(/^볼타올신청 완료\(체험\)/)
    expect(prizes()[2]).toMatch(/^스낵 이용권현장 지급 전/)

    // 현장에서 받는 상품은 직원 확인까지
    await follow('상품 받기')
    here(ROUTES.shipping.path, '상품 받기')
    await press('스낵 이용권 직원 확인')
    await user.click(screen.getByRole('button', { name: '지급 완료' }))
    await follow('내 상품함 보기')
    here(ROUTES.my.path, '회원1님 마이페이지')
    expect(prizes()[2]).toMatch(/^스낵 이용권지급 완료\(체험\)/)

    // 결제·신청·뽑기가 한 번씩만 처리됐고, 바깥으로 나간 것이 없다
    const { participations, tickets, draws, box } = saved()
    expect(participations).toEqual([
      expect.objectContaining({ alleyName: '○○볼링장', headcount: 3, scenarioId: 'base-plus-2', ticketsAwarded: 3 }),
    ])
    expect([tickets, draws.length, box.round, countAll(PRIZES, box.remaining)]).toEqual([0, 3, 1, 497])
    expect(Object.keys(localStorage)).toEqual([STORAGE_KEY])
    for (const watch of Object.values(outside)) expect(watch).not.toHaveBeenCalled()

    // 다 끝났으면 홈에 할 일이 없고, 처음부터 다시 체험하면 처음 온 사람과 같다
    await user.click(screen.getByRole('link', { name: '볼링 캡슐 미션' }))
    here(ROUTES.home.path, HOME_HEADING)
    expect(main().queryByRole('region', { name: /이어서 하기|내 뽑기권|받을 상품/ })).not.toBeInTheDocument()
    await restart()
    expect(saved()).toEqual(createInitialState(FULL_BOX))
    expect(screen.getByRole('link', { name: '로그인' })).toBeInTheDocument()
  })

  it('S등급이 1개 남은 통에서 S등급을 뽑으면, 제2회차 통으로 바꿔 이어서 뽑는다', async () => {
    // 다른 사람이 먼저 뽑아 S등급이 지정볼 1개만 남은 휴대폰
    const sGrades = PRIZES.filter((p) => p.grade === 1).map((p) => p.id)
    const remaining = { ...FULL_BOX, ...Object.fromEntries(sGrades.map((id) => [id, 0])), 'designated-ball': 1 }
    const left = countAll(PRIZES, remaining)
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...createInitialState(FULL_BOX), box: { round: 1, remaining } }),
    )
    openApp()
    await goToDraw((path, title) => expect([address(), heading()]).toEqual([path, title]))
    expect(main().getByText('제1회차 남은 캡슐')).toBeInTheDocument()
    expect(figures()).toEqual(['3장', `${left}/500`])

    await drawOne('designated-ball')
    until('새 회차 안내', () => ready('제2회차 시작하기'))
    expect(main().getByText(/S등급이 모두 나왔어요/)).toBeInTheDocument()
    expect(figures()).toEqual(['2장', `${left - 1}/500`])
    await press('제2회차 시작하기')
    until('가득 찬 새 통', () => ready('돌리기'))
    expect(main().getByText('제2회차 남은 캡슐')).toBeInTheDocument()
    expect(figures()).toEqual(['2장', '500/500'])

    await drawOne('ball-towel')
    until('다음 버튼', () => ready('한 번 더 돌리기'))
    expect(figures()).toEqual(['1장', '499/500'])
    expect(saved().draws.map((d) => [d.prizeName, d.round])).toEqual([
      ['지정볼', 1],
      ['볼타올', 2],
    ])
    await user.click(screen.getByRole('link', { name: '볼링 캡슐 미션' }))
    expect(main().getByText(/제2회차/)).toBeInTheDocument()
  })
})
