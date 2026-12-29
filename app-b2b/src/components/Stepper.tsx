import type { ReactNode } from 'react'

// − 값 + 로 작은 수를 고르는 칸. 범위 밖으로는 가지 않는다.
// 끝에 닿아도 버튼을 끄지 않고(aria-disabled) 눌러도 그대로 둔다: 끄면 키보드 위치가 사라진다.
export function Stepper({
  id,
  label,
  notes = [],
  info,
  value,
  min,
  max,
  unit,
  errorId,
  onChange,
}: {
  id: string
  label: string
  /** 이름 아래 작은 설명. 하나가 한 줄 */
  notes?: readonly string[]
  /** 이름 옆의 설명(i) 버튼 */
  info?: ReactNode
  value: number
  min: number
  max: number
  unit: string
  /** 이 칸을 고쳐야 할 때, 까닭을 적은 글의 id */
  errorId?: string
  onChange: (value: number) => void
}) {
  const step = (by: number) => {
    const next = value + by
    if (next >= min && next <= max) onChange(next)
  }
  return (
    <div className="stepper" role="group" aria-labelledby={`${id}-label`}>
      <span className="stepper-head">
        <span className="stepper-label">
          <span id={`${id}-label`}>{label}</span>
          {notes.map((note) => (
            <span key={note} className="stepper-note">
              {note}
            </span>
          ))}
        </span>
        {info}
      </span>
      <span className="stepper-control">
        <button
          id={`${id}-less`}
          type="button"
          className="stepper-button"
          aria-describedby={errorId}
          aria-label={`${label} 줄이기`}
          aria-disabled={value <= min}
          onClick={() => step(-1)}
        >
          −
        </button>
        <output id={id} className="stepper-value" aria-live="polite">
          {value}
          {unit}
        </output>
        <button
          type="button"
          className="stepper-button"
          aria-label={`${label} 늘리기`}
          aria-disabled={value >= max}
          onClick={() => step(1)}
        >
          +
        </button>
      </span>
    </div>
  )
}
