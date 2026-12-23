import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'

/** '직원' 버튼을 누르고 있어야 하는 시간 (Implement_plan_B2B 1.3) */
export const HOLD_MS = 2000

// 길게 눌러야 실행되는 버튼. 볼러가 실수로 직원 화면에 들어가는 것을 막는다 (비밀번호가 아니다).
// 키보드는 Enter 나 스페이스를 같은 시간 누르고 있으면 된다.
export function HoldButton({ label, onHold, children }: { label: string; onHold: () => void; children: ReactNode }) {
  const [holding, setHolding] = useState(false)
  const timer = useRef<number | undefined>(undefined)

  const stop = () => {
    window.clearTimeout(timer.current)
    setHolding(false)
  }
  const start = () => {
    window.clearTimeout(timer.current)
    setHolding(true)
    timer.current = window.setTimeout(() => {
      setHolding(false)
      onHold()
    }, HOLD_MS)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])

  return (
    <button
      type="button"
      className={holding ? 'hold-button hold-button--on' : 'hold-button'}
      style={{ '--hold': `${HOLD_MS}ms` } as CSSProperties}
      aria-label={label}
      onPointerDown={(e) => {
        if (e.button === 0) start()
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onBlur={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        if (!e.repeat) start()
      }}
      onKeyUp={stop}
    >
      {children}
    </button>
  )
}
