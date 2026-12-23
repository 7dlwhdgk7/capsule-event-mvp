import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { FakeCamera } from '../components/FakeCamera'
import { BASIC_EVENT } from '../data/events'
import { SCENARIOS } from '../data/scenarios'
import { activeParticipation, lastFinished } from '../domain/progress'
import { teamBaseScore } from '../domain/tickets'
import { ROUTES, loginState } from '../routes'
import type { ResultState } from '../routes'
import { useAppState } from '../storage/appStateContext'

/** "확인 중" 표시를 보여 주는 시간(밀리초) — 약 1.5초 [확정 2026-12-17] */
export const CHECKING_MS = 1500
/** 메뉴나 확인 창이 열려 있으면 닫힐 때까지 이만큼씩 다시 본다(밀리초) */
export const DIALOG_WAIT_MS = 300

/** "제출하기"를 왜 누를 수 없는지 (없으면 빈 글자). 지금 화면에서 참인 말만 한다 */
function waitMessage(shot: boolean, picked: boolean): string {
  if (!shot && !picked) return '점수판을 촬영하고 결과를 고르면 누를 수 있어요.'
  if (!shot) return '점수판을 촬영하면 누를 수 있어요.'
  if (!picked) return '결과를 고르면 누를 수 있어요.'
  return ''
}

/** 촬영한 시각: "오후 2:32" */
const shotTime = (date: Date) => date.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })

// 경기 인증 (F-05 화면만 + 체험용 달성 상황 고르기, Task 14). 실제 카메라·사진·점수 입력은 없다.
// 사용자가 정한 것 [확정 2026-12-17]: 촬영 → 결과 고르기 → 확인 중 순서 / 보기에는 장수를 적지 않고 결과 화면에서 공개.
// 실제 인증 방식은 계속 보류 [확정 2026-12-14, Q-03] — 이 화면 모양은 체험판에만 쓴다.
export default function Play() {
  const { state } = useAppState()
  // 다른 탭을 따라 다른 참여로 바뀌면 처음부터 다시 그린다 (지난 참여에서 촬영·고른 것을 새 참여에 쓰지 않게).
  // 이 탭에서 제출해 결과를 받은 참여는 같은 이름표로 남아, "확인 중"이 끊기지 않는다
  const current = activeParticipation(state.participations) ?? lastFinished(state.participations)
  return <PlayView key={current?.id ?? 'none'} />
}

function PlayView() {
  const { state, finish } = useAppState()
  const event = BASIC_EVENT
  const navigate = useNavigate()
  const [shots, setShots] = useState(0)
  const [shotAt, setShotAt] = useState('')
  const [scenarioId, setScenarioId] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  // 이 화면에서 이미 제출했는지: 화면이 다시 그려지기 전에 온 두 번째 누름도 막는다 (저장 단계에서도 한 번 더 막음)
  const sent = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const checkingHeading = useRef<HTMLHeadingElement>(null)
  const noteId = useId()
  const hintId = useId()
  const waitId = useId()

  // 화면을 떠나면 "확인 중" 시계를 멈춘다 (결과는 제출한 순간 이미 저장됨 — 다시 열면 판정 결과 화면)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  // 제출하면 누른 버튼이 사라지므로 키보드·화면 읽기 위치를 "확인 중" 안내로 옮긴다
  useEffect(() => {
    if (!checking) return
    const here = document.activeElement
    if (here === null || here === document.body) checkingHeading.current?.focus()
  }, [checking])

  // 로그인 전이면 로그인을 거쳐 이 화면으로 돌아온다
  if (state.nickname === null) {
    return <Navigate to={ROUTES.login.path} replace state={loginState(ROUTES.play.path)} />
  }

  // 방금 제출했으면 잠깐 "확인 중" (체험판은 운영자 확인 대신 기다리기만 한다)
  if (checking) {
    return (
      <div className="page-stack">
        <div className="done-head">
          <span className="checking-mark" aria-hidden="true">
            <span className="spinner" />
          </span>
          <h1 ref={checkingHeading} className="page-title" tabIndex={-1}>
            확인 중이에요
          </h1>
          <p className="page-lead">체험판은 운영자 확인 대신 잠깐 기다려요.</p>
        </div>
      </div>
    )
  }

  const active = activeParticipation(state.participations)
  // 끝나지 않은 참여가 없으면: 결과를 이미 받았으면 판정 결과로(뒤로 가서 다시 고를 수 없음), 아니면 결제부터
  if (active === null) {
    return <Navigate to={lastFinished(state.participations) ? ROUTES.result.path : ROUTES.pay.path} replace />
  }
  // 결제만 했으면 참여 신청부터
  if (active.appliedAt === null) return <Navigate to={ROUTES.apply.path} replace />

  const shot = shots > 0
  const ready = shot && scenarioId !== null
  const wait = ready ? '' : waitMessage(shot, scenarioId !== null)
  const participationId = active.id

  const shoot = () => {
    setShotAt(shotTime(new Date()))
    setShots((n) => n + 1)
  }

  // 판정 결과로 간다. 그사이 메뉴(≡)나 확인 창을 열었으면 닫을 때까지 기다린다
  // (화면이 바뀌면 열어 둔 창이 저절로 닫혀, 누르려던 곳에 다른 화면이 들어서므로)
  const goToResult = () => {
    if (document.querySelector('dialog[open]')) {
      timer.current = window.setTimeout(goToResult, DIALOG_WAIT_MS)
      return
    }
    const next: ResultState = { fresh: true, participationId }
    void navigate(ROUTES.result.path, { replace: true, state: next })
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!shot || scenarioId === null || sent.current) return
    sent.current = true
    setChecking(true)
    finish(participationId, scenarioId)
    timer.current = window.setTimeout(goToResult, CHECKING_MS)
  }

  return (
    <form className="page-stack" onSubmit={submit} noValidate>
      <div>
        <h1 className="page-title">경기 인증</h1>
        <p className="page-lead">{event.games}게임을 모두 마쳤으면 점수판을 촬영하고 결과를 제출해 주세요.</p>
        <p className="play-context">
          {active.alleyName} · {active.headcount}명 · 팀 기준 점수 {teamBaseScore(event.basePerPerson, active.headcount)}점
        </p>
      </div>

      <h2 className="section-title">점수판 촬영</h2>
      <section className="card camera-card" aria-label="점수판 촬영">
        <FakeCamera rows={active.headcount} shots={shots} />
        <p id={noteId} className="card-note">
          {shot && `${shotAt}에 촬영했어요. `}체험판이라 실제 카메라는 켜지 않아요.
        </p>
        {/* 촬영한 뒤에도 같은 버튼이 "다시 촬영하기"로 남아, 키보드·화면 읽기 위치를 잃지 않는다 */}
        <button
          type="button"
          className={shot ? 'button button--line' : 'button button--ink'}
          aria-describedby={noteId}
          onClick={shoot}
        >
          {shot ? '다시 촬영하기' : '촬영하기'}
        </button>
        {/* 다시 촬영할 때마다 글이 달라야 화면 읽기 프로그램이 다시 알려 준다 */}
        <p className="sr-only" aria-live="polite">
          {shots === 1 && '점수판을 촬영했어요.'}
          {shots > 1 && `점수판을 다시 촬영했어요. ${shots}번째예요.`}
        </p>
      </section>

      <fieldset className="scenario-group" aria-describedby={hintId}>
        {/* 제목으로도 찾아갈 수 있게 묶음 이름 안에 제목을 둔다 (위의 "점수판 촬영"과 같은 단계) */}
        <legend className="scenario-legend">
          <h2 className="section-title">체험판: 이번 경기 결과를 골라 주세요</h2>
        </legend>
        <p id={hintId} className="field-hint">
          정식 서비스에서는 이 자리에 점수와 달성한 미션을 적어요.
        </p>
        <div className="scenario-options">
          {SCENARIOS.map((scenario) => (
            <label key={scenario.id} className="scenario-option">
              <input
                type="radio"
                className="scenario-input"
                name="scenario"
                value={scenario.id}
                checked={scenarioId === scenario.id}
                onChange={() => setScenarioId(scenario.id)}
              />
              {/* 사이 빈칸: 화면 읽기 프로그램이 이름·태그·설명을 붙여 읽지 않게 (화면에서는 간격이 따로 있음) */}
              <span className="scenario-text">
                <span className="scenario-name">{scenario.name}</span>{' '}
                <span className="scenario-tag">{scenario.games.length}게임 결과</span>{' '}
                <span className="scenario-desc">{scenario.description}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="action-bar submit-bar">
        <button
          type="submit"
          className="button button--accent"
          disabled={!ready}
          aria-describedby={wait ? waitId : undefined}
        >
          제출하기
        </button>
        {wait && (
          <p id={waitId} className="field-hint">
            {wait}
          </p>
        )}
      </div>
    </form>
  )
}
