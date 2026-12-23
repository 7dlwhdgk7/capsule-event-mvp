// Task 14 — 판정 결과 화면의 계산 설명. PRD 3.4장 규칙, 달성 상황 보기 6개 [확정 2026-12-15, Q-18]
import { describe, expect, it } from 'vitest'
import { BASIC_EVENT } from '../data/events'
import { SCENARIOS } from '../data/scenarios'
import { DROP_MS, STACK_LIMIT_MS, STACK_MS, explainTickets, gameLine, stackStepMs, ticketFormula } from './result'
import { gameTickets, totalTickets } from './tickets'

const CAP = BASIC_EVENT.missionTicketCapPerGame
const games = (id: string) => SCENARIOS.find((s) => s.id === id)!.games

describe('게임 1개의 뽑기권 내역', () => {
  it('달성하면 기본 1장 + 미션마다 1장, 미달이면 미션을 달성했어도 0장', () => {
    expect(gameLine({ achieved: true, missionIds: ['double', 'no-gutter'] }, CAP)).toEqual({
      achieved: true,
      base: 1,
      mission: 2,
      missionsDone: 2,
      total: 3,
    })
    expect(gameLine({ achieved: false, missionIds: ['double'] }, CAP)).toEqual({
      achieved: false,
      base: 0,
      mission: 0,
      missionsDone: 1,
      total: 0,
    })
  })

  it('미션은 한 게임 상한까지만, 같은 미션은 한 번만 센다', () => {
    const line = gameLine({ achieved: true, missionIds: ['double', 'clean-game', 'turkey', 'score-200'] }, CAP)
    expect(line).toMatchObject({ mission: 3, missionsDone: 4, total: 4 })
    expect(gameLine({ achieved: true, missionIds: ['double', 'double'] }, CAP)).toMatchObject({ mission: 1, total: 2 })
  })

  it('장수는 판정 규칙(tickets.ts)과 같다', () => {
    for (const s of SCENARIOS) {
      for (const g of s.games) expect(gameLine(g, CAP).total).toBe(gameTickets(g, CAP))
    }
  })
})

describe('뽑기권 표가 쌓이는 빠르기', () => {
  it('한 장씩 0.25초, 장수가 많으면 더 빨리 — 12장이어도 2초 안에 다 쌓인다', () => {
    expect(stackStepMs(1)).toBe(0)
    expect(stackStepMs(3)).toBe(250)
    for (let total = 2; total <= 30; total++) {
      expect(stackStepMs(total) * (total - 1)).toBeLessThanOrEqual(STACK_MS)
      // 마지막 표가 다 떨어질 때까지 2초 안 (휴대폰이 느릴 때를 위한 여유 100ms 이상)
      expect(stackStepMs(total) * (total - 1) + DROP_MS).toBeLessThanOrEqual(STACK_LIMIT_MS - 100)
    }
    expect(STACK_LIMIT_MS).toBe(2000)
  })
})

describe('계산 한 줄', () => {
  it('기본만, 기본 + 미션, 미달', () => {
    expect(ticketFormula(gameLine({ achieved: true, missionIds: [] }, CAP))).toBe('기본 1장')
    expect(ticketFormula(gameLine({ achieved: true, missionIds: ['double', 'no-gutter'] }, CAP))).toBe(
      '기본 1장 + 미션 2장 = 3장',
    )
    expect(ticketFormula(gameLine({ achieved: false, missionIds: ['double'] }, CAP))).toBe('기준 점수에 못 미쳐 0장')
  })
})

describe('달성 상황 보기마다 "이렇게 계산했어요"', () => {
  it('보기 6개의 합계가 판정 규칙과 같다', () => {
    for (const s of SCENARIOS) expect(explainTickets(s.games, CAP).total).toBe(totalTickets(s.games, CAP))
  })

  it('1게임 결과는 한 줄', () => {
    expect(explainTickets(games('base-plus-2'), CAP)).toEqual({
      lines: [{ label: '1게임 결과', formula: '기본 1장 + 미션 2장 = 3장' }],
      total: 3,
      capNote: null,
    })
    expect(explainTickets(games('miss'), CAP).lines).toEqual([
      { label: '1게임 결과', formula: '기준 점수에 못 미쳐 0장' },
    ])
    expect(explainTickets(games('base'), CAP).lines[0].formula).toBe('기본 1장')
  })

  it('미션을 상한보다 많이 달성했으면 한 게임 최대 장수를 알려 준다', () => {
    const plus3 = explainTickets(games('base-plus-3'), CAP)
    expect(plus3.lines[0].formula).toBe('기본 1장 + 미션 3장 = 4장')
    expect(plus3.capNote).toBe('미션을 4개 달성했어도 미션 뽑기권은 한 게임에 최대 3장이에요.')
  })

  it('3게임 결과는 게임마다 한 줄, 합계 12장', () => {
    const best = explainTickets(games('best-3-games'), CAP)
    expect(best.lines).toEqual([
      { label: '1게임', formula: '기본 1장 + 미션 3장 = 4장' },
      { label: '2게임', formula: '기본 1장 + 미션 3장 = 4장' },
      { label: '3게임', formula: '기본 1장 + 미션 3장 = 4장' },
    ])
    expect(best.total).toBe(12)
    expect(best.capNote).not.toBeNull()
  })

  it('미달한 게임의 미션은 상한 안내에 넣지 않는다', () => {
    const missWithMany = [{ achieved: false, missionIds: ['double', 'clean-game', 'turkey', 'score-200'] }]
    expect(explainTickets(missWithMany, CAP).capNote).toBeNull()
  })
})
