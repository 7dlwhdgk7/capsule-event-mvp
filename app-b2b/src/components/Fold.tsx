import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { isFirstPress } from './press'

// 접어 두고 눌러서 펼치는 칸 (미션 고르기와 성공 확인의 히든 미션, 직원 화면의 끝난 번호와 영업을 끝낼 때, 뽑기 화면 등).
// locked 면 펼치지 않고, 누르면 까닭을 알리게 onLocked 를 부른다.
export function Fold({
  title,
  label = title,
  note,
  heading = false,
  noteError,
  locked = false,
  onLocked,
  reveal = false,
  open: control,
  onOpen,
  children,
}: {
  title: string
  /** 화면 읽기 프로그램이 읽을 이름. 같은 제목의 칸이 여러 개일 때 누구 것인지까지 적는다 (title 을 포함) */
  label?: string
  /** 접혀 있을 때도 보이는 한 줄 */
  note?: string
  /** 이 줄이 칸의 제목이면 켠다. 화면 읽기 프로그램이 제목(h2)으로도 찾는다 */
  heading?: boolean
  /** 접힌 채로는 보이지 않는 칸에 고칠 것이 있을 때 note 대신 보일 까닭 */
  noteError?: string | null
  locked?: boolean
  onLocked?: () => void
  /** 펼친 내용이 화면 아래 버튼에 가려지면 보이게 옮긴다 (미션 고르기, 뽑기 화면) */
  reveal?: boolean
  /** 밖에서 펼치고 접을 때 (고칠 칸으로 데려갈 때 펼친다). 없으면 스스로 기억한다 */
  open?: boolean
  onOpen?: (open: boolean) => void
  children: ReactNode
}) {
  const [own, setOwn] = useState(false)
  const id = useId()
  const open = (control ?? own) && !locked
  const root = useRef<HTMLDivElement>(null)
  // 처음부터 펼쳐진 채로 나온 칸으로는 옮기지 않는다: 화면에 들어오자마자 제목이 지나가 버린다
  const wasOpen = useRef(open)
  useEffect(() => {
    if (open && !wasOpen.current && reveal) root.current?.scrollIntoView({ block: 'nearest' })
    wasOpen.current = open
  }, [open, reveal])
  const error = open ? null : noteError
  const line = (
    <button
      type="button"
      className="fold-button"
      aria-label={label}
      aria-expanded={open}
      aria-controls={id}
      aria-describedby={note || error ? `${id}-note` : undefined}
      aria-disabled={locked || undefined}
      onClick={(e) => {
        if (!isFirstPress(e)) return
        if (locked) onLocked?.()
        else {
          setOwn(!open)
          onOpen?.(!open)
        }
      }}
    >
      <span className="fold-title">{title}</span>
      {(note || error) && (
        <span id={`${id}-note`} className={error ? 'fold-note fold-note--error' : 'fold-note'}>
          {error ?? note}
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
