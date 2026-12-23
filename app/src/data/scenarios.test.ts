// Task 6 — 체험용 달성 상황 보기 6개 [확정 2026-12-15, Q-18]
import { describe, expect, it } from 'vitest'
import { totalTickets } from '../domain/tickets'
import { BASIC_EVENT } from './events'
import { SCENARIOS } from './scenarios'

describe('달성 상황 보기', () => {
  it('보기 이름과 순서, 규칙으로 계산한 뽑기권 장수', () => {
    const list = SCENARIOS.map((s) => [s.name, totalTickets(s.games, BASIC_EVENT.missionTicketCapPerGame)])
    expect(list).toEqual([
      ['아쉽게 미달', 0],
      ['기준 점수 달성', 1],
      ['기준 + 미션 1개', 2],
      ['기준 + 미션 2개', 3],
      ['기준 + 미션 3개 이상', 4],
      ['3게임 모두 최고', 12],
    ])
  })

  it.each(SCENARIOS.map((s) => [s.name, s] as const))('%s: 설명 끝의 장수가 계산 결과와 같다', (_name, s) => {
    const tickets = totalTickets(s.games, BASIC_EVENT.missionTicketCapPerGame)
    expect(s.reason).toMatch(new RegExp(`(^|\\D)${tickets}장$`))
  })

  it('설명 속 장수가 규칙과 같다: 미션 n장, 한 게임에 최대 3장, 3게임', () => {
    const cap = BASIC_EVENT.missionTicketCapPerGame
    const reasonOf = (id: string) => SCENARIOS.find((s) => s.id === id)?.reason
    expect(reasonOf('base-plus-1')).toBe('기본 1장 + 미션 1장 = 2장')
    expect(reasonOf('base-plus-2')).toBe('기본 1장 + 미션 2장 = 3장')
    expect(reasonOf('base-plus-3')).toBe(`기본 1장 + 미션 ${cap}장(한 게임에 최대 ${cap}장) = ${1 + cap}장`)
    expect(reasonOf('best-3-games')).toContain(`기본 1장 + 미션 ${cap}장, ${BASIC_EVENT.games}게임`)
  })

  it('"예:"로 적은 미션 이름이 실제로 넣은 미션과 같다', () => {
    const missionName = (id: string) => BASIC_EVENT.missions.find((m) => m.id === id)!.name.replace(/ \(.*\)$/, '')
    const examples = SCENARIOS.filter((s) => s.description.startsWith('예: '))
    expect(examples).toHaveLength(3)
    for (const s of examples) {
      expect(s.description).toBe(`예: ${s.games[0].missionIds.map(missionName).join(', ')}`)
    }
  })

  it('"미션 3개 이상" 보기는 상한보다 많은 미션을 달성한 경우다', () => {
    const cap = BASIC_EVENT.missionTicketCapPerGame
    for (const id of ['base-plus-3', 'best-3-games']) {
      const games = SCENARIOS.find((s) => s.id === id)!.games
      expect(games.every((g) => g.missionIds.length > cap)).toBe(true)
    }
  })

  it('id 가 겹치지 않고, 미션은 모두 기본 이벤트의 미션이다', () => {
    expect(new Set(SCENARIOS.map((s) => s.id)).size).toBe(SCENARIOS.length)
    const known = BASIC_EVENT.missions.map((m) => m.id)
    const used = SCENARIOS.flatMap((s) => s.games.flatMap((g) => g.missionIds))
    expect(used.filter((id) => !known.includes(id))).toEqual([])
  })

  it('"3게임 모두 최고"의 게임 수가 이벤트 게임 수와 같다 (Q-14 가 바뀌면 이 보기도 고친다)', () => {
    expect(SCENARIOS.find((s) => s.id === 'best-3-games')?.games).toHaveLength(BASIC_EVENT.games)
  })
})
