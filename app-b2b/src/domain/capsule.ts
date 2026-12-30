// 캡슐통 계산 규칙 (Task 3): B-02 구성 검사와 확률, B-07 뽑기, B-10 1등 소진과 새 회차
// 화면·저장과 분리한 순수 함수: 받은 값은 바꾸지 않고 새 값을 돌려준다.

import type { AppState, CapsuleBox, Grade, Prize, Remaining } from './types'

/** 좋은 상품부터 순서대로. 화면에 보이는 순서 */
export const GRADES: readonly Grade[] = [1, 2, 3, 4]

/** 캡슐통 하나에 넣을 수 있는 캡슐 수 [확정 2026-12-16] */
export const MAX_CAPSULES = 1000

/** 이 등급이 모두 나오면 회차가 끝난다 [확정 2026-12-15] */
const LAST_GRADE: Grade = 1

// ── 남은 수량과 확률 ─────────────────────────────────

/** 한 회차를 가득 채운 수량 (상품 id → 개수) */
export function fullRemaining(prizes: readonly Prize[]): Remaining {
  return Object.fromEntries(prizes.map((p) => [p.id, p.quantity]))
}

/** 남은 캡슐 합계 */
export function countAll(prizes: readonly Prize[], remaining: Remaining): number {
  return prizes.reduce((sum, p) => sum + remaining[p.id], 0)
}

/** 등급별 남은 수량 */
export function countByGrade(prizes: readonly Prize[], remaining: Remaining): Record<Grade, number> {
  const counts: Record<Grade, number> = { 1: 0, 2: 0, 3: 0, 4: 0 }
  for (const p of prizes) counts[p.grade] += remaining[p.id]
  return counts
}

/**
 * 그 회차에서 뽑혀 나간 개수. 새 회차를 열기 전에 무엇을 다시 준비할지 본다 [확정 2026-12-30].
 * 이름으로 찾는다: 지웠다가 똑같이 다시 적은 상품은 같은 상품이고, 칸에 다른 이름을 덮어 적으면 다른 상품이다. 그 회차에 없던 상품이면 null
 */
export function goneCount({ prizes, remaining }: Pick<CapsuleBox, 'prizes' | 'remaining'>, name: string): number | null {
  const same = prizes.find((p) => nameKey(p.name) === nameKey(name))
  return same ? same.quantity - remaining[same.id] : null
}

/** 현재 확률 = 남은 수량 ÷ 남은 캡슐 합계. 소수 첫째 자리까지 (예: "2.2%") */
export function chanceText(count: number, total: number): string {
  if (total === 0) return '0.0%'
  // 0.1% 단위 정수로 먼저 반올림한다 (소수를 바로 반올림하면 23/80 = 28.75%가 28.8%가 아니라 28.7%로 나온다)
  return `${(Math.round((count * 1000) / total) / 10).toFixed(1)}%`
}

// ── 시작할 수 있는 구성인지 검사 ─────────────────────

export type BoxProblem =
  /** 상품 이름이 비었음 */
  | { kind: 'no-name'; prizeId: string }
  /** 같은 이름의 상품이 또 있음 [확정 2026-12-16]. 겹치는 상품마다 하나씩 알린다 */
  | { kind: 'same-name'; prizeId: string }
  /** 수량이 1부터 MAX_CAPSULES 까지의 정수가 아님 */
  | { kind: 'bad-quantity'; prizeId: string }
  /** 1등 상품이 없음 */
  | { kind: 'no-first-grade' }
  /** 캡슐 합계가 MAX_CAPSULES 를 넘음 */
  | { kind: 'too-many'; total: number }

/** 구성에서 고쳐야 할 점. 비어 있으면 시작할 수 있다 */
export function findBoxProblems(prizes: readonly Prize[]): BoxProblem[] {
  const problems: BoxProblem[] = []
  const names = prizes.map((p) => nameKey(p.name))

  prizes.forEach((p, i) => {
    if (names[i] === '') problems.push({ kind: 'no-name', prizeId: p.id })
    else if (names.some((name, j) => j !== i && name === names[i])) {
      problems.push({ kind: 'same-name', prizeId: p.id })
    }
    if (!isValidQuantity(p.quantity)) problems.push({ kind: 'bad-quantity', prizeId: p.id })
  })

  if (!prizes.some((p) => p.grade === LAST_GRADE)) problems.push({ kind: 'no-first-grade' })

  // 한 칸에 너무 많이 적은 수량도 합계에 넣어, 몇 개를 줄여야 하는지 함께 알린다
  const total = prizes.reduce((sum, p) => sum + (Number.isInteger(p.quantity) && p.quantity > 0 ? p.quantity : 0), 0)
  if (total > MAX_CAPSULES) problems.push({ kind: 'too-many', total })
  return problems
}

const isValidQuantity = (n: number) => Number.isInteger(n) && n >= 1 && n <= MAX_CAPSULES

/**
 * 띄어쓰기와 영문 대소문자만 다른 이름은 같은 상품으로 본다 [제안].
 * 인터넷에서 복사한 이름에 딸려 오는 보이지 않는 글자(\p{DI})도 없는 것으로 본다.
 */
const nameKey = (name: string) => name.normalize('NFC').replace(/[\s\p{DI}]+/gu, '').toLowerCase()

// ── 회차 열기 ────────────────────────────────────────

/** 회차가 끝났는지: 1등이 모두 나왔는지 */
export function isRoundOver(box: CapsuleBox): boolean {
  return countByGrade(box.prizes, box.remaining)[LAST_GRADE] === 0
}

/**
 * 사장님이 확인한 구성으로 회차를 연다. 처음이면 1회차, 1등이 모두 나왔으면 다음 회차.
 * 지난 회차에 남은 캡슐은 비우고 새로 채운다 [확정 2026-12-16].
 * 1등이 남아 있거나 [확정 2026-12-16] 구성에 고칠 점이 있으면 null.
 */
export function openRound(
  box: CapsuleBox | null,
  prizes: readonly Prize[],
): { status: 'open'; box: CapsuleBox } | null {
  if (box !== null && !isRoundOver(box)) return null
  if (findBoxProblems(prizes).length > 0) return null
  return {
    status: 'open',
    box: {
      round: box === null ? 1 : box.round + 1,
      // 나중에 사장님이 구성을 고쳐도 이번 회차가 바뀌지 않도록 따로 복사해 둔다
      prizes: prizes.map((p) => ({ ...p, name: p.name.trim() })),
      remaining: fullRemaining(prizes),
    },
  }
}

// ── 뽑기 ─────────────────────────────────────────────

export type DrawResult = {
  prize: Prize
  /** 이 캡슐이 들어 있던 회차 */
  round: number
  /** 뽑은 뒤의 캡슐통 */
  box: CapsuleBox
  /** 마지막 1등이 나왔으면 '새 회차 대기', 아니면 그대로 '진행 중' */
  status: 'open' | 'awaiting-round'
}

/**
 * 캡슐 1개를 뽑는다. 이벤트가 진행 중이 아니거나 회차가 끝났으면 null.
 * 뽑기권이 남았는지는 여기서 보지 않는다 (접수 번호별로 계산한다. Task 4).
 * @param random 0 이상 1 미만의 무작위 값. 테스트에서는 고정해서 결과를 확인한다
 */
export function drawCapsule(
  { status, box }: Pick<AppState, 'status' | 'box'>,
  random: () => number = Math.random,
): DrawResult | null {
  if (status !== 'open' || box === null || isRoundOver(box)) return null

  const prize = pickPrize(box, random)
  const after: CapsuleBox = {
    ...box,
    remaining: { ...box.remaining, [prize.id]: box.remaining[prize.id] - 1 },
  }
  return { prize, round: box.round, box: after, status: isRoundOver(after) ? 'awaiting-round' : 'open' }
}

/** 남은 캡슐에 0번부터 번호를 붙이고, 무작위로 고른 번호의 상품을 돌려준다 (많이 남은 상품일수록 잘 나옴). */
function pickPrize({ prizes, remaining }: CapsuleBox, random: () => number): Prize {
  let index = Math.floor(random() * countAll(prizes, remaining))
  for (const p of prizes) {
    if (index < remaining[p.id]) return p
    index -= remaining[p.id]
  }
  throw new Error('뽑을 캡슐이 없습니다: 무작위 값이 0 이상 1 미만이 아닙니다.')
}
