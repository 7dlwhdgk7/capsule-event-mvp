import { GRADES } from '../domain/capsule'
import type { Grade } from '../domain/types'
import { ICONS_WHEN_FULL, MAX_ICONS, RADIUS, slot } from './capsuleSlots'

// 볼러 앱(app/src/components/CapsuleJar.tsx)에서 복사해 왔다 (Task 8). 볼러 앱은 고치지 않는다.
// 볼러 앱은 늘 500개라 'N개를 1개로' 줄였지만, B2B는 1~1,000개라 처음 합계에 맞춰 늘리거나 줄인다.

/**
 * 캡슐통 그림: 뽑을수록 위에서부터 줄어든다.
 * 처음 합계(total)가 몇 개든 가득 찬 통은 캡슐 50개쯤으로 그리고, 색은 등급이다. 정확한 수량은 옆의 글자로 보여 준다.
 */
export function CapsuleJar({ leftByGrade, total }: { leftByGrade: Record<Grade, number>; total: number }) {
  return (
    <svg className="capsule-jar" viewBox="0 0 150 170" aria-hidden="true">
      <rect className="jar-glass" x="6" y="20" width="138" height="146" rx="22" />
      {pile(leftByGrade, total)
        .slice(0, MAX_ICONS)
        .map((grade, i) => {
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
function pile(leftByGrade: Record<Grade, number>, total: number): Grade[] {
  if (total <= 0) return []
  return GRADES.flatMap((grade) => {
    // 정수끼리 나누므로 딱 나누어떨어지면 정확한 정수가 나온다 (60개 중 60개 → 50개)
    const icons = Math.ceil((leftByGrade[grade] * ICONS_WHEN_FULL) / total)
    return Array.from({ length: icons }, (_, k) => ({ grade, height: (k + grade / 5) / icons }))
  })
    .sort((a, b) => a.height - b.height)
    .map((capsule) => capsule.grade)
}
