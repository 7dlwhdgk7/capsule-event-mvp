import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { DoneMark } from '../components/DoneMark'
import { BASIC_EVENT } from '../data/events'
import { ALLEY_NAME_MAX, alleyNameMessage, checkAlleyName, headcountOptions, isHeadcount } from '../domain/application'
import type { AlleyNameCheck } from '../domain/application'
import { activeParticipation, lastFinished } from '../domain/progress'
import { teamBaseScore } from '../domain/tickets'
import { ROUTES, loginState } from '../routes'
import { useAppState } from '../storage/appStateContext'

/**
 * "신청하기"를 왜 누를 수 없는지 (없으면 빈 글자). 지금 화면에서 참인 말만 한다.
 * 이름이 너무 길면 고칠 방법은 칸 아래에 이미 보이므로 그쪽을 가리킨다.
 */
function waitMessage(check: AlleyNameCheck, headcount: number | null): string {
  const noName = !check.ok && check.problem === 'empty'
  if (noName && headcount === null) return '볼링장 이름을 적고 인원을 고르면 누를 수 있어요.'
  if (noName) return '볼링장 이름을 적으면 누를 수 있어요.'
  if (!check.ok && headcount === null) return '볼링장 이름 칸 아래 안내대로 고치고 인원을 고르면 누를 수 있어요.'
  if (!check.ok) return '볼링장 이름 칸 아래 안내대로 고치면 누를 수 있어요.'
  if (headcount === null) return '참가 인원을 고르면 누를 수 있어요.'
  return ''
}

// 이벤트 참여 신청 (F-04, Task 13). 볼링장 이름과 참가 인원을 적으면 "참여 중"이 된다 (기기에만 저장).
// 사용자가 정한 것 [확정 2026-12-17]: 인원은 숫자 버튼 1~6 / 완료 화면은 요약 + 할 일 한 줄 / 신청한 뒤에는 고치지 않음.
// 볼링장 이름은 꼭 적고 1~20자 [확정 2026-12-17].
export default function Apply() {
  const { state } = useAppState()
  // 다른 탭을 따라 다른 참여로 바뀌면 처음부터 다시 그린다 (지난 참여에 적은 것·누른 기록이 남지 않게)
  return <ApplyView key={activeParticipation(state.participations)?.id ?? 'none'} />
}

function ApplyView() {
  const { state, apply } = useAppState()
  const event = BASIC_EVENT
  const [name, setName] = useState('')
  const [headcount, setHeadcount] = useState<number | null>(null)
  // 이 화면에서 이미 신청했는지: 화면이 다시 그려지기 전에 온 두 번째 누름도 막는다 (저장 단계에서도 한 번 더 막음)
  const sent = useRef(false)
  const doneHeading = useRef<HTMLHeadingElement>(null)
  const nameId = useId()
  const hintId = useId()
  const waitId = useId()

  const active = activeParticipation(state.participations)
  const applied = active !== null && active.appliedAt !== null

  // 방금 신청했으면, 누른 버튼이 사라지므로 키보드·화면 읽기 위치를 완료 안내로 옮긴다 (다시 열었을 때는 옮기지 않음)
  useEffect(() => {
    if (!applied || !sent.current) return
    const here = document.activeElement
    if (here === null || here === document.body) doneHeading.current?.focus()
  }, [applied])

  // 결제를 마친 참여가 없고 지난 참여가 판정까지 끝났으면 홈으로 (판정 결과에서 뒤로 가면 이 화면 자리로 온다 —
  // 새 결제 화면보다 홈의 뽑기권 카드가 자연스러움). 로그아웃한 뒤 뒤로 와도 같다 (홈은 로그인 없이 볼 수 있음)
  if (active === null && lastFinished(state.participations)) return <Navigate to={ROUTES.home.path} replace />

  // 로그인 전이면 로그인을 거쳐 이 화면으로 돌아온다
  if (state.nickname === null) {
    return <Navigate to={ROUTES.login.path} replace state={loginState(ROUTES.apply.path)} />
  }

  // 결제 전이면 결제 화면으로
  if (active === null) return <Navigate to={ROUTES.pay.path} replace />

  // 신청을 마쳤으면(방금 신청했거나 다시 열었을 때) 신청 내용과 할 일
  if (active.appliedAt !== null) {
    return (
      <div className="page-stack">
        <div className="done-head">
          <DoneMark />
          <h1 ref={doneHeading} className="page-title" tabIndex={-1}>
            참여 신청을 마쳤어요
          </h1>
        </div>
        <section className="card" aria-label="신청 내용">
          <dl className="rule-list apply-summary">
            <dt>볼링장</dt>
            <dd>{active.alleyName}</dd>
            <dt>인원</dt>
            <dd>{active.headcount}명</dd>
            <dt>팀 기준 점수</dt>
            <dd>{teamBaseScore(event.basePerPerson, active.headcount)}점</dd>
          </dl>
        </section>
        <p className="done-lead">
          이제 볼링을 치러 가세요. {event.games}게임을 마치면 인증해요.
        </p>
        <Link to={ROUTES.play.path} className="button button--accent">
          게임 끝, 인증하기
        </Link>
      </div>
    )
  }

  const check = checkAlleyName(name)
  // 비어 있을 때는 알리지 않는다 (아래 버튼이 눌리지 않는 것과 그 까닭으로 충분). 너무 길면 바로 알린다
  const problem = !check.ok && check.problem === 'long' ? alleyNameMessage(check) : null
  const ready = check.ok && headcount !== null
  const wait = ready ? '' : waitMessage(check, headcount)
  const participationId = active.id

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!check.ok || headcount === null || !isHeadcount(event, headcount) || sent.current) return
    sent.current = true
    apply(participationId, check.alleyName, headcount)
  }

  return (
    <form className="page-stack" onSubmit={submit} noValidate>
      <div>
        <h1 className="page-title">{ROUTES.apply.title}</h1>
        <p className="page-lead">어느 볼링장에서 몇 명이 함께 치는지 알려 주세요.</p>
      </div>

      <section className="card apply-form" aria-label="신청 내용">
        <div className="field">
          <label className="field-label" htmlFor={nameId}>
            볼링장 이름
          </label>
          <input
            id={nameId}
            className="field-input"
            name="alleyName"
            type="text"
            autoComplete="off"
            enterKeyHint="done"
            value={name}
            aria-invalid={problem !== null}
            aria-describedby={hintId}
            onChange={(e) => setName(e.target.value)}
          />
          <p id={hintId} className={problem ? 'field-hint field-hint--error' : 'field-hint'} aria-live="polite">
            {problem ?? `원하는 볼링장 어디든 괜찮아요. ${ALLEY_NAME_MAX}자까지`}
          </p>
        </div>

        <fieldset className="count-group">
          <legend className="field-label">
            참가 인원 <span className="keep-together">(나 포함)</span>
          </legend>
          <div className="count-options">
            {headcountOptions(event).map((n) => (
              <label key={n} className="count-option">
                {/* 진짜 고르기 칸(라디오)은 투명하게 덮어 두고 옆의 네모가 모양을 맡는다: 화살표 키·화면 읽기는 그대로 */}
                <input
                  type="radio"
                  className="count-input"
                  name="headcount"
                  value={n}
                  checked={headcount === n}
                  onChange={() => setHeadcount(n)}
                />
                <span className="count-face">{n}명</span>
              </label>
            ))}
          </div>
          {/* 인원을 고르면 화면 읽기 프로그램도 팀 기준 점수를 읽어 준다.
              aria-atomic: 바뀐 숫자만("600 … 4") 읽지 않고 이름·단위까지 한 문장으로 */}
          <div className="target-box" aria-live="polite" aria-atomic="true">
            {headcount === null ? (
              <p className="target-empty">인원을 고르면 팀 기준 점수가 나와요.</p>
            ) : (
              <>
                <span className="target-label">팀 기준 점수</span>
                <strong className="target-value">{teamBaseScore(event.basePerPerson, headcount)}점</strong>
                <span className="target-note">
                  1인당 {event.basePerPerson}점 × {headcount}명 · 체험판 예시
                </span>
              </>
            )}
          </div>
          <p className="field-hint">게임마다 팀 합계가 팀 기준 점수 이상이면 달성이에요. 팀원도 각자 신청해요.</p>
        </fieldset>
      </section>

      <div className="action-bar submit-bar">
        <button
          type="submit"
          className="button button--accent"
          disabled={!ready}
          aria-describedby={wait ? waitId : undefined}
        >
          신청하기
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
