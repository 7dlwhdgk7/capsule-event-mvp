// Task 15: 뽑기 1번이 뽑기권·캡슐통·기록에 함께 반영되는지 (무엇이 나오는지는 domain/capsule.test.ts)
import { describe, expect, it } from 'vitest'
import { FULL_BOX, PRIZES } from '../data/prizes'
import { countAll } from '../domain/capsule'
import type { AppState } from '../domain/types'
import { applyDraw, applyDraws } from './drawActions'
import { createInitialState, isAppState } from './store'

const start: AppState = { ...createInitialState(FULL_BOX), nickname: '회원1', tickets: 3 }
const press = (n: number, random = 0.5) => ({ id: `d${n}`, drawnAt: `2026-12-21T04:0${n}:00.000Z`, random })
const left = (s: AppState) => countAll(PRIZES, s.box.remaining)

describe('캡슐 뽑기 반영 (Task 15)', () => {
  it('뽑기권 1장, 그 상품 1개가 줄고 기록 1건이 남는다', () => {
    const next = applyDraw(start, PRIZES, press(1, 0)) // 0번 캡슐 = 목록의 첫 상품
    expect(next.tickets).toBe(2)
    expect(left(next)).toBe(499)
    expect(next.box.remaining['s-latest-ball']).toBe(1)
    expect(next.draws).toEqual([
      {
        id: 'd1',
        prizeId: 's-latest-ball',
        prizeName: 'S사 최신형볼',
        grade: 1,
        round: 1,
        drawnAt: '2026-12-21T04:01:00.000Z',
        shipping: 'none',
      },
    ])
    expect(isAppState(next)).toBe(true)
  })

  it('뽑기권 3장으로 3번 뽑으면 뽑기권 0, 남은 캡슐 497, 기록 3건이 순서대로', () => {
    const end = [0.1, 0.5, 0.9].reduce((s, r, i) => applyDraw(s, PRIZES, press(i + 1, r)), start)
    expect(end.tickets).toBe(0)
    expect(left(end)).toBe(497)
    expect(end.draws.map((d) => d.id)).toEqual(['d1', 'd2', 'd3'])
  })

  it('뽑기권이 없거나 로그인하지 않았으면 아무것도 바뀌지 않는다', () => {
    const none = { ...start, tickets: 0 }
    expect(applyDraw(none, PRIZES, press(1))).toBe(none)
    const out = { ...start, nickname: null }
    expect(applyDraw(out, PRIZES, press(1))).toBe(out)
  })

  it('받은 상태는 바꾸지 않고, 같은 값으로 다시 계산하면 같은 결과다', () => {
    const before = structuredClone(start)
    const next = applyDraw(start, PRIZES, press(1, 0.42))
    expect(start).toEqual(before)
    expect(applyDraw(start, PRIZES, press(1, 0.42))).toEqual(next)
  })

  it('마지막 S등급이 나오면 기록은 1회차, 캡슐통은 가득 찬 2회차', () => {
    const box = { round: 1, remaining: { ...FULL_BOX, 's-latest-ball': 0, 'p-latest-ball': 0, 'designated-ball': 1 } }
    const next = applyDraw({ ...start, box }, PRIZES, press(1, 0))
    expect(next.draws[0]).toMatchObject({ prizeId: 'designated-ball', round: 1 })
    expect(next.box).toEqual({ round: 2, remaining: FULL_BOX })
  })
})

describe('여러 장 한 번에 뽑기 (Task 17)', () => {
  const presses = [press(1, 0.1), press(2, 0.5), press(3, 0.9)]

  it('한 장씩 차례로 뽑은 것과 같다', () => {
    const oneByOne = presses.reduce((s, p) => applyDraw(s, PRIZES, p), start)
    expect(applyDraws(start, PRIZES, presses)).toEqual(oneByOne)
    expect(isAppState(oneByOne)).toBe(true)
  })

  it('뽑기권이 모자라면 있는 만큼만 뽑는다', () => {
    const next = applyDraws({ ...start, tickets: 2 }, PRIZES, presses)
    expect(next.tickets).toBe(0)
    expect(next.draws.map((d) => d.id)).toEqual(['d1', 'd2'])
    expect(left(next)).toBe(498)
  })

  it('중간에 마지막 S등급이 나오면 나머지는 새 회차에서 뽑는다', () => {
    const box = { round: 1, remaining: { ...FULL_BOX, 's-latest-ball': 0, 'p-latest-ball': 0, 'designated-ball': 1 } }
    const next = applyDraws({ ...start, box }, PRIZES, [press(1, 0), press(2, 0), press(3, 0.9)])
    expect(next.draws.map((d) => d.round)).toEqual([1, 2, 2])
    expect(next.box.round).toBe(2)
    expect(left(next)).toBe(498)
  })
})
