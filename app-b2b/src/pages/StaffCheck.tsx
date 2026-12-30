import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ConfirmButton } from '../components/ConfirmButton'
import { Fold } from '../components/Fold'
import { FIRST_LANE, LanePicker } from '../components/LanePicker'
import { InfoButton, InfoClose, MissionInfoButton, MissionInfoSheet } from '../components/MissionInfo'
import { NoEntry } from '../components/NoEntry'
import { PickedLines } from '../components/PickedLines'
import { Sheet } from '../components/Sheet'
import { Stepper } from '../components/Stepper'
import { StaffTarget } from '../components/TeamTarget'
import { useClaim } from '../components/useClaim'
import { inUseText } from '../components/inUseText'
import type { Wait } from '../components/inUseText'
import { nameOf } from '../components/missionText'
import { startedText } from '../components/startedText'
import { isFirstPress } from '../components/press'
import { targetNotes } from '../components/targetNotes'
import { signedUp, sizeAndTime, teamName } from '../components/teamName'
import { useNow } from '../components/useNow'
import { useTeamName } from '../components/useTeamName'
import { comesBack } from '../domain/closing'
import {
  acceptEntry,
  addMissed,
  addMissedAndStart,
  bowlingOn,
  canAddMissed,
  cancelEntry,
  clearJudgement,
  countAward,
  earlyTimes,
  hasOldSetup,
  isReplaced,
  judgeAndStart,
  judgeEntry,
  moveLane,
  recordHidden,
  replacedTeam,
  setupOf,
  startDrawing,
  ticketsLeft,
  timesAllowed,
  timesOf,
} from '../domain/entry'
import type { Judgement } from '../domain/entry'
import { DRAWS_PER_MISSION, isValidLanes } from '../domain/setup'
import { isBeforeToday } from '../domain/day'
import type { AppState, Entry, Mission } from '../domain/types'
import { ROUTES, checkPath, missedPath, prizesPath } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { isClaimingNow, isInTheWay, readInUse, useInUse, useOpening } from '../storage/inUse'
import { useShownDrawing, useShownStatus } from '../storage/useShownStatus'

const SAVE_FAILED = '저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.'

/** 직원이 누르는 성공 표시: 볼러마다, 그리고 팀 */
type Marks = Omit<Judgement, 'passed'>

// 팀 하나를 여는 화면 (B-06·B-16, Task 9-2). 접수 대기면 접수, 볼링 중부터 첫 뽑기 전까지는 성공 확인.
// 뽑기 시작한 뒤에는 고칠 수 없고, 빠뜨린 성공만 더할 수 있다 [확정 2026-12-29].
export default function StaffCheck() {
  const { state } = useAppState()
  const [params] = useSearchParams()
  const entry = state.entries.find((e) => String(e.no) === params.get('no'))
  if (!entry) return <NoEntry title={ROUTES.check.title} />
  // 팀마다 새로 시작한다. 앞 팀에서 누르던 것이 남지 않게
  return params.has('add') ? <Adding key={`add-${entry.no}`} entry={entry} /> : <Opened key={entry.no} entry={entry} />
}

function Opened({ entry }: { entry: Entry }) {
  // 처음 연 때의 상태로 화면을 정한다. 접수하기를 누르고 직원 화면으로 가는 사이에 성공 확인이 비치지 않게
  const [first] = useState(entry)
  if (first.status === 'waiting') return <Accept entry={entry} />
  if ((first.status !== 'cancelled' || isReplaced(first)) && first.drawn === 0) return <Judge entry={entry} />
  return <Closed entry={entry} />
}

/** 같은 레인을 쓴 다른 팀과 헷갈리지 않게, 언제 신청한 몇 명인지 늘 함께 적는다 [제안] */
function Title({ entry, children }: { entry: Entry; children: ReactNode }) {
  const now = useNow()
  return (
    <h1 className="page-title">
      {entry.lane !== undefined && `${entry.lane}번 레인 `}
      {children} <span className="join-of">{sizeAndTime(entry, now)}</span>
    </h1>
  )
}

/** 신청한 뒤에 미션이나 달성 점수가 바뀌었으면, 이 화면의 미션이 지금 이벤트와 다르다고 알린다 [확정 2026-12-22] */
function OldSetupNote({ entry }: { entry: Entry }) {
  const { state } = useAppState()
  if (!hasOldSetup(state, entry)) return null
  return (
    <p className="card staff-notice">
      미션이나 달성 점수를 바꾸기 전에 신청한 팀이에요. 신청할 때의 내용으로 확인해 주세요.
    </p>
  )
}

/** 켜 둔 채로 밤을 넘겨 저절로 정리됐거나, 다른 창에서 먼저 고쳤다. 눌러도 말이 없으면 고장 난 것처럼 보인다 */
const CHANGED = '그사이 달라진 팀이라 저장하지 못했어요.'

/**
 * 이 화면을 연 뒤에 하루가 바뀌어 저절로 정리한 어제 팀인지, 누르는 순간의 기록으로 본다. 켜 둔 화면에서 그대로 저장하면
 * 정리한 뽑기권이 되살아난다. 정리한 뒤에 연 화면에서는 할 수 있다: 늦게 온 팀을 직원이 찾아서 연 것이다 [제안]
 */
function useSwept({ createdAt }: Entry): (now: AppState) => boolean {
  const { state } = useAppState()
  const [seen] = useState(state.sweptAt)
  return ({ sweptAt }) => sweptAt !== seen && isBeforeToday(createdAt, Date.now())
}

/** 신청을 취소하면 어떻게 되는지. 새 도전을 마감했으면 새로 신청하라고 하지 않는다 */
const cancelNote = ({ joinClosedAt }: AppState) =>
  `취소한 신청은 되살릴 수 없어요. ${joinClosedAt === undefined ? '다시 도전하려면 볼러가 새로 신청해야 해요.' : '새 도전을 마감해 다시 신청할 수도 없어요.'}`

/** 결과 한 줄을 들고 직원 화면으로 돌아간다. undo 는 그 줄 옆에서 접수를 되돌릴 수 있는 팀 */
function useGoStaff() {
  const navigate = useNavigate()
  return (done: string, undo?: number) => void navigate(ROUTES.staff.path, { replace: true, state: { done, undo } })
}

// ── 접수 ─────────────────────────────────────────────

/**
 * 직원이 레인 번호를 누르고 접수한다 [확정 2026-12-30]. 레인은 볼링을 시작할 때 직원이 배정했으므로 볼러에게 묻지 않는다.
 * 그 번호가 이 팀을 부르는 번호가 된다
 */
function Accept({ entry }: { entry: Entry }) {
  const { state, update, saveFailed } = useAppState()
  const now = useNow()
  const goStaff = useGoStaff()
  const [lane, setLane] = useState<number | null>(null)
  /** 막대에 띄우는 안내: 레인을 먼저 눌러야 함 / 저장하지 못함 */
  const [notice, setNotice] = useState<'lane' | 'failed' | null>(null)
  if (notice === 'failed' && !saveFailed) setNotice(null) // 다시 저장이 되면 알림을 거둔다
  /** 그 레인에 앞 팀이 남아 있어 접수할지 묻는 중 */
  const [asking, setAsking] = useState(false)
  const side = setupOf(state, entry).missions.filter((m) => m.kind === 'personal')
  /** 누를 레인 버튼이 있는지. 레인 수를 적지 않고 연 이벤트에는 없다 (LanePicker) */
  const canPick = isValidLanes(state.setup.lanes)
  // 접수한 뒤 직원 화면으로 가는 사이에, 방금 접수한 이 팀을 앞 팀이라고 하지 않게 빼고 본다
  const before = lane === null ? undefined : bowlingOn(state, lane, entry.no)

  const accept = (button: HTMLElement) => {
    if (lane === null) {
      setNotice('lane')
      document.getElementById(FIRST_LANE)?.focus()
      return
    }
    // 누르는 순간 앞 팀이 인증을 요청했어도 취소하지 않는다. 창의 글이 '먼저 확인해 주세요'로 바뀐다
    if (before && (!asking || isClaimingNow(before.no))) return setAsking(true)
    // 창을 먼저 닫아 키보드 위치를 화면의 '접수하기'로 돌려놓는다. 저장하지 못했으면 거기서 다시 누른다
    button.closest('dialog')?.close()
    setAsking(false)
    let replaced: Entry | undefined
    let accepted = false
    const saved = update((s) => {
      replaced = bowlingOn(s, lane)
      const next = acceptEntry(s, entry.no, lane)
      accepted = next !== null
      return next ?? s
    })
    if (!saved) setNotice('failed')
    else if (!accepted) goStaff('그사이 접수하거나 취소한 신청이에요.')
    else if (!replaced) goStaff(`${lane}번 레인에 접수했어요.`)
    else goStaff(`${lane}번 레인에 접수하고, ${signedUp(replaced, now)}은 취소했어요.`, entry.no)
  }

  return (
    <section className="check-page page-with-bar">
      <div className="page-stack">
        <div>
          <Title entry={entry}>접수</Title>
          <p className="page-lead">
            {!canPick
              ? '레인 수를 적고 돌아와서 접수해 주세요.'
              : side.length > 0
                ? '레인 번호를 누르고, 달성 점수와 고른 미션을 확인해 주세요.'
                : '레인 번호를 누르고, 달성 점수를 확인해 주세요. 미리 고른 미션은 없어요.'}
          </p>
        </div>
        <section className="card" aria-labelledby="accept-lane">
          <h2 id="accept-lane" className="section-title">
            몇 번 레인인가요?
          </h2>
          {canPick && <p className="card-note">레인을 둘 이상 쓰는 팀은 가장 낮은 번호를 눌러 주세요.</p>}
          <LanePicker
            picked={lane}
            onPick={(next) => {
              setNotice(null)
              setAsking(false)
              setLane(next)
            }}
          />
        </section>
        <OldSetupNote entry={entry} />
        <TargetCard entry={entry} />
        {/* 볼러가 본 것과 같은 이름만 [확정 2026-12-29] */}
        {side.length > 0 && <PickedLines picks={entry.players.map((p) => p.picks)} kinds={entry.players.map((p) => p.kind)} side={side} />}
        <div className="check-undo">
          <CancelTeam entry={entry} />
        </div>
      </div>
      <div className="action-bar join-bar">
        <div className="join-status" role="status">
          <p className="action-total">
            {!canPick ? '레인 수를 적어 주세요.' : lane === null ? '레인 번호를 눌러 주세요.' : <strong>{lane}번 레인</strong>}
          </p>
          {notice === 'lane' && lane === null && (
            <p className="join-blocked">{canPick ? '레인 번호를 먼저 눌러야' : '레인 수를 먼저 적어야'} 접수할 수 있어요.</p>
          )}
          {notice === 'failed' && <p className="join-blocked join-failed">{SAVE_FAILED}</p>}
          {before && notice === null && <p className="check-wait">앞 팀이 남아 있어요.</p>}
        </div>
        <button type="button" className="button button--accent action-next" onClick={(e) => isFirstPress(e) && accept(e.currentTarget)}>
          접수하기
        </button>
      </div>
      {asking && before && <BeforeSheet before={before} now={now} onAccept={accept} onClose={() => setAsking(false)} />}
    </section>
  )
}

/**
 * 신청한 지 이만큼 안 된 팀은 아직 치고 있을 것이다. 치고 있는 두 팀의 번호는 겹치지 않으므로 [확정 2026-12-30],
 * 둘 가운데 한 팀의 레인을 잘못 눌렀다고 보고 다시 확인하게 한다 [제안]
 */
const JUST_CAME_MS = 10 * 60_000

/**
 * 고른 레인에 볼링 중인 앞 팀이 남아 있을 때 [확정 2026-12-30]. 접수하면 앞 팀은 취소된다.
 * 앞 팀이 돌아간 것이 아니라 카운터에 와 있을 수 있어, 먼저 확인하러 가는 길을 둔다 [제안]
 */
function BeforeSheet({
  before,
  now,
  onAccept,
  onClose,
}: {
  before: Entry
  now: number
  /** 누른 버튼을 넘긴다 */
  onAccept: (button: HTMLElement) => void
  onClose: () => void
}) {
  // 볼러용 화면에서 인증을 기다리는 팀은 돌아간 팀이 아니다. 취소하지 않고 먼저 확인하게 한다
  const claiming = useClaim()?.no === before.no
  const hidden = earlyTimes(before)
  const what = claiming
    ? ['지금 볼러용 화면에서 인증을 기다리고 있어요. 먼저 확인해 주세요.']
    : [
        now - Date.parse(before.createdAt) < JUST_CAME_MS &&
          '조금 전에 신청했으니 아직 치고 있을 거예요. 두 팀의 레인 번호를 다시 확인해 주세요.',
        hidden > 0 && `볼링 중에 저장한 히든 미션 성공이 ${hidden}번 있어요.`,
        '접수하면 앞 팀은 취소돼요.',
      ]
  return (
    <Sheet title={`${before.lane}번 레인에 앞 팀이 남아 있어요`} still onClose={onClose}>
      <p className="sheet-text">
        {[`${signedUp(before, now)}이에요.`, ...what].filter(Boolean).join(' ')}
      </p>
      <div className="sheet-actions">
        {!claiming && (
          <button type="button" className="button button--accent" onClick={(e) => onAccept(e.currentTarget)}>
            접수하기
          </button>
        )}
        <Link to={checkPath(before.no)} replace className={`button ${claiming ? 'button--accent' : 'button--line'}`}>
          앞 팀 먼저 확인하기
        </Link>
        <button type="button" className="button button--line" onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
          레인 바꾸기
        </button>
      </div>
    </Sheet>
  )
}

/** 신청 취소. 접수하기 전과 볼링 중에 할 수 있다 [확정 2026-12-21] */
function CancelTeam({ entry }: { entry: Entry }) {
  const { state, update } = useAppState()
  const goStaff = useGoStaff()
  const now = useNow()
  const nameOf = useTeamName()
  const what = entry.lane === undefined ? `${sizeAndTime(entry, now)} 신청` : `${nameOf(entry)}의 신청`
  return (
    <ConfirmButton
      label="신청 취소"
      title={`${what}을 취소할까요?`}
      text={cancelNote(state)}
      action="신청 취소하기"
      danger
      onConfirm={() => {
        const saved = update((s) => cancelEntry(s, entry.no) ?? s)
        if (saved) goStaff(`${what}을 취소했어요.`)
        return saved
      }}
    />
  )
}

/** 볼링 중에 레인을 옮긴 팀. 직원이 바꾼다 [확정 2026-12-30]. 고른 미션과 달성 점수는 그대로다 */
function MoveLane({ entry }: { entry: Entry }) {
  const { state, update, saveFailed } = useAppState()
  const now = useNow()
  const goStaff = useGoStaff()
  const [open, setOpen] = useState(false)
  const [lane, setLane] = useState<number | null>(null)
  const [failed, setFailed] = useState(false)
  if (failed && !saveFailed) setFailed(false) // 다시 저장이 되면 알림을 거둔다
  const other = lane === null ? undefined : bowlingOn(state, lane, entry.no)
  // 볼링을 마치고 인증을 기다리는 팀의 레인을 바꾸면, 자기가 친 레인을 불러도 다른 팀으로 확인하게 된다
  const claim = useClaim()
  const claiming = other !== undefined && claim?.no === other.no
  // 2026-12-30 전에 접수해 레인이 없는 팀은 다른 팀과 바꿀 레인이 없다
  const can = lane !== null && !claiming && moveLane(state, entry.no, lane) !== null
  const result = () => {
    if (lane === null) return ''
    if (!other) return `${lane}번 레인으로 바꿔요. 고른 미션과 달성 점수는 그대로예요.`
    if (claiming) return `${signedUp(other, now)}이 볼러용 화면에서 인증을 기다리고 있어요. 먼저 확인해 주세요.`
    const who = `${signedUp(other, now)}이 ${lane}번 레인에서 치고 있어요.`
    if (!can) return `${who} 다른 레인을 눌러 주세요.`
    return `${who} 두 팀의 레인을 서로 바꿔요. 볼링을 마치고 온 팀이면 먼저 확인해 주세요.`
  }

  const move = (button: HTMLElement) => {
    // 누르는 순간 그 레인의 팀이 인증을 요청했으면 바꾸지 않는다. 창의 글이 '먼저 확인해 주세요'로 바뀐다
    if (lane === null || (other && isClaimingNow(other.no))) return
    let moved = false
    const saved = update((s) => {
      const next = moveLane(s, entry.no, lane)
      moved = next !== null
      return next ?? s
    })
    if (!saved) {
      // '다시 저장하기'가 화면 위에 있으므로 창을 닫고 알린다
      button.closest('dialog')?.close()
      setOpen(false)
      setFailed(true)
    } else if (!moved) goStaff(CHANGED)
    else if (other) goStaff(`${entry.lane}번 레인과 ${lane}번 레인을 서로 바꿨어요.`)
    else goStaff(entry.lane === undefined ? `${lane}번 레인으로 정했어요.` : `${entry.lane}번 레인을 ${lane}번 레인으로 바꿨어요.`)
  }

  return (
    <>
      <button
        type="button"
        className="button button--line"
        onClick={(e) => {
          if (!isFirstPress(e)) return
          setLane(null)
          setFailed(false)
          setOpen(true)
        }}
      >
        레인 바꾸기
      </button>
      {failed && (
        <p className="field-error" role="alert">
          {SAVE_FAILED}
        </p>
      )}
      {open && (
        <Sheet title="몇 번 레인으로 바꿀까요?" still onClose={() => setOpen(false)}>
          <LanePicker picked={lane} current={entry.lane} onPick={setLane} />
          {/* 레인이 많아 창이 길어도, 누른 결과와 버튼은 늘 창의 맨 아래에 보인다 */}
          <div className="lane-foot">
            {/* 비어 있어도 두어야 글이 생길 때 화면 읽기 프로그램이 읽어 준다 */}
            <p className="sheet-text" role="status">
              {result()}
            </p>
            <div className="sheet-actions">
              {can && (
                <button type="button" className="button button--accent" onClick={(e) => move(e.currentTarget)}>
                  {other ? '서로 바꾸기' : '바꾸기'}
                </button>
              )}
              {other && (
                <Link to={checkPath(other.no)} replace className={`button ${claiming ? 'button--accent' : 'button--line'}`}>
                  그 팀 먼저 확인하기
                </Link>
              )}
              <button type="button" className="button button--line" onClick={(e) => e.currentTarget.closest('dialog')?.close()}>
                닫기
              </button>
            </div>
          </div>
        </Sheet>
      )}
    </>
  )
}

// ── 성공 확인 ────────────────────────────────────────

/** 지금 뽑기를 시작할 수 없는 까닭과 뽑을 수 있는 때. 시작할 수 있으면 null */
function useWait(entry: Entry): Wait | null {
  const { state } = useAppState()
  const status = useShownStatus()
  const other = useShownDrawing()
  const inUse = useInUse()
  const now = useNow()
  if (status === 'paused') return { why: '이벤트가 멈춰 있어', when: '다시 시작한 뒤에' }
  if (status === 'awaiting-round') return { why: '새 회차를 기다리고 있어', when: '새 회차를 연 뒤에' }
  if (status === 'preparing') return { why: '이벤트가 열려 있지 않아', when: '이벤트를 연 뒤에' }
  if (other) {
    const name = teamName(state, other, now)
    return other.no !== entry.no ? { why: `${name}이 뽑는 중이라`, when: `${name}이 끝난 뒤에` } : null
  }
  // 볼러용 화면을 다른 팀이 쓰고 있으면 고르던 것이 사라지지 않게 기다린다 [확정 2026-12-29]
  // 이 팀이 캡슐을 여는 중이어도 기다린다. 그 캡슐이 마지막 1등이면 바로 이어서 뽑지 못하는데, 그때만 말이 다르면 먼저 드러난다
  return inUse?.at === 'opening' || isInTheWay(inUse, entry) ? inUseText(inUse, state, now) : null
}

/**
 * 볼러가 이 팀의 마지막 캡슐들을 여는 중인지. 장수가 남아 있으면 마지막 1등이 나온 것이므로,
 * 다 열 때까지는 남은 장수도, 이어서 뽑을 수 있는지도 적지 않는다 [제안]
 */
function useOpeningLast({ no }: Entry): boolean {
  const drawing = useShownDrawing()
  return useOpening() === no && drawing?.no !== no
}

/** 이 미션의 성공 횟수를 times 번으로 맞춘다 */
const withTimes = (ids: readonly string[], id: string, times: number): string[] => [
  ...ids.filter((x) => x !== id),
  ...Array.from({ length: times }, () => id),
]

/** 저장된 성공 표시. 달성 점수를 통과하기 전이면 볼링 중에 확인받은 히든 미션만 있다 [확정 2026-12-29] */
const marksOf = ({ passed, players, teamSucceeded, early }: Entry): Marks =>
  passed === true
    ? { succeeded: players.map((p) => p.succeeded), teamSucceeded }
    : { succeeded: early?.solo ?? players.map(() => []), teamSucceeded: early?.team ?? [] }

const timesIn = ({ succeeded, teamSucceeded }: Marks) => succeeded.flat().length + teamSucceeded.length
/** 누른 순서와 관계없이 같은 표시인지 */
const isSameMarks = (a: Marks, b: Marks) => {
  const sorted = ({ succeeded, teamSucceeded }: Marks) =>
    JSON.stringify([...succeeded, teamSucceeded].map((ids) => [...ids].sort()))
  return sorted(a) === sorted(b)
}

function Judge({ entry }: { entry: Entry }) {
  const { state, update, saveFailed } = useAppState()
  const setup = setupOf(state, entry)
  const { no } = entry
  const now = useNow()
  const name = useTeamName()(entry)
  const goStaff = useGoStaff()
  const swept = useSwept(entry)

  const [passed, setPassed] = useState(entry.passed)
  const [marks, setMarks] = useState(() => marksOf(entry))
  /** 막대에 띄우는 안내: 달성 점수를 먼저 눌러야 함 / 저장하지 못함 */
  const [notice, setNotice] = useState<'score' | 'failed' | null>(null)
  if (notice === 'failed' && !saveFailed) setNotice(null) // 다시 저장이 되면 알림을 거둔다
  const firstChoice = useRef<HTMLInputElement>(null)
  /** 이미 저장한 팀을 다시 열었는지. 처음 연 때로 정해, 직원 화면으로 돌아가는 사이에 글이 바뀌지 않게 한다 */
  const [reopened] = useState(entry.status !== 'bowling')
  /** 한 장도 뽑지 않았는데 남은 장수를 모두 취소한 팀인지 */
  const [voided] = useState(entry.voided > 0)
  /** 다음 팀을 접수하며 취소했는데 볼링을 마치고 온 팀인지 [제안] */
  const [replaced] = useState(isReplaced(entry))
  /** 이 레인에서 이미 다른 팀이 치고 있는지. 한 레인에 두 팀이 볼링 중일 수는 없다 */
  const taken = entry.lane !== undefined && bowlingOn(state, entry.lane, no) !== undefined

  const anyMission = setup.missions.length > 0
  const side = setup.missions.filter((m) => m.kind === 'personal')
  const anyHidden = setup.missions.some((m) => m.kind === 'solo' || (m.kind === 'team' && entry.players.length > 1))
  const judgement: Judgement = { passed: passed === true, ...marks }
  const award = countAward(setup, judgement)
  const hidden = award.solo + award.team
  // 이벤트에 없는 것은 말하지 않는다: 사이드 미션을 켜지 않았으면 '사이드 0'도 적지 않는다
  const sum = [
    `기본 ${award.base}`,
    side.length > 0 && `사이드 ${award.personal}`,
    hidden > 0 && `히든 ${hidden}`,
  ].filter((part) => part !== false)
  const wait = useWait(entry)
  /** 볼러용 화면에서 이 팀이 인증을 기다리는 중인지. 늦게 온 앞 팀은 같은 레인의 다음 팀을 눌러 기다린다 */
  const claim = useClaim()
  const claiming = claim !== undefined && (claim.no === no || claim.no === entry.replacedBy)

  // 달성 점수를 통과해야 미션 성공을 누를 수 있다 [확정 2026-12-16].
  // 히든 미션은 볼링 중에 성공하는 즉시 확인받으므로 점수보다 먼저 누를 수 있다 [확정 2026-12-29]
  const locked = passed !== true
  const hiddenLocked = passed === false
  const tellLocked = () => setNotice('score')
  /** 점수는 아직 누르지 않고 히든 미션만 새로 눌렀다: 그것만 저장하고 볼링 중으로 둔다. 인증을 기다리는 팀은 볼링을 마쳤으므로 점수까지 누른다 */
  const onlyHidden = entry.status === 'bowling' && passed === null && !claiming && !isSameMarks(marks, marksOf(entry))

  const saveHidden = () => {
    let after: Entry | undefined
    const saved = update((s) => {
      const next = recordHidden(s, no, { solo: marks.succeeded.map((ids) => [...ids]), team: [...marks.teamSucceeded] })
      after = next?.entries.find((e) => e.no === no)
      return next ?? s
    })
    if (!saved) setNotice('failed')
    else if (!after) goStaff(CHANGED)
    else if (earlyTimes(after) === 0) goStaff(`${name}에 저장한 히든 미션을 지웠어요.`)
    else goStaff(`${name}의 히든 미션 성공을 저장했어요. 달성 점수를 통과하면 뽑기권에 더해요.`)
  }

  const finish = () => {
    if (entry.status === 'cancelled' && !isReplaced(entry)) return goStaff(CHANGED)
    if (onlyHidden) return saveHidden()
    if (passed === null) {
      if (side.length > 0) setNotice('score')
      firstChoice.current?.focus()
      return
    }
    let after: Entry | undefined
    // 화면이 다시 그려지기 전에 볼러가 고르기 시작했을 수도 있어 누르는 순간에 한 번 더 본다
    const judge = isInTheWay(readInUse(), entry) ? judgeEntry : judgeAndStart
    const saved = update((s) => {
      const next = swept(s) ? null : judge(s, no, judgement)
      after = next?.entries.find((e) => e.no === no)
      return next ?? s
    })
    if (!saved) setNotice('failed')
    else if (!after) goStaff(CHANGED)
    else if (after.status === 'drawing') goStaff(`${name}의 인증을 확인했어요. 볼러용 화면에서 ${ticketsLeft(after)}장을 뽑아요.`)
    else if (after.status === 'done') {
      // 볼러용 화면에는 0장이라고 나오지 않는다. 직원이 말로 알려 준다 [확정 2026-12-29].
      // 어제 온 팀은 기록만 보이는 '어제까지 끝난 팀'으로 가므로 고칠 수 없다
      const toFix = isBeforeToday(entry.createdAt, now) ? '' : ' 잘못 눌렀다면 ‘끝난 팀’에서 고칠 수 있어요.'
      goStaff(`${name}은 0장으로 끝냈어요. 볼러에게 알려 주세요.${toFix}`)
    }
    else goStaff(`${name}의 뽑기권 ${after.awarded}장을 저장했어요.`)
  }

  return (
    <section className="check-page page-with-bar">
      <div className="page-stack">
        <div>
          <Title entry={entry}>{ROUTES.check.title}</Title>
          {/* 볼러가 인증을 요청하거나 거두어도 줄 수를 그대로 둔다. 바뀌면 누르려던 미션 칸이 손가락 밑에서 밀린다. 기다린다는 말은 아래 막대에 */}
          <p className="page-lead">
            {replaced
              ? '다음 팀을 접수하면서 취소한 팀이에요. 볼링을 마치고 왔으면 포스기를 보고 눌러 주세요.'
              : voided
                ? '뽑기권을 모두 취소한 팀이에요. 성공을 다시 확인하면 뽑기권이 되살아나요.'
                : reopened
                  ? // 그 레인에서 다른 팀이 치고 있으면 버튼이 없고, 맨 아래에 까닭이 있다
                    `이미 저장한 성공 확인이에요.${taken ? '' : ' 아직 볼링을 치는 팀이면 맨 아래 ‘볼링 중으로 되돌리기’를 눌러 주세요.'}`
                  : '포스기를 보고 눌러 주세요.'}
            {anyMission && (
              <>
                <br />
                모든 미션은 한 게임 안에서 판정해요.
              </>
            )}
            {!reopened && anyHidden && (
              <>
                <br />
                히든 미션은 볼링 중에도 성공하는 대로 저장할 수 있어요.
              </>
            )}
          </p>
        </div>

        <BeforeNote entry={entry} />
        <OldSetupNote entry={entry} />
        <TargetCard entry={entry}>
          <div className="score-choices" role="radiogroup" aria-labelledby={TARGET_TITLE} aria-describedby={TARGET_RULE}>
            {([true, false] as const).map((value) => (
              <label key={String(value)} className="choice score-choice">
                <input
                  ref={value ? firstChoice : undefined}
                  type="radio"
                  name="check-score"
                  checked={passed === value}
                  onChange={() => {
                    setPassed(value)
                    setNotice(null)
                  }}
                />
                {value ? '통과' : '못 채움'}
              </label>
            ))}
          </div>
          {passed === false && anyMission && <p className="card-note">달성 점수보다 낮으면 모든 미션이 실패예요.</p>}
        </TargetCard>

        <MissionChecks
          entry={entry}
          marks={marks}
          locked={locked}
          hiddenLocked={hiddenLocked}
          onLocked={tellLocked}
          onChange={(next) => {
            setNotice(null)
            setMarks(next)
          }}
        />

        {/* 켜 둔 사이에 취소된 팀은 되돌릴 성공 확인이 없다 */}
        {!replaced && entry.status !== 'cancelled' && (
          <div className="check-undo">
            {entry.status === 'bowling' ? (
              <>
                <MoveLane entry={entry} />
                <CancelTeam entry={entry} />
              </>
            ) : taken ? (
              <p className="card-note">{entry.lane}번 레인에서 다른 팀이 치고 있어 볼링 중으로 되돌릴 수 없어요.</p>
            ) : (
              <BackToBowling entry={entry} swept={swept} />
            )}
          </div>
        )}
      </div>

      <div className="action-bar join-bar">
        <div className="join-status" role="status">
          <p className="action-total">
            {onlyHidden ? (
              <>
                히든 미션 <strong>{timesIn(marks)}번</strong> 성공
              </>
            ) : passed === null ? (
              '달성 점수부터 눌러 주세요.'
            ) : (
              <>
                {passed && <span>{sum.length === 1 ? '기본 뽑기권 ' : `${sum.join(' + ')} = `}</span>}
                <strong>{award.total}장</strong>
              </>
            )}
          </p>
          {/* 점수를 누르기 전에도 히든 미션은 누를 수 있다 [확정 2026-12-29] */}
          {notice === 'score' && (
            <p className="join-blocked">
              {passed === null ? '사이드 미션은 달성 점수를 통과한 뒤에 누를 수 있어요.' : '달성 점수를 통과해야 미션 성공을 누를 수 있어요.'}
            </p>
          )}
          {notice === 'failed' && <p className="join-blocked join-failed">{SAVE_FAILED}</p>}
          {onlyHidden && notice === null && (
            <p className="check-wait">달성 점수를 통과하면 뽑기권에 더해요.</p>
          )}
          {claiming && passed === null && notice === null && <p className="check-wait">볼러용 화면에서 기다리고 있어요.</p>}
          {award.total > 0 && notice === null && (
            <p className="check-wait">
              {wait ? `${wait.why} 지금은 저장만 해요. ${wait.when} 뽑아요.` : '확인하면 볼러용 화면에서 바로 뽑아요.'}
            </p>
          )}
        </div>
        <button
          type="button"
          className={`button ${passed !== null && award.total === 0 ? 'button--ink' : 'button--accent'} action-next`}
          onClick={(e) => isFirstPress(e) && finish()}
        >
          {onlyHidden
            ? '히든 미션 저장하기'
            : passed !== null && award.total === 0
              ? '0장으로 끝내기'
              : passed !== null && wait
                ? `${award.total}장 저장하기`
                : '인증 확인'}
        </button>
      </div>
    </section>
  )
}

/**
 * 이 팀을 접수하며 취소한 앞 팀이 있다 [제안]. 앞 팀이 볼링을 마치고 와서 같은 레인 번호를 부르면 이 화면이 열리므로,
 * 남의 달성 점수와 미션으로 확인하지 않게 앞 팀으로 가는 길을 둔다
 */
function BeforeNote({ entry }: { entry: Entry }) {
  const { state } = useAppState()
  const now = useNow()
  const before = replacedTeam(state, entry.no)
  if (!before) return null
  return (
    <section className="card staff-notice staff-state" aria-label="앞 팀">
      <p>
        지금 온 팀이 {signedUp(before, now)}이면 ‘앞 팀 확인하기’를 눌러 주세요. 이 팀을 접수하면서 취소한 팀이에요.
      </p>
      <Link to={checkPath(before.no)} replace className="button button--line">
        앞 팀 확인하기
      </Link>
    </section>
  )
}

/**
 * 볼러마다 고른 미션과 히든 미션, 팀의 히든 미션을 성공으로 누르는 칸들 (성공 확인, 빠진 성공 더하기).
 * base 는 이미 인정해 뺄 수 없는 것. 성공 확인에는 없다
 */
function MissionChecks({
  entry,
  marks,
  base,
  locked = false,
  hiddenLocked = false,
  onLocked = () => {},
  onChange,
}: {
  entry: Entry
  marks: Marks
  base?: Marks
  /** 사이드 미션 / 히든 미션을 아직 누를 수 없는지 */
  locked?: boolean
  hiddenLocked?: boolean
  onLocked?: () => void
  onChange: (marks: Marks) => void
}) {
  const { state } = useAppState()
  const { players } = entry
  const people = players.length
  const { missions } = setupOf(state, entry)
  const side = missions.filter((m) => m.kind === 'personal')
  const solo = missions.filter((m) => m.kind === 'solo')
  const teamMissions = people > 1 ? missions.filter((m) => m.kind === 'team') : []
  /** 뜻을 보고 있는 미션 */
  const [info, setInfo] = useState<Mission | null>(null)
  const { succeeded, teamSucceeded } = marks
  const changePlayer = (player: number, id: string, times: number) =>
    onChange({ ...marks, succeeded: succeeded.map((ids, i) => (i === player ? withTimes(ids, id, times) : ids)) })

  return (
    <>
      {side.length + solo.length > 0 && (
        <ul className="picked-list" aria-label="볼러별 성공 확인">
          {players.map((player, i) => {
            const name = people === 1 ? '고른 미션' : `볼러 ${i + 1}`
            const picks = side.filter((m) => player.picks.includes(m.id))
            return (
              <li key={i} className="card picked-card">
                {(people > 1 || side.length > 0) && <h2 className="section-title">{name}</h2>}
                {side.length > 0 && picks.length === 0 && <p className="picked-none">고른 미션 없음</p>}
                {picks.length > 0 && (
                  <ul className="check-list">
                    {picks.map((m) => (
                      <SuccessCell
                        key={m.id}
                        mission={m}
                        on={succeeded[i].includes(m.id)}
                        fixed={base?.succeeded[i].includes(m.id)}
                        locked={locked}
                        onLocked={onLocked}
                        onInfo={setInfo}
                        onChange={(on) => changePlayer(i, m.id, on ? 1 : 0)}
                      />
                    ))}
                  </ul>
                )}
                {solo.length > 0 && (
                  <HiddenFold
                    title="히든 미션"
                    label={people === 1 ? '히든 미션' : `${name} 히든 미션`}
                    idPrefix={`check-${i}`}
                    missions={solo}
                    ids={succeeded[i]}
                    base={base?.succeeded[i]}
                    locked={hiddenLocked}
                    onLocked={onLocked}
                    onInfo={setInfo}
                    onChange={(id, times) => changePlayer(i, id, times)}
                  />
                )}
              </li>
            )
          })}
        </ul>
      )}

      {teamMissions.length > 0 && (
        <section className="card" aria-label="히든 미션 · 팀">
          <HiddenFold
            title="히든 미션 · 팀"
            idPrefix="check-team"
            missions={teamMissions}
            ids={teamSucceeded}
            base={base?.teamSucceeded}
            locked={hiddenLocked}
            onLocked={onLocked}
            onInfo={setInfo}
            onChange={(id, times) => onChange({ ...marks, teamSucceeded: withTimes(teamSucceeded, id, times) })}
          />
        </section>
      )}
      {info && <MissionInfoSheet mission={info} ticket={ticketFor(info)} onClose={() => setInfo(null)} />}
    </>
  )
}

const TARGET_TITLE = 'check-score-title'
const TARGET_RULE = 'check-score-rule'

/**
 * 이 팀이 넘어야 하는 점수. 신청할 때의 이벤트 내용과 그때까지 오른 점수로 정해져 있다 [확정 2026-12-24].
 * 점수는 크게, 셈은 한 줄. 나머지 설명은 i 를 누르면 창으로 보여 준다 [확정 2026-12-29]
 */
function TargetCard({ entry, children }: { entry: Entry; children?: ReactNode }) {
  const { state } = useAppState()
  const [open, setOpen] = useState(false)
  const team = { setup: setupOf(state, entry), kinds: entry.players.map((p) => p.kind), raised: entry.raised ?? 0 }
  return (
    <section className="card target-card" aria-labelledby={TARGET_TITLE}>
      <h2 id={TARGET_TITLE} className="section-title">
        달성 점수
      </h2>
      <InfoButton of="달성 점수" onOpen={() => setOpen(true)} />
      <p id={TARGET_RULE}>
        <StaffTarget {...team} />
      </p>
      {children}
      {open && (
        <Sheet title="달성 점수" onClose={() => setOpen(false)}>
          <ul className="target-notes">
            {targetNotes(team.setup, team.kinds).map((note) => (
              <li key={note}>{note}</li>
            ))}
          </ul>
          <InfoClose />
        </Sheet>
      )}
    </section>
  )
}

/** 성공 확인을 지우고 볼링 중으로. 아직 치고 있는 다른 팀에 잘못 눌렀을 때 [제안] */
function BackToBowling({ entry, swept }: { entry: Entry; swept: (now: AppState) => boolean }) {
  const { update } = useAppState()
  const goStaff = useGoStaff()
  const name = useTeamName()(entry)
  return (
    <ConfirmButton
      label="볼링 중으로 되돌리기"
      title={`${name}을 볼링 중으로 되돌릴까요?`}
      text={
        '다른 팀을 잘못 눌렀을 때 써요. 이 팀에 누른 성공 확인을 지우고, 볼링을 마친 뒤 다시 확인해요.' +
        (earlyTimes(entry) > 0 ? ' 볼링 중에 저장한 히든 미션은 남아요.' : '')
      }
      action="볼링 중으로 되돌리기"
      onConfirm={() => {
        let back = false
        const saved = update((s) => {
          const next = swept(s) ? null : clearJudgement(s, entry.no)
          back = next !== null
          return next ?? s
        })
        if (saved) goStaff(back ? `${name}을 볼링 중으로 되돌렸어요.` : CHANGED)
        return saved
      }}
    />
  )
}

/** 설명 창의 장수 앞말. 팀 미션은 인원과 관계없이 팀이 받는다 */
const ticketFor = ({ kind }: Mission) => (kind === 'team' ? '팀에 뽑기권' : undefined)

/**
 * 한 번만 인정하는 미션 하나: 칸 어디를 눌러도 성공으로 켜고, 한 번 더 누르면 끈다.
 * 볼러의 미션 고르기처럼 이름만 적고, 뜻은 오른쪽 i 를 누르면 창으로 보여 준다 [확정 2026-12-29]
 */
function SuccessCell({
  mission,
  on,
  fixed = false,
  locked,
  onLocked,
  onInfo,
  onChange,
}: {
  mission: Mission
  on: boolean
  /** 이미 인정해 끌 수 없는지 (빠진 성공 더하기) */
  fixed?: boolean
  locked: boolean
  onLocked: () => void
  onInfo: (mission: Mission) => void
  onChange: (on: boolean) => void
}) {
  // 달성 점수를 못 채우면 눌러 둔 성공도 켜진 것으로 보이지 않는다. 다시 '통과'를 누르면 그대로 돌아온다
  const shown = on && !locked
  return (
    <li className={`mission-cell check-cell${shown ? ' mission-cell--on' : ''}${locked ? ' mission-cell--blocked' : ''}`}>
      <button
        type="button"
        className="mission-toggle"
        aria-pressed={shown}
        aria-disabled={locked || fixed || undefined}
        onClick={(e) => {
          if (!isFirstPress(e) || fixed) return
          if (locked) onLocked()
          else onChange(!on)
        }}
      >
        <span className="mission-mark" aria-hidden="true" />
        <span className="mission-name">
          {nameOf(mission)}
          {fixed && (
            <>
              {' '}
              <span className="mission-fixed">이미 인정</span>
            </>
          )}
        </span>
      </button>
      <MissionInfoButton mission={mission} onOpen={() => onInfo(mission)} />
    </li>
  )
}

/** 접어 둔 히든 미션 [확정 2026-12-21]. 성공으로 누른 것은 접혀 있어도 이름이 보인다 */
function HiddenFold({
  title,
  label,
  idPrefix,
  missions,
  ids,
  base = [],
  locked,
  onLocked,
  onInfo,
  onChange,
}: {
  title: string
  label?: string
  idPrefix: string
  missions: readonly Mission[]
  ids: readonly string[]
  /** 이미 인정한 것. 그 횟수 아래로는 줄일 수 없다 */
  base?: readonly string[]
  locked: boolean
  onLocked: () => void
  onInfo: (mission: Mission) => void
  onChange: (id: string, times: number) => void
}) {
  const ruleId = useId()
  const done = missions
    .filter((m) => ids.includes(m.id))
    .map((m) => `${nameOf(m)} ${timesOf(ids, m.id)}번`)
  return (
    <Fold
      title={title}
      label={label}
      note={done.length > 0 && !locked ? done.join(', ') : undefined}
      locked={locked}
      onLocked={onLocked}
    >
      <p id={ruleId} className="fold-rule">
        성공할 때마다 뽑기권 {DRAWS_PER_MISSION}장이에요.
      </p>
      <ul className="check-list" aria-describedby={ruleId}>
        {missions.map((m) => {
          const times = timesOf(ids, m.id)
          // 성공할 때마다 주는 미션은 횟수를 센다 [확정 2026-12-17]
          return (
            <li key={m.id} className={`mission-cell${times > 0 ? ' mission-cell--on' : ''}`}>
              <Stepper
                id={`${idPrefix}-${m.id}`}
                label={nameOf(m)}
                info={<MissionInfoButton mission={m} onOpen={() => onInfo(m)} />}
                value={times}
                min={timesOf(base, m.id)}
                max={timesAllowed(m)}
                unit="번"
                onChange={(next) => onChange(m.id, next)}
              />
            </li>
          )
        })}
      </ul>
    </Fold>
  )
}

// ── 뽑기 시작한 뒤에 빠진 성공 더하기 ────────────────

/**
 * 확인할 때 빠뜨린 성공만 더한다 [확정 2026-12-29]. 이미 인정한 것은 뺄 수 없고,
 * 볼러가 미리 고르지 않은 사이드 미션은 나오지 않는다. 더한 만큼 뽑기권이 늘고, 뽑을 수 있으면 볼러용 화면에서 바로 이어서 뽑는다
 */
function Adding({ entry }: { entry: Entry }) {
  const { state } = useAppState()
  const now = useNow()
  // 처음 연 때로 정한다. 더하고 직원 화면으로 가는 사이에 다른 화면이 비치지 않게
  const [can] = useState(() => canAddMissed(state, entry, now))
  return can ? <AddMissed entry={entry} /> : <Opened entry={entry} />
}

function AddMissed({ entry }: { entry: Entry }) {
  const { state, update, saveFailed } = useAppState()
  const setup = setupOf(state, entry)
  const { no } = entry
  const name = useTeamName()(entry)
  const goStaff = useGoStaff()
  const swept = useSwept(entry)
  const [base] = useState(() => marksOf(entry))
  const [marks, setMarks] = useState(base)
  /** 막대에 띄우는 안내: 아무것도 누르지 않음 / 저장하지 못함 */
  const [notice, setNotice] = useState<'none' | 'failed' | null>(null)
  if (notice === 'failed' && !saveFailed) setNotice(null) // 다시 저장이 되면 알림을 거둔다
  // 받은 장수는 처음 연 때로 둔다. 더하고 직원 화면으로 가는 사이에 두 번 더한 것처럼 비치지 않게.
  // 여는 동안 볼러가 뽑거나 직원이 취소한 장수는 바로 뺀다
  const [awarded] = useState(entry.awarded)
  const left = awarded - entry.drawn - entry.voided
  const count = (of: Marks) => countAward(setup, { passed: true, ...of }).total
  const more = count(marks) - count(base)
  const wait = useWait(entry)
  const drawing = useShownDrawing()?.no === no
  const opening = useOpeningLast(entry)
  const isPaused = state.status === 'paused'

  const add = () => {
    if (more === 0) return setNotice('none')
    let done: Entry | undefined
    // 누르는 순간 볼러용 화면을 다른 팀이 쓰고 있으면 더하기만 한다
    const change = isInTheWay(readInUse(), entry) ? addMissed : addMissedAndStart
    const saved = update((s) => {
      const next = swept(s) ? null : change(s, no, marks)
      done = next?.entries.find((e) => e.no === no)
      return next ?? s
    })
    if (!saved) return setNotice('failed')
    if (!done) return goStaff(CHANGED)
    // 볼러가 열고 있는 캡슐이 마지막 1등이면 이어서 뽑지 못하지만, 다 열 때까지는 드러내지 않는다. 다 열면 이 말도 거둔다
    const next =
      opening && !isPaused
        ? '캡슐을 다 연 뒤에 이어서 뽑아요.'
        : done.status === 'drawing' || drawing
          ? `볼러용 화면에서 ${ticketsLeft(done)}장을 뽑아요.`
          : '뽑기 대기에서 이어서 뽑아 주세요.'
    goStaff(`${name}에 뽑기권 ${more}장을 더했어요. ${next}`)
  }

  return (
    <section className="check-page page-with-bar">
      <div className="page-stack">
        <div>
          <Title entry={entry}>{ADD_TITLE}</Title>
          <p className="page-lead">
            확인할 때 빠뜨린 성공만 눌러 주세요. 더한 뽑기권은 다시 줄일 수 없어요.
            {setup.missions.some((m) => m.kind === 'personal') && (
              <>
                <br />
                미리 고르지 않은 사이드 미션은 더할 수 없어요.
              </>
            )}
          </p>
        </div>
        <OldSetupNote entry={entry} />
        <MissionChecks
          entry={entry}
          marks={marks}
          base={base}
          onChange={(next) => {
            setNotice(null)
            setMarks(next)
          }}
        />
      </div>
      <div className="action-bar join-bar">
        <div className="join-status" role="status">
          <p className="action-total">
            {more === 0 ? (
              '빠진 성공을 눌러 주세요.'
            ) : opening ? (
              <>
                더하기 <strong>{more}장</strong>
              </>
            ) : (
              <>
                <span>
                  남은 {left}장 + 더하기 {more}장 ={' '}
                </span>
                <strong>{left + more}장</strong>
              </>
            )}
          </p>
          {notice === 'none' && <p className="join-blocked">더할 성공을 먼저 눌러 주세요.</p>}
          {notice === 'failed' && <p className="join-blocked join-failed">{SAVE_FAILED}</p>}
          {more > 0 && notice === null && !drawing && (
            <p className="check-wait">
              {wait ? `${wait.why} 지금은 더하기만 해요. ${wait.when} 뽑아요.` : '더하면 볼러용 화면에서 바로 뽑아요.'}
            </p>
          )}
        </div>
        <button
          type="button"
          className={`button ${more > 0 ? 'button--accent' : 'button--ink'} action-next`}
          onClick={(e) => isFirstPress(e) && add()}
        >
          {more > 0 ? `${more}장 더하기` : '더하기'}
        </button>
      </div>
    </section>
  )
}

const ADD_TITLE = '빠진 성공 더하기'

// ── 성공 확인을 고칠 수 없는 팀 ──────────────────────

/** 이미 뽑기 시작했거나 취소한 팀. 남은 장수가 있으면 이어서 뽑는다 */
function Closed({ entry }: { entry: Entry }) {
  const { state, update, saveFailed } = useAppState()
  const goStaff = useGoStaff()
  const [failed, setFailed] = useState(false)
  if (failed && !saveFailed) setFailed(false) // 다시 저장이 되면 알림을 거둔다
  const { no, drawn } = entry
  const status = useShownDrawing()?.no === no ? 'drawing' : entry.status
  const name = useTeamName()(entry)
  const left = ticketsLeft(entry)
  const wait = useWait(entry)
  const opening = useOpeningLast(entry)
  const now = useNow()

  const resume = () => {
    // 방금 볼러가 고르기 시작했으면 까닭이 곧 이 화면에 나온다
    if (isInTheWay(readInUse(), entry)) return
    let after: Entry | undefined
    const saved = update((s) => {
      const next = startDrawing(s, no)
      after = next?.entries.find((e) => e.no === no)
      return next ?? s
    })
    if (saved && after) goStaff(startedText(name, after))
    else setFailed(true)
  }

  return (
    <section className="page-stack">
      <Title entry={entry}>{status === 'cancelled' ? '취소됨' : '뽑기'}</Title>
      <p className="page-lead">
        {status === 'cancelled'
          ? comesBack(state, no, now)
            ? '남은 팀을 한꺼번에 정리할 때 취소했어요. 직원 화면의 ‘되돌리기’를 누르면 그때 정리한 팀이 함께 돌아와요.'
            : cancelNote(state)
          : opening
            ? '볼러용 화면에서 캡슐을 열고 있어요. 성공 확인은 고칠 수 없어요.'
            : `이미 ${drawn}장을 뽑아 성공 확인은 고칠 수 없어요. ${left > 0 ? `남은 뽑기권은 ${left}장이에요.` : '남은 뽑기권이 없어요.'}`}
      </p>
      {status === 'ready' && wait && !opening && (
        <p className="card staff-notice">
          {wait.why} 지금은 뽑을 수 없어요. {wait.when} 이어서 뽑아요.
        </p>
      )}
      {failed && (
        <p className="field-error" role="alert">
          {SAVE_FAILED}
        </p>
      )}
      <div className="staff-actions">
        {status === 'ready' && !wait && (
          <button type="button" className="button button--accent" onClick={(e) => isFirstPress(e) && resume()}>
            {left}장 이어서 뽑기
          </button>
        )}
        {status !== 'drawing' && drawn > 0 && (
          <Link to={prizesPath(no)} replace className="button button--line">
            뽑은 상품 보기
          </Link>
        )}
        {canAddMissed(state, entry, now) && (
          <Link to={missedPath(no)} replace className="button button--line">
            {ADD_TITLE}
          </Link>
        )}
        <Link to={ROUTES.staff.path} replace className="button button--line">
          직원 화면으로
        </Link>
      </div>
    </section>
  )
}
