import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { isFirstPress } from './press'

// 접어 두고 눌러서 펼치는 칸 (미션 고르기와 직원 화면의 히든 미션, 끝난 번호, 뽑기 화면).
// locked 면 펼치지 않고, 누르면 까닭을 알리게 onLocked 를 부른다.
export function Fold({
  title,
  label = title,
  note,
  heading = false,
  locked = false,
  onLocked,
  reveal = false,
  children,
}: {
  title: string
  /** 화면 읽기 프로그램이 읽을 이름. 같은 제목의 칸이 여러 개일 때 누구 것인지까지 적는다 (title 을 포함) */
  label?: string
  /** 접혀 있을 때도 보이는 한 줄 */
  note?: string
  /** 이 줄이 칸의 제목이면 켠다. 화면 읽기 프로그램이 제목(h2)으로도 찾는다 */
  heading?: boolean
  locked?: boolean
  onLocked?: () => void
  /** 펼친 내용이 화면 아래 버튼에 가려지면 보이게 옮긴다 (미션 고르기, 뽑기 화면) */
  reveal?: boolean
  children: ReactNode
}) {
  const [opened, setOpened] = useState(false)
  const id = useId()
  const open = opened && !locked
  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (open && reveal) root.current?.scrollIntoView({ block: 'nearest' })
  }, [open, reveal])
  const line = (
    <button
      type="button"
      className="fold-button"
      aria-label={label}
      aria-expanded={open}
      aria-controls={id}
      aria-describedby={note ? `${id}-note` : undefined}
      aria-disabled={locked || undefined}
      onClick={(e) => {
        if (!isFirstPress(e)) return
        if (locked) onLocked?.()
        else setOpened(!open)
      }}
    >
      <span className="fold-title">{title}</span>
      {note && (
        <span id={`${id}-note`} className="fold-note">
          {note}
        </span>
      )}
      <span className="fold-mark" aria-hidden="true">
        {open ? '접기' : '펼치기'}
      </span>
    </button>
  )
  return (
    <div ref={root} className="fold">
      {heading ? <h2 className="fold-heading">{line}</h2> : line}
      <div id={id} hidden={!open} className="fold-body">
        {children}
      </div>
    </div>
  )
}
