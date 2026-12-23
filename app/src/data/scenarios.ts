// 체험용 "달성 상황" 보기 (F-05 대신) — 체험판은 실제 인증 없이 여기서 하나를 고른다 [확정 2026-12-15, Q-18]
// 뽑기권 장수는 domain/tickets.ts 의 규칙으로 계산한다. 미션 id 는 events.ts 의 미션 목록에서 가져온다.

import type { Scenario } from '../domain/types'

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'miss',
    name: '아쉽게 미달',
    description: '팀 합계가 기준 점수보다 낮아요.',
    reason: '기준 점수에 못 미친 게임은 뽑기권이 0장',
    games: [{ achieved: false, missionIds: [] }],
  },
  {
    id: 'base',
    name: '기준 점수 달성',
    description: '기준 점수는 채웠지만 달성한 미션은 없어요.',
    reason: '기본 1장',
    games: [{ achieved: true, missionIds: [] }],
  },
  {
    id: 'base-plus-1',
    name: '기준 + 미션 1개',
    description: '예: 더블',
    reason: '기본 1장 + 미션 1장 = 2장',
    games: [{ achieved: true, missionIds: ['double'] }],
  },
  {
    id: 'base-plus-2',
    name: '기준 + 미션 2개',
    // 더블 + 클린 게임은 예로 쓸 수 없다: 그런 게임은 터키나 스페어 3개도 반드시 함께 달성해 미션이 3개가 된다
    description: '예: 더블, 거터 없는 게임',
    reason: '기본 1장 + 미션 2장 = 3장',
    games: [{ achieved: true, missionIds: ['double', 'no-gutter'] }],
  },
  {
    id: 'base-plus-3',
    name: '기준 + 미션 3개 이상',
    description: '예: 더블, 클린 게임, 터키, 200점 이상',
    reason: '기본 1장 + 미션 3장(한 게임에 최대 3장) = 4장',
    games: [{ achieved: true, missionIds: ['double', 'clean-game', 'turkey', 'score-200'] }],
  },
  {
    id: 'best-3-games',
    name: '3게임 모두 최고',
    description: '세 게임 모두 기준 점수를 채우고 미션도 3개 이상 달성했어요.',
    reason: '게임마다 기본 1장 + 미션 3장, 3게임이면 12장',
    games: [
      { achieved: true, missionIds: ['double', 'clean-game', 'turkey', 'score-200'] },
      { achieved: true, missionIds: ['double', 'clean-game', 'turkey', 'score-200'] },
      { achieved: true, missionIds: ['double', 'clean-game', 'turkey', 'score-200'] },
    ],
  },
]
