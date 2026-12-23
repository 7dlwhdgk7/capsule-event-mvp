import { useEffect, useRef } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { isSecondPress } from './secondPress'
import { Sheet } from './Sheet'

/**
 * 되돌릴 수 없는 일을 하기 전에 한 번 더 묻는 창.
 * 여는 버튼을 빠르게 두 번 눌러도 실행되지 않게: 맨 아래에 "닫기"를 두고, 창은 움직임 없이 바로 보여 주고
 * (올라오는 동안 실행 버튼이 손가락 밑을 지나갔다), 실행 버튼은 창이 열린 직후부터 쉬지 않고 이어진 누름을 세지 않는다.
 */
export function ConfirmSheet({
  title,
  action,
  onConfirm,
  onClose,
  children,
}: {
  title: string
  /** 실행 버튼의 글자 */
  action: string
  /** 실행 버튼을 눌렀을 때. 창은 저절로 닫히지 않는다 */
  onConfirm: (dialog: HTMLDialogElement | null) => void
  onClose: () => void
  children: ReactNode
}) {
  /** 창이 열린 시각. 이어서 누르는 동안은 마지막으로 누른 시각 */
  const openedAt = useRef(0)
  /** 지금 누름이 여는 버튼에서부터 쉬지 않고 이어진 것인지 */
  const carriedOver = useRef(false)
  useEffect(() => {
    openedAt.current = performance.now()
  }, [])

  // 사이에 글이나 버튼 틈에 닿았어도 이어진 누름으로 본다
  const follow = (e: MouseEvent) => {
    carriedOver.current = isSecondPress(e, openedAt.current)
    if (carriedOver.current) openedAt.current = e.timeStamp
  }

  return (
    <Sheet title={title} onClose={onClose} onPress={follow} still>
      {children}
      <div className="button-stack">
        <button
          type="button"
          className="button button--ink"
          onClick={(e) => {
            if (!carriedOver.current) onConfirm(e.currentTarget.closest('dialog'))
          }}
        >
          {action}
        </button>
        {/* 창을 먼저 닫아야 연 버튼으로 위치가 돌아간다 (열려 있는 동안 뒤 화면은 잠겨 있다) */}
        <button type="button" className="button button--line" onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
          닫기
        </button>
      </div>
    </Sheet>
  )
}
