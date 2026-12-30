import { useLayoutEffect, useRef } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { PrizeTable } from '../components/PrizeTable'
import { joinClosedText } from '../components/joinClosed'
import { useIdle } from '../components/useIdle'
import { useNow } from '../components/useNow'
import { countAll, fullRemaining } from '../domain/capsule'
import type { EventStatus, Grade } from '../domain/types'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { useTellInUse } from '../storage/inUse'

const count = (n: number) => n.toLocaleString('ko-KR')

/** 아무도 누르거나 움직이지 않은 채 이만큼 지나면 다음 볼러를 위해 처음으로 돌아간다 [제안 2026-12-24] */
const REST_MS = 60_000

/** 넓은 화면에서 나란히 두는 표. 좁으면 위아래로 놓인다 */
const TABLES: readonly (readonly Grade[])[] = [
  [1, 2],
  [3, 4],
]

/** 진행 중이 아닐 때 맨 위에 두는 안내. 상품은 그대로 보여 주고 '도전하기'만 숨긴다 [확정 2026-12-17] */
const NOTICE: Record<Exclude<EventStatus, 'open' | 'preparing'>, { title: string; text: string }> = {
  paused: {
    title: '잠시 멈췄어요',
    text: '볼링을 마쳤거나 받을 상품이 있으면 직원에게 레인 번호를 말해 주세요. 남은 뽑기권은 다시 열리면 이어서 뽑고, 신청한 날 영업이 끝날 때까지만 쓸 수 있어요.',
  },
  'awaiting-round': {
    title: '1등이 모두 나왔어요',
    text: '캡슐통을 새로 채워 다음 회차를 준비하고 있어요. 볼링을 마쳤거나 받을 상품이 있으면 직원에게 레인 번호를 말해 주세요. 남은 뽑기권은 새 회차가 열리면 이어서 뽑고, 신청한 날 영업이 끝날 때까지만 쓸 수 있어요.',
  },
}

// 두 번째 화면 (B-05): 상품과 확률만 보여 준다 [확정 2026-12-24]. 규칙은 '도전하기'를 누르면 나온다 (components/EventRules).
// 진행 중에는 대기 화면(Welcome)을 눌러야 나오고, 진행 중이 아니면 첫 화면에 바로 나온다.
export default function CounterHome() {
  const { state } = useAppState()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const { box, status } = state
  const closed = joinClosedText(state, useNow())
  // 읽기만 하는 화면이라 앞 팀의 뽑기를 시작해도 잃는 것이 없다
  useTellInUse(null)

  // 앞사람이 아래까지 읽고 가면 다음 볼러는 중간부터 보게 된다.
  // 멈춰 있을 때도 첫 화면으로 간다: 다시 열리면 대기 화면이 저절로 나온다
  useIdle(REST_MS, () => {
    if (pathname !== ROUTES.home.path) void navigate(ROUTES.home.path, { replace: true })
    else window.scrollTo(0, 0)
  })

  // 읽던 중에 이벤트를 멈추거나 다시 시작하면 맨 위의 안내부터 보이게 올린다
  const lastStatus = useRef(status)
  useLayoutEffect(() => {
    if (lastStatus.current === status) return
    lastStatus.current = status
    window.scrollTo(0, 0)
  }, [status])

  if (status === 'preparing' || box === null) {
    return (
      <section className="page-stack counter-page">
        <div>
          <h1 className="page-title">이벤트를 준비하고 있어요</h1>
          <p className="page-lead">준비가 끝나면 이 화면에서 상품과 남은 수량을 볼 수 있어요.</p>
        </div>
      </section>
    )
  }

  const open = status === 'open'
  const notice = status === 'open' ? null : NOTICE[status]

  return (
    <div className={open ? 'counter-page page-with-bar' : 'counter-page'}>
      <div className="page-stack">
        {/* 제목보다 위, 화면 맨 위에 [확정 2026-12-17] */}
        {notice && (
          <section className="card counter-notice" aria-labelledby="counter-notice-title">
            <h2 id="counter-notice-title">{notice.title}</h2>
            {/* 새 도전까지 마감했으면 다시 열려도 도전할 수 없다. 기다리지 않게 먼저 알린다 */}
            <p>
              {closed && `${closed}. `}
              {notice.text}
            </p>
          </section>
        )}
        <div>
          <h1 className="page-title">{ROUTES.guide.title}</h1>
          <p className="prize-left">
            제{box.round}회차 남은 캡슐 <strong>{count(countAll(box.prizes, box.remaining))}</strong>/
            {count(countAll(box.prizes, fullRemaining(box.prizes)))}개
          </p>
          <p className="card-note">
            모든 캡슐에 상품이 있어요. 뽑기권 1장으로 1개를 뽑고, 확률은 지금 남은 수량으로 계산했어요.
          </p>
        </div>

        <div className="prize-tables">
          {TABLES.filter((grades) => box.prizes.some((p) => grades.includes(p.grade))).map((grades) => (
            // 아주 좁거나 크게 확대하면 표만 카드 안에서 옆으로 움직인다 (볼러 앱과 같음)
            <div key={grades[0]} className="card prize-card">
              <PrizeTable prizes={box.prizes} remaining={box.remaining} grades={grades} />
            </div>
          ))}
        </div>
      </div>

      {/* 진행 중일 때만 도전할 수 있다. 볼링을 마친 팀이 여기로 왔으면 첫 화면의 '성공 인증하기'로 돌아갈 수 있어야 한다 [제안 2026-12-30] */}
      {open && closed === null && (
        <div className="action-bar join-bar">
          <Link to={ROUTES.home.path} replace className="button button--line">
            처음으로
          </Link>
          <Link to={ROUTES.join.path} replace className="button button--accent action-next">
            도전하기
          </Link>
        </div>
      )}
      {/* 새 도전을 마감했으면 보기만 하고 돌아간다 [확정 2026-12-30] */}
      {open && closed !== null && (
        <div className="action-bar join-bar">
          <div className="join-status">
            <p className="action-total">
              <strong>{closed}</strong>
            </p>
          </div>
          <Link to={ROUTES.home.path} replace className="button button--accent action-next">
            처음으로
          </Link>
        </div>
      )}
    </div>
  )
}
