import { GRADES, chanceText, countAll, countByGrade, fullRemaining, goneCount } from '../domain/capsule'
import type { CapsuleBox, Prize, Remaining } from '../domain/types'

const count = (n: number) => n.toLocaleString('ko-KR')

/**
 * 캡슐통 구성을 등급별로 보여 준다 (최종 확인, 열린 동안의 상품 입력 화면).
 * remaining 이 있으면 회차가 열린 뒤: 남은 수량과 지금 확률. 없으면 열기 전: 넣을 수량과 첫 뽑기 확률.
 * last 는 끝난 회차: 상품마다 거기서 나간 개수를 함께 적는다 (새 회차 열기) [확정 2026-12-30]
 */
export function BoxSummary({
  prizes,
  remaining,
  last,
}: {
  prizes: readonly Prize[]
  remaining?: Remaining
  last?: CapsuleBox
}) {
  const left = remaining ?? fullRemaining(prizes)
  const total = countAll(prizes, left)
  const counts = countByGrade(prizes, left)
  return (
    <div className="box-summary">
      {remaining && <p className="box-summary-hint">상품 옆 숫자는 남은 수량 / 처음 수량이에요.</p>}
      {GRADES.filter((grade) => prizes.some((p) => p.grade === grade)).map((grade) => (
        <div key={grade} role="group" className="box-summary-grade" aria-labelledby={`summary-grade-${grade}`}>
          <div className="prize-grade-head">
            <h3 id={`summary-grade-${grade}`} className={`grade-badge grade-badge--${grade}`}>
              {grade}등
            </h3>
            <p>
              <strong>{count(counts[grade])}개</strong> · {remaining ? '지금 확률' : '첫 뽑기 확률'}{' '}
              <strong>{chanceText(counts[grade], total)}</strong>
            </p>
          </div>
          <ul className={last ? 'box-summary-list box-summary-list--gone' : 'box-summary-list'}>
            {prizes
              .filter((p) => p.grade === grade)
              .map((p) => (
                <li key={p.id}>
                  <span className="box-summary-name">{p.name.trim() || '이름 없는 상품'}</span>
                  {last && <Gone count={goneCount(last, p.name)} />}
                  <span className="box-summary-count">
                    {last && <span className="sr-only">새로 넣을 개수 </span>}
                    {remaining ? `${count(left[p.id])} / ${count(p.quantity)}개` : `${count(p.quantity)}개`}
                  </span>
                </li>
              ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

/** 지난 회차에 나간 개수. 지난 회차에 없던 상품이면 새 상품이라고 적는다 [제안] */
function Gone({ count: gone }: { count: number | null }) {
  if (gone === null) return <span className="box-summary-gone">새 상품</span>
  return (
    <span className="box-summary-gone">
      <span className="sr-only">지난 회차에 </span>
      {count(gone)}개 나감
    </span>
  )
}
