import { useRef, useState } from 'react'
import type { PointerEvent } from 'react'
import { CLICK_ANGLE, ENOUGH_TURN, FULL_TURN, fingerAngle, leverTurn, turnedBy } from './leverTurn'

type Drag = { pointer: number; turn: number; /** 마지막으로 잰 손가락 방향. 가운데를 지나는 동안은 null */ angle: number | null }

/**
 * 손가락(마우스)으로 돌리는 레버 (F-11). 시계 방향으로 한 바퀴 돌리면 onTurn, 중간에 놓으면 처음 자리로 돌아간다.
 * 돌리기 어려운 사람과 키보드·화면 읽기 프로그램에는 화면의 "돌리기" 버튼이 같은 일을 하므로 여기는 읽어 주지 않는다.
 */
export function Lever({
  disabled,
  onTurn,
  onClickStep,
}: {
  disabled: boolean
  onTurn: () => void
  /** 돌리는 동안 딸깍할 때마다 몇 번째인지. 손을 떼면 0 */
  onClickStep: (step: number) => void
}) {
  const [turn, setTurn] = useState(0)
  const [dragging, setDragging] = useState(false)
  const drag = useRef<Drag | null>(null)

  const measure = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    return fingerAngle(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2, box.width * 0.07)
  }

  const release = () => {
    drag.current = null
    setDragging(false)
    onClickStep(0)
  }

  const start = (e: PointerEvent<HTMLDivElement>) => {
    if (disabled || drag.current !== null || e.button !== 0) return
    // 손가락이 레버 밖으로 나가도 이어서 돌아간다
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { pointer: e.pointerId, turn: 0, angle: measure(e) }
    setTurn(0)
    setDragging(true)
  }

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const now = drag.current
    if (now === null || e.pointerId !== now.pointer) return
    // 돌리는 사이에 막히면(다른 탭에서 뽑기권을 다 쓴 때) 그만둔다
    if (disabled) return cancel(e)
    const angle = measure(e)
    if (now.angle !== null && angle !== null) now.turn = leverTurn(now.turn, turnedBy(now.angle, angle))
    now.angle = angle
    if (now.turn >= ENOUGH_TURN) {
      setTurn(FULL_TURN)
      release()
      onTurn()
      return
    }
    setTurn(now.turn)
    onClickStep(Math.floor(now.turn / CLICK_ANGLE))
  }

  const cancel = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current === null || e.pointerId !== drag.current.pointer) return
    setTurn(0)
    release()
  }

  return (
    <div
      className="gacha-lever"
      data-dragging={dragging}
      data-disabled={disabled}
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={cancel}
      onPointerCancel={cancel}
    >
      <svg viewBox="-46 -46 92 92">
        {/* 돌릴 방향 */}
        <g className="lever-arrow">
          <path d="M-34.2 -19.7a39.5 39.5 0 0 1 62.2 -8.3" />
          <path d="M28 -37v9h-9" />
        </g>
        {/* 한 바퀴까지 얼마나 돌렸는지 */}
        <circle className="lever-progress" r="39.5" pathLength={FULL_TURN} strokeDasharray={`${turn} ${FULL_TURN}`} />
        <g className="lever-handle" style={{ transform: `rotate(${turn}deg)` }}>
          <g className="lever-spin">
            <circle className="lever-disc" r="32" />
            <rect className="lever-bar" x="-27" y="-9" width="54" height="18" rx="9" />
            <circle className="lever-dot" cx="18" r="4" />
          </g>
        </g>
      </svg>
    </div>
  )
}
