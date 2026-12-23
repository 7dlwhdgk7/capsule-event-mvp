import { useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ResetSheet } from '../components/ResetSheet'
import { ResumeCard } from '../components/ResumeCard'
import { useAccountActions } from '../components/useAccountActions'
import { gradeLabel, isOnsite } from '../data/prizes'
import { SCENARIOS } from '../data/scenarios'
import { drawsByGrade, openStep } from '../domain/progress'
import type { DrawRecord, Participation } from '../domain/types'
import { ROUTES, loginState } from '../routes'
import { useAppState } from '../storage/appStateContext'

const TABS = ['내 상품함', '참여 내역'] as const

/** 참여 내역에 처음 보여 주는 개수. 나머지는 "더 보기" [확정 2026-12-22] */
export const RECENT_COUNT = 3

/** 날짜: "12월 22일" */
const day = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' })
/** 시각: "오후 2:04" */
const time = (iso: string) => new Date(iso).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })

// 마이페이지 (F-15, Task 20). 사용자가 정한 것 [확정 2026-12-22]:
// "내 상품함"과 "참여 내역"을 두 칸으로 나눠 눌러서 바꿔 본다 / 상품은 높은 등급부터 / "상품 받기" 버튼은 상품함 맨 위 /
// 참여 내역은 최근 3번 + 더 보기.
export default function MyPage() {
  const { state } = useAppState()
  const { leave } = useAccountActions()
  const [tab, setTab] = useState(0)
  const [resetting, setResetting] = useState(false)
  const resetButton = useRef<HTMLButtonElement>(null)
  const tabs = useRef<(HTMLButtonElement | null)[]>([])
  const id = useId()

  // 로그인 전이면 로그인을 거쳐 이 화면으로 돌아온다
  if (state.nickname === null) {
    return <Navigate to={ROUTES.login.path} replace state={loginState(ROUTES.my.path)} />
  }

  const { tickets } = state
  const playing = openStep(state.participations)

  // 화살표 키로 옆 칸, Home·End 로 처음과 끝 칸
  const moveTab = (e: KeyboardEvent) => {
    // Alt+← 같은 브라우저 단축키(뒤로 가기)는 그대로 둔다
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
    const to = { ArrowLeft: tab - 1, ArrowRight: tab + 1, Home: 0, End: TABS.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    const next = (to + TABS.length) % TABS.length
    setTab(next)
    tabs.current[next]?.focus()
  }

  return (
    <>
      <div className="page-stack">
        <h1 className="page-title">
          {state.nickname}님 <span className="sr-only">마이페이지</span>
        </h1>

        {/* 뽑기권 장수는 늘 보이고, 진행 중인 참여가 있으면 이어서 할 버튼도 함께 보인다.
            홈과 같이 뽑기가 먼저이고, 지금 할 일 하나만 진한 카드다 */}
        {tickets > 0 && <ResumeCard resume={{ step: 'draw', tickets }} />}
        {playing && <ResumeCard resume={playing} quiet={tickets > 0} />}
        {tickets === 0 && (
          <section className="resume-card resume-card--quiet" aria-label="내 뽑기권">
            <p>
              내 뽑기권 <strong>0장</strong>
            </p>
            {!playing && (
              <Link to={ROUTES.eventDetail.path} className="button button--line">
                이벤트 참여하기
              </Link>
            )}
          </section>
        )}

        <div className="my-tabs" role="tablist" aria-label="마이페이지 내용" onKeyDown={moveTab}>
          {TABS.map((name, i) => (
            <button
              key={name}
              ref={(el) => {
                tabs.current[i] = el
              }}
              type="button"
              role="tab"
              id={`${id}-tab${i}`}
              className="my-tab"
              aria-selected={tab === i}
              aria-controls={tab === i ? `${id}-panel` : undefined}
              tabIndex={tab === i ? 0 : -1}
              onClick={() => setTab(i)}
            >
              {name}
            </button>
          ))}
        </div>

        <div key={tab} role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab${tab}`} tabIndex={0} className="my-panel">
          {tab === 0 ? <Prizes draws={state.draws} /> : <History participations={state.participations} />}
        </div>

        {/* data-leaves: "접기"를 두 번 눌러 목록이 짧아질 때 손가락 밑으로 올라온 이 버튼이 눌리지 않게 한다 (Layout) */}
        <div className="my-account" data-leaves>
          <button type="button" className="text-button" onClick={leave}>
            로그아웃
          </button>
          <button ref={resetButton} type="button" className="text-button" onClick={() => setResetting(true)}>
            처음부터 다시 체험
          </button>
        </div>
      </div>
      {resetting && (
        <ResetSheet
          onClose={() => {
            setResetting(false)
            resetButton.current?.focus()
          }}
        />
      )}
    </>
  )
}

/** 내 상품함: 등급별로 묶은 당첨 상품과 받은 상태 */
function Prizes({ draws }: { draws: readonly DrawRecord[] }) {
  if (draws.length === 0) {
    return <Empty title="아직 당첨 상품이 없어요">뽑기권으로 캡슐을 뽑으면 상품이 여기에 모여요.</Empty>
  }
  const waiting = draws.filter((d) => d.shipping === 'none')
  const onsite = waiting.filter((d) => isOnsite(d.prizeId)).length
  const left = [
    waiting.length > onsite && `택배로 받을 상품 ${waiting.length - onsite}개`,
    onsite > 0 && `현장에서 받을 상품 ${onsite}개`,
  ].filter(Boolean)

  return (
    <>
      <div className="my-shipping">
        <h2 className="section-title">당첨 상품 {draws.length}개</h2>
        <p className="my-note">
          {left.length > 0 ? left.join(' · ') : '모두 신청했거나 받았어요.'}
        </p>
        {left.length > 0 && (
          <>
            {/* 현금이나 교환권은 "발송 없음" 띠만 보고는 정말 준다고 읽을 수 있다 (Task 23) */}
            <p className="my-note">체험판이라 실제로 드리지는 않아요.</p>
            <Link to={ROUTES.shipping.path} className="button button--accent">
              {ROUTES.shipping.title}
            </Link>
          </>
        )}
      </div>

      {drawsByGrade(draws).map((group) => (
        <section key={group.grade} className="my-grade">
          <h3 className="my-grade-title">
            <span className={`grade-badge grade-badge--${group.grade}`}>{gradeLabel(group.grade)}</span>{' '}
            {group.draws.length}개
          </h3>
          <ul className="card my-list">
            {group.draws.map((d) => (
              <Row
                key={d.id}
                title={d.prizeName}
                status={
                  // 아직이면 흐린 글자로만: 같은 배지가 줄마다 되풀이되면 버튼처럼 보이고 끝난 것이 묻힌다
                  d.shipping === 'none' ? (
                    <span className="my-note">{isOnsite(d.prizeId) ? '현장 지급 전' : '신청 전'}</span>
                  ) : (
                    <span className="badge">{d.shipping === 'handed' ? '지급 완료(체험)' : '신청 완료(체험)'}</span>
                  )
                }
              >
                제{d.round}회차 · {day(d.drawnAt)} {time(d.drawnAt)}
              </Row>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

/** 참여 내역: 최근 것부터. 진행 중인 참여는 언제나 가장 최근이라 맨 위에 온다 (끝나기 전에는 또 결제할 수 없다) */
function History({ participations }: { participations: readonly Participation[] }) {
  const [all, setAll] = useState(false)
  const listId = useId()
  const latestFirst = participations.filter((p) => p.paidAt !== null).reverse()
  if (latestFirst.length === 0) {
    return <Empty title="아직 참여한 이벤트가 없어요">이벤트에 참여하면 기록이 여기에 남아요.</Empty>
  }
  const hidden = latestFirst.length - RECENT_COUNT

  return (
    <>
      <ul id={listId} className="card my-list">
        {(all ? latestFirst : latestFirst.slice(0, RECENT_COUNT)).map((p) => {
          const scenario = p.resultAt && SCENARIOS.find((s) => s.id === p.scenarioId)?.name
          return (
            <Row
              key={p.id}
              // \u00a0 은 줄이 바뀌지 않는 빈칸: 볼링장 이름이 길어도 "·"가 다음 줄 맨 앞에 오지 않게
              title={p.appliedAt ? `${p.alleyName}\u00a0· ${p.headcount}명` : '참여권 결제 완료'}
              status={
                p.resultAt ? (
                  <span className="my-received" data-none={p.ticketsAwarded === 0}>
                    뽑기권 {p.ticketsAwarded}장 받음
                  </span>
                ) : (
                  <span className="badge">참여 중</span>
                )
              }
            >
              {day(p.paidAt!)}
              {scenario && ` · ${scenario}`}
            </Row>
          )
        })}
      </ul>
      {hidden > 0 && (
        <button
          type="button"
          className="button button--line"
          aria-expanded={all}
          aria-controls={listId}
          onClick={() => setAll(!all)}
        >
          {all ? '접기' : `더 보기 (${hidden})`}
        </button>
      )}
    </>
  )
}

/** 목록 한 줄: 왼쪽 이름, 오른쪽 상태, 아래 흐린 설명 */
function Row({ title, status, children }: { title: string; status: ReactNode; children: ReactNode }) {
  return (
    <li className="my-row">
      <p className="my-row-title">{title}</p>
      {status}
      <p className="my-row-text">{children}</p>
    </li>
  )
}

function Empty({ title, children }: { title: string; children: string }) {
  return (
    <div className="my-empty">
      <h2 className="section-title">{title}</h2>
      <p className="my-note">{children}</p>
    </div>
  )
}
