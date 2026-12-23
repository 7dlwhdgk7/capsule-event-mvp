import { useEffect, useId, useRef } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { isSecondPress } from './secondPress'

// 아래에서 올라오는 창 (메뉴, 확인 창). 열려 있을 때만 화면에 넣는다.
// 브라우저의 dialog 를 써서 뒤 화면은 눌리지 않고, Esc 로도 닫힌다.
export function Sheet({
  title,
  onClose,
  closeIcon = false,
  still = false,
  onPress,
  children,
}: {
  title: string
  /** 닫힐 때 (Esc, 바깥 누르기, ✕) */
  onClose: () => void
  /** 제목 옆에 ✕ 버튼을 둘지 */
  closeIcon?: boolean
  /** 올라오는 움직임 없이 바로 보일지. 움직이는 동안 손가락 밑으로 다른 버튼이 지나가면 안 되는 창에 쓴다 */
  still?: boolean
  /** 창 안 어디든 누를 때마다, 누른 버튼보다 먼저 불린다 */
  onPress?: (e: MouseEvent) => void
  children: ReactNode
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  const openedAt = useRef(0)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    openedAt.current = performance.now()
    // 버튼이 아니라 제목에서 시작: Enter 를 잘못 눌러 바로 실행되지 않게
    titleRef.current?.focus()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className={still ? 'sheet sheet--still' : 'sheet'}
      aria-labelledby={titleId}
      onClose={onClose}
      onClickCapture={onPress}
      onClick={(e) => {
        // 창 바깥(어두운 막)을 누르면 닫기. 여는 버튼을 두 번 눌렀을 때의 두 번째는 세지 않는다
        if (e.target === e.currentTarget && !isSecondPress(e, openedAt.current)) e.currentTarget.close()
      }}
    >
      <div className="sheet-body">
        <div className="sheet-head">
          <h2 ref={titleRef} id={titleId} className="sheet-title" tabIndex={-1}>
            {title}
          </h2>
          {closeIcon && (
            <button type="button" className="icon-button" aria-label="닫기" onClick={() => dialogRef.current?.close()}>
              <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </div>
        {children}
      </div>
    </dialog>
  )
}
