// Task 7: 이벤트 열기, 첫 뽑기 전 열기 취소, 연습 기록 지우기, 열린 동안 고칠 수 있는 것 (PRD_B2B 9장 예시 500개)
// Task 13: 새 회차 열기, 미션이 바뀐 뒤에도 먼저 신청한 팀은 신청할 때의 내용으로 확인하기
import { describe, expect, it } from 'vitest'
import { EXAMPLE_PRIZES } from '../data/examplePrizes'
import { SHEET_NOTICE, SHEET_SCORE_RULES } from '../data/sheetRules'
import { createInitialState } from '../storage/store'
import { isAppState } from '../storage/validate'
import { NOW, SETUP, openEvent as openedFixture } from '../../tests/fixtures/entry'
import { PRIZES_10, pickFirst, pickLast } from '../../tests/fixtures/capsule'
import { countAll } from './capsule'
import { closeDay } from './closing'
import {
  acceptEntry,
  addEntry,
  clearJudgement,
  drawForEntry,
  hasOldSetup,
  isBeforeFirstDraw,
  judgeEntry,
  pauseEvent,
  setupOf,
  startDrawing,
  ticketsLeft,
  voidTickets,
} from './entry'
import {
  canCancelOpen,
  canOpen,
  cancelOpen,
  changeSetup,
  clearRecords,
  hasRecords,
  isPrizeListLocked,
  isSameAsLastRound,
  isSetupLocked,
  openEvent,
  openNextRound,
  restoreRecords,
} from './event'
import { givePrizes } from './payout'
import { NO_SCORE_RULES, kindsToAsk } from './score'
import { keepStructure } from './setup'
import type { AppState } from './types'

const must = <T,>(value: T | null): T => {
  if (value === null) throw new Error('할 수 있는 일이어야 합니다')
  return value
}
/** 예시 상품 18종 500개와 시트 값, 레인 수로 준비한 상태 */
const ready = (): AppState => {
  const start = createInitialState()
  return { ...start, setup: { ...start.setup, lanes: 60 }, prizes: [...EXAMPLE_PRIZES] }
}
/** 1번 팀이 볼링을 마치고 뽑기를 시작한 상태 (아직 한 장도 뽑지 않음) */
const drawingTeam = (state: AppState) => {
  const joined = must(acceptEntry(must(addEntry(state, [[]], NOW, kindsToAsk(state.setup.scoreRules).slice(0, 1))), 1, 11))
  return must(startDrawing(must(judgeEntry(joined, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })), 1))
}

describe('이벤트 열기', () => {
  it('예시 구성으로 열면 1회차가 500/500으로 시작하고, 상품 입력과 이벤트 내용은 그대로 남는다', () => {
    const state = ready()
    const opened = must(openEvent(state))
    expect(opened.status).toBe('open')
    expect(opened.box?.round).toBe(1)
    expect(countAll(opened.box!.prizes, opened.box!.remaining)).toBe(500)
    expect(opened.prizes).toEqual(state.prizes)
    expect(opened.setup).toEqual(state.setup)
    expect(isAppState(opened)).toBe(true)
  })

  it('상품에 고칠 점이 있거나 이벤트 이름·레인 수·달성 점수가 없으면 열 수 없다', () => {
    expect(openEvent(createInitialState())).toBeNull()
    expect(openEvent({ ...ready(), prizes: EXAMPLE_PRIZES.filter((p) => p.grade !== 1) })).toBeNull()
    expect(openEvent({ ...ready(), setup: { ...SETUP, name: ' ' } })).toBeNull()
    expect(openEvent({ ...ready(), setup: { ...SETUP, lanes: 0 } })).toBeNull()
    expect(openEvent({ ...ready(), setup: { ...SETUP, basePerPerson: 0 } })).toBeNull()
    expect(canOpen(ready())).toBe(true)
  })

  it('미션이 하나도 없어도 열 수 있다 [확정 2026-12-17]', () => {
    expect(openEvent({ ...ready(), setup: { ...SETUP, missions: [] } })).not.toBeNull()
  })

  it('이미 열린 이벤트는 다시 열 수 없다', () => {
    expect(openEvent(openedFixture())).toBeNull()
  })

  it('전에 새 도전을 마감해 두었어도, 새로 열면 다시 받는다', () => {
    expect(must(openEvent({ ...ready(), joinClosedAt: NOW }))).toEqual(must(openEvent(ready())))
  })
})

describe('열기 취소: 첫 뽑기 전까지만 [확정 2026-12-17]', () => {
  it('아직 아무도 뽑지 않았으면 준비 중으로 돌아가고, 신청한 팀은 남는다. 뽑기를 시작하려던 팀은 뽑기 대기로', () => {
    const state = drawingTeam(must(openEvent(ready())))
    expect(state.entries[0].status).toBe('drawing')
    expect(canCancelOpen(state)).toBe(true)
    const cancelled = must(cancelOpen(state))
    expect(cancelled).toMatchObject({ status: 'preparing', box: null, prizes: state.prizes, setup: state.setup })
    expect(cancelled.entries).toEqual([{ ...state.entries[0], status: 'ready' }])
    // 고친 뒤 다시 열 수 있다
    expect(must(openEvent(cancelled)).box?.round).toBe(1)
  })

  it('멈춘 동안에도 아무도 뽑지 않았으면 취소할 수 있다', () => {
    expect(cancelOpen(must(pauseEvent(must(openEvent(ready())))))).toMatchObject({ status: 'preparing', box: null })
  })

  it('한 명이라도 뽑으면 취소할 수 없다', () => {
    const drawn = must(drawForEntry(drawingTeam(must(openEvent(ready()))), NOW, () => 0))
    expect(canCancelOpen(drawn)).toBe(false)
    expect(cancelOpen(drawn)).toBeNull()
  })

  it('준비 중이거나 새 회차를 기다리는 동안에는 취소할 것이 없다', () => {
    expect(cancelOpen(ready())).toBeNull()
    expect(cancelOpen(over())).toBeNull()
  })
})

/** 1등이 3개뿐인 1회차에서 1번이 5장 중 3장으로 1등을 모두 뽑고 2장을 보관한 상태 */
const over = (): AppState => {
  const opened = openedFixture(PRIZES_10, { ...SETUP, baseDraws: 5 })
  let state = drawingTeam(opened)
  for (let i = 0; i < 3; i++) state = must(drawForEntry(state, NOW, pickFirst))
  expect(state.status).toBe('awaiting-round')
  return state
}
const startAndDraw = (state: AppState) => must(drawForEntry(must(startDrawing(state, 1)), NOW, pickLast))

describe('새 회차 열기 (Task 13, B-10)', () => {
  it('지난 구성 그대로 열면 통이 가득 찬 제2회차가 되고, 기록은 그대로 남아 보관한 2장을 이어서 뽑는다', () => {
    const last = over()
    expect(isSameAsLastRound(last)).toBe(true)
    const next = must(openNextRound(last))
    expect(next.status).toBe('open')
    expect(next.box?.round).toBe(2)
    expect(countAll(next.box!.prizes, next.box!.remaining)).toBe(10)
    expect(next.draws).toEqual(last.draws)
    expect(next.entries).toEqual(last.entries)
    expect(isAppState(next)).toBe(true)

    expect(ticketsLeft(next.entries[0])).toBe(2)
    expect(startAndDraw(next).draws.map((d) => d.round)).toEqual([1, 1, 1, 2])
  })

  it('수량을 바꿔 열면 바꾼 수량으로 시작한다. 지난 회차의 통은 바뀌지 않는다', () => {
    const last = over()
    const prizes = last.prizes.map((p) => (p.grade === 1 ? { ...p, quantity: 5 } : p))
    const edited = { ...last, prizes }
    expect(isSameAsLastRound(edited)).toBe(false)
    const next = must(openNextRound(edited))
    expect(next.box!.prizes).toEqual(prizes)
    expect(next.lastBox).toEqual(last.box)
  })

  it('순서만 다르거나 이름 앞뒤에 빈칸이 있는 것은 지난 회차와 같은 구성이다', () => {
    const last = over()
    const prizes = last.prizes.map((p) => ({ ...p, name: ` ${p.name} ` })).reverse()
    expect(isSameAsLastRound({ ...last, prizes })).toBe(true)
    expect(isSameAsLastRound({ ...last, prizes: prizes.map((p) => ({ ...p, id: `again-${p.id}` })) })).toBe(true)
    expect(isSameAsLastRound({ ...last, prizes: prizes.slice(1) })).toBe(false)
    expect(isSameAsLastRound({ ...last, prizes: prizes.map((p) => (p.id === 'bag' ? { ...p, grade: 2 as const } : p)) })).toBe(false)
    expect(isSameAsLastRound({ ...last, prizes: prizes.map((p, i) => (i === 0 ? { ...p, name: '새 상품' } : p)) })).toBe(false)
  })

  it('지난 회차에 이미 준 상품은 새 회차를 열거나 열기를 취소해도 준 것으로 남는다', () => {
    const given = must(givePrizes(over(), 1, NOW))
    expect(given.draws.every((d) => d.givenAt !== null)).toBe(true)
    const next = must(openNextRound(given))
    expect(next.draws).toEqual(given.draws)
    expect(must(cancelOpen(next)).draws).toEqual(given.draws)
  })

  it('지난 회차의 결과 화면이 떠 있으면 새 회차를 열 때 닫는다', () => {
    const last = over()
    expect(last.resultNo).toBe(1)
    expect(must(openNextRound(last)).resultNo).toBeNull()
  })

  it('1등이 남았거나 멈췄거나 준비 중이면 열 수 없고, 상품이나 이벤트 내용에 고칠 점이 있어도 열 수 없다', () => {
    const last = over()
    const opened = openedFixture(PRIZES_10)
    expect(openNextRound(opened)).toBeNull()
    expect(openNextRound(must(pauseEvent(opened)))).toBeNull()
    expect(openNextRound(ready())).toBeNull()
    expect(openNextRound({ ...last, prizes: last.prizes.filter((p) => p.grade !== 1) })).toBeNull()
    expect(openNextRound({ ...last, setup: { ...last.setup, basePerPerson: 0 } })).toBeNull()
  })

  it('아무도 뽑기 전이면 열기를 취소하고 새 회차 준비로 돌아간다. 적은 상품과 팀, 뽑기 기록은 남는다', () => {
    const last = over()
    const prizes = last.prizes.map((p) => (p.grade === 1 ? { ...p, quantity: 5 } : p))
    const next = must(openNextRound({ ...last, prizes }))
    // 뽑기를 시작하려던 팀은 뽑기 대기로 돌아간다. 멈춘 동안에도 취소할 수 있다
    for (const state of [must(startDrawing(next, 1)), must(pauseEvent(next))]) {
      expect(canCancelOpen(state)).toBe(true)
      const cancelled = must(cancelOpen(state))
      expect(cancelled).toEqual({ ...last, prizes, resultNo: null })
      expect(isAppState(cancelled)).toBe(true)
      expect(must(openNextRound(cancelled)).box?.round).toBe(2)
    }
  })

  it('새 회차에서 한 장이라도 뽑으면 열기를 취소할 수 없다', () => {
    const drawn = startAndDraw(must(openNextRound(over())))
    expect(canCancelOpen(drawn)).toBe(false)
    expect(cancelOpen(drawn)).toBeNull()
  })

  it('3회차를 열었다 취소하면 끝난 2회차로 돌아간다', () => {
    const second = must(openNextRound(over()))
    const box = second.box!
    const secondOver: AppState = {
      ...second,
      status: 'awaiting-round',
      box: { ...box, remaining: { ...box.remaining, ...Object.fromEntries(box.prizes.filter((p) => p.grade === 1).map((p) => [p.id, 0])) } },
    }
    const third = must(openNextRound(secondOver))
    expect(third).toMatchObject({ box: { round: 3 }, lastBox: { round: 2 } })
    expect(isAppState(third)).toBe(true)
    expect(must(cancelOpen(third)).box).toEqual(secondOver.box)
  })
})

describe('미션 바꾸기: 먼저 신청한 팀은 신청할 때의 내용으로 [확정 2026-12-22]', () => {
  const pass = { passed: true, succeeded: [['turkey']], teamSucceeded: [] }
  /** 터키를 고른 1번이 볼링 중일 때 열기를 취소한 상태 */
  const bowling = () => must(cancelOpen(must(acceptEntry(must(addEntry(openedFixture(), [['turkey']], NOW)), 1, 11))))
  /** 터키와 2인 480점을 끄고 기본 뽑기권을 4장으로 (옛 내용으로 센 장수와 새 내용으로 센 장수가 같아지지 않게) */
  const CHANGED = { ...SETUP, baseDraws: 4, missions: SETUP.missions.filter((m) => m.id !== 'turkey' && m.id !== 'two-480') }

  it('볼링 중인 팀이 있어도 바꿀 수 있고, 그 팀은 신청할 때의 미션과 뽑기권 수로 확인한다', () => {
    const state = changeSetup(bowling(), CHANGED)
    expect(state.setup).toEqual(CHANGED)
    expect(isAppState(state)).toBe(true)
    expect(setupOf(state, state.entries[0])).toEqual(SETUP)
    expect(hasOldSetup(state, state.entries[0])).toBe(true)
    // 기본 2장 + 터키 1장
    expect(must(judgeEntry(state, 1, pass)).entries[0]).toMatchObject({ status: 'ready', awarded: 3 })
  })

  it('바꾼 뒤에 신청한 팀은 새 내용으로 확인한다', () => {
    const reopened = must(openEvent(changeSetup(bowling(), CHANGED)))
    expect(addEntry(reopened, [['turkey']], NOW)).toBeNull()
    const state = must(acceptEntry(must(addEntry(reopened, [['double']], NOW)), 2, 12))
    expect(hasOldSetup(state, state.entries[1])).toBe(false)
    expect(judgeEntry(state, 2, pass)).toBeNull()
    // 기본 4장 + 더블 1장
    expect(must(judgeEntry(state, 2, { ...pass, succeeded: [['double']] })).entries[1].awarded).toBe(5)
    expect(must(judgeEntry(state, 1, pass)).entries[0].awarded).toBe(3)
  })

  it('그 뒤에 끈 팀 미션도 먼저 받은 팀은 받을 때대로 성공할 수 있고, 나중에 받은 팀은 할 수 없다', () => {
    const two = { passed: true, succeeded: [[], []], teamSucceeded: ['two-480'] }
    const before = must(cancelOpen(must(acceptEntry(must(addEntry(openedFixture(), [[], []], NOW)), 1, 11))))
    const reopened = must(openEvent(changeSetup(before, CHANGED)))
    const state = must(acceptEntry(must(addEntry(reopened, [[], []], NOW)), 2, 12))
    // 기본 2장 × 2명 + 팀 미션 1장
    expect(must(judgeEntry(state, 1, two)).entries[0].awarded).toBe(5)
    expect(judgeEntry(state, 2, two)).toBeNull()
  })

  it('0장으로 끝난 팀을 나중에 다시 확인해도 신청할 때의 내용으로 센다', () => {
    const failed = must(judgeEntry(bowling(), 1, { passed: false, succeeded: [[]], teamSucceeded: [] }))
    const state = must(clearJudgement(changeSetup(failed, CHANGED), 1))
    expect(must(judgeEntry(state, 1, pass)).entries[0].awarded).toBe(3)
  })

  it('여러 번 바꿔도 팀마다 신청할 때의 내용이 남고, 적는 글자마다 새로 남기지 않는다', () => {
    let state = bowling()
    for (const name of ['연', '연말', '연말 이벤트']) state = changeSetup(state, { ...CHANGED, name })
    expect(state.pastSetups).toEqual([SETUP])
    state = must(cancelOpen(must(addEntry(must(openEvent(state)), [['double']], NOW))))
    state = changeSetup(state, SETUP)
    expect(state.pastSetups).toEqual([SETUP, { ...CHANGED, name: '연말 이벤트' }])
    expect(state.entries.map((e) => setupOf(state, e).baseDraws)).toEqual([2, 4])
    // 1번은 신청할 때와 다시 같아졌고, 2번은 다르다
    expect(state.entries.map((e) => hasOldSetup(state, e))).toEqual([false, true])
  })

  it('미션만, 달성 점수만, 뽑기권 수만 바뀌어도 바뀐 것이고, 이벤트 이름과 고를 수 있는 미션 수만 바뀐 것은 아니다', () => {
    const isOld = (edited: Partial<typeof SETUP>) => {
      const state = changeSetup(bowling(), { ...SETUP, ...edited })
      return hasOldSetup(state, state.entries[0])
    }
    expect(isOld({ missions: CHANGED.missions })).toBe(true)
    expect(isOld({ basePerPerson: 400 })).toBe(true)
    expect(isOld({ baseDraws: 3 })).toBe(true)
    expect(isOld({ scoreGuide: '3게임 합계' })).toBe(true)
    expect(isOld({ name: '연말 이벤트' })).toBe(false)
    expect(isOld({ maxPicks: 1 })).toBe(false)
  })

  it('이벤트 이름만 바꿨거나 바꿨다가 되돌렸으면, 열린 동안 고친 글자가 먼저 신청한 팀에도 보인다', () => {
    const renamed = changeSetup(bowling(), { ...SETUP, name: '연말 이벤트' })
    expect(renamed).not.toHaveProperty('pastSetups')
    const putBack = changeSetup(changeSetup(bowling(), CHANGED), SETUP)
    for (const state of [renamed, putBack]) {
      expect(state.entries[0]).not.toHaveProperty('pastSetup')
      const reopened = must(openEvent(state))
      const fixed = changeSetup(reopened, { ...reopened.setup, scoreGuide: '2게임 합계' })
      expect(setupOf(fixed, fixed.entries[0]).scoreGuide).toBe('2게임 합계')
      expect(hasOldSetup(fixed, fixed.entries[0])).toBe(false)
    }
  })

  it('바뀌기 전 내용을 남겨 둔 팀에는 열린 동안 고친 글자가 보이지 않는다', () => {
    const reopened = must(openEvent(changeSetup(bowling(), CHANGED)))
    const fixed = changeSetup(reopened, { ...reopened.setup, scoreGuide: '3게임 합계' })
    expect(fixed.setup.scoreGuide).toBe('3게임 합계')
    expect(setupOf(fixed, fixed.entries[0])).toEqual(SETUP)
  })

  it('같은 두 내용을 오가며 바꿔도 남겨 두는 내용이 늘어나지 않는다', () => {
    let state = bowling()
    for (let i = 0; i < 5; i++) state = changeSetup(changeSetup(state, CHANGED), SETUP)
    expect(changeSetup(state, CHANGED).pastSetups).toEqual([SETUP])
  })

  it('신청한 팀이 없거나 바뀐 것이 없으면 남기지 않는다', () => {
    expect(changeSetup(ready(), CHANGED)).toEqual({ ...ready(), setup: CHANGED })
    const state = bowling()
    expect(changeSetup(state, structuredClone(SETUP))).toBe(state)
  })

  it('레인 수만 고쳤으면 먼저 신청한 팀에 바뀌기 전 내용을 남기지 않는다. 열린 동안에도 고칠 수 있다 [확정 2026-12-30]', () => {
    const opened = must(addEntry(openedFixture(), [['turkey']], NOW))
    const wider = changeSetup(opened, { ...SETUP, lanes: 30 })
    expect(wider.setup).toEqual({ ...SETUP, lanes: 30 })
    expect(hasOldSetup(wider, wider.entries[0])).toBe(false)
    // 열린 동안 잘못 적은 레인 수는 저장하지 않는다
    for (const lanes of [0, 100, 2.5]) expect(changeSetup(opened, { ...SETUP, lanes }).setup.lanes).toBe(60)
    const between = must(cancelOpen(opened))
    const changed = changeSetup(between, { ...SETUP, lanes: 30 })
    expect(changed.entries).toEqual(between.entries)
    expect(changed.pastSetups).toBeUndefined()
  })

  it('이벤트가 열려 있으면 글자만 바뀌고, 이미 신청한 팀에도 고친 글자를 쓴다', () => {
    const open = must(addEntry(openedFixture(), [['turkey']], NOW))
    for (const state of [open, must(pauseEvent(open))]) {
      const changed = changeSetup(state, { ...CHANGED, name: '연말 이벤트' })
      expect(changed).toEqual({ ...state, setup: { ...SETUP, name: '연말 이벤트' } })
    }
  })

  it('기록을 지우면 남겨 둔 내용과 지난 회차의 통도 지운다', () => {
    const state = must(openNextRound(changeSetup(over(), { ...SETUP, name: '연말' })))
    expect(state).toHaveProperty('pastSetups')
    const cleared = clearRecords(state)
    expect(cleared).not.toHaveProperty('pastSetups')
    expect(cleared).not.toHaveProperty('lastBox')
    expect(isAppState(cleared)).toBe(true)
  })
})

describe('연습 기록 지우기 [확정 2026-12-17]', () => {
  it('팀·뽑기 기록·회차를 지우고 준비 중으로 돌아간다. 상품과 이벤트 내용은 남는다', () => {
    const drawn = must(drawForEntry(drawingTeam(must(openEvent(ready()))), NOW, () => 0))
    expect(hasRecords(drawn)).toBe(true)
    const cleared = clearRecords(drawn)
    expect(cleared).toEqual({ ...drawn, status: 'preparing', box: null, entries: [], draws: [], cleared: drawn })
    expect(hasRecords(cleared)).toBe(false)
    expect(isAppState(cleared)).toBe(true)
    // 같은 구성으로 바로 다시 열 수 있다
    expect(must(openEvent(cleared)).box?.round).toBe(1)
  })

  it('결과 화면이 떠 있을 때 지우면 결과도 닫혀, 다음 1번에게 앞 팀의 결과가 보이지 않는다', () => {
    const cleared = clearRecords({ ...must(openEvent(ready())), resultNo: 1 })
    expect(cleared.resultNo).toBeNull()
  })

  it('한 번도 열지 않았고 기록도 없으면 지울 것이 없다', () => {
    expect(hasRecords(ready())).toBe(false)
    expect(clearRecords(ready())).toEqual(ready())
  })

  it('새 도전 마감, 영업 끝내기와 정리한 날도 함께 지우고, 되돌리면 그대로 돌아온다', () => {
    const state = { ...must(closeDay(must(addEntry(openedFixture(), [[]], NOW)), NOW)), sweptAt: NOW }
    const cleared = clearRecords(state)
    for (const key of ['joinClosedAt', 'closing', 'sweptAt']) expect(cleared).not.toHaveProperty(key)
    expect(isAppState(cleared)).toBe(true)
    expect(must(restoreRecords(cleared))).toEqual(state)
  })
})

describe('지운 기록 되돌리기 [확정 2026-12-22]', () => {
  /** 2회차에 1번이 뽑는 중이고, 미션이 바뀌기 전에 신청한 팀도 있는 하루의 기록 */
  const busyDay = () => {
    const opened = must(openEvent({ ...ready(), prizes: [...PRIZES_10] }))
    let day = drawingTeam({ ...opened, setup: { ...SETUP, baseDraws: 5 } })
    for (let i = 0; i < 3; i++) day = must(drawForEntry(day, NOW, pickFirst))
    day = changeSetup(day, { ...day.setup, basePerPerson: 200 })
    return must(drawForEntry(must(startDrawing(must(openNextRound(day)), 1)), NOW, pickLast))
  }

  it('팀, 뽑은 상품, 회차, 지난 회차의 통까지 지우기 전으로 돌아간다. 뽑던 팀은 뽑기 대기가 된다', () => {
    const day = busyDay()
    expect(day.entries[0].status).toBe('drawing')
    const cleared = clearRecords(day)
    expect(isAppState(cleared)).toBe(true)
    const restored = must(restoreRecords(cleared))
    expect(restored).toEqual({ ...day, resultNo: null, entries: [{ ...day.entries[0], status: 'ready' }] })
    expect(restored).not.toHaveProperty('cleared')
    expect(isAppState(restored)).toBe(true)
    // 남은 1장을 이어서 뽑을 수 있다
    expect(ticketsLeft(restored.entries[0])).toBe(1)
    expect(must(drawForEntry(must(startDrawing(restored, 1)), NOW)).draws).toHaveLength(5)
  })

  it('지운 뒤 상품과 이벤트 내용을 고쳤어도 지우기 전 내용으로 돌아간다', () => {
    const day = busyDay()
    const edited = changeSetup({ ...clearRecords(day), prizes: [...EXAMPLE_PRIZES] }, SETUP)
    const restored = must(restoreRecords(edited))
    expect(restored.prizes).toEqual(day.prizes)
    expect(restored.setup).toEqual(day.setup)
  })

  it('떠 있던 결과 화면은 닫힌 채로 돌아온다', () => {
    const opened = must(openEvent({ ...ready(), setup: { ...SETUP, baseDraws: 1 } }))
    const done = must(drawForEntry(drawingTeam(opened), NOW))
    expect(done.resultNo).toBe(1)
    const restored = must(restoreRecords(clearRecords(done)))
    expect(restored.resultNo).toBeNull()
    expect(restored.draws).toEqual(done.draws)
  })

  it('남겨 둔 기록 안에 그 앞에 지운 기록을 또 넣지 않는다 (저장 자리가 끝없이 커지지 않게)', () => {
    const day = busyDay()
    expect(clearRecords({ ...day, cleared: day }).cleared).toEqual(day)
  })

  it('두 번 눌러 지워도 남겨 둔 기록이 빈 기록으로 덮이지 않는다', () => {
    const cleared = clearRecords(busyDay())
    expect(clearRecords(cleared)).toBe(cleared)
  })

  it('이벤트를 새로 열면 더는 되돌릴 수 없다', () => {
    const again = must(openEvent(clearRecords(busyDay())))
    expect(again).not.toHaveProperty('cleared')
    expect(restoreRecords(again)).toBeNull()
    expect(restoreRecords(ready())).toBeNull()
  })

  it('남겨 둔 기록이 망가졌거나 그 안에 또 들어 있으면 읽지 않는다', () => {
    const cleared = clearRecords(busyDay())
    expect(isAppState({ ...cleared, cleared: { ...cleared.cleared, draws: 'x' } })).toBe(false)
    expect(isAppState({ ...cleared, cleared })).toBe(false)
  })
})

describe('점수 규칙이 생기기 전에 연 이벤트 (2026-12-24)', () => {
  /** 규칙 없이 열려 있던 이벤트에 1번 팀이 접수를 기다린다 */
  const old = (): AppState => {
    const { setup, ...state } = ready()
    const opened = must(openEvent({ ...state, setup: { ...setup, scoreRules: NO_SCORE_RULES, notice: '' } }))
    return { ...must(addEntry(opened, [[]], NOW)), noRules: true }
  }

  it('기록을 지우고 다시 준비하면 새 이벤트처럼 시트 규칙이 채워지고, 되돌리면 없던 대로다', () => {
    const cleared = clearRecords(old())
    expect(cleared.setup).toMatchObject({ scoreRules: SHEET_SCORE_RULES, notice: SHEET_NOTICE })
    expect(cleared).not.toHaveProperty('noRules')
    expect(isAppState(cleared)).toBe(true)
    expect(must(restoreRecords(cleared))).toMatchObject({ noRules: true, setup: { scoreRules: NO_SCORE_RULES, notice: '' } })
  })

  it('열기를 취소해도 채워지고, 먼저 신청한 팀은 신청할 때의 규칙으로 남는다', () => {
    const cancelled = must(cancelOpen(old()))
    expect(cancelled.setup.scoreRules).toEqual(SHEET_SCORE_RULES)
    expect(setupOf(cancelled, cancelled.entries[0]).scoreRules).toEqual(NO_SCORE_RULES)
    expect(isAppState(cancelled)).toBe(true)
  })

  it('사장님이 그 사이 규칙이나 이용 안내를 적었으면 덮지 않는다', () => {
    const state = old()
    expect(clearRecords({ ...state, setup: { ...state.setup, notice: '주차는 2시간이에요.' } }).setup).toEqual({
      ...state.setup,
      notice: '주차는 2시간이에요.',
    })
    // 새 앱에서 일부러 모두 끈 이벤트도 그대로 둔다
    const { noRules: _, ...turnedOff } = state
    expect(clearRecords(turnedOff).setup).toEqual(state.setup)
  })
})

describe('열린 동안 고칠 수 있는 것', () => {
  it('상품 입력은 준비 중일 때만 고친다', () => {
    const opened = must(openEvent(ready()))
    expect(isPrizeListLocked(ready())).toBe(false)
    expect(isPrizeListLocked(opened)).toBe(true)
    expect(isPrizeListLocked(must(pauseEvent(opened)))).toBe(true)
    expect(isPrizeListLocked({ ...opened, status: 'awaiting-round' })).toBe(true)
  })

  it('이벤트가 열린 동안(멈춤 포함) 이벤트 내용은 글자와 레인 수만 고친다', () => {
    const opened = must(openEvent(ready()))
    expect(isSetupLocked(ready())).toBe(false)
    expect(isSetupLocked(opened)).toBe(true)
    expect(isSetupLocked(must(pauseEvent(opened)))).toBe(true)
    // 회차 사이에는 모두 고칠 수 있다 [확정 2026-12-22]
    expect(isSetupLocked(over())).toBe(false)
  })

  it('아직 뽑지 않은 팀에는 접수 대기·볼링 중·뽑기 대기가 들고, 0장으로 끝났거나 취소한 팀과 이미 뽑은 팀은 들지 않는다', () => {
    const opened = openedFixture()
    const waiting = must(addEntry(opened, [[]], NOW))
    const bowling = must(acceptEntry(waiting, 1, 11))
    const judged = (passed: boolean) => must(judgeEntry(bowling, 1, { passed, succeeded: [[]], teamSucceeded: [] }))
    for (const state of [waiting, bowling, judged(true), drawingTeam(opened)]) expect(state.entries.filter(isBeforeFirstDraw)).toHaveLength(1)
    const drawnOnce = must(drawForEntry(drawingTeam(opened), NOW, () => 0.99))
    const cancelled = { ...waiting, entries: [{ ...waiting.entries[0], status: 'cancelled' as const }] }
    for (const state of [judged(false), must(voidTickets(judged(true), 1)), cancelled, drawnOnce]) {
      expect(state.entries.filter(isBeforeFirstDraw)).toEqual([])
    }
  })

  it('글자만 고칠 때는 이벤트 이름·점수 안내·미션 이름과 뜻만 바뀐다', () => {
    const [first, second] = SETUP.missions
    const edited = {
      ...SETUP,
      name: '연말 이벤트',
      scoreGuide: '3게임 합계',
      basePerPerson: 500,
      baseDraws: 5,
      maxPicks: 1,
      missions: [
        { ...first, name: '더블', meaning: '1·2프레임 스트라이크', kind: 'team' as const, level: '어려움' as const },
        { id: 'new', name: '새 미션', meaning: '', level: '보통' as const, kind: 'personal' as const },
      ],
    }
    expect(keepStructure(SETUP, edited)).toEqual({
      ...SETUP,
      name: '연말 이벤트',
      scoreGuide: '3게임 합계',
      // 켜고 끄기는 지키므로 second 는 남고, 새 미션은 들어가지 않는다
      missions: [{ ...first, name: '더블', meaning: '1·2프레임 스트라이크' }, second, ...SETUP.missions.slice(2)],
    })
  })

  it('글자만 고칠 때 비운 이름과 다른 미션과 같은 이름은 저장하지 않고 전에 적은 이름을 둔다', () => {
    const [a, b, c] = SETUP.missions
    const named = (names: string[]) => ({
      ...SETUP,
      missions: SETUP.missions.map((m, i) => (i < names.length ? { ...m, name: names[i] } : m)),
    })
    const savedNames = (edited: typeof SETUP) => keepStructure(SETUP, edited).missions.slice(0, 3).map((m) => m.name)
    // 이벤트 이름을 비우면 전 이름
    expect(keepStructure(SETUP, { ...SETUP, name: '  ', scoreGuide: '' })).toMatchObject({ name: SETUP.name, scoreGuide: '' })
    // 미션 이름을 비우면 전 이름 (뜻은 비워도 된다)
    expect(keepStructure(SETUP, { ...named([' ']), missions: named([' ']).missions.map((m, i) => (i === 0 ? { ...m, meaning: '' } : m)) }).missions[0]).toEqual({ ...a, meaning: '' })
    // 바꾸지 않은 미션과 같은 이름 → 바꾼 쪽이 전 이름으로
    expect(savedNames(named([b.name, b.name, c.name]))).toEqual([a.name, b.name, c.name])
    expect(savedNames(named([` ${b.name} `, b.name, c.name]))).toEqual([a.name, b.name, c.name])
    // 서로 이름을 맞바꾸는 것은 된다
    expect(savedNames(named([b.name, a.name, c.name]))).toEqual([b.name, a.name, c.name])
    // 하나가 되돌아가서 생기는 겹침도 되돌린다: a→b, b→c(c 와 겹침) 이면 b 가 b 로 돌아가 a 와 겹친다
    expect(savedNames(named([b.name, c.name, c.name]))).toEqual([a.name, b.name, c.name])
  })
})
