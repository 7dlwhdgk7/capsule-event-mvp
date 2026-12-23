import type { ReactNode } from 'react'
import { gradeLabel } from '../data/prizes'
import type { DrawRecord } from '../domain/types'

/** 한 장을 뽑아 연 상품 카드 (F-11). 기계 앞에 겹쳐 나온다 [확정 2026-12-21]. 모양은 index.css 의 .draw-result */
export function PrizeReveal({
  record,
  order,
  children,
}: {
  record: DrawRecord
  /** 내 몇 번째 캡슐인지 */
  order: number
  /** 화면 읽기 프로그램에 함께 알릴 것 */
  children: ReactNode
}) {
  return (
    <div className="draw-result">
      <p className="draw-result-head">
        <span className={`grade-badge grade-badge--${record.grade}`}>{gradeLabel(record.grade)}</span>
        {/* 같은 상품이 이어서 나와도 새로 뽑은 것인지 알 수 있게 */}
        <span className="draw-order">내 {order}번째 캡슐</span>
      </p>
      <p className="draw-prize">{record.prizeName}</p>
      <p className="draw-kept">내 상품함에 담았어요.</p>
      <p className="sr-only">{children}</p>
    </div>
  )
}
