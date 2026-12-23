import { useEffect, useId, useRef } from 'react'
import { Link } from 'react-router-dom'
import { gradeLabel } from '../data/prizes'
import { GRADES } from '../domain/capsule'
import type { DrawRecord } from '../domain/types'
import { bringIntoView } from '../effects/bringIntoView'
import { ROUTES } from '../routes'

/**
 * 뽑기권을 다 쓴 뒤의 마무리 (F-11, Task 19) [확정 2026-12-22]: 이번에 받은 뽑기권으로 뽑은 상품을 등급별로 모아 보여 준다.
 * "다시 참여하기"는 뽑기 화면의 다른 참여 버튼처럼 이벤트 상세로 간다 [확정 2026-12-21].
 */
export function DrawSummary({
  draws,
  locked,
  takeFocus,
  justSaid,
}: {
  draws: readonly DrawRecord[]
  /** 막 나타난 동안: 뽑기 버튼을 계속 누르던 손이 이 버튼들을 눌러 결과를 두고 나가지 않게 막는다 */
  locked: boolean
  /** 사라진 뽑기 버튼에 있던 키보드 위치를 이어받을지 */
  takeFocus: boolean
  /** 막 알린 글(마지막 상품, 새 회차)이 있는 곳의 id. 키보드 위치가 옮겨 오며 그 알림이 끊겨도 함께 다시 읽게 한다 */
  justSaid: string
}) {
  const titleId = useId()
  const leadId = useId()
  const gradesId = useId()
  const section = useRef<HTMLElement>(null)
  useEffect(() => bringIntoView(section.current), [])
  useEffect(() => {
    // 그사이 다른 곳으로 옮겨 갔으면 그대로 둔다
    const moved = document.activeElement !== null && document.activeElement !== document.body
    if (!locked && takeFocus && !moved) section.current?.focus({ preventScroll: true })
  }, [locked, takeFocus])

  return (
    <section
      ref={section}
      className="draw-summary"
      aria-labelledby={titleId}
      aria-describedby={`${justSaid} ${leadId} ${gradesId}`}
      tabIndex={-1}
      inert={locked}
    >
      <div className="summary-card">
        <h2 id={titleId} className="summary-title">
          모두 뽑았어요!
        </h2>
        <p id={leadId} className="summary-lead">이번에 뽑은 캡슐 {draws.length}개</p>
        <ul id={gradesId} className="summary-grades">
          {GRADES.map((grade) => {
            const count = draws.filter((d) => d.grade === grade).length
            return (
              <li key={grade} data-none={count === 0}>
                <span className={`grade-badge grade-badge--${grade}`}>{gradeLabel(grade)}</span>{' '}
                <span className="summary-count">{count}개</span>
              </li>
            )
          })}
        </ul>
      </div>
      <Link to={ROUTES.my.path} className="button button--accent">
        내 상품함 보기
      </Link>
      <Link to={ROUTES.eventDetail.path} className="button button--line">
        다시 참여하기
      </Link>
    </section>
  )
}
