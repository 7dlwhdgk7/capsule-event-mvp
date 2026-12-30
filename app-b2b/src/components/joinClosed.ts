import { isPastShift } from '../domain/closing'
import type { AppState } from '../domain/types'

/**
 * 새 도전을 마감했을 때 볼러에게 하는 말 [확정 2026-12-30]. 마감하지 않았으면 null.
 * 다음 날에도 직원이 '다시 받기'를 누를 때까지는 마감한 그대로다. 그때는 '오늘 끝났다'고 하지 않는다 [제안]
 */
export function joinClosedText(state: AppState, now: number): string | null {
  const { joinClosedAt } = state
  if (joinClosedAt === undefined) return null
  return isPastShift(state, joinClosedAt, now) ? '지금은 도전을 받지 않아요' : '오늘 도전은 끝났어요'
}
