import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { ConfirmButton } from '../components/ConfirmButton'
import { Fold } from '../components/Fold'
import { PrepareSteps } from '../components/PrepareSteps'
import { inUseText } from '../components/inUseText'
import { isNewNumber } from '../components/newNumber'
import { SECOND_PRESS_MS, isFirstPress } from '../components/press'
import { startedText } from '../components/startedText'
import { useClaim } from '../components/useClaim'
import { useNow } from '../components/useNow'
import { countByGrade, fullRemaining } from '../domain/capsule'
import {
  canAddMissed,
  drawingEntry,
  earlyTimes,
  leftoverTickets,
  pauseEvent,
  resumeEvent,
  postponeDrawing,
  startDrawing,
  stopDrawing,
  ticketsLeft,
  voidLeftovers,
  voidTickets,
} from '../domain/entry'
import { giveRows, justFinished, notGivenCount } from '../domain/payout'
import type { Entry, EventStatus } from '../domain/types'
import { isOnlyPreparing, ownerLinks, staffTitle } from '../ownerWork'
import { ROUTES, checkPath, missedPath, prizesPath } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { readInUse, useInUse, useOpening } from '../storage/inUse'
import { useShownBox, useShownStatus } from '../storage/useShownStatus'

const SAVE_FAILED = '저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.'

/** 멈추려는 사이에 볼러가 마지막 1등을 뽑았다. 무엇이 나왔는지는 볼러가 열 때까지 말하지 않는다 */
const NOT_PAUSED = '볼러가 캡슐을 여는 중이라 지금은 멈추지 못했어요. 다 연 뒤에 다시 확인해 주세요.'

/** 뽑기를 시작할 수 없는 때의 안내. 접수와 성공 확인은 그때도 할 수 있다 [제안] */
const NOTICE: Record<Exclude<EventStatus, 'open'>, string> = {
  preparing: '이벤트가 열려 있지 않아요. 접수와 성공 확인은 할 수 있고, 뽑기는 이벤트를 연 뒤에 시작해요.',
  paused: '이벤트가 멈춰 있어요. 접수와 성공 확인은 할 수 있고, 뽑기는 다시 시작한 뒤에 할 수 있어요.',
  'awaiting-round': '1등이 모두 나왔어요. 사장님에게 새 회차 확인을 요청해 주세요. 접수와 성공 확인은 할 수 있고, 뽑기는 새 회차를 연 뒤에 시작해요.',
}

// 직원 화면 (B-06·B-09·B-16, Task 9-2·11): 번호를 묶음으로 보여 주고, 번호를 누르면 접수, 성공 확인, 상품 지급이 열린다.
// 뽑기 대기는 번호 옆 버튼으로 이 화면에서 바로 시작한다 [확정 2026-12-29].
// 볼러용 화면에서 받은 번호는 바로 접수 대기에 '새 번호'로 나타난다. 저절로 열지는 않는다 [확정 2026-12-29].
export default function StaffHome() {
  const { state } = useAppState()
  const { entries } = state
  const status = useShownStatus()
  // 접수·저장·취소를 마치고 돌아왔을 때의 결과 한 줄. 새로고침하면(POP) 지난 일이 방금 한 일처럼 다시 나오지 않게 읽지 않는다
  const moved = useLocation().state as { done?: unknown } | null
  const done: unknown = useNavigationType() === 'POP' ? undefined : moved?.done
  const [message, setMessage] = useState('')
  const messageRef = useRef<HTMLParagraphElement>(null)
  // 처음부터 글이 든 칸은 화면 읽기 프로그램이 읽지 않는다. 빈 칸을 먼저 두고 조금 뒤에 채운다
  useEffect(() => {
    if (typeof done !== 'string') return
    const timer = setTimeout(() => setMessage(done), 100)
    return () => clearTimeout(timer)
  }, [done])

  /** 한 일을 맨 위에 한 줄로 알린다. 누른 버튼이 칸과 함께 사라지므로 키보드 위치도 옮긴다 */
  const report = (text: string) => {
    setMessage(text)
    messageRef.current?.focus()
  }

  const drawing = drawingEntry(state)
  /** 남은 장수를 취소할지 읽는 중인 번호. 그사이 볼러가 다 뽑아도 창을 남겨, 누르면 취소할 것이 없다고 알린다 */
  const [voiding, setVoiding] = useState<Entry | null>(null)
  const drawingCard = drawing ?? voiding
  // 다 뽑았지만 볼러가 아직 열지 않은 번호. 열 때까지는 뽑는 중으로 두고, 무엇이 나왔는지 드러내지 않는다 [제안]
  const openingNo = useOpening()
  const opening = openingNo !== drawing?.no ? openingNo : null
  // 마지막 1등이 나와 보관된 것과 구별한다. 무엇이 나왔는지는 다 열 때까지 드러내지 않는다
  const postponed = state.status === 'open' && entries.some((e) => e.no === opening && e.status === 'ready')
  /** 이 화면에서 뽑기를 시작하고 알린 말 */
  const [startText, setStartText] = useState('')
  // 뽑기를 시작했다는 알림은 그 팀이 끝나면 거둔다. 이 화면은 하루 종일 켜 두므로 지난 말이 남아 있으면 헷갈린다
  const drawingNo = drawing?.no ?? opening
  const [seenNo, setSeenNo] = useState(drawingNo)
  if (seenNo !== drawingNo) {
    setSeenNo(drawingNo)
    if (drawingNo === null && [done, startText, NOT_PAUSED].includes(message)) setMessage('')
  }
  // 방금 다 뽑은 팀. '뽑는 중'이 있던 자리에서 바로 상품을 줄 수 있게 한다 [확정 2026-12-29]
  const ended = openingNo === null ? justFinished(state) : undefined
  const [endedNo, setEndedNo] = useState(ended?.no)
  const [endedText, setEndedText] = useState('')
  if (ended?.no !== endedNo) {
    setEndedNo(ended?.no)
    // 앞 팀의 상품이 남은 채 다음 팀이 한 장도 뽑지 않고 멈추면 앞 팀이 다시 보인다. 그때는 방금 마쳤다고 읽지 않는다
    if (ended && ended.no === seenNo) {
      const kept = ticketsLeft(ended)
      setEndedText(
        kept > 0
          ? `${ended.no}번의 뽑기가 멈췄어요. 남은 뽑기 ${kept}장은 뽑기 대기로 옮겼어요.`
          : `${ended.no}번이 뽑기를 마쳤어요.`,
      )
    }
  }
  const now = useNow()
  const claim = useClaim()
  // 뽑는 팀이 있거나 이벤트가 멈춰 있으면 맨 위에 이미 적혀 있다
  const inUse = inUseText(useInUse())
  const free = status === 'open' && !drawing
  const wait = free ? inUse : null
  // 캡슐을 여는 중인 번호의 남은 장수는 다 연 뒤에 센다. 다른 팀의 것은 그동안에도 취소할 수 있다
  const leftover = leftoverTickets(state, opening)
  // 캡슐을 여는 중인 번호는 '뽑는 중' 칸에만 보인다
  const listOf = (group: Entry['status']) => entries.filter((e) => e.status === group && e.no !== opening)
  const waiting = listOf('waiting')
  const ready = listOf('ready')
  const bowling = listOf('bowling')
  // 줄 상품이 남은 번호 [확정 2026-12-21]. 남은 장수를 보관한 번호는 뽑기 대기에도 함께 보인다
  const toGive = entries.filter((e) => e.status !== 'drawing' && e.no !== opening && notGivenCount(state, e.no) > 0)
  // 상품까지 모두 준 번호만 끝난 번호로 내려간다
  const finished = entries
    .filter((e) => (e.status === 'done' || e.status === 'cancelled') && e.no !== opening && !toGive.includes(e))
    .sort((a, b) => b.no - a.no)
  const notOpened = isOnlyPreparing(state)

  return (
    <div className="page-stack staff-page">
      <h1 className="page-title">{staffTitle(state)}</h1>
      {notOpened && <p className="page-lead">차례대로 정하고 이벤트를 열어 주세요.</p>}
      {/* 비어 있어도 화면에 두어야 글이 생길 때 화면 읽기 프로그램이 읽어 준다 */}
      <p ref={messageRef} className="open-feedback" role="status" tabIndex={-1}>
        {message}
      </p>
      <p className="sr-only" aria-live="polite">
        {endedText}
      </p>

      {!notOpened && <EventState drawing={drawing} onDone={report} />}
      {drawingCard && <Drawing entry={drawingCard} onAsk={(asking) => setVoiding(asking ? drawingCard : null)} onDone={report} />}
      {opening !== null && !drawingCard && (
        <section className="card staff-drawing" aria-labelledby="staff-opening-title">
          <h2 id="staff-opening-title" className="section-title">
            {opening}번 뽑는 중
          </h2>
          <p>볼러용 화면에서 캡슐을 열고 있어요.</p>
          {/* 뽑기를 미룬 팀은 자리에 없을 수 있다. 다 열면 이 칸과 함께 사라진다 */}
          {postponed && <p>팀이 자리에 없으면 대신 열어 주세요. 다 열어야 다음 팀이 시작할 수 있어요.</p>}
        </section>
      )}
      {ended && !drawingCard && <Ended entry={ended} />}
      {claim && <Claiming key={claim.no} no={claim.no} />}

      {notOpened ? (
        <PrepareSteps />
      ) : (
        <>
          {/* 네 묶음을 한 화면에 모두 보여 준다 [확정 2026-12-21]. 카운터에 와 있는 팀이 먼저, 치는 중이라 할 일이 없는 팀이 마지막 [확정 2026-12-29] */}
          <div className="staff-groups">
            <Group id="waiting" title="접수 대기" empty="접수할 팀이 없어요." teams={waiting.length}>
              {waiting.map((e) => (
                <NumberLink key={e.no} no={e.no} to={checkPath(e.no)} isNew={isNewNumber(e, now)}>
                  {e.players.length}명
                </NumberLink>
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
                <ReadyNumber
                  key={e.no}
                  entry={e}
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
                <NumberLink key={e.no} no={e.no} to={prizesPath(e.no)}>
                  {notGivenCount(state, e.no)}개 남음
                </NumberLink>
              ))}
            </Group>
            <Group id="bowling" title="볼링 중" empty="볼링을 치는 팀이 없어요." teams={bowling.length}>
              {bowling.map((e) => (
                <NumberLink
                  key={e.no}
                  no={e.no}
                  to={checkPath(e.no)}
                  // 볼링 중에 확인받은 히든 미션 [확정 2026-12-29]
                  note={earlyTimes(e) > 0 ? `히든 ${earlyTimes(e)}번` : ''}
                >
                  {e.players.length}명
                </NumberLink>
              ))}
            </Group>
          </div>
          {finished.length > 0 && (
            <section className="card" aria-label="끝난 번호">
              <Fold heading title={`끝난 번호 ${finished.length}개`}>
                <ul className="entry-list entry-list--wide">
                  {finished.map((e) =>
                    e.status === 'cancelled' ? (
                      <li key={e.no}>
                        <p className="entry-link entry-link--static">
                          <strong>{e.no}번</strong> <span>취소한 번호</span>
                        </p>
                      </li>
                    ) : e.drawn === 0 ? (
                      // 한 장도 뽑지 않고 끝난 번호는 다시 열어 고칠 수 있다
                      <NumberLink key={e.no} no={e.no} to={checkPath(e.no)}>
                        {resultText(e)} · 고치기
                      </NumberLink>
                    ) : (
                      // 언제 주었는지 다시 보거나, 잘못 누른 지급을 취소한다
                      <NumberLink key={e.no} no={e.no} to={prizesPath(e.no)}>
                        {resultText(e)} · 모두 지급
                      </NumberLink>
                    ),
                  )}
                </ul>
              </Fold>
            </section>
          )}
          {leftover > 0 && <Closing tickets={leftover} opening={opening} onDone={report} />}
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
      {/* 열기를 취소했고 받은 번호가 남아 있다. 번호를 먼저 두고, 다시 열기까지 할 일은 그 아래에 */}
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

/** 맨 위의 이벤트 상태. 여기서 잠시 멈추고 다시 시작한다 [확정 2026-12-21] */
function EventState({
  drawing,
  onDone,
}: {
  drawing: Entry | undefined
  onDone: (done: string) => void
}) {
  const { state, update, saveFailed } = useAppState()
  const status = useShownStatus()
  const isRoundOpen = status === 'open' || status === 'paused'
  /** 볼러가 여는 중인 캡슐은 아직 남은 것으로 센다 */
  const box = useShownBox()
  const [failed, setFailed] = useState(false)
  // 그 뒤에 저장이 됐으면 못 했다는 알림을 거둔다
  if (failed && !saveFailed) setFailed(false)
  // 뽑는 도중에 멈추면 볼러용 화면은 바로 첫 화면으로 간다 [확정 2026-12-21]. 번호와 남은 장수는 직원이 말로 알려 준다
  const keptText = (e: Entry | undefined, moved: '옮겨요' | '옮겼어요') =>
    e && `${e.no}번의 남은 뽑기 ${ticketsLeft(e)}장은 뽑기 대기로 ${moved}.`
  const kept = keptText(drawing, '옮겨요')

  return (
    <section className={status === 'open' ? 'card staff-state' : 'card staff-state staff-notice'} aria-label="이벤트 상태">
      <div className="staff-state-now">
        {status === 'open' ? <strong>이벤트 진행 중</strong> : <p>{NOTICE[status]}</p>}
        {/* 다 나오기 전에 새 회차의 상품을 미리 준비할 수 있게 늘 보인다 [확정 2026-12-30] */}
        {box && isRoundOpen && (
          <p className="staff-state-left">
            남은 1등 <strong>{countByGrade(box.prizes, box.remaining)[1].toLocaleString('ko-KR')}</strong> /{' '}
            {countByGrade(box.prizes, fullRemaining(box.prizes))[1].toLocaleString('ko-KR')}개
          </p>
        )}
      </div>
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
              result = keptNow ? `이벤트를 멈췄어요. ${keptNow} 볼러에게 번호와 장수를 알려 주세요.` : '이벤트를 멈췄어요.'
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
              onDone(`이벤트를 다시 시작했어요.${waiting ? ' 뽑기 대기 번호부터 이어서 뽑아 주세요.' : ''}`)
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
      {failed && (
        <p className="field-error" role="alert">
          {SAVE_FAILED}
        </p>
      )}
    </section>
  )
}

/**
 * 영업을 끝낼 때: 다 뽑지 못한 뽑기권을 한꺼번에 취소한다. 뽑기권은 그날까지만 쓸 수 있다 [확정 2026-12-21].
 * 바쁜 시간에 잘못 누르지 않게 접어 둔다 [확정 2026-12-29]
 */
function Closing({
  tickets,
  opening,
  onDone,
}: {
  tickets: number
  opening: number | null
  onDone: (done: string) => void
}) {
  const { state, update } = useAppState()
  const teams = state.entries.filter((e) => e.status === 'ready' && e.no !== opening).length
  return (
    <section className="card staff-closing" aria-label="영업을 끝낼 때">
      <Fold title="영업을 끝낼 때" heading reveal>
        <p className="staff-empty">뽑기권은 그날까지만 쓸 수 있어요. 다 뽑지 못한 뽑기권을 취소해 주세요.</p>
        <ConfirmButton
          label={`남은 뽑기권 ${tickets}장 모두 취소`}
          title={`남은 뽑기권 ${tickets}장을 모두 취소할까요?`}
          text={
            `뽑기 대기 ${teams}팀의 뽑기권이에요. 오늘 영업이 끝났는지 확인해 주세요. 이미 뽑은 상품은 그대로 남아요. ` +
            '한 장이라도 뽑은 번호의 뽑기권은 되살릴 수 없고, 한 장도 뽑지 않은 번호는 ‘끝난 번호’에서 고칠 수 있어요.'
          }
          action={`${tickets}장 취소하기`}
          danger
          onConfirm={() => {
            const saved = update((s) => voidLeftovers(s, opening) ?? s)
            if (saved) onDone(`남은 뽑기권 ${tickets}장을 모두 취소했어요.`)
            return saved
          }}
        />
      </Fold>
    </section>
  )
}

/** 번호 묶음 하나. 번호가 없으면 없다고 알린다 */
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
  /** 이 묶음의 번호를 지금 어떻게 할 수 없는지. 번호가 있을 때만 보인다 */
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

function NumberLink({
  no,
  to,
  isNew = false,
  note = isNew ? '새 번호' : '',
  children,
}: {
  no: number
  to: string
  isNew?: boolean
  /** 번호 아래 한 줄 더 */
  note?: string
  children: ReactNode
}) {
  return (
    <li>
      <Link to={to} replace className={isNew ? 'entry-link entry-link--new' : 'entry-link'}>
        <strong>{no}번</strong> <span>{children}</span>
        {note && (
          <>
            {' '}
            <em className="entry-new">{note}</em>
          </>
        )}
      </Link>
    </li>
  )
}

/** 뽑기를 기다리는 번호. 번호를 누르면 성공 확인을 고치고, 옆의 버튼으로 바로 시작한다 [확정 2026-12-29] */
function ReadyNumber({
  entry,
  canStart,
  onStarted,
}: {
  entry: Entry
  /** 지금 볼러용 화면에서 뽑을 수 있는지. 다른 팀이 뽑거나 고르는 중이면 버튼을 두지 않는다 */
  canStart: boolean
  onStarted: (text: string) => void
}) {
  const { update, saveFailed } = useAppState()
  const [failed, setFailed] = useState(false)
  if (failed && !saveFailed) setFailed(false) // 다시 저장이 되면 알림을 거둔다
  const { no, drawn } = entry
  const left = ticketsLeft(entry)
  // 뽑다가 멈춘 팀은 이어서 뽑는다
  const text = drawn > 0 ? '이어서 뽑기' : '뽑기 시작'
  // 앞 팀이 막 끝나면 번호가 있던 자리에 버튼이 나온다. 번호를 누르려던 손이 닿아 시작되지 않게 잠깐 받지 않는다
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
    else if (after) onStarted(startedText(after))
  }
  return (
    <li className="ready-row">
      <Link to={checkPath(no)} replace className="entry-link">
        <strong>{no}번</strong> <span>{left}장</span>
      </Link>
      {canStart && (
        <button type="button" className="button" aria-label={`${no}번 ${left}장 ${text}`} onClick={(e) => isFirstPress(e) && start()}>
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
  onDone,
}: {
  entry: Entry
  onAsk: (asking: boolean) => void
  onDone: (done: string) => void
}) {
  const { state, update, saveFailed } = useAppState()
  const navigate = useNavigate()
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
      const now = s.entries.find((e) => e.no === no)
      // 그 순간 마지막 1등이 나왔으면 이미 뽑기 대기로 옮겨져 있다. 그때도 남은 장수를 알린다
      if (now) kept = ticketsLeft(now)
      return next ?? s
    })
    if (!saved) return setFailed(true)
    onDone(kept > 0 ? `${no}번의 남은 뽑기 ${kept}장을 뽑기 대기로 옮겼어요.` : `그사이 ${no}번이 모두 뽑아 남은 뽑기가 없어요.`)
  }

  return (
    <section className="card staff-drawing" aria-labelledby="staff-drawing-title">
      <h2 id="staff-drawing-title" className="section-title">
        {no}번 뽑는 중
      </h2>
      <p>
        남은 뽑기 <strong>{left}장</strong>
        {drawn > 0 && ` · ${drawn}장 뽑음`}
      </p>
      {/* 볼러가 아직 뽑기권 안내를 읽고 있을 수 있다. 이때는 성공 확인을 고칠 수 있다 */}
      <p>{drawn === 0 ? '아직 뽑지 않았어요.' : '볼러용 화면에서 뽑고 있어요.'}</p>
      <div className="staff-actions">
        {/* 다른 팀의 번호를 눌러 시작했거나, 장수가 틀렸을 때 [제안]. 한 장이라도 뽑으면 되돌릴 수 없다 */}
        {drawn === 0 && (
          <>
            <button
              type="button"
              className="button button--line"
              onClick={(e) => isFirstPress(e) && takeBack(() => onDone(`${no}번을 뽑기 대기로 되돌렸어요.`))}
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
        {canAddMissed(state, entry) && (
          <Link to={missedPath(no)} replace className="button button--line">
            빠진 성공 더하기
          </Link>
        )}
        <ConfirmButton
          label={`남은 ${left}장 취소`}
          title={`${no}번의 남은 ${left}장을 취소할까요?`}
          text={
            drawn > 0
              ? `이미 뽑은 상품 ${drawn}개는 그대로 남아요. 취소한 뽑기권은 되살릴 수 없어요. 팀이 돌아와 뽑을 거라면 닫고 ‘나중에 이어 뽑기’를 눌러 주세요.`
              : `${no}번은 한 장도 뽑지 않고 끝나요. 잘못 취소했다면 ‘끝난 번호’에서 고칠 수 있어요.`
          }
          action={`${left}장 취소하기`}
          danger
          onAsk={onAsk}
          onConfirm={() => {
            // 창을 읽는 사이에 볼러가 더 뽑았을 수 있어, 취소한 순간의 장수를 알린다
            let voided = 0
            const saved = update((s) => {
              const next = voidTickets(s, no)
              const now = s.entries.find((e) => e.no === no)
              if (next && now) voided = ticketsLeft(now)
              return next ?? s
            })
            if (saved) {
              onDone(voided > 0 ? `${no}번의 남은 뽑기권 ${voided}장을 취소했어요.` : `그사이 ${no}번이 모두 뽑아 취소할 뽑기권이 없어요.`)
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
 * 막 나온 버튼이라 다른 번호를 누르려던 손이 닿을 수 있어 잠깐 받지 않는다
 */
function Claiming({ no }: { no: number }) {
  const shownAt = useRef(-Infinity)
  useEffect(() => {
    shownAt.current = performance.now()
  }, [])
  return (
    <section className="card staff-drawing" aria-labelledby="staff-claim-title">
      <h2 id="staff-claim-title" className="section-title">
        {no}번이 인증을 기다려요
      </h2>
      <p>
        볼러용 화면에 있어요. 달성 점수와 성공한 미션을 포스기로 확인해 주세요.
        <br />
        팀이 자리에 없으면 볼러용 화면에서 ‘처음으로’를 눌러 주세요.
      </p>
      <Link
        to={checkPath(no)}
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
  const rows = giveRows(useAppState().state, no)
  const kept = ticketsLeft(entry)
  const leftOf = (list: typeof rows) => list.reduce((sum, r) => sum + r.left, 0)
  const first = leftOf(rows.filter((r) => r.grade === 1))
  return (
    <section className="card staff-drawing" aria-labelledby="staff-ended-title">
      <h2 id="staff-ended-title" className="section-title">
        {no}번 뽑기 끝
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

/** 끝난 번호의 결과: "5장 뽑음", "1장 뽑음 · 2장 취소", "0장" */
function resultText(e: Entry): string {
  const parts = [e.drawn > 0 && `${e.drawn}장 뽑음`, e.voided > 0 && `${e.voided}장 취소`].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : '0장'
}
