// 팀을 부르는 말과 찾는 순서 (B-06) [확정 2026-12-30]: 레인 번호로 부르고, 헷갈릴 수 있을 때만 신청한 시각을 붙인다 [제안]
import { describe, expect, it } from 'vitest'
import { NOW, openEvent } from '../../tests/fixtures/entry'
import { acceptEntry, addEntry, cancelEntry } from '../domain/entry'
import type { AppState, Entry } from '../domain/types'
import { byLane, teamName } from './teamName'

const now = Date.parse(NOW)
const YESTERDAY = '2026-12-15T21:00:00+09:00'
/** 혼자 온 팀이 신청하고, lane 이 있으면 그 레인에서 친다. 이름에 나오지 않는 신청 번호는 1부터다 */
const come = (state: AppState, lane?: number, at = NOW) => {
  const added = addEntry(state, [[]], at)!
  return lane === undefined ? added : acceptEntry(added, added.entries.length, lane)!
}
/** 2026-12-30 전에 접수한 팀에는 레인이 없다 */
const withoutLane = (state: AppState, ...nos: number[]): AppState => ({
  ...state,
  entries: state.entries.map(({ lane, ...e }): Entry => (nos.includes(e.no) ? e : { ...e, lane })),
})

describe('팀 이름', () => {
  const nameOf = (state: AppState, no: number) => teamName(state, state.entries[no - 1], now)

  it('레인 번호로 부른다. 어제까지 온 팀이면 언제 신청했는지도 붙인다', () => {
    const state = come(come(openEvent(), 7), 8, YESTERDAY)
    expect(nameOf(state, 1)).toBe('7번 레인')
    expect(nameOf(state, 2)).toBe('8번 레인(12월 15일 오후 9:00 신청)')
  })

  it('같은 레인의 앞 팀에 할 일이 남아 있는 동안에만 시각을 붙인다. 한 테이블의 옆 레인은 다른 번호다', () => {
    // 앞 팀이 뽑기를 기다리는 사이 다음 팀이 7번 레인에서 친다
    const first = come(openEvent(), 7)
    const waiting = { ...first, entries: first.entries.map((e): Entry => ({ ...e, status: 'ready', passed: true, awarded: 2 })) }
    const state = come(come(waiting, 7), 8)
    expect([1, 2, 3].map((no) => nameOf(state, no))).toEqual(['7번 레인(오후 6:00 신청)', '7번 레인(오후 6:00 신청)', '8번 레인'])
    const gone = { ...state, entries: state.entries.map((e): Entry => (e.no === 1 ? { ...e, status: 'done', voided: 2 } : e)) }
    expect(nameOf(gone, 2)).toBe('7번 레인')
    expect(nameOf(cancelEntry(come(openEvent(), 7), 1)!, 1)).toBe('7번 레인')
  })

  it('레인이 없는 예전 팀은 언제 신청한 몇 명인지로 부른다', () => {
    expect(nameOf(withoutLane(come(openEvent(), 7), 1), 1)).toBe('오후 6:00에 신청한 1명')
  })
})

describe('직원 화면에서 찾는 순서', () => {
  it('오늘 팀이 먼저, 그 안에서는 레인 번호가 낮은 순서. 레인이 없는 팀은 그 뒤에 신청한 순서로 둔다', () => {
    let state = [11, 48, 12, 9].reduce((s, lane) => come(s, lane), openEvent())
    state = withoutLane(come(state, 1, YESTERDAY), 1, 3)
    const order = (entries: readonly Entry[]) => [...entries].sort(byLane(now)).map((e) => e.no)
    expect(order(state.entries)).toEqual([4, 2, 1, 3, 5])
    expect(order([...state.entries].reverse())).toEqual([4, 2, 1, 3, 5])
  })
})
