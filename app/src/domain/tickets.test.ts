// Task 6 완료 확인 — PRD 3.4장 판정 규칙과 8장 3인 팀 예시
import { describe, expect, it } from 'vitest'
import {
  EXAMPLE_BASE_PER_PERSON,
  MISSION_CAP,
  THREE_PLAYER_GAMES,
  THREE_PLAYER_TOTALS,
} from '../../tests/fixtures/basicEvent'
import { gameTickets, isGameAchieved, teamBaseScore, totalTickets } from './tickets'
import type { GameOutcome } from './types'

const FOUR_MISSIONS = ['spare-3', 'double', 'clean-game', 'strike-1']

describe('팀 기준 점수와 달성 판정', () => {
  it('1인당 150점이면 1인 150점 / 3인 450점 / 6인 900점', () => {
    expect([1, 3, 6].map((n) => teamBaseScore(150, n))).toEqual([150, 450, 900])
  })

  it('1인당 기준이 바뀌면 그 값으로 계산한다 (Q-15 미정)', () => {
    expect(teamBaseScore(180, 3)).toBe(540)
    expect(isGameAchieved(180, [179])).toBe(false)
    expect(isGameAchieved(180, [180])).toBe(true)
  })

  it('6인이면 6명의 점수를 모두 더한다', () => {
    expect(isGameAchieved(150, [150, 150, 150, 150, 150, 150])).toBe(true) // 900
    expect(isGameAchieved(150, [150, 150, 150, 150, 150, 149])).toBe(false) // 899
  })

  it('팀 합계가 기준과 같거나 높으면 달성, 1점이라도 모자라면 미달', () => {
    expect(isGameAchieved(150, [200, 120, 130])).toBe(true) // 450
    expect(isGameAchieved(150, [200, 120, 129])).toBe(false) // 449
  })

  it('한 사람이 기준보다 낮아도 팀 합계로 판정한다', () => {
    expect(isGameAchieved(150, [250, 80, 130])).toBe(true) // 460
  })

  it('1인 참가면 1인당 기준 그대로', () => {
    expect(isGameAchieved(150, [150])).toBe(true)
    expect(isGameAchieved(150, [149])).toBe(false)
  })
})

describe('PRD 8장 3인 팀 예시 (팀 기준 450점)', () => {
  it.each(THREE_PLAYER_GAMES.map((game, i) => [i + 1, game] as const))('%i번째 게임', (_n, game) => {
    const scores = game.players.map((p) => p.score)
    expect(scores.reduce((a, b) => a + b)).toBe(game.teamTotal)

    const achieved = isGameAchieved(EXAMPLE_BASE_PER_PERSON, scores)
    expect(achieved).toBe(game.achieved)
    for (const p of game.players) {
      expect([p.name, gameTickets({ achieved, missionIds: p.missionIds }, MISSION_CAP)]).toEqual([p.name, p.tickets])
    }
  })

  it('두 게임 합계: 회원1 3장, 회원2 1장, 회원3 4장', () => {
    const totals = ['회원1', '회원2', '회원3'].map((name) => {
      const games: GameOutcome[] = THREE_PLAYER_GAMES.map((game) => ({
        achieved: isGameAchieved(EXAMPLE_BASE_PER_PERSON, game.players.map((p) => p.score)),
        missionIds: game.players.find((p) => p.name === name)!.missionIds,
      }))
      return [name, totalTickets(games, MISSION_CAP)]
    })
    expect(Object.fromEntries(totals)).toEqual(THREE_PLAYER_TOTALS)
  })
})

describe('뽑기권 장수 (F-10)', () => {
  it('미션 0 / 1 / 2 / 3 / 4개면 1 / 2 / 3 / 4 / 4장 (미션은 게임당 최대 3장)', () => {
    const tickets = [0, 1, 2, 3, 4].map((n) =>
      gameTickets({ achieved: true, missionIds: FOUR_MISSIONS.slice(0, n) }, MISSION_CAP),
    )
    expect(tickets).toEqual([1, 2, 3, 4, 4])
  })

  it('미달한 게임은 미션을 달성했어도 0장', () => {
    expect(gameTickets({ achieved: false, missionIds: FOUR_MISSIONS }, MISSION_CAP)).toBe(0)
  })

  it.each([
    [['double', 'double'], 2],
    [['double', 'turkey', 'double'], 3],
    [['double', 'turkey', 'double', 'clean-game'], 4],
  ])('같은 게임에서 같은 미션이 여러 번 나와도 1장만: %j → %i장', (missionIds, tickets) => {
    expect(gameTickets({ achieved: true, missionIds }, MISSION_CAP)).toBe(tickets)
  })

  it('미션 상한이 바뀌면 그 값을 따른다', () => {
    expect(gameTickets({ achieved: true, missionIds: FOUR_MISSIONS }, 2)).toBe(3)
  })

  it('같은 미션이라도 다른 게임이면 게임마다 1장', () => {
    const game: GameOutcome = { achieved: true, missionIds: ['double'] }
    expect(totalTickets([game, game], MISSION_CAP)).toBe(4)
  })

  it('1인 3게임, 게임마다 미션 4개면 12장 (상한은 게임마다 따로)', () => {
    const game: GameOutcome = { achieved: true, missionIds: FOUR_MISSIONS }
    expect(totalTickets([game, game, game], MISSION_CAP)).toBe(12)
  })

  it('한 게임에서 남은 미션 상한을 다른 게임에 쓸 수 없다', () => {
    const games: GameOutcome[] = [
      { achieved: true, missionIds: FOUR_MISSIONS },
      { achieved: true, missionIds: [] },
    ]
    expect(totalTickets(games, MISSION_CAP)).toBe(5)
  })

  it('게임 수에 따로 제한을 두지 않는다 (4게임이면 16장, Q-14 미정)', () => {
    const game: GameOutcome = { achieved: true, missionIds: FOUR_MISSIONS }
    expect(totalTickets([game, game, game, game], MISSION_CAP)).toBe(16)
  })

  it('달성한 게임과 미달한 게임이 섞이면 달성한 게임만 센다', () => {
    const games: GameOutcome[] = [
      { achieved: true, missionIds: ['double'] },
      { achieved: false, missionIds: FOUR_MISSIONS },
      { achieved: true, missionIds: [] },
    ]
    expect(totalTickets(games, MISSION_CAP)).toBe(3)
  })
})
