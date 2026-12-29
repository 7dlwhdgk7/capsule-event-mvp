import { useEffect, useId, useRef, useState } from 'react'
import type { Ref } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { EndPage } from '../components/EndPage'
import { EntrySummary } from '../components/EntrySummary'
import { JoinHead } from '../components/JoinHead'
import { mayFocus } from '../components/mayFocus'
import { isFirstPress } from '../components/press'
import { useIdle } from '../components/useIdle'
import { SETTLE_MS, useSettled } from '../components/useSettled'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { useTellInUse } from '../storage/inUse'

/** 번호를 고르다 말고 이만큼 지나면 다음 팀을 위해 첫 화면으로 돌아간다 [제안] */
export const CLAIM_LEAVE_MS = 60_000
/** 인증을 요청해 두고 팀이 자리를 비우면 다른 팀이 쓰지 못한다. 이만큼 아무도 누르지 않으면 첫 화면으로 돌아간다 [제안] */
export const CLAIM_WAIT_MS = 5 * 60_000

type Step = { at: 'numbers' } | { at: 'check'; no: number } | { at: 'waiting'; no: number }

// 성공 인증 (B-06) [확정 2026-12-29]: 볼링을 마친 팀이 자기 번호를 골라 인증을 요청하고, 직원이 확인해 줄 때까지 이 화면에서 기다린다.
// 성공 여부는 여기서 누르지 않는다. 직원이 포스기로 확인해 운영자용 화면에서 누르고 '인증 확인'을 누르면,
// 이 화면은 저절로 뽑기로 이어진다 (Layout 이 뽑는 팀이 생기면 옮긴다).
export default function Claim() {
  const { state } = useAppState()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>({ at: 'numbers' })
  const titleRef = useRef<HTMLHeadingElement>(null)
  const entry = step.at === 'numbers' ? undefined : state.entries.find((e) => e.no === step.no)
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

  if (waiting && entry?.status === 'cancelled') {
    return <EndPage no={entry.no} end="취소됐어요" show="다시 도전하려면 번호를 새로 받아 주세요." onLeave={goHome} />
  }
  // 이벤트가 멈췄거나, 직원이 0장으로 끝냈다. 0장인 까닭은 직원이 말로 알려 준다 [확정 2026-12-29]
  if (!open || (waiting && !bowling)) return <Navigate to={ROUTES.home.path} replace />
  // 고르는 사이에 직원이 그 번호를 먼저 확인하거나 취소했다
  if (step.at === 'check' && !bowling) setStep({ at: 'numbers' })

  if (step.at === 'waiting') return <Waiting titleRef={titleRef} no={step.no} onLeave={goHome} />

  const leave = (
    <button type="button" className="button button--quiet join-leave" onClick={(e) => isFirstPress(e) && goHome()}>
      처음으로
    </button>
  )

  if (step.at === 'check' && entry) {
    return (
      <section className="join-page page-with-bar">
        <div className="page-stack">
          <JoinHead titleRef={titleRef} title={`${entry.no}번이 맞나요?`} side={leave}>
            아래 내용이 맞으면 인증을 요청해 주세요.
          </JoinHead>
          <EntrySummary entry={entry} />
        </div>
        <div className="action-bar join-bar">
          <button type="button" className="button button--line" onClick={(e) => isFirstPress(e) && setStep({ at: 'numbers' })}>
            번호 다시 고르기
          </button>
          <button
            type="button"
            className="button button--accent action-next"
            onClick={(e) => isFirstPress(e) && setStep({ at: 'waiting', no: entry.no })}
          >
            인증 요청하기
          </button>
        </div>
      </section>
    )
  }

  const teams = state.entries.filter((e) => e.status === 'bowling')
  return (
    <section className="page-stack join-page">
      <JoinHead titleRef={titleRef} title="몇 번인가요?" side={leave}>
        {teams.length > 0 ? (
          <>
            볼링을 마친 팀의 번호를 눌러 주세요.
            <br />
            번호가 없으면 직원에게 말해 주세요.
          </>
        ) : (
          '지금 볼링 중인 번호가 없어요. 직원에게 번호를 말해 주세요.'
        )}
      </JoinHead>
      {teams.length > 0 && (
        <ul className="people-grid">
          {teams.map(({ no }) => (
            <li key={no}>
              <button type="button" className="people-button" onClick={(e) => isFirstPress(e) && setStep({ at: 'check', no })}>
                <strong>{no}</strong>번
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** 직원이 확인해 줄 때까지 기다린다. 나가면 요청도 사라지므로, 계속 누르던 손이 닫지 않게 손을 멈춘 뒤부터 '처음으로'가 눌린다 */
function Waiting({ titleRef, no, onLeave }: { titleRef: Ref<HTMLHeadingElement>; no: number; onLeave: () => void }) {
  const { settled, waitAgain } = useSettled(SETTLE_MS)
  const showId = useId()
  return (
    <section className="join-page page-with-bar">
      <div className="page-stack">
        <div className="card join-number">
          <h1 ref={titleRef} tabIndex={-1} className="join-title" aria-describedby={showId}>
            <strong>
              <span className="join-no">{no}</span>번
            </strong>{' '}
            <span className="join-end">직원이 확인하고 있어요</span>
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
