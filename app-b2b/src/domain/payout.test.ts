// Task 11: 상품 지급 규칙 (B-09)
import { describe, expect, it } from 'vitest'
import { PRIZES_10 } from '../../tests/fixtures/capsule'
import { NOW, openEvent } from '../../tests/fixtures/entry'
import { closeDay, forgetClosing, reopenJoin, sweepDay, undoClosing } from './closing'
import {
  acceptEntry,
  addEntry,
  addMissed,
  closeResult,
  drawForEntry,
  drawRest,
  judgeEntry,
  pauseEvent,
  postponeDrawing,
  startDrawing,
  voidTickets,
} from './entry'
import { giveRows, givePrizes, justFinished as finishedAt, lastGiven, notGivenCount, takeBack, takeBackAll } from './payout'
import type { AppState, DrawRecord, Grade } from './types'

const T1 = '2026-12-21T06:10:00.000Z'
const T2 = '2026-12-21T06:12:00.000Z'
const T3 = '2026-12-21T06:15:00.000Z'

const draw = (entryNo: number, order: number, prizeName: string, grade: Grade, more: Partial<DrawRecord> = {}): DrawRecord => ({
  id: `${entryNo}-${order}`,
  entryNo,
  prizeId: prizeName,
  prizeName,
  grade,
  round: 1,
  drawnAt: NOW,
  givenAt: null,
  ...more,
})
/** 1번: 스낵 3개와 볼 1개. 2번: 스낵 1개 */
const STATE: AppState = {
  ...openEvent(PRIZES_10),
  draws: [
    draw(1, 1, '스낵', 4),
    draw(1, 2, '볼', 1),
    draw(2, 1, '스낵', 4),
    draw(1, 3, '스낵', 4),
    draw(1, 4, '스낵', 4),
  ],
}
const SNACK = '4:스낵'
const BALL = '1:볼'
const times = (state: AppState) => state.draws.map((d) => d.givenAt)

describe('상품을 개수로 묶기', () => {
  it('같은 상품은 한 줄로 묶고, 높은 등급부터 보여 준다. 다른 팀의 상품은 섞지 않는다', () => {
    expect(giveRows(STATE, 1)).toEqual([
      { key: BALL, grade: 1, name: '볼', total: 1, left: 1, given: [] },
      { key: SNACK, grade: 4, name: '스낵', total: 3, left: 3, given: [] },
    ])
    expect(notGivenCount(STATE, 1)).toBe(4)
    expect(notGivenCount(STATE, 2)).toBe(1)
    expect(notGivenCount(STATE, 3)).toBe(0)
    expect(giveRows(STATE, 3)).toEqual([])
  })

  it('줄 것이 남은 상품이 위에 온다. 등급이 높아도 모두 주었으면 아래로 간다', () => {
    const state = givePrizes(STATE, 1, T1, { key: BALL, count: 1 })!
    expect(giveRows(state, 1).map((r) => [r.name, r.left])).toEqual([['스낵', 3], ['볼', 0]])
  })

  it('이름이 같아도 등급이 다르면 나누고, 회차가 달라도 같은 상품이면 묶는다', () => {
    const state = { ...STATE, draws: [...STATE.draws, draw(1, 5, '스낵', 3), draw(1, 6, '스낵', 4, { round: 2 })] }
    expect(giveRows(state, 1).map((r) => [r.key, r.total])).toEqual([[BALL, 1], ['3:스낵', 1], [SNACK, 4]])
  })
})

describe('방금 뽑기를 마친 팀', () => {
  /** 혼자 온 볼러마다 2장씩 받아 뽑기 대기 */
  const ready = (teams: number) => {
    let state = openEvent(PRIZES_10)
    for (let no = 1; no <= teams; no++) {
      state = acceptEntry(addEntry(state, [[]], NOW)!, no, no + 10)!
      state = judgeEntry(state, no, { passed: true, succeeded: [[]], teamSucceeded: [] })!
    }
    return state
  }
  const last = () => 0.99
  /** 뽑은 바로 그때 직원 화면을 본다 */
  const justFinished = (state: AppState) => finishedAt(state, Date.parse(NOW))
  const finish = (state: AppState, no: number) => drawRest(startDrawing(state, no)!, NOW, last)!

  it('다 뽑으면 그 팀이고, 결과 화면을 닫아도 그대로다. 상품을 다 주면 없다', () => {
    const state = finish(ready(2), 1)
    expect(justFinished(ready(2))).toBeUndefined()
    expect(justFinished(state)?.no).toBe(1)
    expect(justFinished(closeResult(state))?.no).toBe(1)
    expect(justFinished(givePrizes(state, 1, T1, { key: SNACK, count: 1 })!)?.no).toBe(1)
    expect(justFinished(givePrizes(state, 1, T1)!)).toBeUndefined()
  })

  it('다음 팀이 뽑는 동안에는 없고, 다 뽑으면 다음 팀으로 바뀐다. 앞 팀으로 되돌아가지 않는다', () => {
    const drawing = drawForEntry(startDrawing(finish(ready(2), 1), 2)!, NOW, last)!
    expect(justFinished(drawing)).toBeUndefined()
    const both = drawForEntry(drawing, NOW, last)!
    expect(justFinished(both)?.no).toBe(2)
    expect(justFinished(givePrizes(both, 2, T1)!)).toBeUndefined()
  })

  it('나중에 이어 뽑기로 했거나 멈춘 팀은 아직 마친 것이 아니다. 남은 장수를 취소하면 마친 것이다', () => {
    const drawing = drawForEntry(startDrawing(ready(1), 1)!, NOW, last)!
    expect(justFinished(postponeDrawing(drawing, 1)!)).toBeUndefined()
    expect(justFinished(pauseEvent(drawing)!)).toBeUndefined()
    expect(justFinished(voidTickets(drawing, 1)!)?.no).toBe(1)
  })

  it('1등이 모두 나와 남은 장수를 보관한 팀은 상품부터 받는다', () => {
    let state = finish(finish(ready(3), 1), 2)
    // 1등 3개 중 마지막이 3번의 첫 장에서 나온다
    state = { ...state, box: { ...state.box!, remaining: { ...state.box!.remaining, [state.box!.prizes[0].id]: 1 } } }
    for (const p of state.box!.prizes.slice(1)) if (p.grade === 1) state.box!.remaining[p.id] = 0
    state = drawForEntry(startDrawing(state, 3)!, NOW, () => 0)!
    expect(state.status).toBe('awaiting-round')
    expect(justFinished(state)).toMatchObject({ no: 3, status: 'ready' })
  })

  it('어제 뽑은 팀은 방금 마친 것이 아니다. 자정을 넘겨도 새벽 6시까지는 그날이다', () => {
    const night = new Date('2026-12-29T23:50').toISOString()
    const state = drawRest(startDrawing(ready(1), 1)!, night, last)!
    expect(finishedAt(state, new Date('2026-12-30T00:20').getTime())?.no).toBe(1)
    expect(finishedAt(state, new Date('2026-12-30T10:00').getTime())).toBeUndefined()
  })

  it('영업을 끝낸 뒤 늦게 온 팀을 다시 확인해 다 뽑았으면 방금 마친 팀이다', () => {
    const closed = closeDay(ready(1), NOW)!
    const again = judgeEntry(closed, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!
    const later = new Date(Date.parse(NOW) + 60_000).toISOString()
    const done = drawRest(startDrawing(again, 1)!, later, last)!
    expect(finishedAt(done, Date.parse(later))?.no).toBe(1)
  })

  it('나중에 이어 뽑기로 한 팀의 남은 뽑기권을 영업을 끝내며 취소해도, 방금 마친 팀으로 보지 않는다', () => {
    const kept = postponeDrawing(drawForEntry(startDrawing(ready(1), 1)!, NOW, last)!, 1)!
    const closed = closeDay(kept, NOW)!
    expect(closed.entries[0].status).toBe('done')
    expect(notGivenCount(closed, 1)).toBe(1)
    expect(justFinished(closed)).toBeUndefined()

    // 새 도전을 다시 받다가 한 번 더 끝내도 같다. 정리한 기록은 나중 것으로 바뀐다
    const again = closeDay(reopenJoin(closed)!, NOW)!
    expect(again.closing).toBeUndefined()
    expect(justFinished(again)).toBeUndefined()
    const late = closeDay(addEntry(reopenJoin(closed)!, [[]], NOW)!, NOW)!
    expect(late.closing?.teams.map((t) => t.no)).toEqual([2])
    expect(justFinished(late)).toBeUndefined()
  })

  it('밤새 영업하다 저절로 정리한 팀도, 그 안내를 닫은 뒤에도 방금 마친 팀으로 보지 않는다', () => {
    const at = (time: string) => new Date(`2026-12-30T${time}`)
    let state = acceptEntry(addEntry(openEvent(PRIZES_10), [[]], at('05:30').toISOString())!, 1, 11)!
    state = judgeEntry(state, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!
    state = postponeDrawing(drawForEntry(startDrawing(state, 1)!, at('06:20').toISOString(), last)!, 1)!
    const swept = sweepDay(state, at('09:25').getTime())!
    expect(swept.closing?.teams).toEqual([{ no: 1, from: 'ready', tickets: 1 }])
    expect(finishedAt(swept, at('09:25').getTime())).toBeUndefined()
    expect(finishedAt(forgetClosing(swept)!, at('09:26').getTime())).toBeUndefined()
  })

  it('끝내기를 되돌렸거나 빠진 성공을 더해 다시 뽑기 시작한 팀은, 다 뽑으면 방금 마친 팀이다', () => {
    const kept = postponeDrawing(drawForEntry(startDrawing(ready(1), 1)!, NOW, last)!, 1)!
    const closed = closeDay(kept, NOW)!
    const back = undoClosing(closed)!
    expect(JSON.parse(JSON.stringify(back))).toEqual(JSON.parse(JSON.stringify(kept)))
    // 되돌린 팀은 끝내기 전과 똑같다. 직원이 남은 장수를 취소하면 마친 것이다
    expect(justFinished(voidTickets(back, 1)!)?.no).toBe(1)
    const more = addMissed(closed, 1, { succeeded: [['perfect']], teamSucceeded: [] })!
    expect(justFinished(drawRest(startDrawing(more, 1)!, NOW, last)!)?.no).toBe(1)
  })
})

describe('지급', () => {
  it('4개 중 1개를 주면 3개가 남고, 그 상품을 다시 주려 해도 시각이 바뀌지 않는다 (Task 11 완료 확인)', () => {
    const once = givePrizes(STATE, 1, T1, { key: BALL, count: 1 })!
    expect(notGivenCount(once, 1)).toBe(3)
    expect(givePrizes(once, 1, T2, { key: BALL, count: 1 })).toBeNull()
    expect(giveRows(once, 1).at(-1)).toMatchObject({ name: '볼', left: 0, given: [{ at: T1, count: 1 }] })
  })

  it('같은 상품은 정한 개수만큼만, 먼저 뽑은 것부터 준다', () => {
    const state = givePrizes(STATE, 1, T1, { key: SNACK, count: 2 })!
    expect(times(state)).toEqual([T1, null, null, T1, null])
    expect(giveRows(state, 1)[1]).toMatchObject({ total: 3, left: 1, given: [{ at: T1, count: 2 }] })
  })

  it('남은 상품을 모두 줄 때 이미 준 것의 시각과 다른 팀의 상품은 그대로 둔다', () => {
    const state = givePrizes(givePrizes(STATE, 1, T1, { key: SNACK, count: 1 })!, 1, T2)!
    expect(times(state)).toEqual([T1, T2, null, T2, T2])
    expect(giveRows(state, 1)[1].given).toEqual([{ at: T1, count: 1 }, { at: T2, count: 2 }])
    expect(givePrizes(state, 1, T3)).toBeNull()
  })

  it('준 순서는 기록 순서가 아니라 시각으로 정한다', () => {
    const draws = [draw(1, 1, '스낵', 4, { givenAt: T2 }), draw(1, 2, '스낵', 4, { givenAt: T1 })]
    expect(giveRows({ ...STATE, draws }, 1)[0].given.map((g) => g.at)).toEqual([T1, T2])
  })
})

describe('지급 취소', () => {
  it('그때 한 번에 준 그 상품만 되돌린다', () => {
    const state = givePrizes(givePrizes(STATE, 1, T1, { key: SNACK, count: 1 })!, 1, T2)!
    expect(times(takeBack(state, 1, SNACK, T2)!)).toEqual([T1, T2, null, null, null])
    expect(times(takeBack(state, 1, SNACK, T1)!)).toEqual([null, T2, null, T2, T2])
    expect(times(takeBack(state, 1, BALL, T2)!)).toEqual([T1, null, null, T2, T2])
  })

  it('다른 팀에 같은 시각에 준 상품은 그대로 두고, 되돌릴 것이 없으면 null', () => {
    const both = givePrizes(givePrizes(STATE, 1, T1)!, 2, T1)!
    const back = takeBack(both, 1, SNACK, T1)!
    expect(notGivenCount(back, 1)).toBe(3)
    expect(notGivenCount(back, 2)).toBe(0)
    expect(takeBack(back, 1, SNACK, T1)).toBeNull()
    expect(takeBack(STATE, 1, SNACK, T1)).toBeNull()
  })

  it('모두 지급을 되돌리면 그때 함께 준 것만 돌아오고, 그 전에 따로 준 상품과 다른 팀의 상품은 그대로다 [확정 2026-12-29]', () => {
    const some = givePrizes(givePrizes(STATE, 1, T1, { key: SNACK, count: 1 })!, 2, T2)!
    const all = givePrizes(some, 1, T2)!
    expect(lastGiven(all, 1)).toEqual({ at: T2, count: 3, kinds: 2 })
    expect(takeBackAll(all, 1, T2)).toEqual(some)
    expect(takeBackAll(some, 1, T2)).toBeNull()
  })

  it('가장 나중에 준 것은 기록 순서가 아니라 시각으로 정한다. 준 것이 없으면 null', () => {
    const later = givePrizes(givePrizes(STATE, 1, T3, { key: SNACK, count: 1 })!, 1, T2)!
    expect(lastGiven(later, 1)).toEqual({ at: T3, count: 1, kinds: 1 })
    expect(lastGiven(STATE, 1)).toBeNull()
    expect(lastGiven(later, 2)).toBeNull()
  })
})
