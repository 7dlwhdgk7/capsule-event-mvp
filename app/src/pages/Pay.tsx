import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { DoneMark } from '../components/DoneMark'
import { BASIC_EVENT } from '../data/events'
import { activeParticipation } from '../domain/progress'
import { ROUTES, loginState } from '../routes'
import { useAppState } from '../storage/appStateContext'

/** "결제 중" 표시를 보여 주는 시간(밀리초) [제안 2026-12-17] */
export const PAYING_MS = 1000

/** 체험판에서 실제로 내는 금액: 정가에 줄을 긋고 0원 [확정 2026-12-17, Q-19] */
const TRIAL_PRICE = 0

/** 1,000원처럼 세 자리마다 쉼표를 찍고 '원'을 붙인다 */
const won = (amount: number) => `${amount.toLocaleString('ko-KR')}원`

/**
 * 방문 기록의 이 자리에서 결제했거나 결제 완료를 보여 준 참여를 적어 두는 곳 — 이 탭 안에서만 (새로고침해도 남음).
 * 주소창에서 바로 연 자리는 모두 'default'라는 같은 이름표라 겹칠 수 있지만, 그때도 판정까지 끝난 참여의 자리면 홈으로 갈 뿐이다
 */
const entryKey = (locationKey: string) => `bowling-capsule-mvp:pay-entry:${locationKey}`

function rememberEntry(locationKey: string, participationId: string) {
  try {
    sessionStorage.setItem(entryKey(locationKey), participationId)
  } catch {
    // 적어 둘 수 없는 브라우저면 뒤로 가기로 이 자리에 올 때 결제 화면이 보일 뿐이다
  }
}

function entryParticipation(locationKey: string): string | null {
  try {
    return sessionStorage.getItem(entryKey(locationKey))
  } catch {
    return null
  }
}

// 참여권 결제 (F-04 결제 부분, Task 12). 실제 결제처럼 보이는 화면만 — 결제 수단을 고르거나 카드 정보를 받지 않는다.
// 사용자가 정한 것 [확정 2026-12-17]: 정가 5,000원에 줄을 긋고 "체험판 0원" / 결제 수단 고르기 없이 버튼 하나 /
// [필수] 동의 체크 1개 / 완료 화면은 체크 표시와 한 줄, "참여 신청하기"만
export default function Pay() {
  const { state, pay } = useAppState()
  const location = useLocation()
  const event = BASIC_EVENT
  const [agreed, setAgreed] = useState(false)
  const [paying, setPaying] = useState(false)
  // 이 화면에서 이미 눌렀는지: 화면이 다시 그려지기 전에 온 두 번째 누름도 막는다 (저장 단계에서도 한 번 더 막음).
  // "결제 중"이 끝나면 다시 비운다 — 다른 탭이 이 참여를 끝내거나 지워 결제 화면이 다시 보여도 누를 수 있게
  const sent = useRef(false)
  // 방금 이 화면에서 결제했는지: 완료 안내로 키보드·화면 읽기 위치를 옮길 때 한 번 쓴다
  const justPaid = useRef(false)
  const timer = useRef<number | undefined>(undefined)
  const doneHeading = useRef<HTMLHeadingElement>(null)
  const waitId = useId()

  const active = activeParticipation(state.participations)
  const done = !paying && active !== null
  const doneFor = done && active !== null ? active.id : null
  const before = entryParticipation(location.key)

  // 화면을 떠나면 "결제 중" 시계를 멈춘다 (결제 기록은 누른 순간 이미 저장됨)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  // 방문 기록의 이 자리에서 어느 참여의 결제 완료를 보여 줬는지 적어 둔다 (이미 결제한 참여로 들어왔을 때)
  useEffect(() => {
    if (doneFor !== null) rememberEntry(location.key, doneFor)
  }, [doneFor, location.key])

  // 방금 결제를 마쳤으면, 누른 버튼이 사라지므로 키보드·화면 읽기 위치를 완료 안내로 옮긴다.
  // "결제 중"에 다른 곳(예: 푸터 링크)으로 옮겨 갔으면 그 자리를 빼앗지 않는다
  useEffect(() => {
    if (!done || !justPaid.current) return
    justPaid.current = false
    const here = document.activeElement
    if (here === null || here === document.body) doneHeading.current?.focus()
  }, [done])

  // 방문 기록의 이 자리에서 결제한 참여가 판정까지 끝났으면 새 결제 화면 대신 홈으로 (판정 결과에서 뒤로 가기로 오는 경우).
  // 다시 참여하려고 "다시 참여하기"·"참여하기"로 새로 연 자리는 그대로 결제 화면이다.
  // 로그아웃한 뒤 뒤로 와도 같다 (홈은 로그인 없이 볼 수 있고, 지난 기록은 로그아웃해도 남는다)
  if (active === null && before !== null && state.participations.some((p) => p.id === before && p.resultAt !== null)) {
    return <Navigate to={ROUTES.home.path} replace />
  }

  // 로그인 전이면 로그인을 거쳐 이 화면으로 돌아온다
  if (state.nickname === null) {
    return <Navigate to={ROUTES.login.path} replace state={loginState(ROUTES.pay.path)} />
  }

  // 결제를 마친 참여가 아직 끝나지 않았으면(방금 결제했거나 다시 열었을 때) 완료 화면과 다음 단계
  if (!paying && active !== null) {
    const applied = active.appliedAt !== null
    return (
      <div className="page-stack">
        <div className="done-head">
          <DoneMark />
          <h1 ref={doneHeading} className="page-title" tabIndex={-1}>
            결제가 완료됐어요
          </h1>
          {applied && <p className="page-lead">참여 신청까지 마쳤어요.</p>}
        </div>
        <Link to={applied ? ROUTES.play.path : ROUTES.apply.path} className="button button--accent">
          {applied ? '인증하기' : '참여 신청하기'}
        </Link>
      </div>
    )
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!agreed || sent.current) return
    sent.current = true
    justPaid.current = true
    setPaying(true)
    // 누른 순간 이 자리에 적어 둔다 ("결제 중"에 화면을 떠나도 뒤로 가기로 돌아오면 알아보게)
    rememberEntry(location.key, pay(event.id))
    timer.current = window.setTimeout(() => {
      // 다음 결제는 처음 모습으로 (동의 체크·누른 기록을 비움 — 지금은 완료 화면이라 보이지 않는다)
      sent.current = false
      setAgreed(false)
      setPaying(false)
    }, PAYING_MS)
  }

  const wait = agreed || paying ? '' : '결제 전 확인에 동의하면 누를 수 있어요.'

  return (
    <form className="page-stack" onSubmit={submit} noValidate>
      <div>
        <h1 className="page-title">{ROUTES.pay.title}</h1>
        <p className="page-lead">참여권 1장으로 이 이벤트에 한 번 참여할 수 있어요.</p>
      </div>

      <h2 className="section-title">주문 내용</h2>
      <section className="card" aria-label="주문 내용">
        <dl className="rule-list">
          <dt>이벤트</dt>
          <dd>{event.name}</dd>
          <dt>상품</dt>
          <dd>참여권 1장</dd>
        </dl>
        <div className="price-row">
          <span className="price-label">결제 금액</span>
          {/* 줄 그은 글자는 화면 읽기 프로그램이 따로 알려 주지 않아서, 보이지 않는 "정가"를 붙인다 */}
          <span className="price-value">
            <del className="price-was">
              <span className="sr-only">정가 </span>
              {won(event.ticketPrice)}
            </del>{' '}
            <strong className="price-now">체험판 {won(TRIAL_PRICE)}</strong>
          </span>
        </div>
        <p className="card-note">참여권은 1인 1장이에요. 함께 치는 팀원도 각자 결제해요.</p>
      </section>

      <h2 className="section-title">결제 전 확인</h2>
      <section className="card" aria-label="결제 전 확인">
        <ul className="bullet-list">
          {event.payNotices.map((notice) => (
            <li key={notice}>{notice}</li>
          ))}
          <li>체험판이라 실제로 결제되지 않고, 뽑은 상품도 실제로 드리지 않아요.</li>
        </ul>
        <label className="agree-row pay-agree">
          <input
            type="checkbox"
            checked={agreed}
            disabled={paying}
            onChange={(e) => setAgreed(e.target.checked)}
          />
          <span>
            <span className="agree-must">[필수]</span> 주문 내용과 안내를 확인했고 결제에 동의해요
          </span>
        </label>
      </section>

      <div className="action-bar submit-bar">
        {/* 결제 중에는 disabled를 쓰지 않는다: 누른 버튼이 키보드·화면 읽기 위치를 잃어 "결제 중이에요." 안내가 끊기지 않게.
            다시 눌러도 submit에서 막는다 */}
        <button
          type="submit"
          className="button button--accent"
          disabled={!agreed}
          aria-disabled={paying || undefined}
          aria-busy={paying || undefined}
          aria-describedby={wait ? waitId : undefined}
        >
          {paying ? (
            <>
              <span className="spinner" aria-hidden="true" />
              결제 중…
            </>
          ) : (
            '체험 결제하기'
          )}
        </button>
        {wait && (
          <p id={waitId} className="field-hint">
            {wait}
          </p>
        )}
        {/* 버튼 글자가 바뀌는 것만으로는 화면 읽기 프로그램이 알려 주지 않을 수 있어서 따로 알린다 */}
        <p className="sr-only" aria-live="polite">
          {paying ? '결제 중이에요.' : ''}
        </p>
      </div>
    </form>
  )
}
