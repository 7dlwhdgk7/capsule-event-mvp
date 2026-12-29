import { useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ConfirmButton } from '../components/ConfirmButton'
import { Fold } from '../components/Fold'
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
import {
  acceptEntry,
  addMissed,
  addMissedAndStart,
  canAddMissed,
  cancelEntry,
  clearJudgement,
  countAward,
  drawingEntry,
  earlyTimes,
  hasOldSetup,
  judgeAndStart,
  judgeEntry,
  recordHidden,
  setupOf,
  startDrawing,
  ticketsLeft,
  timesAllowed,
  timesOf,
} from '../domain/entry'
import type { Judgement } from '../domain/entry'
import { DRAWS_PER_MISSION } from '../domain/setup'
import type { AppState, Entry, EventStatus, Mission } from '../domain/types'
import { ROUTES, missedPath, prizesPath } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { isInTheWay, readInUse, useInUse } from '../storage/inUse'
import type { InUse } from '../storage/inUse'
import { useShownStatus } from '../storage/useShownStatus'

const SAVE_FAILED = '저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.'

/** 직원이 누르는 성공 표시: 볼러마다, 그리고 팀 */
type Marks = Omit<Judgement, 'passed'>

// 번호 하나를 여는 화면 (B-06·B-16, Task 9-2). 접수 대기면 접수, 볼링 중부터 첫 뽑기 전까지는 성공 확인.
// 뽑기 시작한 뒤에는 고칠 수 없고, 빠뜨린 성공만 더할 수 있다 [확정 2026-12-29].
export default function StaffCheck() {
  const { state } = useAppState()
  const [params] = useSearchParams()
  const entry = state.entries.find((e) => String(e.no) === params.get('no'))
  if (!entry) return <NoEntry title={ROUTES.check.title} />
  // 번호마다 새로 시작한다. 앞 번호에서 누르던 것이 남지 않게
  return params.has('add') ? <Adding key={`add-${entry.no}`} entry={entry} /> : <Opened key={entry.no} entry={entry} />
}

function Opened({ entry }: { entry: Entry }) {
  // 처음 연 때의 상태로 화면을 정한다. 접수하기를 누르고 직원 화면으로 가는 사이에 성공 확인이 비치지 않게
  const [first] = useState(entry)
  if (first.status === 'waiting') return <Accept entry={entry} />
  if (first.status !== 'cancelled' && first.drawn === 0) return <Judge entry={entry} />
  return <Closed entry={entry} />
}

const Title = ({ entry, children }: { entry: Entry; children: ReactNode }) => (
  <h1 className="page-title">
    {entry.no}번 {children} <span className="join-of">{entry.players.length}명</span>
  </h1>
)

/** 번호를 받은 뒤에 미션이나 달성 점수가 바뀌었으면, 이 화면의 미션이 지금 이벤트와 다르다고 알린다 [확정 2026-12-22] */
function OldSetupNote({ entry }: { entry: Entry }) {
  const { state } = useAppState()
  if (!hasOldSetup(state, entry)) return null
  return (
    <p className="card staff-notice">
      미션이나 달성 점수를 바꾸기 전에 받은 번호예요. 이 번호는 받을 때의 내용으로 확인해 주세요.
    </p>
  )
}

/** 결과 한 줄을 들고 직원 화면으로 돌아간다 */
function useGoStaff() {
  const navigate = useNavigate()
  return (done: string) => void navigate(ROUTES.staff.path, { replace: true, state: { done } })
}

// ── 접수 ─────────────────────────────────────────────

function Accept({ entry }: { entry: Entry }) {
  const { state, update, saveFailed } = useAppState()
  const goStaff = useGoStaff()
  const [failed, setFailed] = useState(false)
  if (failed && !saveFailed) setFailed(false) // 다시 저장이 되면 알림을 거둔다
  const side = setupOf(state, entry).missions.filter((m) => m.kind === 'personal')

  const accept = () => {
    if (update((s) => acceptEntry(s, entry.no) ?? s)) goStaff(`${entry.no}번을 접수했어요.`)
    else setFailed(true)
  }

  return (
    <section className="check-page page-with-bar">
      <div className="page-stack">
        <div>
          <Title entry={entry}>접수</Title>
          <p className="page-lead">
            {side.length > 0 ? '달성 점수와 고른 미션을 확인하고 접수해 주세요.' : '달성 점수를 확인하고 접수해 주세요. 미리 고른 미션은 없어요.'}
          </p>
        </div>
        <OldSetupNote entry={entry} />
        <TargetCard entry={entry} />
        {/* 볼러가 본 것과 같은 이름만 [확정 2026-12-29] */}
        {side.length > 0 && <PickedLines picks={entry.players.map((p) => p.picks)} kinds={entry.players.map((p) => p.kind)} side={side} />}
        <CancelNumber entry={entry} />
      </div>
      <div className="action-bar join-bar">
        {failed && (
          <p className="action-reason join-failed" role="alert">
            {SAVE_FAILED}
          </p>
        )}
        <button type="button" className="button button--accent action-next" onClick={(e) => isFirstPress(e) && accept()}>
          접수하기
        </button>
      </div>
    </section>
  )
}

/** 번호 취소. 접수하기 전과 볼링 중에 할 수 있다 [확정 2026-12-21] */
function CancelNumber({ entry }: { entry: Entry }) {
  const { update } = useAppState()
  const goStaff = useGoStaff()
  return (
    <div className="check-undo">
      <ConfirmButton
        label="번호 취소"
        title={`${entry.no}번을 취소할까요?`}
        text="취소한 번호는 되살릴 수 없어요. 다시 도전하려면 볼러가 새 번호를 받아야 해요."
        action="번호 취소하기"
        danger
        onConfirm={() => {
          const saved = update((s) => cancelEntry(s, entry.no) ?? s)
          if (saved) goStaff(`${entry.no}번을 취소했어요.`)
          return saved
        }}
      />
    </div>
  )
}

// ── 성공 확인 ────────────────────────────────────────

/** 지금 뽑기를 시작할 수 없는 까닭과 뽑을 수 있는 때. 시작할 수 있으면 null */
function whyNotNow(state: AppState, status: EventStatus, no: number, inUse: InUse | null): Wait | null {
  if (status === 'paused') return { why: '이벤트가 멈춰 있어', when: '다시 시작한 뒤에' }
  if (status === 'awaiting-round') return { why: '새 회차를 기다리고 있어', when: '새 회차를 연 뒤에' }
  if (status === 'preparing') return { why: '이벤트가 열려 있지 않아', when: '이벤트를 연 뒤에' }
  const other = drawingEntry(state)
  if (other) return other.no !== no ? { why: `${other.no}번이 뽑는 중이라`, when: `${other.no}번이 끝난 뒤에` } : null
  // 볼러용 화면을 다른 팀이 쓰고 있으면 고르던 것이 사라지지 않게 기다린다 [확정 2026-12-29]
  // 여는 캡슐이 마지막 1등이면 이 번호도 바로 이어서 뽑지 못한다. 무엇이 나왔는지는 말하지 않고, 다 열기를 기다린다고만 한다
  return isInTheWay(inUse, no) || state.status !== 'open' ? inUseText(inUse) : null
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
  const goStaff = useGoStaff()

  const [passed, setPassed] = useState(entry.passed)
  const [marks, setMarks] = useState(() => marksOf(entry))
  /** 막대에 띄우는 안내: 달성 점수를 먼저 눌러야 함 / 저장하지 못함 */
  const [notice, setNotice] = useState<'score' | 'failed' | null>(null)
  if (notice === 'failed' && !saveFailed) setNotice(null) // 다시 저장이 되면 알림을 거둔다
  const firstChoice = useRef<HTMLInputElement>(null)
  /** 이미 저장한 번호를 다시 열었는지. 처음 연 때로 정해, 직원 화면으로 돌아가는 사이에 글이 바뀌지 않게 한다 */
  const [reopened] = useState(entry.status !== 'bowling')
  /** 한 장도 뽑지 않았는데 남은 장수를 모두 취소한 번호인지 */
  const [voided] = useState(entry.voided > 0)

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
  const wait = whyNotNow(state, useShownStatus(), no, useInUse())
  /** 볼러용 화면에서 이 번호가 인증을 기다리는 중인지 */
  const claiming = useClaim()?.no === no

  // 달성 점수를 통과해야 미션 성공을 누를 수 있다 [확정 2026-12-16].
  // 히든 미션은 볼링 중에 성공하는 즉시 확인받으므로 점수보다 먼저 누를 수 있다 [확정 2026-12-29]
  const locked = passed !== true
  const hiddenLocked = passed === false
  const tellLocked = () => setNotice('score')
  /** 점수는 아직 누르지 않고 히든 미션만 새로 눌렀다: 그것만 저장하고 볼링 중으로 둔다. 인증을 기다리는 팀은 볼링을 마쳤으므로 점수까지 누른다 */
  const onlyHidden = passed === null && !claiming && !isSameMarks(marks, marksOf(entry))

  const saveHidden = () => {
    let after: Entry | undefined
    const saved = update((s) => {
      const next = recordHidden(s, no, { solo: marks.succeeded.map((ids) => [...ids]), team: [...marks.teamSucceeded] })
      after = next?.entries.find((e) => e.no === no)
      return next ?? s
    })
    if (!saved || !after) setNotice('failed')
    else if (earlyTimes(after) === 0) goStaff(`${no}번에 저장한 히든 미션을 지웠어요.`)
    else goStaff(`${no}번의 히든 미션 성공을 저장했어요. 달성 점수를 통과하면 뽑기권에 더해요.`)
  }

  const finish = () => {
    if (onlyHidden) return saveHidden()
    if (passed === null) {
      if (side.length > 0) setNotice('score')
      firstChoice.current?.focus()
      return
    }
    let after: Entry | undefined
    // 화면이 다시 그려지기 전에 볼러가 고르기 시작했을 수도 있어 누르는 순간에 한 번 더 본다
    const judge = isInTheWay(readInUse(), no) ? judgeEntry : judgeAndStart
    const saved = update((s) => {
      const next = judge(s, no, judgement)
      after = next?.entries.find((e) => e.no === no)
      return next ?? s
    })
    if (!saved || !after) setNotice('failed')
    else if (after.status === 'drawing') goStaff(`${no}번의 인증을 확인했어요. 볼러용 화면에서 ${ticketsLeft(after)}장을 뽑아요.`)
    // 볼러용 화면에는 0장이라고 나오지 않는다. 직원이 말로 알려 준다 [확정 2026-12-29]
    else if (after.status === 'done') goStaff(`${no}번은 0장으로 끝냈어요. 볼러에게 알려 주세요. 잘못 눌렀다면 ‘끝난 번호’에서 고칠 수 있어요.`)
    else goStaff(`${no}번의 뽑기권 ${after.awarded}장을 저장했어요.`)
  }

  return (
    <section className="check-page page-with-bar">
      <div className="page-stack">
        <div>
          <Title entry={entry}>{ROUTES.check.title}</Title>
          {/* 볼러가 인증을 요청하거나 거두어도 줄 수를 그대로 둔다. 바뀌면 누르려던 미션 칸이 손가락 밑에서 밀린다. 기다린다는 말은 아래 막대에 */}
          <p className="page-lead">
            {voided
              ? '뽑기권을 모두 취소한 번호예요. 성공을 다시 확인하면 뽑기권이 되살아나요.'
              : reopened
                ? '이미 저장한 성공 확인이에요. 아직 볼링을 치는 팀이면 맨 아래 ‘볼링 중으로 되돌리기’를 눌러 주세요.'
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

        {entry.status === 'bowling' ? <CancelNumber entry={entry} /> : <BackToBowling entry={entry} />}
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
 * 이 번호가 넘어야 하는 점수. 받을 때의 이벤트 내용과 그때까지 오른 점수로 정해져 있다 [확정 2026-12-24].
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

/** 성공 확인을 지우고 볼링 중으로. 아직 치고 있는 다른 팀의 번호에 잘못 눌렀을 때 [제안] */
function BackToBowling({ entry }: { entry: Entry }) {
  const { update } = useAppState()
  const goStaff = useGoStaff()
  return (
    <div className="check-undo">
      <ConfirmButton
        label="볼링 중으로 되돌리기"
        title={`${entry.no}번을 볼링 중으로 되돌릴까요?`}
        text={
          '번호를 잘못 눌렀을 때 써요. 이 번호에 누른 성공 확인을 지우고, 볼링을 마친 뒤 다시 확인해요.' +
          (earlyTimes(entry) > 0 ? ' 볼링 중에 저장한 히든 미션은 남아요.' : '')
        }
        action="볼링 중으로 되돌리기"
        onConfirm={() => {
          const saved = update((s) => clearJudgement(s, entry.no) ?? s)
          if (saved) goStaff(`${entry.no}번을 볼링 중으로 되돌렸어요.`)
          return saved
        }}
      />
    </div>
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
  // 처음 연 때로 정한다. 더하고 직원 화면으로 가는 사이에 다른 화면이 비치지 않게
  const [can] = useState(() => canAddMissed(state, entry))
  return can ? <AddMissed entry={entry} /> : <Opened entry={entry} />
}

function AddMissed({ entry }: { entry: Entry }) {
  const { state, update, saveFailed } = useAppState()
  const setup = setupOf(state, entry)
  const { no } = entry
  const goStaff = useGoStaff()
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
  const wait = whyNotNow(state, useShownStatus(), no, useInUse())
  const drawing = drawingEntry(state)?.no === no

  const add = () => {
    if (more === 0) return setNotice('none')
    let done: Entry | undefined
    // 누르는 순간 볼러용 화면을 다른 팀이 쓰고 있으면 더하기만 한다
    const change = isInTheWay(readInUse(), no) ? addMissed : addMissedAndStart
    const saved = update((s) => {
      const next = change(s, no, marks)
      done = next?.entries.find((e) => e.no === no)
      return next ?? s
    })
    if (!saved || !done) return setNotice('failed')
    goStaff(
      `${no}번에 뽑기권 ${more}장을 더했어요. ` +
        (done.status === 'drawing' ? `볼러용 화면에서 ${ticketsLeft(done)}장을 뽑아요.` : '뽑기 대기에서 이어서 뽑아 주세요.'),
    )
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

// ── 성공 확인을 고칠 수 없는 번호 ────────────────────

/** 이미 뽑기 시작한 번호나 취소한 번호. 남은 장수가 있으면 이어서 뽑는다 */
function Closed({ entry }: { entry: Entry }) {
  const { state, update, saveFailed } = useAppState()
  const goStaff = useGoStaff()
  const [failed, setFailed] = useState(false)
  if (failed && !saveFailed) setFailed(false) // 다시 저장이 되면 알림을 거둔다
  const { no, status, drawn } = entry
  const left = ticketsLeft(entry)
  const wait = whyNotNow(state, useShownStatus(), no, useInUse())

  const resume = () => {
    // 방금 볼러가 고르기 시작했으면 까닭이 곧 이 화면에 나온다
    if (isInTheWay(readInUse(), no)) return
    let after: Entry | undefined
    const saved = update((s) => {
      const next = startDrawing(s, no)
      after = next?.entries.find((e) => e.no === no)
      return next ?? s
    })
    if (saved && after) goStaff(startedText(after))
    else setFailed(true)
  }

  return (
    <section className="page-stack">
      <Title entry={entry}>{status === 'cancelled' ? '취소됨' : '뽑기'}</Title>
      <p className="page-lead">
        {status === 'cancelled'
          ? '취소한 번호는 되살릴 수 없어요. 다시 도전하려면 볼러가 새 번호를 받아야 해요.'
          : `이미 ${drawn}장을 뽑아 성공 확인은 고칠 수 없어요. ${left > 0 ? `남은 뽑기권은 ${left}장이에요.` : '남은 뽑기권이 없어요.'}`}
      </p>
      {status === 'ready' && wait && (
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
        {canAddMissed(state, entry) && (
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
