// Task 18 완료 확인 (PRD F-11): 등급이 높을수록 이펙트가 많고 오래간다. C → B → A → S.
import { describe, expect, it } from 'vitest'
import { JACKPOT_MS, JACKPOT_PIECES, WIN_PIECES, endOf } from './confetti'

const kinds = (pieces: readonly { kind: string }[]) => [...new Set(pieces.map((p) => p.kind))].sort()

describe('등급별 이펙트 조각', () => {
  it('등급마다 정한 모양이 나온다: C 반짝임 / B 반짝임과 별 / A 반짝임과 작은 폭죽 / S 큰 폭죽', () => {
    expect(kinds(WIN_PIECES[4])).toEqual(['twinkle'])
    expect(kinds(WIN_PIECES[3])).toEqual(['star', 'twinkle'])
    expect(kinds(WIN_PIECES[2])).toEqual(['paper', 'twinkle'])
    expect(kinds(JACKPOT_PIECES)).toEqual(['paper'])
    // S등급은 화면 가득 나오므로 캡슐 둘레에는 따로 없다
    expect(WIN_PIECES[1]).toEqual([])
  })

  it('등급이 높을수록 많고 오래간다: C 1초 안쪽, B 1초쯤, A 2초쯤, S는 폭죽이 끝날 때까지', () => {
    const order = [WIN_PIECES[4], WIN_PIECES[3], WIN_PIECES[2], JACKPOT_PIECES]
    for (let i = 1; i < order.length; i++) {
      expect(order[i].length).toBeGreaterThan(order[i - 1].length)
      expect(endOf(order[i])).toBeGreaterThan(endOf(order[i - 1]))
    }
    expect(endOf(WIN_PIECES[4])).toBeLessThanOrEqual(1000)
    expect(endOf(WIN_PIECES[3])).toBeLessThanOrEqual(1300)
    expect(endOf(WIN_PIECES[2])).toBeLessThanOrEqual(2050)
    // 마지막 조각이 사라지기 전에 이펙트를 치우지 않고, 다 사라진 뒤 오래 남겨 두지도 않는다
    expect(endOf(JACKPOT_PIECES)).toBeLessThanOrEqual(JACKPOT_MS)
    expect(endOf(JACKPOT_PIECES)).toBeGreaterThan(JACKPOT_MS - 150)
  })
})
