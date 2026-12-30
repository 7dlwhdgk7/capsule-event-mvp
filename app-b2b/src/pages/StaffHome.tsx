import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { CloseDay, ClosingNotice } from '../components/ClosingDay'
import { ConfirmButton } from '../components/ConfirmButton'
import { Fold } from '../components/Fold'
import { PrepareSteps } from '../components/PrepareSteps'
import { inUseText } from '../components/inUseText'
import { isNewTeam } from '../components/newTeam'
import { SECOND_PRESS_MS, isFirstPress } from '../components/press'
import { startedText } from '../components/startedText'
import { byLane, laneName, needsTime, signedUp, timeText } from '../components/teamName'
import { useClaim } from '../components/useClaim'
import { useNow } from '../components/useNow'
import { useTeamName } from '../components/useTeamName'
import { countByGrade, fullRemaining } from '../domain/capsule'
import { isPastShift, reopenJoin } from '../domain/closing'
import { dayStart, isBeforeToday } from '../domain/day'
import {
  canAddMissed,
  drawingEntry,
  earlyTimes,
  isReplaced,
  pauseEvent,
  replacedTeam,
  resumeEvent,
  postponeDrawing,
  startDrawing,
  stopDrawing,
  ticketsLeft,
  undoAccept,
  voidTickets,
} from '../domain/entry'
import { giveRows, justFinished, notGivenCount } from '../domain/payout'
import type { AppState, Entry, EventStatus } from '../domain/types'
import { isOnlyPreparing, ownerLinks, staffTitle } from '../ownerWork'
import { ROUTES, checkPath, missedPath, prizesPath } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { isOpeningAll, readInUse, useInUse, useOpening } from '../storage/inUse'
import { useShownBox, useShownDrawing, useShownStatus } from '../storage/useShownStatus'

const SAVE_FAILED = '저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.'

/** 멈추려는 사이에 볼러가 마지막 1등을 뽑았다. 무엇이 나왔는지는 볼러가 열 때까지 말하지 않는다 */
const NOT_PAUSED = '볼러가 캡슐을 여는 중이라 지금은 멈추지 못했어요. 다 연 뒤에 다시 확인해 주세요.'
/** 취소하려는 사이에 볼러가 한꺼번에 뽑았다. 몇 장이 남았는지로 무엇이 나왔는지 드러나므로, 다 열 때까지 그대로 둔다 [제안] */
const NOT_VOIDED = '볼러가 캡슐을 여는 중이라 지금은 취소하지 못했어요. 다 연 뒤에 다시 확인해 주세요.'

/** 뽑기를 시작할 수 없는 때의 안내. 접수와 성공 확인은 그때도 할 수 있다 [제안] */
const NOTICE: Record<Exclude<EventStatus, 'open'>, string> = {
  preparing: '이벤트가 열려 있지 않아요. 접수와 성공 확인은 할 수 있고, 뽑기는 이벤트를 연 뒤에 시작해요.',
  paused: '이벤트가 멈춰 있어요. 접수와 성공 확인은 할 수 있고, 뽑기는 다시 시작한 뒤에 할 수 있어요.',
  'awaiting-round': '1등이 모두 나왔어요. 사장님에게 새 회차 확인을 요청해 주세요. 접수와 성공 확인은 할 수 있고, 뽑기는 새 회차를 연 뒤에 시작해요.',
}

// 직원 화면 (B-06·B-09·B-16, Task 9-2·11): 팀을 묶음으로 보여 주고, 팀을 누르면 접수, 성공 확인, 상품 지급이 열린다.
// 접수한 팀은 레인 번호로 부른다 [확정 2026-12-30]. 뽑기 대기는 레인 옆 버튼으로 이 화면에서 바로 시작한다 [확정 2026-12-29].
// 볼러용 화면에서 신청한 팀은 바로 접수 대기에 '새 신청'으로 나타난다. 저절로 열지는 않는다 [확정 2026-12-29].
export default function StaffHome() {
  const { state } = useAppState()
  const { entries } = state
  const status = useShownStatus()
  const now = useNow()
  const nameOf = useTeamName()
  // 접수·저장·취소를 마치고 돌아왔을 때의 결과 한 줄. 새로고침하면(POP) 지난 일이 방금 한 일처럼 다시 나오지 않게 읽지 않는다
  const moved = useLocation().state as { done?: unknown; undo?: unknown } | null
  const done: unknown = useNavigationType() === 'POP' ? undefined : moved?.done
  const [message, setMessage] = useState('')
  const messageRef = useRef<HTMLParagraphElement>(null)
  // 처음부터 글이 든 칸은 화면 읽기 프로그램이 읽지 않는다. 빈 칸을 먼저 두고 조금 뒤에 채운다
  useEffect(() => {
    if (typeof done !== 'string') return
    const timer = setTimeout(() => setMessage(done), 100)
    return () => clearTimeout(timer)
  }, [done])

  // 하루 종일 켜 두는 화면이다. 어젯밤에 한 일의 알림이 아침에 방금 한 일처럼 남아 있지 않게 거둔다 [제안]
  const today = dayStart(now)
  const [messageDay, setMessageDay] = useState(today)
  if (messageDay !== today) {
    setMessageDay(today)
    setMessage('')
  }

  /** 한 일을 맨 위에 한 줄로 알린다. 누른 버튼이 칸과 함께 사라지므로 키보드 위치도 옮긴다 */
  const report = (text: string) => {
    setMessage(text)
    messageRef.current?.focus()
  }

  /** '나중에 이어 뽑기'를 누른 팀. 마지막 1등이 나와 이미 뽑기 대기로 간 팀도, 볼러가 다 열 때까지는 다른 팀처럼 방금 미룬 것으로 보인다 */
  const [putOff, setPutOff] = useState<number | null>(null)
  const shown = useShownDrawing()
  const drawing = shown?.status === 'ready' && shown.no === putOff ? undefined : shown
  /** 남은 장수를 취소할지 읽는 중인 팀. 그사이 볼러가 다 뽑아도 창을 남겨, 누르면 취소할 것이 없다고 알린다 */
  const [voiding, setVoiding] = useState<Entry | null>(null)
  const drawingCard = drawing ?? voiding
  // 다 뽑았지만 볼러가 아직 열지 않은 팀. 열 때까지는 뽑는 중으로 두고, 무엇이 나왔는지 드러내지 않는다 [제안]
  const openingNo = useOpening()
  const opening = openingNo !== drawing?.no ? entries.find((e) => e.no === openingNo) : undefined
  // 마지막 1등이 나와 보관된 것과 구별한다. 무엇이 나왔는지는 다 열 때까지 드러내지 않는다
  const postponed = opening?.status === 'ready' && (state.status === 'open' || opening.no === putOff)
  /** 이 화면에서 뽑기를 시작하고 알린 말 */
  const [startText, setStartText] = useState('')
  // 뽑기를 시작했다는 알림은 그 팀이 끝나면 거둔다. 이 화면은 하루 종일 켜 두므로 지난 말이 남아 있으면 헷갈린다
  const drawingNo = drawing?.no ?? opening?.no ?? null
  const [seenNo, setSeenNo] = useState(drawingNo)
  if (seenNo !== drawingNo) {
    setSeenNo(drawingNo)
    if (drawingNo === null) {
      setPutOff(null)
      // 앞 팀을 취소하며 접수했다는 말은 남긴다. 잘못 눌렀을 때 되돌리는 버튼이 그 옆에 있다
      const past = [startText, NOT_PAUSED, NOT_VOIDED, ...(moved?.undo === undefined ? [done] : [])]
      if (past.includes(message)) setMessage('')
    }
  }
  // 방금 다 뽑은 팀. '뽑는 중'이 있던 자리에서 바로 상품을 줄 수 있게 한다 [확정 2026-12-29]
  const ended = openingNo === null ? justFinished(state, now) : undefined
  const [endedNo, setEndedNo] = useState(ended?.no)
  const [endedText, setEndedText] = useState('')
  if (ended?.no !== endedNo) {
    setEndedNo(ended?.no)
    // 앞 팀의 상품이 남은 채 다음 팀이 한 장도 뽑지 않고 멈추면 앞 팀이 다시 보인다. 그때는 방금 마쳤다고 읽지 않는다
    if (ended && ended.no === seenNo) {
      const kept = ticketsLeft(ended)
      setEndedText(
        kept > 0
          ? `${nameOf(ended)}의 뽑기가 멈췄어요. 남은 뽑기 ${kept}장은 뽑기 대기로 옮겼어요.`
          : `${nameOf(ended)}이 뽑기를 마쳤어요.`,
      )
    }
  }
  const claim = useClaim()
  // 뽑는 팀이 있거나 이벤트가 멈춰 있으면 맨 위에 이미 적혀 있다
  const inUse = inUseText(useInUse(), state, now)
  const free = status === 'open' && !drawing
  const wait = free ? inUse : null
  // 뽑거나 캡슐을 여는 중인 팀은 '뽑는 중' 칸에만 보인다. 접수하기 전에는 신청한 순서, 그 뒤에는 레인 순서로 [제안]
  const isUp = (e: Entry) => e === drawing || e === opening
  const listOf = (group: Entry['status']) => entries.filter((e) => e.status === group && !isUp(e)).sort(byLane(now))
  const waiting = listOf('waiting')
  const ready = listOf('ready')
  const bowling = listOf('bowling')
  // 줄 상품이 남은 팀 [확정 2026-12-21]. 남은 장수를 보관한 팀은 뽑기 대기에도 함께 보인다
  const toGive = entries
    .filter((e) => !isUp(e) && notGivenCount(state, e.no) > 0)
    .sort(byLane(now))
  // 상품까지 모두 준 팀만 끝난 팀으로 내려간다
  const finished = entries
    .filter((e) => (e.status === 'done' || e.status === 'cancelled') && !isUp(e) && !toGive.includes(e))
    .sort((a, b) => b.no - a.no)
  const isToday = (e: Entry) => !isBeforeToday(e.createdAt, now)
  const notOpened = isOnlyPreparing(state)

  /** 신청한 시각은 레인 번호만으로 어느 팀인지 모를 때만 적는다 */
  const timeOf = (e: Entry) => (e.lane === undefined || needsTime(state, e, now) ? timeText(e.createdAt, now) : undefined)

  return (
    <div className="page-stack staff-page">
      <h1 className="page-title">{staffTitle(state)}</h1>
      {notOpened && <p className="page-lead">차례대로 정하고 이벤트를 열어 주세요.</p>}
      {/* 비어 있어도 화면에 두어야 글이 생길 때 화면 읽기 프로그램이 읽어 준다 */}
      <div className="staff-message">
        <p ref={messageRef} className="open-feedback" role="status" tabIndex={-1}>
          {message}
        </p>
        {message !== '' && message === done && <UndoAccept no={moved?.undo} onDone={report} />}
      </div>
      <p className="sr-only" aria-live="polite">
        {endedText}
      </p>

      {!notOpened && <EventState drawing={drawing} onDone={report} />}
      <ClosingNotice onDone={report} />
      {drawingCard && (
        <Drawing
          entry={drawingCard}
          onAsk={(asking) => setVoiding(asking ? drawingCard : null)}
          onPostpone={() => setPutOff(drawingCard.no)}
          onDone={report}
        />
      )}
      {opening && !drawingCard && (
        <section className="card staff-drawing" aria-labelledby="staff-opening-title">
          <h2 id="staff-opening-title" className="section-title">
            {nameOf(opening)} 뽑는 중
          </h2>
          <p>볼러용 화면에서 캡슐을 열고 있어요.</p>
          {/* 뽑기를 미룬 팀은 자리에 없을 수 있다. 다 열면 이 칸과 함께 사라진다 */}
          {postponed && <p>팀이 자리에 없으면 대신 열어 주세요. 다 열어야 다음 팀이 시작할 수 있어요.</p>}
        </section>
      )}
      {ended && !drawingCard && <Ended entry={ended} />}
      {claim && <Claiming key={claim.no} entry={claim} />}

      {notOpened ? (
        <PrepareSteps />
      ) : (
        <>
          {/* 네 묶음을 한 화면에 모두 보여 준다 [확정 2026-12-21]. 카운터에 와 있는 팀이 먼저, 치는 중이라 할 일이 없는 팀이 마지막 [확정 2026-12-29] */}
          <div className="staff-groups">
            <Group id="waiting" title="접수 대기" empty="접수할 팀이 없어요." teams={waiting.length}>
              {/* 접수하기 전에는 부를 레인 번호가 없다. 볼러용 화면에도 같은 인원과 시각이 떠 있다 */}
              {waiting.map((e) => (
                <TeamLink key={e.no} entry={e} to={checkPath(e.no)} isNew={isNewTeam(e, now)}>
                  {timeText(e.createdAt, now)}
                </TeamLink>
              ))}
            </Group>
            <Group
              id="ready"
              title="뽑기 대기"
              empty="뽑기를 기다리는 팀이 없어요."
              teams={ready.length}
              note={wait && `${wait.why} 아직 시작할 수 없어요. ${wait.when} 시작해 주세요.`}
            >
              {ready.map((e) => (
                <ReadyTeam
                  key={e.no}
                  entry={e}
                  time={timeOf(e)}
                  canStart={free && !wait}
                  onStarted={(text) => {
                    setStartText(text)
                    report(text)
                  }}
                />
              ))}
            </Group>
            <Group id="prizes" title={ROUTES.prizes.title} empty="줄 상품이 없어요." teams={toGive.length}>
              {toGive.map((e) => (
                <TeamLink key={e.no} entry={e} to={prizesPath(e.no)} time={timeOf(e)}>
                  {notGivenCount(state, e.no)}개 남음
                </TeamLink>
              ))}
            </Group>
            <Group id="bowling" title="볼링 중" empty="볼링을 치는 팀이 없어요." teams={bowling.length}>
              {bowling.map((e) => (
                <TeamLink
                  key={e.no}
                  entry={e}
                  to={checkPath(e.no)}
                  time={timeOf(e)}
                  // 볼링 중에 확인받은 히든 미션 [확정 2026-12-29]
                  note={earlyTimes(e) > 0 ? `히든 ${earlyTimes(e)}번` : ''}
                >
                  {e.lane !== undefined && `${e.players.length}명`}
                </TeamLink>
              ))}
            </Group>
          </div>
          {/* 어제까지 온 팀은 오늘 온 팀과 섞이지 않게 따로 접어 둔다 [제안] */}
          <Finished title="끝난 팀" teams={finished.filter(isToday)} now={now} />
          <Finished title="어제까지 끝난 팀" teams={finished.filter((e) => !isToday(e))} now={now} past />
          <CloseDay drawing={drawing} onDone={report} />
        </>
      )}

      {/* 이벤트를 연 뒤에도 펼쳐 둔다 [확정 2026-12-29] */}
      {status !== 'preparing' && (
        <nav className="link-group" aria-label="사장님 일">
          <h2 className="section-title">사장님 일</h2>
          <ul className="link-grid">
            {ownerLinks(state, status).map((r) => (
              <li key={r.path}>
                <Link to={r.path} replace>
                  {r.title}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      {/* 열기를 취소했고 신청한 팀이 남아 있다. 팀을 먼저 두고, 다시 열기까지 할 일은 그 아래에 */}
      {status === 'preparing' && !notOpened && (
        <section className="link-group" aria-labelledby="prepare-title">
          <h2 id="prepare-title" className="section-title">
            이벤트 다시 열기
          </h2>
          <PrepareSteps heading="h3" />
        </section>
      )}
    </div>
  )
}

/**
 * 방금 한 접수를 되돌린다 [제안]. 그 레인의 앞 팀을 취소하며 접수했을 때만 나온다:
 * 레인이나 팀을 잘못 눌렀으면 치고 있던 팀까지 취소되므로, 결과를 읽은 자리에서 바로 바로잡게 한다
 */
function UndoAccept({ no, onDone }: { no: unknown; onDone: (done: string) => void }) {
  const { state, update, saveFailed } = useAppState()
  const [failed, setFailed] = useState(false)
  if (failed && !saveFailed) setFailed(false) // 다시 저장이 되면 알림을 거둔다
  const entry = state.entries.find((e) => e.no === no)
  const before = entry && replacedTeam(state, entry.no)
  if (entry?.status !== 'bowling' || entry.early || !before) return null
  const isBack = (s: AppState) => s.entries.some((e) => e.no === before.no && e.status === 'bowling')
  return (
    <>
      <button
        type="button"
        className="button button--line"
        onClick={(e) => {
          if (!isFirstPress(e)) return
          let next: AppState | null = null
          const saved = update((s) => (next = undoAccept(s, entry.no)) ?? s)
          if (!saved) setFailed(true)
          else if (!next) onDone('그사이 달라진 팀이라 접수를 되돌리지 못했어요.')
          else onDone(`접수를 되돌렸어요.${isBack(next) ? ' 앞 팀도 볼링 중으로 돌아갔어요.' : ''}`)
        }}
      >
        접수 되돌리기
      </button>
      {failed && (
        <p className="field-error" role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </>
  )
}

/** 맨 위의 이벤트 상태. 여기서 잠시 멈추고 다시 시작하고 [확정 2026-12-21], 마감한 새 도전을 다시 받는다 [확정 2026-12-30] */
function EventState({
  drawing,
  onDone,
}: {
  drawing: Entry | undefined
  onDone: (done: string) => void
}) {
  const { state, update, saveFailed } = useAppState()
  const status = useShownStatus()
  const now = useNow()
  const nameOf = useTeamName()
  const isRoundOpen = status === 'open' || status === 'paused'
  /** 볼러가 여는 중인 캡슐은 아직 남은 것으로 센다 */
  const box = useShownBox()
  const [failed, setFailed] = useState(false)
  // 그 뒤에 저장이 됐으면 못 했다는 알림을 거둔다
  if (failed && !saveFailed) setFailed(false)
  // 뽑는 도중에 멈추면 볼러용 화면은 바로 첫 화면으로 간다 [확정 2026-12-21]. 남은 장수는 직원이 말로 알려 준다
  const keptText = (e: Entry | undefined, moved: '옮겨요' | '옮겼어요') =>
    e && `${nameOf(e)}의 남은 뽑기 ${ticketsLeft(e)}장은 뽑기 대기로 ${moved}.`
  const kept = keptText(drawing, '옮겨요')

  // 새 도전 마감 [확정 2026-12-30]. 열기 전에는 받을 도전이 없고, 이벤트를 새로 열면 다시 받는다
  const { joinClosedAt } = state
  const isJoinClosed = joinClosedAt !== undefined && status !== 'preparing'
  // 날이 바뀌어도 저절로 받지 않는다. 잊고 지나가면 하루 종일 도전하는 팀이 없으므로 아침에는 크게 알린다 [제안]
  const isStillClosed = isJoinClosed && isPastShift(state, joinClosedAt, now)
  const reopen = () => {
    if (!update((s) => reopenJoin(s) ?? s)) setFailed(true)
    else if (status === 'open') onDone('새 도전을 다시 받아요.')
    else onDone(`${status === 'paused' ? '이벤트를 다시 시작하면' : '새 회차를 열면'} 새 도전도 받아요.`)
  }

  return (
    <section
      className={status === 'open' && !isStillClosed ? 'card staff-state' : 'card staff-state staff-notice'}
      aria-label="이벤트 상태"
    >
      <div className="staff-state-now">
        {status === 'open' ? <strong>이벤트 진행 중{isJoinClosed && ' · 새 도전 마감'}</strong> : <p>{NOTICE[status]}</p>}
        {isStillClosed ? (
          <p>새 도전을 마감한 그대로예요. 오늘 도전을 받으려면 ‘다시 받기’를 눌러 주세요.</p>
        ) : (
          isJoinClosed && status !== 'open' && <p>새 도전은 마감했어요.</p>
        )}
        {/* 다 나오기 전에 새 회차의 상품을 미리 준비할 수 있게 늘 보인다 [확정 2026-12-30] */}
        {box && isRoundOpen && (
          <p className="staff-state-left">
            남은 1등 <strong>{countByGrade(box.prizes, box.remaining)[1].toLocaleString('ko-KR')}</strong> /{' '}
            {countByGrade(box.prizes, fullRemaining(box.prizes))[1].toLocaleString('ko-KR')}개
          </p>
        )}
      </div>
      <div className="staff-actions">
        {isJoinClosed && (
          <button
            type="button"
            className={`button ${isStillClosed && status === 'open' ? 'button--accent' : 'button--line'}`}
            onClick={(e) => isFirstPress(e) && reopen()}
          >
            다시 받기
          </button>
        )}
        {/* 마지막 1등이 나왔어도 볼러가 열어 볼 때까지는 그대로 둔다. 버튼이나 창만 사라지면 그것으로 먼저 드러난다 */}
        {status === 'open' && (
          <ConfirmButton
            label="잠시 멈추기"
            title="이벤트를 잠시 멈출까요?"
            text={
              (kept ? `${kept} ` : '') +
              '멈춘 동안에는 도전과 뽑기를 할 수 없어요. 접수, 성공 확인, 상품 지급은 할 수 있어요.'
            }
            action="잠시 멈추기"
            onConfirm={() => {
              // 창을 읽는 사이에 볼러가 더 뽑았을 수 있어, 멈춘 순간의 장수를 알린다. 마지막 1등이 나왔으면 멈추지 않는다
              let result = ''
              const saved = update((s) => {
                const next = pauseEvent(s)
                if (!next) {
                  if (s.status === 'awaiting-round') result = NOT_PAUSED
                  return s
                }
                const keptNow = keptText(drawingEntry(s), '옮겼어요')
                result = keptNow ? `이벤트를 멈췄어요. ${keptNow} 볼러에게 남은 장수를 알려 주세요.` : '이벤트를 멈췄어요.'
                return next
              })
              if (saved && result) onDone(result)
              return saved
            }}
          />
        )}
        {status === 'paused' && (
          <button
            type="button"
            className="button button--accent"
            onClick={(e) => {
              if (!isFirstPress(e)) return
              const waiting = state.entries.some((entry) => entry.status === 'ready')
              if (update((s) => resumeEvent(s) ?? s)) {
                onDone(`이벤트를 다시 시작했어요.${waiting ? ' 뽑기 대기 팀부터 이어서 뽑아 주세요.' : ''}`)
              } else setFailed(true)
            }}
          >
            다시 시작
          </button>
        )}
        {/* 사장님이 자리에 없으면 직원이 전화로 확인받고 바로 열 수 있다 [확정 2026-12-22] */}
        {status === 'awaiting-round' && (
          <Link to={ROUTES.round.path} replace className="button button--accent">
            {ROUTES.round.title}
          </Link>
        )}
      </div>
      {failed && (
        <p className="field-error" role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </section>
  )
}

/** 상품까지 모두 준 팀과 취소한 팀. 같은 레인의 팀이 여럿이라 신청한 시각을 늘 적는다. 없으면 두지 않는다 */
function Finished({
  title,
  teams,
  now,
  past = false,
}: {
  title: string
  teams: readonly Entry[]
  now: number
  /** 어제까지 온 팀인지. 뽑기권은 그날까지만 쓸 수 있으므로 다시 열어 고치지 않고 [확정 2026-12-21], 준 기록만 본다 */
  past?: boolean
}) {
  if (teams.length === 0) return null
  /** 무엇으로 끝났고, 누르면 무엇을 할 수 있는지 */
  const resultOf = (e: Entry): { text: string; to?: string } => {
    // 언제 주었는지 다시 보거나, 잘못 누른 지급을 취소한다
    if (e.drawn > 0) return { text: `${resultText(e)} · 모두 지급`, to: prizesPath(e.no) }
    // 다음 팀을 접수하며 취소한 팀은 볼링을 마치고 늦게 왔을 수 있다
    if (e.status === 'cancelled') return isReplaced(e) && !past ? { text: '취소 · 확인하기', to: checkPath(e.no) } : { text: e.lane === undefined ? '접수 전 취소' : '취소' }
    // 한 장도 뽑지 않고 끝난 팀은 다시 열어 고칠 수 있다
    return past ? { text: resultText(e) } : { text: `${resultText(e)} · 고치기`, to: checkPath(e.no) }
  }
  return (
    <section className="card" aria-label={title}>
      <Fold heading title={`${title} ${teams.length}팀`}>
        <ul className="entry-list entry-list--wide">
          {teams.map((e) => {
            const { text, to } = resultOf(e)
            return (
              <TeamLink key={e.no} entry={e} to={to} time={timeText(e.createdAt, now)}>
                {text}
              </TeamLink>
            )
          })}
        </ul>
      </Fold>
    </section>
  )
}

/** 팀 묶음 하나. 팀이 없으면 없다고 알린다 */
function Group({
  id,
  title,
  empty,
  teams,
  note,
  children,
}: {
  id: string
  title: string
  empty: string
  teams: number
  /** 이 묶음의 팀을 지금 어떻게 할 수 없는지. 팀이 있을 때만 보인다 */
  note?: string | null | false
  children: ReactNode
}) {
  return (
    <section className={`card staff-group staff-group--${id}`} aria-labelledby={`staff-${id}`}>
      <h2 id={`staff-${id}`} className="section-title">
        {title} <span className="staff-count">{teams}팀</span>
      </h2>
      {teams > 0 && note && <p className="group-note">{note}</p>}
      {teams === 0 ? <p className="staff-empty">{empty}</p> : <ul className="entry-list">{children}</ul>}
    </section>
  )
}

/** 묶음 속의 팀 하나: 레인 번호를 크게, 인원이나 장수는 옆에. 접수하기 전이면 레인 대신 인원을 크게 */
function TeamText({ entry, time, children }: { entry: Entry; time?: string; children: ReactNode }) {
  return (
    <>
      <strong>{laneName(entry)}</strong> <span>{children}</span>
      {time && (
        <>
          {' '}
          {/* 날짜까지 적혀 두 줄이 되어도 "오후 / 9:20"으로 끊기지 않게 붙임 빈칸을 쓴다 */}
          <span className="entry-time">{time.replace(/(오전|오후) /, '$1\u00a0')} 신청</span>
        </>
      )}
    </>
  )
}

function TeamLink({
  entry,
  to,
  time,
  isNew = false,
  note = isNew ? '새 신청' : '',
  children,
}: {
  entry: Entry
  /** 누르면 갈 곳. 할 수 있는 일이 없으면 비운다 */
  to?: string
  /** 신청한 시각. 어느 팀인지 가를 때만 적는다 */
  time?: string
  isNew?: boolean
  /** 이름 아래 한 줄 더 */
  note?: string
  children: ReactNode
}) {
  const text = (
    <>
      <TeamText entry={entry} time={time}>
        {children}
      </TeamText>
      {note && (
        <>
          {' '}
          <em className="entry-new">{note}</em>
        </>
      )}
    </>
  )
  return (
    <li>
      {to === undefined ? (
        <p className="entry-link entry-link--static">{text}</p>
      ) : (
        <Link to={to} replace className={isNew ? 'entry-link entry-link--new' : 'entry-link'}>
          {text}
        </Link>
      )}
    </li>
  )
}

/** 뽑기를 기다리는 팀. 레인 번호를 누르면 성공 확인을 고치고, 옆의 버튼으로 바로 시작한다 [확정 2026-12-29] */
function ReadyTeam({
  entry,
  time,
  canStart,
  onStarted,
}: {
  entry: Entry
  time?: string
  /** 지금 볼러용 화면에서 뽑을 수 있는지. 다른 팀이 뽑거나 고르는 중이면 버튼을 두지 않는다 */
  canStart: boolean
  onStarted: (text: string) => void
}) {
  const { update, saveFailed } = useAppState()
  const name = useTeamName()(entry)
  const [failed, setFailed] = useState(false)
  if (failed && !saveFailed) setFailed(false) // 다시 저장이 되면 알림을 거둔다
  const { no, drawn } = entry
  const left = ticketsLeft(entry)
  // 뽑다가 멈춘 팀은 이어서 뽑는다
  const text = drawn > 0 ? '이어서 뽑기' : '뽑기 시작'
  // 앞 팀이 막 끝나면 레인 번호가 있던 자리에 버튼이 나온다. 레인을 누르려던 손이 닿아 시작되지 않게 잠깐 받지 않는다
  const couldStart = useRef(canStart)
  const shownAt = useRef(-Infinity)
  useEffect(() => {
    if (canStart && !couldStart.current) shownAt.current = performance.now()
    couldStart.current = canStart
  }, [canStart])
  const start = () => {
    if (performance.now() - shownAt.current < SECOND_PRESS_MS) return
    // 방금 볼러가 고르기 시작했으면 까닭이 곧 이 묶음에 나온다
    if (readInUse()) return
    let after: Entry | undefined
    const saved = update((s) => {
      const next = startDrawing(s, no)
      after = next?.entries.find((e) => e.no === no)
      return next ?? s
    })
    if (!saved) setFailed(true)
    else if (after) onStarted(startedText(name, after))
  }
  return (
    <li className="ready-row">
      <Link to={checkPath(no)} replace className="entry-link">
        <TeamText entry={entry} time={time}>
          {left}장
        </TeamText>
      </Link>
      {canStart && (
        <button type="button" className="button" aria-label={`${name} ${left}장 ${text}`} onClick={(e) => isFirstPress(e) && start()}>
          {text}
        </button>
      )}
      {failed && (
        <p className="field-error" role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </li>
  )
}

/** 지금 볼러용 화면에서 뽑고 있는 팀 */
function Drawing({
  entry,
  onAsk,
  onPostpone,
  onDone,
}: {
  entry: Entry
  onAsk: (asking: boolean) => void
  onPostpone: () => void
  onDone: (done: string) => void
}) {
  const { state, update, saveFailed } = useAppState()
  const now = useNow()
  const navigate = useNavigate()
  const name = useTeamName()(entry)
  const [failed, setFailed] = useState(false)
  if (failed && !saveFailed) setFailed(false) // 다시 저장이 되면 알림을 거둔다
  const { no, drawn } = entry
  const left = ticketsLeft(entry)
  /** 시작한 뽑기를 물린다. 그사이 볼러가 한 장을 뽑았으면 물리지 않고, 카드가 곧 뽑는 모습으로 바뀐다 */
  const takeBack = (then: () => void) => {
    let stopped = false
    const saved = update((s) => {
      const next = stopDrawing(s, no)
      stopped = next !== null
      return next ?? s
    })
    if (!saved) setFailed(true)
    else if (stopped) then()
  }
  const postpone = () => {
    // 누르는 순간 볼러가 더 뽑았을 수 있어, 옮긴 장수를 알린다
    let kept = 0
    const saved = update((s) => {
      const next = postponeDrawing(s, no)
      const team = s.entries.find((e) => e.no === no)
      // 그 순간 마지막 1등이 나왔으면 이미 뽑기 대기로 옮겨져 있다. 그때도 남은 장수를 알린다
      if (team) kept = ticketsLeft(team)
      return next ?? s
    })
    if (!saved) return setFailed(true)
    onPostpone()
    onDone(kept > 0 ? `${name}의 남은 뽑기 ${kept}장을 뽑기 대기로 옮겼어요.` : `그사이 ${name}이 모두 뽑아 남은 뽑기가 없어요.`)
  }

  return (
    <section className="card staff-drawing" aria-labelledby="staff-drawing-title">
      <h2 id="staff-drawing-title" className="section-title">
        {name} 뽑는 중
      </h2>
      <p>
        남은 뽑기 <strong>{left}장</strong>
        {drawn > 0 && ` · ${drawn}장 뽑음`}
      </p>
      {/* 볼러가 아직 뽑기권 안내를 읽고 있을 수 있다. 이때는 성공 확인을 고칠 수 있다 */}
      <p>{drawn === 0 ? '아직 뽑지 않았어요.' : '볼러용 화면에서 뽑고 있어요.'}</p>
      <div className="staff-actions">
        {/* 다른 팀을 눌러 시작했거나, 장수가 틀렸을 때 [제안]. 한 장이라도 뽑으면 되돌릴 수 없다 */}
        {drawn === 0 && (
          <>
            <button
              type="button"
              className="button button--line"
              onClick={(e) => isFirstPress(e) && takeBack(() => onDone(`${name}을 뽑기 대기로 되돌렸어요.`))}
            >
              뽑기 대기로 되돌리기
            </button>
            <button
              type="button"
              className="button button--line"
              onClick={(e) => isFirstPress(e) && takeBack(() => void navigate(checkPath(no), { replace: true }))}
            >
              성공 확인 고치기
            </button>
          </>
        )}
        {/* 뽑다가 자리를 비운 팀 때문에 다음 팀이 기다리지 않게 [확정 2026-12-29]. 다시 시작할 수 있으므로 확인 창은 없다 */}
        {drawn > 0 && (
          <button type="button" className="button button--line" onClick={(e) => isFirstPress(e) && postpone()}>
            나중에 이어 뽑기
          </button>
        )}
        {canAddMissed(state, entry, now) && (
          <Link to={missedPath(no)} replace className="button button--line">
            빠진 성공 더하기
          </Link>
        )}
        <ConfirmButton
          label={`남은 ${left}장 취소`}
          title={`${name}의 남은 ${left}장을 취소할까요?`}
          text={
            drawn > 0
              ? `이미 뽑은 상품 ${drawn}개는 그대로 남아요. 취소한 뽑기권은 되살릴 수 없어요. 팀이 돌아와 뽑을 거라면 닫고 ‘나중에 이어 뽑기’를 눌러 주세요.`
              : // 어제 온 팀은 기록만 보이는 '어제까지 끝난 팀'으로 간다
                `${name}은 한 장도 뽑지 않고 끝나요. ${isBeforeToday(entry.createdAt, now) ? '취소한 뽑기권은 되살릴 수 없어요.' : '잘못 취소했다면 ‘끝난 팀’에서 고칠 수 있어요.'}`
          }
          action={`${left}장 취소하기`}
          danger
          onAsk={onAsk}
          onConfirm={() => {
            // 창을 읽는 사이에 볼러가 더 뽑았을 수 있어, 취소한 순간의 장수를 알린다
            let voided = 0
            let opening = false
            const saved = update((s) => {
              opening = isOpeningAll(readInUse(), no)
              const next = opening ? null : voidTickets(s, no)
              const team = s.entries.find((e) => e.no === no)
              if (next && team) voided = ticketsLeft(team)
              return next ?? s
            })
            if (saved && opening) onDone(NOT_VOIDED)
            else if (saved) {
              onDone(voided > 0 ? `${name}의 남은 뽑기권 ${voided}장을 취소했어요.` : `그사이 ${name}이 모두 뽑아 취소할 뽑기권이 없어요.`)
            }
            return saved
          }}
        />
      </div>
      {failed && (
        <p className="field-error" role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </section>
  )
}

/**
 * 볼러용 화면에서 인증을 기다리는 팀 [확정 2026-12-29]. 앞 팀이 방금 끝난 칸 아래에 둔다: 누르려던 것이 밀리지 않게.
 * 같은 레인을 쓴 다른 팀이 잘못 골랐을 수 있어, 언제 신청한 몇 명인지도 적는다 [제안].
 * 막 나온 버튼이라 다른 팀을 누르려던 손이 닿을 수 있어 잠깐 받지 않는다
 */
function Claiming({ entry }: { entry: Entry }) {
  const name = useTeamName()(entry)
  const now = useNow()
  const shownAt = useRef(-Infinity)
  useEffect(() => {
    shownAt.current = performance.now()
  }, [])
  return (
    <section className="card staff-drawing" aria-labelledby="staff-claim-title">
      <h2 id="staff-claim-title" className="section-title">
        {name}이 인증을 기다려요
      </h2>
      <p>
        {entry.lane !== undefined && `${signedUp(entry, now)}이 `}볼러용 화면에 있어요. 달성 점수와 성공한 미션을 포스기로 확인해 주세요.
        <br />
        팀이 자리에 없으면 볼러용 화면에서 ‘처음으로’를 눌러 주세요.
      </p>
      <Link
        to={checkPath(entry.no)}
        replace
        className="button button--accent"
        onClick={(e) => performance.now() - shownAt.current < SECOND_PRESS_MS && e.preventDefault()}
      >
        {ROUTES.check.title}
      </Link>
    </section>
  )
}

/** 방금 다 뽑은 팀. 줄 상품과 1등이 나왔는지를 알리고 바로 상품 지급으로 간다 */
function Ended({ entry }: { entry: Entry }) {
  const { no } = entry
  const name = useTeamName()(entry)
  const rows = giveRows(useAppState().state, no)
  const kept = ticketsLeft(entry)
  const leftOf = (list: typeof rows) => list.reduce((sum, r) => sum + r.left, 0)
  const first = leftOf(rows.filter((r) => r.grade === 1))
  return (
    <section className="card staff-drawing" aria-labelledby="staff-ended-title">
      <h2 id="staff-ended-title" className="section-title">
        {name} 뽑기 끝
      </h2>
      <p>
        줄 상품 <strong>{leftOf(rows)}개</strong>
        {first > 0 && ` · 1등 ${first}개`}
      </p>
      {/* 1등이 모두 나와 멈춘 팀 */}
      {kept > 0 && <p>남은 뽑기 {kept}장은 새 회차에서 이어서 뽑아요.</p>}
      <Link to={prizesPath(no)} replace className="button button--accent">
        {ROUTES.prizes.title}
      </Link>
    </section>
  )
}

/** 끝난 팀의 결과: "5장 뽑음", "1장 뽑음 · 2장 취소", "0장" */
function resultText(e: Entry): string {
  const parts = [e.drawn > 0 && `${e.drawn}장 뽑음`, e.voided > 0 && `${e.voided}장 취소`].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : '0장'
}
