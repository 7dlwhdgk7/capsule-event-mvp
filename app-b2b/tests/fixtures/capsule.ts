// 캡슐통 테스트 데이터
import type { Prize } from '../../src/domain/types'

/** PRD_B2B 9장의 18종 500개 구성: 1등 11 / 2등 18 / 3등 154 / 4등 317 */
export { EXAMPLE_PRIZES as PRIZES_500 } from '../../src/data/examplePrizes'

/** 작은 구성 10개: 1등 2종 3개, 4등 7개 (테스트용으로 지어낸 값) */
export const PRIZES_10: readonly Prize[] = [
  { id: 'ball', name: '볼', grade: 1, quantity: 1 },
  { id: 'bag', name: '가방', grade: 1, quantity: 2 },
  { id: 'snack', name: '스낵', grade: 4, quantity: 7 },
]

/** 항상 맨 앞 캡슐(목록 첫 상품)이 나오는 무작위 값 */
export const pickFirst = () => 0

/** 항상 맨 뒤 캡슐(목록 마지막 상품)이 나오는 무작위 값. Math.random 이 낼 수 있는 가장 큰 값 */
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
