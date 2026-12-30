// 뽑기 전에 뽑기권부터 알리는 화면 [확정 2026-12-29].
// 직원이 뽑기를 시작하면 볼러용 화면에 저절로 나오고, 볼러가 '뽑으러 가기'를 눌러야 뽑기 화면으로 간다.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_500, pickLast } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { lookAt, openBoth, openWindow, sync } from '../../tests/windows'
import { AppRoutes } from '../App'
import { SETTLE_MS } from '../components/useSettled'
import {
  acceptEntry,
  addEntry,
  drawForEntry,
  judgeAndStart,
  moveLane,
  pauseEvent,
  resumeEvent,
  startDrawing,
  stopDrawing,
} from '../domain/entry'
import { cancelOpen, changeSetup, openEvent as openAgain } from '../domain/event'
import type { AppState, EventSetup } from '../domain/types'
import { STORAGE_KEY, saveState } from '../storage/store'

const OPEN = openEvent(PRIZES_500, SETUP)
const bowling = (picks: string[][], setup?: EventSetup) =>
  acceptEntry(addEntry(setup ? openEvent(PRIZES_500, setup) : OPEN, picks, NOW)!, 1, 11)!
const judged = (state: AppState, succeeded: string[][], teamSucceeded: string[] = []) =>
  judgeAndStart(state, 1, { passed: true, succeeded, teamSucceeded })!
const TWO = bowling([['double', 'turkey'], ['zero']])
/** 뒤에 온 1명(오후 6:05에 신청)을 그 레인에 접수했다 */
const withNext = (state: AppState, lane: number) => acceptEntry(addEntry(state, [[]], '2026-12-16T09:05:00.000Z')!, 2, lane)!

const show = (state: AppState, path = '/draw') => {
  expect(saveState(state)).toBe(true)
  return openWindow(path)
}
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const GO = '뽑으러 가기'
/** 뽑으러 간 뒤 뽑기 버튼이 눌리기까지. 다음 장을 기다리는 시간과 같다 */
const NEXT_MS = 500
const FIX = '맞지 않으면 뽑기 전에 직원에게 말해 주세요.'
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))
/** 볼러마다의 줄: "볼러 1 4장 기본 2장 + 더블 스타트 · 터키" */
const shares = () =>
  screen
    .queryAllByRole('listitem')
    .map((li) => li.textContent!.replace(/\s+/g, ' ').trim())
/** 볼러가 한 명이면 줄을 나누지 않고 까닭만 적는다 */
const why = () => document.querySelector('p.award-why')?.textContent!.replace(/\s+/g, ' ')
/** 운영자용 창에서 저장한 것이 볼러용 창에 전해진다 */
const otherSaves = (state: AppState) => {
  act(() => void saveState(state))
  sync()
}

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockImplementation(pickLast)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('무엇을 알리는지', () => {
  it('팀의 뽑기권 장수와, 볼러마다 몇 장이고 왜 그런지 보여 준다', () => {
    show(judged(TWO, [['double', 'turkey'], ['zero']]))
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 7장')
    expect(shares()).toEqual(['볼러 1 4장 기본 2장 + 더블 스타트 · 터키', '볼러 2 3장 기본 2장 + 끝자리 0'])
    expect(document.body).toHaveTextContent(FIX)
    // 아직 뽑기 화면이 아니다
    expect(screen.queryByRole('button', { name: '한 장 뽑기' })).not.toBeInTheDocument()
  })

  it('제목에는 이 팀이 친 레인 번호를 적는다. 치다가 레인을 옮겼으면 옮긴 번호다', () => {
    // 비운 11번 레인에서는 다음 팀이 친다. 레인이 다르므로 신청한 시각은 적지 않는다
    show(judged(withNext(moveLane(TWO, 1, 17)!, 11), [['double', 'turkey'], ['zero']]))
    expect(title()).toBe('17번 레인 성공 확인 뽑기권 7장')
  })

  it('같은 레인에서 친 다른 팀에 할 일이 남았으면 뽑기권을 알리는 제목에도 신청한 시각과 몇 명인지 적는다', () => {
    show(withNext(judged(TWO, [['double', 'turkey'], ['zero']]), 11))
    expect(title()).toBe('11번 레인 성공 확인 오후 6:00에 신청한 2명 뽑기권 7장')
  })

  it('안내를 읽는 사이에 다음 팀을 그 레인에 접수해도 제목은 그대로다', () => {
    show(judged(TWO, [['double', 'turkey'], ['zero']]))
    otherSaves(withNext(saved(), 11))
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 7장')
  })

  it('성공한 미션이 없는 볼러도 기본 장수를 알린다. 고르고 실패한 미션은 적지 않는다', () => {
    show(judged(TWO, [[], ['zero']]))
    expect(shares()).toEqual(['볼러 1 2장 기본 2장', '볼러 2 3장 기본 2장 + 끝자리 0'])
    expect(document.body).not.toHaveTextContent('더블 스타트')
  })

  it('히든 미션은 그 볼러의 장수에, 팀 미션은 팀 줄에 센다. 여러 번 성공했으면 횟수를 적고, 모두 더하면 받은 장수다', () => {
    show(judged(TWO, [['double', 'perfect'], ['seven-ten', 'seven-ten']], ['two-480', 'two-480', 'team-perfect']))
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 11장')
    expect(shares()).toEqual([
      '볼러 1 4장 기본 2장 + 더블 스타트 · 퍼펙트',
      '볼러 2 4장 기본 2장 + 칠 텐 2번',
      '팀 3장 2인 480점 이상 2번 · 팀 퍼펙트',
    ])
  })

  it('신청한 뒤 이벤트 내용이 바뀌었어도 신청할 때의 규칙으로 센 장수를 적는다', () => {
    const before = cancelOpen(TWO)!
    const missions = SETUP.missions.filter((m) => m.id !== 'double')
    const reopened = openAgain(changeSetup(before, { ...before.setup, baseDraws: 3, missions }))!
    show(judged(reopened, [['double', 'turkey'], ['zero']]))
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 7장')
    expect(shares()).toEqual(['볼러 1 4장 기본 2장 + 더블 스타트 · 터키', '볼러 2 3장 기본 2장 + 끝자리 0'])
  })

  it('혼자 온 볼러에게는 볼러 1이라고 하지 않고 까닭만 적는다', () => {
    show(judged(bowling([['double']]), [['double']]))
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 3장')
    expect(shares()).toEqual([])
    expect(why()).toBe('기본 2장 + 더블 스타트')
    expect(screen.getByRole('main')).not.toHaveTextContent('볼러 1')
  })

  it('기본 뽑기권이 없는 이벤트에서는 기본을 말하지 않고, 0장인 볼러에게는 까닭을 적는다', () => {
    const noBase = { ...SETUP, baseDraws: 0 }
    show(judged(bowling([['double'], ['zero']], noBase), [['double'], []]))
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 1장')
    expect(shares()).toEqual(['볼러 1 1장 더블 스타트', '볼러 2 0장 성공한 미션 없음'])
  })

  it('미션이 없는 이벤트에서는 미션을 말하지 않는다', () => {
    show(judged(bowling([[], []], { ...SETUP, missions: [] }), [[], []]))
    expect(shares()).toEqual(['볼러 1 2장 기본 2장', '볼러 2 2장 기본 2장'])
    expect(screen.getByRole('main')).not.toHaveTextContent('미션')
  })
})

describe('뽑기 화면으로 가기', () => {
  it("'뽑으러 가기'를 누르면 뽑기 화면으로 가고, 뽑기권은 아직 쓰지 않는다", () => {
    const state = judged(TWO, [['double'], []])
    show(state)
    fireEvent.click(button(GO))
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByText('남은 뽑기')).toHaveTextContent('남은 뽑기 5장')
    expect(saved()).toEqual(state)
    // 스스로 눌러 왔으므로 1.5초가 아니라 0.5초만 기다린다
    wait(NEXT_MS)
    fireEvent.click(button('한 장 뽑기'))
    expect(saved().entries[0].drawn).toBe(1)
  })

  it('직원이 시작해 저절로 나온 화면은 읽을 때까지 잠깐 눌리지 않는다', () => {
    show(TWO, '/')
    otherSaves(judged(TWO, [['double'], []]))
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 5장')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(button(GO)).toHaveAttribute('aria-disabled', 'true')
    fireEvent.click(button(GO))
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 5장')
    wait(SETTLE_MS)
    expect(button(GO)).not.toHaveAttribute('aria-disabled')
    fireEvent.click(button(GO))
    expect(title()).toBe('11번 레인 캡슐 뽑기')
  })

  it('개발용 이중 확인(StrictMode) 없이도, 저절로 바뀐 화면의 제목부터 읽어 준다', () => {
    expect(saveState(TWO)).toBe(true)
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes role="bowler" />
      </MemoryRouter>,
    )
    otherSaves(judged(TWO, [['double'], []]))
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 5장')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
  })

  // 태블릿에서는 두 버튼이 나란해져, 같은 자리를 한 번 더 누르면 '한꺼번에 뽑기'에 닿는다
  it.each([
    ['바로', 100],
    ['조금 뒤에', 450],
  ])('같은 자리를 %s 한 번 더 눌러도 뽑기권을 쓰지 않는다', (_, ms) => {
    show(judged(TWO, [['double'], []]))
    const tap = (name: string | RegExp) => {
      fireEvent.pointerDown(button(name))
      fireEvent.click(button(name), { detail: 1, clientX: 100, clientY: 700 })
    }
    tap(GO)
    wait(ms)
    tap(/한꺼번에 뽑기/)
    expect(saved().entries[0].drawn).toBe(0)
    // 손을 멈출 때까지 다시 기다린다
    wait(NEXT_MS - 50)
    tap(/한꺼번에 뽑기/)
    expect(saved().entries[0].drawn).toBe(0)
    wait(NEXT_MS)
    tap(/한꺼번에 뽑기/)
    expect(saved().entries[0].drawn).toBe(5)
  })

  it('첫 뽑기 전에 창을 껐다 켜면 다시 나오고, 한 장이라도 뽑았으면 나오지 않는다', () => {
    const state = judged(TWO, [['double'], []])
    show(state).unmount()
    openWindow('/draw')
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 5장')
    cleanup()
    show(drawForEntry(state, NOW)!)
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(screen.queryByRole('button', { name: GO })).not.toBeInTheDocument()
  })
})

describe('볼러가 읽는 동안 직원이 하는 일', () => {
  it('성공 확인으로 돌아가면 첫 화면으로 가고, 고쳐서 다시 시작하면 고친 장수를 알린다', () => {
    const state = judged(TWO, [['double'], []])
    expect(saveState(state)).toBe(true)
    openBoth()
    lookAt('bowler')
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 5장')

    otherSaves(stopDrawing(saved(), 1)!)
    lookAt('bowler')
    expect(button('도전하기')).toBeInTheDocument()
    otherSaves(judged(saved(), [['double', 'turkey'], []]))
    lookAt('bowler')
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 6장')
    expect(shares()).toEqual(['볼러 1 4장 기본 2장 + 더블 스타트 · 터키', '볼러 2 2장 기본 2장'])
  })

  it('장수가 같아도 성공한 미션이 달라졌으면 다시 알린다', () => {
    show(judged(TWO, [['double'], []]))
    fireEvent.click(button(GO))
    // 볼러용 창이 잠깐 끊겨 돌아간 때를 못 본 채로 고친 내용만 받았다
    otherSaves(judged(stopDrawing(saved(), 1)!, [['turkey'], []]))
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 5장')
    expect(shares()).toEqual(['볼러 1 3장 기본 2장 + 터키', '볼러 2 2장 기본 2장'])
  })

  it('잠시 멈추면 첫 화면으로 가고, 다시 시작하면 처음부터 알린다', () => {
    show(judged(TWO, [['double'], []]))
    otherSaves(pauseEvent(saved())!)
    expect(screen.getByRole('region', { name: '잠시 멈췄어요' })).toBeInTheDocument()
    otherSaves(startDrawing(resumeEvent(saved())!, 1)!)
    expect(title()).toBe('11번 레인 성공 확인 뽑기권 5장')
  })
})
