import { Fragment } from 'react'
import { teamScore } from '../domain/setup'

const count = (n: number) => n.toLocaleString('ko-KR')

/** "2명 700점 · 3명 1,050점 · 4명 1,400점". 한 사람 몫이 줄 중간에서 끊기지 않게 묶는다 (미션 화면, 최종 확인, 카운터 첫 화면) */
export function TeamScores({ perPerson }: { perPerson: number }) {
  return (
    <>
      {[2, 3, 4].map((n, i) => (
        <Fragment key={n}>
          {i > 0 && ' · '}
          <span className="team-score">
            {n}명 {count(teamScore(perPerson, n))}점
          </span>
        </Fragment>
      ))}
    </>
  )
}
