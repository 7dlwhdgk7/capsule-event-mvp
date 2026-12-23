import { GRADES, chanceText, countAll, countByGrade, fullRemaining } from '../domain/capsule'
import type { Prize, Remaining } from '../domain/types'

// 볼러 앱(app/src/components/PrizeTable.tsx)을 복사해, 정해진 상품 대신 이번 회차의 상품을 받게 바꿨다 (Task 8).

const count = (n: number) => n.toLocaleString('ko-KR')

/**
 * 카운터 첫 화면의 상품과 확률 (B-05): 등급별로 묶어 남은 수량 / 처음 수량과 지금 확률을 보여 준다.
 * 상품마다 확률까지 보여 준다 [확정 2026-12-17]. 다 나간 상품은 흐린 글자. 상품은 글자만 [확정].
 */
export function PrizeTable({ prizes, remaining }: { prizes: readonly Prize[]; remaining: Remaining }) {
  const left = countAll(prizes, remaining)
  const leftByGrade = countByGrade(prizes, remaining)
  const totalByGrade = countByGrade(prizes, fullRemaining(prizes))

  return (
    <table className="prize-table">
      <thead>
        <tr>
          <th scope="col">상품</th>
          <th scope="col">남은 수량</th>
          <th scope="col">확률</th>
        </tr>
      </thead>
      {GRADES.filter((grade) => prizes.some((p) => p.grade === grade)).map((grade) => (
        <tbody key={grade}>
          <tr className="prize-table-grade">
            <th scope="rowgroup">
              <span className={`grade-badge grade-badge--${grade}`}>{grade}등</span>
            </th>
            <td>
              {count(leftByGrade[grade])}/{count(totalByGrade[grade])}
            </td>
            <td>{chanceText(leftByGrade[grade], left)}</td>
          </tr>
          {prizes
            .filter((prize) => prize.grade === grade)
            .map((prize) => (
              <tr key={prize.id} className={remaining[prize.id] === 0 ? 'prize-gone' : undefined}>
                <th scope="row">{prize.name.trim() || '이름 없는 상품'}</th>
                <td>
                  {count(remaining[prize.id])}/{count(prize.quantity)}
                </td>
                <td>{chanceText(remaining[prize.id], left)}</td>
              </tr>
            ))}
        </tbody>
      ))}
    </table>
  )
}
