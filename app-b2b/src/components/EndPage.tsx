import { useEffect, useEffectEvent, useId, useRef } from 'react'
import type { ReactNode } from 'react'
import type { Entry } from '../domain/types'
import { BigName } from './BigName'
import { mayFocus } from './mayFocus'
import { isFirstPress } from './press'

/** 알리고 나서 첫 화면으로 돌아가기까지 [확정 2026-12-29] */
export const END_MS = 5000

/** 운영자용 화면에서 이 팀의 일을 마쳤을 때(접수, 취소, 상품 지급). 잠깐 크게 알리고 다음 팀을 위해 첫 화면으로 돌아간다 */
export function EndPage({
  entry,
  end,
  show,
  onLeave,
  children,
}: {
  entry: Entry
  /** 무슨 일이 있었는지: "접수됐어요" */
  end: string
  /** 그 아래 한 줄: 다음에 할 일 */
  show: string
  onLeave: () => void
  /** 이름 카드 아래에 더 보여 줄 것 */
  children?: ReactNode
}) {
  const titleRef = useRef<HTMLHeadingElement>(null)
  const showId = useId()
  const leave = useEffectEvent(onLeave)
  useEffect(() => {
    // 앞 화면의 버튼이 사라졌으므로 키보드와 화면 읽기 위치를 새 제목으로 옮긴다
    if (mayFocus()) titleRef.current?.focus({ preventScroll: true })
    window.scrollTo(0, 0)
    const timer = window.setTimeout(leave, END_MS)
    return () => window.clearTimeout(timer)
  }, [])
  return (
    <section className="join-page page-with-bar">
      <div className="page-stack">
        <div className="card join-number">
          {/* 저절로 닫히기 전에 다음에 할 일까지 이어서 읽어 준다 */}
          <h1 ref={titleRef} tabIndex={-1} className="join-title" aria-describedby={showId}>
            <BigName entry={entry} /> <span className="join-end">{end}</span>
          </h1>
          <p id={showId} className="join-show">
            {show}
          </p>
        </div>
        {children}
      </div>
      <div className="action-bar join-bar join-bar--one">
        <button type="button" className="button button--accent action-next" onClick={(e) => isFirstPress(e) && onLeave()}>
          처음으로
        </button>
      </div>
    </section>
  )
}
