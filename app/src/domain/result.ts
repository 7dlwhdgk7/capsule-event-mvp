// 판정 결과 화면의 뽑기권 계산 설명 (Task 14) — F-10, PRD 3.4장 "기본 이벤트 판정 규칙" [확정 2026-12-14]
// 화면·저장과 분리한 순수 함수. 장수 계산은 tickets.ts 의 규칙과 같다 (테스트로 맞춰 봄).

import type { GameOutcome } from './types'

/** 게임 1개에서 한 사람이 받는 뽑기권 내역 */
export type GameTicketLine = {
  achieved: boolean
  /** 기본 뽑기권: 달성 1장, 미달 0장 */
  base: number
  /** 받은 미션 뽑기권 (한 게임 상한까지) */
  mission: number
  /** 달성한 서로 다른 미션 수 (상한보다 많을 수 있다) */
  missionsDone: number
  total: number
}

/** 게임 1개의 내역. 미달이면 미션을 달성했어도 0장 */
export function gameLine(game: GameOutcome, missionCap: number): GameTicketLine {
  const missionsDone = new Set(game.missionIds).size
  if (!game.achieved) return { achieved: false, base: 0, mission: 0, missionsDone, total: 0 }
  const mission = Math.min(missionsDone, missionCap)
  return { achieved: true, base: 1, mission, missionsDone, total: 1 + mission }
}

/** 연출 전체(마지막 표가 다 떨어질 때까지)의 상한(밀리초) — 12장이어도 2초 안에 끝난다 [확정 2026-12-17] */
export const STACK_LIMIT_MS = 2000
/** 표 한 장이 떨어지는 시간(밀리초). 화면(TicketStack)이 이 값으로 움직임 길이를 정한다 */
export const DROP_MS = 280
/** 마지막 표가 나타나기까지의 상한(밀리초): 떨어지는 시간과 휴대폰이 느릴 때의 여유를 빼고 남은 시간 */
export const STACK_MS = 1600
/** 표 한 장마다 기다리는 시간의 상한(밀리초) */
export const STACK_STEP_MS = 250

/** 판정 결과 화면에서 표 한 장이 더 쌓이기까지 기다리는 시간 */
export function stackStepMs(total: number): number {
  return total <= 1 ? 0 : Math.min(STACK_STEP_MS, Math.floor(STACK_MS / (total - 1)))
}

/** "기본 1장 + 미션 2장 = 3장" 모양의 한 줄 */
export function ticketFormula(line: GameTicketLine): string {
  if (!line.achieved) return '기준 점수에 못 미쳐 0장'
  if (line.mission === 0) return '기본 1장'
  return `기본 1장 + 미션 ${line.mission}장 = ${line.total}장`
}

/** 판정 결과 화면의 "이렇게 계산했어요" */
export type TicketExplanation = {
  /** 게임마다 한 줄. 1게임짜리 결과면 "1게임 결과" 한 줄 */
  lines: { label: string; formula: string }[]
  total: number
  /** 한 게임 상한보다 미션을 더 달성한 게임이 있을 때만 안내 */
  capNote: string | null
}

export function explainTickets(games: readonly GameOutcome[], missionCap: number): TicketExplanation {
  const lines = games.map((game) => gameLine(game, missionCap))
  const single = games.length === 1
  const over = lines.find((line) => line.achieved && line.missionsDone > missionCap)
  return {
    lines: lines.map((line, i) => ({ label: single ? '1게임 결과' : `${i + 1}게임`, formula: ticketFormula(line) })),
    total: lines.reduce((sum, line) => sum + line.total, 0),
    capNote: over ? `미션을 ${over.missionsDone}개 달성했어도 미션 뽑기권은 한 게임에 최대 ${missionCap}장이에요.` : null,
  }
}
