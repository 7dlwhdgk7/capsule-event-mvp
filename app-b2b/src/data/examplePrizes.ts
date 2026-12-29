import type { Prize } from '../domain/types'

/**
 * 예시 상품 18종 500개 (PRD_B2B 9장): 1등 11 / 2등 18 / 3등 154 / 4등 317.
 * '예시 불러오기'는 이름만 넣고 [확정 2026-12-29], 수량까지 있는 것은 시연과 테스트에서 쓴다.
 * 1등 수는 사용자가 준 시트의 메인 상품 수를 따른다 [확정 2026-12-24]
 * 브랜드는 예시에서만 S사·P사·E사로 적는다. 사장님은 실제 이름을 적는다 [확정 2026-12-17]
 */
export const EXAMPLE_PRIZES: readonly Prize[] = [
  { id: 's-latest-ball', name: 'S사 최신형볼', grade: 1, quantity: 2 },
  { id: 'p-latest-ball', name: 'P사 최신형볼', grade: 1, quantity: 2 },
  { id: 'designated-ball', name: '지정볼', grade: 1, quantity: 7 },
  { id: 'p-windbreaker', name: 'P사 바람막이', grade: 2, quantity: 5 },
  { id: 'p-tshirt', name: 'P사 티셔츠', grade: 2, quantity: 5 },
  { id: 'e-slim-roller-bag', name: 'E사 3 슬림 롤러백', grade: 2, quantity: 3 },
  { id: 'cash-30000', name: '현금 30,000원', grade: 2, quantity: 5 },
  { id: 'single-tote-bag', name: '싱글 토트백', grade: 3, quantity: 14 },
  { id: 'ball-towel', name: '볼타올', grade: 3, quantity: 30 },
  { id: 'muller', name: '물러', grade: 3, quantity: 30 },
  { id: 'ball-cleaner', name: '볼크리너', grade: 3, quantity: 30 },
  { id: 'timing-tape', name: '타이밍테이프', grade: 3, quantity: 30 },
  { id: 'ball-restore-coupon', name: '볼 복원 쿠폰', grade: 3, quantity: 10 },
  { id: 'cash-10000', name: '현금 10,000원', grade: 3, quantity: 10 },
  { id: 'cash-5000', name: '현금 5,000원', grade: 4, quantity: 50 },
  { id: 'americano-voucher', name: '아메리카노 교환권', grade: 4, quantity: 50 },
  { id: 'snack-voucher', name: '스낵 이용권', grade: 4, quantity: 147 },
  { id: 'total-plus-handicap', name: '총점 + 핸디', grade: 4, quantity: 70 },
]
