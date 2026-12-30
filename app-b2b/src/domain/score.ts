// 달성 점수 규칙 (2026-12-24): 1등이 나올 때마다 오르는 점수, 월요일 되돌리기, 여자 핸디, 프로 점수
// 모든 함수는 받은 값을 바꾸지 않는다. 지금 시각은 부르는 쪽에서 넘긴다.
import type { AppState, EventSetup, PlayerKind, ScoreRules } from './types'

/** 점수 규칙마다 적을 수 있는 범위 [제안] */
export const RISE_RANGE = { min: 0, max: 50 } as const
export const HANDICAP_RANGE = { min: 0, max: 50 } as const
export const GAMES_RANGE = { min: 1, max: 10 } as const

/** 점수 규칙을 하나도 쓰지 않는 것. 점수 규칙이 생기기 전에 연 이벤트에 채운다 */
export const NO_SCORE_RULES: ScoreRules = { rise: 0, womanHandicap: 0, games: 2, proMan: 0, proWoman: 0 }

/** 여자 볼러 한 사람이 받는 핸디 합계. 게임당 점수 × 게임 수 */
export const handicapOf = ({ womanHandicap, games }: ScoreRules): number => womanHandicap * games

/**
 * 번호를 받기 전에 볼러마다 물어볼 구분. 점수가 달라지는 것만 묻는다.
 * 핸디도 프로 점수도 쓰지 않는 이벤트면 비어 있고, 그때는 묻지 않는다
 */
export function kindsToAsk(rules: ScoreRules): PlayerKind[] {
  const pro: PlayerKind[] = [
    ...(rules.proMan > 0 ? (['pro-man'] as const) : []),
    ...(rules.proWoman > 0 ? (['pro-woman'] as const) : []),
  ]
  return handicapOf(rules) > 0 || pro.length > 0 ? ['man', 'woman', ...pro] : []
}

/** 한 사람 몫의 달성 점수. 프로는 정해진 점수로 고정이라 오르지도 않고 핸디도 없다 */
export function scoreOf({ basePerPerson, scoreRules }: EventSetup, kind: PlayerKind, raised: number): number {
  if (kind === 'pro-man') return scoreRules.proMan
  if (kind === 'pro-woman') return scoreRules.proWoman
  return basePerPerson + raised - (kind === 'woman' ? handicapOf(scoreRules) : 0)
}

/** 팀의 달성 점수 = 볼러마다의 달성 점수를 모두 더한 것. 구분을 묻지 않은 볼러는 핸디가 없는 점수로 본다 */
export const teamTarget = (setup: EventSetup, kinds: readonly (PlayerKind | undefined)[], raised: number): number =>
  kinds.reduce((sum, kind) => sum + scoreOf(setup, kind ?? 'man', raised), 0)

/** 이 시각이 든 주의 월요일 0시. 기기의 시간대를 따른다 */
export function weekStart(now: number): number {
  const day = new Date(now)
  // 월요일이 0, 일요일이 6
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - ((day.getDay() + 6) % 7)).getTime()
}

/**
 * 지금까지 오른 1인당 점수 = 이번 회차에서 이번 주에 나온 1등 수 × 한 번에 오르는 점수. 월요일이 되면 0부터 다시 센다.
 * 뽑기 기록에서 세므로 따로 저장하지 않고, 뽑는 즉시 바뀐다.
 * 새 회차는 1등을 새로 채워 시작 점수부터 다시 오른다 [확정 2026-12-30]
 */
export function raisedScore({ setup, box, draws }: Pick<AppState, 'setup' | 'box' | 'draws'>, now: number): number {
  if (box === null) return 0
  const since = weekStart(now)
  return setup.scoreRules.rise * draws.filter((d) => d.grade === 1 && d.round === box.round && Date.parse(d.drawnAt) >= since).length
}
