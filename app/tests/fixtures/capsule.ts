// 캡슐통 테스트 데이터 — PRD 8장 "캡슐 통 (설명용 예시 [추정]: 100개 중 고가 10개)"
// A~C등급을 20 / 30 / 40으로 나눈 것은 테스트용으로 지어낸 값
import type { Prize } from '../../src/domain/types'

/** 100개: S등급 10 / A등급 20 / B등급 30 / C등급 40 */
export const EXAMPLE_PRIZES: readonly Prize[] = [
  { id: 'first', name: 'S등급 상품', grade: 1, quantity: 10 },
  { id: 'second', name: 'A등급 상품', grade: 2, quantity: 20 },
  { id: 'third', name: 'B등급 상품', grade: 3, quantity: 30 },
  { id: 'fourth', name: 'C등급 상품', grade: 4, quantity: 40 },
]

/** 항상 맨 앞 캡슐(목록 첫 상품)이 나오는 무작위 값 */
export const pickFirst = () => 0

/** 항상 맨 뒤 캡슐(목록 마지막 상품)이 나오는 무작위 값 — Math.random 이 낼 수 있는 가장 큰 값 */
export const pickLast = () => 1 - 2 ** -53

/** 순서가 정해진 무작위 값 (같은 seed 면 항상 같은 순서) */
export function seededRandom(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
}
