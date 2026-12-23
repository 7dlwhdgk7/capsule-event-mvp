import type { DrawRecord } from '../domain/types'

/** 이보다 긴 상품 이름은 조금 작게 적는다. 상품 이름은 40자까지라, 크게 두면 기계 앞의 카드가 위로 커져 남은 뽑기 장수를 가린다 */
const LONG_NAME = 16

/** 방금 나온 상품 하나를 크게 (B-07). 같은 상품이 이어서 나와도 새로 뽑은 것인지 알 수 있게 몇 번째인지 함께 적는다 */
export function PrizeCard({ draw, order }: { draw: DrawRecord; order: number }) {
  return (
    <div className="draw-prize">
      <p className="draw-prize-head">
        <span className={`grade-badge grade-badge--${draw.grade}`}>{draw.grade}등</span> <span>{order}번째 캡슐</span>
        {draw.givenAt !== null && <span className="draw-given"> 지급 완료</span>}
      </p>
      <p className={`draw-prize-name${draw.prizeName.length > LONG_NAME ? ' draw-prize-name--long' : ''}`}>{draw.prizeName}</p>
    </div>
  )
}
