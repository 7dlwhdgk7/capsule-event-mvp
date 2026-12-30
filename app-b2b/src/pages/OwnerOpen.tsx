import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { BoxSummary } from '../components/BoxSummary'
import { ConfirmButton } from '../components/ConfirmButton'
import { NoticeSummary, ScoreRulesSummary } from '../components/ScoreRulesFields'
import { TeamScores } from '../components/TeamScores'
import { Sheet } from '../components/Sheet'
import { isFirstPress } from '../components/press'
import { useNow } from '../components/useNow'
import { blanksIn, boxProblemText, setupProblemText } from '../components/problemText'
import { GRADES, countAll, countByGrade, findBoxProblems, fullRemaining } from '../domain/capsule'
import { ticketsLeft } from '../domain/entry'
import { canCancelOpen, cancelOpen, clearRecords, hasRecords, openEvent, restoreRecords } from '../domain/event'
import { raisedScore } from '../domain/score'
import { findSetupProblems, isValidLanes, isValidScore } from '../domain/setup'
import type { AppState, EventStatus, Mission } from '../domain/types'
import { FROM_CHECK, ownerTitle } from '../ownerWork'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { useOpening } from '../storage/inUse'
import { useShownBox, useShownStatus } from '../storage/useShownStatus'

const count = (n: number) => n.toLocaleString('ko-KR')

const STATUS_TEXT: Record<EventStatus, string> = {
  preparing: '준비 중',
  open: '진행 중',
  paused: '잠시 멈춤',
  'awaiting-round': '새 회차 대기',
}

const KIND_TITLE: Record<Mission['kind'], string> = { personal: '사이드 미션', solo: '히든 미션 · 개인', team: '히든 미션 · 팀' }

const SAVE_FIRST = '아직 저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 눌러 주세요.'

// 최종 확인과 이벤트 열기 (Task 7, B-03 열기). 상품 / 이벤트 내용 / 미션을 묶음으로 보여 주고 연다 [확정 2026-12-17].
// 아무도 뽑기 전에는 열기를 취소할 수 있고 [확정 2026-12-17], 연습한 기록을 지울 수 있다 [확정 2026-12-17].
// 지운 기록은 이벤트를 새로 열기 전까지 되돌릴 수 있다 [확정 2026-12-22].
export default function OwnerOpen() {
  const { state: stored, saveFailed, update, unsaved } = useAppState()
  // 저장하지 못한 내용도 적은 화면과 같게 보여 준다. 다시 저장할 때까지 열 수는 없다
  const state = unsaved() ?? stored
  const navigate = useNavigate()
  const [confirm, setConfirm] = useState<'open' | 'cancel' | 'clear' | null>(null)
  /** 열기 취소, 기록 지우기의 결과 한 줄. failed 면 하지 못한 것이라 빨갛게, 그중 저장하지 못한 것은 unsaved */
  const [feedback, setFeedback] = useState<{ text: string; failed: boolean; unsaved?: boolean } | null>(null)
  if (feedback?.unsaved && !saveFailed) setFeedback(null) // 다시 저장이 되면 알림을 거둔다

  // 창을 닫은 뒤 키보드 위치를 옮길 곳
  const focusTo = useRef<string | null>(null)
  useEffect(() => {
    if (focusTo.current === null) return
    document.getElementById(focusTo.current)?.focus()
    focusTo.current = null
  })

  const { setup, cleared } = state
  const status = useShownStatus()
  const box = useShownBox()
  const preparing = status === 'preparing'
  // 열기 전에는 상품 입력에 적은 구성, 연 뒤에는 이번 회차에 넣은 구성
  const prizes = box ? box.prizes : state.prizes
  const firstTotal = countAll(prizes, fullRemaining(prizes))
  const firstCounts = countByGrade(prizes, fullRemaining(prizes))
  const leftTotal = box ? countAll(box.prizes, box.remaining) : firstTotal

  const setupProblems = findSetupProblems(setup)
  const boxReason = preparing ? boxProblemText(findBoxProblems(state.prizes), '이벤트를 열 수 있어요') : null
  const setupReason = setupProblemText(
    setupProblems.filter((p) => !('missionId' in p)),
    blanksIn(setup),
  )
  const missionReason = setupProblemText(
    setupProblems.filter((p) => 'missionId' in p),
    blanksIn(setup),
  )
  const reason = saveFailed ? SAVE_FIRST : (boxReason ?? setupReason ?? missionReason)
  const canCancel = canCancelOpen(state)
  const now = useNow()
  /** 1등이 모두 나온 뒤에 고치는 이벤트 내용과 미션은 다음 회차의 것이다 */
  const nextRound = status === 'awaiting-round' ? '다음 회차 ' : ''
  const opening = useOpening()
  // 1등이 모두 나온 뒤에는 이 점수로 도전할 팀이 없다. 새 회차는 시작 점수부터다.
  // 볼러가 캡슐을 여는 동안에는 무엇이 나왔는지 점수로 먼저 드러나지 않게, 어떤 상품이든 줄을 거둔다
  const raised = status === 'awaiting-round' || opening !== null ? 0 : raisedScore(state, now)
  const editedAfterClear =
    cleared !== undefined && JSON.stringify([cleared.prizes, cleared.setup]) !== JSON.stringify([state.prizes, setup])

  const pressOpen = () => {
    setFeedback(null)
    if (saveFailed) return
    // 고칠 점이 있으면 그 묶음의 고치기로 데려간다 (아래 이유와 같은 순서)
    const target = boxReason ? 'open-edit-prizes' : setupReason ? 'open-edit-setup' : missionReason ? 'open-edit-missions' : null
    if (target) document.getElementById(target)?.focus()
    else setConfirm('open')
  }

  /** 창을 닫으면(닫기, Esc) 창을 연 버튼으로 키보드 위치를 돌려놓는다 */
  const OPENER = { open: 'open-event', cancel: 'open-cancel', clear: 'open-clear' } as const
  const closeSheet = () => {
    if (confirm) focusTo.current = OPENER[confirm]
    setConfirm(null)
  }
  /** 저장하지 못했으면 알리고, 그 한 줄로 키보드 위치를 옮긴다 */
  const failed = (text: string) => {
    setFeedback({ text: `저장하지 못해 ${text}. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.`, failed: true, unsaved: true })
    focusTo.current = 'open-feedback'
  }

  const doOpen = () => {
    let opened = false
    const saved = update((s) => {
      const next = openEvent(s)
      opened = next !== null
      return next ?? s
    })
    setConfirm(null)
    // 볼러용 화면은 저절로 첫 화면으로 바뀐다
    if (saved && opened) void navigate(ROUTES.staff.path, { replace: true, state: { done: '이벤트를 열었어요. 볼러용 화면에서 바로 도전할 수 있어요.' } })
    else if (!saved) failed('이벤트를 열지 못했어요')
  }
  const doCancel = () => {
    let cancelled = false
    const saved = update((s) => {
      const next = cancelOpen(s)
      cancelled = next !== null
      return next ?? s
    })
    setConfirm(null)
    if (!saved) return failed('열기를 취소하지 못했어요')
    // 창을 읽는 사이에 볼러가 첫 캡슐을 뽑았다
    if (!cancelled) {
      setFeedback({ text: TOO_LATE, failed: true })
      focusTo.current = 'open-feedback'
      return
    }
    setFeedback({ text: '열기를 취소했어요. 상품을 고친 뒤 다시 열어 주세요.', failed: false })
    focusTo.current = 'open-edit-prizes'
  }
  const doClear = () => {
    const saved = update(clearRecords)
    setConfirm(null)
    if (!saved) return failed('기록을 지우지 못했어요')
    setFeedback({ text: '연습 기록을 지웠어요. 잘못 지웠으면 아래에서 되돌릴 수 있어요.', failed: false })
    focusTo.current = 'open-feedback'
  }
  const doRestore = () => {
    const saved = update((s) => restoreRecords(s) ?? s)
    if (saved) {
      setFeedback({ text: '지운 기록을 되돌렸어요.', failed: false })
      focusTo.current = 'open-feedback'
    }
    return saved
  }

  const tickets = state.entries.reduce((sum, e) => sum + Math.max(0, ticketsLeft(e)), 0)
  const notGiven = state.draws.filter((d) => d.givenAt === null).length

  return (
    <section className={preparing ? 'page-with-bar open-page' : 'open-page'}>
      <h1 className="page-title">{ownerTitle('open', state, status)}</h1>
      <p className="page-note">{NOTE[status]}</p>
      {/* 비어 있어도 화면에 두어야 글이 생길 때 화면 읽기 프로그램이 읽어 준다 */}
      <p
        id="open-feedback"
        className={feedback?.failed ? 'open-feedback open-feedback--failed' : 'open-feedback'}
        role="status"
        tabIndex={-1}
      >
        {feedback?.text}
      </p>

      {box && (
        <section className="card open-status" aria-labelledby="open-status-title">
          <h2 id="open-status-title" className="section-title">
            제{box.round}회차 · {STATUS_TEXT[status]}
          </h2>
          <p className="open-status-count">
            남은 캡슐 <strong>{count(leftTotal)}</strong> / {count(firstTotal)}개
          </p>
          {status === 'awaiting-round' ? (
            <>
              <p>1등이 모두 나와 이번 회차가 끝났어요. 새 회차 열기에서 다음 회차를 열어 주세요.</p>
              <Link to={ROUTES.round.path} replace className="button button--accent">
                새 회차 열기
              </Link>
            </>
          ) : canCancel && box.round > 1 ? (
            <>
              <p>아직 아무도 뽑지 않았어요. 상품이나 수량이 틀렸다면 열기를 취소하고 고칠 수 있어요.</p>
              <Link to={ROUTES.round.path} replace className="button button--line">
                열기 취소하러 가기
              </Link>
            </>
          ) : canCancel ? (
            <>
              <p>아직 아무도 뽑지 않았어요. 상품이나 수량이 틀렸다면 열기를 취소하고 고칠 수 있어요.</p>
              <button
                type="button"
                id="open-cancel"
                className="button button--line"
                onClick={(e) => isFirstPress(e) && setConfirm('cancel')}
              >
                열기 취소
              </button>
            </>
          ) : (
            <p>뽑기가 시작되어 이번 회차의 상품과 수량은 바꿀 수 없어요. 다음 회차에 바꿀 수 있어요.</p>
          )}
        </section>
      )}

      <div className="open-cards">
        <section className="card open-card" aria-labelledby="open-prizes-title">
          <div className="open-card-head">
            <h2 id="open-prizes-title" className="section-title">
              상품
            </h2>
            <p className="open-card-sum">
              {count(prizes.length)}종 · {box ? '처음 ' : ''}캡슐 {count(firstTotal)}개
            </p>
            {preparing && (
              <EditLink id="open-edit-prizes" to={ROUTES.box.path} label="상품 고치기" errorId={boxReason ? 'open-prizes-error' : null} />
            )}
          </div>
          {boxReason && (
            <p id="open-prizes-error" className="field-error">
              {boxReason}
            </p>
          )}
          {prizes.length === 0 ? (
            <p className="open-empty">아직 상품이 없어요.</p>
          ) : (
            <BoxSummary prizes={prizes} remaining={box?.remaining} />
          )}
        </section>

        {/* 넓으면 오른쪽 한 줄: 상품이 길어도 이 카드들 사이가 벌어지지 않게 묶는다 */}
        <div className="open-side">
          <section className="card open-card" aria-labelledby="open-setup-title">
            <div className="open-card-head">
              <h2 id="open-setup-title" className="section-title">
                {nextRound}이벤트 내용
              </h2>
              <EditLink id="open-edit-setup" to={ROUTES.missions.path} label="이벤트 내용 고치기" errorId={setupReason ? 'open-setup-error' : null} />
            </div>
            {setupReason && (
              <p id="open-setup-error" className="field-error">
                {setupReason}
              </p>
            )}
            <dl className="summary-list">
              <div>
                <dt>이벤트 이름</dt>
                <dd>{setup.name.trim() || '적지 않았어요'}</dd>
              </div>
              <div>
                <dt>레인 수</dt>
                <dd>{setup.lanes === 0 ? '적지 않았어요' : `${count(setup.lanes)}개${isValidLanes(setup.lanes) ? '' : ' (쓸 수 없는 수예요)'}`}</dd>
              </div>
              <div>
                <dt>시작 점수</dt>
                <dd>
                  {isValidScore(setup.basePerPerson) ? (
                    <>
                      {setup.scoreGuide.trim() && `${setup.scoreGuide.trim()} `}1인당 {count(setup.basePerPerson)}점 이상
                      <span className="summary-sub">
                        팀은 합계로 봐요. <TeamScores perPerson={setup.basePerPerson} />
                      </span>
                      {raised > 0 && (
                        <span className="summary-sub">
                          지금 달성 점수는 {count(raised)}점 올라 1인당 {count(setup.basePerPerson + raised)}점이에요.
                        </span>
                      )}
                    </>
                  ) : setup.basePerPerson === 0 ? (
                    '적지 않았어요'
                  ) : (
                    `1인당 ${count(setup.basePerPerson)}점 (쓸 수 없는 점수예요)`
                  )}
                </dd>
              </div>
              <ScoreRulesSummary rules={setup.scoreRules} />
              <div>
                <dt>기본 뽑기권</dt>
                <dd>달성 점수 이상이면 1인당 {count(setup.baseDraws)}장</dd>
              </div>
              <div>
                <dt>고를 수 있는 사이드 미션</dt>
                <dd>1인당 {count(setup.maxPicks)}개</dd>
              </div>
              <NoticeSummary notice={setup.notice} />
            </dl>
          </section>

          <section className="card open-card" aria-labelledby="open-missions-title">
            <div className="open-card-head">
              <h2 id="open-missions-title" className="section-title">
                {nextRound}미션
              </h2>
              <p className="open-card-sum">
                {count(setup.missions.length)}개 · 사이드 {count(setup.missions.filter((m) => m.kind === 'personal').length)} ·
                히든 {count(setup.missions.filter((m) => m.kind !== 'personal').length)}
              </p>
              <EditLink id="open-edit-missions" to={ROUTES.missions.path} label="미션 고치기" errorId={missionReason ? 'open-missions-error' : null} />
            </div>
            {missionReason && (
              <p id="open-missions-error" className="field-error">
                {missionReason}
              </p>
            )}
            {setup.missions.length === 0 ? (
              <p className="open-empty">켠 미션이 없어요.{preparing && ' 미션 없이도 열 수 있어요.'}</p>
            ) : (
              (['personal', 'solo', 'team'] as const).map((kind) => {
                const list = setup.missions.filter((m) => m.kind === kind)
                if (list.length === 0) return null
                return (
                  <div key={kind} className="open-missions">
                    <h3 className="field-label">{KIND_TITLE[kind]}</h3>
                    <ul className="mission-chips">
                      {list.map((m) => (
                        <li key={m.id}>{m.name.trim() || '이름 없는 미션'}</li>
                      ))}
                    </ul>
                  </div>
                )
              })
            )}
          </section>

          {hasRecords(state) && (
            <section className="card open-clear" aria-labelledby="open-clear-title">
              <h2 id="open-clear-title" className="section-title">
                연습 기록
              </h2>
              <p>연습을 마치고 진짜 이벤트를 시작하기 전에 신청과 뽑기 기록을 지워요. 상품과 미션은 남아요.</p>
              <button
                type="button"
                id="open-clear"
                className="button button--line"
                onClick={(e) => isFirstPress(e) && setConfirm('clear')}
              >
                연습 기록 지우기
              </button>
            </section>
          )}

          {cleared && (
            <section className="card open-clear" aria-labelledby="open-restore-title">
              <h2 id="open-restore-title" className="section-title">
                지운 기록
              </h2>
              <p>{recordsText(cleared)}를 지웠어요. 이벤트를 새로 열기 전까지 되돌릴 수 있어요.</p>
              <ConfirmButton
                label="지운 기록 되돌리기"
                title="지운 기록을 되돌릴까요?"
                text={
                  `${recordsText(cleared)}가 지우기 전 그대로 돌아와요.` +
                  (editedAfterClear ? ' 지운 뒤에 고친 상품, 이벤트 내용, 미션도 지우기 전으로 돌아가요.' : '')
                }
                action="되돌리기"
                onConfirm={doRestore}
              />
            </section>
          )}
        </div>
      </div>

      {preparing && (
        <>
          <p className="open-warning">
            열면 이번 회차의 상품과 수량을 바꿀 수 없어요. 아무도 뽑기 전에는 열기를 취소할 수 있어요.
          </p>
          <div className="action-bar">
            <p className="action-total">
              캡슐 <strong>{count(firstTotal)}개</strong>
            </p>
            <button
              type="button"
              id="open-event"
              className="button button--accent action-next"
              aria-describedby={reason ? 'next-reason' : undefined}
              onClick={(e) => isFirstPress(e) && pressOpen()}
            >
              이벤트 열기
            </button>
            {reason && (
              <p id="next-reason" className="action-reason">
                {reason}
              </p>
            )}
          </div>
        </>
      )}

      {confirm === 'open' && (
        <Sheet title="준비한 상품 수량이 맞나요?" still onClose={closeSheet}>
          {/* 준비한 상품을 옆에 두고 바로 맞춰 볼 수 있게 등급마다 크게 [확정 2026-12-29] */}
          <ul className="open-counts">
            {GRADES.filter((grade) => firstCounts[grade] > 0).map((grade) => (
              <li key={grade}>
                <span className={`grade-badge grade-badge--${grade}`}>{grade}등</span> <strong>{count(firstCounts[grade])}개</strong>
              </li>
            ))}
            <li>
              모두 <strong>{count(firstTotal)}개</strong>
            </li>
          </ul>
          <p className="sheet-text">
            한 명이라도 뽑으면 수량을 바꿀 수 없어요.
            {cleared && ' 이벤트를 열면 앞에서 지운 기록은 되돌릴 수 없어요.'}
            {/* 지운 기록이나 신청한 팀이 있으면 이미 연습해 본 것이라 적지 않는다 [제안] */}
            {!cleared && state.entries.length === 0 && (
              <span className="open-practice">
                <span>연습으로 열어 봐도 돼요.</span> <span>연습 기록은 지우고 다시 열 수 있어요.</span>
              </span>
            )}
          </p>
          <div className="sheet-actions">
            <button type="button" className="button button--accent" onClick={doOpen}>
              이벤트 열기
            </button>
            <button type="button" className="button button--line" onClick={closeSheet}>
              닫기
            </button>
          </div>
        </Sheet>
      )}

      {confirm === 'cancel' && (
        <Sheet title="열기를 취소할까요?" still onClose={closeSheet}>
          <p className="sheet-text">
            준비 중으로 돌아가요. 상품과 수량을 고친 뒤 다시 열어 주세요.
            {state.entries.length > 0 && ` 신청 기록 ${count(state.entries.length)}개는 그대로 남아요.`}
          </p>
          <div className="sheet-actions">
            <button type="button" className="button button--accent" onClick={doCancel}>
              열기 취소
            </button>
            <button type="button" className="button button--line" onClick={closeSheet}>
              닫기
            </button>
          </div>
        </Sheet>
      )}

      {confirm === 'clear' && (
        <Sheet title="연습 기록을 지울까요?" still onClose={closeSheet}>
          <p className="sheet-text">
            {clearText(state, notGiven, tickets)} 상품과 미션은 그대로 남아요. 이벤트를 새로 열기 전까지는 되돌릴 수 있어요.
          </p>
          <div className="sheet-actions">
            <button type="button" className="button button--danger" onClick={doClear}>
              기록 지우기
            </button>
            <button type="button" className="button button--line" onClick={closeSheet}>
              닫기
            </button>
          </div>
        </Sheet>
      )}
    </section>
  )
}

const TOO_LATE = '그사이 볼러가 캡슐을 뽑아 열기를 취소하지 못했어요.'

const NOTE: Record<EventStatus, string> = {
  preparing: '볼러에게 보여 줄 내용을 마지막으로 확인해요. 열면 볼러용 화면에서 신청하고 뽑을 수 있어요.',
  open: '이벤트가 열려 있어요. 이벤트 내용과 미션은 글자와 레인 수만 고칠 수 있어요.',
  paused: '이벤트가 잠시 멈춰 있어요. 이벤트 내용과 미션은 글자와 레인 수만 고칠 수 있어요.',
  'awaiting-round': '이번 회차가 끝났어요.',
}

/** 지우는 기록: "신청 기록 3개와 뽑기 기록 5개". 모두 받침 없이 끝나므로 뒤에 '를', '가'를 붙인다 */
function recordsText({ entries, draws }: Pick<AppState, 'entries' | 'draws'>): string {
  const parts = [
    entries.length > 0 && `신청 기록 ${count(entries.length)}개`,
    draws.length > 0 && `뽑기 기록 ${count(draws.length)}개`,
  ].filter(Boolean)
  return parts.length > 0 ? parts.join('와 ') : '회차'
}

/** 기록 지우기 창의 앞 문장들: 무엇을 지우고 무엇이 사라지는지 */
function clearText(state: AppState, notGiven: number, tickets: number): string {
  const lines = [`${recordsText(state)}를 ${state.status === 'preparing' ? '지워요.' : '지우고 준비 중으로 돌아가요.'}`]
  if (notGiven > 0) lines.push(`뽑고 아직 주지 않은 상품 ${count(notGiven)}개도 기록에서 사라져요.`)
  if (tickets > 0) lines.push(`아직 뽑지 않은 뽑기권 ${count(tickets)}장도 사라져요.`)
  return lines.join(' ')
}

/** 묶음의 '고치기'. 고칠 점이 있으면 그 이유를 함께 읽어 준다 */
function EditLink({ id, to, label, errorId }: { id: string; to: string; label: string; errorId: string | null }) {
  return (
    <Link id={id} to={to} replace state={FROM_CHECK} className="button button--line open-edit" aria-label={label} aria-describedby={errorId ?? undefined}>
      고치기
    </Link>
  )
}
