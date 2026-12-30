// 다음으로 갈 수 없는 이유 (상품 입력, 미션·달성 점수, 최종 확인에서 함께 쓴다). 여러 가지면 먼저 풀어야 할 것 하나만
import { MAX_CAPSULES } from '../domain/capsule'
import type { BoxProblem } from '../domain/capsule'
import { MAX_BASE_SCORE, MAX_LANES } from '../domain/setup'
import type { SetupProblem } from '../domain/setup'
import type { EventSetup } from '../domain/types'

const count = (n: number) => n.toLocaleString('ko-KR')

/** 상품 구성의 문제. goal 은 1등이 없을 때 "1등 상품을 넣어야 ○○" 의 뒷부분 */
export function boxProblemText(problems: readonly BoxProblem[], goal = '다음으로 갈 수 있어요'): string | null {
  const tooMany = problems.find((p) => p.kind === 'too-many')
  if (tooMany) {
    return `캡슐은 ${count(MAX_CAPSULES)}개까지 넣을 수 있어요. ${count(tooMany.total - MAX_CAPSULES)}개를 줄여 주세요.`
  }
  if (problems.some((p) => p.kind === 'no-first-grade')) return `1등 상품을 넣어야 ${goal}.`
  if (problems.some((p) => p.kind === 'same-name')) return '이름이 같은 상품이 있어요.'
  const left = new Set(problems.map((p) => ('prizeId' in p ? p.prizeId : ''))).size
  if (left === 0) return null
  // 예시에서 이름만 넣었으면 수량만 남는다. 매장에 없는 상품은 지우면 된다는 것도 함께 알린다 [제안]
  if (!problems.some((p) => p.kind === 'no-name')) return `수량을 적거나 지워야 할 상품이 ${left}개 있어요.`
  return `이름이나 수량을 적어야 할 상품이 ${left}개 있어요.`
}

/** 프로 점수를 잘못 적었을 때. 칸 아래에도 같은 말을 적는다 */
export const PRO_ERROR = `프로 점수는 1부터 ${count(MAX_BASE_SCORE)}까지 숫자로 적거나 비워 주세요.`

/** 숫자를 적는 칸이 비었는지. 비었으면 적어 달라고, 아니면 적을 수 있는 범위를 알린다 */
export type Blanks = { lanes: boolean; score: boolean }
/** 저장된 내용에서: 비운 칸은 0으로 남는다 */
export const blanksIn = ({ lanes, basePerPerson }: EventSetup): Blanks => ({ lanes: lanes === 0, score: basePerPerson === 0 })

/** 레인 수를 비웠거나 잘못 적었을 때. 칸 아래에도 같은 말을 적는다 */
export const lanesError = (blank: boolean) =>
  blank ? '레인 수를 적어 주세요.' : `레인 수는 1부터 ${count(MAX_LANES)}까지 숫자로 적어 주세요.`

/** 이벤트 내용의 문제 */
export function setupProblemText(problems: readonly SetupProblem[], blank: Blanks): string | null {
  if (problems.some((p) => p.kind === 'no-name')) return '이벤트 이름을 적어 주세요.'
  if (problems.some((p) => p.kind === 'bad-lanes')) return lanesError(blank.lanes)
  if (problems.some((p) => p.kind === 'bad-score')) {
    return blank.score ? '1인당 시작 점수를 적어 주세요.' : `시작 점수는 1부터 ${count(MAX_BASE_SCORE)}까지 숫자로 적어 주세요.`
  }
  if (problems.some((p) => p.kind === 'big-handicap')) return '여자 핸디가 시작 점수보다 작아야 해요.'
  if (problems.some((p) => p.kind === 'bad-pro')) return PRO_ERROR
  const missing = problems.filter((p) => p.kind === 'mission-no-name').length
  if (missing > 0) return `이름을 적어야 할 미션이 ${missing}개 있어요.`
  if (problems.some((p) => p.kind === 'mission-same-name')) return '이름이 같은 미션이 있어요.'
  return null
}
