import { Link } from 'react-router-dom'
import { FULL_BOX, GRADE_NAMES, PRIZES } from '../data/prizes'
import { GRADES, countAll, countByGrade } from '../domain/capsule'
import type { CapsuleBox, ComingSoonEvent, OpenEvent } from '../domain/types'
import { ROUTES } from '../routes'

/** 참여할 수 있는 이벤트: 남은 캡슐·회차·등급별 남은 수량. 카드 어디를 눌러도 상세로 간다 */
export function EventCard({ event, box }: { event: OpenEvent; box: CapsuleBox }) {
  const left = countAll(PRIZES, box.remaining)
  const total = countAll(PRIZES, FULL_BOX)
  const leftByGrade = countByGrade(PRIZES, box.remaining)
  const totalByGrade = countByGrade(PRIZES, FULL_BOX)

  return (
    <article className="card event-card">
      <div className="event-card-top">
        <span className="badge">참여 가능</span>
        <span>제{box.round}회차</span>
      </div>
      <div>
        <h3 className="event-card-name">{event.name}</h3>
        <p className="event-card-summary">{event.summary}</p>
      </div>
      <div>
        <p className="capsule-count">
          남은 캡슐{' '}
          <strong>
            {left}/{total}
          </strong>
        </p>
        {/* 막대는 위 숫자를 그림으로 한 번 더 보여 주는 것이라 화면 읽기에서는 뺀다 */}
        <div className="capsule-bar" aria-hidden="true">
          <div style={{ width: `${(left / total) * 100}%` }} />
        </div>
      </div>
      {/* 좁은 화면에서도 한 줄에 들어가게 화면에는 등급 글자만 쓴다 (예: S 20/20).
          화면 읽기 프로그램은 목록 이름을 건너뛸 때가 많아, 보이지 않는 "등급"을 붙여 "S등급 20/20"으로 읽게 한다 */}
      <ul className="grade-tags" aria-label="등급별 남은 수량">
        {GRADES.map((grade) => (
          <li key={grade} className={`grade-tag grade-tag--${grade}`}>
            {GRADE_NAMES[grade]}
            <span className="sr-only">등급</span> {leftByGrade[grade]}/{totalByGrade[grade]}
          </li>
        ))}
      </ul>
      <Link to={ROUTES.eventDetail.path} className="button button--ink event-card-link" aria-label={`${event.name} 자세히 보기`}>
        자세히 보기
      </Link>
    </article>
  )
}

/** 오픈 예정 이벤트: 안내만 하고 누를 수 없다 [확정] */
export function ComingSoonCard({ event }: { event: ComingSoonEvent }) {
  return (
    <article className="coming-card">
      <div>
        <h3 className="coming-card-name">{event.name}</h3>
        <p className="coming-card-summary">{event.summary}</p>
      </div>
      <span className="badge badge--line">오픈 예정</span>
    </article>
  )
}
