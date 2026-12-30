import { Link, useNavigate } from 'react-router-dom'
import { joinClosedText } from '../components/joinClosed'
import { isFirstPress } from '../components/press'
import { useNow } from '../components/useNow'
import { countAll, fullRemaining } from '../domain/capsule'
import { raisedScore } from '../domain/score'
import type { CapsuleBox, EventSetup } from '../domain/types'
import { WelcomeMachine } from '../effects/WelcomeMachine'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { useTellInUse } from '../storage/inUse'
import CounterHome from './CounterHome'

const count = (n: number) => n.toLocaleString('ko-KR')

/** 이름을 적는 1등 상품 수. 더 있으면 '외 N종'으로 줄인다 [제안] */
const NAMES = 3

// 카운터 첫 화면 (B-05). 진행 중이면 키오스크처럼 달성 점수, 캡슐 기계, 1등 상품만 크게 보여 주고, 어디를 눌러도 상품과 확률로 간다 [확정 2026-12-24].
// 볼링 중인 팀이 있으면 '성공 인증하기'가 '도전하기' 옆에 나온다 [확정 2026-12-29]. 그 버튼만 성공 인증으로 간다.
// 새 도전을 마감하면 '도전하기'가 없어지고, 이미 신청한 팀의 '성공 인증하기'만 남는다 [확정 2026-12-30].
// 달성 점수는 1등이 나올 때마다 저절로 오른다 [확정 2026-12-24].
// 준비 중, 멈춤, 새 회차 준비 중에는 누르지 않아도 안내가 보이게 상품과 확률을 그대로 보여 준다 [제안].
export default function Welcome() {
  const { state } = useAppState()
  const now = useNow()
  useTellInUse(null)
  if (state.status !== 'open' || state.box === null) return <CounterHome />
  return (
    <WelcomeScreen
      setup={state.setup}
      box={state.box}
      raised={raisedScore(state, now)}
      canClaim={state.entries.some((e) => e.status === 'bowling')}
      closed={joinClosedText(state, now)}
    />
  )
}

function WelcomeScreen({
  setup,
  box,
  raised,
  canClaim,
  closed,
}: {
  setup: EventSetup
  box: CapsuleBox
  raised: number
  /** 볼링 중인 팀이 있어 인증을 요청할 수 있는지 */
  canClaim: boolean
  /** 새 도전을 받지 않는다는 말. 받고 있으면 null */
  closed: string | null
}) {
  const navigate = useNavigate()
  const first = box.prizes.filter((p) => p.grade === 1 && box.remaining[p.id] > 0)
  const more = first.length - NAMES
  const { rise } = setup.scoreRules
  const go = (path: string) => void navigate(path, { replace: true })

  return (
    <div className="welcome">
      <div className="welcome-head">
        <h1 className="welcome-title">{setup.name.trim() || '캡슐 이벤트'}</h1>
        {/* 새 도전을 받지 않으면 지금 점수로 치는 팀이 없다. 이미 신청한 팀의 점수는 신청할 때 정해졌다 [제안] */}
        {!closed && (
          <>
            <p className="welcome-score">
              달성 점수: <span>1인 기준 <strong>{count(setup.basePerPerson + raised)}점</strong></span>
            </p>
            {rise > 0 && <p className="welcome-rise">1등 상품이 나올 때마다 1인당 {count(rise)}점씩 올라요.</p>}
          </>
        )}
      </div>
      <WelcomeMachine left={countAll(box.prizes, box.remaining)} total={countAll(box.prizes, fullRemaining(box.prizes))} />
      <section className="welcome-prizes" aria-labelledby="welcome-prizes-title">
        <h2 id="welcome-prizes-title">
          <span className="grade-badge grade-badge--1">1등</span> 상품이{' '}
          <strong>{count(countAll(first, box.remaining))}개</strong> 남았어요
        </h2>
        {/* 1등을 모두 더한 수만 보이면 비싼 상품이 그만큼 남은 줄 안다. 상품마다 남은 수를 적는다 */}
        <ul>
          {first.slice(0, NAMES).map((p) => (
            <li key={p.id}>
              {p.name.trim() || '이름 없는 상품'} <span>{count(box.remaining[p.id])}개</span>
            </li>
          ))}
          {more > 0 && <li>외 {more}종</li>}
        </ul>
      </section>
      <div className={closed ? 'welcome-actions welcome-actions--closed' : 'welcome-actions'}>
        {closed && (
          <>
            <p className="welcome-closed">
              <strong>{closed}</strong>
            </p>
            {canClaim && <p>볼링을 마친 팀은 영업이 끝나기 전에 인증해 주세요.</p>}
          </>
        )}
        {canClaim && (
          <Link
            to={ROUTES.claim.path}
            replace
            className="button button--line welcome-claim"
            onClick={(e) => !isFirstPress(e) && e.preventDefault()}
            onContextMenu={(e) => {
              e.preventDefault()
              go(ROUTES.claim.path)
            }}
          >
            성공 인증하기
          </Link>
        )}
        {/* 누르는 자리는 위쪽 막대와 '성공 인증하기'를 뺀 화면 전체 (index.css .welcome-start::after).
            두 버튼 모두 오래 누르면 태블릿은 '누름'을 알려 주지 않거나 메뉴를 띄우고, 윈도우 터치 PC는 메뉴를 띄운다. 어느 쪽이든 누른 것으로 친다 */}
        {!closed && (
          <button
            type="button"
            className="button button--accent welcome-start"
            onClick={() => go(ROUTES.guide.path)}
            onContextMenu={(e) => {
              e.preventDefault()
              go(ROUTES.guide.path)
            }}
          >
            도전하기
          </button>
        )}
        {/* 도전하지 않아도 화면을 누르면 상품과 확률은 볼 수 있다. 눌러도 아무 일이 없으면 멈춘 화면으로 안다 [제안] */}
        {closed && (
          <Link
            to={ROUTES.guide.path}
            replace
            className="welcome-cover"
            aria-label={`${ROUTES.guide.title} 보기`}
            onContextMenu={(e) => {
              e.preventDefault()
              go(ROUTES.guide.path)
            }}
          />
        )}
      </div>
    </div>
  )
}
