// 캡슐 뽑기를 저장 상태에 반영 (Task 15) — F-11 뽑기, F-12 남은 수량
// 무엇이 나올지는 domain/capsule.ts 의 계산이 정하고, 여기서는 뽑기권·캡슐통·뽑기 기록을 함께 바꾼다.
import { drawCapsule } from '../domain/capsule'
import type { AppState, DrawRecord, Prize } from '../domain/types'

/** 누른 순간에 한 번 정해 두는 값 — 같은 값으로 다시 계산하면 언제나 같은 결과다 */
export type DrawPress = {
  id: string
  drawnAt: string
  /** 0 이상 1 미만의 무작위 값 */
  random: number
}

/**
 * 뽑기권 1장으로 캡슐 1개를 뽑고 기록을 남긴다.
 * 뽑기권이 없거나 로그인하지 않았으면 그대로 둔다.
 */
export function applyDraw(state: AppState, prizes: readonly Prize[], press: DrawPress): AppState {
  if (state.nickname === null) return state
  const result = drawCapsule(prizes, state, () => press.random)
  if (result === null) return state
  const record: DrawRecord = {
    id: press.id,
    prizeId: result.prize.id,
    prizeName: result.prize.name,
    grade: result.prize.grade,
    round: result.round,
    drawnAt: press.drawnAt,
    shipping: 'none',
  }
  return { ...state, tickets: result.tickets, box: result.box, draws: [...state.draws, record] }
}

/**
 * 여러 장을 한 번에 뽑는다 (Task 17). 한 장씩 차례로 뽑은 것과 같다: 중간에 S등급이 모두 나오면 새 회차에서 이어서 뽑고,
 * 뽑기권이 모자라면(다른 탭에서 먼저 쓴 때) 있는 만큼만 뽑는다.
 */
export function applyDraws(state: AppState, prizes: readonly Prize[], presses: readonly DrawPress[]): AppState {
  return presses.reduce((now, press) => applyDraw(now, prizes, press), state)
}
