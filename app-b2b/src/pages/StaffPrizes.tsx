import { useEffect, useRef, useState } from 'react'
import type { MouseEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ConfirmButton } from '../components/ConfirmButton'
import { NoEntry } from '../components/NoEntry'
import { ignoreHeldEnter, isFirstPress } from '../components/press'
import { laneName, signedUp, timeText } from '../components/teamName'
import { useNow } from '../components/useNow'
import { useTeamName } from '../components/useTeamName'
import { isBeforeToday } from '../domain/day'
import { canAddMissed, drawsOf } from '../domain/entry'
import { givePrizes, giveRows, lastGiven, takeBack, takeBackAll } from '../domain/payout'
import type { GiveRow } from '../domain/payout'
import type { Entry } from '../domain/types'
import { ROUTES, missedPath } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { useOpening } from '../storage/inUse'

/**
 * 같은 버튼을 이 시간(밀리초) 안에 다시 누른 것은 세지 않는다. '1개만 지급'을 빠르게 두 번 눌러도 1개만 준다.
 * 일부만 주면 준 기록 한 줄이 늘어 아래 줄들이 내려간다. 그 직후에는 다른 줄을 누른 것도 세지 않는다
 */
const PRESS_GAP_MS = 500

/** 모두 준 뒤 직원 화면에 남기는 한 줄. 다른 팀에 눌렀을 때 바로 알아보고, 어디에서 되돌리는지 알 수 있게 [확정 2026-12-29] */
function givenText(name: string, count: number, { status, createdAt }: Entry, now: number): string {
  const where =
    status === 'done' ? (isBeforeToday(createdAt, now) ? '어제까지 끝난 팀' : '끝난 팀') : status === 'ready' ? '뽑기 대기' : null
  return `${name}의 상품 ${count}개를 ${count > 1 ? '모두 ' : ''}지급했어요.${where ? ` 잘못 눌렀다면 ‘${where}’에서 취소할 수 있어요.` : ''}`
}

// 상품 지급 (B-09, Task 11): 팀 하나가 뽑은 상품을 주고 '지급'으로 남긴다.
// 사용자가 정한 것 [확정 2026-12-21]: 직원 화면의 '상품 지급' 묶음에서 팀 찾기 / 하나씩 + 모두 한 번에 / 같은 상품은 개수로 묶기 / 확인 창을 거쳐 지급 취소.
// '모두 지급'은 '모두 지급 취소'로 한 번에 되돌린다 [확정 2026-12-29].
export default function StaffPrizes() {
  const { state } = useAppState()
  const [params] = useSearchParams()
  const entry = state.entries.find((e) => String(e.no) === params.get('no'))
  const total = entry ? drawsOf(state, entry.no).length : 0
  // 볼러가 캡슐을 다 열 때까지는 무엇이 나왔는지 먼저 보여 주지 않는다. 직원 화면에도 그때까지 이 팀의 '상품 지급'이 없다
  const opening = useOpening()
  // 팀을 바꾸거나 상품이 늘면 줄 순서를 새로 정한다
  return entry && total > 0 && opening !== entry.no ? <Prizes key={`${entry.no}-${total}`} entry={entry} total={total} /> : <NoEntry title={ROUTES.prizes.title} />
}

function Prizes({ entry, total }: { entry: Entry; total: number }) {
  const { state, update, saveFailed } = useAppState()
  const { no } = entry
  const now = useNow()
  const name = useTeamName()(entry)
  const [failed, setFailed] = useState(false)
  // 그 뒤에 저장이 됐으면 못 했다는 알림을 거둔다
  if (failed && !saveFailed) setFailed(false)
  // 이 화면에서 지급을 취소해, '직원 화면으로'가 있던 자리에 지급할 것이 다시 생겼는지
  const [undone, setUndone] = useState(false)
  // 이 화면에서 지급했는지. 지난 기록을 보러 온 것이면 직원 화면에 방금 준 것처럼 알리지 않는다
  const [gave, setGave] = useState(false)
  const lastGive = useRef({ button: '', time: -Infinity, moved: false })
  const totalRef = useRef<HTMLParagraphElement>(null)
  const rows = giveRows(state, no)
  // 줄 순서는 처음 연 때로 정해 둔다. 지급한 줄이 아래로 내려가면 다음 줄이 손가락 밑으로 올라와 잘못 지급된다
  const [order] = useState(() => rows.map((r) => r.key))
  const left = rows.reduce((sum, r) => sum + r.left, 0)
  // 여러 상품을 한 번에 준 때만. 한 가지면 그 줄의 '지급 취소'와 같다
  const last = left === 0 ? lastGiven(state, no) : null
  const together = last && last.kinds > 1 ? last : null

  // '모두 지급'이나 '모두 지급 취소' 버튼이 누른 뒤에 사라지면, 결과가 적힌 자리로 키보드 위치를 옮긴다 (줄마다의 버튼은 Row 가 옮긴다)
  const hadLeft = useRef(left > 0)
  useEffect(() => {
    if (hadLeft.current !== left > 0 && document.activeElement === document.body) totalRef.current?.focus()
    hadLeft.current = left > 0
  }, [left])

  /** 지급하고 저장했으면 true */
  const give = (e: MouseEvent, only?: { row: GiveRow; count: number }): boolean => {
    const button = only ? `${only.row.key} ${only.count > 1 ? '모두' : '하나'}` : '전부'
    const before = lastGive.current
    const tooSoon = e.timeStamp - before.time < PRESS_GAP_MS && (before.button === button || (before.moved && only !== undefined))
    if (!isFirstPress(e) || tooSoon) return false
    const saved = update((s) => givePrizes(s, no, new Date().toISOString(), only && { key: only.row.key, count: only.count }) ?? s)
    const moved = only !== undefined && (only.count < only.row.left || only.row.given.length > 0)
    if (saved) {
      lastGive.current = { button, time: e.timeStamp, moved }
      setGave(true)
    } else setFailed(true)
    return saved
  }
  const giveAll = (kind: 'button--accent action-next' | 'button--line') => (
    <button type="button" className={`button ${kind}`} onKeyDown={ignoreHeldEnter} onClick={(e) => give(e)}>
      {left === 1 ? '남은 1개 지급' : `남은 ${left}개 모두 지급`}
    </button>
  )

  return (
    <section className="check-page page-with-bar">
      <div className="page-stack">
        <div>
          <h1 className="page-title">
            {entry.lane !== undefined && `${laneName(entry)} `}
            {ROUTES.prizes.title} <span className="join-of">{total}개</span>
          </h1>
          {/* 하루에도 여러 팀이 같은 레인을 쓴다. 다른 팀의 상품을 주지 않게 언제 신청한 몇 명인지 늘 적는다 [제안] */}
          <p className="page-lead">
            {signedUp(entry, now)}이에요. {left === 0 ? '잘못 눌렀다면 ‘지급 취소’를 눌러 주세요.' : '상품을 준 뒤 눌러 주세요.'}
          </p>
        </div>
        <ul className="give-list" aria-label={`${name}이 뽑은 상품`}>
          {order.map((key) => {
            const row = rows.find((r) => r.key === key)
            return (
              row && (
                <Row
                  key={key}
                  row={row}
                  onGive={(e, count) => give(e, { row, count })}
                  onTakeBack={(at) => {
                    const saved = update((s) => takeBack(s, no, key, at) ?? s)
                    if (saved && left === 0) setUndone(true)
                    return saved
                  }}
                />
              )
            )
          })}
        </ul>
        {/* 다 뽑은 뒤에 "하나 빠졌어요"라고 할 때 [확정 2026-12-29] */}
        {canAddMissed(state, entry, now) && (
          <div className="check-undo">
            <Link to={missedPath(no)} replace className="button button--line">
              빠진 성공 더하기
            </Link>
          </div>
        )}
      </div>

      <div className="action-bar join-bar give-bar">
        <div className="join-status">
          <p ref={totalRef} className="action-total" role="status" tabIndex={-1}>
            {left === 0 ? (
              <strong>모두 지급했어요</strong>
            ) : (
              <>
                {left < total && <span>{total}개 중 {total - left}개 지급 · </span>}
                남은 상품 <strong>{left}개</strong>
              </>
            )}
          </p>
          {failed && (
            <p className="join-blocked join-failed" role="alert">
              저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.
            </p>
          )}
        </div>
        {/* 다 준 팀의 지급을 취소한 뒤에는 '직원 화면으로'를 제자리에 둔다. 나가려고 누른 것이 도로 모두 지급하지 않게 */}
        {left > 0 && undone && giveAll('button--line')}
        {together && (
          <ConfirmButton
            label="모두 지급 취소"
            title={`${timeText(together.at, now)}에 준 상품 ${together.count}개의 지급을 모두 취소할까요?`}
            text={
              '잘못 눌렀을 때 써요. 아직 주지 않은 상품으로 돌아가요. 볼러가 이미 받아 갔다면 취소하지 마세요.' +
              (together.count < total ? ' 그 전에 따로 준 상품은 그대로예요.' : '')
            }
            action="모두 지급 취소하기"
            onConfirm={() => {
              const saved = update((s) => takeBackAll(s, no, together.at) ?? s)
              if (saved) setUndone(true)
              return saved
            }}
          />
        )}
        {left > 0 && !undone ? (
          giveAll('button--accent action-next')
        ) : (
          <Link
            to={ROUTES.staff.path}
            replace
            state={gave && left === 0 ? { done: givenText(name, total, entry, now) } : undefined}
            className="button button--accent action-next"
          >
            직원 화면으로
          </Link>
        )}
      </div>
    </section>
  )
}

/**
 * 같은 상품 한 줄. 모두 주어도 자리를 지키고, 언제 주었는지와 '지급 취소'를 보여 준다.
 * 한 번에 모두 준 상품은 '지급' 버튼이 있던 높이 안에 결과를 적어, 아래 줄이 밀리지 않게 한다
 */
function Row({
  row,
  onGive,
  onTakeBack,
}: {
  row: GiveRow
  onGive: (e: MouseEvent, count: number) => boolean
  onTakeBack: (at: string) => boolean
}) {
  const { grade, name, total, left, given } = row
  const now = useNow()
  const nameRef = useRef<HTMLParagraphElement>(null)
  // 이 줄에서 누른 버튼이 사라졌으면 상품 이름으로 키보드 위치를 옮긴다. 실제로 지급하거나 취소한 때만 표시해 둔다
  const pressed = useRef(false)
  useEffect(() => {
    if (pressed.current && document.activeElement === document.body) nameRef.current?.focus({ preventScroll: true })
    pressed.current = false
  }, [row.left])

  const giveButton = (count: number, text: string) => (
    <button
      type="button"
      className="button button--line"
      aria-label={`${name} ${text}`}
      onKeyDown={ignoreHeldEnter}
      onClick={(e) => {
        pressed.current = onGive(e, count)
      }}
    >
      {text}
    </button>
  )

  // 나누어 준 상품은 어느 때의 지급을 취소하는지 알 수 있게 시각도 적는다
  const when = (at: string) => (given.length > 1 ? `${timeText(at, now)}에 준 ` : '')
  const undoButton = ({ at, count }: GiveRow['given'][number]) => (
    <ConfirmButton
      label="지급 취소"
      name={`${when(at)}${name} ${total > 1 ? `${count}개 ` : ''}지급 취소`}
      title={`${when(at)}${name} ${count}개의 지급을 취소할까요?`}
      text="잘못 눌렀을 때 써요. 아직 주지 않은 상품으로 돌아가요. 볼러가 이미 받아 갔다면 취소하지 마세요."
      action="지급 취소하기"
      quiet
      onConfirm={() => {
        pressed.current = onTakeBack(at)
        return pressed.current
      }}
    />
  )
  const once = left === 0 && given.length === 1 ? given[0] : null

  return (
    <li className={left === 0 ? 'card give-row give-row--done' : 'card give-row'}>
      <div className="give-main">
        <div className="give-what">
          <p ref={nameRef} tabIndex={-1} className="give-name">
            <span className={`grade-badge grade-badge--${grade}`}>{grade}등</span> <span>{name}</span>{' '}
            <strong>{left > 0 && given.length > 0 ? `남은 ${left}개` : `${total}개`}</strong>
          </p>
          {once && <p className="give-note">이미 지급했어요 · {timeText(once.at, now)}</p>}
        </div>
        {once && undoButton(once)}
        {left > 0 && (
          <div className="give-buttons">
            {left > 1 && giveButton(1, '1개만 지급')}
            {giveButton(left, left > 1 ? `${left}개 지급` : '지급')}
          </div>
        )}
      </div>
      {!once &&
        given.map((g) => (
          <div key={g.at} className="give-done">
            <p className="give-note">
              {g.count}개는 이미 지급했어요 · {timeText(g.at, now)}
            </p>
            {undoButton(g)}
          </div>
        ))}
    </li>
  )
}
