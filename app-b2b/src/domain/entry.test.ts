// Task 4 완료 확인: PRD_B2B 9장 접수·뽑기권 예시와 2026-12-16에 정한 규칙
import { describe, expect, it } from 'vitest'
import { PRIZES_10, PRIZES_500, pickFirst, pickLast, seededRandom } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { isAppState } from '../storage/validate'
import { countAll } from './capsule'
import { closeDay, closeJoin, reopenJoin, undoClosing } from './closing'
import { cancelOpen, changeSetup, openNextRound } from './event'
import {
  acceptEntry,
  addEntry,
  addMissed,
  addMissedAndStart,
  bowlingOn,
  canAddMissed,
  canJoin,
  cancelEntry,
  clearJudgement,
  closeResult,
  countAward,
  drawForEntry,
  drawRest,
  drawingEntry,
  drawsOf,
  earlyTimes,
  judgeAndStart,
  judgeEntry,
  moveLane,
  pauseEvent,
  isReplaced,
  recordHidden,
  replacedTeam,
  resultEntry,
  resumeEvent,
  setupOf,
  startDrawing,
  postponeDrawing,
  stopDrawing,
  ticketsLeft,
  timesAllowed,
  undoAccept,
  voidTickets,
  type Judgement,
} from './entry'
import { isSameRules } from './setup'
import type { AppState, Entry } from './types'

/** 할 수 있어야 하는 일의 결과 */
function must(state: AppState | null): AppState {
  if (!state) throw new Error('할 수 있어야 하는 상황입니다')
  return state
}
const entryOf = (state: AppState, no: number): Entry => state.entries.find((e) => e.no === no)!
const capsulesLeft = (state: AppState) => countAll(state.box!.prizes, state.box!.remaining)
const FAILED: Judgement = { passed: false, succeeded: [[], []], teamSucceeded: [] }
const TODAY = Date.parse(NOW)

/** 신청하고 접수까지 마친 팀을 더한다. 레인은 신청 번호에 10을 더한 것이라, 두 번호를 바꿔 쓰면 어긋난다 */
function join(state: AppState, picks: string[][]): AppState {
  const added = must(addEntry(state, picks, NOW))
  return must(acceptEntry(added, added.entries.at(-1)!.no, added.entries.at(-1)!.no + 10))
}
/** 혼자 온 볼러가 tickets 장을 받은 상태 (기본 뽑기권 수를 맞춰서 만든다) */
function ready(tickets: number, prizes = PRIZES_500): AppState {
  const state = join(openEvent(prizes, { ...SETUP, baseDraws: tickets }), [[]])
  return must(judgeEntry(state, 1, { passed: true, succeeded: [[]], teamSucceeded: [] }))
}
function drawTimes(state: AppState, times: number, random: () => number): AppState {
  for (let i = 0; i < times; i++) state = must(drawForEntry(state, NOW, random))
  return state
}

describe('뽑기권 계산', () => {
  const two = { passed: true, succeeded: [[], []], teamSucceeded: [] }

  it('① 2명이 통과하고 볼러 1만 미션을 성공하면 2 × 2 + 1 = 5장', () => {
    expect(countAward(SETUP, { ...two, succeeded: [['double'], []] })).toEqual({
      base: 4,
      personal: 1,
      solo: 0,
      team: 0,
      total: 5,
    })
  })

  it('통과했지만 성공한 미션이 없으면 기본 뽑기권만 준다', () => {
    expect(countAward(SETUP, two)).toEqual({ base: 4, personal: 0, solo: 0, team: 0, total: 4 })
  })

  it('팀 미션은 인원과 관계없이 팀에 한 번 준다', () => {
    const six = { passed: true, succeeded: Array.from({ length: 6 }, () => []), teamSucceeded: ['two-480'] }
    expect(countAward(SETUP, six)).toEqual({ base: 12, personal: 0, solo: 0, team: 1, total: 13 })
  })

  it('팀 미션은 성공할 때마다 준다. 2게임에서 2번 성공하면 2장', () => {
    expect(countAward(SETUP, { ...two, teamSucceeded: ['two-480', 'two-480'] })).toEqual({
      base: 4,
      personal: 0,
      solo: 0,
      team: 2,
      total: 6,
    })
  })

  it('혼자 하는 히든 미션은 성공할 때마다 그 사람 몫으로 더한다. 칠 텐 2번이면 2장, 퍼펙트도 1장', () => {
    expect(countAward(SETUP, { ...two, succeeded: [['double', 'seven-ten', 'seven-ten'], ['perfect']] })).toEqual({
      base: 4,
      personal: 1,
      solo: 3,
      team: 0,
      total: 8,
    })
  })

  it('어떤 미션이든 1장씩 더하고 [확정 2026-12-24], 두 사람이 같은 미션을 성공하면 각각 센다', () => {
    const judged = { ...two, succeeded: [['double', 'one-one'], ['double']], teamSucceeded: ['two-480', 'team-perfect'] }
    expect(countAward(SETUP, judged)).toEqual({ base: 4, personal: 3, solo: 0, team: 2, total: 9 })
  })

  it('⑦ 달성 점수를 못 넘기면 미션을 눌러도 0장', () => {
    const judged = { passed: false, succeeded: [['double', 'perfect'], ['turkey']], teamSucceeded: ['team-perfect'] }
    expect(countAward(SETUP, judged)).toEqual({ base: 0, personal: 0, solo: 0, team: 0, total: 0 })
  })
})

describe('미션 고르고 신청하기', () => {
  it('신청할 때마다 안에서만 쓰는 신청 번호가 1부터 차례로 붙고, 사람마다 고른 미션이 남는다. 레인은 접수할 때 정한다', () => {
    const state = must(addEntry(must(addEntry(openEvent(), [['double'], []], NOW)), [['zero']], NOW))
    expect(state.entries.map((e) => e.no)).toEqual([1, 2])
    expect(entryOf(state, 1)).toEqual({
      no: 1,
      status: 'waiting',
      players: [
        { picks: ['double'], succeeded: [] },
        { picks: [], succeeded: [] },
      ],
      passed: null,
      teamSucceeded: [],
      awarded: 0,
      drawn: 0,
      voided: 0,
      createdAt: NOW,
    })
  })

  it('취소한 팀의 신청 번호는 다시 쓰지 않는다', () => {
    const cancelled = must(cancelEntry(must(addEntry(openEvent(), [[]], NOW)), 1))
    expect(entryOf(cancelled, 1).status).toBe('cancelled')
    expect(must(addEntry(cancelled, [[]], NOW)).entries.map((e) => e.no)).toEqual([1, 2])
  })

  it('⑧ 한 사람이 3개까지 고를 수 있고, 4개째는 고를 수 없다', () => {
    // 사람마다 세므로 둘이 합쳐 6개여도 되고, 같은 미션을 함께 골라도 된다
    expect(addEntry(openEvent(), [['double', 'turkey', 'zero'], ['double', 'fifth', 'one-one']], NOW)).not.toBeNull()
    expect(addEntry(openEvent(), [[], ['double', 'turkey', 'zero', 'fifth']], NOW)).toBeNull()
  })

  it('최대 개수는 운영자가 정한 값을 따른다', () => {
    const one = openEvent(PRIZES_500, { ...SETUP, maxPicks: 1 })
    expect(addEntry(one, [['double']], NOW)).not.toBeNull()
    expect(addEntry(one, [['double', 'zero']], NOW)).toBeNull()
  })

  it.each([
    ['같은 미션을 두 번', ['double', 'double']],
    ['팀 미션', ['two-480']],
    ['혼자 하는 히든 미션', ['seven-ten']],
    ['없는 미션', ['nothing']],
  ])('%s 고를 수 없다', (_name, picks) => {
    expect(addEntry(openEvent(), [picks], NOW)).toBeNull()
  })

  it('팀 인원은 1명부터 6명까지', () => {
    const team = (size: number) => Array.from({ length: size }, () => [])
    expect(addEntry(openEvent(), team(1), NOW)).not.toBeNull()
    expect(addEntry(openEvent(), team(6), NOW)).not.toBeNull()
    expect(addEntry(openEvent(), team(0), NOW)).toBeNull()
    expect(addEntry(openEvent(), team(7), NOW)).toBeNull()
  })

  it.each(['preparing', 'paused', 'awaiting-round'] as const)('진행 중이 아니면(%s) 신청할 수 없다', (status) => {
    expect(canJoin({ ...openEvent(), status })).toBe(false)
    expect(addEntry({ ...openEvent(), status }, [[]], NOW)).toBeNull()
  })

  it('새 도전을 마감하면 신청할 수 없고, 이미 신청한 팀은 끝까지 접수하고 확인하고 뽑는다 [확정 2026-12-30]', () => {
    const closed = must(closeJoin(must(addEntry(openEvent(), [[]], NOW)), NOW))
    expect(canJoin(closed)).toBe(false)
    expect(addEntry(closed, [[]], NOW)).toBeNull()
    const judged = must(judgeAndStart(must(acceptEntry(closed, 1, 7)), 1, { passed: true, succeeded: [[]], teamSucceeded: [] }))
    expect(entryOf(must(drawRest(judged, NOW, pickLast)), 1)).toMatchObject({ status: 'done', drawn: 2 })
    expect(addEntry(must(reopenJoin(closed)), [[]], NOW)).not.toBeNull()
  })

  it('② 접수 전과 볼링 중에는 신청을 취소할 수 있고, 성공 확인을 한 뒤에는 취소할 수 없다', () => {
    const added = must(addEntry(openEvent(), [['double'], []], NOW))
    const accepted = must(acceptEntry(added, 1, 11))
    expect(entryOf(accepted, 1).status).toBe('bowling')
    expect(voidTickets(accepted, 1)).toBeNull()
    for (const state of [added, accepted]) {
      const cancelled = must(cancelEntry(state, 1))
      expect(entryOf(cancelled, 1)).toEqual({ ...entryOf(state, 1), status: 'cancelled' })
      expect(isAppState(cancelled)).toBe(true)
    }

    const judged = must(judgeEntry(accepted, 1, { ...FAILED, passed: true }))
    const done = must(judgeEntry(accepted, 1, FAILED))
    for (const state of [judged, must(startDrawing(judged, 1)), done, must(cancelEntry(added, 1)), must(cancelEntry(accepted, 1))]) {
      expect(cancelEntry(state, 1)).toBeNull()
      expect(acceptEntry(state, 1, 11)).toBeNull()
    }
  })

  it('접수하고 성공 확인을 해도 신청할 때 고른 미션은 그대로다 (낙장불입)', () => {
    const picks = [['double', 'zero'], []]
    const added = must(addEntry(openEvent(), picks, NOW))
    const accepted = must(acceptEntry(added, 1, 11))
    const judged = must(judgeAndStart(accepted, 1, { passed: true, succeeded: [['zero'], ['seven-ten']], teamSucceeded: [] }))
    for (const state of [added, accepted, judged]) expect(entryOf(state, 1).players.map((p) => p.picks)).toEqual(picks)
  })

  it('없는 팀에는 아무 일도 할 수 없다', () => {
    const state = ready(1)
    expect(acceptEntry(state, 9, 19)).toBeNull()
    expect(judgeEntry(state, 9, FAILED)).toBeNull()
    expect(startDrawing(state, 9)).toBeNull()
    expect(voidTickets(state, 9)).toBeNull()
  })
})

describe('레인 [확정 2026-12-30]', () => {
  const waiting = (teams: number) => {
    let state = openEvent()
    for (let i = 0; i < teams; i++) state = must(addEntry(state, [['double']], NOW))
    return state
  }

  it('접수할 때 누른 레인이 그 팀의 번호가 되고, 볼링을 마친 뒤에도 남는다', () => {
    const accepted = must(acceptEntry(waiting(1), 1, 7))
    expect(entryOf(accepted, 1)).toMatchObject({ status: 'bowling', lane: 7 })
    expect(bowlingOn(accepted, 7)?.no).toBe(1)
    expect(bowlingOn(accepted, 7, 1)).toBeUndefined()
    const judged = must(judgeEntry(accepted, 1, { passed: true, succeeded: [[]], teamSucceeded: [] }))
    expect(entryOf(judged, 1).lane).toBe(7)
    expect(bowlingOn(judged, 7)).toBeUndefined()
    expect(isAppState(JSON.parse(JSON.stringify(judged)))).toBe(true)
  })

  it.each([0, -1, 61, 1.5, Number.NaN])('볼링장에 없는 레인(%s)에는 접수하거나 옮길 수 없다', (lane) => {
    expect(acceptEntry(waiting(1), 1, lane)).toBeNull()
    expect(moveLane(must(acceptEntry(waiting(1), 1, 7)), 1, lane)).toBeNull()
  })

  it('레인 수를 적지 않았으면 접수할 수 없다', () => {
    const state = waiting(1)
    expect(acceptEntry({ ...state, setup: { ...state.setup, lanes: 0 } }, 1, 1)).toBeNull()
  })

  // 테이블 하나에 레인이 2개다. 7번과 8번이 한 테이블
  it.each<[string, number, number]>([
    ['7번을 쓰는 팀과 8번을 쓰는 팀', 7, 8],
    ['5·6·7번을 쓰는 팀과 8번을 쓰는 팀', 5, 8],
    ['7번을 쓰는 팀과 8·9·10번을 쓰는 팀', 7, 8],
  ])('다른 두 팀이 한 테이블을 나눠 써도 가장 낮은 레인으로 부르므로 번호가 겹치지 않는다: %s [확정 2026-12-30]', (_, a, b) => {
    const two = must(acceptEntry(must(acceptEntry(waiting(2), 1, a)), 2, b))
    expect(two.entries.map((e) => [e.status, e.lane])).toEqual([['bowling', a], ['bowling', b]])
    expect(two.entries.some(isReplaced)).toBe(false)
  })

  it('그 레인에 볼링 중으로 남은 앞 팀은 접수하면서 취소하고, 다른 레인의 팀은 그대로 둔다', () => {
    let state = must(acceptEntry(must(acceptEntry(waiting(3), 1, 7)), 2, 8))
    state = must(acceptEntry(state, 3, 7))
    expect(state.entries.map((e) => [e.no, e.status, e.lane])).toEqual([
      [1, 'cancelled', 7],
      [2, 'bowling', 8],
      [3, 'bowling', 7],
    ])
    expect(replacedTeam(state, 3)?.no).toBe(1)
    expect(state.entries.map(isReplaced)).toEqual([true, false, false])
    expect(isAppState(JSON.parse(JSON.stringify(state)))).toBe(true)
  })

  it('잘못 누른 접수를 되돌리면 접수하기 전과 똑같아진다. 취소한 앞 팀도 볼링 중으로 돌아온다', () => {
    const before = must(recordHidden(must(acceptEntry(waiting(2), 1, 7)), 1, { solo: [['perfect']], team: [] }))
    expect(undoAccept(must(acceptEntry(before, 2, 7)), 2)).toEqual(before)
    expect(undoAccept(must(acceptEntry(before, 2, 8)), 2)).toEqual(before)
    // 접수하지 않았거나, 볼링 중에 히든 미션까지 확인해 준 팀은 되돌리지 않는다
    expect(undoAccept(before, 2)).toBeNull()
    expect(undoAccept(before, 1)).toBeNull()
  })

  it('다음 팀을 접수하며 취소한 팀이 늦게 오면 성공을 확인하고 뽑을 수 있다. 그 레인의 새 팀은 그대로 친다', () => {
    const state = must(acceptEntry(must(acceptEntry(waiting(2), 1, 7)), 2, 7))
    const judged = must(judgeAndStart(state, 1, { passed: true, succeeded: [['double']], teamSucceeded: [] }))
    expect(entryOf(judged, 1)).toMatchObject({ status: 'drawing', awarded: 3, lane: 7 })
    expect(entryOf(judged, 2)).toEqual(entryOf(state, 2))
    expect(judged.entries.map(isReplaced)).toEqual([false, false])
    // 새 팀이 인증을 기다릴 때 앞 팀의 화면에 기다린다고 나오지 않게, 어느 팀에게 레인을 넘겼는지도 지운다
    expect(entryOf(judged, 1).replacedBy).toBeUndefined()
    // 새 팀의 접수를 되돌려도, 확인을 마친 앞 팀은 볼링 중으로 돌아가지 않는다
    expect(entryOf(must(undoAccept(judged, 2)), 1).status).toBe('drawing')
    // 직원이나 볼러가 취소한 신청은 확인할 수 없다
    const cancelled = must(cancelEntry(must(acceptEntry(waiting(1), 1, 7)), 1))
    expect(judgeEntry(cancelled, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })).toBeNull()
  })

  it('볼링을 마치고 뽑기나 상품을 기다리는 앞 팀은 같은 레인에 새 팀을 접수해도 그대로다', () => {
    const judged = must(judgeEntry(must(acceptEntry(waiting(2), 1, 7)), 1, { passed: true, succeeded: [[]], teamSucceeded: [] }))
    const next = must(acceptEntry(judged, 2, 7))
    expect(entryOf(next, 1)).toEqual(entryOf(judged, 1))
    expect(bowlingOn(next, 7)?.no).toBe(2)
  })

  it('레인을 옮겨도 고른 미션, 달성 점수, 볼링 중에 확인한 히든 미션은 그대로다', () => {
    const early = must(recordHidden(must(acceptEntry(waiting(1), 1, 7)), 1, { solo: [['perfect']], team: [] }))
    expect(entryOf(must(moveLane(early, 1, 9)), 1)).toEqual({ ...entryOf(early, 1), lane: 9 })
  })

  it('옮길 레인에서 다른 팀이 치고 있으면 두 팀의 레인을 서로 바꾼다. 아무 팀도 취소하지 않는다', () => {
    const two = must(acceptEntry(must(acceptEntry(waiting(2), 1, 7)), 2, 8))
    expect(must(moveLane(two, 1, 8)).entries.map((e) => [e.status, e.lane])).toEqual([['bowling', 8], ['bowling', 7]])
    // 2026-12-30 전에 접수해 레인이 없는 팀은 빈 레인으로만 옮긴다
    const { lane: _, ...old } = entryOf(two, 1)
    const mixed = { ...two, entries: [old, two.entries[1]] }
    expect(moveLane(mixed, 1, 8)).toBeNull()
    expect(entryOf(must(moveLane(mixed, 1, 9)), 1).lane).toBe(9)
  })

  it('레인을 옮겨도 접수하며 취소한 앞 팀이 저절로 되살아나지 않는다. 늦게 오면 확인할 수는 있다', () => {
    const two = must(acceptEntry(must(acceptEntry(waiting(3), 1, 7)), 2, 7))
    const moved = must(moveLane(two, 2, 17))
    expect(moved.entries.map((e) => [e.status, e.lane])).toEqual([['cancelled', 7], ['bowling', 17], ['waiting', undefined]])
    expect(entryOf(must(judgeEntry(moved, 1, { passed: true, succeeded: [['double']], teamSucceeded: [] })), 1).status).toBe('ready')
    // 그 뒤에 앞 팀의 레인에 다른 팀을 접수했으면, 접수를 되돌려도 앞 팀은 취소한 채로 둔다
    const taken = must(acceptEntry(moved, 3, 7))
    expect(must(undoAccept(taken, 2)).entries.map((e) => e.status)).toEqual(['cancelled', 'waiting', 'bowling'])
  })

  it('되돌린 팀을 다른 레인에 다시 접수하며 앞 팀을 취소했으면, 다시 되돌릴 때 그 앞 팀이 돌아온다', () => {
    // 2번이 1번의 레인에 접수했다가 옮겨 갔고, 그 레인에 4번이 왔다. 그 뒤에 2번의 접수를 되돌렸다
    const moved = must(moveLane(must(acceptEntry(must(acceptEntry(waiting(4), 1, 7)), 2, 7)), 2, 17))
    const undone = must(undoAccept(must(acceptEntry(moved, 4, 7)), 2))
    expect(undone.entries.map((e) => e.status)).toEqual(['cancelled', 'waiting', 'waiting', 'bowling'])
    // 1번이 늦게 와서 레인 번호를 부르면 직원은 이제 4번을 연다. 앞 팀으로 가는 길도 거기에 있어야 한다
    expect([replacedTeam(undone, 2), replacedTeam(undone, 4)?.no]).toEqual([undefined, 1])
    const again = must(acceptEntry(must(acceptEntry(undone, 3, 9)), 2, 9))
    expect(again.entries.map((e) => e.status)).toEqual(['cancelled', 'bowling', 'cancelled', 'bowling'])
    expect(must(undoAccept(again, 2)).entries.map((e) => e.status)).toEqual(['cancelled', 'waiting', 'bowling', 'bowling'])
  })

  it('되돌릴 때 그 레인에 온 팀에게 이미 앞 팀이 있으면, 그 앞 팀은 바뀌지 않는다', () => {
    // 2번이 1번의 레인에 접수했다가 옮겨 갔고, 그 레인에 3번이, 이어서 4번이 왔다. 그 뒤에 2번의 접수를 되돌렸다
    const moved = must(moveLane(must(acceptEntry(must(acceptEntry(waiting(4), 1, 7)), 2, 7)), 2, 17))
    const undone = must(undoAccept(must(acceptEntry(must(acceptEntry(moved, 3, 7)), 4, 7)), 2))
    expect(undone.entries.map((e) => e.status)).toEqual(['cancelled', 'waiting', 'cancelled', 'bowling'])
    // 7번 레인을 쓴 순서대로 1번, 3번, 4번으로 이어진다
    expect([replacedTeam(undone, 4)?.no, replacedTeam(undone, 3)?.no]).toEqual([3, 1])
    expect(must(undoAccept(undone, 4)).entries.map((e) => e.status)).toEqual(['cancelled', 'waiting', 'bowling', 'waiting'])
  })

  it('이미 있는 레인으로는 옮길 것이 없고, 볼링 중이 아니면 옮길 수 없다', () => {
    const accepted = must(acceptEntry(waiting(1), 1, 7))
    expect(moveLane(accepted, 1, 7)).toBeNull()
    expect(moveLane(waiting(1), 1, 8)).toBeNull()
    expect(moveLane(must(judgeEntry(accepted, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })), 1, 8)).toBeNull()
  })

  it('성공 확인을 지우고 볼링 중으로 되돌릴 때, 그 레인에서 다른 팀이 치고 있으면 되돌릴 수 없다', () => {
    const judged = must(judgeEntry(must(acceptEntry(waiting(2), 1, 7)), 1, { passed: true, succeeded: [[]], teamSucceeded: [] }))
    expect(clearJudgement(must(acceptEntry(judged, 2, 7)), 1)).toBeNull()
    expect(entryOf(must(clearJudgement(must(acceptEntry(judged, 2, 8)), 1)), 1)).toMatchObject({ status: 'bowling', lane: 7 })
  })
})

describe('성공 확인', () => {
  const bowling = () => join(openEvent(), [['double', 'zero'], ['turkey']])

  it('성공한 미션만큼 장수를 받고 뽑기를 기다린다', () => {
    const judged = must(judgeEntry(bowling(), 1, { passed: true, succeeded: [['double'], []], teamSucceeded: ['two-480'] }))
    expect(entryOf(judged, 1)).toMatchObject({
      status: 'ready',
      passed: true,
      players: [
        { picks: ['double', 'zero'], succeeded: ['double'] },
        { picks: ['turkey'], succeeded: [] },
      ],
      teamSucceeded: ['two-480'],
      awarded: 6,
    })
  })

  it('달성 점수를 못 넘기면 눌러 둔 미션도 실패로 남고, 0장으로 끝난다', () => {
    const judged = must(judgeEntry(bowling(), 1, { passed: false, succeeded: [['double'], ['turkey']], teamSucceeded: ['two-480'] }))
    expect(entryOf(judged, 1)).toMatchObject({ status: 'done', passed: false, teamSucceeded: [], awarded: 0 })
    expect(entryOf(judged, 1).players.map((p) => p.succeeded)).toEqual([[], []])
    expect(startDrawing(judged, 1)).toBeNull()
  })

  it('미통과로 잘못 눌러도 첫 뽑기 전이면 고칠 수 있고, 고친 값으로 바뀐다', () => {
    const wrong = must(judgeEntry(bowling(), 1, FAILED))
    const fixed = must(judgeEntry(wrong, 1, { passed: true, succeeded: [['double'], []], teamSucceeded: [] }))
    expect(entryOf(fixed, 1)).toMatchObject({ status: 'ready', passed: true, awarded: 5 })

    // 성공한 미션을 바꾸거나, 통과를 미통과로 되돌려도 앞에 누른 성공이 남지 않는다
    const none = { teamSucceeded: [], players: [{ succeeded: [] }, { succeeded: [] }] }
    const other = must(judgeEntry(fixed, 1, { passed: true, succeeded: [[], ['turkey']], teamSucceeded: ['two-480'] }))
    expect(entryOf(other, 1)).toMatchObject({
      status: 'ready',
      awarded: 6,
      players: [{ succeeded: [] }, { succeeded: ['turkey'] }],
    })
    expect(entryOf(must(judgeEntry(other, 1, FAILED)), 1)).toMatchObject({ status: 'done', passed: false, awarded: 0, ...none })

    // 뽑기 화면을 연 뒤에도 첫 장을 뽑기 전이면 고칠 수 있다. 그동안 다른 팀이 먼저 뽑을 수 있다
    const again = must(judgeEntry(must(startDrawing(other, 1)), 1, { ...FAILED, passed: true }))
    expect(entryOf(again, 1)).toMatchObject({ status: 'ready', awarded: 4, ...none })
  })

  it('기본 뽑기권이 0장이고 성공한 미션도 없으면, 통과해도 바로 완료된다', () => {
    const state = join(openEvent(PRIZES_500, { ...SETUP, baseDraws: 0 }), [[]])
    const judged = must(judgeEntry(state, 1, { passed: true, succeeded: [[]], teamSucceeded: [] }))
    expect(entryOf(judged, 1)).toMatchObject({ status: 'done', passed: true, awarded: 0 })
  })

  it.each(['paused', 'awaiting-round'] as const)('뽑기가 멈춘 동안(%s)에도 접수, 성공 확인, 취소는 할 수 있다', (status) => {
    const waiting: AppState = { ...must(addEntry(openEvent(), [[]], NOW)), status }
    expect(cancelEntry(waiting, 1)).not.toBeNull()
    const judged = must(judgeEntry(must(acceptEntry(waiting, 1, 11)), 1, { passed: true, succeeded: [[]], teamSucceeded: [] }))
    expect(entryOf(judged, 1)).toMatchObject({ status: 'ready', awarded: 2 })
    expect(voidTickets(judged, 1)).not.toBeNull()
  })

  it('한 장도 뽑기 전에 장수를 잘못 취소했으면 다시 눌러 되살릴 수 있다', () => {
    const voided = must(voidTickets(must(startDrawing(ready(2), 1)), 1))
    expect(entryOf(voided, 1)).toMatchObject({ status: 'done', voided: 2 })
    const again = must(judgeEntry(voided, 1, { passed: true, succeeded: [[]], teamSucceeded: [] }))
    expect(entryOf(again, 1)).toMatchObject({ status: 'ready', awarded: 2, voided: 0 })
    expect(ticketsLeft(entryOf(again, 1))).toBe(2)
  })

  it('한 장이라도 뽑은 뒤에는 고칠 수 없다', () => {
    const judgement = { passed: true, succeeded: [[]], teamSucceeded: [] }
    const drawn = drawTimes(must(startDrawing(ready(2), 1)), 1, pickLast)
    expect(judgeEntry(drawn, 1, judgement)).toBeNull()
    expect(judgeEntry(must(pauseEvent(drawn)), 1, judgement)).toBeNull()
    expect(judgeEntry(must(voidTickets(drawn, 1)), 1, judgement)).toBeNull()
  })

  it.each<[string, Judgement]>([
    ['고르지 않은 미션', { passed: true, succeeded: [['turkey'], []], teamSucceeded: [] }],
    ['같은 미션을 두 번', { passed: true, succeeded: [['double', 'double'], []], teamSucceeded: [] }],
    ['고른 미션과 고르지 않은 사이드 미션을 함께', { passed: true, succeeded: [['double', 'turkey'], []], teamSucceeded: [] }],
    ['팀 미션을 한 사람 몫으로', { passed: true, succeeded: [['two-480'], []], teamSucceeded: [] }],
    ['없는 미션을 한 사람 몫으로', { passed: true, succeeded: [['nothing'], []], teamSucceeded: [] }],
    ['혼자 하는 히든 미션을 한 사람이 11번', { passed: true, succeeded: [Array<string>(11).fill('seven-ten'), []], teamSucceeded: [] }],
    ['사이드 미션을 팀 미션으로', { passed: true, succeeded: [[], []], teamSucceeded: ['double'] }],
    ['혼자 하는 히든 미션을 팀 미션으로', { passed: true, succeeded: [[], []], teamSucceeded: ['seven-ten'] }],
    ['팀 미션을 11번', { passed: true, succeeded: [[], []], teamSucceeded: Array<string>(11).fill('two-480') }],
    ['팀 인원과 다른 수', { passed: true, succeeded: [[]], teamSucceeded: [] }],
  ])('%s 성공으로 누를 수 없다', (_name, judgement) => {
    expect(judgeEntry(bowling(), 1, judgement)).toBeNull()
  })

  it('팀 미션은 10번까지 성공으로 누를 수 있고, 저장한 뒤 다시 불러와도 그대로다', () => {
    const ten = Array<string>(10).fill('two-480')
    const judged = must(judgeEntry(bowling(), 1, { passed: true, succeeded: [[], []], teamSucceeded: [...ten, 'team-perfect'] }))
    expect(entryOf(judged, 1)).toMatchObject({ teamSucceeded: [...ten, 'team-perfect'], awarded: 4 + 10 + 1 })
    expect(isAppState(JSON.parse(JSON.stringify(judged)))).toBe(true)
  })

  it('혼자 온 볼러에게는 팀 미션을 줄 수 없다', () => {
    const alone = join(openEvent(), [[]])
    expect(judgeEntry(alone, 1, { passed: true, succeeded: [[]], teamSucceeded: ['two-480'] })).toBeNull()
  })

  it('혼자 하는 히든 미션은 고르지 않아도, 혼자 온 볼러도 인정한다 (BQ-14)', () => {
    const alone = join(openEvent(), [[]])
    const judged = must(judgeEntry(alone, 1, { passed: true, succeeded: [['seven-ten', 'seven-ten', 'perfect']], teamSucceeded: [] }))
    expect(entryOf(judged, 1)).toMatchObject({ status: 'ready', awarded: 2 + 2 + 1 })
    expect(isAppState(JSON.parse(JSON.stringify(judged)))).toBe(true)
  })

  it('퍼펙트와 팀 퍼펙트도 성공할 때마다 1장씩 받는다 [확정 2026-12-24]', () => {
    const twice = { passed: true, succeeded: [['perfect', 'perfect'], ['perfect']], teamSucceeded: ['team-perfect', 'team-perfect'] }
    expect(entryOf(must(judgeEntry(bowling(), 1, twice)), 1)).toMatchObject({ awarded: 4 + 3 + 2 })
  })

  it('고른 미션 3개를 모두 성공하고 히든 미션을 더 성공해도 된다 (최대 개수에 넣지 않는다)', () => {
    const picks = ['double', 'turkey', 'zero']
    const judged = must(judgeEntry(join(openEvent(), [picks]), 1, { passed: true, succeeded: [[...picks, 'seven-ten']], teamSucceeded: [] }))
    expect(entryOf(judged, 1)).toMatchObject({ awarded: 2 + 3 + 1 })
  })

  it('고른 미션을 두 번 성공했다고 적힌 기록은 망가진 것으로 본다', () => {
    const judged = must(judgeEntry(bowling(), 1, { passed: true, succeeded: [['double'], []], teamSucceeded: [] }))
    const twice = structuredClone(judged)
    twice.entries[0].players[0].succeeded.push('double')
    expect(isAppState(judged)).toBe(true)
    expect(isAppState(twice)).toBe(false)
  })

  it('접수하기 전이나 취소한 팀은 성공 여부를 누를 수 없다', () => {
    const waiting = must(addEntry(openEvent(), [[], []], NOW))
    expect(judgeEntry(waiting, 1, FAILED)).toBeNull()
    expect(judgeEntry(must(cancelEntry(waiting, 1)), 1, FAILED)).toBeNull()
  })
})

describe('성공 확인 뒤 바로 뽑기 시작 (Task 9-2)', () => {
  const PASSED: Judgement = { passed: true, succeeded: [['double'], []], teamSucceeded: [] }
  const bowling = () => join(openEvent(), [['double'], []])

  it('뽑을 장수가 있으면 저장하면서 바로 뽑는 중이 된다', () => {
    const state = must(judgeAndStart(bowling(), 1, PASSED))
    expect(entryOf(state, 1)).toMatchObject({ status: 'drawing', awarded: 5, drawn: 0 })
    expect(drawingEntry(state)?.no).toBe(1)
  })

  it('0장이면 뽑기를 시작하지 않고 완료된다', () => {
    const state = must(judgeAndStart(bowling(), 1, FAILED))
    expect(entryOf(state, 1)).toMatchObject({ status: 'done', awarded: 0 })
    expect(drawingEntry(state)).toBeUndefined()
  })

  it('이벤트가 멈춰 있으면 성공 확인만 저장하고, 다시 열면 뽑을 수 있다', () => {
    const state = must(judgeAndStart(must(pauseEvent(bowling())), 1, PASSED))
    expect(entryOf(state, 1)).toMatchObject({ status: 'ready', awarded: 5 })
    expect(startDrawing(must(resumeEvent(state)), 1)).not.toBeNull()
  })

  it('다른 팀이 뽑는 중이면 성공 확인만 저장하고, 뽑던 팀은 그대로다', () => {
    const first = must(judgeAndStart(join(bowling(), [[]]), 1, PASSED))
    const state = must(judgeAndStart(first, 2, { passed: true, succeeded: [[]], teamSucceeded: [] }))
    expect(state.entries.map((e) => e.status)).toEqual(['drawing', 'ready'])
  })

  it('첫 뽑기 전이면 뽑는 중에도 고쳐서 다시 시작하고, 한 장이라도 뽑으면 고칠 수 없다', () => {
    const state = must(judgeAndStart(bowling(), 1, PASSED))
    const fixed = must(judgeAndStart(state, 1, { ...PASSED, succeeded: [[], []] }))
    expect(entryOf(fixed, 1)).toMatchObject({ status: 'drawing', awarded: 4 })
    expect(judgeAndStart(must(drawForEntry(state, NOW, pickFirst)), 1, PASSED)).toBeNull()
  })

  it('팀을 잘못 불렀으면 장수를 그대로 두고 물러서 다른 팀을 부를 수 있다. 한 장이라도 뽑으면 못 물린다', () => {
    const two = must(judgeAndStart(join(bowling(), [[]]), 1, PASSED))
    const back = must(stopDrawing(two, 1))
    expect(entryOf(back, 1)).toEqual({ ...entryOf(two, 1), status: 'ready' })
    expect(drawingEntry(back)).toBeUndefined()
    expect(entryOf(must(judgeAndStart(back, 2, { passed: true, succeeded: [[]], teamSucceeded: [] })), 2).status).toBe('drawing')
    expect(stopDrawing(back, 1)).toBeNull()
    expect(stopDrawing(must(drawForEntry(two, NOW, pickFirst)), 1)).toBeNull()
  })

  it('뽑다가 자리를 비운 팀은 남은 장수를 그대로 두고 뽑기 대기로 옮겨, 이벤트를 멈추지 않고 다른 팀을 부른다 [확정 2026-12-29]', () => {
    const both = must(judgeEntry(join(bowling(), [[]]), 1, PASSED))
    const drawing = must(drawForEntry(must(startDrawing(both, 1)), NOW, pickFirst))
    const later = must(postponeDrawing(drawing, 1))
    expect(entryOf(later, 1)).toEqual({ ...entryOf(drawing, 1), status: 'ready' })
    expect(later).toMatchObject({ status: 'open', draws: drawing.draws, box: drawing.box, resultNo: null })
    expect(entryOf(must(startDrawing(later, 1)), 1)).toEqual(entryOf(drawing, 1))
    // 뽑는 중인 팀만 옮긴다
    expect(postponeDrawing(later, 1)).toBeNull()
    expect(postponeDrawing(drawing, 2)).toBeNull()
  })

  it('다른 팀에 잘못 눌렀으면 성공 확인을 지우고 볼링 중으로 되돌린다', () => {
    const before = bowling()
    const both: Judgement = { ...PASSED, teamSucceeded: ['two-480'] }
    const drawing = must(judgeAndStart(before, 1, both))
    const voided = must(voidTickets(drawing, 1))
    for (const state of [drawing, must(stopDrawing(drawing, 1)), voided, must(judgeEntry(before, 1, FAILED))]) {
      expect(must(clearJudgement(state, 1))).toEqual(before)
    }
    expect(clearJudgement(before, 1)).toBeNull()
    expect(clearJudgement(must(drawForEntry(drawing, NOW, pickFirst)), 1)).toBeNull()
  })

  it('규칙에 맞지 않는 성공이나 접수하지 않은 팀은 저장하지 않는다', () => {
    expect(judgeAndStart(bowling(), 1, { ...PASSED, succeeded: [['zero'], []] })).toBeNull()
    expect(judgeAndStart(must(addEntry(openEvent(), [['double'], []], NOW)), 1, PASSED)).toBeNull()
  })

  it('같은 미션을 받을 수 있는 횟수는 사이드 한 번, 히든 10번', () => {
    expect(Object.fromEntries(SETUP.missions.map((m) => [m.id, timesAllowed(m)]))).toEqual({
      double: 1,
      turkey: 1,
      zero: 1,
      fifth: 1,
      'one-one': 1,
      'seven-ten': 10,
      perfect: 10,
      'two-480': 10,
      'team-perfect': 10,
    })
  })
})

describe('볼링 중에 확인받은 히든 미션 [확정 2026-12-29]', () => {
  const pair = join(openEvent(), [['double'], []])
  const seen = { solo: [['perfect', 'seven-ten', 'seven-ten'], []], team: ['two-480'] }

  it('팀에 적어 두기만 하고 뽑기권은 주지 않는다. 다시 적으면 바뀌고, 하나도 없으면 지운다', () => {
    const kept = must(recordHidden(pair, 1, seen))
    expect(entryOf(kept, 1)).toEqual({ ...entryOf(pair, 1), early: seen })
    expect(earlyTimes(entryOf(kept, 1))).toBe(4)
    expect(earlyTimes(entryOf(pair, 1))).toBe(0)
    const less = must(recordHidden(kept, 1, { solo: [[], ['perfect']], team: [] }))
    expect(earlyTimes(entryOf(less, 1))).toBe(1)
    expect(entryOf(must(recordHidden(less, 1, { solo: [[], []], team: [] })), 1).early).toBeUndefined()
    expect(isAppState(JSON.parse(JSON.stringify(kept)))).toBe(true)
  })

  it('저장한 값이 볼러 수와 맞지 않으면 망가진 기록이다', () => {
    const kept = must(recordHidden(pair, 1, seen))
    const broken = (early: unknown) => isAppState({ ...kept, entries: [{ ...entryOf(kept, 1), early }] })
    expect(broken(seen)).toBe(true)
    expect(broken({ ...seen, solo: [['perfect']] })).toBe(false)
    expect(broken({ solo: seen.solo })).toBe(false)
    expect(broken('perfect')).toBe(false)
  })

  it('볼링 중일 때만, 히든 미션만 적을 수 있다', () => {
    const waiting = must(addEntry(openEvent(), [['double'], []], NOW))
    expect(recordHidden(waiting, 1, seen)).toBeNull()
    expect(recordHidden(must(judgeEntry(pair, 1, FAILED)), 1, seen)).toBeNull()
    expect(recordHidden(pair, 9, seen)).toBeNull()
    // 사이드 미션은 달성 점수를 통과한 뒤에 누른다
    expect(recordHidden(pair, 1, { ...seen, solo: [['double'], []] })).toBeNull()
    expect(recordHidden(pair, 1, { ...seen, solo: [['two-480'], []] })).toBeNull()
    expect(recordHidden(pair, 1, { ...seen, solo: [['perfect']] })).toBeNull()
    expect(recordHidden(pair, 1, { ...seen, team: ['perfect'] })).toBeNull()
    expect(recordHidden(pair, 1, { ...seen, team: Array(11).fill('two-480') })).toBeNull()
    const alone = join(openEvent(), [[]])
    expect(recordHidden(alone, 1, { solo: [['perfect']], team: ['two-480'] })).toBeNull()
    expect(recordHidden(alone, 1, { solo: [['perfect']], team: [] })).not.toBeNull()
  })

  it('성공 확인을 잘못 눌러 볼링 중으로 되돌려도 남는다', () => {
    const kept = must(recordHidden(pair, 1, seen))
    const judged = must(judgeAndStart(kept, 1, { passed: true, succeeded: [['double'], []], teamSucceeded: [] }))
    expect(must(clearJudgement(judged, 1))).toEqual(kept)
  })
})

describe('빠진 성공 더하기 [확정 2026-12-29]', () => {
  /** 볼러 1은 더블 스타트와 터키, 볼러 2는 끝자리 0을 골랐다. 더블 스타트만 성공으로 눌러 5장 */
  const base = { succeeded: [['double'], []], teamSucceeded: [] as string[] }
  const started = must(judgeAndStart(join(openEvent(), [['double', 'turkey'], ['zero']]), 1, { passed: true, ...base }))
  const midway = drawTimes(started, 2, pickLast)
  const finished = must(drawRest(started, NOW, pickLast))
  const more = { ...base, succeeded: [['double', 'turkey'], []] }

  it('뽑는 중이면 남은 장수만 늘어 이어서 뽑는다', () => {
    const added = must(addMissed(midway, 1, more))
    expect(entryOf(added, 1)).toMatchObject({ status: 'drawing', awarded: 6, drawn: 2, voided: 0 })
    expect(entryOf(added, 1).players[0].succeeded).toEqual(['double', 'turkey'])
    expect(added.draws).toBe(midway.draws)
    expect(entryOf(must(drawRest(added, NOW, pickLast)), 1)).toMatchObject({ status: 'done', drawn: 6 })
  })

  it('다 뽑은 팀은 뽑기 대기로 돌아가고 떠 있던 결과는 닫힌다. 바로 시작할 수 있으면 이어서 뽑는다', () => {
    expect(finished.resultNo).toBe(1)
    const added = must(addMissed(finished, 1, more))
    expect(entryOf(added, 1)).toMatchObject({ status: 'ready', awarded: 6, drawn: 5 })
    expect(added.resultNo).toBeNull()
    const again = must(addMissedAndStart(finished, 1, more))
    expect(drawingEntry(again)?.no).toBe(1)
    expect(ticketsLeft(entryOf(again, 1))).toBe(1)
    // 멈춰 있으면 더하기만 한다
    expect(entryOf(must(addMissedAndStart(must(pauseEvent(finished)), 1, more)), 1).status).toBe('ready')
  })

  it('다른 팀의 결과가 떠 있으면 닫지 않는다', () => {
    const next = join(closeResult(finished), [[]])
    const other = must(drawRest(must(judgeAndStart(next, 2, { passed: true, succeeded: [[]], teamSucceeded: [] })), NOW, pickLast))
    expect(must(addMissed(other, 1, more)).resultNo).toBe(2)
  })

  it('취소한 장수는 되살아나지 않고, 더한 것만 뽑는다', () => {
    const voided = must(voidTickets(midway, 1))
    expect(ticketsLeft(entryOf(must(addMissed(voided, 1, more)), 1))).toBe(1)
  })

  it('이미 인정한 성공을 빼거나, 미리 고르지 않은 사이드 미션을 더할 수 없다. 더한 것이 없어도 안 된다', () => {
    expect(addMissed(midway, 1, base)).toBeNull()
    expect(addMissed(midway, 1, { ...base, succeeded: [['turkey'], []] })).toBeNull()
    expect(addMissed(midway, 1, { ...base, succeeded: [['turkey', 'fifth'], []] })).toBeNull()
    expect(addMissed(midway, 1, { ...base, succeeded: [['double', 'fifth'], []] })).toBeNull()
    expect(addMissed(midway, 1, { ...base, succeeded: [['double'], ['turkey']] })).toBeNull()
    expect(addMissed(midway, 1, { ...base, succeeded: [['double', 'turkey']] })).toBeNull()
    // 히든 미션은 고르지 않아도 인정한다. 횟수는 줄일 수 없다
    const hidden = must(addMissed(midway, 1, { succeeded: [['double'], ['seven-ten', 'seven-ten']], teamSucceeded: ['two-480'] }))
    expect(entryOf(hidden, 1).awarded).toBe(8)
    expect(addMissed(hidden, 1, { succeeded: [['double', 'turkey'], ['seven-ten']], teamSucceeded: ['two-480'] })).toBeNull()
    expect(addMissed(hidden, 1, { succeeded: [['double', 'turkey'], ['seven-ten', 'seven-ten']], teamSucceeded: [] })).toBeNull()
    const alone = drawTimes(must(judgeAndStart(join(openEvent(), [[]]), 1, { passed: true, succeeded: [[]], teamSucceeded: [] })), 1, pickLast)
    expect(addMissed(alone, 1, { succeeded: [[]], teamSucceeded: ['two-480'] })).toBeNull()
  })

  it('첫 뽑기 전에는 성공 확인을 고치면 되고, 달성 점수를 못 넘긴 팀에는 더할 것이 없다', () => {
    expect(addMissed(started, 1, more)).toBeNull()
    expect(canAddMissed(started, entryOf(started, 1), TODAY)).toBe(false)
    const failed = must(judgeEntry(join(openEvent(), [['double', 'turkey'], ['zero']]), 1, FAILED))
    expect(addMissed(failed, 1, more)).toBeNull()
    expect(canAddMissed(failed, entryOf(failed, 1), TODAY)).toBe(false)
  })

  it('더할 수 있는 성공이 남은 팀에만 더하기가 나온다', () => {
    const only = (kind: 'personal' | 'team', picks: string[][]) => {
      const state = join(openEvent(PRIZES_500, { ...SETUP, missions: SETUP.missions.filter((m) => m.kind === kind) }), picks)
      const all = { passed: true, succeeded: picks.map((ids) => [...ids]), teamSucceeded: [] }
      const drawn = drawTimes(must(judgeAndStart(state, 1, all)), 1, pickLast)
      return canAddMissed(drawn, entryOf(drawn, 1), TODAY)
    }
    expect(canAddMissed(midway, entryOf(midway, 1), TODAY)).toBe(true)
    expect(canAddMissed(finished, entryOf(finished, 1), TODAY)).toBe(true)
    // 고른 사이드 미션을 모두 성공했다
    expect(only('personal', [['double'], []])).toBe(false)
    expect(only('team', [[], []])).toBe(true)
    // 혼자 온 볼러에게는 팀 히든 미션이 없다
    expect(only('team', [[]])).toBe(false)
  })

  it('어제 다 뽑고 끝난 팀에는 더할 수 없다. 뽑기권은 그날까지만 쓸 수 있어, 더하면 오늘 쓸 뽑기권이 새로 생긴다', () => {
    const nextDay = (time: string) => new Date(`2026-12-17T${time}:00+09:00`).getTime()
    const can = (state: AppState, now: number) => canAddMissed(state, entryOf(state, 1), now)
    expect(can(finished, nextDay('05:59'))).toBe(true)
    expect(can(finished, nextDay('06:00'))).toBe(false)
    // 저절로 정리한 것을 되돌려 뽑을 장수가 남은 팀에는 아직 더할 수 있다
    expect(can(must(pauseEvent(midway)), nextDay('10:00'))).toBe(true)
    // 밤새 영업해 어제 신청한 팀이 6시가 지나 마지막 장을 뽑았으면 아직 그날의 팀이다
    const draws = finished.draws.map((d, i, { length }) => (i < length - 1 ? d : { ...d, drawnAt: new Date(nextDay('06:20')).toISOString() }))
    expect(can({ ...finished, draws }, nextDay('07:00'))).toBe(true)
  })
})

describe('팀을 불러 뽑기', () => {
  it('③ 4장을 모두 뽑으면 0장이 되고, 남은 캡슐은 496개다', () => {
    const done = drawTimes(must(startDrawing(ready(4), 1)), 4, seededRandom(1))
    expect(ticketsLeft(entryOf(done, 1))).toBe(0)
    expect(entryOf(done, 1)).toMatchObject({ status: 'done', drawn: 4 })
    expect(capsulesLeft(done)).toBe(496)
    expect(done.draws.map((d) => d.id)).toEqual(['1-1', '1-2', '1-3', '1-4'])
    expect(drawForEntry(done, NOW, pickFirst)).toBeNull()
  })

  it('뽑은 상품의 이름, 등급, 회차, 시각이 팀과 함께 남는다', () => {
    const state = drawTimes(must(startDrawing(ready(2), 1)), 1, pickFirst)
    expect(state.draws).toEqual([
      {
        id: '1-1',
        entryNo: 1,
        prizeId: 's-latest-ball',
        prizeName: 'S사 최신형볼',
        grade: 1,
        round: 1,
        drawnAt: NOW,
        givenAt: null,
      },
    ])
    expect(entryOf(state, 1).status).toBe('drawing')
  })

  it('④ 3장 중 1장을 뽑고 취소하면 상품 1개는 남고 0장이 된다', () => {
    const state = must(voidTickets(drawTimes(must(startDrawing(ready(3), 1)), 1, pickLast), 1))
    expect(entryOf(state, 1)).toMatchObject({ status: 'done', awarded: 3, drawn: 1, voided: 2 })
    expect(ticketsLeft(entryOf(state, 1))).toBe(0)
    expect(state.draws).toHaveLength(1)
    expect(voidTickets(state, 1)).toBeNull()
  })

  it('⑤ 2장을 남기고 1등이 모두 나오면 팀에 2장을 보관하고, 새 회차에서 이어 뽑는다', () => {
    // PRIZES_10 은 1등이 3개. 5장 중 3장으로 1등이 모두 나온다
    const over = drawTimes(must(startDrawing(ready(5, PRIZES_10), 1)), 3, pickFirst)
    expect(over.status).toBe('awaiting-round')
    expect(entryOf(over, 1).status).toBe('ready')
    expect(ticketsLeft(entryOf(over, 1))).toBe(2)
    expect(drawForEntry(over, NOW, pickFirst)).toBeNull()
    expect(startDrawing(over, 1)).toBeNull()
    expect(pauseEvent(over)).toBeNull()
    expect(resumeEvent(over)).toBeNull()

    const next = must(openNextRound(over))
    const done = drawTimes(must(startDrawing(next, 1)), 2, pickLast)
    expect(entryOf(done, 1)).toMatchObject({ status: 'done', drawn: 5 })
    expect(done.draws.map((d) => d.round)).toEqual([1, 1, 1, 2, 2])
    expect(capsulesLeft(done)).toBe(8)
  })

  it('마지막 장으로 마지막 1등이 나오면 그 팀은 완료된다', () => {
    const over = drawTimes(must(startDrawing(ready(3, PRIZES_10), 1)), 3, pickFirst)
    expect(over.status).toBe('awaiting-round')
    expect(entryOf(over, 1).status).toBe('done')
  })

  it('이벤트를 멈추면 뽑던 장수를 팀에 보관하고, 다시 시작하면 이어 뽑는다', () => {
    const paused = must(pauseEvent(drawTimes(must(startDrawing(ready(3), 1)), 1, pickLast)))
    expect(entryOf(paused, 1).status).toBe('ready')
    expect(ticketsLeft(entryOf(paused, 1))).toBe(2)
    expect(startDrawing(paused, 1)).toBeNull()
    expect(pauseEvent(paused)).toBeNull()

    const resumed = must(resumeEvent(paused))
    expect(resumeEvent(resumed)).toBeNull()
    expect(entryOf(drawTimes(must(startDrawing(resumed, 1)), 2, pickLast), 1).status).toBe('done')
  })

  it('뽑기를 시작하지 않으면 뽑을 수 없다', () => {
    expect(drawForEntry(ready(2), NOW, pickFirst)).toBeNull()
  })
})

describe('한꺼번에 뽑기와 결과 보여 주기 (Task 10)', () => {
  const drawing = (tickets: number, prizes = PRIZES_500) => must(startDrawing(ready(tickets, prizes), 1))

  it('남은 장수를 한꺼번에 뽑으면 하나씩 뽑은 것과 기록이 같다', () => {
    const once = drawTimes(drawing(4), 1, pickFirst)
    expect(drawRest(once, NOW, seededRandom(7))).toEqual(drawTimes(once, 3, seededRandom(7)))
    const all = must(drawRest(drawing(4), NOW, seededRandom(7)))
    expect(capsulesLeft(all)).toBe(496)
    expect(drawsOf(all, 1).map((d) => d.id)).toEqual(['1-1', '1-2', '1-3', '1-4'])
    expect(entryOf(all, 1)).toMatchObject({ status: 'done', drawn: 4 })
  })

  it('한꺼번에 뽑다가 마지막 1등이 나오면 거기서 멈추고 나머지는 보관한다', () => {
    const over = must(drawRest(drawing(5, PRIZES_10), NOW, pickFirst))
    expect(over.status).toBe('awaiting-round')
    expect(entryOf(over, 1)).toMatchObject({ status: 'ready', drawn: 3 })
    expect(ticketsLeft(entryOf(over, 1))).toBe(2)
  })

  it('뽑는 팀이 없거나 이벤트가 멈췄으면 한꺼번에도 뽑을 수 없다', () => {
    expect(drawRest(ready(2), NOW, pickFirst)).toBeNull()
    expect(drawRest({ ...drawing(2), status: 'paused' }, NOW, pickFirst)).toBeNull()
  })

  it('차례가 끝나야 결과를 보여 줄 팀이 생기고, 닫으면 사라진다. 뽑은 기록은 남는다', () => {
    const one = drawTimes(drawing(2), 1, pickLast)
    expect(resultEntry(one)).toBeUndefined()
    const done = drawTimes(one, 1, pickLast)
    expect(resultEntry(done)?.no).toBe(1)
    const closed = closeResult(done)
    expect(resultEntry(closed)).toBeUndefined()
    expect(closed).toEqual({ ...done, resultNo: null })
    // 마지막 1등이 나와 멈춘 팀도 결과를 보여 준다
    expect(resultEntry(must(drawRest(drawing(5, PRIZES_10), NOW, pickFirst)))?.no).toBe(1)
  })

  it('다음 팀이 시작하면 앞 팀의 결과는 닫힌다', () => {
    const done = must(drawRest(drawing(2), NOW, pickLast))
    const next = must(judgeAndStart(join(done, [[]]), 2, { passed: true, succeeded: [[]], teamSucceeded: [] }))
    expect(next.resultNo).toBeNull()
    expect(drawingEntry(next)?.no).toBe(2)
  })

  it('뽑던 팀의 남은 장수를 취소하면 이미 뽑은 상품을 결과로 보여 준다. 한 장도 안 뽑았으면 보여 줄 것이 없다', () => {
    expect(resultEntry(must(voidTickets(drawTimes(drawing(3), 1, pickLast), 1)))?.no).toBe(1)
    expect(resultEntry(must(voidTickets(drawing(3), 1)))).toBeUndefined()
    // 보관해 둔 팀을 취소할 때는 지금 떠 있는 다른 팀의 결과를 바꾸지 않는다
    const kept = closeResult(must(drawRest(drawing(5, PRIZES_10), NOW, pickFirst)))
    expect(resultEntry(must(voidTickets(kept, 1)))).toBeUndefined()
  })
})

describe('여러 팀', () => {
  it('⑥ 세 팀이 함께 볼링 중이어도 기록이 섞이지 않는다', () => {
    let state = join(join(join(openEvent(), [['double'], []]), [['zero']]), [['turkey'], ['fifth'], []])
    state = must(judgeEntry(state, 2, { passed: true, succeeded: [['zero']], teamSucceeded: [] }))
    expect(state.entries.map((e) => e.status)).toEqual(['bowling', 'ready', 'bowling'])
    state = must(judgeEntry(state, 3, { passed: true, succeeded: [['turkey'], [], []], teamSucceeded: ['two-480'] }))
    state = must(judgeEntry(state, 1, FAILED))
    expect(state.entries.map((e) => e.awarded)).toEqual([0, 3, 8])

    // 뽑기는 한 번에 한 팀만
    state = must(startDrawing(state, 3))
    expect(startDrawing(state, 2)).toBeNull()
    expect(startDrawing(state, 3)).toBeNull()
    state = drawTimes(state, 8, seededRandom(3))
    state = drawTimes(must(startDrawing(state, 2)), 3, seededRandom(4))

    expect(state.draws.filter((d) => d.entryNo === 3)).toHaveLength(8)
    expect(state.draws.filter((d) => d.entryNo === 2)).toHaveLength(3)
    expect(capsulesLeft(state)).toBe(489)
    expect(state.entries.map((e) => e.status)).toEqual(['done', 'done', 'done'])
  })

  it('무엇을 하든 받은 상태는 바뀌지 않는다', () => {
    const frozen = (state: AppState) => {
      const copy = structuredClone(state)
      return { state, unchanged: () => expect(state).toEqual(copy) }
    }
    const judgement = { passed: true, succeeded: [['double'], []], teamSucceeded: ['two-480'] }
    const waiting = frozen(must(addEntry(openEvent(), [['double'], []], NOW)))
    cancelEntry(waiting.state, 1)
    addEntry(waiting.state, [[]], NOW)
    const bowling = frozen(must(acceptEntry(waiting.state, 1, 11)))
    waiting.unchanged()
    const judged = frozen(must(judgeEntry(bowling.state, 1, judgement)))
    bowling.unchanged()
    judgeAndStart(bowling.state, 1, judgement)
    moveLane(bowling.state, 1, 12)
    undoAccept(bowling.state, 1)
    cancelEntry(bowling.state, 1)
    changeSetup(bowling.state, { ...SETUP, name: '연말' })
    const cancelled = must(cancelOpen(bowling.state))
    changeSetup(cancelled, { ...SETUP, baseDraws: 5 })
    bowling.unchanged()
    voidTickets(judged.state, 1)
    closeDay(judged.state, NOW)
    const drawing = frozen(must(startDrawing(judged.state, 1)))
    judged.unchanged()
    drawForEntry(drawing.state, NOW, pickFirst)
    drawRest(drawing.state, NOW, pickFirst)
    stopDrawing(drawing.state, 1)
    postponeDrawing(drawing.state, 1)
    clearJudgement(drawing.state, 1)
    pauseEvent(drawing.state)
    drawing.unchanged()
    const early = { solo: [['perfect'], []], team: ['two-480'] }
    recordHidden(bowling.state, 1, early)
    bowling.unchanged()
    expect(early).toEqual({ solo: [['perfect'], []], team: ['two-480'] })
    const drawn = frozen(must(drawForEntry(drawing.state, NOW, pickLast)))
    addMissed(drawn.state, 1, { succeeded: [['double', 'perfect'], []], teamSucceeded: ['two-480'] })
    drawn.unchanged()
  })

  it('아무 순서로 4,000번 눌러도 장수, 캡슐, 기록이 서로 맞고 저장할 수 있다. 새 회차, 미션 바꾸기, 레인, 영업 끝내기도 섞는다', () => {
    const random = seededRandom(20261216)
    const int = (n: number) => Math.floor(random() * n)
    const some = (ids: readonly string[]) => ids.filter(() => random() < 0.5)
    const personal = SETUP.missions.filter((m) => m.kind === 'personal').map((m) => m.id)
    let state = openEvent(PRIZES_10)
    let opened = 10
    let left = 0
    let cancelledRounds = 0
    let addedTimes = 0
    let restored = 0
    /** 신청할 때의 이벤트 내용. 그 뒤에 무엇을 바꿔도 이 내용으로 확인해야 한다 */
    const given = new Map<number, AppState['setup']>()

    for (let i = 0; i < 4000; i++) {
      // 없는 팀과 끝난 팀도 고르되, 팀이 쌓여도 뽑기가 이어지게 넷 중 셋은 끝나지 않은 앞 팀 셋에서 고른다
      const active = state.entries.filter((e) => e.status !== 'done' && e.status !== 'cancelled').slice(0, 3)
      const no = int(4) === 0 || active.length === 0 ? 1 + int(state.entries.length + 1) : active[int(active.length)].no
      const entry = state.entries.find((e) => e.no === no)
      const players = entry?.players ?? []
      // 직원 화면에는 그 팀이 신청할 때 있던 팀 미션만 보인다
      const team = entry ? setupOf(state, entry).missions.filter((m) => m.kind === 'team').map((m) => m.id) : []
      const actions: (() => AppState | null)[] = [
        () => addEntry(state, Array.from({ length: 1 + int(6) }, () => some(personal).slice(0, 3)), NOW),
        () => (int(5) === 0 ? cancelEntry(state, no) : null),
        // 레인이 여섯뿐이라 같은 레인에 자주 겹친다
        () => acceptEntry(state, no, 1 + int(6)),
        () => (int(3) === 0 ? moveLane(state, no, 1 + int(6)) : null),
        () => (int(3) === 0 ? undoAccept(state, no) : null),
        () =>
          judgeEntry(state, no, {
            passed: random() < 0.8,
            succeeded: players.map((p) => some(p.picks)),
            teamSucceeded: players.length > 1 ? some(team) : [],
          }),
        () => recordHidden(state, no, { solo: players.map(() => (int(2) === 0 ? ['perfect'] : [])), team: [] }),
        () => {
          const mark = entry?.status === 'drawing' || int(5) === 0 ? entry : null
          if (!mark) return null
          const hidden = setupOf(state, mark).missions.filter((m) => m.kind === 'solo').map((m) => m.id)
          const succeeded = players.map((p) => [...p.succeeded, ...some([...p.picks.filter((id) => !p.succeeded.includes(id)), ...hidden])])
          const marks = { succeeded, teamSucceeded: mark.teamSucceeded }
          const next = int(2) === 0 ? addMissed(state, no, marks) : addMissedAndStart(state, no, marks)
          if (next) addedTimes += 1
          return next
        },
        () => startDrawing(state, no),
        () => (int(5) === 0 ? stopDrawing(state, no) : null),
        () => (int(5) === 0 ? postponeDrawing(state, no) : null),
        () => (int(5) === 0 ? clearJudgement(state, no) : null),
        () => drawForEntry(state, NOW, random),
        () => drawForEntry(state, NOW, random),
        () => (int(3) === 0 ? drawRest(state, NOW, random) : drawForEntry(state, NOW, random)),
        () => closeResult(state),
        () => (int(10) === 0 ? voidTickets(state, no) : null),
        () => (int(8) === 0 ? closeDay(state, NOW) : int(20) === 0 ? closeJoin(state, NOW) : null),
        () => {
          const back = undoClosing(state)
          if (back) restored += 1
          return back ?? reopenJoin(state)
        },
        () => (int(10) === 0 ? pauseEvent(state) : null),
        () => resumeEvent(state),
        () => {
          const next = openNextRound(state)
          if (!next) return null
          left += capsulesLeft(state)
          opened += 10
          return next
        },
        () => {
          // 이 테스트의 1회차에는 상품을 다시 여는 길이 없어 2회차부터만 취소한다. 자주 취소하면 회차가 나아가지 않는다
          const back = state.lastBox && int(10) === 0 ? cancelOpen(state) : null
          if (!back) return null
          left -= capsulesLeft(back)
          opened -= 10
          cancelledRounds += 1
          return back
        },
        // 미션 수와 뽑기권 수를 바꾼다. 열려 있으면 바뀌지 않는다
        () => changeSetup(state, { ...SETUP, baseDraws: 1 + int(5), missions: SETUP.missions.filter((m) => m.kind === 'personal' || int(2) === 0) }),
      ]
      state = actions[int(actions.length)]() ?? state
      for (const e of state.entries) {
        // 같은 객체면 넘어간다 (팀마다 글자로 바꿔 비교하면 느리다). 되돌려서 같은 내용이 된 것은 다른 객체여도 된다
        const setup = setupOf(state, e)
        if (!isSameRules(given.get(e.no) ?? setup, setup)) throw new Error(`${e.no}번의 이벤트 내용이 신청할 때와 달라졌습니다`)
        given.set(e.no, setup)
      }
      // 받은 장수는 그 뒤에 미션이나 뽑기권 수가 바뀌었어도 신청할 때의 내용으로 센 것이다
      const acted = state.entries.find((e) => e.no === no)
      if (acted && acted.passed !== null) {
        const { passed, teamSucceeded } = acted
        expect(acted.awarded).toBe(countAward(given.get(no)!, { passed, succeeded: acted.players.map((p) => p.succeeded), teamSucceeded }).total)
      }

      expect(isAppState(JSON.parse(JSON.stringify(state)))).toBe(true)
      expect(state.entries.filter((e) => e.status === 'drawing').length).toBeLessThanOrEqual(1)
      // 한 레인에 볼링 중인 팀은 하나뿐이다
      const lanes = state.entries.filter((e) => e.status === 'bowling').map((e) => e.lane)
      expect(new Set(lanes).size).toBe(lanes.length)
      // 남은 장수는 0보다 작지 않고, 남은 장수가 있는 팀은 뽑기 대기나 뽑는 중에만 있다. 팀마다 expect 를 부르면 느려서 어긋난 팀만 모은다
      const wrong = state.entries.filter(
        (e) => ticketsLeft(e) < 0 || ticketsLeft(e) > 0 !== (e.status === 'ready' || e.status === 'drawing'),
      )
      expect(wrong).toEqual([])
      expect(state.draws.length).toBe(state.entries.reduce((sum, e) => sum + e.drawn, 0))
      // 넣은 캡슐 = 뽑은 캡슐 + 통에 남은 캡슐 + 회차가 끝날 때 비운 캡슐
      expect(opened).toBe(state.draws.length + capsulesLeft(state) + left)
    }
    expect(state.box!.round).toBeGreaterThan(5)
    expect(cancelledRounds).toBeGreaterThan(0)
    expect(addedTimes).toBeGreaterThan(10)
    expect(restored).toBeGreaterThan(5)
    expect(state.pastSetups!.length).toBeGreaterThan(3)
    expect(state.draws.length).toBeGreaterThan(50)
    // 혼자 돌리면 3초쯤 걸린다. 여러 묶음을 함께 돌려 컴퓨터가 바쁠 때도 끝까지 가게 넉넉히 둔다
  }, 20_000)
})
