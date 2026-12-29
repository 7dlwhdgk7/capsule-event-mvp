import type { ReactNode } from 'react'
import type { Grade } from '../domain/types'

/** 이보다 긴 상품 이름은 조금 작게 적는다. 상품 이름은 40자까지라, 크게 두면 기계 앞의 카드가 위로 커져 남은 뽑기 장수를 가린다 */
const LONG_NAME = 16

/** 상품 하나를 크게 (B-07): 방금 나온 상품과, 결과 화면의 1등. children 은 등급 옆에 적을 것 */
export function PrizeCard({ grade, name, children }: { grade: Grade; name: string; children?: ReactNode }) {
  return (
    <div className="draw-prize">
      <p className="draw-prize-head">
        <span className={`grade-badge grade-badge--${grade}`}>{grade}등</span> {children}
      </p>
      <p className={`draw-prize-name${name.length > LONG_NAME ? ' draw-prize-name--long' : ''}`}>{name}</p>
    </div>
  )
}
