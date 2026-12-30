// Task 6: 미션·달성 점수 규칙과 추천 미션 목록
import { describe, expect, it } from 'vitest'
import { MISSION_CATALOG } from '../data/missions'
import { SHEET_NOTICE, SHEET_SCORE_RULES } from '../data/sheetRules'
import { createInitialState } from '../storage/store'
import { isAppState } from '../storage/validate'
import { MAX_BASE_SCORE, MAX_LANES, MISSION_LEVELS, findSetupProblems, isSameRules, orderMissions, teamScore } from './setup'
import type { EventSetup, Mission } from './types'

/** 처음 값에 레인 수만 적은 내용 */
const SHEET_SETUP: EventSetup = { ...createInitialState().setup, lanes: 20 }
const mission = (id: string, name: string, kind: Mission['kind'] = 'personal'): Mission => ({
  id,
  name,
  meaning: '',
  level: '보통',
  kind,
})
const withSetup = (part: Partial<EventSetup>): EventSetup => ({ ...SHEET_SETUP, ...part })

describe('처음 값', () => {
  it('처음 값(2게임 합계 1인당 350점, 기본 뽑기권 2장, 시트의 점수 규칙과 이용 안내)과 정해 둔 미션 최대 3개로 채워 두고, 레인 수만 사장님이 적는다', () => {
    const first = createInitialState().setup
    expect(first).toEqual({
      name: '캡슐 이벤트',
      lanes: 0,
      scoreGuide: '2게임 합계',
      basePerPerson: 350,
      baseDraws: 2,
      maxPicks: 3,
      missions: [],
      scoreRules: SHEET_SCORE_RULES,
      notice: SHEET_NOTICE,
    })
    expect(SHEET_SCORE_RULES).toEqual({ rise: 5, womanHandicap: 15, games: 2, proMan: 410, proWoman: 400 })
    // 사용자가 뺀 규칙 [확정 2026-12-24]
    expect(SHEET_NOTICE).not.toMatch(/실패|퍼펙트/)
    expect(findSetupProblems(first)).toEqual([{ kind: 'bad-lanes' }])
    expect(findSetupProblems(SHEET_SETUP)).toEqual([])
  })
})

describe('넘어갈 수 있는지', () => {
  it('이벤트 이름, 레인 수, 달성 점수만 있으면 미션이 없어도 된다', () => {
    expect(findSetupProblems(withSetup({ missions: [] }))).toEqual([])
  })

  it('이벤트 이름이 비었거나 띄어쓰기뿐이면 안 된다', () => {
    expect(findSetupProblems(withSetup({ name: '  ' }))).toEqual([{ kind: 'no-name' }])
  })

  it.each([0, MAX_LANES + 1, 12.5, -1])('레인 수가 %s 이면 안 된다 [확정 2026-12-30]', (lanes) => {
    expect(findSetupProblems(withSetup({ lanes }))).toEqual([{ kind: 'bad-lanes' }])
  })

  it(`레인 수는 1부터 ${MAX_LANES}까지 된다`, () => {
    for (const lanes of [1, MAX_LANES]) expect(findSetupProblems(withSetup({ lanes }))).toEqual([])
  })

  it.each([0, MAX_BASE_SCORE + 1, 350.5, -1])('1인당 시작 점수가 %s 이면 안 된다', (basePerPerson) => {
    expect(findSetupProblems(withSetup({ basePerPerson }))).toEqual([{ kind: 'bad-score' }])
  })

  it(`시작 점수는 1부터 ${MAX_BASE_SCORE}까지 된다`, () => {
    const noHandicap = { ...SHEET_SCORE_RULES, womanHandicap: 0 }
    expect(findSetupProblems(withSetup({ basePerPerson: 1, scoreRules: noHandicap }))).toEqual([])
    expect(findSetupProblems(withSetup({ basePerPerson: MAX_BASE_SCORE }))).toEqual([])
  })

  it('여자 핸디가 시작 점수 이상이면 안 된다', () => {
    expect(findSetupProblems(withSetup({ basePerPerson: 30 }))).toEqual([{ kind: 'big-handicap' }])
    expect(findSetupProblems(withSetup({ basePerPerson: 31 }))).toEqual([])
  })

  it('프로 점수는 0(쓰지 않음)이거나 시작 점수와 같은 범위여야 한다', () => {
    const withPro = (proMan: number, proWoman: number) =>
      findSetupProblems(withSetup({ scoreRules: { ...SHEET_SCORE_RULES, proMan, proWoman } }))
    expect(withPro(0, 0)).toEqual([])
    expect(withPro(MAX_BASE_SCORE, 0)).toEqual([])
    expect(withPro(MAX_BASE_SCORE + 1, 0)).toEqual([{ kind: 'bad-pro' }])
    expect(withPro(0, 1.5)).toEqual([{ kind: 'bad-pro' }])
  })

  it('이름이 없는 미션과, 앞뒤 띄어쓰기를 빼고 이름이 같은 미션을 하나씩 알린다', () => {
    const missions = [
      mission('a', '9/X'),
      mission('b', ''),
      mission('c', ' 9/X '),
      mission('d', '9/X', 'team'),
      mission('e', '  '),
    ]
    // 이름이 없는 미션끼리는 같은 이름으로 보지 않는다
    expect(findSetupProblems(withSetup({ missions }))).toEqual([
      { kind: 'mission-same-name', missionId: 'a' },
      { kind: 'mission-no-name', missionId: 'b' },
      { kind: 'mission-same-name', missionId: 'c' },
      { kind: 'mission-same-name', missionId: 'd' },
      { kind: 'mission-no-name', missionId: 'e' },
    ])
  })
})

describe('성공 확인에 쓰는 내용이 같은지', () => {
  it('이름, 레인 수, 고를 수 있는 수, 이용 안내, 오르는 점수만 다르면 같다고 본다', () => {
    const other = withSetup({ name: '연말', lanes: 31, maxPicks: 5, notice: '', scoreRules: { ...SHEET_SCORE_RULES, rise: 9 } })
    expect(isSameRules(SHEET_SETUP, other)).toBe(true)
  })

  it('달성 점수, 뽑기권 수, 점수 규칙, 미션과 그 글자가 다르면 다르다', () => {
    const one = withSetup({ missions: [mission('a', '터키')] })
    for (const other of [
      { ...one, basePerPerson: 360 },
      { ...one, baseDraws: 3 },
      { ...one, scoreGuide: '3게임 합계' },
      { ...one, scoreRules: { ...SHEET_SCORE_RULES, womanHandicap: 20 } },
      { ...one, missions: [mission('a', '더블')] },
      { ...one, missions: [] },
    ])
      expect(isSameRules(one, other)).toBe(false)
  })
})

describe('팀 달성 점수', () => {
  it('1인당 시작 점수 × 인원. 1인당 350점이면 2명 700점, 3명 1,050점', () => {
    expect([1, 2, 3, 6].map((n) => teamScore(350, n))).toEqual([350, 700, 1050, 2100])
  })
})

describe('미션 순서', () => {
  it('추천 목록 순서대로, 직접 추가한 미션은 그 뒤에 추가한 순서대로', () => {
    const [first, second, third] = MISSION_CATALOG
    const mine1 = mission('m-1', '내 미션 1')
    const mine2 = mission('m-2', '내 미션 2', 'team')
    expect(orderMissions([mine1, third, mine2, first, second], MISSION_CATALOG)).toEqual([
      first,
      second,
      third,
      mine1,
      mine2,
    ])
  })
})

describe('추천 미션 목록', () => {
  const names = MISSION_CATALOG.map((m) => m.name)

  it('시트의 사이드 미션 27개, 히든(개인) 미션 5개, 히든(팀) 미션 3개를 시트 순서대로 담는다', () => {
    expect(MISSION_CATALOG.filter((m) => m.kind === 'personal')).toHaveLength(27)
    expect(MISSION_CATALOG.filter((m) => m.kind === 'solo').map((m) => m.name)).toEqual([
      '퍼펙트',
      '칠 텐',
      '도전 279',
      '8연속 스트라이크',
      '7·8·9 스페어 연속',
    ])
    expect(MISSION_CATALOG.filter((m) => m.kind === 'team').map((m) => m.name)).toEqual([
      '2인 480점 이상',
      '3인 720점 이상',
      '3인 한 줄 빙고 6개 이상',
    ])
    expect(names.slice(0, 3)).toEqual(['9/X', 'XXX', 'XXXXX'])
  })

  it('id 와 이름이 겹치지 않고, 뜻이 있으며, 난이도는 쉬움·보통·어려움 가운데 하나다 [확정 2026-12-24]', () => {
    expect(new Set(MISSION_CATALOG.map((m) => m.id)).size).toBe(MISSION_CATALOG.length)
    expect(new Set(names).size).toBe(MISSION_CATALOG.length)
    for (const m of MISSION_CATALOG) {
      expect(m.meaning.trim()).not.toBe('')
      expect(MISSION_LEVELS).toContain(m.level)
    }
    expect(MISSION_LEVELS).toEqual(['쉬움', '보통', '어려움'])
    // 예전에 '운'이던 미션
    const levelOf = (name: string) => MISSION_CATALOG.find((m) => m.name === name)?.level
    expect(['1 1', '스플릿 6', '끝자리 0'].map(levelOf)).toEqual(['어려움', '어려움', '보통'])
  })

  it('넣지 않기로 한 미션과 뜻·규칙이 정해지지 않은 미션은 없다', () => {
    const left = [
      '150점 미만',
      '인스타 업로드',
      '1프레임 S',
      '1 프레임 S',
      '팀 퍼펙트',
      '3인 끝자리 맞추기',
      '3인 줄 맞추기',
    ]
    expect(names.filter((n) => left.includes(n))).toEqual([])
    expect(names.some((n) => /커터|인스타|150점|xxxxxxxx/i.test(n))).toBe(false)
  })

  it('모두 켜도 저장할 수 있다', () => {
    const setup = withSetup({ missions: [...MISSION_CATALOG] })
    expect(findSetupProblems(setup)).toEqual([])
    expect(isAppState(JSON.parse(JSON.stringify({ ...createInitialState(), setup })))).toBe(true)
  })
})
