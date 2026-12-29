import { useNavigate } from 'react-router-dom'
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
// 달성 점수는 1등이 나올 때마다 저절로 오른다 [확정 2026-12-24].
// 준비 중, 멈춤, 새 회차 준비 중에는 누르지 않아도 안내가 보이게 상품과 확률을 그대로 보여 준다 [제안].
export default function Welcome() {
  const { state } = useAppState()
  const now = useNow()
  useTellInUse(null)
  if (state.status !== 'open' || state.box === null) return <CounterHome />
  return <WelcomeScreen setup={state.setup} box={state.box} raised={raisedScore(state, now)} />
}

function WelcomeScreen({ setup, box, raised }: { setup: EventSetup; box: CapsuleBox; raised: number }) {
  const navigate = useNavigate()
  const first = box.prizes.filter((p) => p.grade === 1 && box.remaining[p.id] > 0)
  const more = first.length - NAMES
  const { rise } = setup.scoreRules
  const start = () => void navigate(ROUTES.guide.path, { replace: true })

  return (
    <div className="welcome">
      <div className="welcome-head">
        <h1 className="welcome-title">{setup.name.trim() || '캡슐 이벤트'}</h1>
        <p className="welcome-score">
          달성 점수: <span>1인 기준 <strong>{count(setup.basePerPerson + raised)}점</strong></span>
        </p>
        {rise > 0 && <p className="welcome-rise">1등 상품이 나올 때마다 1인당 {count(rise)}점씩 올라요.</p>}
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
      {/* 누르는 자리는 위쪽 막대를 뺀 화면 전체 (index.css .welcome-start::after).
          오래 누르면 태블릿은 '누름'을 알려 주지 않고, 윈도우 터치 PC는 메뉴를 띄운다. 어느 쪽이든 누른 것으로 친다 */}
      <button
        type="button"
        className="button button--accent welcome-start"
        onClick={start}
        onContextMenu={(e) => {
          e.preventDefault()
          start()
        }}
      >
        화면을 누르면 시작해요
      </button>
    </div>
  )
}
