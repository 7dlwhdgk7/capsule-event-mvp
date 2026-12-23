import { FULL_BOX, PRIZES, gradeLabel } from '../data/prizes'
import { GRADES, chanceText, countAll, countByGrade } from '../domain/capsule'
import type { Remaining } from '../domain/types'

/** 상품 구성 (F-12): 등급별로 묶어 남은 수량과 현재 확률을 보여 준다. 상품은 글자만 [확정] */
export function PrizeTable({ remaining }: { remaining: Remaining }) {
  const left = countAll(PRIZES, remaining)
  const leftByGrade = countByGrade(PRIZES, remaining)
  const totalByGrade = countByGrade(PRIZES, FULL_BOX)

  return (
    <table className="prize-table">
      <thead>
        <tr>
          <th scope="col">상품</th>
          <th scope="col">남은 수량</th>
          <th scope="col">확률</th>
        </tr>
      </thead>
      {GRADES.map((grade) => (
        <tbody key={grade}>
          <tr className="prize-grade">
            <th scope="rowgroup">
              <span className={`grade-badge grade-badge--${grade}`}>{gradeLabel(grade)}</span>
            </th>
            <td>
              {leftByGrade[grade]}/{totalByGrade[grade]}
            </td>
            <td>{chanceText(leftByGrade[grade], left)}</td>
          </tr>
          {PRIZES.filter((prize) => prize.grade === grade).map((prize) => (
            <tr key={prize.id} className={remaining[prize.id] === 0 ? 'prize-gone' : undefined}>
              <th scope="row">{prize.name}</th>
              <td>
                {remaining[prize.id]}/{prize.quantity}
              </td>
              <td>{chanceText(remaining[prize.id], left)}</td>
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  )
}
