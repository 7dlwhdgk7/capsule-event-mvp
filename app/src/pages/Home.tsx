import { ComingSoonCard, EventCard } from '../components/EventCard'
import { ResumeCard } from '../components/ResumeCard'
import { EVENTS } from '../data/events'
import { todoSteps } from '../domain/progress'
import { useAppState } from '../storage/appStateContext'

// 홈 (F-01): 로그인 없이 이벤트를 고르고 남은 캡슐을 본다. 순서는 Design_guide 6장
export default function Home() {
  const { state } = useAppState()

  return (
    <div className="page-stack">
      <div>
        <h1 className="page-title">
          원하는 볼링장에서 <br />
          캡슐 이벤트를
        </h1>
        <p className="page-lead">기준 점수를 채우면 뽑기권, 미션까지 깨면 더 받아요.</p>
      </div>

      {/* 지금 할 일 하나만 진한 카드, 나머지는 흰 카드 */}
      {todoSteps(state).map((todo, i) => (
        <ResumeCard key={todo.step} resume={todo} quiet={i > 0} />
      ))}

      <h2 className="section-title">진행 중인 이벤트</h2>
      {EVENTS.map((event) =>
        event.status === 'open' ? (
          <EventCard key={event.id} event={event} box={state.box} />
        ) : (
          <ComingSoonCard key={event.id} event={event} />
        ),
      )}
    </div>
  )
}
