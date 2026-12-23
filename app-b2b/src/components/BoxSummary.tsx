import { GRADES, chanceText, countAll, countByGrade, fullRemaining } from '../domain/capsule'
import type { Prize, Remaining } from '../domain/types'

const count = (n: number) => n.toLocaleString('ko-KR')

/**
 * 캡슐통 구성을 등급별로 보여 준다 (최종 확인, 열린 동안의 상품 입력 화면).
 * remaining 이 있으면 회차가 열린 뒤: 남은 수량과 지금 확률. 없으면 열기 전: 넣을 수량과 첫 뽑기 확률.
 */
export function BoxSummary({ prizes, remaining }: { prizes: readonly Prize[]; remaining?: Remaining }) {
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
          <ul className="box-summary-list">
            {prizes
              .filter((p) => p.grade === grade)
              .map((p) => (
                <li key={p.id}>
                  <span className="box-summary-name">{p.name.trim() || '이름 없는 상품'}</span>
                  <span className="box-summary-count">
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
