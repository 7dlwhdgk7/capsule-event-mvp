// 캡슐통 상품 목록 (F-12) — PRD 3.5장 "상품 구성 — 초기 MVP" 표 [확정 2026-12-15, Q-08]
// 상품을 바꿀 때는 이 파일을 고친다. 현장 지급 상품이 바뀌면 배송 안내(infoTexts.ts)의 상품 이름도 함께 고친다.
// 상표는 실제 이름 대신 S사·P사·E사로만 쓴다 [확정]. 상품은 글자만 보여 준다(사진 없음).
// onsite: 현금·교환권·이용권·쿠폰·핸디는 택배가 아니라 현장 지급 [확정 2026-12-22].

import { fullRemaining } from '../domain/capsule'
import type { Grade, Prize, Remaining } from '../domain/types'

/** 등급 이름: S > A > B > C [확정 2026-12-17]. 1이 가장 좋은 등급이다 */
export const GRADE_NAMES: Readonly<Record<Grade, string>> = { 1: 'S', 2: 'A', 3: 'B', 4: 'C' }

/** 화면에 쓰는 등급 글자 (예: 'S등급') */
export function gradeLabel(grade: Grade): string {
  return `${GRADE_NAMES[grade]}등급`
}

export const PRIZES: readonly Prize[] = [
  // S등급 — 볼은 모두 S등급. 20개가 모두 나오면 같은 구성으로 다시 채운다 (F-13)
  { id: 's-latest-ball', name: 'S사 최신형볼', grade: 1, quantity: 2 },
  { id: 'p-latest-ball', name: 'P사 최신형볼', grade: 1, quantity: 2 },
  { id: 'designated-ball', name: '지정볼', grade: 1, quantity: 16 },

  // A등급 (현금 30,000원의 등급은 [제안])
  { id: 'p-windbreaker', name: 'P사 바람막이', grade: 2, quantity: 5 },
  { id: 'p-tshirt', name: 'P사 티셔츠', grade: 2, quantity: 5 },
  { id: 'e-slim-roller-bag', name: 'E사 3 슬림 롤러백', grade: 2, quantity: 3 },
  { id: 'cash-30000', name: '현금 30,000원', grade: 2, quantity: 5, onsite: true },

  // B등급 (현금 10,000원의 등급은 [제안])
  { id: 'single-tote-bag', name: '싱글 토트백', grade: 3, quantity: 14 },
  { id: 'ball-towel', name: '볼타올', grade: 3, quantity: 30 },
  { id: 'muller', name: '물러', grade: 3, quantity: 30 },
  { id: 'ball-cleaner', name: '볼크리너', grade: 3, quantity: 30 },
  { id: 'timing-tape', name: '타이밍테이프', grade: 3, quantity: 30 },
  { id: 'ball-restore-coupon', name: '볼 복원 쿠폰', grade: 3, quantity: 10, onsite: true },
  { id: 'cash-10000', name: '현금 10,000원', grade: 3, quantity: 10, onsite: true },

  // C등급 (현금 5,000원의 등급은 [제안])
  { id: 'cash-5000', name: '현금 5,000원', grade: 4, quantity: 50, onsite: true },
  { id: 'americano-voucher', name: '아메리카노 교환권', grade: 4, quantity: 50, onsite: true },
  { id: 'snack-voucher', name: '스낵 이용권', grade: 4, quantity: 138, onsite: true },
  { id: 'total-plus-handicap', name: '총점 + 핸디', grade: 4, quantity: 70, onsite: true },
]

/** 한 회차 캡슐통을 가득 채운 상태 (상품 id → 개수) */
export const FULL_BOX: Remaining = fullRemaining(PRIZES)

/** id로 상품 찾기 */
export function findPrize(id: string): Prize | undefined {
  return PRIZES.find((p) => p.id === id)
}

/** 현장에서 직원 확인을 받고 받는 상품인지. 지금 목록에 없는 예전 상품은 택배로 본다 */
export function isOnsite(prizeId: string): boolean {
  return findPrize(prizeId)?.onsite ?? false
}
