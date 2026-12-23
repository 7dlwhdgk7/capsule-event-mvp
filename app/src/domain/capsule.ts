// 캡슐통 계산 규칙 (Task 5) — F-11 뽑기 결과, F-12 남은 수량·확률, F-13 리셋
// 화면·저장과 분리한 순수 함수: 받은 값은 바꾸지 않고 새 값을 돌려준다.

import type { CapsuleBox, DrawRecord, Grade, Prize, Remaining } from './types'

/** 좋은 상품부터 순서대로 — 화면에 보이는 순서 */
export const GRADES: readonly Grade[] = [1, 2, 3, 4]

/** 이 등급이 모두 나오면 캡슐통을 다시 채운다 [확정 2026-12-15] */
const RESET_GRADE: Grade = 1

/** 한 회차를 가득 채운 수량 (상품 id → 개수) */
export function fullRemaining(prizes: readonly Prize[]): Remaining {
  return Object.fromEntries(prizes.map((p) => [p.id, p.quantity]))
}

/** 남은 캡슐 합계 */
export function countAll(prizes: readonly Prize[], remaining: Remaining): number {
  return prizes.reduce((sum, p) => sum + remaining[p.id], 0)
}

/** 등급별 남은 수량 */
export function countByGrade(prizes: readonly Prize[], remaining: Remaining): Record<Grade, number> {
  const counts: Record<Grade, number> = { 1: 0, 2: 0, 3: 0, 4: 0 }
  for (const p of prizes) counts[p.grade] += remaining[p.id]
  return counts
}

/** 현재 확률 = 남은 수량 ÷ 남은 캡슐 합계. 화면에 보이는 글자로, 소수 첫째 자리까지 (예: "4.0%") */
export function chanceText(count: number, total: number): string {
  if (total === 0) return '0.0%'
  // 0.1% 단위 정수로 먼저 반올림한다 (소수를 바로 반올림하면 23/80 = 28.75%가 28.8%가 아니라 28.7%로 나온다)
  return `${(Math.round((count * 1000) / total) / 10).toFixed(1)}%`
}

/** 뽑기 1번의 결과 */
export type DrawResult = {
  prize: Prize
  /** 이 캡슐이 들어 있던 캡슐통의 회차 (리셋되기 전 회차) */
  round: number
  /** 뽑은 뒤의 캡슐통 — 리셋됐으면 다시 가득 찬 다음 회차 */
  box: CapsuleBox
  /** 뽑은 뒤 남은 뽑기권 */
  tickets: number
  /** 이번 뽑기로 S등급이 모두 나와 캡슐통을 다시 채웠는지 (화면 연출용) */
  reset: boolean
}

/**
 * 뽑기권 1장으로 캡슐 1개를 뽑는다. 뽑기권이 없으면 null.
 * @param random 0 이상 1 미만의 무작위 값 — 테스트에서는 고정해서 결과를 확인한다
 */
export function drawCapsule(
  prizes: readonly Prize[],
  state: { box: CapsuleBox; tickets: number },
  random: () => number = Math.random,
): DrawResult | null {
  if (state.tickets < 1) return null

  // S등급이 없는 통은 이미 끝난 회차다. 저장값이 그렇게 남아 있으면 새로 채운 통에서 뽑는다.
  const before = refillIfFinished(prizes, state.box)
  const prize = pickPrize(prizes, before.remaining, random)
  const after: CapsuleBox = {
    round: before.round,
    remaining: { ...before.remaining, [prize.id]: before.remaining[prize.id] - 1 },
  }
  const box = refillIfFinished(prizes, after)

  return { prize, round: before.round, box, tickets: state.tickets - 1, reset: box !== after }
}

/** 이 기록들(ids)로 S등급이 모두 나와 회차가 끝났는지 — 새 회차 안내를 보여 줄 때 쓴다 (F-13) */
export function endsRound(box: CapsuleBox, draws: readonly DrawRecord[], ids: readonly string[]): boolean {
  return draws.some(
    (d) =>
      ids.includes(d.id) &&
      d.grade === RESET_GRADE &&
      d.round < box.round &&
      // 그 회차의 마지막 S등급이다 (다른 탭에서 이어 뽑은 것이 마지막이면 안내도 그쪽에서 나온다)
      draws.findLast((other) => other.grade === RESET_GRADE && other.round === d.round) === d,
  )
}

/** 이 기록들을 꺼낸 뒤의 캡슐통. 다른 회차에서 나온 것은 세지 않는다 — 새로 채우기 직전의 모습 */
export function takeOut(box: CapsuleBox, drawn: readonly DrawRecord[]): CapsuleBox {
  const remaining = { ...box.remaining }
  for (const d of drawn) {
    if (d.round === box.round && remaining[d.prizeId] > 0) remaining[d.prizeId] -= 1
  }
  return { round: box.round, remaining }
}

/** S등급이 모두 나왔으면 같은 구성으로 가득 채우고 회차 +1. 아니면 그대로. */
function refillIfFinished(prizes: readonly Prize[], box: CapsuleBox): CapsuleBox {
  if (countByGrade(prizes, box.remaining)[RESET_GRADE] > 0) return box
  return { round: box.round + 1, remaining: fullRemaining(prizes) }
}

/** 남은 캡슐에 0번부터 번호를 붙이고, 무작위로 고른 번호의 상품을 돌려준다 (많이 남은 상품일수록 잘 나옴). */
function pickPrize(prizes: readonly Prize[], remaining: Remaining, random: () => number): Prize {
  let index = Math.floor(random() * countAll(prizes, remaining))
  for (const p of prizes) {
    if (index < remaining[p.id]) return p
    index -= remaining[p.id]
  }
  throw new Error('뽑을 캡슐이 없습니다: 상품 목록이 비었거나 무작위 값이 0 이상 1 미만이 아닙니다.')
}
