// Task 16 완료 확인: 1~4등 이펙트가 서로 다르다. 등급이 높을수록 많고 오래간다.
import { describe, expect, it } from 'vitest'
import { CHEER_MS, JACKPOT_MS, JACKPOT_PIECES, TRAY_PIECES, WIN_PIECES } from './confetti'
import type { Piece } from './confetti'

const kinds = (pieces: readonly Piece[]) => [...new Set(pieces.map((p) => p.kind))].sort()
/** 조각이 모두 사라지는 때 (ms) */
const endOf = (pieces: readonly Piece[]) => Math.max(...pieces.map((p) => p.delay + p.life))

describe('등급별 이펙트 조각', () => {
  it('등급마다 정한 모양이 나온다: 4등 반짝임 / 3등 반짝임과 별 / 2등 반짝임과 작은 폭죽 / 1등 큰 폭죽 [확정 2026-12-22]', () => {
    for (const pieces of [WIN_PIECES, TRAY_PIECES]) {
      expect(kinds(pieces[4])).toEqual(['twinkle'])
      expect(kinds(pieces[3])).toEqual(['star', 'twinkle'])
      expect(kinds(pieces[2])).toEqual(['paper', 'twinkle'])
      // 1등은 화면 가득 나오므로 캡슐 둘레에는 따로 없다
      expect(pieces[1]).toEqual([])
    }
    expect(kinds(JACKPOT_PIECES)).toEqual(['paper'])
  })

  it('등급이 높을수록 많고 오래간다: 4등 1초 안쪽, 3등 1초쯤, 2등 2초쯤, 1등은 폭죽이 끝날 때까지', () => {
    const order = [WIN_PIECES[4], WIN_PIECES[3], WIN_PIECES[2], JACKPOT_PIECES]
    for (let i = 1; i < order.length; i++) {
      expect(order[i].length).toBeGreaterThan(order[i - 1].length)
      expect(endOf(order[i])).toBeGreaterThan(endOf(order[i - 1]))
    }
    expect(endOf(WIN_PIECES[4])).toBeLessThanOrEqual(1000)
    expect(endOf(WIN_PIECES[3])).toBeLessThanOrEqual(1300)
    expect(endOf(WIN_PIECES[2])).toBeLessThanOrEqual(2050)
    expect(endOf(WIN_PIECES[2])).toBeGreaterThan(1800)
    // 마지막 조각이 사라지기 전에 이펙트를 치우지 않고, 다 사라진 뒤 오래 남겨 두지도 않는다
    expect(endOf(JACKPOT_PIECES)).toBeLessThanOrEqual(JACKPOT_MS)
    expect(endOf(JACKPOT_PIECES)).toBeGreaterThan(JACKPOT_MS - 150)
  })

  it('1등의 폭죽은 “대박!”과 함께, 상품 카드와 함께, 그 뒤에 한 번 더 터진다', () => {
    const starts = JACKPOT_PIECES.map((p) => p.delay)
    expect(starts.filter((at) => at < CHEER_MS).length).toBeGreaterThan(20)
    expect(starts.filter((at) => at >= CHEER_MS && at < CHEER_MS + 500).length).toBeGreaterThan(20)
    expect(starts.filter((at) => at >= CHEER_MS + 500).length).toBeGreaterThan(20)
  })

  it('쏟아진 캡슐의 반짝임과 별은 상품 이름이 있는 칸 안쪽이 아니라 가장자리에 놓인다', () => {
    const around = [2, 3, 4].flatMap((g) => TRAY_PIECES[g as 2 | 3 | 4]).filter((p) => p.kind !== 'paper')
    expect(around).toHaveLength(28)
    for (const { from, to } of around) {
      const far = Math.max(Math.abs(to[0]), Math.abs(to[1]))
      expect(from).toEqual([0, 0])
      expect(far).toBeGreaterThan(1)
      expect(far).toBeLessThan(1.15)
    }
  })
})
