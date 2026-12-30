import { useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { BoxSummary } from '../components/BoxSummary'
import { ConfirmButton } from '../components/ConfirmButton'
import { PrizeEditor } from '../components/PrizeEditor'
import { NoticeSummary, ScoreRulesSummary } from '../components/ScoreRulesFields'
import { isFirstPress } from '../components/press'
import { blanksIn, boxProblemText, setupProblemText } from '../components/problemText'
import { countAll, countByGrade, findBoxProblems, fullRemaining, goneCount } from '../domain/capsule'
import { isPastShift } from '../domain/closing'
import { isBeforeFirstDraw } from '../domain/entry'
import { canCancelOpen, cancelOpen, isSameAsLastRound, openNextRound } from '../domain/event'
import { findSetupProblems, isValidScore } from '../domain/setup'
import type { CapsuleBox } from '../domain/types'
import { ownerTitle } from '../ownerWork'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { readInUse } from '../storage/inUse'
import { useShownBox, useShownStatus } from '../storage/useShownStatus'

const count = (n: number) => n.toLocaleString('ko-KR')

const SAVE_FIRST = '저장하지 못해 새 회차를 열 수 없어요. 화면 위의 ‘다시 저장하기’를 먼저 눌러 주세요.'

// 새 회차 열기 (Task 13, B-10): 1등이 모두 나온 뒤 사장님이 상품을 확인하고 다음 회차를 연다.
// 사용자가 정한 것 [확정 2026-12-22]: 지난 회차와 같은 구성을 먼저 보여 주고 '이대로 열기' 한 번으로 열기 /
// 미션과 달성 점수도 바꿀 수 있음(먼저 신청한 팀은 신청할 때의 내용으로 확인) / 첫 뽑기 전까지 열기 취소.
export default function OwnerRound() {
  const { box } = useAppState().state
  const status = useShownStatus()
  const [params] = useSearchParams()
  // 고치러 가면 앞서 한 일의 알림은 사라져야 한다. 그래서 알림은 RoundPage 가 따로 가진다
  return status === 'awaiting-round' && box && params.has('edit') ? <EditPrizes round={box.round + 1} /> : <RoundPage />
}

function RoundPage() {
  const { state } = useAppState()
  // 마지막 1등은 누른 순간 정해진다. 볼러가 열어 보기 전에 드러내거나 회차를 바꾸지 않게, 그때까지 열려 있는 모습 그대로 둔다 [제안]
  const status = useShownStatus()
  const box = useShownBox()
  const ready = status === 'awaiting-round'
  /** 열기 취소, 구성 되돌리기의 결과 한 줄 */
  const [message, setMessage] = useState('')
  const messageRef = useRef<HTMLParagraphElement>(null)
  /** 누른 버튼이 사라지므로 결과를 알리는 줄로 키보드 위치를 옮긴다 */
  const report = (text: string) => {
    setMessage(text)
    messageRef.current?.focus()
  }

  return (
    <section className={ready ? 'page-with-bar open-page' : 'open-page'}>
      <h1 className="page-title">{ownerTitle('round', state, status)}</h1>
      {/* 비어 있어도 화면에 두어야 글이 생길 때 화면 읽기 프로그램이 읽어 준다 */}
      <p ref={messageRef} className="open-feedback" role="status" tabIndex={-1}>
        {message}
      </p>
      {status === 'preparing' || !box ? (
        <NotOpened />
      ) : ready ? (
        <Prepare last={box} onDone={report} />
      ) : (
        <Running box={box} onDone={report} />
      )}
    </section>
  )
}

/** 아직 한 번도 열지 않았으면 제1회차는 최종 확인에서 연다 */
const NotOpened = () => (
  <>
    <p className="page-note">1등이 모두 나온 뒤에 다음 회차를 여는 화면이에요.</p>
    <div className="card locked-note">
      <p>아직 이벤트를 열지 않았어요. 제1회차는 최종 확인에서 열어 주세요.</p>
      <Link to={ROUTES.open.path} replace className="button button--line">
        최종 확인으로 가기
      </Link>
    </div>
  </>
)

/** 회차가 열려 있을 때: 언제 새 회차를 열 수 있는지. 새 회차를 막 열었으면 첫 뽑기 전까지 취소할 수 있다 */
function Running({ box, onDone }: { box: CapsuleBox; onDone: (done: string) => void }) {
  const { state, update } = useAppState()
  /** 취소 창을 읽는 중. 그사이 볼러가 뽑아도 창을 남겨, 누르면 취소하지 못했다고 알린다 */
  const [asking, setAsking] = useState(false)
  const canCancel = canCancelOpen(state)
  const total = countByGrade(box.prizes, fullRemaining(box.prizes))[1]
  return (
    <>
      {/* 방금 연 회차를 취소하러 온 때에는 다음 회차 이야기를 하지 않는다 */}
      {!(canCancel && box.round > 1) && <p className="page-note">1등이 모두 나오면 이 화면에서 제{box.round + 1}회차를 열 수 있어요.</p>}
      <section className="card open-status" aria-labelledby="round-status-title">
        <h2 id="round-status-title" className="section-title">
          제{box.round}회차가 열려 있어요
        </h2>
        <p className="open-status-count">
          남은 1등 <strong>{count(countByGrade(box.prizes, box.remaining)[1])}</strong> / {count(total)}개
        </p>
        {box.round > 1 && (canCancel || asking) && (
          <>
            {canCancel && <p>아직 아무도 뽑지 않았어요. 상품이나 수량이 틀렸다면 열기를 취소하고 고칠 수 있어요.</p>}
            <div>
              <ConfirmButton
                label="열기 취소"
                title={`제${box.round}회차 열기를 취소할까요?`}
                text="새 회차 준비로 돌아가요. 상품과 수량을 고친 뒤 다시 열어 주세요. 신청과 뽑기 기록은 그대로 남아요."
                action="열기 취소"
                onAsk={setAsking}
                onConfirm={() => {
                  let cancelled = false
                  const saved = update((s) => {
                    const next = cancelOpen(s)
                    cancelled = next !== null
                    return next ?? s
                  })
                  if (saved) {
                    onDone(
                      cancelled
                        ? '열기를 취소했어요. 상품을 고친 뒤 다시 열어 주세요.'
                        : '그사이 볼러가 캡슐을 뽑아 열기를 취소하지 못했어요.',
                    )
                  }
                  return saved
                }}
              />
            </div>
          </>
        )}
      </section>
    </>
  )
}

/** 1등이 모두 나왔을 때: 지난 회차와 같은 구성이 채워져 있다. 맞으면 그대로 열고, 다르면 고친다 */
function Prepare({ last, onDone }: { last: CapsuleBox; onDone: (done: string) => void }) {
  const { state: stored, saveFailed, update, unsaved } = useAppState()
  // 저장하지 못한 내용도 적은 화면과 같게 보여 준다. 다시 저장할 때까지 열 수는 없다
  const state = unsaved() ?? stored
  const navigate = useNavigate()

  const { prizes, setup } = state
  const round = last.round + 1
  const total = countAll(prizes, fullRemaining(prizes))
  const same = isSameAsLastRound(state)
  const emptied = countAll(last.prizes, last.remaining)
  const inProgress = state.entries.filter(isBeforeFirstDraw).length
  const side = setup.missions.filter((m) => m.kind === 'personal').length

  const boxReason = boxProblemText(findBoxProblems(prizes), '새 회차를 열 수 있어요')
  const setupReason = setupProblemText(findSetupProblems(setup), blanksIn(setup))
  const reason = saveFailed ? SAVE_FIRST : (boxReason ?? setupReason)

  const open = () => {
    if (saveFailed || readInUse()?.at === 'opening') return
    // 고칠 점이 있으면 그 묶음의 고치기로 데려간다 (아래 막대의 이유와 같은 순서)
    if (reason) {
      document.getElementById(boxReason ? 'round-edit-prizes' : 'round-edit-setup')?.focus()
      return
    }
    // 저장하지 못하면 열리지 않고, 까닭은 아래 막대에 나온다
    if (!update((s) => openNextRound(s) ?? s)) return
    // 볼러용 화면은 저절로 새 회차로 바뀐다. 남은 장수를 보관한 팀이 있으면 직원 화면에서 바로 이어서 뽑는다 [제안]
    const waiting = state.entries.some((e) => e.status === 'ready')
    // 1등이 나올 때마다 오르던 점수는 새 회차에 시작 점수로 돌아간다 [확정 2026-12-30]
    const score = setup.scoreRules.rise > 0 ? ` 달성 점수는 1인당 ${count(setup.basePerPerson)}점부터 다시 시작해요.` : ''
    // 새 도전 마감은 회차가 바뀌어도 그대로다 [제안]. 열었다고만 하면 도전도 받는 줄 안다.
    // 다음 날이면 직원 화면의 이벤트 상태가 할 일까지 크게 알리므로 여기서는 되풀이하지 않는다
    const { joinClosedAt } = state
    const tellsClosed = joinClosedAt !== undefined && !isPastShift(state, joinClosedAt, Date.now())
    const closed = tellsClosed ? ' 새 도전은 마감한 그대로예요.' : ''
    const done = `제${round}회차를 열었어요.${score}${waiting ? ' 뽑기 대기 팀부터 이어서 뽑아 주세요.' : ''}${closed}`
    void navigate(ROUTES.staff.path, { replace: true, state: { done } })
  }

  return (
    <>
      <p className="page-note">
        1등이 모두 나와 제{last.round}회차가 끝났어요. 준비한 상품을 확인하고 제{round}회차를 열어 주세요.
      </p>
      <div className="open-cards">
        <section className="card open-card" aria-labelledby="round-prizes-title">
          <div className="open-card-head">
            <h2 id="round-prizes-title" className="section-title">
              제{round}회차 상품
            </h2>
            <p className="open-card-sum">
              {count(prizes.length)}종 · 캡슐 {count(total)}개
            </p>
            <Link
              id="round-edit-prizes"
              to={`${ROUTES.round.path}?edit`}
              replace
              className="button button--line open-edit"
              aria-describedby={boxReason ? 'round-prizes-error' : undefined}
            >
              상품·수량 고치기
            </Link>
          </div>
          {boxReason && (
            <p id="round-prizes-error" className="field-error">
              {boxReason}
            </p>
          )}
          <p>
            {same ? '지난 회차와 같은 구성이에요.' : '지난 회차와 다른 구성이에요.'}
            {emptied > 0 && ` 지난 회차에 남은 캡슐 ${count(emptied)}개는 비우고 새로 채워요.`}
          </p>
          {!same && (
            <div>
              <ConfirmButton
                label="지난 구성으로 되돌리기"
                title="지난 회차의 구성으로 되돌릴까요?"
                text={`제${last.round}회차의 상품과 수량이 다시 채워지고, 지금 고친 내용은 사라져요.`}
                action="되돌리기"
                onConfirm={() => {
                  const saved = update((s) => (s.box ? { ...s, prizes: s.box.prizes } : s))
                  if (saved) onDone('지난 회차의 구성으로 되돌렸어요.')
                  return saved
                }}
              />
            </div>
          )}
          {prizes.length === 0 ? (
            <p className="open-empty">아직 상품이 없어요.</p>
          ) : (
            <>
              {/* 수량을 늘렸거나 새 상품을 넣었으면 나간 만큼으로는 모자란다. 모두 새 상품이면 '나감'이 없다 [제안] */}
              <p className="box-summary-hint">
                {same
                  ? '지난 회차에 나간 만큼 다시 준비해 주세요.'
                  : `${prizes.some((p) => goneCount(last, p.name) !== null) ? '‘나감’은 지난 회차에 나간 개수예요. ' : ''}새로 넣을 개수만큼 준비됐는지 확인해 주세요.`}
              </p>
              <BoxSummary prizes={prizes} last={last} />
            </>
          )}
        </section>

        <div className="open-side">
          <section className="card open-card" aria-labelledby="round-setup-title">
            <div className="open-card-head">
              <h2 id="round-setup-title" className="section-title">
                미션과 달성 점수
              </h2>
              <Link
                id="round-edit-setup"
                to={ROUTES.missions.path}
                replace
                className="button button--line open-edit"
                aria-label="미션과 달성 점수 고치기"
                aria-describedby={setupReason ? 'round-setup-error' : undefined}
              >
                고치기
              </Link>
            </div>
            {setupReason && (
              <p id="round-setup-error" className="field-error">
                {setupReason}
              </p>
            )}
            <dl className="summary-list">
              <div>
                <dt>시작 점수</dt>
                <dd>
                  {isValidScore(setup.basePerPerson)
                    ? `${setup.scoreGuide.trim()} 1인당 ${count(setup.basePerPerson)}점 이상`.trim()
                    : '고쳐야 해요'}
                </dd>
              </div>
              <ScoreRulesSummary rules={setup.scoreRules} />
              <div>
                <dt>기본 뽑기권</dt>
                <dd>1인당 {count(setup.baseDraws)}장</dd>
              </div>
              <div>
                <dt>미션</dt>
                <dd>
                  {count(setup.missions.length)}개
                  {setup.missions.length > 0 && (
                    <span className="summary-sub">
                      사이드 {count(side)} · 히든 {count(setup.missions.length - side)}
                    </span>
                  )}
                </dd>
              </div>
              <NoticeSummary notice={setup.notice} />
            </dl>
            {inProgress > 0 && (
              <p className="card-note">
                아직 뽑지 않은 {count(inProgress)}팀은 미션을 바꿔도 신청할 때의 미션과 달성 점수로 확인해요.
              </p>
            )}
          </section>
        </div>
      </div>

      <p className="open-warning">
        열면 제{round}회차의 상품과 수량을 바꿀 수 없어요. 아무도 뽑기 전에는 열기를 취소할 수 있어요.
      </p>
      <div className="action-bar">
        <p className="action-total">
          캡슐 <strong>{count(total)}개</strong>
        </p>
        <button
          type="button"
          className="button button--accent action-next"
          aria-describedby={reason ? 'next-reason' : undefined}
          onClick={(e) => isFirstPress(e) && open()}
        >
          제{round}회차 이대로 열기
        </button>
        {reason && (
          <p id="next-reason" className="action-reason" role={saveFailed ? 'alert' : undefined}>
            {reason}
          </p>
        )}
      </div>
    </>
  )
}

/** 새 회차에 넣을 상품과 수량을 고치는 화면. 지난 회차의 구성에서 시작한다 */
function EditPrizes({ round }: { round: number }) {
  const navigate = useNavigate()
  return (
    <section className="page-with-bar">
      <h1 className="page-title">제{round}회차 상품 고치기</h1>
      <p className="page-note">매장에 준비한 상품과 수량에 맞게 고쳐 주세요. 적는 대로 이 기기에 저장돼요.</p>
      <PrizeEditor nextLabel="구성 확인하기" onNext={() => void navigate(ROUTES.round.path, { replace: true })} />
    </section>
  )
}
