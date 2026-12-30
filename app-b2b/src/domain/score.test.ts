// 달성 점수 규칙 (PRD_B2B 5.3, 2026-12-24): 1등마다 5점, 월요일 되돌리기, 여자 핸디, 프로 점수, 번호를 받을 때 고정
import { describe, expect, it } from 'vitest'
import { PRIZES_10, pickFirst, pickLast } from '../../tests/fixtures/capsule'
import { SETUP, openEvent } from '../../tests/fixtures/entry'
import { SHEET_SCORE_RULES } from '../data/sheetRules'
import { isAppState } from '../storage/validate'
import { acceptEntry, addEntry, drawForEntry, judgeAndStart } from './entry'
import { changeSetup, openNextRound } from './event'
import { kindsToAsk, raisedScore, scoreOf, teamTarget, weekStart } from './score'
import { isSameRules } from './setup'
import type { AppState, DrawRecord, Grade, ScoreRules } from './types'

const SHEET = { ...SETUP, scoreRules: SHEET_SCORE_RULES }
const withRules = (part: Partial<ScoreRules>) => ({ ...SHEET, scoreRules: { ...SHEET_SCORE_RULES, ...part } })
const OPEN = openEvent(PRIZES_10, SHEET)
/** 기기 시간대로 2026년 12월의 어느 때. 2026-12-21이 월요일이다 */
const at = (day: number, hour = 12, minute = 0) => new Date(2026, 11, day, hour, minute)
const must = (state: AppState | null): AppState => {
  if (!state) throw new Error('할 수 있어야 하는 상황입니다')
  return state
}
const won = (grade: Grade, when: Date, round = 1): DrawRecord => ({
  id: `${grade}-${when.getTime()}-${round}`,
  entryNo: 1,
  prizeId: 'ball',
  prizeName: '볼',
  grade,
  round,
  drawnAt: when.toISOString(),
  givenAt: null,
})
const raisedWith = (draws: DrawRecord[], now: Date, setup = SHEET, round = 1) =>
  raisedScore({ setup, draws, box: { ...OPEN.box!, round } }, now.getTime())

describe('시트의 점수 (예시 데이터)', () => {
  it('1인조 350점부터 6인조 2,100점까지', () => {
    expect([1, 2, 3, 4, 5, 6].map((n) => teamTarget(SHEET, Array(n).fill('man'), 0))).toEqual([350, 700, 1050, 1400, 1750, 2100])
  })

  it('남자 1명과 여자 1명은 700점에서 핸디 30점(15점 × 2게임)을 뺀 670점', () => {
    expect(teamTarget(SHEET, ['man', 'woman'], 0)).toBe(670)
  })

  it('프로 남자 410점, 프로 여자 400점은 점수가 올라도 그대로다', () => {
    for (const raised of [0, 5, 55]) {
      expect(scoreOf(SHEET, 'pro-man', raised)).toBe(410)
      expect(scoreOf(SHEET, 'pro-woman', raised)).toBe(400)
      expect(scoreOf(SHEET, 'man', raised)).toBe(350 + raised)
      expect(scoreOf(SHEET, 'woman', raised)).toBe(320 + raised)
    }
  })

  it('구분을 묻지 않은 팀은 핸디가 없는 점수로 본다', () => {
    expect(teamTarget(SETUP, [undefined, undefined], 0)).toBe(700)
  })
})

describe('1등이 나올 때마다 오른다', () => {
  it('1등만 센다: 1등 2개와 4등 1개면 10점', () => {
    expect(raisedWith([won(1, at(22)), won(4, at(22, 13)), won(1, at(23))], at(24))).toBe(10)
    expect(raisedWith([], at(24))).toBe(0)
  })

  it('오르는 점수가 0이면 오르지 않고, 10점이면 10점씩 오른다', () => {
    const draws = [won(1, at(22)), won(1, at(23))]
    expect(raisedWith(draws, at(24), withRules({ rise: 0 }))).toBe(0)
    expect(raisedWith(draws, at(24), withRules({ rise: 10 }))).toBe(20)
  })

  it('새 회차는 시작 점수부터. 지난 회차에 나온 1등은 세지 않는다 [확정 2026-12-30]', () => {
    expect(raisedWith([won(1, at(22)), won(1, at(23), 2)], at(24), SHEET, 2)).toBe(5)
  })

  it('아직 열지 않았으면 오른 점수가 없다', () => {
    expect(raisedScore({ setup: SHEET, box: null, draws: [won(1, at(22))] }, at(24).getTime())).toBe(0)
  })
})

describe('월요일마다 시작 점수로', () => {
  it('일요일 밤까지는 그대로, 월요일 0시부터 0점', () => {
    const draws = [won(1, at(18)), won(1, at(20, 23, 59))]
    expect(raisedWith(draws, at(20, 23, 59))).toBe(10)
    expect(raisedWith(draws, at(21, 0, 0))).toBe(0)
    expect(raisedWith([...draws, won(1, at(21, 0, 0))], at(21, 0, 1))).toBe(5)
  })

  it('한 주의 시작은 어느 요일에 물어도 그 주 월요일 0시다. 달과 해가 바뀌어도 같다', () => {
    for (const day of [21, 22, 23, 24, 25, 26, 27]) expect(weekStart(at(day, 15).getTime())).toBe(at(21, 0).getTime())
    // 2027-01-01은 금요일, 그 주의 월요일은 2026-12-28
    expect(weekStart(new Date(2027, 0, 1, 9).getTime())).toBe(at(28, 0).getTime())
  })
})

describe('번호를 받을 때 물어보는 구분', () => {
  it('핸디나 프로 점수를 쓰면 묻고, 쓰지 않으면 묻지 않는다', () => {
    expect(kindsToAsk(SHEET_SCORE_RULES)).toEqual(['man', 'woman', 'pro-man', 'pro-woman'])
    expect(kindsToAsk({ ...SHEET_SCORE_RULES, proMan: 0, proWoman: 0 })).toEqual(['man', 'woman'])
    expect(kindsToAsk({ ...SHEET_SCORE_RULES, womanHandicap: 0, proWoman: 0 })).toEqual(['man', 'woman', 'pro-man'])
    expect(kindsToAsk({ ...SHEET_SCORE_RULES, womanHandicap: 0, proMan: 0, proWoman: 0 })).toEqual([])
  })

  it('사람마다 하나씩 있어야 번호가 나온다. 이 이벤트에 없는 구분은 안 된다', () => {
    const now = at(24).toISOString()
    expect(addEntry(OPEN, [[], []], now)).toBeNull()
    expect(addEntry(OPEN, [[], []], now, ['man'])).toBeNull()
    const noPro = openEvent(PRIZES_10, withRules({ proMan: 0, proWoman: 0 }))
    expect(addEntry(noPro, [[]], now, ['pro-man'])).toBeNull()
    expect(addEntry(openEvent(PRIZES_10), [[]], now, ['man'])).toBeNull()

    const added = must(addEntry(OPEN, [[], []], now, ['man', 'woman']))
    expect(added.entries[0].players.map((p) => p.kind)).toEqual(['man', 'woman'])
    expect(isAppState(added)).toBe(true)
  })
})

describe('번호를 받을 때의 점수로 정해진다 [확정 2026-12-24]', () => {
  const now = at(24)
  const target = (state: AppState, no: number) => {
    const entry = state.entries.find((e) => e.no === no)!
    return teamTarget(state.setup, entry.players.map((p) => p.kind), entry.raised ?? 0)
  }

  it('받은 뒤에 1등이 나와도 그대로고, 다음 번호부터 오른 점수다', () => {
    let state = must(addEntry(OPEN, [[]], now.toISOString(), ['man']))
    state = must(addEntry(state, [[]], now.toISOString(), ['man']))
    state = must(judgeAndStart(must(acceptEntry(state, 1)), 1, { passed: true, succeeded: [[]], teamSucceeded: [] }))
    state = must(drawForEntry(state, now.toISOString(), pickFirst))
    state = must(drawForEntry(state, now.toISOString(), pickLast))
    expect(state.draws.map((d) => d.grade)).toEqual([1, 4])
    state = must(addEntry(state, [[]], now.toISOString(), ['man']))
    expect([1, 2, 3].map((no) => target(state, no))).toEqual([350, 350, 355])
    expect(isAppState(state)).toBe(true)
  })

  it('오르는 점수와 이용 안내를 바꿔도, 먼저 받은 번호의 내용이 달라진 것으로 보지 않는다', () => {
    expect(isSameRules(SHEET, { ...withRules({ rise: 10 }), notice: '새 안내' })).toBe(true)
    expect(isSameRules(SHEET, withRules({ womanHandicap: 10 }))).toBe(false)
    expect(isSameRules(SHEET, withRules({ proMan: 420 }))).toBe(false)
  })

  it('새 회차에서 핸디를 바꿔도 먼저 받은 번호는 받을 때의 핸디로 본다', () => {
    const waiting = must(addEntry(OPEN, [[]], now.toISOString(), ['woman']))
    const over: AppState = { ...waiting, status: 'awaiting-round', box: { ...waiting.box!, remaining: { ball: 0, bag: 0, snack: 7 } } }
    const reopened = must(openNextRound(changeSetup(over, withRules({ womanHandicap: 10 }))))
    const past = reopened.pastSetups![reopened.entries[0].pastSetup!]
    expect(past.scoreRules.womanHandicap).toBe(15)
    expect(reopened.setup.scoreRules.womanHandicap).toBe(10)
  })
})
