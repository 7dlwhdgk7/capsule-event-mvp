// Task 8 — 홈의 "이어서 하기"가 지금 할 일을 정확히 고르는지
import { describe, expect, it } from 'vitest'
import { createInitialState } from '../storage/store'
import { activeParticipation, drawsByGrade, drawsSinceTickets, lastFinished, todoSteps } from './progress'
import type { AppState, DrawRecord, Participation } from './types'

const initial = createInitialState({})

const paid: Participation = {
  id: 'p1',
  eventId: 'basic',
  paidAt: '2026-12-15T01:00:00.000Z',
  appliedAt: null,
  alleyName: '',
  headcount: 1,
  resultAt: null,
  scenarioId: null,
  ticketsAwarded: 0,
}
const applied: Participation = { ...paid, appliedAt: '2026-12-15T01:01:00.000Z', alleyName: '○○볼링장', headcount: 3 }
const finished: Participation = { ...applied, resultAt: '2026-12-15T03:00:00.000Z', scenarioId: 'miss' }

const prize = (id: string, shipping: DrawRecord['shipping']): DrawRecord => ({
  id,
  prizeId: 'ball-towel',
  prizeName: '볼타올',
  grade: 3,
  round: 1,
  drawnAt: '2026-12-15T04:00:00.000Z',
  shipping,
})

const member = (rest: Partial<AppState>): AppState => ({ ...initial, nickname: '회원1', ...rest })

describe('이어서 할 일', () => {
  it.each<[string, AppState]>([
    ['처음 상태', initial],
    ['로그인만 함', member({})],
    ['결제 전', member({ participations: [{ ...paid, paidAt: null }] })],
    ['결과까지 받고 뽑기권도 다 씀', member({ participations: [finished] })],
    ['로그아웃한 상태', { ...member({ tickets: 3, participations: [applied] }), nickname: null }],
  ])('%s → 없음', (_name, state) => {
    expect(todoSteps(state)).toEqual([])
  })

  it('결제만 했으면 참여 신청', () => {
    expect(todoSteps(member({ participations: [paid] }))).toEqual([{ step: 'apply', participation: paid }])
  })

  it('신청까지 했으면 경기 인증', () => {
    expect(todoSteps(member({ participations: [applied] }))).toEqual([{ step: 'play', participation: applied }])
  })

  it('끝난 참여는 건너뛰고 아직 안 끝난 참여를 고른다', () => {
    const second = { ...applied, id: 'p2' }
    expect(todoSteps(member({ participations: [finished, second] }))).toEqual([{ step: 'play', participation: second }])
  })

  it('여러 개면 모두, 뽑기 → 진행 중인 참여 → 상품 받기 순서로 [확정 2026-12-22]', () => {
    const draws = [prize('d1', 'none'), prize('d2', 'requested'), prize('d3', 'handed'), prize('d4', 'none')]
    expect(todoSteps(member({ tickets: 1, participations: [applied], draws }))).toEqual([
      { step: 'draw', tickets: 1 },
      { step: 'play', participation: applied },
      { step: 'receive', count: 2 },
    ])
  })

  it('모두 신청했거나 받은 상품은 할 일이 아니다', () => {
    expect(todoSteps(member({ draws: [prize('d2', 'requested'), prize('d3', 'handed')] }))).toEqual([])
  })
})

describe('아직 끝나지 않은 참여 (Task 12 — 이 참여가 있으면 다시 결제하지 않음)', () => {
  it('결제했고 판정 결과는 아직이면 그 참여', () => {
    expect(activeParticipation([paid])).toBe(paid)
    expect(activeParticipation([applied])).toBe(applied)
  })

  it('결제 전이거나 결과까지 받았으면 없음', () => {
    expect(activeParticipation([])).toBeNull()
    expect(activeParticipation([{ ...paid, paidAt: null }])).toBeNull()
    expect(activeParticipation([finished])).toBeNull()
  })

  it('끝난 참여 뒤에 새로 결제한 참여가 있으면 새 참여', () => {
    const next = { ...paid, id: 'p2' }
    expect(activeParticipation([finished, next])).toBe(next)
  })
})

describe('가장 최근에 결과를 받은 참여 (Task 14 판정 결과 화면)', () => {
  it('결과를 받은 참여가 없으면 없음', () => {
    expect(lastFinished([])).toBeNull()
    expect(lastFinished([paid, applied])).toBeNull()
  })

  it('여러 번 참여했으면 가장 나중에 결과를 받은 참여 (그 뒤에 새로 결제한 참여는 건너뜀)', () => {
    const second = { ...finished, id: 'p2', scenarioId: 'base' }
    const next = { ...paid, id: 'p3' }
    expect(lastFinished([finished])).toBe(finished)
    expect(lastFinished([finished, second, next])).toBe(second)
  })
})

describe('이번에 받은 뽑기권으로 뽑은 기록 (Task 19)', () => {
  const drawnAt = (hour: number): DrawRecord => ({
    id: `d${hour}`,
    prizeId: 'snack',
    prizeName: '스낵 이용권',
    grade: 4,
    round: 1,
    drawnAt: `2026-12-15T0${hour}:30:00.000Z`,
    shipping: 'none',
  })
  const ids = (participations: Participation[], draws: DrawRecord[]) =>
    drawsSinceTickets({ participations, draws }).map((d) => d.id)
  const won: Participation = { ...finished, ticketsAwarded: 2 }

  it('가장 최근에 뽑기권을 받은 뒤의 기록만 고른다', () => {
    const again: Participation = { ...won, id: 'p2', resultAt: '2026-12-15T05:00:00.000Z' }
    expect(ids([won], [drawnAt(3), drawnAt(4)])).toEqual(['d3', 'd4'])
    expect(ids([won, again], [drawnAt(3), drawnAt(4), drawnAt(5)])).toEqual(['d5'])
  })

  it('그사이 미달로 0장을 받은 참여는 건너뛴다', () => {
    const missed: Participation = { ...finished, id: 'p2', resultAt: '2026-12-15T04:00:00.000Z' }
    expect(ids([won, missed], [drawnAt(3), drawnAt(4)])).toEqual(['d3', 'd4'])
  })

  it('뽑기권을 받은 참여가 없으면 모든 기록', () => {
    expect(ids([], [drawnAt(3)])).toEqual(['d3'])
  })
})

describe('뽑은 상품을 등급별로 묶기 (Task 20) [확정 2026-12-22]', () => {
  const draw = (id: string, grade: DrawRecord['grade']): DrawRecord => ({
    id,
    prizeId: 'x',
    prizeName: '상품',
    grade,
    round: 1,
    // 여러 장을 한 번에 뽑으면 시각이 모두 같다
    drawnAt: '2026-12-22T05:00:00.000Z',
    shipping: 'none',
  })
  const groups = (draws: DrawRecord[]) => drawsByGrade(draws).map((g) => [g.grade, g.draws.map((d) => d.id)])

  it('S등급부터 차례로 묶고, 같은 등급은 나중에 뽑은 것이 먼저다. 뽑은 적 없는 등급은 뺀다', () => {
    const draws = [draw('d1', 4), draw('d2', 1), draw('d3', 3), draw('d4', 4)]
    expect(groups(draws)).toEqual([
      [1, ['d2']],
      [3, ['d3']],
      [4, ['d4', 'd1']],
    ])
    // 저장된 기록의 순서는 건드리지 않는다
    expect(draws.map((d) => d.id)).toEqual(['d1', 'd2', 'd3', 'd4'])
  })

  it('뽑은 것이 없으면 빈 목록', () => {
    expect(groups([])).toEqual([])
  })
})
