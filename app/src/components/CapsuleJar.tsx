import { GRADES } from '../domain/capsule'
import type { Grade } from '../domain/types'
import { MAX_ICONS, RADIUS, slot } from './capsuleSlots'

/**
 * 캡슐통 그림 (F-02 "공통 모양의 캡슐통"): 뽑을수록 위에서부터 줄어든다.
 * 그림 속 캡슐 1개는 실제 캡슐 perIcon 개쯤이고 색은 등급이다. 정확한 수량은 옆의 글자로 보여 준다.
 */
export function CapsuleJar({ leftByGrade, perIcon }: { leftByGrade: Record<Grade, number>; perIcon: number }) {
  return (
    <svg className="capsule-jar" viewBox="0 0 150 170" aria-hidden="true">
      <rect className="jar-glass" x="6" y="20" width="138" height="146" rx="22" />
      {/* 등급마다 올림하므로 상품 목록에 따라 1~2개 넘칠 수 있다 */}
      {pile(leftByGrade, perIcon).slice(0, MAX_ICONS).map((grade, i) => {
        const { x, y } = slot(i)
        return (
          <g key={i} transform={`translate(${x} ${y}) rotate(${(i * 137) % 360})`}>
            <circle className="jar-capsule" r={RADIUS - 0.5} />
            <path className={`jar-cap jar-cap--${grade}`} d="M-8.5 0a8.5 8.5 0 0 1 17 0z" />
          </g>
        )
      })}
      <rect className="jar-lid" x="22" y="6" width="106" height="16" rx="6" />
    </svg>
  )
}

/** 아래에서부터 쌓을 캡슐의 등급. 1개라도 남은 등급은 꼭 보이고, 같은 등급끼리 뭉치지 않게 섞는다 */
function pile(leftByGrade: Record<Grade, number>, perIcon: number): Grade[] {
  return GRADES.flatMap((grade) => {
    const icons = Math.ceil(leftByGrade[grade] / perIcon)
    return Array.from({ length: icons }, (_, k) => ({ grade, height: (k + grade / 5) / icons }))
  })
    .sort((a, b) => a.height - b.height)
    .map((capsule) => capsule.grade)
}
