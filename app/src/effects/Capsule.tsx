import type { CSSProperties } from 'react'
import type { Grade } from '../domain/types'
import { Rays } from './WinEffect'
import './capsule.css'

/**
 * 나온 캡슐 한 개 (F-11). 위쪽 반이 색이고, 열기 전까지 등급은 알 수 없다 [확정 2026-12-21].
 * 열기 시작하면 grade를 받아 떨리다가 등급 색 빛과 함께 위아래로 갈라진다. 걸리는 시간은 바깥의 --open.
 * A·S등급은 뒤에서 빛줄기가 돈다 (Task 18)
 */
export function Capsule({ color, grade = null }: { color: number; grade?: Grade | null }) {
  return (
    <div
      className="capsule-box"
      data-opening={grade !== null}
      data-grade={grade ?? undefined}
      style={grade === null ? undefined : ({ '--light': `var(--grade${grade})` } as CSSProperties)}
      aria-hidden="true"
    >
      {(grade === 1 || grade === 2) && <Rays />}
      <div className="capsule-light" />
      <svg className="capsule" viewBox="0 0 84 84">
        <path className="capsule-bottom" d="M2 42a40 40 0 0 0 80 0z" />
        <g className="capsule-top">
          <path d="M2 42a40 40 0 0 1 80 0z" fill={`var(--capsule-${color})`} />
          <path className="capsule-shine" d="M15 34a28 28 0 0 1 18-18" />
        </g>
        <path className="capsule-seam" d="M2 42h80" />
        {/* 갈라지기 전에 틈으로 새어 나오는 빛 */}
        <path className="capsule-leak" d="M2 42h80" />
      </svg>
    </div>
  )
}
