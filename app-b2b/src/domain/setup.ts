// 미션과 달성 점수 규칙 (Task 6): B-04 미션 고르기, B-05 안내에 쓰는 이벤트 내용
// 모든 함수는 받은 값을 바꾸지 않는다.
import { handicapOf } from './score'
import type { EventSetup, Mission } from './types'

/** 적을 수 있는 레인 수 [제안] */
export const MAX_LANES = 99

/** 1인당 시작 점수의 최댓값. 10게임 합계(300점 × 10)까지 [제안] */
export const MAX_BASE_SCORE = 3000

/** 달성 점수 이상이면 1인당 받는 기본 뽑기권 수 [제안] */
export const BASE_DRAWS_RANGE = { min: 0, max: 5 } as const

/** 한 사람이 고를 수 있는 사이드 미션 수. 처음 값 3개 [확정 2026-12-16], 고를 수 있는 범위는 [제안] */
export const MAX_PICKS_RANGE = { min: 1, max: 5 } as const

/** 미션 하나를 성공하면 받는 뽑기권 수. 어떤 미션이든 같고, 사장님도 바꾸지 않는다 [확정 2026-12-24] */
export const DRAWS_PER_MISSION = 1

export const MISSION_LEVELS = ['쉬움', '보통', '어려움'] as const satisfies readonly Mission['level'][]

export type SetupProblem =
  /** 이벤트 이름이 비었음 */
  | { kind: 'no-name' }
  /** 레인 수가 1부터 MAX_LANES 까지의 정수가 아님 */
  | { kind: 'bad-lanes' }
  /** 1인당 시작 점수가 1부터 MAX_BASE_SCORE 까지의 정수가 아님 */
  | { kind: 'bad-score' }
  /** 프로 점수를 쓰는데 1부터 MAX_BASE_SCORE 까지의 정수가 아님 */
  | { kind: 'bad-pro' }
  /** 핸디가 시작 점수 이상이라 여자 볼러의 달성 점수가 0점 이하가 됨 */
  | { kind: 'big-handicap' }
  /** 미션 이름이 비었음 */
  | { kind: 'mission-no-name'; missionId: string }
  /** 같은 이름의 미션이 또 있음. 겹치는 미션마다 하나씩 알린다 */
  | { kind: 'mission-same-name'; missionId: string }

export const isValidScore = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_BASE_SCORE
export const isValidLanes = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_LANES

/** 프로 점수 칸에 숫자가 아닌 글자를 적은 것. 0(쓰지 않음)으로 저장하면 모르는 사이에 프로 점수 없이 열린다 */
export const BAD_PRO = -1

/** 이용 안내를 한 줄씩. 빈 줄은 뺀다 */
export const noticeLines = (notice: string): string[] => notice.split('\n').map((line) => line.trim()).filter(Boolean)

/**
 * 최종 확인으로 넘어갈 수 없는 이유. 비어 있으면 넘어갈 수 있다.
 * 꼭 있어야 하는 것은 이벤트 이름, 레인 수 [확정 2026-12-30], 달성 점수이고, 미션은 없어도 된다 [확정 2026-12-17].
 * 넣은 미션은 볼러에게 보이므로 이름이 비었거나 겹치면 고치게 한다 [제안].
 */
export function findSetupProblems(setup: EventSetup): SetupProblem[] {
  const problems: SetupProblem[] = []
  if (setup.name.trim() === '') problems.push({ kind: 'no-name' })
  if (!isValidLanes(setup.lanes)) problems.push({ kind: 'bad-lanes' })
  const { basePerPerson, scoreRules } = setup
  if (!isValidScore(basePerPerson)) problems.push({ kind: 'bad-score' })
  else if (handicapOf(scoreRules) >= basePerPerson) problems.push({ kind: 'big-handicap' })
  if ([scoreRules.proMan, scoreRules.proWoman].some((n) => n !== 0 && !isValidScore(n))) problems.push({ kind: 'bad-pro' })

  const names = setup.missions.map((m) => m.name.trim())
  setup.missions.forEach((m, i) => {
    if (names[i] === '') problems.push({ kind: 'mission-no-name', missionId: m.id })
    else if (names.some((name, j) => j !== i && name === names[i])) {
      problems.push({ kind: 'mission-same-name', missionId: m.id })
    }
  })
  return problems
}

/** 미션까지 정했는지. 미션은 없어도 열 수 있지만, 켠 것이 없으면 아직 정하지 않은 것으로 본다 [제안] */
export const isSetupDone = (setup: EventSetup) => setup.missions.length > 0 && findSetupProblems(setup).length === 0

/** 팀 달성 점수 = 1인당 시작 점수 × 인원 [확정 2026-12-16] */
export const teamScore = (basePerPerson: number, people: number) => basePerPerson * people

/** 볼러에게 보이는 순서: 추천 목록 순서, 직접 추가한 미션은 그 뒤에 추가한 순서대로 */
export function orderMissions(missions: readonly Mission[], catalog: readonly Mission[]): Mission[] {
  const rank = (m: Mission) => {
    const i = catalog.findIndex((c) => c.id === m.id)
    return i === -1 ? catalog.length : i
  }
  return [...missions].sort((a, b) => rank(a) - rank(b))
}

/**
 * 성공 확인에 쓰는 내용(달성 점수, 뽑기권 수, 미션과 그 글자)이 같은지 (Task 13).
 * 이벤트 이름, 레인 수, 고를 수 있는 미션 수, 이용 안내, 한 번에 오르는 점수는 신청한 뒤에는 쓰지 않으므로 달라도 같다고 본다
 */
export function isSameRules(a: EventSetup, b: EventSetup): boolean {
  const rules = ({ name: _n, lanes: _l, maxPicks: _p, notice: _t, scoreRules, ...setup }: EventSetup) =>
    JSON.stringify([setup, { ...scoreRules, rise: 0 }])
  return a === b || rules(a) === rules(b)
}

/**
 * 글자만 고칠 수 있을 때(이벤트가 열린 동안, Task 7) 저장할 내용.
 * 이벤트 이름, 점수를 보는 방법, 이용 안내, 켠 미션의 이름과 뜻만 고친 내용에서 가져오고,
 * 달성 점수·뽑기권 수·고를 수 있는 수·미션 켜기와 끄기·칸·난이도는 지금 값을 지킨다 [확정 2026-12-17].
 * 레인 수는 규칙이 아니라 볼링장의 사실이라 열린 동안에도 고칠 수 있다 [제안]. 틀리게 적었으면 접수를 못 하는 레인이 생긴다
 */
export function keepStructure(current: EventSetup, edited: EventSetup): EventSetup {
  const byId = new Map(edited.missions.map((m) => [m.id, m]))
  // 열린 동안은 적는 대로 볼러에게 보인다. 비었거나 다른 미션과 같은 이름은 저장하지 않고 전에 적은 이름을 둔다
  let names = current.missions.map((m) => {
    const e = byId.get(m.id)
    return e && e.name.trim() !== '' ? e.name : m.name
  })
  for (;;) {
    const keys = names.map((n) => n.trim())
    const clash = keys.map((key, i) => names[i] !== current.missions[i].name && keys.some((k, j) => j !== i && k === key))
    if (!clash.includes(true)) break
    names = names.map((n, i) => (clash[i] ? current.missions[i].name : n))
  }
  return {
    ...current,
    name: edited.name.trim() !== '' ? edited.name : current.name,
    lanes: isValidLanes(edited.lanes) ? edited.lanes : current.lanes,
    scoreGuide: edited.scoreGuide,
    notice: edited.notice,
    missions: current.missions.map((m, i) => {
      const e = byId.get(m.id)
      return e ? { ...m, name: names[i], meaning: e.meaning } : m
    }),
  }
}
