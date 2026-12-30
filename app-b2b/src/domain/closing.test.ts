// 영업을 마칠 때 (B-06 [확정 2026-12-30]): 새 도전 마감, 영업 끝내기와 되돌리기, 어제 남은 팀 저절로 정리하기
import { describe, expect, it } from 'vitest'
import { PRIZES_10, pickFirst, pickLast } from '../../tests/fixtures/capsule'
import { SETUP, openEvent } from '../../tests/fixtures/entry'
import { isAppState } from '../storage/validate'
import {
  closeDay,
  closeJoin,
  comesBack,
  forgetClosing,
  isPastShift,
  leftoversOf,
  needsSweep,
  reopenJoin,
  restorable,
  sweepDay,
  undoClosing,
} from './closing'
import {
  acceptEntry,
  addEntry,
  addMissed,
  cancelEntry,
  drawForEntry,
  drawRest,
  judgeEntry,
  pauseEvent,
  resultEntry,
  startDrawing,
  ticketsLeft,
  voidTickets,
} from './entry'
import { cancelOpen, openNextRound } from './event'
import { givePrizes, notGivenCount } from './payout'
import type { AppState, Entry } from './types'

const must = <T,>(value: T | null): T => {
  if (value === null) throw new Error('할 수 있는 일이어야 합니다')
  return value
}
const entryOf = (state: AppState, no: number): Entry => state.entries.find((e) => e.no === no)!
const statuses = (state: AppState) => state.entries.map((e) => e.status)
/** 기기의 시간대로 적은 시각 */
const at = (text: string) => new Date(text).getTime()
const iso = (text: string) => new Date(text).toISOString()

const EVENING = iso('2026-12-29T21:00')
const NIGHT = iso('2026-12-30T01:30')
const MORNING = at('2026-12-30T10:00')

/**
 * 영업이 끝나는 밤. 기본 뽑기권 3장.
 * 1번 3장 중 1장 뽑고 이어 뽑기로 함 · 2번 3장 그대로 · 3번 볼링 중 · 4번 볼링 중 · 5번 접수 대기 · 6번 다 뽑고 상품 3개를 못 받음
 */
function night(): AppState {
  const pass = { passed: true, succeeded: [[]], teamSucceeded: [] }
  let state = openEvent(undefined, { ...SETUP, baseDraws: 3 })
  for (let i = 0; i < 6; i++) state = must(addEntry(state, [[]], EVENING))
  for (const no of [1, 2, 3, 4, 6]) state = must(acceptEntry(state, no, no + 10))
  for (const no of [1, 2, 6]) state = must(judgeEntry(state, no, pass))
  state = must(drawRest(must(startDrawing(state, 6)), EVENING, pickLast))
  state = must(drawForEntry(must(startDrawing(state, 1)), EVENING, pickLast))
  return { ...must(pauseEvent(state)), status: 'open' }
}

describe('새 도전 마감', () => {
  it('마감하면 시각이 남고, 다시 받으면 지워진다. 신청한 팀은 그대로다', () => {
    const state = night()
    const closed = must(closeJoin(state, NIGHT))
    expect(closed).toEqual({ ...state, joinClosedAt: NIGHT })
    expect(isAppState(JSON.parse(JSON.stringify(closed)))).toBe(true)
    expect(closeJoin(closed, NIGHT)).toBeNull()
    expect(reopenJoin(closed)).toEqual(state)
    expect(reopenJoin(state)).toBeNull()
  })

  it('새 회차를 열어도 마감은 그대로다', () => {
    let state = openEvent(PRIZES_10, { ...SETUP, baseDraws: 5 })
    state = must(acceptEntry(must(addEntry(state, [[]], EVENING)), 1, 11))
    state = must(startDrawing(must(judgeEntry(state, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })), 1))
    const over = must(drawRest(state, EVENING, pickFirst))
    expect(over.status).toBe('awaiting-round')
    expect(must(openNextRound(must(closeJoin(over, NIGHT)))).joinClosedAt).toBe(NIGHT)
  })
})

describe('영업 끝내기', () => {
  it('접수 대기와 볼링 중은 취소하고 남은 뽑기권도 취소한다. 뽑은 상품과 끝난 팀은 그대로다', () => {
    const state = night()
    expect(leftoversOf(state)).toEqual({ waiting: 1, bowling: 2, tickets: 5 })
    const closed = must(closeDay(state, NIGHT))
    expect(leftoversOf(closed)).toEqual({ waiting: 0, bowling: 0, tickets: 0 })
    expect(statuses(closed)).toEqual(['done', 'done', 'cancelled', 'cancelled', 'cancelled', 'done'])
    expect(entryOf(closed, 1)).toMatchObject({ awarded: 3, drawn: 1, voided: 2 })
    expect(entryOf(closed, 2)).toMatchObject({ awarded: 3, drawn: 0, voided: 3 })
    expect(entryOf(closed, 6)).toEqual(entryOf(state, 6))
    expect(closed.draws).toEqual(state.draws)
    expect(notGivenCount(closed, 6)).toBe(3)
    expect(closed.closing).toEqual({
      at: NIGHT,
      wasOpen: true,
      teams: [
        { no: 1, from: 'ready', tickets: 2 },
        { no: 2, from: 'ready', tickets: 3 },
        { no: 3, from: 'bowling', tickets: 0 },
        { no: 4, from: 'bowling', tickets: 0 },
        { no: 5, from: 'waiting', tickets: 0 },
      ],
    })
    expect(isAppState(JSON.parse(JSON.stringify(closed)))).toBe(true)
  })

  it('새 도전도 함께 마감한다. 이미 마감해 두었으면 그 시각을 지킨다', () => {
    expect(must(closeDay(night(), NIGHT)).joinClosedAt).toBe(NIGHT)
    const before = must(closeDay(must(closeJoin(night(), EVENING)), NIGHT))
    expect(before.joinClosedAt).toBe(EVENING)
    expect(before.closing?.wasOpen).toBeUndefined()
  })

  it('남은 팀이 없으면 새 도전만 마감하고 되돌릴 것을 남기지 않는다. 그마저 마감했으면 할 일이 없다', () => {
    const empty = openEvent()
    expect(closeDay(empty, NIGHT)).toEqual({ ...empty, joinClosedAt: NIGHT })
    expect(closeDay(must(closeJoin(empty, EVENING)), NIGHT)).toBeNull()
  })

  it('다시 받았다가 새로 온 팀 없이 또 끝내면, 앞서 끝낼 때 취소한 팀을 되돌리는 버튼도 거둔다', () => {
    const again = must(closeDay(must(reopenJoin(must(closeDay(night(), NIGHT)))), iso('2026-12-30T01:50')))
    expect(again.joinClosedAt).toBe(iso('2026-12-30T01:50'))
    expect(undoClosing(again)).toBeNull()
  })

  it('뽑는 팀이 있으면 끝낼 수 없다. 멈춘 동안과 새 회차를 기다리는 동안에는 할 수 있다', () => {
    expect(closeDay(must(startDrawing(night(), 2)), NIGHT)).toBeNull()
    expect(leftoversOf(must(closeDay(must(pauseEvent(night())), NIGHT))).tickets).toBe(0)
    let state = openEvent(PRIZES_10, { ...SETUP, baseDraws: 5 })
    state = must(acceptEntry(must(addEntry(state, [[]], EVENING)), 1, 11))
    state = must(startDrawing(must(judgeEntry(state, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })), 1))
    const over = must(closeDay(must(drawRest(state, EVENING, pickFirst)), NIGHT))
    expect(entryOf(over, 1)).toMatchObject({ status: 'done', drawn: 3, voided: 2 })
    // 뽑은 상품은 결과 화면에 그대로 보인다
    expect(resultEntry(over)?.no).toBe(1)
  })
})

describe('영업 끝내기 되돌리기', () => {
  it('한 번에 되돌리면 접수 대기, 볼링 중, 남은 뽑기권과 새 도전까지 끝내기 전과 똑같아진다', () => {
    const state = night()
    const closed = must(closeDay(state, NIGHT))
    expect(restorable(closed)).toEqual({ can: 5, cannot: 0 })
    expect(undoClosing(closed)).toEqual(state)
    expect(undoClosing(state)).toBeNull()
  })

  it('남은 장수를 취소했다가 빠진 성공을 더해 준 팀은 더해 준 장수만 돌아온다', () => {
    const state = must(addMissed(must(voidTickets(night(), 1)), 1, { succeeded: [['perfect']], teamSucceeded: [] }))
    expect(entryOf(state, 1)).toMatchObject({ status: 'ready', awarded: 4, drawn: 1, voided: 2 })
    expect(undoClosing(must(closeDay(state, NIGHT)))).toEqual(state)
  })

  it('끝내기 전에 이미 새 도전을 마감했으면 되돌려도 마감은 그대로다', () => {
    const state = must(closeJoin(night(), EVENING))
    expect(undoClosing(must(closeDay(state, NIGHT)))).toEqual(state)
  })

  it('끝낸 뒤에 다시 받았다가 따로 마감한 것은 되돌리지 않는다', () => {
    const later = iso('2026-12-30T01:40')
    const closed = must(closeJoin(must(reopenJoin(must(closeDay(night(), NIGHT)))), later))
    expect(must(undoClosing(closed)).joinClosedAt).toBe(later)
  })

  it('끝낸 뒤 늦게 온 팀을 다시 확인했으면, 그 뒤에 직원이 따로 취소한 뽑기권까지 되살리지 않는다', () => {
    const pass = { passed: true, succeeded: [[]], teamSucceeded: [] }
    const closed = must(closeDay(night(), NIGHT))
    // 2번은 3장을 모두 취소당했다. 다시 확인해 받은 3장을 직원이 또 취소했다
    const again = must(judgeEntry(closed, 2, pass))
    expect(restorable(again)).toEqual({ can: 4, cannot: 1 })
    const voided = must(voidTickets(again, 2))
    expect(entryOf(voided, 2)).toMatchObject({ status: 'done', voided: 3 })
    expect(restorable(voided)).toEqual({ can: 4, cannot: 1 })
    expect(isAppState(JSON.parse(JSON.stringify(voided)))).toBe(true)
    const back = must(undoClosing(voided))
    expect(statuses(back)).toEqual(['ready', 'done', 'bowling', 'bowling', 'waiting', 'done'])
    expect(entryOf(back, 2)).toEqual(entryOf(voided, 2))
  })

  it('끝낸 뒤에도 준 상품은 준 채로 남는다', () => {
    const given = must(givePrizes(must(closeDay(night(), NIGHT)), 6, NIGHT))
    expect(notGivenCount(must(undoClosing(given)), 6)).toBe(0)
  })

  it('그 레인에 새 팀이 왔거나 직원이 따로 손댄 팀은 되돌리지 않고, 나머지만 되돌린다', () => {
    let state = must(reopenJoin(must(closeDay(night(), NIGHT))))
    // 3번이 있던 13번 레인에 새 팀을 접수하고, 뽑기권을 취소당한 1번에 빠진 성공을 더해 준다
    state = must(acceptEntry(must(addEntry(state, [[]], NIGHT)), 7, 13))
    state = must(addMissed(state, 1, { succeeded: [['perfect']], teamSucceeded: [] }))
    expect(restorable(state)).toEqual({ can: 3, cannot: 2 })
    const back = must(undoClosing(state))
    expect(statuses(back)).toEqual(['ready', 'ready', 'cancelled', 'bowling', 'waiting', 'done', 'bowling'])
    // 새로 더해 준 1장은 그대로고, 취소한 장수가 두 번 살아나지 않는다
    expect(ticketsLeft(entryOf(back, 1))).toBe(1)
    expect(isAppState(JSON.parse(JSON.stringify(back)))).toBe(true)
  })

  it('끝낸 뒤에 빠진 성공을 더 뽑고 결과를 보는 팀을 되돌리면, 1등이 모두 나왔다고 바뀌지 않게 그 결과 화면을 닫는다', () => {
    const closed = must(closeDay(night(), NIGHT))
    const more = must(addMissed(closed, 1, { succeeded: [['perfect']], teamSucceeded: [] }))
    const drawn = must(drawRest(must(startDrawing(more, 1)), NIGHT, pickLast))
    expect(resultEntry(drawn)?.no).toBe(1)
    const back = must(undoClosing(drawn))
    expect(entryOf(back, 1)).toMatchObject({ status: 'ready', drawn: 2 })
    expect(ticketsLeft(entryOf(back, 1))).toBe(2)
    expect(resultEntry(back)).toBeUndefined()

    // 다른 팀의 결과 화면과, 1등이 모두 나와 남은 장수를 보관했다는 결과 화면은 그대로 둔다
    const other = { ...night(), resultNo: 6 }
    expect(undoClosing(must(closeDay(other, NIGHT)))).toEqual(other)
    let over = openEvent(PRIZES_10, { ...SETUP, baseDraws: 5 })
    over = must(acceptEntry(must(addEntry(over, [[]], EVENING)), 1, 11))
    over = must(startDrawing(must(judgeEntry(over, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })), 1))
    over = must(drawRest(over, EVENING, pickFirst))
    expect(resultEntry(over)?.status).toBe('ready')
    expect(undoClosing(must(closeDay(over, NIGHT)))).toEqual(over)
  })

  it("'되돌리기'가 보이는 동안 그 버튼으로 돌아올 팀을 가른다", () => {
    const night0 = must(cancelEntry(night(), 5))
    const closed = must(closeDay(night0, NIGHT))
    const later = at('2026-12-30T02:00')
    // 3번은 볼링 중에, 1번은 뽑기권만 정리됐다. 5번은 직원이 따로 취소했고, 6번은 이미 끝났다
    expect([1, 3, 5, 6].map((no) => comesBack(closed, no, later))).toEqual([true, true, false, false])
    expect(comesBack(night0, 3, later)).toBe(false)
    // 그 레인에 새 팀이 왔으면 돌아오지 않는다
    const taken = must(acceptEntry(must(addEntry(must(reopenJoin(closed)), [[]], NIGHT)), 7, 13))
    expect(comesBack(taken, 3, later)).toBe(false)
    // 다음 영업이면 안내와 함께 버튼도 없다. 저절로 정리한 것은 그날 하루 보인다
    expect(comesBack(closed, 3, MORNING)).toBe(false)
    const swept = must(sweepDay(night(), MORNING))
    expect(comesBack(swept, 3, at('2026-12-31T05:59'))).toBe(true)
    expect(comesBack(swept, 3, at('2026-12-31T06:00'))).toBe(false)
  })

  it('되돌린 뒤에는 다시 되돌릴 것이 없고, 다시 끝낼 수 있다', () => {
    const back = must(undoClosing(must(closeDay(night(), NIGHT))))
    expect(back.closing).toBeUndefined()
    expect(must(closeDay(back, NIGHT)).closing?.teams).toHaveLength(5)
  })

  it('열기를 취소했다가 새로 열어도 접수를 기다리던 팀을 되돌릴 수 있다', () => {
    const waiting = must(addEntry(openEvent(), [[]], EVENING))
    const closed = must(cancelOpen(must(closeDay(waiting, NIGHT))))
    expect(statuses(must(undoClosing(closed)))).toEqual(['waiting'])
  })
})

describe('지난 영업에서 누른 것인지', () => {
  it('같은 밤에 끝내기까지 이어졌으면 앞서 한 마감도 이번 영업의 일이다', () => {
    const closed = must(closeDay(must(closeJoin(night(), iso('2026-12-29T22:00'))), iso('2026-12-30T00:30')))
    // 그 밤이 아무리 조용해도, 새벽 6시까지는 다음 영업이 아니다
    for (const pressed of ['2026-12-29T22:00', '2026-12-30T00:30']) {
      expect(isPastShift(closed, iso(pressed), at('2026-12-30T05:59'))).toBe(false)
      expect(isPastShift(closed, iso(pressed), at('2026-12-30T06:00'))).toBe(true)
    }
  })

  it('낮 12시가 지나 마감한 것은 그날 밤 3시간 넘게 조용해도 이번 영업의 일이다', () => {
    const noon = iso('2026-12-30T12:00')
    const closed = must(closeJoin(openEvent(), noon))
    expect(isPastShift(closed, noon, at('2026-12-30T23:00'))).toBe(false)
    expect(isPastShift(closed, noon, at('2026-12-31T05:59'))).toBe(false)
    expect(isPastShift(closed, noon, at('2026-12-31T06:00'))).toBe(true)
  })

  it('새벽 6시를 넘겨 문을 닫았으면, 마감하고 3시간 쉰 뒤부터 다음 영업이다', () => {
    const late = iso('2026-12-30T06:10')
    const closed = must(closeJoin(must(addEntry(night(), [[]], iso('2026-12-30T05:30'))), late))
    expect(isPastShift(closed, late, at('2026-12-30T09:09'))).toBe(false)
    expect(isPastShift(closed, late, at('2026-12-30T09:10'))).toBe(true)
  })

  it('쉬지 않고 영업해도 새벽 6시 전에 누른 것은 지난 영업의 일이다', () => {
    const busy = ['23:30', '02:00', '04:30'].reduce(
      (s, time) => must(addEntry(s, [[]], iso(`2026-12-${time < '06' ? 30 : 29}T${time}`))),
      night(),
    )
    expect(isPastShift(busy, iso('2026-12-30T04:40'), at('2026-12-30T05:59'))).toBe(false)
    expect(isPastShift(busy, iso('2026-12-30T04:40'), at('2026-12-30T06:00'))).toBe(true)
  })

  it('낮 12시에 저절로 정리한 것은 사람이 한 일이 아니다', () => {
    const state = ['05:30', '07:30', '09:30'].reduce((s, time) => must(addEntry(s, [[]], iso(`2026-12-30T${time}`))), night())
    const tenAm = iso('2026-12-30T10:00')
    const swept = must(sweepDay(must(closeJoin(state, tenAm)), at('2026-12-30T12:00')))
    expect(swept.closing?.auto).toBe(true)
    expect(isPastShift(swept, tenAm, at('2026-12-30T12:30'))).toBe(false)
    expect(isPastShift(swept, tenAm, at('2026-12-30T13:30'))).toBe(true)
  })
})

describe('어제 남은 팀 저절로 정리하기', () => {
  it('새벽 6시가 지나면 접수 대기와 볼링 중을 취소하고 남은 뽑기권도 취소한다. 줄 상품은 그대로 남는다', () => {
    const state = night()
    expect(sweepDay(state, at('2026-12-30T05:59'))).toBeNull()
    const swept = must(sweepDay(state, at('2026-12-30T06:00')))
    expect(statuses(swept)).toEqual(['done', 'done', 'cancelled', 'cancelled', 'cancelled', 'done'])
    expect(notGivenCount(swept, 6)).toBe(3)
    expect(swept.closing).toMatchObject({ auto: true })
    expect(swept.closing?.teams).toHaveLength(5)
    // 새 도전 마감은 바꾸지 않는다. 다음 날 직원이 '다시 받기'를 누른다
    expect(swept.joinClosedAt).toBeUndefined()
    expect(must(sweepDay(must(closeJoin(state, NIGHT)), MORNING)).joinClosedAt).toBe(NIGHT)
    expect(isAppState(JSON.parse(JSON.stringify(swept)))).toBe(true)
  })

  it('밤새 영업하면 마지막으로 신청받거나 뽑거나 상품을 준 지 3시간이 지나야 정리한다', () => {
    const six = at('2026-12-30T06:00')
    const early = iso('2026-12-30T05:30')
    for (const state of [
      must(addEntry(night(), [[]], early)),
      must(drawForEntry(must(startDrawing(night(), 2)), early, pickLast)),
      must(givePrizes(night(), 6, early)),
    ]) {
      expect(needsSweep(state, six)).toBe(false)
      expect(needsSweep(state, at('2026-12-30T08:29'))).toBe(false)
      expect(needsSweep(state, at('2026-12-30T08:30'))).toBe(true)
    }
  })

  /** 새벽 5시 반부터 2시간마다 팀이 신청해 쉬지 않고 영업한 곳 */
  const allNight = () =>
    ['05:30', '07:30', '09:30', '11:30'].reduce((s, time) => must(addEntry(s, [[]], iso(`2026-12-30T${time}`))), night())

  it('상품을 늦게 주었어도 그사이에 뽑은 것까지 세어, 이어지는 영업을 쉬었다고 하지 않는다', () => {
    // 새벽 5시 반까지 신청을 받았고, 8시에 뽑은 상품을 10시에 주었다
    const came = must(startDrawing(must(addEntry(night(), [[]], iso('2026-12-30T05:30'))), 2))
    const drawn = must(drawForEntry(came, iso('2026-12-30T08:00'), pickLast))
    const given = must(givePrizes(drawn, 2, iso('2026-12-30T10:00')))
    expect(needsSweep(given, at('2026-12-30T10:30'))).toBe(false)
  })

  it('기기 시계가 앞서 있던 동안 적힌, 아직 오지 않은 시각은 세지 않는다', () => {
    const ahead = must(addEntry(allNight(), [[]], iso('2026-12-30T20:00')))
    expect(needsSweep(ahead, at('2026-12-30T11:59'))).toBe(false)
  })

  it('쉬지 않고 영업하는 곳에서도 늦어도 낮 12시에는 정리한다', () => {
    expect(needsSweep(allNight(), at('2026-12-30T11:59'))).toBe(false)
    const swept = must(sweepDay(allNight(), at('2026-12-30T12:00')))
    // 새벽 5시 반에 온 팀까지는 어제 팀이다
    expect(swept.closing?.teams.map((t) => t.no)).toEqual([1, 2, 3, 4, 5, 7])
  })

  it('쉬지 않고 이어진 영업에서 조금 전에 끝낸 것은 낮 12시가 되어도 되돌릴 수 있다', () => {
    const closed = must(closeDay(allNight(), iso('2026-12-30T11:40')))
    expect(must(sweepDay(closed, at('2026-12-30T12:00'))).closing).toEqual(closed.closing)
  })

  it('밤새 켜 둔 화면이 정리하기 전에 오늘 첫 팀이 신청해도 어제 팀을 정리한다', () => {
    const first = must(addEntry(night(), [[]], iso('2026-12-30T11:00')))
    expect(must(sweepDay(first, at('2026-12-30T11:01'))).closing?.teams).toHaveLength(5)
  })

  it('오늘 온 팀은 건드리지 않는다', () => {
    const today = must(addEntry(night(), [[]], iso('2026-12-30T09:50')))
    const swept = must(sweepDay(today, at('2026-12-30T10:00')))
    expect(entryOf(swept, 7)).toEqual(entryOf(today, 7))
    expect(swept.closing?.teams.map((t) => t.no)).toEqual([1, 2, 3, 4, 5])
  })

  it('뽑다가 두고 간 팀의 장수도 취소하고, 어제 떠 있던 결과 화면은 닫는다', () => {
    const drawing = must(drawForEntry(must(startDrawing(night(), 2)), EVENING, pickLast))
    const swept = must(sweepDay(drawing, MORNING))
    expect(entryOf(swept, 2)).toMatchObject({ status: 'done', drawn: 1, voided: 2 })
    expect(entryOf(must(undoClosing(swept)), 2).status).toBe('ready')

    const shown = must(voidTickets(drawing, 2))
    expect(resultEntry(shown)?.no).toBe(2)
    expect(must(sweepDay(shown, MORNING)).resultNo).toBeNull()
  })

  it('쉬지 않고 영업한 곳에서 낮 12시에 정리해도, 오늘 온 팀이 보고 있는 결과 화면은 닫지 않는다', () => {
    const judged = must(judgeEntry(must(acceptEntry(allNight(), 8, 18)), 8, { passed: true, succeeded: [[]], teamSucceeded: [] }))
    const shown = must(drawRest(must(startDrawing(judged, 8)), iso('2026-12-30T11:50'), pickLast))
    expect(resultEntry(shown)?.no).toBe(8)
    expect(must(sweepDay(shown, at('2026-12-30T12:00'))).resultNo).toBe(8)
  })

  it('하루에 한 번만 정리한다: 직원이 되돌리면 그날은 그대로 두고, 다음 날 다시 정리한다', () => {
    const back = must(undoClosing(must(sweepDay(night(), MORNING))))
    expect(statuses(back)).toEqual(statuses(night()))
    expect(sweepDay(back, at('2026-12-31T05:00'))).toBeNull()
    expect(must(sweepDay(back, at('2026-12-31T10:00'))).closing?.teams).toHaveLength(5)
  })

  it('밤에 영업을 끝냈으면 아침에 정리할 것이 없고, 어젯밤의 끝내기는 더 되돌릴 수 없다', () => {
    const swept = must(sweepDay(must(closeDay(night(), NIGHT)), MORNING))
    expect(swept.closing).toBeUndefined()
    expect(undoClosing(swept)).toBeNull()
    expect(swept.joinClosedAt).toBe(NIGHT)
  })

  it('남은 팀이 하나도 없던 날에는 아무것도 바뀌지 않는다', () => {
    expect(needsSweep(openEvent(), MORNING)).toBe(false)
    const cancelled = must(cancelEntry(must(addEntry(openEvent(), [[]], EVENING)), 1))
    expect(must(sweepDay(cancelled, MORNING))).toEqual({ ...cancelled, sweptAt: new Date(MORNING).toISOString() })
  })

  it('안내를 닫으면 되돌릴 수 없고, 정리한 것은 그대로다', () => {
    const swept = must(sweepDay(night(), MORNING))
    const { closing: _, ...rest } = swept
    expect(forgetClosing(swept)).toEqual(rest)
    expect(forgetClosing(rest)).toBeNull()
  })
})
