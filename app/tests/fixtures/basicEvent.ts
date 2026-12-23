// 기본 이벤트 테스트 데이터 — PRD 8장 "기본 이벤트" 3인 팀 예시 (1인당 기준 150점은 가상 값)

export const EXAMPLE_BASE_PER_PERSON = 150

/** 미션 추가 뽑기권: 게임당 1인 최대 3장 [확정 2026-12-14] */
export const MISSION_CAP = 3

export type ExampleGame = {
  teamTotal: number
  achieved: boolean
  players: { name: string; score: number; missionIds: string[]; tickets: number }[]
}

/** 게임별 점수·미션과, PRD 표에 적힌 기대 결과 */
export const THREE_PLAYER_GAMES: ExampleGame[] = [
  {
    teamTotal: 470,
    achieved: true,
    players: [
      { name: '회원1', score: 160, missionIds: ['double', 'turkey'], tickets: 3 },
      { name: '회원2', score: 140, missionIds: [], tickets: 1 },
      {
        name: '회원3',
        score: 170,
        missionIds: ['spare-3', 'double', 'clean-game', 'strike-1'],
        tickets: 4,
      },
    ],
  },
  {
    teamTotal: 420,
    achieved: false,
    players: [
      { name: '회원1', score: 140, missionIds: ['turkey'], tickets: 0 },
      { name: '회원2', score: 130, missionIds: [], tickets: 0 },
      { name: '회원3', score: 150, missionIds: [], tickets: 0 },
    ],
  },
]

/** 두 게임을 합친 1인별 뽑기권 */
export const THREE_PLAYER_TOTALS = { 회원1: 3, 회원2: 1, 회원3: 4 }
