import { useEffect, useRef, useState } from 'react'
import { closeDay, closeJoin, forgetClosing, leftoversOf, restorable, shownClosing, undoClosing } from '../domain/closing'
import { isYesterday } from '../domain/day'
import type { AppState, Closing, Entry } from '../domain/types'
import { useAppState } from '../storage/appStateContext'
import { readInUse, useInUse } from '../storage/inUse'
import { ConfirmButton } from './ConfirmButton'
import { Fold } from './Fold'
import { inUseText } from './inUseText'
import { isFirstPress } from './press'
import { useNow } from './useNow'
import { useTeamName } from './useTeamName'

// 영업을 끝낼 때와 다음 날 아침 (B-06) [확정 2026-12-30]. 직원 화면에서 쓴다.

const NOTICE_TITLE = 'closing-title'

const SAVE_FAILED = '저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.'

/** 정리한 것: "4팀과 뽑기권 7장". 뽑기권만 남았던 팀은 팀 수에 넣지 않는다 */
function clearedText({ teams }: Closing): string {
  const cancelled = teams.filter((t) => t.from !== 'ready').length
  const tickets = teams.reduce((sum, t) => sum + t.tickets, 0)
  return [cancelled > 0 && `${cancelled}팀`, tickets > 0 && `뽑기권 ${tickets}장`].filter(Boolean).join('과 ')
}

/** 뽑아 놓고 아직 주지 않은 상품의 수 */
const notGiven = ({ draws }: AppState) => draws.filter((d) => d.givenAt === null).length

/**
 * 한꺼번에 정리한 뒤의 안내. 잘못 눌렀거나 밤새 영업한 날이면 여기서 한 번에 되돌린다 [확정 2026-12-30].
 * 저절로 정리한 안내는 읽고 닫을 수 있고, 영업을 끝낸 안내는 다음 영업 때 저절로 사라진다
 */
export function ClosingNotice({ onDone }: { onDone: (done: string) => void }) {
  const { state, update, saveFailed } = useAppState()
  const now = useNow()
  const [failed, setFailed] = useState(false)
  if (failed && !saveFailed) setFailed(false) // 다시 저장이 되면 알림을 거둔다
  const closing = shownClosing(state, now)
  if (!closing) return null
  const auto = closing.auto === true
  const what = clearedText(closing)
  const createdAt = new Map(state.entries.map((e) => [e.no, e.createdAt]))
  const canUndo = restorable(state).can > 0
  const kept = notGiven(state) > 0 && '줄 상품은 그대로 있어요.'
  const day = closing.teams.every(({ no }) => isYesterday(createdAt.get(no) ?? closing.at, now)) ? '어제' : '어제까지'
  /** 끝낸 그대로인지. 그 뒤에 새 도전을 다시 받으면 영업을 이어 가는 것이므로, 무엇을 취소했는지만 알린다 */
  const ended = !auto && state.joinClosedAt !== undefined && Date.parse(state.joinClosedAt) <= Date.parse(closing.at)
  const title = auto ? `${day} 남은 ${what}을 정리했어요.` : ended ? '영업을 끝냈어요.' : `${what}을 취소했어요.`
  const about = [ended && `${what}을 취소했어요.`, kept, auto && canUndo && '밤새 치던 팀이 있으면 되돌려 주세요.'].filter(Boolean).join(' ')

  const undo = () => {
    let cannot = 0
    const saved = update((s) => {
      cannot = restorable(s).cannot
      return undoClosing(s) ?? s
    })
    if (!saved) return setFailed(true)
    onDone(
      `${auto ? '정리한 것을' : '영업 끝내기를'} 되돌렸어요.` + (cannot > 0 ? ` 그사이 달라진 ${cannot}팀은 그대로 뒀어요.` : ''),
    )
  }
  const forget = () => {
    if (update((s) => forgetClosing(s) ?? s)) onDone('')
    else setFailed(true)
  }

  return (
    <section className="card staff-notice staff-state" aria-labelledby={NOTICE_TITLE}>
      <div>
        <h2 id={NOTICE_TITLE} className="section-title" tabIndex={-1}>
          {title}
        </h2>
        {about && <p>{about}</p>}
      </div>
      <div className="staff-actions">
        {canUndo && (
          <button type="button" className="button button--line" onClick={(e) => isFirstPress(e) && undo()}>
            되돌리기
          </button>
        )}
        {auto && (
          <button type="button" className="button button--line" onClick={(e) => isFirstPress(e) && forget()}>
            닫기
          </button>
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

/**
 * 영업을 끝낼 때 하는 일 둘: 새 도전을 먼저 그만 받고, 치던 팀이 다 끝나면 남은 것을 한 번에 정리한다 [확정 2026-12-30].
 * 바쁜 시간에 잘못 누르지 않게 접어 둔다 [확정 2026-12-29]
 */
export function CloseDay({ drawing, onDone }: { drawing: Entry | undefined; onDone: (done: string) => void }) {
  const { state, update } = useAppState()
  const nameOf = useTeamName()
  const now = useNow()
  const inUse = useInUse()
  /** 끝내기 창을 읽는 중. 그사이 끝낼 수 없게 되어도 창을 남겨, 까닭을 알린다 */
  const [asking, setAsking] = useState(false)
  // 끝낸 뒤에는 맨 위에 새로 나온 안내로 키보드 위치를 옮긴다. 되돌리는 버튼이 거기에 있다
  const toNotice = useRef(false)
  useEffect(() => {
    if (!toNotice.current) return
    toNotice.current = false
    document.getElementById(NOTICE_TITLE)?.focus()
  })

  // 뽑거나, 캡슐을 열거나, 인증을 기다리는 팀이 있으면 그 팀이 끝난 뒤에. 여는 동안 장수를 적으면 무엇이 나왔는지 먼저 드러나기도 한다
  const hold = drawing
    ? { why: `${nameOf(drawing)}이 뽑는 중이라`, when: `${nameOf(drawing)}이 끝난 뒤에` }
    : inUse?.at === 'claim' || inUse?.at === 'opening'
      ? inUseText(inUse, state, now)
      : null
  const { waiting, bowling, tickets } = leftoversOf(state)
  const prizes = notGiven(state)
  // 이벤트를 열기 전에는 받고 있는 새 도전이 없다
  const canCloseJoin = state.joinClosedAt === undefined && state.status !== 'preparing'
  // 뽑는 팀만 남았으면 그 팀이 끝날 때까지 기다린다. 남은 뽑기권을 두고 갈 수도 있다
  const nothing = !hold && waiting + bowling + tickets === 0 && !canCloseJoin

  const end = () => {
    let closed = false
    let hasNotice = false
    const saved = update((s) => {
      const busy = readInUse()?.at
      const next = busy === 'claim' || busy === 'opening' ? null : closeDay(s, new Date().toISOString())
      closed = next !== null
      hasNotice = next?.closing !== undefined
      return next ?? s
    })
    if (!saved) return false
    if (!closed) onDone('볼러용 화면에서 뽑거나 인증을 기다리는 팀이 있어 영업을 끝내지 못했어요.')
    else {
      onDone(hasNotice ? '' : '영업을 끝냈어요. 새 도전을 받지 않아요.')
      toNotice.current = hasNotice
    }
    return true
  }

  return (
    <section className="card staff-closing" aria-label="영업을 끝낼 때">
      <Fold title="영업을 끝낼 때" heading reveal>
        {canCloseJoin && (
          <div className="closing-step">
            <p>늦게 온 팀이 새로 도전하지 않게 해요. 이미 신청한 팀은 끝까지 인증하고 뽑을 수 있어요.</p>
            <ConfirmButton
              label="새 도전 그만 받기"
              title="새 도전을 그만 받을까요?"
              text="볼러용 첫 화면에서 ‘도전하기’가 없어져요. 지금 미션을 고르던 팀도 신청할 수 없어요."
              action="그만 받기"
              onConfirm={() => {
                const saved = update((s) => closeJoin(s, new Date().toISOString()) ?? s)
                if (saved) onDone('새 도전을 그만 받아요. 다시 받으려면 ‘다시 받기’를 눌러 주세요.')
                return saved
              }}
            />
          </div>
        )}
        <div className="closing-step">
          <p>
            {nothing
              ? '정리할 팀이 없어요.'
              : '모두 돌아간 뒤에 남은 팀과 뽑기권을 한 번에 정리해요. 뽑기권은 그날까지만 쓸 수 있어요.'}
          </p>
          {hold && !asking && (
            <p className="group-note">
              {hold.why} 아직 끝낼 수 없어요. {hold.when} 눌러 주세요.
            </p>
          )}
          {!nothing && (!hold || asking) && (
            <ConfirmButton
              label="영업 끝내기"
              title="영업을 끝낼까요?"
              rows={
                hold
                  ? []
                  : [
                      ...(waiting > 0 ? [[`접수 대기 ${waiting}팀`, '취소'] as const] : []),
                      ...(bowling > 0 ? [[`볼링 중 ${bowling}팀`, '취소'] as const] : []),
                      ...(tickets > 0 ? [[`남은 뽑기권 ${tickets}장`, '취소'] as const] : []),
                      ...(prizes > 0 ? [[`줄 상품 ${prizes}개`, '그대로 남아요'] as const] : []),
                      ...(canCloseJoin ? [['새 도전', '그만 받아요'] as const] : []),
                    ]
              }
              text={hold ? `${hold.why} 아직 끝낼 수 없어요. ${hold.when} 다시 눌러 주세요.` : '잘못 눌렀으면 직원 화면에서 한 번에 되돌릴 수 있어요.'}
              action="영업 끝내기"
              onAsk={setAsking}
              onConfirm={end}
            />
          )}
        </div>
      </Fold>
    </section>
  )
}
