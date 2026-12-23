// 진행 중인 체험이 어느 단계인지 (Task 8) — 홈의 이어서 할 일 안내에 쓴다
import { GRADES } from './capsule'
import type { AppState, DrawRecord, Grade, Participation } from './types'

/** 진행 중인 참여의 남은 단계. apply: 결제만 마침 / play: 참여 신청까지 마침 */
export type OpenStep = { step: 'apply' | 'play'; participation: Participation }

/** 이어서 할 일. draw: 뽑기권이 남음 / receive: 아직 신청하거나 받지 않은 상품이 있음 */
export type TodoStep = { step: 'draw'; tickets: number } | OpenStep | { step: 'receive'; count: number }

/**
 * 아직 끝나지 않은 참여: 결제는 했고 판정 결과는 아직 받지 않았다 (Task 12).
 * 이 참여가 있는 동안에는 참여권을 또 결제하지 않는다 — 두 번 눌러도 한 번만 처리.
 */
export function activeParticipation(participations: readonly Participation[]): Participation | null {
  return participations.find((p) => p.paidAt !== null && p.resultAt === null) ?? null
}

/** 판정 결과까지 받은 참여 중 가장 최근 것 (Task 14 판정 결과 화면). 없으면 null */
export function lastFinished(participations: readonly Participation[]): Participation | null {
  for (let i = participations.length - 1; i >= 0; i--) {
    if (participations[i].resultAt !== null) return participations[i]
  }
  return null
}

/** 가장 최근에 뽑기권을 받은 뒤로 뽑은 기록 — 다 쓴 뒤의 마무리에 모아 보여 준다 (Task 19) */
export function drawsSinceTickets({ participations, draws }: Pick<AppState, 'participations' | 'draws'>): DrawRecord[] {
  const received = participations.findLast((p) => p.ticketsAwarded > 0)?.resultAt ?? ''
  return draws.filter((d) => d.drawnAt >= received)
}

/** 뽑은 상품을 높은 등급부터 묶는다 [확정 2026-12-22]. 같은 등급은 최근에 뽑은 것부터, 뽑은 적 없는 등급은 뺀다 (Task 20) */
export function drawsByGrade(draws: readonly DrawRecord[]): { grade: Grade; draws: DrawRecord[] }[] {
  const latestFirst = [...draws].reverse()
  return GRADES.map((grade) => ({ grade, draws: latestFirst.filter((d) => d.grade === grade) })).filter(
    (group) => group.draws.length > 0,
  )
}

/** 이어서 할 일을 모두, 지금 할 일부터: 뽑기 → 진행 중인 참여 → 상품 받기 [확정 2026-12-22]. 로그인 전이면 없음 */
export function todoSteps({ nickname, tickets, participations, draws }: AppState): TodoStep[] {
  if (nickname === null) return []
  const open = openStep(participations)
  const count = draws.filter((d) => d.shipping === 'none').length
  return [
    ...(tickets > 0 ? [{ step: 'draw' as const, tickets }] : []),
    ...(open ? [open] : []),
    ...(count > 0 ? [{ step: 'receive' as const, count }] : []),
  ]
}

/** 진행 중인 참여가 있으면 그 남은 단계. 없으면 null */
export function openStep(participations: readonly Participation[]): OpenStep | null {
  const participation = activeParticipation(participations)
  if (!participation) return null
  return { step: participation.appliedAt === null ? 'apply' : 'play', participation }
}
