// Task 10 완료 확인: 4장을 뽑으면 남은 캡슐 496개와 당첨 상품 4개가 보인다. 2장을 뽑고 새로고침하면 앞의 결과 2개와 남은 2장이 그대로다.
// 결과 화면은 '처음으로'를 누르거나 상품을 모두 줄 때까지 남는다 (상품을 줄 때는 TwoScreens.test).
// Task 14 완료 확인: 레버와 버튼 모두로 캡슐이 떨어진다. 연출 중 여러 번 눌러도 1장만 줄어든다.
// Task 15 완료 확인: 저장된 결과와 화면의 상품이 같다. 캡슐은 눌러야 열리고, 한꺼번에 뽑은 캡슐은 하나씩 또는 모두 연다.
// Task 16 완료 확인: 등급마다 이펙트가 다르다. 1등은 “대박!” 뒤에 상품이 나오고, 이펙트가 끝난 뒤 새 회차 안내로 이어진다.
import { act, createEvent, fireEvent, screen, within } from '@testing-library/react'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_10, PRIZES_500, pickFirst, pickLast } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { openWindow, sync } from '../../tests/windows'
import { SETTLE_MS } from '../components/useSettled'
import { countAll } from '../domain/capsule'
import { openNextRound } from '../domain/event'
import {
  acceptEntry,
  addEntry,
  closeResult,
  drawForEntry,
  drawRest,
  judgeAndStart,
  judgeEntry,
  moveLane,
  startDrawing,
} from '../domain/entry'
import { givePrizes } from '../domain/payout'
import type { AppState, Prize } from '../domain/types'
import { TRAY_POUR_MS, TRAY_SPREAD_MS } from '../effects/CapsuleTray'
import { CHEER_MS, JACKPOT_PIECES, TRAY_PIECES, WIN_PIECES } from '../effects/confetti'
import type { Piece } from '../effects/confetti'
import { CAPSULE_OPEN_MS, CAPSULE_STOP_MS } from '../effects/GachaMachine'
import capsuleCss from '../effects/capsule.css?raw'
import gachaCss from '../effects/gacha.css?raw'
import trayCss from '../effects/tray.css?raw'
import { TRAY_OPEN_MS } from '../effects/useTray'
import winCss from '../effects/win.css?raw'
import indexCss from '../index.css?raw'
import { IN_USE_KEY } from '../storage/inUse'
import { STORAGE_KEY, saveState } from '../storage/store'

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  // 따로 정하지 않으면 목록 맨 끝 상품(4등 총점 + 핸디)이 나온다
  vi.spyOn(Math, 'random').mockImplementation(pickLast)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const PASS = { passed: true, succeeded: [[]], teamSucceeded: [] }
/** 혼자 온 볼러가 tickets 장을 받아 뽑는 중. 따로 정하지 않으면 첫 팀은 11번 레인, 다음 팀은 12번 레인에서 쳤다 */
function drawing(tickets: number, prizes: readonly Prize[] = PRIZES_500, state?: AppState, lane?: number): AppState {
  const setup = { ...SETUP, baseDraws: tickets }
  const added = addEntry(state ? { ...state, setup } : openEvent(prizes, setup), [[]], NOW)!
  const no = added.entries.at(-1)!.no
  return judgeAndStart(acceptEntry(added, no, lane ?? no + 10)!, no, PASS)!
}
/** 같은 레인에서 친 다른 팀(2명)이 신청한 시각: 오후 6:05 */
const LATER = '2026-12-16T09:05:00.000Z'

let go: (to: string) => void
function Go() {
  const navigate = useNavigate()
  useEffect(() => {
    go = (to) => void navigate(to)
  }, [navigate])
  return null
}
const open = (path = '/draw') => {
  const view = openWindow(path, <Go />)
  toDraw()
  return view
}
/** 뽑기권을 알리는 화면이 나와 있으면 읽고 뽑기 화면으로 간다 */
const toDraw = () => {
  const next = screen.queryByRole('button', { name: '뽑으러 가기' })
  if (!next) return
  fireEvent.click(next)
  // 한 번 더 누른 손이 뽑기 버튼에 닿지 않게 잠깐 막아 둔 동안
  wait(500)
}
const show = (state: AppState, path?: string) => {
  expect(saveState(state)).toBe(true)
  return open(path)
}

const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const entry = (no: number) => saved().entries.find((e) => e.no === no)
const title = () => screen.getByRole('heading', { level: 1 }).textContent
/** 운영자용 창에서 저장한 것처럼 기록을 바꾸고 알린다 */
const otherSaves = (state: AppState | null) => {
  expect(state).not.toBeNull()
  expect(saveState(state!)).toBe(true)
  sync()
}
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const ONE = '한 장 뽑기'
const REST = /한꺼번에 뽑기$/
/** 시간을 보낸다. 화면이 바뀌며 새로 시작하는 기다림도 이어지게 0.1초씩 나눠 보낸다 */
const wait = (ms: number) => {
  for (let t = 0; t < ms; t += 100) act(() => vi.advanceTimersByTime(100))
}
const press = (name: string | RegExp) => void fireEvent.click(button(name), { detail: 1 })
/** 마우스로 한 자리를 이어서 누른다. 빠르게 이어지면 브라우저가 detail 을 2, 3…으로 센다 */
const tap = (name: string | RegExp, detail: number) => {
  const at = { clientX: 300, clientY: 700 }
  fireEvent.pointerDown(button(name), at)
  fireEvent.click(button(name), { ...at, detail })
}
const OPEN = '캡슐 열기'
const OPEN_ALL = '모두 열기'
/** 누른 때부터 캡슐이 기계 앞에 멈출 때까지 */
const STOP = 2000
/** 캡슐을 누른 때부터 상품 카드가 나올 때까지 */
const CARD = 2000
/** 1등: 상품보다 먼저 “대박!”이 떠 있는 시간과, 상품이 나온 뒤 폭죽이 끝날 때까지 */
const CHEER = 1000
const FIREWORKS = 2200
/** 카드가 나온 뒤 다음 장을 뽑을 수 있을 때까지 */
const NEXT = 500
/** 한 장 뽑아 열고, 상품 카드가 나올 때까지 기다린다 */
const drawToCard = () => {
  press(ONE)
  wait(STOP)
  press(OPEN)
  wait(CARD)
}
/** 한 장 뽑고, 다음 장을 뽑을 수 있을 때까지 기다린다 */
const drawOne = () => {
  drawToCard()
  wait(NEXT)
}
/** 마지막 상품을 보여 준 뒤 결과 화면으로 넘어갈 때까지 */
const LAST_CARD = 1500
/** 마지막 한 장을 뽑고 결과 화면까지 간다 */
const drawLast = () => {
  drawToCard()
  wait(LAST_CARD)
}
/** 한꺼번에 뽑을 때 기계가 흔들리는 시간과, 캡슐들이 쏟아져 놓일 때까지 */
const SHAKE = 900
const POUR = 900
/** 쏟아진 캡슐 하나를 여는 시간 */
const POP = 800
/** 한꺼번에 뽑아 캡슐들이 놓일 때까지 */
const pour = () => {
  press(REST)
  wait(SHAKE + POUR)
}
/** 한꺼번에 뽑아 모두 열고 결과 화면까지 간다 */
const drawAll = () => {
  pour()
  press(OPEN_ALL)
  toResult()
}
/** 결과 화면이 나올 때까지 기다린다 */
const toResult = () => {
  for (let i = 0; i < 200 && title()?.includes('캡슐 뽑기'); i++) wait(100)
}
/** 쏟아진 캡슐들. 아직 닫혀 있으면 '닫힘' */
const tray = () =>
  [...document.querySelectorAll('.tray-cell')].map((c) => c.querySelector('.tray-prize')?.textContent ?? '닫힘')
/** 쏟아진 캡슐들의 색 */
const trayColors = () => [...document.querySelectorAll('.tray-cell .capsule-box')].map((c) => c.getAttribute('data-color'))
/** 기계 앞 캡슐이 열릴 때의 빛 */
const light = () => document.querySelector('.gacha-capsule .capsule-box')?.getAttribute('style')
/** 화면 가득 나오는 1등 이펙트 */
const jackpot = () => document.querySelector('.jackpot')
/** 열린 캡슐 둘레에 이펙트가 나오는 등급들 */
const wins = () => [...document.querySelectorAll('[data-win]')].map((w) => w.getAttribute('data-win'))
/** 다음에 나올 상품의 등급을 정한다. 남은 캡슐 중 몇 번째를 고를지가 무작위 값이다 */
const nextGrade = (grade: 1 | 2 | 3 | 4) =>
  void vi.mocked(Math.random).mockImplementationOnce({ 1: pickFirst, 2: () => 0.05, 3: () => 0.1, 4: pickLast }[grade])
/** 기계나 쏟아진 캡슐 위의 안내 */
const hint = () => document.querySelector('.draw-hint')?.textContent
/** 화면 읽기 프로그램에 알리는 말 */
const said = () => screen.getByRole('status').textContent
const machine = () => document.querySelector('.gacha') as HTMLElement
const lever = () => document.querySelector('.gacha-lever') as HTMLElement
/** 기계 앞에 겹쳐 보여 주는 방금 나온 상품. 없으면 '' */
const latest = () => document.querySelector('.gacha-result')?.textContent
const tickets = () => screen.getByText('남은 뽑기', { exact: true }).textContent
/** 접어 둔 두 칸을 펼친다 */
const unfold = () => {
  for (const b of screen.getAllByRole('button', { expanded: false })) fireEvent.click(b)
}
const list = () => screen.queryAllByRole('listitem').map((li) => li.textContent)
/** 결과 화면에서 크게 보여 주는 1등 */
const big = () => [...document.querySelectorAll('.draw-list-big')].map((li) => li.textContent)
/** 접어 둔 칸의 제목. 접혀 있어도 보인다 */
const capsules = () => screen.getByRole('button', { name: /남은 캡슐/ }).textContent
const drawnCount = () => screen.getByRole('button', { name: /^뽑은 상품/ }).textContent
/** 기기에서 동작 줄이기를 켠다 */
const reduceMotion = () =>
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: query === '(prefers-reduced-motion: reduce)' }))
const rows = () =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .slice(1)
    .map((r) => r.textContent)

const LAST = '총점 + 핸디'
const FIRST = PRIZES_500[0].name

describe('뽑는 중', () => {
  it('뽑기 전에는 레인 번호, 남은 장수, 기계, 누르는 방법이 보이고, 남은 캡슐과 뽑은 상품은 접혀 있다 [확정 2026-12-22]', () => {
    show(drawing(4))
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(tickets()).toBe('남은 뽑기 4장')
    expect(machine()).toHaveClass('gacha--ready')
    // 레버는 '한 장 뽑기'와 같은 일을 하므로 화면 읽기 프로그램에는 버튼만 읽어 준다
    expect(lever().closest('[aria-hidden="true"]')).toBeInTheDocument()
    expect(latest()).toBe('')
    expect(screen.getByText('레버를 누르면 캡슐이 나와요. 모든 캡슐에 상품이 있어요.')).toBeInTheDocument()
    expect(capsules()).toBe('제1회차 남은 캡슐 500/500펼치기')
    expect(drawnCount()).toBe('뽑은 상품 0개펼치기')
    expect(screen.queryByRole('table')).not.toBeInTheDocument()

    unfold()
    expect(rows()).toEqual(['1등11/112.2%', '2등18/183.6%', '3등154/15430.8%', '4등317/31763.4%'])
    expect(screen.getByText('아직 뽑은 상품이 없어요.')).toBeInTheDocument()
  })

  it('한 장을 뽑으면 나온 상품이 기계 앞에 크게 보이고, 목록·남은 장수·남은 캡슐·확률이 함께 바뀐다', () => {
    show(drawing(4))
    unfold()
    drawOne()
    expect(latest()).toBe(`4등 1번째 캡슐${LAST}남은 뽑기 3장`)
    expect(screen.getByRole('status')).toHaveTextContent(LAST)
    vi.mocked(Math.random).mockImplementation(pickFirst)
    press(ONE)
    // 다음 장을 뽑으면 앞의 상품 카드는 바로 사라진다 [확정 2026-12-22]
    expect(latest()).toBe('')
    wait(STOP)
    press(OPEN)
    // 빛은 앞에 뽑은 것이 아니라 이번에 나온 상품의 등급 색
    expect(light()).toContain('--light: var(--grade1)')
    wait(CARD + CHEER + NEXT)
    expect(latest()).toBe(`1등 2번째 캡슐${FIRST}남은 뽑기 2장`)
    // 방금 뽑은 것이 맨 위. 펼쳐 둔 칸은 뽑아도 펼쳐져 있다
    expect(list()).toEqual([`2번째 1등 ${FIRST}`, `1번째 4등 ${LAST}`])
    expect(capsules()).toBe('제1회차 남은 캡슐 498/500접기')
    expect(drawnCount()).toBe('뽑은 상품 2개접기')
    expect(rows()).toEqual(['1등10/112.0%', '2등18/183.6%', '3등154/15430.9%', '4등316/31763.5%'])
  })

  it('이번 회차에 없는 등급은 줄을 만들지 않는다', () => {
    show(drawing(2, PRIZES_10))
    unfold()
    expect(rows()).toEqual(['1등3/330.0%', '4등7/770.0%'])
  })

  it('2장을 뽑고 새로고침하면 앞의 결과 2개와 남은 2장이 그대로고, 이어서 뽑는다', () => {
    const first = show(drawing(4))
    unfold()
    drawOne()
    drawOne()
    const before = [latest(), list(), rows()]
    first.unmount()
    // 기기를 껐다 켜면 첫 화면 주소로 열린다
    open('/')
    unfold()
    wait(SETTLE_MS)
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(tickets()).toBe('남은 뽑기 2장')
    expect([latest(), list(), rows()]).toEqual(before)
    drawOne()
    expect(list()).toHaveLength(3)
    expect(entry(1)).toMatchObject({ status: 'drawing', drawn: 3 })
  })

  it('엔터를 누르고 있어도 더 뽑지 않는다', () => {
    show(drawing(4))
    const held = createEvent.keyDown(button(ONE), { key: 'Enter', repeat: true })
    fireEvent(button(ONE), held)
    expect(held.defaultPrevented).toBe(true)
    const once = createEvent.keyDown(button(ONE), { key: 'Enter' })
    fireEvent(button(ONE), once)
    expect(once.defaultPrevented).toBe(false)
  })

  it('한 장 남으면 한꺼번에 뽑기는 사라지고 한 장 뽑기만 남는다', () => {
    show(drawing(2))
    expect(button('남은 2장 한꺼번에 뽑기')).toBeInTheDocument()
    drawOne()
    expect(screen.queryByRole('button', { name: REST })).not.toBeInTheDocument()
    expect(button(ONE)).toBeInTheDocument()
  })

  it('16자보다 긴 상품 이름은 조금 작게 적는다', () => {
    const named = (length: number) => [{ id: 'long', name: '가'.repeat(length), grade: 4 as const, quantity: 9 }]
    const small = '.draw-prize-name--long'
    // 1등이 없는 통은 열 수 없으므로 1등 1개를 함께 넣는다
    const first = { id: 'one', name: '볼', grade: 1 as const, quantity: 1 }
    const view = show(drawing(3, [first, ...named(16)]))
    drawOne()
    expect(document.querySelector(small)).toBeNull()
    view.unmount()
    show(drawing(3, [first, ...named(17)]))
    drawOne()
    expect(document.querySelector(small)).toHaveTextContent('가'.repeat(17))
  })

  it('제목에는 이 팀이 친 레인 번호를 적는다. 그 레인에 남아 있던 앞 팀을 취소했으면 신청한 시각은 적지 않는다', () => {
    // 말없이 돌아간 2명이 볼링 중으로 남아 있던 17번 레인에 이 팀을 접수했다
    const left = acceptEntry(addEntry(openEvent(), [[], []], NOW)!, 1, 17)!
    show(drawing(2, PRIZES_500, left, 17))
    expect(entry(1)).toMatchObject({ status: 'cancelled', lane: 17 })
    expect(title()).toBe('17번 레인 캡슐 뽑기')
    pour()
    expect(title()).toBe('17번 레인 캡슐 뽑기')
    press(OPEN_ALL)
    toResult()
    expect(title()).toBe('뽑기를 마쳤어요 17번 레인')
  })

  it('같은 레인에서 친 다른 팀에 할 일이 남았으면 뽑는 화면의 제목에도 신청한 시각과 몇 명인지 적는다', () => {
    show(acceptEntry(addEntry(drawing(4, PRIZES_500, undefined, 17), [[], []], LATER)!, 2, 17)!)
    expect(title()).toBe('17번 레인 캡슐 뽑기 오후 6:00에 신청한 1명')
    pour()
    expect(title()).toBe('17번 레인 캡슐 뽑기 오후 6:00에 신청한 1명')
  })

  it('뽑는 사이에 다음 팀을 그 레인에 접수해도 제목은 그대로다. 줄이 늘면 기계와 버튼이 손가락 밑에서 밀린다', () => {
    show(drawing(4, PRIZES_500, undefined, 17))
    drawOne()
    otherSaves(acceptEntry(addEntry(saved(), [[], []], LATER)!, 2, 17))
    expect(title()).toBe('17번 레인 캡슐 뽑기')
  })
})

describe('캡슐 기계와 레버 (Task 14)', () => {
  type Point = [number, number]
  /** 레버(100×100)에 닿은 손가락 하나의 움직임. at 은 처음 닿은 때부터 지난 시간(밀리초) */
  const finger = (
    type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel',
    [clientX, clientY]: Point,
    { at = 300, ...init }: PointerEventInit & { at?: number } = {},
  ) => {
    vi.spyOn(lever(), 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 100, height: 100 } as DOMRect)
    const e = createEvent[type](lever(), { isPrimary: true, pointerId: 1, button: 0, clientX, clientY, ...init })
    Object.defineProperty(e, 'timeStamp', { value: 1000 + at })
    fireEvent(lever(), e)
  }
  /** 레버를 잡고 path 를 따라 움직인 뒤 뗀다. 태블릿처럼 '누름'은 따로 오지 않는다 */
  const drag = (path: Point[], { ms = 300, ...init }: PointerEventInit & { ms?: number } = {}) => {
    finger('pointerDown', path[0], { at: 0, ...init })
    for (const p of path.slice(1)) finger('pointerMove', p, { at: ms / 2, ...init })
    finger('pointerUp', path.at(-1)!, { at: ms, ...init })
  }
  /** 위에서 오른쪽을 지나 아래로 반 바퀴 */
  const TURN: Point[] = [[50, 10], [90, 50], [50, 90]]

  it.each([
    ['버튼', () => press(ONE)],
    ['레버', () => void fireEvent.click(lever())],
  ])('%s을(를) 누르면 레버가 돌고 캡슐이 나와 2초 뒤에 기계 앞에 멈춘다', (_, start) => {
    show(drawing(4))
    start()
    // 결과는 누른 순간 저장된다
    expect(saved().draws).toHaveLength(1)
    expect(machine()).toHaveClass('gacha--running')
    expect(lever().querySelector('.lever-spin')).toBeInTheDocument()
    // 배출구로 떨어지는 캡슐과 기계 앞으로 굴러 나오는 캡슐
    expect(document.querySelector('.gacha-drop')).toBeInTheDocument()
    expect(document.querySelector('.gacha-capsule')).toBeInTheDocument()
    // 누를 수 없는 동안에는 도는 방향 화살표를 감춘다
    expect(lever()).toHaveAttribute('data-disabled', 'true')
    // 캡슐이 나오는 동안의 말 [확정 2026-12-24]
    expect(hint()).toBe('두근두근 캡슐을 뽑고 있어요')
    expect(document.querySelector('.draw-hint--machine')!.compareDocumentPosition(machine())).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(latest()).toBe('')
    wait(STOP - 100)
    expect(machine()).toHaveClass('gacha--running')
    wait(100)
    expect(machine()).toHaveClass('gacha--waiting')
    expect(document.querySelector('.gacha-capsule')).toBeInTheDocument()
  })

  it('레버를 잡고 돌리는 시늉을 해도 누른 것과 같다', () => {
    show(drawing(4))
    drag(TURN)
    expect(entry(1)?.drawn).toBe(1)
    // 마우스는 뗀 뒤에 '누름'이 한 번 더 온다
    fireEvent.click(lever())
    expect(entry(1)?.drawn).toBe(1)
  })

  it.each<[string, Point[]]>([
    ['왼쪽으로 반 바퀴', [[50, 10], [10, 50], [50, 90]]],
    ['오른쪽에서 짧게', [[78, 22], [90, 50], [78, 78]]],
    ['왼쪽에서 짧게', [[22, 78], [10, 50], [22, 22]]],
    ['처음 자리까지 한 바퀴', [[50, 10], [90, 50], [50, 90], [10, 50], [50, 10]]],
    ['누르다가 조금 미끄러지며', [[60, 60], [62, 72]]],
  ])('%s 돌려도 뽑는다', (_, path) => {
    show(drawing(4))
    drag(path, { ms: 120 })
    expect(entry(1)?.drawn).toBe(1)
  })

  it('엄지와 검지로 잡고 돌려도 1장을 뽑는다', () => {
    show(drawing(4))
    const second = { isPrimary: false, pointerId: 2 }
    finger('pointerDown', [50, 10], { at: 0 })
    finger('pointerDown', [50, 90], { at: 20, ...second })
    finger('pointerUp', [10, 50], second)
    expect(entry(1)?.drawn).toBe(0)
    finger('pointerUp', [90, 50])
    expect(entry(1)?.drawn).toBe(1)
  })

  it('레버를 0.4초 넘게 누르고 있다가 떼어도 뽑는다. 짧게 누른 것은 브라우저가 보내는 누름을 기다린다', () => {
    show(drawing(4))
    drag([[50, 50], [52, 52]], { ms: 390 })
    expect(entry(1)?.drawn).toBe(0)
    drag([[50, 50], [52, 52]], { ms: 400 })
    expect(entry(1)?.drawn).toBe(1)
  })

  it.each<[string, () => void]>([
    ['화면을 밀려고 곧게 쓸어내리면', () => drag([[50, 10], [60, 60], [55, 110]])],
    ['비스듬히 곧게 쓸어내리면', () => drag([[35, 5], [47, 50], [60, 98]])],
    ['가운데를 비켜 곧게 쓸어올리면', () => drag([[70, 100], [82, 50], [78, 5]])],
    ['레버 밖으로 끌고 나가서 떼면', () => drag([[50, 10], [90, 50], [300, 10]])],
    ['마우스 오른쪽 버튼이면', () => drag(TURN, { button: 2 })],
    ['두 번째 손가락만 움직이면', () => drag(TURN, { isPrimary: false })],
    [
      '곧게 쓸어내리는 동안 다른 손가락이 옆으로 움직이면',
      () => {
        finger('pointerDown', [50, 10], { at: 0 })
        finger('pointerMove', [95, 50], { isPrimary: false, pointerId: 2 })
        finger('pointerUp', [50, 100])
      },
    ],
    [
      '브라우저가 화면을 밀기 시작하면',
      () => {
        finger('pointerDown', [50, 10], { at: 0 })
        finger('pointerCancel', [50, 20])
        finger('pointerUp', [90, 50])
      },
    ],
    [
      '마우스로 누른 채 밖으로 나갔다가 다른 곳에서 뗀 뒤 다시 들어오면',
      () => {
        finger('pointerDown', [50, 10], { at: 0 })
        fireEvent.pointerLeave(lever(), { pointerId: 1 })
        finger('pointerUp', [90, 50])
      },
    ],
  ])('%s 뽑지 않는다', (_, gesture) => {
    show(drawing(4))
    gesture()
    expect(entry(1)?.drawn).toBe(0)
    drag(TURN)
    expect(entry(1)?.drawn).toBe(1)
  })

  it('레버를 오래 눌러도 브라우저 메뉴가 뜨지 않는다', () => {
    show(drawing(4))
    expect(fireEvent.contextMenu(lever())).toBe(false)
  })

  it('연출 중에 잡은 레버를 연출이 끝난 뒤에 떼면 뽑지 않는다', () => {
    show(drawing(4))
    press(ONE)
    finger('pointerDown', [50, 50], { at: 0 })
    wait(STOP)
    press(OPEN)
    wait(CARD + NEXT)
    finger('pointerUp', [50, 50], { at: STOP + CARD + NEXT })
    expect(entry(1)?.drawn).toBe(1)
  })

  it('캡슐을 열 때까지는 상품을 짐작할 수 없게 뽑기 전 수량과 목록을 보여 준다', () => {
    show(drawing(4))
    unfold()
    vi.mocked(Math.random).mockImplementation(pickFirst)
    const before = rows()
    const same = () => {
      expect(rows()).toEqual(before)
      expect(capsules()).toContain('500/500')
      expect(drawnCount()).toContain('0개')
      expect(document.body).not.toHaveTextContent(FIRST)
    }
    press(ONE)
    expect(tickets()).toBe('남은 뽑기 3장')
    same()
    wait(STOP)
    same()
    // 빛의 색도 열기 시작해야 드러난다
    expect(document.querySelector('[style*="--light"]')).toBeNull()
    press(OPEN)
    wait(CARD - 100)
    same()
    // “대박!”이 떠 있는 동안에도
    wait(CHEER)
    same()
    wait(100)
    expect(rows()).not.toEqual(before)
    expect(capsules()).toContain('499/500')
    expect(tickets()).toBe('남은 뽑기 3장')
    expect(list()).toEqual([`1번째 1등 ${FIRST}`])
  })

  it('나오는 캡슐의 색은 등급과 상관없는 5가지 색에서 무작위로 고른다', () => {
    const colorOf = (random: number) => {
      vi.mocked(Math.random).mockReturnValue(random)
      const view = show(drawing(4))
      press(ONE)
      const color = document.querySelector('.gacha-capsule .capsule-box')?.getAttribute('data-color')
      // 뚜껑과 몸, 배출구로 떨어지는 작은 캡슐까지 모두 그 색이다
      const stops = [...document.querySelectorAll('.gacha-capsule stop')].map((s) => s.getAttribute('stop-color') ?? '')
      expect(new Set(stops.join().match(/--capsule-\d/g))).toEqual(new Set([`--capsule-${color}`]))
      expect(document.querySelector('.gacha-drop path')?.getAttribute('fill')).toMatch(new RegExp(`color${color}\\)$`))
      view.unmount()
      return color
    }
    expect([0, 0.2, 0.4, 0.6, 0.999].map(colorOf)).toEqual(['1', '2', '3', '4', '5'])
  })

  it('연출 중에는 레버와 버튼을 여러 번 눌러도 1장만 줄어든다. 상품이 나오고 0.5초가 지나면 다시 뽑는다', () => {
    show(drawing(4))
    press(ONE)
    const hammer = () => {
      fireEvent.click(lever())
      for (const name of [REST, /^(한 장 뽑기|뽑는 중…|여는 중…)$/]) {
        expect(button(name)).toHaveAttribute('aria-disabled', 'true')
        press(name)
      }
    }
    const keepPressing = (ms: number) => {
      for (let t = 0; t < ms; t += 100) {
        hammer()
        wait(100)
      }
    }
    keepPressing(STOP)
    // 멈춘 캡슐이 기다리는 동안 레버와 '한꺼번에 뽑기'는 눌리지 않는다
    fireEvent.click(lever())
    press(REST)
    press(OPEN)
    keepPressing(CARD + NEXT)
    expect(entry(1)?.drawn).toBe(1)
    expect(saved().draws).toHaveLength(1)
    expect(button(ONE)).not.toHaveAttribute('aria-disabled')
    fireEvent.click(lever())
    expect(entry(1)?.drawn).toBe(2)
    expect(countAll(saved().box!.prizes, saved().box!.remaining)).toBe(498)
  })

  it('화면이 다시 그려지기 전에 두 번 눌려도 1장만 줄어든다', () => {
    show(drawing(4))
    act(() => {
      button(ONE).click()
      lever().dispatchEvent(new MouseEvent('click', { bubbles: true }))
      button(REST).click()
    })
    expect(entry(1)?.drawn).toBe(1)
  })

  it('통에 그린 캡슐은 처음 합계에 맞춰 줄어든다', () => {
    const balls = () => document.querySelectorAll('.gacha-ball').length
    const remainingOf = (left: number): AppState => {
      const state = drawing(4)
      const box = state.box!
      let rest = left
      const remaining = Object.fromEntries(box.prizes.map((p) => {
        const n = Math.min(rest, p.quantity)
        rest -= n
        return [p.id, n]
      }))
      return { ...state, box: { ...box, remaining } }
    }
    for (const [state, count] of [
      [drawing(4), 30],
      [remainingOf(250), 15],
      [remainingOf(1), 1],
      [drawing(4, PRIZES_10), 30],
    ] as const) {
      const view = show(state)
      expect(balls()).toBe(count)
      view.unmount()
    }
  })

  it('펼친 칸을 내려 보던 중에 뽑거나 열어도 기계가 보이게 옮긴다. 처음 열 때와 뽑지 못했을 때는 옮기지 않는다', () => {
    const state = drawForEntry(drawing(4), NOW)!
    const top = vi.spyOn(window, 'scrollTo')
    const into = vi.spyOn(Element.prototype, 'scrollIntoView')
    show(state)
    expect(into).not.toHaveBeenCalled()
    press(ONE)
    expect(top).toHaveBeenCalledWith(0, 0)
    expect(into).toHaveBeenCalledTimes(1)
    expect(into.mock.contexts[0]).toBe(document.querySelector('.draw-machine'))
    press('뽑는 중…')
    wait(STOP)
    expect(into).toHaveBeenCalledTimes(1)
    press(OPEN)
    expect(into).toHaveBeenCalledTimes(2)
    expect(into.mock.contexts[1]).toBe(document.querySelector('.draw-machine'))
    wait(CARD + NEXT)
    expect(into).toHaveBeenCalledTimes(2)
  })

  it.each([/남은 캡슐/, /^뽑은 상품/])('%s 칸을 펼치면 아래 버튼에 가려지지 않게 옮기고, 접을 때는 옮기지 않는다', (name) => {
    show(drawing(4))
    const into = vi.spyOn(Element.prototype, 'scrollIntoView')
    fireEvent.click(button(name))
    expect(into).toHaveBeenCalledTimes(1)
    expect(into.mock.contexts[0]).toBe(button(name).closest('.fold'))
    fireEvent.click(button(name))
    expect(into).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['캡슐이 나오는 중에', () => wait(1000)],
    ['멈춘 캡슐을 열지 않고', () => wait(STOP + 60_000)],
  ])('%s 새로고침하면 연출 없이 저장된 상품을 보여 준다', (_, spend) => {
    const first = show(drawing(4))
    press(ONE)
    spend()
    first.unmount()
    open()
    expect(latest()).toBe(`4등 1번째 캡슐${LAST}남은 뽑기 3장`)
    expect(document.querySelector('.gacha-capsule')).toBeNull()
    expect(button(ONE)).not.toHaveAttribute('aria-disabled')
  })

  it('기기에서 동작 줄이기를 켰으면 떨어지는 모습 없이 0.5초 뒤에 캡슐이 놓이고, 누르면 상품이 바로 나온다', () => {
    reduceMotion()
    show(drawing(4))
    press(ONE)
    expect(document.querySelector('.gacha-drop')).toBeNull()
    expect(document.querySelector('.gacha-capsule')).toBeInTheDocument()
    // 곧바로 사라질 큰 글자는 띄우지 않는다
    expect(hint()).toBe('캡슐을 뽑고 있어요.')
    wait(400)
    expect(machine()).toHaveClass('gacha--running')
    wait(100)
    expect(machine()).toHaveClass('gacha--waiting')
    press(OPEN)
    expect(latest()).toContain(LAST)
    // 상품을 보기 전에 한 장을 더 쓰지 않게 막는 시간은 그대로다
    press(ONE)
    expect(entry(1)?.drawn).toBe(1)
  })

  it('레버가 저절로 돌고, 상품 카드는 레버가 시작하는 높이까지만 내려온다', () => {
    expect(gachaCss).toMatch(/\.gacha--running \.lever-spin \{\s*animation: lever-spin /)
    const [, bottom] = gachaCss.match(/\.gacha-result \{[^}]*\bbottom: ([\d.]+)%/)!
    const [, top] = gachaCss.match(/\.gacha-lever \{[^}]*\btop: ([\d.]+)%/)!
    expect(100 - Number(bottom)).toBeLessThanOrEqual(Number(top))
  })

  it('이펙트는 멈춘 캡슐의 자리와 크기에서 나온다', () => {
    const num = (css: string, name: string, prop: string) => Number(css.match(new RegExp(`\\n${name} \\{[^}]*\\b${prop}: ([\\d.]+)%`))![1]) / 100
    const [, w, h] = gachaCss.match(/\.gacha-machine \{[^}]*aspect-ratio: (\d+) \/ (\d+);/)!
    // 캡슐의 지름과 가운데를 기계 높이로 잰 값
    const size = (num(gachaCss, '\\.gacha-capsule', 'width') * Number(w)) / Number(h)
    const middle = num(gachaCss, '\\.gacha-capsule', 'top') + size / 2
    const [, unit, top] = winCss.match(/\.gacha > \.win \{\s*--unit: calc\(var\(--machine-height\) \* ([\d.]+)\);\s*top: calc\(var\(--machine-height\) \* ([\d.]+)\)/)!
    expect(Number(unit)).toBeCloseTo(size, 2)
    expect(Number(top)).toBeCloseTo(middle, 2)
    // 낮은 화면에서는 아래에서 잰다. 기계를 아래로 미는 화면 높이와 같아야 한다 (gacha.css)
    expect(winCss.match(/@media \(max-height: (\d+)px\) \{\s*\.gacha > \.win/)![1]).toBe(
      gachaCss.match(/@media \(max-height: (\d+)px\) \{[^{]*\.gacha-machine,\s*\.gacha-result \{/)![1],
    )
    const [, bottom] = winCss.match(/bottom: calc\(var\(--machine-height\) \* ([\d.]+)\)/)!
    expect(Number(top) + Number(bottom)).toBeCloseTo(1)
  })

  it('뽑기 화면도 밝고, 어두운 색은 1등의 “대박!” 1초에만 쓴다 [확정 2026-12-24]', () => {
    for (const css of [indexCss, gachaCss, trayCss]) expect(css).not.toMatch(/--stage-|--cheer-bg/)
    expect(winCss).toMatch(/\.jackpot-dim \{[^}]*background: var\(--cheer-bg\);/)
    expect(winCss).toMatch(/\.jackpot-dim \{\s*animation: jackpot-dim calc\(var\(--cheer\) \+ 0\.35s\)/)
    // “대박!”이 떠 있는 1초가 지나면 밝아지기 시작한다
    const [, hold] = winCss.match(/@keyframes jackpot-dim \{[^}]*?([\d.]+)% \{/)!
    expect((Number(hold) / 100) * (CHEER_MS + 350)).toBeCloseTo(CHEER_MS, -1)
    expect(indexCss).not.toMatch(/\.app-frame--stage \{[^}]*background/)
    // 두근거리는 글자는 동작 줄이기를 켜지 않았을 때만 움직인다
    expect(indexCss.match(/animation: draw-thump/g)).toHaveLength(1)
    expect(indexCss).toMatch(/@media \(prefers-reduced-motion: no-preference\) \{\s*\.draw-thump \{\s*animation: draw-thump/)
  })

  it('캡슐이 멈추고 열리는 시간은 스타일에 적힌 시간과 같다', () => {
    const [, move, delay] = gachaCss.match(/gacha-out ([\d.]+)s ([\d.]+)s/)!
    expect((Number(move) + Number(delay)) * 1000).toBeCloseTo(CAPSULE_STOP_MS)
    const openOf = (css: string) => Number(css.match(/--open: ([\d.]+)s/)![1]) * 1000
    expect(openOf(gachaCss)).toBe(CAPSULE_OPEN_MS)
    expect(openOf(trayCss)).toBe(TRAY_OPEN_MS)
    // 닫힌 그림이 사라지는 때와 열린 그림, 이펙트가 나오는 때가 같다
    const handover = [
      ...capsuleCss.matchAll(/animation: (?:capsule-shut|capsule-wait) calc\(var\(--open\) \* ([\d.]+)\)/g),
      ...capsuleCss.matchAll(/animation: (?:capsule-lid|capsule-beam) .*calc\(var\(--open\) \* ([\d.]+)\) backwards/g),
      ...winCss.matchAll(/--split: calc\(var\(--open\) \* ([\d.]+)\)/g),
    ].map((m) => m[1])
    expect(handover).toHaveLength(5)
    expect(new Set(handover).size).toBe(1)
    // 가장 늦은 캡슐까지 다 놓인 뒤에 누를 수 있다
    expect(Number(trayCss.match(/tray-fall ([\d.]+)s/)![1]) * 1000 + TRAY_SPREAD_MS).toBeLessThanOrEqual(TRAY_POUR_MS)
  })

  it('기계 앞의 캡슐과 쏟아진 캡슐은 다른 그림에 가려지지 않고 눌린다', () => {
    // 이 테스트는 화면을 그리지 않아 눌리는 자리를 모르므로, 없으면 눌리지 않는 스타일이 남아 있는지 본다
    expect(gachaCss).toMatch(/\.gacha--waiting \.gacha-capsule,\s*\.gacha-tap \{[^}]*pointer-events: auto/)
    expect(gachaCss).toMatch(/\.gacha-result \{[^}]*pointer-events: none/)
    expect(trayCss).toMatch(/\.tray-open \{[^}]*position: relative/)
  })
})

describe('캡슐 열기 (Task 15)', () => {
  it.each([
    ['캡슐을', () => void fireEvent.click(document.querySelector('.gacha-capsule .capsule-top')!)],
    ['캡슐을 오래', () => expect(fireEvent.contextMenu(document.querySelector('.gacha-capsule .capsule-top')!)).toBe(false)],
    ["'눌러서 열기' 글자를", () => void fireEvent.click(screen.getByText('눌러서 열기'))],
    ["'눌러서 열기' 글자를 오래", () => expect(fireEvent.contextMenu(screen.getByText('눌러서 열기'))).toBe(false)],
    ["'캡슐 열기' 버튼을", () => press(OPEN)],
  ])('멈춘 캡슐은 누를 때까지 기다리고, %s 누르면 2초 뒤에 상품이 나온다 [확정 2026-12-22]', (_, start) => {
    show(drawing(4))
    press(ONE)
    wait(STOP)
    expect(screen.getByText('캡슐이나 버튼을 눌러 열어 보세요.')).toBeInTheDocument()
    expect(said()).toBe('캡슐이 나왔어요. ‘캡슐 열기’를 눌러 주세요.')
    wait(60_000)
    expect(machine()).toHaveClass('gacha--waiting')
    expect(button(OPEN)).not.toHaveAttribute('aria-disabled')
    expect(button(REST)).toHaveAttribute('aria-disabled', 'true')
    start()
    expect(machine()).toHaveClass('gacha--opening')
    expect(screen.getByText('캡슐을 열고 있어요.')).toBeInTheDocument()
    expect(screen.queryByText('눌러서 열기')).not.toBeInTheDocument()
    // 빛은 나온 상품의 등급 색
    expect(document.querySelector('.gacha-capsule .capsule-box')).toHaveAttribute('data-opening', 'true')
    expect(light()).toContain('--light: var(--grade4)')
    wait(CARD - 100)
    expect(latest()).toBe('')
    wait(100)
    expect(machine()).toHaveClass('gacha--shown')
    // 상품 뒤에 닫힌 캡슐이 다시 나타나지 않는다
    expect(document.querySelector('.gacha-capsule .capsule-box')).toHaveAttribute('data-opening', 'true')
    // 화면의 상품이 저장된 결과와 같다
    expect(latest()).toBe(`4등 1번째 캡슐${saved().draws[0].prizeName}남은 뽑기 3장`)
  })

  it('나오는 중인 캡슐은 눌러도 열리지 않고, 여는 중에 또 눌러도 처음부터 다시 열리지 않는다', () => {
    show(drawing(4))
    const capsule = () => document.querySelector('.gacha-capsule')!
    press(ONE)
    wait(STOP - 100)
    fireEvent.click(capsule())
    wait(100)
    expect(machine()).toHaveClass('gacha--waiting')
    fireEvent.click(capsule())
    wait(CARD - 100)
    fireEvent.click(capsule())
    wait(100)
    expect(machine()).toHaveClass('gacha--shown')
  })

  it("'캡슐 열기'는 '한 장 뽑기'와 같은 버튼이라, 누르던 손과 키보드 위치가 그대로다", () => {
    show(drawing(4))
    const main = button(ONE)
    main.focus()
    press(ONE)
    expect(button('뽑는 중…')).toBe(main)
    wait(STOP)
    expect(button(OPEN)).toBe(main)
    press(OPEN)
    expect(button('여는 중…')).toBe(main)
    wait(CARD + NEXT)
    expect(button(ONE)).toBe(main)
    expect(main).toHaveFocus()
  })
})

describe('여러 장 뽑기 (Task 15)', () => {
  it('한꺼번에 뽑으면 캡슐이 장수만큼 쏟아지고, 하나씩 눌러 연다. 모두 열면 1.5초 뒤 결과 화면으로 간다 [확정 2026-12-22]', () => {
    show(drawing(4))
    // 나올 순서: 1등, 4등, 4등, 4등
    vi.mocked(Math.random).mockImplementationOnce(pickFirst)
    press(REST)
    wait(SHAKE)
    expect(screen.getByText('캡슐 4개가 나왔어요')).toBeInTheDocument()
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(tickets()).toBe('남은 뽑기 0장')
    expect(tray()).toEqual(['닫힘', '닫힘', '닫힘', '닫힘'])
    // 떨어지는 동안에는 누르라고 하지 않는다
    expect(hint()).toBe('')
    expect(button('1번째 캡슐 열기')).toHaveAttribute('aria-disabled', 'true')
    // 색은 등급과 상관없이 무작위로 고른다 (이 테스트에서 무작위 값은 늘 마지막 것)
    const colors = Array.from({ length: 4 }, () => '5')
    expect(trayColors()).toEqual(colors)
    // 기계는 위에 작게 남고 [확정 2026-12-29], 접어 둔 칸은 없다. 열기 전에는 상품도 빛의 색도 드러나지 않는다
    const picture = document.querySelector('.tray-machine')!
    expect(picture.compareDocumentPosition(document.querySelector('.tray')!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    expect(picture).toHaveAttribute('aria-hidden', 'true')
    // 기계는 캡슐 개수만큼 작아져 아래 버튼까지 한 화면에 보인다. 1등의 흔들림이 끝난 뒤 다시 작아지지 않게 안쪽만 움직인다
    expect(document.querySelector<HTMLElement>('.tray-stage')!.style.getPropertyValue('--capsules')).toBe('4')
    expect(trayCss).toMatch(/--rows: round\(up, var\(--capsules\) \/ var\(--columns\), 1\)/)
    expect(trayCss).toMatch(/\.tray-machine \.gacha-machine \{[^}]*animation: tray-machine/)
    expect(trayCss).not.toMatch(/\.tray-machine \{[^}]*animation:/)
    expect(screen.queryByText(/남은 캡슐/)).not.toBeInTheDocument()
    expect(document.body).not.toHaveTextContent(FIRST)
    expect(document.querySelector('[style*="--light"]')).toBeNull()

    // 떨어지는 동안에는 열 수 없다
    press('1번째 캡슐 열기')
    press('뽑는 중…')
    wait(POUR)
    expect(tray()).toEqual(['닫힘', '닫힘', '닫힘', '닫힘'])
    expect(screen.getByText('캡슐을 눌러 하나씩 열어 보세요.')).toBeInTheDocument()

    expect(button('1번째 캡슐 열기')).not.toHaveAttribute('aria-disabled')
    vi.mocked(Math.random).mockImplementation(pickFirst)
    press('1번째 캡슐 열기')
    press('1번째 캡슐 열기')
    expect(button('1번째 캡슐 열기')).toHaveAttribute('aria-disabled', 'true')
    wait(POP - 100)
    expect(tray()[0]).toBe('닫힘')
    // 열리기 전에는 소리로도 알리지 않는다
    expect(said()).toBe('')
    wait(100 + CHEER)
    expect(tray()).toEqual([`1등 ${FIRST}`, '닫힘', '닫힘', '닫힘'])
    // 하나를 열어도 나머지 캡슐의 색은 그대로다
    expect(trayColors()).toEqual(colors)
    for (const n of [4, 2, 3]) press(`${n}번째 캡슐 열기`)
    expect(button('여는 중…')).toHaveAttribute('aria-disabled', 'true')
    expect(hint()).toBe('캡슐을 열고 있어요.')
    wait(POP)
    // 화면의 상품이 저장된 결과와 같다
    expect(tray()).toEqual(saved().draws.map((d) => `${d.grade}등 ${d.prizeName}`))
    expect(button('모두 열었어요')).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('곧 뽑은 상품을 모아서 보여 드려요.')).toBeInTheDocument()
    wait(LAST_CARD - 100)
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    wait(100)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(list()).toEqual([`1등 ${FIRST}`, `4등 ${LAST} 3개`])
  })

  it('아무도 열지 않으면 그대로 기다린다', () => {
    show(drawing(3))
    pour()
    wait(60_000)
    expect(tray()).toEqual(['닫힘', '닫힘', '닫힘'])
    expect(button(OPEN_ALL)).not.toHaveAttribute('aria-disabled')
  })

  it("'모두 열기'는 앞에서부터 차례로 하나씩 연다. 그사이 다른 캡슐을 손으로 열어도 된다", () => {
    show(drawing(5))
    pour()
    press('2번째 캡슐 열기')
    wait(POP)
    press(OPEN_ALL)
    expect(button('여는 중…')).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('캡슐을 차례로 열고 있어요.')).toBeInTheDocument()
    const opening = () => [...document.querySelectorAll('.capsule-box')].map((c) => c.getAttribute('data-opening'))
    expect(opening()).toEqual(['true', 'true', 'false', 'false', 'false'])
    press('5번째 캡슐 열기')
    wait(400)
    expect(opening()).toEqual(['true', 'true', 'true', 'false', 'true'])
    wait(400)
    expect(opening()).toEqual(['true', 'true', 'true', 'true', 'true'])
    wait(POP)
    expect(tray()).not.toContain('닫힘')
  })

  it("'한꺼번에 뽑기'를 계속 누르던 손이 같은 자리의 '모두 열기'까지 누르지 않게, 0.9초 동안 손을 멈춰야 눌린다", () => {
    show(drawing(5))
    press(REST)
    wait(SHAKE)
    for (let i = 0; i < 10; i++) {
      press(/^(뽑는 중…|모두 열기)$/)
      wait(300)
    }
    // 캡슐은 손으로 바로 열 수 있다
    press('1번째 캡슐 열기')
    wait(500)
    expect(button(OPEN_ALL)).toHaveAttribute('aria-disabled', 'true')
    expect(tray()).toHaveLength(5)
    expect(document.querySelectorAll('[data-opening="true"]')).toHaveLength(1)
    wait(100)
    expect(button(OPEN_ALL)).not.toHaveAttribute('aria-disabled')
    press(OPEN_ALL)
    expect(document.querySelectorAll('[data-opening="true"]')).toHaveLength(2)
  })

  it("마우스로 빠르게 이어 누르다가 0.6초쯤 쉬고 눌러도 '모두 열기'가 눌리지 않는다", () => {
    show(drawing(5))
    tap(REST, 1)
    for (let i = 2; i <= 6; i++) {
      wait(300)
      tap(tray().length > 0 ? '뽑는 중…' : REST, i)
    }
    wait(600)
    tap(OPEN_ALL, 1)
    expect(document.querySelectorAll('[data-opening="true"]')).toHaveLength(0)
    wait(POUR)
    tap(OPEN_ALL, 1)
    expect(document.querySelectorAll('[data-opening="true"]')).toHaveLength(1)
  })

  it('쏟아진 캡슐을 오래 눌러도 메뉴가 뜨지 않고 열린다', () => {
    show(drawing(2))
    press(REST)
    wait(SHAKE)
    expect(fireEvent.contextMenu(button('2번째 캡슐 열기'))).toBe(false)
    wait(POUR)
    expect(tray()).toEqual(['닫힘', '닫힘'])
    expect(fireEvent.contextMenu(button('2번째 캡슐 열기'))).toBe(false)
    wait(POP)
    expect(tray()).toEqual(['닫힘', `4등 ${LAST}`])
  })

  it.each([2, 12, 60])('1등이 없으면 %i장이라도 모두 여는 데 5초를 넘지 않는다', (n) => {
    show(drawing(n))
    pour()
    expect(tray()).toHaveLength(n)
    press(OPEN_ALL)
    let spent = 0
    for (; spent < 6000 && tray().includes('닫힘'); spent += 10) act(() => vi.advanceTimersByTime(10))
    expect(spent).toBeLessThanOrEqual(5000)
    expect(tray()).toEqual(saved().draws.map((d) => `${d.grade}등 ${d.prizeName}`))
  })

  it('앞에 한 장씩 뽑은 것이 있으면 번호가 이어지고, 이미 읽은 상품은 다시 읽지 않는다', () => {
    show(drawing(3))
    drawOne()
    pour()
    expect(screen.getAllByRole('button', { name: /번째 캡슐 열기$/ }).map((b) => b.getAttribute('aria-label'))).toEqual([
      '2번째 캡슐 열기',
      '3번째 캡슐 열기',
    ])
    press('3번째 캡슐 열기')
    wait(POP)
    expect(said()).toBe(`3번째 캡슐, 4등 ${LAST}. `)
    press('2번째 캡슐 열기')
    wait(POP)
    // 이미 읽은 것은 다시 읽지 않는다
    expect(said()).toBe(`2번째 캡슐, 4등 ${LAST}. 캡슐을 모두 열었어요.`)
  })

  it("'모두 열기'로 끝나면 전에 손으로 연 상품을 다시 읽지 않는다", () => {
    show(drawing(4))
    pour()
    press('2번째 캡슐 열기')
    wait(POP)
    expect(said()).toBe(`2번째 캡슐, 4등 ${LAST}. `)
    press(OPEN_ALL)
    wait(3 * POP)
    expect(tray()).not.toContain('닫힘')
    expect(said()).toBe('캡슐을 모두 열었어요.')
  })

  it("손으로 연 캡슐이 열리기 전에 '모두 열기'를 눌러도 상품을 한 번만 읽는다", () => {
    show(drawing(2))
    pour()
    press('1번째 캡슐 열기')
    wait(100)
    press(OPEN_ALL)
    wait(POP - 100)
    expect(said()).toBe(`1번째 캡슐, 4등 ${LAST}. `)
    wait(100)
    expect(said()).toBe('캡슐을 모두 열었어요.')
  })

  it("처음부터 '모두 열기'를 누르면 누르라는 말은 지우고 끝났을 때만 알린다", () => {
    show(drawing(3))
    pour()
    press(OPEN_ALL)
    while (tray().includes('닫힘')) {
      expect(said()).toBe('')
      wait(100)
    }
    expect(said()).toBe('캡슐을 모두 열었어요.')
  })

  it('캡슐이 놓이면 화면 읽기 프로그램에 알리고, 키보드로 열면 다음 캡슐로, 마지막이면 아래 버튼으로 옮긴다', () => {
    show(drawing(3))
    button(REST).focus()
    pour()
    // 누르던 '한꺼번에 뽑기'가 사라졌으므로 '모두 열기'로
    expect(button(OPEN_ALL)).toHaveFocus()
    // 누르고 있던 엔터가 그대로 '모두 열기'를 누르지 않는다
    const kept = createEvent.keyDown(button(OPEN_ALL), { key: 'Enter', repeat: true })
    fireEvent(button(OPEN_ALL), kept)
    expect(kept.defaultPrevented).toBe(true)
    expect(said()).toBe('캡슐 3개가 나왔어요. 하나씩 누르거나 ‘모두 열기’를 눌러 주세요.')
    const byKey = (name: string) => {
      button(name).focus()
      fireEvent.click(button(name), { detail: 0 })
      wait(POP)
    }
    byKey('2번째 캡슐 열기')
    expect(button('3번째 캡슐 열기')).toHaveFocus()
    const held = createEvent.keyDown(button('3번째 캡슐 열기'), { key: 'Enter', repeat: true })
    fireEvent(button('3번째 캡슐 열기'), held)
    expect(held.defaultPrevented).toBe(true)
    byKey('3번째 캡슐 열기')
    expect(button('1번째 캡슐 열기')).toHaveFocus()
    byKey('1번째 캡슐 열기')
    expect(button('모두 열었어요')).toHaveFocus()
    wait(LAST_CARD)
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  it('손가락으로 열었거나 그사이 다른 곳으로 옮겨 갔으면 키보드 위치를 옮기지 않는다', () => {
    show(drawing(4))
    pour()
    button('1번째 캡슐 열기').focus()
    press('1번째 캡슐 열기')
    wait(POP)
    expect(document.body).toHaveFocus()
    button('2번째 캡슐 열기').focus()
    fireEvent.click(button('2번째 캡슐 열기'), { detail: 0 })
    button(OPEN_ALL).focus()
    wait(POP)
    expect(button(OPEN_ALL)).toHaveFocus()
  })

  it('캡슐이 많으면 여는 순서를 따라 화면이 내려간다. 손으로 열 때는 움직이지 않는다', () => {
    show(drawing(12))
    const into = vi.spyOn(Element.prototype, 'scrollIntoView')
    pour()
    // 쏟아질 때는 첫 캡슐만 보이면 움직이지 않는다. 위의 기계가 가려지지 않게
    expect(into.mock.contexts.at(-1)).toBe(document.querySelectorAll('.tray-cell')[0])
    const calls = into.mock.calls.length
    press('3번째 캡슐 열기')
    wait(POP)
    expect(into).toHaveBeenCalledTimes(calls)
    press(OPEN_ALL)
    expect(into.mock.contexts.at(-1)).toBe(document.querySelectorAll('.tray-cell')[0])
    wait(400)
    expect(into.mock.contexts.at(-1)).toBe(document.querySelectorAll('.tray-cell')[1])
  })

  it('여는 중에 새로고침하면 저장된 상품을 모두 결과 화면에서 보여 준다', () => {
    const first = show(drawing(4))
    pour()
    press('1번째 캡슐 열기')
    first.unmount()
    open()
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(list()).toEqual([`4등 ${LAST} 4개`])
  })

  it('동작 줄이기를 켰으면 떨어지는 모습 없이 놓이고, 누르면 바로 열린다', () => {
    reduceMotion()
    show(drawing(4))
    press(REST)
    wait(500)
    // 알릴 자리가 먼저 있어야 화면 읽기 프로그램이 읽는다
    act(() => vi.advanceTimersByTime(50))
    expect(said()).toBe('')
    act(() => vi.advanceTimersByTime(50))
    expect(said()).toContain('캡슐 4개가 나왔어요.')
    press('1번째 캡슐 열기')
    expect(tray().filter((c) => c === '닫힘')).toHaveLength(3)
    // '모두 열기'는 동작 줄이기에서도 손을 멈춘 뒤부터 눌린다
    press(OPEN_ALL)
    expect(tray().filter((c) => c === '닫힘')).toHaveLength(3)
    wait(POUR)
    press(OPEN_ALL)
    expect(tray()).not.toContain('닫힘')
    wait(LAST_CARD)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
  })
})

describe('등급별 당첨 이펙트 (Task 16)', () => {
  /** 화면에 나온 이펙트 조각들. 등급마다 정한 조각과 같은지 자리로 견준다 */
  const drawn = (effect: Element | null) =>
    [...effect!.querySelectorAll<HTMLElement>('.win-piece')].map((p) => p.style.getPropertyValue('--to-x'))
  const planned = (pieces: readonly Piece[]) => pieces.map((p) => p.to[0].toFixed(3))

  it.each([
    [4, 0],
    [3, 0],
    [2, 1],
  ] as const)('%i등은 열린 캡슐 둘레에 그 등급의 이펙트가 나온다. 열기 전에는 드러나지 않고, 다음 장을 뽑으면 사라진다', (grade, rays) => {
    show(drawing(4))
    nextGrade(grade)
    press(ONE)
    wait(STOP)
    expect(wins()).toEqual([])
    expect(document.querySelector('[data-grade]')).toBeNull()
    press(OPEN)
    expect(wins()).toEqual([String(grade)])
    // 빛줄기는 이 등급 표시를 보고 움직인다 (win.css)
    expect(document.querySelector('.gacha-capsule .capsule-box')).toHaveAttribute('data-grade', String(grade))
    expect(document.querySelectorAll('.win-rays')).toHaveLength(rays)
    const effect = document.querySelector('[data-win]')
    expect(drawn(effect)).toEqual(planned(WIN_PIECES[grade]))
    // 나중에 놓인 것이 앞에 보인다. 상품 카드는 폭죽 앞이다
    expect(effect!.compareDocumentPosition(document.querySelector('.gacha-result')!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING)
    wait(CARD)
    expect(jackpot()).toBeNull()
    expect(latest()).toContain(`${grade}등 1번째 캡슐`)
    // 다음 장을 뽑을 수 있게 된 뒤에도 남은 폭죽이 끊기거나 처음부터 다시 나오지 않는다
    wait(NEXT + 5000)
    expect(document.querySelector('[data-win]')).toBe(effect)
    press(ONE)
    expect(wins()).toEqual([])
  })

  it('1등은 “대박!”이 화면 가득 1초쯤 나온 뒤 상품이 나온다. 이펙트는 캡슐이 열린 때부터 약 4초다 [확정 2026-12-22]', () => {
    show(drawing(4))
    nextGrade(1)
    press(ONE)
    wait(STOP)
    press(OPEN)
    wait(CARD - 100)
    expect(jackpot()).toBeNull()
    expect(said()).toBe('')
    wait(100)
    const party = jackpot()
    expect(party).toHaveTextContent('대박!')
    expect(party).toHaveAttribute('aria-hidden', 'true')
    // 어두운 화면과 금빛 빛줄기, 큰 폭죽. 화면 가득 덮도록 본문 밖에 둔다
    expect(party!.querySelectorAll('.jackpot-dim')).toHaveLength(1)
    expect(party!.querySelectorAll('.win-rays')).toHaveLength(1)
    expect(drawn(party)).toEqual(planned(JACKPOT_PIECES))
    expect(party!.parentElement).toBe(document.body)
    expect(document.querySelector('.draw-page')).toHaveAttribute('data-cheering', 'true')
    expect(document.body).not.toHaveTextContent(FIRST)
    // 화면 읽기 프로그램에도 “대박!”부터 알린다
    expect(said()).toBe('대박!')
    // 이때 눌러도 다음 장이 뽑히지 않고, 뒤의 기계는 열린 모습 그대로다
    expect(button('여는 중…')).toHaveAttribute('aria-disabled', 'true')
    expect(hint()).toBe('캡슐을 열고 있어요.')
    expect(machine()).toHaveClass('gacha--opening')
    press('여는 중…')
    fireEvent.click(lever())
    expect(entry(1)?.drawn).toBe(1)

    wait(CHEER - 100)
    expect(latest()).toBe('대박!')
    wait(100)
    expect(latest()).toBe(`1등 1번째 캡슐${FIRST}남은 뽑기 3장`)
    expect(document.querySelector('.draw-page')).toHaveAttribute('data-cheering', 'false')
    // 폭죽은 상품이 나온 뒤에도 이어지다가 스스로 사라진다
    expect(jackpot()).toBe(party)
    wait(FIREWORKS - 100)
    expect(jackpot()).toBe(party)
    wait(100)
    expect(jackpot()).toBeNull()
    expect(latest()).toContain(FIRST)
    // 캡슐은 여는 시간의 58%에 뚜껑이 열린다
    expect(CARD * 0.42 + CHEER + FIREWORKS).toBeCloseTo(4000, -2)
  })

  it('폭죽이 떨어지는 동안에도 0.5초 뒤부터 다음 장을 뽑을 수 있고, 뽑으면 폭죽이 바로 사라진다', () => {
    show(drawing(4))
    nextGrade(1)
    drawToCard()
    wait(CHEER + NEXT - 100)
    press(ONE)
    expect(entry(1)?.drawn).toBe(1)
    wait(100)
    expect(jackpot()).toBeInTheDocument()
    press(ONE)
    expect(entry(1)?.drawn).toBe(2)
    expect(jackpot()).toBeNull()
    // 다음 장은 4등이라 “대박!”이 나오지 않는다
    wait(STOP)
    press(OPEN)
    wait(CARD)
    expect(jackpot()).toBeNull()
    expect(latest()).toContain('4등 2번째 캡슐')
  })

  it('1등이 이어서 나오면 그때마다 처음부터 축하한다', () => {
    show(drawing(4))
    vi.mocked(Math.random).mockImplementation(pickFirst)
    drawOne()
    wait(CHEER)
    const first = jackpot()
    drawToCard()
    expect(jackpot()).toBeInTheDocument()
    expect(jackpot()).not.toBe(first)
    wait(CHEER + FIREWORKS - 100)
    expect(jackpot()).toBeInTheDocument()
    wait(100)
    expect(jackpot()).toBeNull()
  })

  it('1등을 뽑은 뒤 새로고침하면 상품만 보이고 축하는 다시 하지 않는다', () => {
    const first = show(drawing(4))
    nextGrade(1)
    drawToCard()
    wait(CHEER)
    first.unmount()
    // 화면을 떠나면 화면 밖에 둔 이펙트도 남지 않는다
    expect(jackpot()).toBeNull()
    open()
    expect(latest()).toContain(FIRST)
    wait(5000)
    expect(jackpot()).toBeNull()
    expect(wins()).toEqual([])
  })

  /** 캡슐마다 열리기 시작했는지 */
  const started = () => [...document.querySelectorAll('.capsule-box')].filter((c) => c.getAttribute('data-opening') === 'true').length
  const pourWith = (...grades: (1 | 2 | 3 | 4)[]) => {
    show(drawing(grades.length))
    grades.forEach(nextGrade)
    pour()
    expect(saved().draws.map((d) => d.grade)).toEqual(grades)
  }

  it("'모두 열기'는 1등에서 멈춰 축하하고 이어서 연다. 1등 하나에 2~3초 길어진다 [확정 2026-12-22]", () => {
    pourWith(4, 1, 2, 3)
    expect(wins()).toEqual([])
    press(OPEN_ALL)
    wait(400)
    expect(started()).toBe(2)
    wait(POP)
    expect(jackpot()).toHaveTextContent('대박!')
    expect(said()).toBe('2번째 캡슐, 대박! ')
    expect(document.querySelector('.draw-page')).toHaveAttribute('data-cheering', 'true')
    wait(CHEER)
    expect(tray()).toEqual([`4등 ${LAST}`, `1등 ${FIRST}`, '닫힘', '닫힘'])
    expect(said()).toBe(`2번째 캡슐, 1등 ${FIRST}. `)
    expect(document.querySelector('.draw-page')).toHaveAttribute('data-cheering', 'false')
    expect(started()).toBe(2)
    expect(hint()).toBe('캡슐을 차례로 열고 있어요.')
    // 두 번째 캡슐이 열리기 시작한 때부터 세 번째까지. 1등이 아니면 0.35초다
    let spent = POP + CHEER
    for (; started() === 2; spent += 50) act(() => vi.advanceTimersByTime(50))
    expect(spent - 350).toBeGreaterThanOrEqual(2000)
    expect(spent - 350).toBeLessThanOrEqual(3000)
    // 이미 읽은 1등은 다시 읽지 않는다. 폭죽은 다음 캡슐이 열리는 동안에도 이어진다
    expect(said()).toBe('')
    expect(jackpot()).toBeInTheDocument()
    wait(400)
    expect(started()).toBe(4)
    expect(wins()).toEqual(['4', '1', '2', '3'])
    // 쏟아진 캡슐은 상품 카드가 칸을 꽉 채우므로, 이름을 가리지 않는 가장자리에서 나온다
    expect([...document.querySelectorAll('.win--tray')].map(drawn)).toEqual(
      ([4, 1, 2, 3] as const).map((g) => planned(TRAY_PIECES[g])),
    )
    toResult()
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(jackpot()).toBeNull()
  })

  it('마지막 캡슐이 1등이면 상품까지 알리고, 폭죽이 끝난 뒤 결과 화면으로 간다', () => {
    pourWith(4, 1)
    press(OPEN_ALL)
    wait(400 + POP + CHEER)
    expect(tray()).not.toContain('닫힘')
    expect(said()).toBe(`2번째 캡슐, 1등 ${FIRST}. 캡슐을 모두 열었어요.`)
    wait(FIREWORKS - 200)
    expect(jackpot()).toBeInTheDocument()
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    wait(200)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
  })

  it("손으로 1등을 열어 축하하는 중에 '모두 열기'를 누르면, 축하가 끝난 뒤 이어서 연다", () => {
    pourWith(1, 4, 4)
    press('1번째 캡슐 열기')
    wait(POP)
    expect(jackpot()).toBeInTheDocument()
    press(OPEN_ALL)
    wait(CHEER)
    expect(started()).toBe(1)
    expect(tray()[0]).toBe(`1등 ${FIRST}`)
    wait(1200)
    expect(started()).toBe(2)
  })

  it("1등 두 개를 잇달아 연 뒤 '모두 열기'를 누르면, 둘 다 축하가 끝난 뒤 이어서 연다", () => {
    pourWith(1, 1, 4, 4)
    press('1번째 캡슐 열기')
    wait(600)
    press('2번째 캡슐 열기')
    wait(POP)
    press(OPEN_ALL)
    // 앞의 1등이 멈춰 세우는 시간이 끝나도, 뒤의 것이 끝날 때까지는 열지 않는다
    wait(CHEER + 1000)
    expect(started()).toBe(2)
    wait(100)
    expect(started()).toBe(3)
  })

  it('“대박!”이 떠 있는 동안 다른 캡슐을 눌러도 어두운 화면 뒤에서 열리지 않는다', () => {
    pourWith(1, 2, 4)
    press('1번째 캡슐 열기')
    wait(POP)
    expect(jackpot()).toBeInTheDocument()
    const second = button('2번째 캡슐 열기')
    expect(second).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(second)
    fireEvent.contextMenu(second)
    wait(CHEER - 100)
    expect(started()).toBe(1)
    wait(100)
    // 상품이 나오면 폭죽이 떨어지는 동안에도 열 수 있다
    expect(tray()[0]).toBe(`1등 ${FIRST}`)
    fireEvent.click(second)
    expect(started()).toBe(2)
  })

  it('1등 두 개를 잇달아 열면 둘 다 축하하고, 앞의 것이 끝나도 뒤의 폭죽은 끊기지 않는다', () => {
    pourWith(1, 1, 4)
    press('1번째 캡슐 열기')
    wait(600)
    press('2번째 캡슐 열기')
    wait(200)
    const first = jackpot()
    expect(first).toBeInTheDocument()
    expect(said()).toBe('1번째 캡슐, 대박! ')
    wait(600)
    const second = jackpot()
    expect(second).toBeInTheDocument()
    expect(second).not.toBe(first)
    wait(400)
    expect(said()).toBe(`1번째 캡슐, 1등 ${FIRST}. 2번째 캡슐, 대박! `)
    wait(CHEER + FIREWORKS - 500)
    expect(jackpot()).toBe(second)
    wait(100)
    expect(jackpot()).toBeNull()
  })

  it('동작 줄이기를 켰으면 “대박!”만 1초 나온 뒤 상품이 나온다', () => {
    reduceMotion()
    show(drawing(4))
    nextGrade(1)
    press(ONE)
    wait(500)
    press(OPEN)
    expect(jackpot()).toHaveTextContent('대박!')
    expect(latest()).toBe('대박!')
    wait(CHEER)
    expect(latest()).toContain(FIRST)
  })

  it('동작 줄이기에서 마지막 장이 1등이면 폭죽을 기다리지 않고 1.5초 뒤 결과 화면으로 간다', () => {
    reduceMotion()
    show(drawing(1))
    nextGrade(1)
    press(ONE)
    wait(500)
    press(OPEN)
    wait(CHEER + LAST_CARD - 100)
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    wait(100)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
  })

  it('동작 줄이기로 한꺼번에 열면 1등만 “대박!” 뒤에 나오고, 1.5초 뒤 결과 화면으로 간다', () => {
    reduceMotion()
    show(drawing(3))
    ;([4, 1, 4] as const).forEach(nextGrade)
    press(REST)
    wait(500 + POUR)
    press(OPEN_ALL)
    expect(tray()).toEqual([`4등 ${LAST}`, '닫힘', `4등 ${LAST}`])
    expect(said()).toBe('2번째 캡슐, 대박! ')
    expect(jackpot()).toBeInTheDocument()
    wait(CHEER)
    expect(jackpot()).toBeNull()
    expect(said()).toBe(`2번째 캡슐, 1등 ${FIRST}. 캡슐을 모두 열었어요.`)
    wait(LAST_CARD)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
  })

  it('이펙트는 누르는 것을 막지 않고, 상품 이름과 버튼을 가리지 않는다', () => {
    // 이 테스트는 화면을 그리지 않으므로, 그렇게 하는 스타일이 남아 있는지 본다
    for (const name of ['\\.win,\\s*\\.jackpot-stage', '\\.win-rays', '\\.jackpot']) {
      expect(winCss).toMatch(new RegExp(`\\n${name} \\{[^}]*pointer-events: none`))
    }
    expect(winCss).toMatch(/\.jackpot \{[^}]*z-index: 2;/)
    expect(winCss).toMatch(/:not\(\[data-cheering='true'\]\) :is\(\.gacha-result, \.tray-prize\) \{\s*z-index: 3;/)
    expect(winCss).toMatch(/:not\(\[data-cheering='true'\]\) \.draw-bar \{\s*z-index: 4;/)
    expect(trayCss).toMatch(/\.tray-prize \{[^}]*z-index: 1;/)
    // 쏟아진 캡슐에서 상품 카드와 나란히 앞에 두는 것은 가장자리의 반짝임뿐이다
    expect(winCss).toMatch(/\.win--tray \.win-piece--twinkle \{\s*z-index: 1;/)
    expect(winCss.match(/z-index: 1;/g)).toHaveLength(1)
    // “대박!”이 떠 있는 시간은 코드와 스타일이 같다
    expect(CHEER_MS).toBe(CHEER)
    expect(winCss).toMatch(new RegExp(`--cheer: ${CHEER / 1000}s;`))
    // 도는 빛줄기가 화면을 아래로 늘려 스크롤 막대가 나타나지 않게
    expect(indexCss).toMatch(/\.app-frame--stage \{[^}]*overflow: clip;/)
  })

  it('동작 줄이기를 켰으면 어두운 화면과 “대박!”만 보이고, 폭죽과 빛줄기, 흔들림은 움직이지 않는다', () => {
    // 조각들은 움직일 때만 보인다. 움직임은 모두 '동작 줄이기를 켜지 않았을 때' 안에 있어야 한다
    const [still, moving] = winCss.split('@media (prefers-reduced-motion: no-preference) {')
    expect(still).not.toContain('animation')
    for (const hidden of ['\\.win-piece', '\\.win-rays', '\\.jackpot-dim', '\\.jackpot-word']) {
      expect(still).toMatch(new RegExp(`\\n${hidden} \\{[^}]*opacity: 0;`))
    }
    expect(moving).toMatch(/\.jackpot-word \{\s*animation: jackpot-word /)
    expect(moving).toMatch(/\.win-piece--paper \{\s*animation-name: win-paper;/)
    const reduced = moving.split('(prefers-reduced-motion: reduce) {')[1].split('@keyframes')[0]
    expect(reduced).toMatch(/\.jackpot-dim,\s*\.jackpot-word \{\s*animation: jackpot-still var\(--cheer\)/)
    expect(reduced.match(/animation/g)).toHaveLength(1)
  })
})

describe('뽑기를 마친 뒤', () => {
  it('4장을 하나씩 뽑으면 남은 캡슐은 496개고, 레인 번호와 상품 4개가 보인다. 같은 상품은 개수로 묶는다 [확정 2026-12-29]', () => {
    show(drawing(4))
    for (let i = 0; i < 3; i++) drawOne()
    drawLast()
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByText('직원에게 레인 번호를 말하고 상품을 받으세요.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '뽑은 상품 4개' })).toBeInTheDocument()
    expect(list()).toEqual([`4등 ${LAST} 4개`])
    expect(big()).toEqual([])
    expect(screen.queryByRole('button', { name: /뽑기$/ })).not.toBeInTheDocument()
    expect(screen.getByText('제1회차 남은 캡슐 496/500')).toBeInTheDocument()
    expect(countAll(saved().box!.prizes, saved().box!.remaining)).toBe(496)
    // 제목으로 옮겨 가면 화면 읽기 프로그램이 뽑은 상품까지 읽는다
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleDescription(`4등 ${LAST} 4개`)
    expect(entry(1)).toMatchObject({ status: 'done', awarded: 4, drawn: 4 })
  })

  it('높은 등급부터 보이고, 몇 번째로 나왔든 1등이 맨 위에 크게 보인다 [확정 2026-12-29]', () => {
    show(drawing(5))
    for (const grade of [4, 1, 3, 2, 4] as const) {
      nextGrade(grade)
      const state = drawForEntry(saved(), NOW)!
      saveState(state)
    }
    open()
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(list().map((text) => text?.slice(0, 2))).toEqual(['1등', '2등', '3등', '4등'])
    expect(list()[0]).toBe(`1등 ${FIRST}`)
    expect(big()).toEqual([`1등 ${FIRST}`])
    expect(list().at(-1)).toBe(`4등 ${LAST} 2개`)
    expect(screen.getByRole('heading', { name: '뽑은 상품 5개' })).toBeInTheDocument()
  })

  it('남은 장수를 한꺼번에 뽑으면 한 번에 저장하고, 뽑은 상품을 모두 목록에 보여 준다', () => {
    show(drawing(4))
    drawOne()
    const save = vi.spyOn(Storage.prototype, 'setItem')
    press('남은 3장 한꺼번에 뽑기')
    // 캡슐을 여는 중이라고 먼저 알린다. 뽑은 기록이 먼저 가면 운영자 화면에 상품이 잠깐 드러난다
    const keys = save.mock.calls.map(([key]) => key)
    expect(keys.filter((key) => key === STORAGE_KEY)).toHaveLength(1)
    expect(keys.slice(0, 2)).toEqual([IN_USE_KEY, STORAGE_KEY])
    // 캡슐이 쏟아지기 전에 기계가 잠깐 흔들린다. 캡슐 하나가 나오지는 않는다
    expect(machine()).toHaveClass('gacha--running')
    expect(document.querySelector('.gacha-capsule')).toBeNull()
    expect(tickets()).toBe('남은 뽑기 3장')
    expect(button('남은 3장 한꺼번에 뽑기')).toHaveAttribute('aria-disabled', 'true')
    wait(SHAKE - 100)
    expect(tray()).toEqual([])
    wait(100 + POUR)
    expect(tray()).toHaveLength(3)
    press(OPEN_ALL)
    wait(3 * POP + LAST_CARD)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(list()).toEqual([`4등 ${LAST} 4개`])
    expect(entry(1)).toMatchObject({ status: 'done', drawn: 4 })
    expect(saved().draws.map((d) => d.id)).toEqual(['1-1', '1-2', '1-3', '1-4'])
  })

  it('마지막 장도 캡슐을 열어 상품을 1.5초 보여 준 뒤 결과 화면으로 넘어간다', () => {
    show(drawing(1))
    press(ONE)
    expect(tickets()).toBe('남은 뽑기 0장')
    // 뽑기는 이미 끝나 저장됐지만, 열 때까지 결과 화면으로 넘어가지 않는다
    expect(entry(1)?.status).toBe('done')
    wait(STOP + 60_000)
    press(OPEN)
    wait(CARD)
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(latest()).toContain(LAST)
    expect(screen.getByText('곧 뽑은 상품을 모아서 보여 드려요.')).toBeInTheDocument()
    wait(LAST_CARD - 100)
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(button(ONE)).toHaveAttribute('aria-disabled', 'true')
    wait(100)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
  })

  it("'처음으로'를 누를 때까지 남는다. 새로고침해도, 다른 주소로 가도 결과가 보인다", () => {
    const first = show(drawing(2))
    drawAll()
    act(() => vi.advanceTimersByTime(60 * 60_000))
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    first.unmount()
    open('/')
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    act(() => go('/join'))
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    act(() => go('/staff'))
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')

    wait(1500)
    press('처음으로')
    expect(title()).toBe('연습 이벤트')
    act(() => go('/draw'))
    expect(title()).toBe('연습 이벤트')
    // 닫아도 기록은 남는다 (상품 지급에서 다시 본다)
    expect(saved().draws).toHaveLength(2)
    expect(entry(1)?.status).toBe('done')
  })

  it("계속 누르던 손이 결과를 보기 전에 닫지 않게, 1.5초 동안 손을 멈춰야 '처음으로'가 눌린다", () => {
    show(drawing(1))
    drawLast()
    expect(button('처음으로')).toHaveAttribute('aria-disabled', 'true')
    // 같은 자리를 0.6초마다 계속 눌러도 닫히지 않는다
    for (let i = 0; i < 10; i++) {
      wait(600)
      press('처음으로')
    }
    wait(1400)
    press('처음으로')
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    wait(1400)
    expect(button('처음으로')).toHaveAttribute('aria-disabled', 'true')
    wait(100)
    expect(button('처음으로')).not.toHaveAttribute('aria-disabled')
    press('처음으로')
    expect(title()).toBe('연습 이벤트')
  })

  it("빠르게 이어 누르다가 1초쯤 쉬고 눌러도 '처음으로'가 눌리지 않는다", () => {
    show(drawing(1))
    drawToCard()
    // 마지막 상품이 보이는 동안 누르기 시작한 손
    for (let i = 1; i <= 8; i++) {
      tap(/뽑기$|^처음으로$/, i)
      wait(300)
    }
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    wait(700)
    tap('처음으로', 1)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    wait(1500)
    tap('처음으로', 1)
    expect(title()).toBe('연습 이벤트')
  })

  it('결과가 떠 있어도 운영자가 다음 팀을 시작하면 화면이 저절로 다음 팀으로 바뀐다', () => {
    show(drawing(1))
    drawLast()
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    otherSaves(drawing(3, PRIZES_500, saved()))
    // 다음 팀의 뽑기권부터 알린다 [확정 2026-12-29]
    expect(title()).toBe('12번 레인 성공 확인 뽑기권 3장')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    // '처음으로'를 누르려던 손이 막 바뀐 화면을 읽기도 전에 넘기지 않는다
    expect(button('뽑으러 가기')).toHaveAttribute('aria-disabled', 'true')
    press('뽑으러 가기')
    expect(title()).toBe('12번 레인 성공 확인 뽑기권 3장')
    wait(SETTLE_MS)
    press('뽑으러 가기')
    expect(title()).toBe('12번 레인 캡슐 뽑기')
    // 한 번 더 누른 손이 뽑기권을 쓰지 않게 0.5초를 더 기다린다
    press(ONE)
    expect(entry(2)?.drawn).toBe(0)
    wait(500)
    press(ONE)
    expect(entry(2)?.drawn).toBe(1)
  })

  it('이미 뽑던 팀을 이어서 시작하면 뽑기권 안내 없이 바로 뽑기 화면이고, 잠깐 동안은 눌리지 않는다', () => {
    show(drawing(1))
    drawLast()
    // 앞에서 1장을 뽑고 멈췄던 12번 레인 팀을 이어서 시작했다
    otherSaves(drawForEntry(drawing(3, PRIZES_500, saved()), NOW)!)
    expect(title()).toBe('12번 레인 캡슐 뽑기')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(button(ONE)).toHaveAttribute('aria-disabled', 'true')
    press(ONE)
    expect(entry(2)?.drawn).toBe(1)
    wait(SETTLE_MS)
    press(ONE)
    expect(entry(2)?.drawn).toBe(2)
  })

  it('같은 레인에서 친 다른 팀에 할 일이 남은 동안에는 제목에 신청한 시각과 몇 명인지도 적는다', () => {
    const alone = '뽑기를 마쳤어요 17번 레인'
    const shared = '뽑기를 마쳤어요 17번 레인 오후 6:00에 신청한 1명'
    show(drawing(1, PRIZES_500, undefined, 17))
    drawLast()
    expect(title()).toBe(alone)
    // 뒤에 신청한 2명이 접수를 기다리다가 18번 레인에서 치기 시작했고, 비어 있는 17번 레인으로 옮겼다
    otherSaves(addEntry(saved(), [[], []], LATER))
    expect(title()).toBe(alone)
    otherSaves(acceptEntry(saved(), 2, 18))
    expect(title()).toBe(alone)
    otherSaves(moveLane(saved(), 2, 17))
    expect(title()).toBe(shared)
    // 볼링을 마치고 뽑기를 기다린다
    otherSaves(judgeEntry(saved(), 2, { ...PASS, succeeded: [[], []] }))
    expect(title()).toBe(shared)
    // 2명이 뽑는다. 앞의 1명은 뽑은 상품을 아직 받지 않았다
    otherSaves(startDrawing(saved(), 2))
    wait(SETTLE_MS)
    toDraw()
    drawAll()
    expect(title()).toBe('뽑기를 마쳤어요 17번 레인 오후 6:05에 신청한 2명')
    otherSaves(givePrizes(saved(), 1, NOW))
    expect(title()).toBe(alone)
  })
})

describe('1등이 모두 나왔을 때', () => {
  /** 보관 안내. words 는 새 회차가 열리면 직원에게 할 말 */
  const kept = (words: string) =>
    `남은 뽑기 2장은 보관했어요. 새 회차가 열리면 직원에게 ‘${words}’이라고 말하고 이어서 뽑으세요. 신청한 날 영업이 끝날 때까지만 쓸 수 있어요.`

  it('마지막 1등이 나오면 멈추고, 남은 장수를 보관했다고 알린다', () => {
    show(drawing(5, PRIZES_10))
    vi.mocked(Math.random).mockImplementation(pickFirst)
    press(REST)
    // 2장이 남을 것을 미리 알리지도, 0장이라고 하지도 않는다
    expect(tickets()).toBe('남은 뽑기 5장')
    wait(SHAKE + POUR)
    // 캡슐이 나오면 정말 남은 장수를 보여 준다
    expect(tray()).toHaveLength(3)
    expect(tickets()).toBe('남은 뽑기 2장')
    press(OPEN_ALL)
    toResult()
    expect(title()).toBe('1등이 모두 나왔어요 11번 레인')
    expect(screen.getByText(kept('11번 레인, 오후 6:00 신청'))).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1 })).toHaveAccessibleDescription(`${kept('11번 레인, 오후 6:00 신청')} 1등 볼 1등 가방 2개`)
    expect(big()).toEqual(['1등 볼', '1등 가방 2개'])
    expect(saved().status).toBe('awaiting-round')
    expect(entry(1)).toMatchObject({ status: 'ready', drawn: 3, awarded: 5 })
    wait(1500)
    press('처음으로')
    expect(screen.getByRole('heading', { name: '1등이 모두 나왔어요' })).toBeInTheDocument()
  })

  it('한 장씩 뽑다가 마지막 1등이 나와도 상품을 먼저 보여 주고, 남은 장수는 더 뽑지 못한다', () => {
    show(drawing(5, PRIZES_10))
    vi.mocked(Math.random).mockImplementation(pickFirst)
    for (let i = 0; i < 2; i++) {
      drawOne()
      wait(CHEER)
    }
    press(ONE)
    // 이벤트는 이미 멈췄지만 화면은 캡슐을 열 때까지 알리지 않는다
    expect(saved().status).toBe('awaiting-round')
    wait(STOP)
    press(OPEN)
    wait(CARD + CHEER)
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(latest()).toBe('1등 3번째 캡슐가방남은 뽑기 2장')
    wait(NEXT)
    press(REST)
    fireEvent.click(lever())
    expect(entry(1)?.drawn).toBe(3)
    // 폭죽이 끝난 뒤 새 회차 안내로 이어진다
    wait(FIREWORKS - NEXT - 100)
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(jackpot()).toBeInTheDocument()
    wait(100)
    expect(jackpot()).toBeNull()
    expect(title()).toBe('1등이 모두 나왔어요 11번 레인')
    expect(big()).toEqual(['1등 볼', '1등 가방 2개'])
  })

  it('기다리는 동안 그 레인을 다른 팀이 쓰면 제목에도 신청한 시각과 몇 명인지 적고, 직원에게 할 말은 그대로다', () => {
    show(addEntry(drawing(5, PRIZES_10, undefined, 17), [[], []], LATER)!)
    vi.mocked(Math.random).mockImplementation(pickFirst)
    drawAll()
    expect(title()).toBe('1등이 모두 나왔어요 17번 레인')
    expect(screen.getByText(kept('17번 레인, 오후 6:00 신청'))).toBeInTheDocument()
    // 앞서 신청하고 기다리던 2명을 비어 있는 17번 레인에 접수했다
    otherSaves(acceptEntry(saved(), 2, 17))
    expect(title()).toBe('1등이 모두 나왔어요 17번 레인 오후 6:00에 신청한 1명')
    expect(screen.getByText(kept('17번 레인, 오후 6:00 신청'))).toBeInTheDocument()
  })

  it('레인이 없는 예전 기록(2026-12-30 전에 접수한 팀)은 레인 번호 대신 몇 명인지로 부른다', () => {
    const state = drawRest(drawing(5, PRIZES_10), NOW, pickFirst)!
    const { lane: _, ...old } = state.entries[0]
    show({ ...state, entries: [old] })
    expect(title()).toBe('1등이 모두 나왔어요 1명 · 오후 6:00')
    expect(screen.getByText(kept('1명, 오후 6:00 신청'))).toBeInTheDocument()
  })

  it('새 회차에서 이어 뽑으면 앞에 뽑은 상품 다음부터 이어진다', () => {
    let state = drawing(4, PRIZES_10)
    for (let i = 0; i < 3; i++) state = drawForEntry(state, NOW, pickFirst)!
    show(startDrawing(openNextRound(state)!, 1)!)
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(capsules()).toContain('제2회차 남은 캡슐 10/10')
    // 지난 회차에서 뽑은 상품은 목록에만 있고, 방금 나온 것처럼 기계 앞에 띄우지 않는다
    expect(latest()).toBe('')
    expect(machine()).toHaveClass('gacha--ready')
    unfold()
    expect(list()).toHaveLength(3)
    drawLast()
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(list()).toEqual(['1등 볼', '1등 가방 2개', '4등 스낵 1개'])
  })

  it('마지막 장으로 마지막 1등이 나오면 보관했다는 말은 없다', () => {
    show(drawing(3, PRIZES_10))
    vi.mocked(Math.random).mockImplementation(pickFirst)
    drawAll()
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(screen.queryByText(/보관했어요/)).not.toBeInTheDocument()
  })
})

describe('저장하지 못할 때', () => {
  const breakStorage = () =>
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('꽉 참', 'QuotaExceededError')
    })

  it('결과를 보여 주지 않고 뽑기를 막는다. 다시 저장해도 그 결과는 나타나지 않고, 다시 뽑을 수 있다', () => {
    show(drawing(4))
    unfold()
    drawOne()
    const broken = breakStorage()
    vi.mocked(Math.random).mockImplementation(pickFirst)
    press(ONE)
    // 저장하지 못했으면 기계도 돌지 않는다
    expect(machine()).toHaveClass('gacha--shown')
    expect(latest()).toContain('1번째 캡슐')
    expect(list()).toEqual([`1번째 4등 ${LAST}`])
    expect(tickets()).toBe('남은 뽑기 3장')
    expect(screen.getByText(/뽑기권은 그대로예요/)).toBeInTheDocument()
    expect(document.querySelector('.draw-hint')).toHaveTextContent('')
    for (const name of [ONE, REST]) expect(button(name)).toHaveAttribute('aria-disabled', 'true')
    press(REST)
    fireEvent.click(lever())
    expect(list()).toHaveLength(1)

    broken.mockRestore()
    press(ONE)
    expect(entry(1)?.drawn).toBe(1)
    press('다시 저장하기')
    expect(list()).toHaveLength(1)
    expect(entry(1)?.drawn).toBe(1)
    drawOne()
    wait(CHEER)
    expect(entry(1)?.drawn).toBe(2)
    expect(list()).toHaveLength(2)
  })

  it('결과를 닫지 못했으면 그대로 두고 알린다', () => {
    show(drawing(1))
    drawLast()
    wait(1500)
    const broken = breakStorage()
    press('처음으로')
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(screen.getByText(/저장하지 못해 닫지 않았어요/)).toHaveAttribute('role', 'alert')
    broken.mockRestore()
    press('다시 저장하기')
    expect(screen.queryByText(/저장하지 못해 닫지 않았어요/)).not.toBeInTheDocument()
    press('처음으로')
    expect(title()).toBe('연습 이벤트')
  })
})

it('뽑는 팀도 결과도 없으면 첫 화면으로 간다', () => {
  show(closeResult(drawForEntry(drawing(1), NOW)!))
  expect(title()).toBe('연습 이벤트')
})
