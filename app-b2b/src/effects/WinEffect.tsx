import { useId } from 'react'
import type { CSSProperties } from 'react'
import type { Grade } from '../domain/types'
import { TRAY_PIECES, WIN_PIECES } from './confetti'
import type { Piece } from './confetti'
import './win.css'

/**
 * 열린 캡슐 둘레의 당첨 이펙트 (B-07, Task 16): 4등 반짝임 / 3등 반짝임과 별 / 2등 작은 폭죽 [확정 2026-12-22].
 * 누르는 것을 막지 않는다. 1등은 화면 가득 보여 준다 (Jackpot.tsx).
 * inTray 면 한꺼번에 뽑아 나온 캡슐 한 칸의 둘레
 */
export function WinEffect({ grade, inTray = false }: { grade: Grade; inTray?: boolean }) {
  return (
    <div className={inTray ? 'win win--tray' : 'win'} data-win={grade} aria-hidden="true">
      <Pieces pieces={(inTray ? TRAY_PIECES : WIN_PIECES)[grade]} />
    </div>
  )
}

export function Pieces({ pieces }: { pieces: readonly Piece[] }) {
  return pieces.map((p, i) => (
    <span
      key={i}
      className={`win-piece win-piece--${p.kind}`}
      style={
        {
          '--from-x': p.from[0].toFixed(3),
          '--from-y': p.from[1].toFixed(3),
          '--to-x': p.to[0].toFixed(3),
          '--to-y': p.to[1].toFixed(3),
          '--drop': p.drop.toFixed(3),
          '--size': p.size.toFixed(3),
          '--turn': `${Math.round(p.turn)}deg`,
          '--delay': `${Math.round(p.delay)}ms`,
          '--life': `${p.life}ms`,
          background: p.color,
        } as CSSProperties
      }
    />
  ))
}

/** 빛줄기 하나가 차지하는 각도의 반. 12줄이 고르게 돈다 */
const RAYS = Array.from({ length: 12 }, (_, i) => {
  const at = (angle: number) => `${(Math.cos(angle) * 100).toFixed(1)} ${(Math.sin(angle) * 100).toFixed(1)}`
  const middle = (i / 12) * Math.PI * 2
  const half = i % 2 === 0 ? 0.15 : 0.08
  return `M0 0L${at(middle - half)}L${at(middle + half)}z`
}).join('')

/** 뒤에서 도는 빛줄기 (1등과 2등). 색은 바깥의 --light */
export function Rays() {
  const id = useId()
  return (
    <svg className="win-rays" viewBox="-100 -100 200 200" aria-hidden="true">
      <radialGradient id={id} gradientUnits="userSpaceOnUse" cx="0" cy="0" r="100">
        <stop offset="0.15" stopColor="var(--light)" stopOpacity="0.85" />
        <stop offset="1" stopColor="var(--light)" stopOpacity="0" />
      </radialGradient>
      <path d={RAYS} fill={`url(#${id})`} />
    </svg>
  )
}
