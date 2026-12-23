// 기본 이벤트 뽑기권 계산 (Task 6) — F-10, PRD 3.4장 "기본 이벤트 판정 규칙" [확정 2026-12-14]
// 화면·저장과 분리한 순수 함수

import type { GameOutcome } from './types'

/** 팀 기준 점수 = 1인당 기준 × 인원 */
export function teamBaseScore(basePerPerson: number, headcount: number): number {
  return basePerPerson * headcount
}

/** 게임 1개의 달성 여부: 팀원 점수 합계가 팀 기준 이상이면 달성 */
export function isGameAchieved(basePerPerson: number, scores: readonly number[]): boolean {
  const total = scores.reduce((sum, score) => sum + score, 0)
  return total >= teamBaseScore(basePerPerson, scores.length)
}

/**
 * 게임 1개에서 한 사람이 받는 뽑기권.
 * 달성하면 기본 1장 + 서로 다른 미션마다 1장(missionCap 까지), 미달이면 미션을 달성했어도 0장.
 */
export function gameTickets(game: GameOutcome, missionCap: number): number {
  if (!game.achieved) return 0
  return 1 + Math.min(new Set(game.missionIds).size, missionCap)
}

/** 여러 게임에서 한 사람이 받는 뽑기권 합계 — 상한은 게임마다 따로 적용한다 */
export function totalTickets(games: readonly GameOutcome[], missionCap: number): number {
  return games.reduce((sum, game) => sum + gameTickets(game, missionCap), 0)
}
