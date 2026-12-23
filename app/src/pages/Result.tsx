import { Fragment, useEffect, useId, useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { TicketStack } from '../components/TicketStack'
import { BASIC_EVENT } from '../data/events'
import { SCENARIOS } from '../data/scenarios'
import { activeParticipation, lastFinished } from '../domain/progress'
import { explainTickets, stackStepMs } from '../domain/result'
import type { Participation } from '../domain/types'
import { prefersReducedMotion } from '../effects/reducedMotion'
import { ROUTES, isFreshResult, loginState } from '../routes'
import { useAppState } from '../storage/appStateContext'

/** 이 결과의 연출을 이미 보여 줬는지 적어 두는 자리 — 이 탭 안에서만 (새로고침·뒤로 가기로 다시 열면 연출 없이) */
const seenKey = (p: Participation) => `bowling-capsule-mvp:result-seen:${p.id}:${p.resultAt}`

function wasSeen(p: Participation): boolean {
  try {
    return sessionStorage.getItem(seenKey(p)) !== null
  } catch {
    return false
  }
}

function markSeen(p: Participation) {
  try {
    sessionStorage.setItem(seenKey(p), '1')
  } catch {
    // 적어 둘 수 없는 브라우저면 다시 열 때 연출이 한 번 더 나올 뿐이다
  }
}

// 판정 결과 · 뽑기권 획득 (F-10, Task 14). 경기 인증에서 고른 달성 상황을 판정 규칙으로 계산한 결과를 보여 준다.
// 사용자가 정한 것 [확정 2026-12-17]: 장수는 이 화면에서 처음 공개 / 표가 한 장씩 쌓이는 연출 /
// 미달이면 "다시 참여하기"(결제 화면으로 — 지금까지의 기록은 그대로).
export default function Result() {
  const { state } = useAppState()
  // 다른 탭을 따라 다른 결과로 바뀌면 처음부터 다시 그린다 (지난 결과의 장수·연출이 남지 않게)
  const finished = activeParticipation(state.participations) === null ? lastFinished(state.participations) : null
  return <ResultView key={finished ? `${finished.id}:${finished.resultAt}` : 'none'} />
}

function ResultView() {
  const { state } = useAppState()
  const event = BASIC_EVENT
  const location = useLocation()
  const calcId = useId()

  const active = activeParticipation(state.participations)
  const finished = active === null ? lastFinished(state.participations) : null
  const total = finished?.ticketsAwarded ?? 0
  // 막 제출하고 넘어왔고 이 결과의 연출을 아직 안 봤을 때만 표가 쌓인다. 처음 그릴 때 한 번 정한다
  const [live] = useState(
    () =>
      state.nickname !== null &&
      finished !== null &&
      isFreshResult(location.state, finished.id) &&
      total > 0 &&
      !wasSeen(finished) &&
      !prefersReducedMotion(),
  )
  const [shown, setShown] = useState(() => (live ? 1 : total))

  // 연출을 시작했으면 적어 둔다 (새로고침하면 다 쌓인 모습으로)
  useEffect(() => {
    if (live && finished) markSeen(finished)
  }, [live, finished])

  // 표가 한 장씩 쌓인다
  useEffect(() => {
    if (shown >= total) return
    const timer = window.setTimeout(() => setShown((n) => n + 1), stackStepMs(total))
    return () => window.clearTimeout(timer)
  }, [shown, total])

  // 로그인 전이면 로그인을 거쳐 이 화면으로 돌아온다
  if (state.nickname === null) {
    return <Navigate to={ROUTES.login.path} replace state={loginState(ROUTES.result.path)} />
  }
  // 아직 끝나지 않은 참여가 있으면 그 참여의 다음 단계로 (지난 결과 대신)
  if (active !== null) {
    return <Navigate to={active.appliedAt === null ? ROUTES.apply.path : ROUTES.play.path} replace />
  }
  // 결과를 받은 참여가 없으면 결제부터
  if (finished === null) return <Navigate to={ROUTES.pay.path} replace />

  const scenario = SCENARIOS.find((s) => s.id === finished.scenarioId)
  const explanation = scenario ? explainTickets(scenario.games, event.missionTicketCapPerGame) : null
  const achieved = total > 0
  const retry = (
    <Link to={ROUTES.pay.path} className="button button--accent">
      다시 참여하기
    </Link>
  )

  return (
    <div className="page-stack">
      <div className="result-head">
        <TicketStack shown={achieved ? shown : 0} total={total} live={live} />
        {/* 경기 인증에서 넘어오면 공통 틀이 키보드·화면 읽기 위치를 본문 처음으로 옮긴다 (다른 화면과 같음) */}
        <h1 className="page-title">
          {achieved ? (
            <>
              {/* 숫자가 올라가는 동안 화면 읽기 프로그램이 중간 숫자를 읽지 않게, 다 받은 장수를 따로 둔다 */}
              <span aria-hidden="true">
                뽑기권 <span className="result-count">{shown}</span>장을 받았어요
              </span>
              <span className="sr-only">뽑기권 {total}장을 받았어요</span>
            </>
          ) : (
            '아쉽게 미달이에요'
          )}
        </h1>
        <p className="page-lead">
          {achieved ? scenario?.name : '이번 참여로 받은 뽑기권은 0장이에요.'}
        </p>
      </div>

      <section className="card" aria-labelledby={calcId}>
        <h2 id={calcId} className="section-title result-calc-title">
          이렇게 계산했어요
        </h2>
        {explanation && (
          <dl className="rule-list result-calc">
            {explanation.lines.map((line) => (
              <Fragment key={line.label}>
                <dt>{line.label}</dt>
                <dd>{line.formula}</dd>
              </Fragment>
            ))}
            {explanation.lines.length > 1 && (
              <>
                <dt>합계</dt>
                <dd>{explanation.total}장</dd>
              </>
            )}
          </dl>
        )}
        {explanation?.capNote && <p className="card-note">{explanation.capNote}</p>}
        <div className="price-row">
          <span className="price-label">지금 가진 뽑기권</span>
          <strong className="price-value result-own">{state.tickets}장</strong>
        </div>
      </section>

      {!achieved ? (
        <div className="button-stack">
          {retry}
          <Link to={ROUTES.home.path} className="button button--line">
            홈으로
          </Link>
        </div>
      ) : state.tickets > 0 ? (
        <Link to={ROUTES.draw.path} className="button button--accent">
          캡슐 뽑으러 가기
        </Link>
      ) : (
        // 받은 뽑기권을 이미 다 썼으면 새로 참여한다
        retry
      )}
    </div>
  )
}
