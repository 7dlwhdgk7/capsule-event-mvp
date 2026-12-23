import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'

// 아래에서 올라오는 창 (메뉴, 확인 창). 열려 있을 때만 화면에 넣는다.
// 브라우저의 dialog 를 써서 뒤 화면은 눌리지 않고, Esc 로도 닫힌다.
export function Sheet({
  title,
  onClose,
  closeIcon = false,
  still = false,
  initialFocusId,
  children,
}: {
  title: string
  /** 닫힐 때 (Esc, 바깥 누르기, ✕) */
  onClose: () => void
  /** 제목 옆에 ✕ 버튼을 둘지 */
  closeIcon?: boolean
  /** 올라오는 움직임 없이 바로 보일지. 움직이는 동안 손가락 밑으로 다른 버튼이 지나가면 안 되는 창에 쓴다 */
  still?: boolean
  /** 처음 키보드 위치를 둘 칸의 id. 없으면 제목에서 시작한다. 새로 적을 칸이 하나뿐인 창에 쓴다 */
  initialFocusId?: string
  children: ReactNode
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleRef = useRef<HTMLHeadingElement>(null)
  const titleId = useId()
  // 처음 열릴 때만 옮기므로 그때의 값을 쓴다
  const initialFocus = useRef(initialFocusId)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    // 버튼이 아니라 제목(또는 적을 칸)에서 시작: Enter 를 잘못 눌러 바로 실행되지 않게
    const start = initialFocus.current ? document.getElementById(initialFocus.current) : null
    ;(start ?? titleRef.current)?.focus()
  }, [])

  return (
    <dialog
      ref={dialogRef}
      className={still ? 'sheet sheet--still' : 'sheet'}
      aria-labelledby={titleId}
      onClose={onClose}
      onClickCapture={(e) => {
        // 두 번 빨리 누른 것의 두 번째(detail 2 이상)는 창 안에서도 세지 않는다.
        // 여는 버튼을 두 번 누르면 두 번째가 막 올라온 창의 버튼이나 선택지에 닿는다. 기본 동작(선택지 바뀜)까지 막는다
        if (e.detail >= 2) {
          e.preventDefault()
          e.stopPropagation()
        }
      }}
      onClick={(e) => {
        // 창 바깥(어두운 막)을 누르면 닫기. 여는 버튼을 두 번 눌렀을 때의 두 번째(detail 2)는 세지 않는다
        if (e.target === e.currentTarget && e.detail < 2) e.currentTarget.close()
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
