// Task 15 완료 확인: 뽑기권 3장으로 3번 뽑으면 뽑기권 0·남은 캡슐 497·기록 3건.
// 새로고침해도 뽑기권이 두 번 줄거나 뽑은 기록이 없어지지 않는다.
// Task 16 완료 확인: 레버를 한 바퀴 돌려도, "돌리기" 버튼으로도 똑같이 뽑히고, 연출 중에 계속 눌러도 한 장만 줄어든다.
// Task 17 완료 확인: 캡슐을 누르면 갈라지고 상품 이름·등급이 보인다. 저장된 결과와 화면에 나온 상품이 같다.
// Task 18 완료 확인: S등급은 "대박!"이 먼저 나온 뒤 상품 카드. 폭죽이 떨어지는 동안에도 버튼이 풀리고, 끝나면 사라진다.
// Task 19 완료 확인: S등급이 1개 남은 통에서 S등급을 뽑으면 안내가 나오고, 시작하면 500/500·제2회차로 바뀐다. 뽑은 S등급 기록은 남는다.
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LOGIN_HEADING } from '../../tests/fixtures/home'
import { AppRoutes } from '../App'
import { FULL_BOX, PRIZES, gradeLabel } from '../data/prizes'
import { countAll } from '../domain/capsule'
import type { AppState, DrawRecord } from '../domain/types'
import { TRAY_POUR_MS } from '../effects/CapsuleTray'
import { CAPSULE_OPEN_MS, CAPSULE_STOP_MS, SWAP_IN_MS, SWAP_OUT_MS } from '../effects/GachaMachine'
import { CHEER_MS, JACKPOT_MS } from '../effects/confetti'
import { CAPSULE_COLORS } from '../effects/capsuleColors'
import { TRAY_OPEN_MS } from '../effects/useTray'
import { ROUTES, infoPath } from '../routes'
import { STORAGE_KEY, createInitialState } from '../storage/store'

function Address() {
  return <output aria-label="지금 주소">{useLocation().pathname}</output>
}

/** 저장된 기록이 있는 휴대폰에서 연다. 저장할 것을 주지 않으면 그대로 다시 연다(새로고침) */
function open(saved?: Partial<AppState>, path: string = ROUTES.draw.path) {
  cleanup()
  if (saved) {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ ...createInitialState(FULL_BOX), nickname: '회원1', ...saved }),
    )
  }
  render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
        <Address />
      </MemoryRouter>
    </StrictMode>,
  )
}

const saved = (): AppState => JSON.parse(localStorage.getItem(STORAGE_KEY)!)
const savedLeft = () => countAll(PRIZES, saved().box.remaining)
const main = () => within(screen.getByRole('main'))
const address = () => screen.getByLabelText('지금 주소').textContent
/** 한 장 돌리기 → 캡슐 열기 → 한 번 더 돌리기로 글자만 바뀌는 버튼. 뽑기권을 다 쓴 마무리에서는 사라진다 */
const MAIN_BUTTON =
  /^(돌리기|돌리는 중…|캡슐 열기|모두 열기|여는 중…|축하하는 중…|한 번 더 돌리기|제\d+회차 시작하기|바꾸는 중…)$/
const drawButton = () => main().getByRole('button', { name: MAIN_BUTTON })
/** 버튼과 안내가 있는 아래쪽 */
const actions = () => document.querySelector<HTMLElement>('.draw-actions')!
/** 뽑기권을 다 쓴 뒤의 마무리 */
const summary = () => main().queryByRole('region', { name: '모두 뽑았어요!' })
/** 마무리의 등급별 개수. 예: ['S등급 1개', 'A등급 0개', …] */
const summaryCounts = () => within(summary()!).getAllByRole('listitem').map((el) => el.textContent)
const result = () => main().getByRole('status')
/** 위쪽 두 칸에 보이는 글자 */
const figures = () => main().getAllByRole('definition').map((el) => el.textContent)

/** 결과 카드가 나오고 0.5초 뒤부터 또 돌릴 수 있다 */
const SETTLE_MS = 500
/** 여러 장을 뽑으면 기계가 흔들리고 0.9초 뒤 캡슐들이 쏟아진다 */
const MACHINE_SHAKE_MS = 900
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
/** 하나가 끝나야 다음이 시작되는 연출("모두 열기")은 조금씩 나눠서 기다린다 */
function play(ms: number) {
  for (let t = 0; t < ms; t += 10) wait(10)
}

/** "돌리기" 버튼을 누르기만 한다 */
const press = () => fireEvent.click(drawButton())
/** 버튼으로 한 번 뽑고, 캡슐이 멈추면 버튼으로 열어 연출이 끝날 때까지 기다린다. S등급이면 "대박!"도 기다린다 */
function tap(cheer = 0) {
  press()
  wait(CAPSULE_STOP_MS)
  press()
  wait(CAPSULE_OPEN_MS)
  if (cheer > 0) wait(cheer)
  wait(SETTLE_MS)
}

const lever = () => document.querySelector('.gacha-lever')!
const handleTurn = () => document.querySelector<HTMLElement>('.lever-handle')!.style.transform
const capsule = () => document.querySelector('.gacha-capsule')
const at = (deg: number, pointerId = 1) => ({
  pointerId,
  button: 0,
  clientX: 50 * Math.cos((deg * Math.PI) / 180),
  clientY: 50 * Math.sin((deg * Math.PI) / 180),
})
/** 손가락으로 레버를 잡고 from도에서 to도까지 돌린다 (떼지 않음). 시계 방향이 + */
function drag(from: number, to: number) {
  fireEvent.pointerDown(lever(), at(from))
  const step = to > from ? 15 : -15
  for (let d = from + step; step > 0 ? d <= to : d >= to; d += step) fireEvent.pointerMove(lever(), at(d))
}
const letGo = (deg = 0) => fireEvent.pointerUp(lever(), at(deg))

/** 휴대폰에서 '움직임 줄이기'를 켰다 */
const reduceMotion = () => vi.stubGlobal('matchMedia', (query: string) => ({ matches: query.includes('reduce') }))

const record = (n: number): DrawRecord => ({
  id: `d${n}`,
  prizeId: 'snack-voucher',
  prizeName: '스낵 이용권',
  grade: 4,
  round: 1,
  drawnAt: `2026-12-20T03:0${n}:00.000Z`,
  shipping: 'none',
})

const realRandom = Math.random

beforeEach(() => {
  localStorage.clear()
  // S등급은 연출이 달라서 여기서는 우연히 나오지 않게 한다 (0.05 미만이 S등급). S등급은 따로 값을 정해 뽑는다
  vi.spyOn(Math, 'random').mockImplementation(() => 0.05 + realRandom() * 0.95)
  // 연출이 끝날 때까지 실제로 기다리지 않게. 다른 누르기는 그대로 되도록 진짜 시간도 함께 흐른다
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'], shouldAdvanceTime: true })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('뽑기 (F-11, F-12)', () => {
  it('들어오면 보유 뽑기권, 회차, 남은 캡슐과 캡슐 기계, "돌리기" 버튼이 보인다', () => {
    open({ tickets: 3 })
    expect(screen.getByRole('heading', { level: 1, name: '캡슐 뽑기' })).toBeInTheDocument()
    expect(figures()).toEqual(['3장', '500/500'])
    expect(main().getByText('제1회차 남은 캡슐')).toBeInTheDocument()
    expect(drawButton()).toHaveTextContent(/^돌리기$/)
    expect(main().getByText('레버를 한 바퀴 돌리거나 버튼을 눌러 보세요.')).toBeInTheDocument()
    expect(result()).toBeEmptyDOMElement()
    expect(document.querySelectorAll('.gacha-ball')).toHaveLength(50)
    expect(saved().draws).toEqual([])
  })

  it('뽑기권 3장으로 3번 뽑으면 뽑기권 0, 남은 캡슐 497, 기록 3건', () => {
    open({ tickets: 3 })
    for (const [tickets, left] of [
      ['2장', '499/500'],
      ['1장', '498/500'],
      ['0장', '497/500'],
    ]) {
      tap()
      expect(figures()).toEqual([tickets, left])
    }
    expect(saved()).toMatchObject({ tickets: 0 })
    expect(saved().draws).toHaveLength(3)
    expect(savedLeft()).toBe(497)
    // 뽑기권이 없으면 돌리는 버튼 대신 마무리가 나오고, 마지막 결과는 그대로 남아 있다 (다시 보여 주지 않으므로)
    expect(main().queryByRole('button', { name: MAIN_BUTTON })).not.toBeInTheDocument()
    drag(0, 720)
    expect(saved().draws).toHaveLength(3)
    expect(summary()).toBeInTheDocument()
    expect(result()).toHaveTextContent('내 3번째 캡슐')
  })

  it('확인 창 없이 바로, 저장된 기록과 같은 상품 이름과 등급이 보인다', () => {
    open({ tickets: 2 })
    tap()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const first = saved().draws[0]
    expect(result()).toHaveTextContent(`${gradeLabel(first.grade)}내 1번째 캡슐${first.prizeName}`)
    expect(drawButton()).toHaveTextContent('한 번 더 돌리기')
    expect(main().getByRole('link', { name: '내 상품함 보기' })).toHaveAttribute('href', ROUTES.my.path)
  })

  it('같은 상품이 이어서 나와도 몇 번째 캡슐인지로 구분된다', () => {
    // 둘 다 스낵 이용권이 나오는 값 (이름표는 서로 다르게)
    let n = 0
    vi.spyOn(Math, 'random').mockImplementation(() => 0.7 + 0.0001 * n++)
    open({ tickets: 2, draws: [record(1), record(2)] })
    tap()
    expect(result()).toHaveTextContent('내 3번째 캡슐스낵 이용권')
    tap()
    expect(result()).toHaveTextContent('내 4번째 캡슐스낵 이용권')
  })

  it('결과를 보여 주기 전에 이미 저장돼 있다', () => {
    open({ tickets: 1 })
    const setItem = Storage.prototype.setItem
    const shownWhenSaving: (string | null)[] = []
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      shownWhenSaving.push(result().textContent)
      setItem.call(this, key, value)
    })
    tap()
    expect(shownWhenSaving.length).toBeGreaterThan(0)
    for (const text of shownWhenSaving) expect(text).not.toContain('번째 캡슐')
    expect(result()).toHaveTextContent('내 1번째 캡슐')
  })

  it('화면 읽기 프로그램에 결과와 함께 남은 뽑기권을 알리고, 다 썼으면 그렇게 알린다', () => {
    open({ tickets: 2 })
    tap()
    expect(result()).toHaveTextContent('남은 뽑기권은 1장이에요.')
    tap()
    expect(result()).toHaveTextContent('뽑기권을 모두 썼어요.')
  })

  it('엔터를 누르고 있어도 이어서 뽑히지 않는다', () => {
    open({ tickets: 3 })
    drawButton().focus()
    expect(fireEvent.keyDown(drawButton(), { key: 'Enter' })).toBe(true)
    expect(fireEvent.keyDown(drawButton(), { key: 'Enter', repeat: true })).toBe(false)
    // 화면을 내리거나 다음 칸으로 가려고 누르고 있는 것은 그대로 된다
    for (const key of ['ArrowDown', 'PageDown', 'Tab']) {
      expect(fireEvent.keyDown(drawButton(), { key, repeat: true })).toBe(true)
    }
  })

})

describe('캡슐 기계 연출 (Task 16)', () => {
  it('버튼을 누르면 캡슐이 나와 멈춘다', () => {
    open({ tickets: 2 })
    press()
    // 누른 순간 이미 저장됐고, 화면은 연출 중
    expect(saved()).toMatchObject({ tickets: 1 })
    expect(saved().draws).toHaveLength(1)
    expect(drawButton()).toHaveTextContent('돌리는 중…')
    expect(drawButton()).toHaveAttribute('aria-disabled', 'true')
    expect(document.querySelector('.gacha-machine')).toHaveAttribute('data-by', 'button')
    expect(capsule()).toBeInTheDocument()
    wait(CAPSULE_STOP_MS - 1)
    expect(result()).toBeEmptyDOMElement()
    expect(drawButton()).toHaveTextContent('돌리는 중…')
    wait(1)
    expect(capsule()).toBeInTheDocument()
    expect(drawButton()).toHaveTextContent('캡슐 열기')
    expect(drawButton()).toHaveAttribute('aria-disabled', 'false')
  })

  it('레버를 손가락으로 한 바퀴 돌리면 버튼과 똑같이 뽑힌다', () => {
    open({ tickets: 2 })
    drag(0, 330)
    expect(handleTurn()).toBe('rotate(330deg)')
    expect(saved().tickets).toBe(2)
    fireEvent.pointerMove(lever(), at(355))
    expect(saved()).toMatchObject({ tickets: 1 })
    expect(saved().draws).toHaveLength(1)
    expect(document.querySelector('.gacha-machine')).toHaveAttribute('data-by', 'lever')
    letGo(355)
    wait(CAPSULE_STOP_MS)
    expect(drawButton()).toHaveTextContent('캡슐 열기')
  })

  it('레버를 중간에 놓거나 거꾸로 돌리면 처음 자리로 돌아가고 뽑기권은 그대로다', () => {
    open({ tickets: 2 })
    drag(-90, 180)
    expect(handleTurn()).toBe('rotate(270deg)')
    letGo(180)
    expect(handleTurn()).toBe('rotate(0deg)')
    // 이어서 조금 더 돌려도 앞서 돌린 만큼 더해지지 않는다
    drag(180, 300)
    letGo(300)
    drag(0, -720)
    expect(handleTurn()).toBe('rotate(0deg)')
    fireEvent.pointerCancel(lever(), at(0))
    expect(saved()).toMatchObject({ tickets: 2, draws: [] })
  })

  it('두 번째 손가락과 마우스 오른쪽 단추로는 돌아가지 않는다', () => {
    open({ tickets: 2 })
    fireEvent.pointerDown(lever(), { ...at(0), button: 2 })
    for (let d = 15; d <= 720; d += 15) fireEvent.pointerMove(lever(), at(d))
    fireEvent.pointerDown(lever(), at(0))
    fireEvent.pointerDown(lever(), at(90, 2))
    for (let d = 90; d <= 720; d += 15) fireEvent.pointerMove(lever(), at(d, 2))
    fireEvent.pointerUp(lever(), at(0, 2))
    expect(saved().tickets).toBe(2)
    // 첫 손가락은 그대로 이어서 돌릴 수 있다
    for (let d = 15; d <= 360; d += 15) fireEvent.pointerMove(lever(), at(d))
    expect(saved().tickets).toBe(1)
  })

  it('연출 중에 버튼과 레버를 계속 써도 한 장만 줄어든다', () => {
    open({ tickets: 5 })
    press()
    // 계속 누르면 멈춘 캡슐이 열리기는 하지만, 한 장을 더 쓰지는 않는다
    for (let t = 0; t < CAPSULE_STOP_MS + CAPSULE_OPEN_MS + SETTLE_MS - 100; t += 100) {
      press()
      drag(0, 720)
      letGo()
      wait(100)
    }
    expect(saved().tickets).toBe(4)
    expect(saved().draws).toHaveLength(1)
    expect(result()).toHaveTextContent('내 1번째 캡슐')
    wait(100)
    press()
    expect(saved().tickets).toBe(3)
  })

  it('열 때까지는 뽑기 전 수량과 회차를 보여 줘서 결과가 먼저 드러나지 않는다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const remaining = { ...FULL_BOX, 's-latest-ball': 0, 'p-latest-ball': 0, 'designated-ball': 1 }
    open({ tickets: 1, box: { round: 1, remaining } })
    press()
    expect(saved().box.round).toBe(2)
    const unchanged = () => {
      expect(main().getByText('제1회차 남은 캡슐')).toBeInTheDocument()
      expect(figures()).toEqual(['0장', `${countAll(PRIZES, remaining)}/500`])
      // 회차가 끝난 것도, 마지막 뽑기권인 것도 결과보다 먼저 드러나지 않는다
      expect(main().queryByText(/모두 나왔어요|회차 시작하기/)).not.toBeInTheDocument()
      expect(summary()).not.toBeInTheDocument()
    }
    expect(main().getByText('레버를 한 바퀴 돌리거나 버튼을 눌러 보세요.')).toBeInTheDocument()
    unchanged()
    wait(CAPSULE_STOP_MS)
    unchanged()
    press()
    wait(CAPSULE_OPEN_MS)
    wait(CHEER_MS - 1)
    unchanged()
    wait(1)
    // 결과가 나오면 S등급이 빠진 지난 통. 새 회차는 시작을 눌러야 보인다
    expect(main().getByText('제1회차 남은 캡슐')).toBeInTheDocument()
    expect(figures()).toEqual(['0장', `${countAll(PRIZES, remaining) - 1}/500`])
  })

  it('캡슐 색은 등급이 아니라 따로 정한 무작위 색이고, 통 안의 캡슐도 같은 색들이다', () => {
    const colors = () => [...document.querySelectorAll('.gacha-machine path')].map((p) => p.getAttribute('fill') ?? '')
    const seen = new Set<string>()
    for (const pick of [0, 0.25, 0.5, 0.75, 0.999]) {
      // 첫 무작위 값이 색, 나머지는 뽑기: 언제나 S등급이 나오게 한다
      const random = vi.spyOn(Math, 'random').mockReturnValueOnce(pick).mockReturnValue(0)
      open({ tickets: 1 })
      press()
      expect(saved().draws[0].grade).toBe(1)
      seen.add(capsule()!.querySelector('.capsule-top path')!.getAttribute('fill')!)
      expect(colors().filter((c) => c.includes('grade'))).toEqual([])
      random.mockRestore()
    }
    expect(seen).toEqual(new Set(Array.from({ length: CAPSULE_COLORS }, (_, i) => `var(--capsule-${i + 1})`)))
  })

  it('휴대폰에서 움직임 줄이기를 켰으면 떨어지는 모습 없이 캡슐이 바로 나오고, 누르면 상품이 바로 보인다', () => {
    reduceMotion()
    open({ tickets: 3 })
    press()
    expect(capsule()).toBeInTheDocument()
    expect(document.querySelector('.gacha-drop')).not.toBeInTheDocument()
    // 두 번 누른 것은 한 번으로: 캡슐까지 열리지 않는다
    press()
    expect(result()).toBeEmptyDOMElement()
    wait(500)
    press()
    expect(result()).toHaveTextContent('내 1번째 캡슐')
    press()
    expect(saved().tickets).toBe(2)
    wait(SETTLE_MS)
    press()
    expect(saved().tickets).toBe(1)
  })

  it('연출 중에 새로고침하거나 나가도 뽑은 기록은 남고 한 번만 줄어든다', () => {
    open({ tickets: 2 })
    press()
    wait(1000)
    open()
    expect(result()).toBeEmptyDOMElement()
    expect(drawButton()).toHaveTextContent(/^돌리기$/)
    expect(figures()).toEqual(['1장', '499/500'])
    expect(saved().draws).toHaveLength(1)
  })

  it('뽑을수록 통 안의 캡슐이 줄고, 1개가 남아도 1개는 보인다', () => {
    const none = Object.fromEntries(Object.keys(FULL_BOX).map((id) => [id, 0]))
    // 남은 캡슐 10개가 그림 1개
    for (const [left, shown] of [
      [41, 5],
      [40, 4],
      [1, 1],
    ]) {
      open({ tickets: 1, box: { round: 1, remaining: { ...none, 'snack-voucher': left } } })
      expect(document.querySelectorAll('.gacha-ball')).toHaveLength(shown)
    }
  })
})

/** 멈춘 캡슐이 열리기 시작했으면 그 빛 색 */
const light = (box: Element | null = document.querySelector('.gacha-capsule .capsule-box')) =>
  box?.getAttribute('data-opening') === 'true' ? (box as HTMLElement).style.getPropertyValue('--light') : null

describe('캡슐 열기와 상품 공개 (Task 17)', () => {
  it('멈춘 캡슐은 누를 때까지 기다리고, 캡슐을 누르면 갈라진 뒤 저장된 것과 같은 상품이 나온다', () => {
    open({ tickets: 2 })
    press()
    wait(CAPSULE_STOP_MS)
    wait(60_000)
    expect(result()).toHaveTextContent('캡슐이 나왔어요.')
    expect(result()).not.toHaveTextContent('번째 캡슐')
    expect(main().getByText('눌러서 열기')).toBeInTheDocument()
    fireEvent.click(capsule()!)
    expect(drawButton()).toHaveTextContent('여는 중…')
    expect(drawButton()).toHaveAttribute('aria-disabled', 'true')
    expect(main().queryByText('눌러서 열기')).not.toBeInTheDocument()
    wait(CAPSULE_OPEN_MS - 1)
    expect(result()).toBeEmptyDOMElement()
    wait(1)
    const [record] = saved().draws
    expect(result()).toHaveTextContent(`${gradeLabel(record.grade)}내 1번째 캡슐${record.prizeName}`)
    expect(drawButton()).toHaveTextContent('한 번 더 돌리기')
    expect(drawButton()).toHaveAttribute('aria-disabled', 'true')
    wait(SETTLE_MS)
    expect(drawButton()).toHaveAttribute('aria-disabled', 'false')
    // 열린 캡슐 자리를 다시 눌러도 그대로다
    fireEvent.click(capsule()!)
    expect(result()).toHaveTextContent('내 1번째 캡슐')
    expect(saved().tickets).toBe(1)
  })

  it('캡슐 아래 "눌러서 열기" 글자를 눌러도 열리고, 여는 동안에는 누르라고 하지 않는다', () => {
    open({ tickets: 1 })
    press()
    wait(CAPSULE_STOP_MS)
    expect(main().getByText('캡슐이나 버튼을 눌러 열어 보세요.')).toBeInTheDocument()
    fireEvent.click(main().getByText('눌러서 열기'))
    expect(drawButton()).toHaveTextContent('여는 중…')
    expect(main().getByText('캡슐을 열고 있어요.')).toBeInTheDocument()
    wait(CAPSULE_OPEN_MS)
    expect(result()).toHaveTextContent('내 1번째 캡슐')
  })

  it('나오는 중에 캡슐을 눌러도 열리지 않고, 열기를 기다리는 동안 레버와 여러 장 버튼은 쓸 수 없다', () => {
    open({ tickets: 5 })
    press()
    wait(CAPSULE_STOP_MS - 100)
    fireEvent.click(capsule()!)
    wait(100)
    expect(drawButton()).toHaveTextContent('캡슐 열기')
    drag(0, 720)
    expect(handleTurn()).toBe('rotate(0deg)')
    expect(allButton()).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(allButton()!)
    expect(saved()).toMatchObject({ tickets: 4 })
    expect(drawButton()).toHaveTextContent('캡슐 열기')
  })

  it('빛은 등급 색이고, 열기 전에는 화면 어디에도 등급이 없다', () => {
    // 각 등급의 첫 상품이 나오는 값 (S 20 · A 18 · B 154 · C 308)
    for (const [grade, value] of [
      [1, 0],
      [2, 0.05],
      [3, 0.2],
      [4, 0.9],
    ]) {
      const random = vi.spyOn(Math, 'random').mockReturnValue(value)
      open({ tickets: 1 })
      press()
      expect(saved().draws[0].grade).toBe(grade)
      wait(CAPSULE_STOP_MS)
      expect(light()).toBeNull()
      expect(document.querySelector('.gacha')!.innerHTML).not.toContain('grade')
      press()
      expect(light()).toBe(`var(--grade${grade})`)
      random.mockRestore()
    }
  })

  it('열지 않고 새로고침하면 캡슐은 사라지고, 뽑은 기록은 남는다', () => {
    open({ tickets: 2 })
    press()
    wait(CAPSULE_STOP_MS)
    const before = saved()
    open()
    expect(capsule()).not.toBeInTheDocument()
    expect(drawButton()).toHaveTextContent(/^돌리기$/)
    expect(figures()).toEqual(['1장', '499/500'])
    expect(saved()).toEqual(before)
  })

  it('열기를 기다리는 동안 다른 탭에서 처음부터 다시 시작하면 처음 모습으로 돌아간다', () => {
    open({ tickets: 2 })
    press()
    wait(CAPSULE_STOP_MS)
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved(), tickets: 3, draws: [] }))
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY })))
    wait(0)
    expect(capsule()).not.toBeInTheDocument()
    expect(drawButton()).toHaveTextContent(/^돌리기$/)
    press()
    expect(saved().tickets).toBe(2)
  })
})

const allButton = () => main().queryByRole('button', { name: /^\d+장 한 번에$/ })
/** 쏟아져 나온 캡슐들 */
const cells = () => [...document.querySelectorAll<HTMLElement>('.tray > li')]
const capsuleButton = (n: number) => main().getByRole('button', { name: `${n}번째 캡슐 열기` })
/** 열린 캡슐에 보이는 글자. 아직 닫혀 있으면 빈 글자 */
const shownPrizes = () => cells().map((cell) => cell.textContent)
const savedPrizes = () => saved().draws.map((d) => `${gradeLabel(d.grade)}${d.prizeName}`)
/** 남은 뽑기권을 모두 뽑아, 캡슐이 다 떨어질 때까지 기다린다 */
function pour() {
  fireEvent.click(allButton()!)
  wait(MACHINE_SHAKE_MS)
  wait(TRAY_POUR_MS)
}

describe('여러 장 한 번에 뽑기 (Task 17) [확정 2026-12-21]', () => {
  it('2장부터 버튼이 나오고, 한 장씩 뽑다가도 남은 것을 모두 뽑을 수 있다', () => {
    open({ tickets: 1 })
    expect(allButton()).not.toBeInTheDocument()
    open({ tickets: 4 })
    expect(allButton()).toHaveTextContent('4장 한 번에')
    tap()
    expect(allButton()).toHaveTextContent('3장 한 번에')
    pour()
    expect(saved()).toMatchObject({ tickets: 0 })
    expect(saved().draws).toHaveLength(4)
    expect(cells()).toHaveLength(3)
    expect(main().getByText('캡슐 3개가 나왔어요')).toBeInTheDocument()
    expect(result()).toHaveTextContent('캡슐 3개가 나왔어요.')
    expect(allButton()).not.toBeInTheDocument()
  })

  it('누른 순간 모두 저장되고, 캡슐이 다 떨어진 뒤에 하나씩 눌러 연다', () => {
    open({ tickets: 3 })
    fireEvent.click(allButton()!)
    expect(saved().draws).toHaveLength(3)
    expect(new Set(saved().draws.map((d) => d.id)).size).toBe(3)
    expect(capsule()).not.toBeInTheDocument()
    wait(MACHINE_SHAKE_MS)
    fireEvent.click(capsuleButton(2))
    press()
    wait(TRAY_POUR_MS)
    expect(shownPrizes()).toEqual(['', '', ''])
    expect(cells().map((cell) => light(cell.querySelector('.capsule-box')))).toEqual([null, null, null])
    fireEvent.click(capsuleButton(2))
    expect(light(cells()[1].querySelector('.capsule-box'))).toBe(`var(--grade${saved().draws[1].grade})`)
    wait(TRAY_OPEN_MS)
    expect(shownPrizes()).toEqual(['', savedPrizes()[1], ''])
    // 나머지가 닫혀 있으면 수량과 회차는 뽑기 전 그대로다
    expect(figures()).toEqual(['0장', '500/500'])
    expect(main().queryByRole('link', { name: '내 상품함 보기' })).not.toBeInTheDocument()
    fireEvent.click(capsuleButton(1))
    fireEvent.click(capsuleButton(3))
    wait(TRAY_OPEN_MS)
    wait(0)
    expect(shownPrizes()).toEqual(savedPrizes())
    expect(figures()).toEqual(['0장', '497/500'])
    wait(SETTLE_MS)
    expect(main().getByRole('link', { name: '내 상품함 보기' })).toBeInTheDocument()
  })

  it('"모두 열기"는 닫힌 것만 앞에서부터 차례로 열고, 많아도 5초쯤이면 끝난다', () => {
    for (const tickets of [12, 40]) {
      open({ tickets })
      pour()
      fireEvent.click(capsuleButton(1))
      wait(TRAY_OPEN_MS)
      press()
      expect(drawButton()).toHaveTextContent('여는 중…')
      play(TRAY_OPEN_MS)
      expect(shownPrizes()[1]).toBe(savedPrizes()[1])
      expect(shownPrizes().at(-1)).toBe('')
      // 차례를 기다리는 캡슐을 먼저 눌러도 된다
      fireEvent.click(capsuleButton(tickets))
      play(TRAY_OPEN_MS)
      expect(shownPrizes().at(-1)).toBe(savedPrizes().at(-1))
      play(5200 - TRAY_OPEN_MS * 2)
      expect(shownPrizes()).toEqual(savedPrizes())
      wait(0)
      wait(SETTLE_MS)
      expect(summary()).toBeInTheDocument()
      expect(saved().draws).toHaveLength(tickets)
    }
  })

  it('버튼들을 계속 눌러도 있던 뽑기권만큼만 뽑힌다', () => {
    open({ tickets: 6 })
    for (let t = 0; t < 8000; t += 100) {
      if (allButton()) fireEvent.click(allButton()!)
      if (!summary()) press()
      wait(100)
    }
    expect(saved()).toMatchObject({ tickets: 0 })
    expect(saved().draws).toHaveLength(6)
    expect(shownPrizes()).toEqual(savedPrizes())
  })

  it('중간에 S등급이 모두 나오면 나머지는 새 회차에서 뽑고, 다 연 뒤에 새 회차가 보인다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const remaining = { ...FULL_BOX, 's-latest-ball': 0, 'p-latest-ball': 0, 'designated-ball': 1 }
    open({ tickets: 3, box: { round: 1, remaining } })
    pour()
    expect(saved().draws.map((d) => [d.prizeName, d.round])).toEqual([
      ['지정볼', 1],
      ['S사 최신형볼', 2],
      ['S사 최신형볼', 2],
    ])
    expect(main().getByText('제1회차 남은 캡슐')).toBeInTheDocument()
    press()
    // S등급마다 멈춘다
    play((TRAY_OPEN_MS + JACKPOT_MS + 400) * 3 + SETTLE_MS * 2)
    expect(main().getByText('제1회차 남은 캡슐')).toBeInTheDocument()
    expect(drawButton()).toHaveTextContent('제2회차 시작하기')
    press()
    wait(SWAP_OUT_MS)
    expect(main().getByText('제2회차 남은 캡슐')).toBeInTheDocument()
    expect(figures()).toEqual(['0장', '498/500'])
  })

  it('다른 탭에서 뽑기권을 먼저 썼으면 남은 만큼만 나온다', () => {
    open({ tickets: 5 })
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved(), tickets: 2, draws: [record(1), record(2), record(3)] }))
    pour()
    expect(saved()).toMatchObject({ tickets: 0 })
    expect(saved().draws).toHaveLength(5)
    expect(cells()).toHaveLength(2)
    press()
    play(2000)
    expect(shownPrizes()).toEqual(savedPrizes().slice(3))
    expect(main().getByText('캡슐 2개가 나왔어요')).toBeInTheDocument()
  })

  it('키보드로 열면 다음 닫힌 캡슐로, 마지막이면 아래 버튼으로 키보드 위치가 간다', async () => {
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) })
    open({ tickets: 3 })
    allButton()!.focus()
    await user.keyboard('{Enter}')
    // 누른 버튼은 사라지고 옆 버튼이 키보드 위치를 이어받는다
    expect(drawButton()).toHaveFocus()
    wait(MACHINE_SHAKE_MS)
    wait(TRAY_POUR_MS)
    for (const [open, next] of [
      [2, 3],
      [3, 1],
    ]) {
      capsuleButton(open).focus()
      await user.keyboard('{Enter}')
      wait(TRAY_OPEN_MS)
      expect(capsuleButton(next)).toHaveFocus()
    }
    // 누르고 있는 엔터는 옮겨 간 캡슐까지 열지 않는다
    expect(fireEvent.keyDown(capsuleButton(1), { key: 'Enter', repeat: true })).toBe(false)
    await user.keyboard(' ')
    wait(TRAY_OPEN_MS)
    expect(drawButton()).toHaveFocus()
  })

  it('손가락으로 열면 키보드 위치를 옮기지 않는다 (화면이 갑자기 움직이지 않게)', () => {
    open({ tickets: 2 })
    pour()
    for (const n of [1, 2]) {
      fireEvent.click(capsuleButton(n), { detail: 1 })
      wait(TRAY_OPEN_MS)
      expect(document.body).toHaveFocus()
    }
  })

  it('화면 읽기 프로그램에 연 상품을 하나씩 알리고, 끝나면 등급별 개수와 남은 뽑기권을 알린다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9)
    open({ tickets: 2 })
    pour()
    fireEvent.click(capsuleButton(1))
    expect(result().textContent).toBe('')
    wait(TRAY_OPEN_MS)
    expect(result()).toHaveTextContent(/^1번째 캡슐, C등급 총점 \+ 핸디\.$/)
    press()
    play(TRAY_OPEN_MS + 10)
    expect(result()).toHaveTextContent(
      /^캡슐을 모두 열었어요\. C등급 2개\. 내 상품함에 담았어요\. 뽑기권을 모두 썼어요\.$/,
    )
  })

  it('움직임 줄이기면 캡슐이 바로 놓여 있고, "모두 열기"로 한 번에 열린다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0.9)
    reduceMotion()
    open({ tickets: 4 })
    fireEvent.click(allButton()!)
    wait(500)
    expect(shownPrizes()).toEqual(['', '', '', ''])
    // 알릴 자리가 비어 있다가 채워져야 화면 읽기 프로그램이 읽는다
    const status = result()
    expect(status.textContent).toBe('')
    wait(100)
    expect(result()).toBe(status)
    expect(status).toHaveTextContent('캡슐 4개가 나왔어요.')
    // 같은 상품이 이어서 나와도 글자가 달라 다시 읽는다
    fireEvent.click(capsuleButton(2))
    expect(status).toHaveTextContent(/^2번째 캡슐, C등급 총점 \+ 핸디\.$/)
    fireEvent.click(capsuleButton(3))
    expect(status).toHaveTextContent(/^3번째 캡슐, C등급 총점 \+ 핸디\.$/)
    expect(shownPrizes()).toEqual(['', savedPrizes()[1], savedPrizes()[2], ''])
    press()
    expect(shownPrizes()).toEqual(savedPrizes())
  })

  it('다 열기 전에 새로고침해도 뽑은 것은 모두 남는다', () => {
    open({ tickets: 3 })
    pour()
    const before = saved()
    open()
    expect(main().queryAllByRole('listitem')).toHaveLength(0)
    expect(figures()).toEqual(['0장', '497/500'])
    expect(saved()).toEqual(before)
    expect(before.draws).toHaveLength(3)
  })
})

/** 무작위 값: S 20 · A 18 · B 154 · C 308개일 때 각 등급이 나오는 값 */
const VALUE = { 1: 0, 2: 0.05, 3: 0.2, 4: 0.9 } as const
/** 화면 가득 나오는 S등급 이펙트 */
const jackpot = () => document.querySelector('.jackpot')
const shaking = () => document.querySelector('.draw-page')!.getAttribute('data-cheering') === 'true'
/** 그 자리에서 보여 주는 이펙트의 등급과 조각 수, 빛줄기가 있는지 */
const effectIn = (box: Element) => ({
  grade: box.querySelector('.win')?.getAttribute('data-win') ?? null,
  pieces: box.querySelectorAll('.win-piece').length,
  rays: box.querySelector('.win-rays') !== null,
})
/** 이 상품들만 하나씩 남은 캡슐통 */
const only = (...ids: string[]) => ({
  round: 1,
  remaining: Object.fromEntries(Object.keys(FULL_BOX).map((id) => [id, ids.filter((x) => x === id).length])),
})

describe('등급별 당첨 이펙트 (Task 18) [확정 2026-12-22]', () => {
  it('등급마다 그 등급의 이펙트가 나오고, 빛줄기는 A·S등급, "대박!"은 S등급에만 있다', () => {
    const seen = ([4, 3, 2, 1] as const).map((grade) => {
      vi.spyOn(Math, 'random').mockReturnValue(VALUE[grade])
      open({ tickets: 1 })
      press()
      wait(CAPSULE_STOP_MS)
      const gacha = document.querySelector('.gacha')!
      expect(effectIn(gacha)).toEqual({ grade: null, pieces: 0, rays: false })
      press()
      const effect = effectIn(gacha)
      expect(effect.grade).toBe(String(grade))
      wait(CAPSULE_OPEN_MS)
      expect(jackpot() !== null).toBe(grade === 1)
      expect(shaking()).toBe(grade === 1)
      return effect
    })
    const [c, b, a, s] = seen
    expect(c.pieces).toBeGreaterThan(0)
    expect(b.pieces).toBeGreaterThan(c.pieces)
    expect(a.pieces).toBeGreaterThan(b.pieces)
    expect(jackpot()!.querySelectorAll('.win-piece').length).toBeGreaterThan(a.pieces)
    expect([c, b, a, s].map((x) => x.rays)).toEqual([false, false, true, true])
  })

  it('S등급은 "대박!"이 먼저 나오고 1초 뒤 상품 카드, 이펙트는 카드가 나온 뒤에도 이어지다가 사라진다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    open({ tickets: 3 })
    press()
    wait(CAPSULE_STOP_MS)
    press()
    wait(CAPSULE_OPEN_MS - 1)
    expect(jackpot()).not.toBeInTheDocument()
    wait(1)
    expect(jackpot()).toHaveTextContent('대박!')
    // 그림은 화면 읽기 프로그램에 감추고, 알림은 한 번만
    expect(jackpot()).toHaveAttribute('aria-hidden', 'true')
    expect(result()).toHaveTextContent(/^대박!$/)
    expect(drawButton()).toHaveTextContent('여는 중…')
    expect(drawButton()).toHaveAttribute('aria-disabled', 'true')
    expect(main().getByText('캡슐을 열고 있어요.')).toBeInTheDocument()
    expect(figures()).toEqual(['2장', '500/500'])
    press()
    wait(CHEER_MS - 1)
    expect(result()).not.toHaveTextContent('번째 캡슐')
    wait(1)
    expect(result()).toHaveTextContent('S등급내 1번째 캡슐')
    expect(shaking()).toBe(false)
    expect(jackpot()).toBeInTheDocument()
    expect(figures()).toEqual(['2장', '499/500'])
    wait(JACKPOT_MS - CHEER_MS)
    expect(jackpot()).not.toBeInTheDocument()
    expect(result()).toHaveTextContent('S등급내 1번째 캡슐')
    expect(saved().tickets).toBe(2)
  })

  it('폭죽이 끝나기 전에도 다음 캡슐을 돌릴 수 있고, 그러면 폭죽은 사라진다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    open({ tickets: 2 })
    tap(CHEER_MS)
    expect(jackpot()).toBeInTheDocument()
    expect(drawButton()).toHaveAttribute('aria-disabled', 'false')
    press()
    expect(jackpot()).not.toBeInTheDocument()
    expect(saved().tickets).toBe(0)
    // 이어서 또 S등급이 나와도 다시 처음부터 보여 준다
    wait(CAPSULE_STOP_MS)
    press()
    wait(CAPSULE_OPEN_MS)
    expect(jackpot()).toHaveTextContent('대박!')
  })

  it('"대박!"이 떠 있을 때 새로고침해도 뽑은 상품은 남는다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    open({ tickets: 1 })
    press()
    wait(CAPSULE_STOP_MS)
    press()
    wait(CAPSULE_OPEN_MS)
    const before = saved()
    open()
    expect(jackpot()).not.toBeInTheDocument()
    expect(saved()).toEqual(before)
    expect(before.draws[0].grade).toBe(1)
  })

  /** 정한 등급이 차례로 나온 세 캡슐. 닫혀 있는 동안에는 등급이 어디에도 없다 */
  function pourWithJackpot(grades: readonly (keyof typeof VALUE)[] = [4, 1, 4]) {
    open({ tickets: 3 })
    let n = 0
    // 캡슐 색 세 개, 기록 이름표, 그다음이 뽑기 세 번
    const values = [0.5, 0.5, 0.5, 0.5, ...grades.map((grade) => VALUE[grade])]
    vi.spyOn(Math, 'random').mockImplementation(() => values[n++] ?? VALUE[4])
    pour()
    expect(saved().draws.map((d) => d.grade)).toEqual(grades)
    expect(document.querySelector('.tray')!.innerHTML).not.toMatch(/grade|data-win/)
  }

  it('"모두 열기"는 S등급에서 멈춰 "대박!"을 다 보여 준 다음 나머지를 이어서 연다', () => {
    pourWithJackpot()
    press()
    // 첫 캡슐 → 0.35초 뒤 S등급이 열리기 시작
    play(350 + TRAY_OPEN_MS + 20)
    expect(jackpot()).toHaveTextContent('대박!')
    expect(shaking()).toBe(true)
    expect(shownPrizes()).toEqual([savedPrizes()[0], '', ''])
    play(CHEER_MS)
    expect(shownPrizes()).toEqual([savedPrizes()[0], savedPrizes()[1], ''])
    expect(shaking()).toBe(false)
    play(JACKPOT_MS - CHEER_MS - 40)
    // 폭죽이 이어지는 동안 마지막 캡슐은 그대로 닫혀 있다
    expect(jackpot()).toBeInTheDocument()
    expect(light(cells()[2].querySelector('.capsule-box'))).toBeNull()
    expect(drawButton()).toHaveTextContent('여는 중…')
    play(40 + 350 + TRAY_OPEN_MS + 40)
    expect(jackpot()).not.toBeInTheDocument()
    expect(shownPrizes()).toEqual(savedPrizes())
    expect(figures()).toEqual(['0장', '497/500'])
  })

  it('여러 장에서 S등급을 손으로 열어도 "대박!"이 나오고, 그동안 "모두 열기"를 누르면 끝난 뒤 이어서 연다', () => {
    pourWithJackpot()
    fireEvent.click(capsuleButton(2))
    wait(TRAY_OPEN_MS)
    expect(jackpot()).toHaveTextContent('대박!')
    press()
    wait(CHEER_MS)
    expect(shownPrizes()).toEqual(['', savedPrizes()[1], ''])
    play(JACKPOT_MS - CHEER_MS + 350 * 2 + TRAY_OPEN_MS + 60)
    expect(shownPrizes()).toEqual(savedPrizes())
  })

  it('S등급 두 개를 잇달아 열어도 둘 다 "대박!"이 나오고, 앞의 이펙트는 뒤의 "대박!"이 뜰 때까지 이어진다', () => {
    // 앞의 것이 열리는 중 / "대박!"이 떠 있을 때 / 폭죽이 터지는 중에 두 번째를 누른다
    for (const gap of [700, 900, 2300]) {
      pourWithJackpot([1, 1, 4])
      const shown: (Element | null)[] = []
      const watch = (ms: number) => {
        for (let t = 0; t < ms; t += 100) {
          wait(100)
          if (shown.at(-1) !== jackpot()) shown.push(jackpot())
        }
      }
      fireEvent.click(capsuleButton(1))
      watch(gap)
      fireEvent.click(capsuleButton(2))
      watch(TRAY_OPEN_MS + JACKPOT_MS)
      // 첫 "대박!" → 사이에 비는 때 없이 두 번째 "대박!" → 끝
      expect(shown.filter(Boolean)).toHaveLength(2)
      expect(shown.at(-1)).toBeNull()
      expect(shown.slice(1, -1)).not.toContain(null)
      expect(shownPrizes()).toEqual([savedPrizes()[0], savedPrizes()[1], ''])
    }
  })

  it('화면 읽기 프로그램에 여러 장의 "대박!"도 알리고, 바로 다음 캡슐을 열어도 S등급 상품이 묻히지 않는다', () => {
    pourWithJackpot([1, 4, 4])
    fireEvent.click(capsuleButton(1))
    wait(TRAY_OPEN_MS)
    expect(result()).toHaveTextContent(/^1번째 캡슐, 대박!$/)
    wait(200)
    fireEvent.click(capsuleButton(2))
    wait(TRAY_OPEN_MS)
    expect(result()).toHaveTextContent(/^1번째 캡슐, S등급 S사 최신형볼\. 2번째 캡슐, C등급 총점 \+ 핸디\.$/)
    fireEvent.click(capsuleButton(3))
    // 이미 읽은 것은 되풀이하지 않는다
    expect(result().textContent).toBe('')

    // "모두 열기"로 여는 중에 나온 S등급도 알린다
    pourWithJackpot([4, 1, 4])
    press()
    play(350 + TRAY_OPEN_MS + 20)
    expect(result()).toHaveTextContent(/^2번째 캡슐, 대박!$/)
    play(CHEER_MS)
    expect(result()).toHaveTextContent(/^2번째 캡슐, S등급 S사 최신형볼\.$/)
  })

  it('"모두 열기"로 다 연 뒤에는 앞에서 읽은 S등급을 되풀이하지 않고 요약만 알린다', () => {
    pourWithJackpot([1, 4, 4])
    press()
    play(TRAY_OPEN_MS + JACKPOT_MS + 2 * 350 + TRAY_OPEN_MS + 100)
    expect(shownPrizes()).toEqual(savedPrizes())
    expect(result()).toHaveTextContent(/^캡슐을 모두 열었어요/)
  })

  it('마지막 캡슐이 S등급이어도 폭죽을 끝까지 보여 준다', () => {
    open({ tickets: 2, box: only('designated-ball', 'snack-voucher') })
    pour()
    const s = saved().draws.findIndex((d) => d.grade === 1) + 1
    fireEvent.click(capsuleButton(3 - s))
    wait(TRAY_OPEN_MS)
    fireEvent.click(capsuleButton(s))
    wait(TRAY_OPEN_MS)
    wait(CHEER_MS)
    wait(0)
    wait(SETTLE_MS)
    // 새 회차 안내는 폭죽이 끝난 뒤에 나온다
    expect(drawButton()).toHaveTextContent('축하하는 중…')
    expect(jackpot()).toBeInTheDocument()
    wait(JACKPOT_MS - CHEER_MS - SETTLE_MS)
    expect(jackpot()).not.toBeInTheDocument()
    wait(SETTLE_MS)
    expect(drawButton()).toHaveTextContent('제2회차 시작하기')
  })

  it('움직임 줄이기면 누르자마자 "대박!"이 뜨고 1초 뒤 상품이 나온다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    reduceMotion()
    open({ tickets: 4 })
    press()
    wait(500)
    press()
    expect(result()).toHaveTextContent(/^대박!$/)
    expect(jackpot()).toBeInTheDocument()
    wait(CHEER_MS)
    expect(result()).toHaveTextContent('S등급내 1번째 캡슐')
    wait(SETTLE_MS)
    // 여러 장은 모두 한 번에 열리므로 "대박!"도 한 번만
    fireEvent.click(allButton()!)
    wait(500)
    wait(100)
    press()
    expect(document.querySelectorAll('.jackpot')).toHaveLength(1)
    expect(shownPrizes()).toEqual(['', '', ''])
    wait(CHEER_MS)
    expect(shownPrizes()).toEqual(savedPrizes().slice(1))
    expect(jackpot()).not.toBeInTheDocument()
  })
})

/** S등급이 지정볼 1개만 남은 캡슐통 (나머지 등급은 그대로 480개) */
const LAST_S = { round: 1, remaining: { ...FULL_BOX, 's-latest-ball': 0, 'p-latest-ball': 0, 'designated-ball': 1 } }
/** 첫 캡슐은 마지막 S등급, 그다음은 C등급이 나오게 한 장을 뽑아 폭죽이 끝날 때까지 기다린다 */
function drawLastS(tickets: number) {
  open({ tickets, box: LAST_S })
  press1st()
  tap(CHEER_MS)
  wait(JACKPOT_MS - CHEER_MS - SETTLE_MS)
  wait(SETTLE_MS)
}
/** 다음 뽑기 하나만 S등급이 나오게 한다: 캡슐 색, 기록 이름표, 그다음이 뽑기 */
function press1st() {
  let n = 0
  const values = [0.5, 0.5, 0]
  vi.spyOn(Math, 'random').mockImplementation(() => values[n++] ?? VALUE[4])
}
const swapJars = () => ({
  out: document.querySelector('.swap-out') !== null,
  in: document.querySelector('.swap-in')?.querySelectorAll('.gacha-ball').length ?? null,
})

describe('새 회차 (F-13, Task 19) [확정 2026-12-22]', () => {
  it('마지막 S등급이 나오면 폭죽이 끝난 뒤 알리고, 시작을 누르면 가득 찬 제2회차 통으로 바뀐다', () => {
    open({ tickets: 2, box: LAST_S })
    press1st()
    tap(CHEER_MS)
    // 폭죽이 이어지는 동안: 상품 카드는 보이지만 안내는 아직이고, 다음 뽑기도 기다린다
    expect(result()).toHaveTextContent('S등급내 1번째 캡슐지정볼')
    expect(jackpot()).toBeInTheDocument()
    expect(drawButton()).toHaveTextContent('축하하는 중…')
    expect(main().queryByText(/모두 나왔어요/)).not.toBeInTheDocument()
    press()
    expect(saved().tickets).toBe(1)
    wait(JACKPOT_MS - CHEER_MS - SETTLE_MS)
    expect(jackpot()).not.toBeInTheDocument()
    expect(main().getByText('S등급이 모두 나왔어요!')).toBeInTheDocument()
    expect(main().getByText('캡슐통을 새로 채울게요.')).toBeInTheDocument()
    expect(main().getByText('제1회차 남은 캡슐')).toBeInTheDocument()
    expect(figures()).toEqual(['1장', '480/500'])
    expect(actions()).toHaveAttribute('data-stuck', 'true')
    // "축하하는 중…"을 계속 누르던 손이 막 나온 버튼까지 누르지 않게 0.5초는 막아 둔다
    wait(SETTLE_MS - 1)
    press()
    expect(drawButton()).toHaveAttribute('aria-disabled', 'true')
    expect(result()).toHaveTextContent('지정볼')
    wait(1)
    // 누를 때까지 상품 카드와 함께 기다린다
    wait(60_000)
    expect(result()).toHaveTextContent('지정볼')
    expect(allButton()).not.toBeInTheDocument()
    drag(0, 720)
    letGo()
    expect(saved().tickets).toBe(1)

    expect(drawButton()).toHaveTextContent('제2회차 시작하기')
    press()
    expect(result()).toBeEmptyDOMElement()
    expect(drawButton()).toHaveTextContent('바꾸는 중…')
    expect(swapJars()).toEqual({ out: true, in: null })
    expect(figures()).toEqual(['1장', '480/500'])
    wait(SWAP_OUT_MS)
    expect(swapJars()).toEqual({ out: true, in: 50 })
    expect(document.querySelector('.swap-in')).toHaveTextContent('제2회차')
    expect(main().getByText('제2회차 남은 캡슐')).toBeInTheDocument()
    expect(figures()).toEqual(['1장', '500/500'])
    // 바뀌는 동안 계속 눌러도 뽑히지 않는다
    press()
    expect(saved().tickets).toBe(1)
    wait(SWAP_IN_MS)
    expect(swapJars()).toEqual({ out: false, in: null })
    expect(document.querySelectorAll('.gacha-ball')).toHaveLength(50)
    expect(drawButton()).toHaveTextContent(/^돌리기$/)
    expect(main().getByText('제2회차를 시작했어요. 남은 캡슐은 500개예요.')).toBeInTheDocument()

    // 이어서 새 회차에서 뽑는다. 앞에서 뽑은 S등급은 그대로 남아 있다
    tap()
    expect(saved().draws.map((d) => [d.grade, d.round])).toEqual([
      [1, 1],
      [4, 2],
    ])
    expect(figures()).toEqual(['0장', '499/500'])
  })

  it('홈, 이벤트 상세, 확률 안내에도 새 회차와 가득 찬 수량이 보인다', () => {
    drawLastS(1)
    press()
    open(undefined, ROUTES.home.path)
    expect(main().getByText('제2회차')).toBeInTheDocument()
    expect(main().getByText('500/500')).toBeInTheDocument()
    open(undefined, ROUTES.eventDetail.path)
    expect(main().getByText('제2회차 남은 캡슐')).toBeInTheDocument()
    open(undefined, infoPath('probability'))
    expect(main().getByText(/지금은 제2회차예요\. 캡슐 500개 중 500개가 남아 있어요\./)).toBeInTheDocument()
  })

  it('안내에서 새로고침하면 새 회차의 처음 모습이고, 뽑은 S등급은 남아 있다', () => {
    drawLastS(2)
    const before = saved()
    open()
    expect(main().getByText('제2회차 남은 캡슐')).toBeInTheDocument()
    expect(figures()).toEqual(['1장', '500/500'])
    expect(drawButton()).toHaveTextContent(/^돌리기$/)
    expect(saved()).toEqual(before)
    expect(before.draws.map((d) => d.prizeName)).toEqual(['지정볼'])
  })

  it('S등급이 아직 남아 있으면 안내 없이 이어서 뽑는다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    open({ tickets: 2, box: { round: 1, remaining: { ...LAST_S.remaining, 'designated-ball': 2 } } })
    tap(CHEER_MS)
    wait(JACKPOT_MS)
    expect(drawButton()).toHaveTextContent('한 번 더 돌리기')
    expect(main().queryByText(/모두 나왔어요/)).not.toBeInTheDocument()
    // 마지막 하나까지 뽑으면 그때 알린다
    tap(CHEER_MS)
    wait(JACKPOT_MS)
    expect(drawButton()).toHaveTextContent('제2회차 시작하기')
  })

  it('여러 장이면 모두 연 뒤에 한 번만 알리고, 이어서 나온 새 회차 캡슐 수를 함께 적는다', () => {
    open({ tickets: 5, box: LAST_S })
    let n = 0
    // 캡슐 색 다섯 개, 기록 이름표, 그다음이 뽑기: C → 마지막 S → C → C → C
    const values = [0.5, 0.5, 0.5, 0.5, 0.5, 0.5, VALUE[4], 0, VALUE[4], VALUE[4], VALUE[4]]
    vi.spyOn(Math, 'random').mockImplementation(() => values[n++] ?? VALUE[4])
    pour()
    expect(saved().draws.map((d) => [d.grade, d.round])).toEqual([
      [4, 1],
      [1, 1],
      [4, 2],
      [4, 2],
      [4, 2],
    ])
    fireEvent.click(capsuleButton(2))
    wait(TRAY_OPEN_MS)
    play(JACKPOT_MS + 1000)
    // S등급은 열었지만 나머지가 닫혀 있다
    expect(main().queryByText(/모두 나왔어요/)).not.toBeInTheDocument()
    expect(drawButton()).toHaveTextContent('모두 열기')
    press()
    // 새 회차 안내는 키가 커서 붙여 두면 마지막 줄의 상품 이름을 가린다. 제자리에 두고 화면을 내린다
    const scrolled = vi.fn()
    actions().scrollIntoView = scrolled
    play(350 * 3 + TRAY_OPEN_MS + SETTLE_MS * 2 + 100)
    expect(actions()).toHaveAttribute('data-stuck', 'false')
    expect(scrolled).toHaveBeenCalledTimes(1)
    expect(main().getByText('S등급이 모두 나왔어요!')).toBeInTheDocument()
    expect(main().getByText('캡슐통을 새로 채울게요.')).toBeInTheDocument()
    expect(main().getByText('이어서 나온 3개는 제2회차 캡슐이에요.')).toBeInTheDocument()
    // 지난 통에서 나온 2개만 빠진 수량
    expect(main().getByText('제1회차 남은 캡슐')).toBeInTheDocument()
    expect(figures()).toEqual(['0장', '479/500'])
    expect(shownPrizes()).toEqual(savedPrizes())
    press()
    expect(cells()).toHaveLength(0)
    wait(SWAP_OUT_MS)
    expect(figures()).toEqual(['0장', '497/500'])
    wait(SWAP_IN_MS)
    expect(summaryCounts()).toEqual(['S등급 1개', 'A등급 0개', 'B등급 0개', 'C등급 4개'])
  })

  it('여러 장의 마지막 캡슐이 마지막 S등급이면, 새 회차에서 나온 캡슐 이야기는 하지 않는다', () => {
    open({ tickets: 2, box: LAST_S })
    let n = 0
    const values = [0.5, 0.5, 0.5, VALUE[4], 0]
    vi.spyOn(Math, 'random').mockImplementation(() => values[n++] ?? VALUE[4])
    pour()
    press()
    play(350 + TRAY_OPEN_MS + JACKPOT_MS + SETTLE_MS * 2 + 100)
    expect(main().getByText('S등급이 모두 나왔어요!')).toBeInTheDocument()
    expect(main().queryByText(/이어서 나온/)).not.toBeInTheDocument()
  })

  it('폭죽을 보는 동안 "N장 한 번에"에 있던 키보드 위치는 새 회차 시작 버튼으로 옮겨 간다', () => {
    open({ tickets: 3, box: LAST_S })
    press1st()
    tap(CHEER_MS)
    allButton()!.focus()
    expect(allButton()).toHaveFocus()
    wait(JACKPOT_MS - CHEER_MS - SETTLE_MS)
    expect(drawButton()).toHaveTextContent('제2회차 시작하기')
    expect(drawButton()).toHaveFocus()
  })

  it('움직임 줄이기면 통이 움직이지 않고 바로 바뀌고, 두 번 눌러도 뽑히지 않는다', () => {
    reduceMotion()
    open({ tickets: 2, box: LAST_S })
    press1st()
    press()
    wait(500)
    press()
    wait(CHEER_MS)
    wait(SETTLE_MS)
    expect(drawButton()).toHaveTextContent('제2회차 시작하기')
    wait(SETTLE_MS)
    press()
    wait(0)
    expect(swapJars().in).toBe(50)
    press()
    expect(saved().tickets).toBe(1)
    wait(500)
    expect(drawButton()).toHaveTextContent(/^돌리기$/)
    expect(figures()).toEqual(['1장', '500/500'])
  })

  it('안내를 보는 동안 다른 탭에서 처음부터 다시 시작하면 처음 모습으로 돌아간다', () => {
    drawLastS(2)
    const fresh = JSON.stringify({ ...createInitialState(FULL_BOX), nickname: '회원1', tickets: 1 })
    act(() => {
      localStorage.setItem(STORAGE_KEY, fresh)
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY, newValue: fresh }))
    })
    wait(0)
    expect(main().queryByText(/모두 나왔어요/)).not.toBeInTheDocument()
    expect(drawButton()).toHaveTextContent(/^돌리기$/)
    expect(figures()).toEqual(['1장', '500/500'])
  })
})

describe('뽑기권을 다 쓴 뒤의 마무리 (Task 19) [확정 2026-12-22]', () => {
  const received = (id: string, resultAt: string, ticketsAwarded: number) => ({
    id,
    eventId: 'basic',
    paidAt: '2026-12-20T01:00:00.000Z',
    appliedAt: '2026-12-20T01:01:00.000Z',
    alleyName: '○○볼링장',
    headcount: 1,
    resultAt,
    scenarioId: 'all-best',
    ticketsAwarded,
  })

  it('이번에 받은 뽑기권으로 뽑은 상품만 등급별로 모아 보여 주고, 마지막 상품 카드도 남아 있다', () => {
    let n = 0
    // 한 장마다 캡슐 색, 기록 이름표, 뽑기: B → C
    const values = [0.5, 0.5, VALUE[3], 0.5, 0.5, VALUE[4]]
    vi.spyOn(Math, 'random').mockImplementation(() => values[n++] ?? VALUE[4])
    open({
      tickets: 2,
      // 지난번 참여에서 뽑은 기록 두 개는 세지 않는다
      participations: [received('p1', '2026-12-20T02:00:00.000Z', 2), received('p2', '2026-12-20T04:00:00.000Z', 2)],
      draws: [record(1), record(2)],
    })
    n = 0
    tap()
    expect(summary()).not.toBeInTheDocument()
    expect(main().getByRole('link', { name: '내 상품함 보기' })).toBeInTheDocument()
    tap()
    expect(summary()).toHaveTextContent('이번에 뽑은 캡슐 2개')
    expect(summaryCounts()).toEqual(['S등급 0개', 'A등급 0개', 'B등급 1개', 'C등급 1개'])
    expect(result()).toHaveTextContent('내 4번째 캡슐')
    expect(main().queryByText(/뽑기권이 없어요/)).not.toBeInTheDocument()
  })

  it('"내 상품함 보기"가 먼저, "다시 참여하기"는 이벤트 상세로 간다', async () => {
    open({ tickets: 1 })
    tap()
    wait(SETTLE_MS)
    const links = within(summary()!).getAllByRole('link')
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['내 상품함 보기', ROUTES.my.path],
      ['다시 참여하기', ROUTES.eventDetail.path],
    ])
    await userEvent.click(links[1])
    expect(address()).toBe(ROUTES.eventDetail.path)
  })

  it('막 나타난 0.5초 동안은 눌리지 않고, 뽑기 버튼에 있던 키보드 위치를 이어받는다', () => {
    open({ tickets: 1 })
    drawButton().focus()
    tap()
    expect(summary()).toHaveAttribute('inert')
    wait(SETTLE_MS)
    expect(summary()).not.toHaveAttribute('inert')
    expect(summary()).toHaveFocus()
    // 마지막 상품을 알리던 말이 끊겨도, 옮겨 온 자리에서 상품과 개수를 함께 읽는다
    expect(summary()).toHaveAccessibleDescription(expect.stringContaining(`내 1번째 캡슐 ${saved().draws[0].prizeName}`))
    expect(summary()).toHaveAccessibleDescription(/이번에 뽑은 캡슐 1개 S등급 0개/)
    // 손가락으로 뽑았으면 옮기지 않는다
    open({ tickets: 1 })
    tap()
    wait(SETTLE_MS)
    expect(document.body).toHaveFocus()
  })

  it('여러 장을 손으로 연 뒤에도, 키보드 위치가 옮겨 온 자리에서 마지막 상품을 함께 읽는다', () => {
    open({ tickets: 2 })
    pour()
    fireEvent.click(capsuleButton(1))
    wait(TRAY_OPEN_MS)
    drawButton().focus()
    fireEvent.click(capsuleButton(2))
    wait(TRAY_OPEN_MS)
    wait(0)
    wait(SETTLE_MS)
    wait(SETTLE_MS)
    expect(summary()).toHaveFocus()
    expect(summary()).toHaveAccessibleDescription(expect.stringContaining(`2번째 캡슐, `))
    expect(summary()).toHaveAccessibleDescription(expect.stringContaining(saved().draws[1].prizeName))
    expect(summary()).toHaveAccessibleDescription(/이번에 뽑은 캡슐 2개/)
  })

  it('마지막 뽑기권에서 S등급이 나오면 폭죽이 끝난 뒤에 나온다', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    open({ tickets: 1 })
    tap(CHEER_MS)
    expect(summary()).not.toBeInTheDocument()
    expect(drawButton()).toHaveTextContent('축하하는 중…')
    wait(JACKPOT_MS - CHEER_MS - SETTLE_MS)
    expect(jackpot()).not.toBeInTheDocument()
    expect(summaryCounts()[0]).toBe('S등급 1개')
  })

  it('마지막 뽑기권으로 회차까지 끝나면, 새 회차를 시작한 뒤에 나온다', () => {
    drawLastS(1)
    expect(drawButton()).toHaveTextContent('제2회차 시작하기')
    expect(summary()).not.toBeInTheDocument()
    press()
    wait(SWAP_OUT_MS)
    wait(SWAP_IN_MS)
    expect(figures()).toEqual(['0장', '500/500'])
    expect(summaryCounts()).toEqual(['S등급 1개', 'A등급 0개', 'B등급 0개', 'C등급 0개'])
    // "바꾸는 중…"을 계속 누르던 손이 막 나온 버튼까지 누르지 않게
    expect(summary()).toHaveAttribute('inert')
    wait(SETTLE_MS)
    expect(summary()).not.toHaveAttribute('inert')
    expect(summary()).toHaveAccessibleDescription(/^제2회차를 시작했어요/)
  })

  it('여러 장에서 S등급이 마지막에 열려도, 폭죽이 끝난 뒤에 나온다', () => {
    open({ tickets: 2 })
    let n = 0
    // 캡슐 색 두 개, 기록 이름표, 그다음이 뽑기: C → S (S등급은 아직 남아 있다)
    const values = [0.5, 0.5, 0.5, VALUE[4], 0]
    vi.spyOn(Math, 'random').mockImplementation(() => values[n++] ?? VALUE[4])
    pour()
    fireEvent.click(capsuleButton(1))
    wait(TRAY_OPEN_MS)
    fireEvent.click(capsuleButton(2))
    wait(TRAY_OPEN_MS)
    wait(CHEER_MS)
    wait(0)
    wait(SETTLE_MS)
    expect(jackpot()).toBeInTheDocument()
    expect(summary()).not.toBeInTheDocument()
    wait(JACKPOT_MS - CHEER_MS - SETTLE_MS)
    wait(SETTLE_MS)
    expect(jackpot()).not.toBeInTheDocument()
    expect(summary()).toBeInTheDocument()
  })

  it('새로고침하거나 다시 들어오면 마무리 없이 처음 모습이다', () => {
    open({ tickets: 1 })
    tap()
    expect(summary()).toBeInTheDocument()
    open()
    expect(summary()).not.toBeInTheDocument()
    expect(main().getByText(/뽑기권이 없어요/)).toBeInTheDocument()
    expect(main().getByRole('link', { name: '이벤트 참여하기' })).toBeInTheDocument()
  })
})

describe('새로고침과 다시 들어오기 [확정 2026-12-21]', () => {
  it('새로고침하면 결과 카드 없이 "돌리기"부터 보이고, 뽑은 기록과 뽑기권은 그대로다', () => {
    open({ tickets: 3 })
    tap()
    const before = saved()
    open()
    expect(result()).not.toHaveTextContent('번째 캡슐')
    expect(drawButton()).toHaveTextContent(/^돌리기$/)
    expect(figures()).toEqual(['2장', '499/500'])
    expect(saved()).toEqual(before)
  })

  it('다른 화면에 갔다가 돌아와도 결과 카드가 없고 기록은 그대로다', async () => {
    open({ tickets: 2 })
    tap()
    await userEvent.click(main().getByRole('link', { name: '내 상품함 보기' }))
    expect(address()).toBe(ROUTES.my.path)
    await userEvent.click(screen.getByRole('link', { name: '볼링 캡슐 미션' }))
    await userEvent.click(main().getByRole('link', { name: '뽑으러 가기' }))
    expect(address()).toBe(ROUTES.draw.path)
    expect(result()).not.toHaveTextContent('번째 캡슐')
    expect(saved()).toMatchObject({ tickets: 1 })
    expect(saved().draws).toHaveLength(1)
  })
})

describe('뽑기권이 없을 때 [확정 2026-12-21]', () => {
  it('버튼이 막히고, 진행 중인 참여가 있어도 "이벤트 참여하기"는 이벤트 상세로 간다', async () => {
    open({
      tickets: 0,
      participations: [
        {
          id: 'p1',
          eventId: 'basic',
          paidAt: '2026-12-20T01:00:00.000Z',
          appliedAt: null,
          alleyName: '',
          headcount: 0,
          resultAt: null,
          scenarioId: null,
          ticketsAwarded: 0,
        },
      ],
    })
    expect(drawButton()).toHaveAttribute('aria-disabled', 'true')
    expect(drawButton()).toHaveAccessibleDescription(/뽑기권이 없어요/)
    tap()
    drag(0, 720)
    expect(handleTurn()).toBe('rotate(0deg)')
    expect(saved().draws).toEqual([])
    expect(savedLeft()).toBe(500)
    await userEvent.click(main().getByRole('link', { name: '이벤트 참여하기' }))
    expect(address()).toBe(ROUTES.eventDetail.path)
  })

  it('뽑기권이 있으면 막히지 않고 안내도 없다', () => {
    open({ tickets: 1 })
    expect(drawButton()).toHaveAttribute('aria-disabled', 'false')
    expect(main().queryByText(/뽑기권이 없어요/)).not.toBeInTheDocument()
    expect(main().queryByRole('link', { name: '이벤트 참여하기' })).not.toBeInTheDocument()
  })
})

describe('상품 구성 보기 [확정 2026-12-21]', () => {
  const rows = () =>
    [...screen.getByRole('main').querySelectorAll('.draw-composition tbody tr')].map((tr) =>
      [...tr.children].map((cell) => cell.textContent),
    )

  it('접혀 있다가 누르면 등급별 남은 수량과 지금 확률 4줄, 상품별 확률 링크', async () => {
    open({ tickets: 1 })
    const box = screen.getByRole('main').querySelector('details')!
    expect(box.open).toBe(false)
    await userEvent.click(main().getByText('상품 구성 보기'))
    expect(box.open).toBe(true)
    expect(rows()).toEqual([
      ['S등급', '20/20', '4.0%'],
      ['A등급', '18/18', '3.6%'],
      ['B등급', '154/154', '30.8%'],
      ['C등급', '308/308', '61.6%'],
    ])
    expect(main().getByRole('link', { name: '상품별 확률 보기' })).toHaveAttribute('href', infoPath('probability'))
  })

  it('펼쳐 둔 채 뽑으면 남은 수량과 확률이 바로 바뀐다', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    open({ tickets: 1 })
    await userEvent.click(main().getByText('상품 구성 보기'))
    tap(CHEER_MS)
    expect(rows()[0]).toEqual(['S등급', '19/20', '3.8%'])
    expect(screen.getByRole('main').querySelector('details')!.open).toBe(true)
  })
})

describe('로그인과 다른 탭', () => {
  it('로그인하지 않으면 로그인 화면으로 가고, 로그인하면 돌아온다', async () => {
    open({ nickname: null, tickets: 1 })
    expect(screen.getByRole('heading', { level: 1, name: LOGIN_HEADING })).toBeInTheDocument()
    await userEvent.type(screen.getByRole('textbox'), '회원1')
    await userEvent.click(screen.getByRole('checkbox', { name: /모두 동의/ }))
    await userEvent.click(screen.getByRole('button', { name: '시작하기' }))
    expect(address()).toBe(ROUTES.draw.path)
    expect(figures()[0]).toBe('1장')
  })

  it('다른 탭에서 뽑기권을 다 썼으면 이 탭에서 눌러도 더 뽑히지 않는다', () => {
    open({ tickets: 1 })
    const other = { ...saved(), tickets: 0, draws: [record(1)] }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(other))
    press()
    // 기록이 생기지 않았으니 연출도 하지 않는다
    expect(capsule()).not.toBeInTheDocument()
    expect(saved()).toEqual(other)
    expect(result()).not.toHaveTextContent('번째 캡슐')
    expect(drawButton()).toHaveAttribute('aria-disabled', 'true')
  })

  it('다른 탭에서 뽑으면 이 탭의 숫자도 따라 바뀐다', () => {
    open({ tickets: 2 })
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved(), tickets: 1, draws: [record(1)] }))
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY })))
    expect(figures()[0]).toBe('1장')
  })
})
