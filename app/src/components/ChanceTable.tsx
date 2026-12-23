import { FULL_BOX, PRIZES, gradeLabel } from '../data/prizes'
import { GRADES, chanceText, countAll, countByGrade } from '../domain/capsule'
import type { Remaining } from '../domain/types'

/** 처음 확률과 지금 확률 (F-12): 상품마다 나란히 보여 준다 [확정 2026-12-17]. 지금 값은 이벤트 상세와 같은 계산이다 */
export function ChanceTable({ remaining }: { remaining: Remaining }) {
  const total = countAll(PRIZES, FULL_BOX)
  const left = countAll(PRIZES, remaining)
  const totalByGrade = countByGrade(PRIZES, FULL_BOX)
  const leftByGrade = countByGrade(PRIZES, remaining)

  const cells = (first: number, now: number) => (
    <>
      <td className="chance-first">{first}</td>
      <td className="chance-first">{chanceText(first, total)}</td>
      <td>{now}</td>
      <td>{chanceText(now, left)}</td>
    </>
  )

  return (
    <table className="prize-table chance-table">
      <colgroup />
      <colgroup span={2} />
      <colgroup span={2} />
      <thead>
        <tr>
          <th scope="col" rowSpan={2}>
            상품
          </th>
          <th scope="colgroup" colSpan={2}>
            처음
          </th>
          <th scope="colgroup" colSpan={2}>
            지금
          </th>
        </tr>
        <tr>
          <th scope="col">수량</th>
          <th scope="col">확률</th>
          <th scope="col">수량</th>
          <th scope="col">확률</th>
        </tr>
      </thead>
      {GRADES.map((grade) => (
        <tbody key={grade}>
          <tr className="prize-grade">
            <th scope="rowgroup">
              <span className={`grade-badge grade-badge--${grade}`}>{gradeLabel(grade)}</span>
            </th>
            {cells(totalByGrade[grade], leftByGrade[grade])}
          </tr>
          {PRIZES.filter((prize) => prize.grade === grade).map((prize) => (
            <tr key={prize.id} className={remaining[prize.id] === 0 ? 'prize-gone' : undefined}>
              <th scope="row">{prize.name}</th>
              {cells(prize.quantity, remaining[prize.id])}
            </tr>
          ))}
        </tbody>
      ))}
    </table>
  )
}
