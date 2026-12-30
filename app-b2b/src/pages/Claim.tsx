import { useEffect, useId, useRef, useState } from 'react'
import type { Ref } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { BigName } from '../components/BigName'
import { EndPage } from '../components/EndPage'
import { EntrySummary } from '../components/EntrySummary'
import { JoinHead } from '../components/JoinHead'
import { cancelledText } from '../components/cancelledText'
import { mayFocus } from '../components/mayFocus'
import { isFirstPress } from '../components/press'
import { byLane, laneName, needsTime, signedUp, timeText } from '../components/teamName'
import { useIdle } from '../components/useIdle'
import { useNow } from '../components/useNow'
import { SETTLE_MS, useSettled } from '../components/useSettled'
import { replacedTeam } from '../domain/entry'
import type { Entry } from '../domain/types'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { useTellInUse } from '../storage/inUse'

/** 레인을 고르다 말고 이만큼 지나면 다음 팀을 위해 첫 화면으로 돌아간다 [제안] */
export const CLAIM_LEAVE_MS = 60_000
/** 인증을 요청해 두고 팀이 자리를 비우면 다른 팀이 쓰지 못한다. 이만큼 아무도 누르지 않으면 첫 화면으로 돌아간다 [제안] */
export const CLAIM_WAIT_MS = 5 * 60_000

type Step =
  | { at: 'lanes' }
  | { at: 'check'; no: number }
  /** before 는 이 팀을 접수하며 취소한 앞 팀. 그 팀이 늦게 와서 같은 레인을 누르고 기다리는 것일 수 있다 */
  | { at: 'waiting'; no: number; before?: number }

// 성공 인증 (B-06) [확정 2026-12-29]: 볼링을 마친 팀이 자기 레인을 골라 [확정 2026-12-30] 인증을 요청하고, 직원이 확인해 줄 때까지 이 화면에서 기다린다.
// 성공 여부는 여기서 누르지 않는다. 직원이 포스기로 확인해 운영자용 화면에서 누르고 '인증 확인'을 누르면,
// 이 화면은 저절로 뽑기로 이어진다 (Layout 이 뽑는 팀이 생기면 옮긴다).
export default function Claim() {
  const { state } = useAppState()
  const now = useNow()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>({ at: 'lanes' })
  const titleRef = useRef<HTMLHeadingElement>(null)
  const entry = step.at === 'lanes' ? undefined : state.entries.find((e) => e.no === step.no)
  const waiting = step.at === 'waiting'
  const bowling = entry?.status === 'bowling'
  const open = state.status === 'open'
  useTellInUse(waiting && bowling && open ? { at: 'claim', no: step.no } : null)

  const goHome = () => void navigate(ROUTES.home.path, { replace: true })
  useIdle(waiting ? CLAIM_WAIT_MS : CLAIM_LEAVE_MS, goHome)

  // 단계가 바뀌면 맨 위로 올리고, 화면 읽기·키보드 위치도 새 제목으로 옮긴다
  const shown = useRef(step)
  useEffect(() => {
    if (shown.current === step) return
    shown.current = step
    window.scrollTo(0, 0)
    if (mayFocus()) titleRef.current?.focus({ preventScroll: true })
  }, [step])

  // 까닭 없이 레인 고르기로 돌려보내면, 그 레인에 새로 온 팀을 자기 팀인 줄 알고 누른다
  if (entry?.status === 'cancelled') {
    return <EndPage entry={entry} end="취소됐어요" show={cancelledText(state, entry, now)} onLeave={goHome} />
  }
  // 늦게 온 앞 팀을 직원이 찾아 0장으로 끝냈다. 장수가 있으면 뽑기로 이어진다
  const beforeEnded = step.at === 'waiting' && state.entries.some((e) => e.no === step.before && e.status === 'done')
  // 이벤트가 멈췄거나, 직원이 0장으로 끝냈다. 0장인 까닭은 직원이 말로 알려 준다 [확정 2026-12-29]
  if (!open || (waiting && !bowling) || beforeEnded) return <Navigate to={ROUTES.home.path} replace />
  // 고르는 사이에 직원이 그 팀을 먼저 확인했다
  if (step.at === 'check' && !bowling) setStep({ at: 'lanes' })

  if (waiting && entry) return <Waiting titleRef={titleRef} entry={entry} onLeave={goHome} />

  const leave = (
    <button type="button" className="button button--quiet join-leave" onClick={(e) => isFirstPress(e) && goHome()}>
      처음으로
    </button>
  )

  if (step.at === 'check' && entry) {
    const before = replacedTeam(state, entry.no)
    return (
      <section className="join-page page-with-bar">
        <div className="page-stack">
          {/* 하루에도 여러 팀이 같은 레인을 쓴다. 남의 신청으로 인증하지 않게 언제 신청한 몇 명인지 함께 적는다 [제안] */}
          <JoinHead titleRef={titleRef} title={`${laneName(entry)}이 맞나요?`} side={leave}>
            {signedUp(entry, now)}이에요. 맞으면 인증을 요청해 주세요.
            <br />
            {/* 이 레인을 앞서 쓴 팀이 늦게 왔으면, 자기 팀인지 알 수 있게 그 시각도 적는다 */}
            {before && `${timeText(before.createdAt, now)}에 신청했거나 `}우리 팀이 아니면 직원에게 말해 주세요.
          </JoinHead>
          <EntrySummary entry={entry} />
        </div>
        <div className="action-bar join-bar">
          <button type="button" className="button button--line" onClick={(e) => isFirstPress(e) && setStep({ at: 'lanes' })}>
            레인 다시 고르기
          </button>
          <button
            type="button"
            className="button button--accent action-next"
            onClick={(e) => isFirstPress(e) && setStep({ at: 'waiting', no: entry.no, before: before?.no })}
          >
            인증 요청하기
          </button>
        </div>
      </section>
    )
  }

  const teams = state.entries.filter((e) => e.status === 'bowling').sort(byLane(now))
  return (
    <section className="page-stack join-page">
      <JoinHead titleRef={titleRef} title="몇 번 레인인가요?" side={leave}>
        {teams.length > 0 ? (
          <>
            볼링을 마친 레인을 눌러 주세요. 레인을 둘 이상 썼으면 가장 낮은 번호예요.
            <br />
            우리 레인이 없으면 직원에게 말해 주세요.
          </>
        ) : (
          '지금 볼링 중인 팀이 없어요. 직원에게 레인 번호를 말해 주세요.'
        )}
      </JoinHead>
      {teams.length > 0 && (
        <ul className="people-grid people-grid--lanes">
          {teams.map((e) => (
            <li key={e.no}>
              <button
                type="button"
                className="people-button"
                onClick={(event) => isFirstPress(event) && setStep({ at: 'check', no: e.no })}
              >
                {/* 2026-12-30 전에 접수한 팀은 레인이 없다 */}
                {e.lane === undefined ? (
                  <>
                    <strong>{e.players.length}</strong>명
                  </>
                ) : (
                  <>
                    <strong>{e.lane}</strong>번 레인
                  </>
                )}
                {(e.lane === undefined || needsTime(state, e, now) || replacedTeam(state, e.no)) && (
                  <span className="people-note"> {timeText(e.createdAt, now)} 신청</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** 직원이 확인해 줄 때까지 기다린다. 나가면 요청도 사라지므로, 계속 누르던 손이 닫지 않게 손을 멈춘 뒤부터 '처음으로'가 눌린다 */
function Waiting({ titleRef, entry, onLeave }: { titleRef: Ref<HTMLHeadingElement>; entry: Entry; onLeave: () => void }) {
  const { settled, waitAgain } = useSettled(SETTLE_MS)
  const showId = useId()
  return (
    <section className="join-page page-with-bar">
      <div className="page-stack">
        <div className="card join-number">
          <h1 ref={titleRef} tabIndex={-1} className="join-title" aria-describedby={showId}>
            <BigName entry={entry} /> <span className="join-end">직원이 확인하고 있어요</span>
          </h1>
          <p id={showId} className="join-show">
            확인이 끝나면 바로 뽑을 수 있어요.
          </p>
        </div>
      </div>
      <div className="action-bar join-bar join-bar--one">
        <button
          type="button"
          className="button button--line action-next"
          aria-disabled={!settled || undefined}
          onPointerDown={waitAgain}
          onClick={() => (settled ? onLeave() : waitAgain())}
        >
          처음으로
        </button>
      </div>
    </section>
  )
}
