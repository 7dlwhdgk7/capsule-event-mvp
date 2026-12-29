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
import { inUseText } from '../components/inUseText'
import type { Wait } from '../components/inUseText'
import { nameOf } from '../components/missionText'
import { isFirstPress } from '../components/press'
import { targetNotes } from '../components/targetNotes'
import {
  acceptEntry,
  cancelEntry,
  clearJudgement,
  countAward,
  drawingEntry,
  hasOldSetup,
  judgeAndStart,
  judgeEntry,
  setupOf,
  startDrawing,
  ticketsLeft,
  timesAllowed,
  timesOf,
} from '../domain/entry'
import type { Judgement } from '../domain/entry'
import { DRAWS_PER_MISSION } from '../domain/setup'
import type { AppState, Entry, EventStatus, Mission } from '../domain/types'
import { ROUTES, prizesPath } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { readInUse, useInUse } from '../storage/inUse'
import type { InUse } from '../storage/inUse'
import { useShownStatus } from '../storage/useShownStatus'

const SAVE_FAILED = '저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.'

// 번호 하나를 여는 화면 (B-06·B-16, Task 9-2). 접수 대기면 접수, 볼링 중부터 첫 뽑기 전까지는 성공 확인.
export default function StaffCheck() {
  const { state } = useAppState()
  const [params] = useSearchParams()
  const entry = state.entries.find((e) => String(e.no) === params.get('no'))
  // 번호마다 새로 시작한다. 앞 번호에서 누르던 것이 남지 않게
  return entry ? <Opened key={entry.no} entry={entry} /> : <NoEntry title={ROUTES.check.title} />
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
  return inUseText(inUse)
}

/** 뽑기를 시작한 뒤 직원 화면에 알리는 한 줄. 볼러용 화면은 저절로 뽑기권을 알리는 화면으로 바뀐다 [확정 2026-12-29] */
const started = (e: Entry) => `${e.no}번의 뽑기를 시작했어요. 볼러용 화면에서 ${ticketsLeft(e)}장을 뽑아요.`

/** 이 미션의 성공 횟수를 times 번으로 맞춘다 */
const withTimes = (ids: readonly string[], id: string, times: number): string[] => [
  ...ids.filter((x) => x !== id),
  ...Array.from({ length: times }, () => id),
]

function Judge({ entry }: { entry: Entry }) {
  const { state, update, saveFailed } = useAppState()
  const setup = setupOf(state, entry)
  const { no, players } = entry
  const people = players.length
  const goStaff = useGoStaff()

  const [passed, setPassed] = useState(entry.passed)
  const [succeeded, setSucceeded] = useState(() => players.map((p) => p.succeeded))
  const [team, setTeam] = useState(entry.teamSucceeded)
  /** 막대에 띄우는 안내: 달성 점수를 먼저 눌러야 함 / 저장하지 못함 */
  const [notice, setNotice] = useState<'score' | 'failed' | null>(null)
  if (notice === 'failed' && !saveFailed) setNotice(null) // 다시 저장이 되면 알림을 거둔다
  const firstChoice = useRef<HTMLInputElement>(null)
  /** 뜻을 보고 있는 미션 */
  const [info, setInfo] = useState<Mission | null>(null)
  /** 이미 저장한 번호를 다시 열었는지. 처음 연 때로 정해, 직원 화면으로 돌아가는 사이에 글이 바뀌지 않게 한다 */
  const [reopened] = useState(entry.status !== 'bowling')

  const anyMission = setup.missions.length > 0
  const side = setup.missions.filter((m) => m.kind === 'personal')
  const solo = setup.missions.filter((m) => m.kind === 'solo')
  const teamMissions = people > 1 ? setup.missions.filter((m) => m.kind === 'team') : []
  const judgement: Judgement = { passed: passed === true, succeeded, teamSucceeded: team }
  const award = countAward(setup, judgement)
  const hidden = award.solo + award.team
  // 이벤트에 없는 것은 말하지 않는다: 사이드 미션을 켜지 않았으면 '사이드 0'도 적지 않는다
  const sum = [
    `기본 ${award.base}`,
    side.length > 0 && `사이드 ${award.personal}`,
    hidden > 0 && `히든 ${hidden}`,
  ].filter((part) => part !== false)
  const wait = whyNotNow(state, useShownStatus(), no, useInUse())

  // 달성 점수를 통과해야 미션 성공을 누를 수 있다 [확정 2026-12-16]
  const locked = passed !== true
  const tellLocked = () => setNotice('score')
  const changePlayer = (player: number, id: string, times: number) => {
    setNotice(null)
    setSucceeded((all) => all.map((ids, i) => (i === player ? withTimes(ids, id, times) : ids)))
  }

  const finish = () => {
    if (passed === null) {
      if (anyMission) setNotice('score')
      firstChoice.current?.focus()
      return
    }
    let after: Entry | undefined
    // 화면이 다시 그려지기 전에 볼러가 고르기 시작했을 수도 있어 누르는 순간에 한 번 더 본다
    const judge = readInUse() ? judgeEntry : judgeAndStart
    const saved = update((s) => {
      const next = judge(s, no, judgement)
      after = next?.entries.find((e) => e.no === no)
      return next ?? s
    })
    if (!saved || !after) setNotice('failed')
    else if (after.status === 'drawing') goStaff(started(after))
    else if (after.status === 'done') goStaff(`${no}번은 0장으로 끝냈어요. 잘못 눌렀다면 ‘끝난 번호’에서 고칠 수 있어요.`)
    else goStaff(`${no}번의 뽑기권 ${after.awarded}장을 저장했어요.`)
  }

  return (
    <section className="check-page page-with-bar">
      <div className="page-stack">
        <div>
          <Title entry={entry}>{ROUTES.check.title}</Title>
          <p className="page-lead">
            {reopened
              ? '이미 저장한 성공 확인이에요. 번호를 잘못 눌렀다면 맨 아래 ‘볼링 중으로 되돌리기’를 눌러 주세요.'
              : '점수판을 보고 눌러 주세요.'}
            {anyMission && (
              <>
                <br />
                모든 미션은 한 게임 안에서 판정해요.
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
                          locked={locked}
                          onLocked={tellLocked}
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
                      locked={locked}
                      onLocked={tellLocked}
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
              ids={team}
              locked={locked}
              onLocked={tellLocked}
              onInfo={setInfo}
              onChange={(id, times) => {
                setNotice(null)
                setTeam((ids) => withTimes(ids, id, times))
              }}
            />
          </section>
        )}

        {entry.status === 'bowling' ? <CancelNumber entry={entry} /> : <BackToBowling entry={entry} />}
      </div>
      {info && <MissionInfoSheet mission={info} ticket={ticketFor(info)} onClose={() => setInfo(null)} />}

      <div className="action-bar join-bar">
        <div className="join-status" role="status">
          <p className="action-total">
            {passed === null ? (
              '달성 점수부터 눌러 주세요.'
            ) : (
              <>
                {passed && <span>{sum.length === 1 ? '기본 뽑기권 ' : `${sum.join(' + ')} = `}</span>}
                <strong>{award.total}장</strong>
              </>
            )}
          </p>
          {notice === 'score' && <p className="join-blocked">달성 점수를 통과해야 미션 성공을 누를 수 있어요.</p>}
          {notice === 'failed' && <p className="join-blocked join-failed">{SAVE_FAILED}</p>}
          {wait && award.total > 0 && notice === null && (
            <p className="check-wait">
              {wait.why} 지금은 저장만 해요. {wait.when} 뽑아요.
            </p>
          )}
        </div>
        <button
          type="button"
          className={`button ${passed !== null && award.total === 0 ? 'button--ink' : 'button--accent'} action-next`}
          onClick={(e) => isFirstPress(e) && finish()}
        >
          {passed === null
            ? '뽑기 시작'
            : award.total === 0
              ? '0장으로 끝내기'
              : wait
                ? `${award.total}장 저장하기`
                : `${award.total}장 뽑기 시작`}
        </button>
      </div>
    </section>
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
        text="번호를 잘못 눌렀을 때 써요. 이 번호에 누른 성공 확인을 지우고, 볼링을 마친 뒤 다시 확인해요."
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
  locked,
  onLocked,
  onInfo,
  onChange,
}: {
  mission: Mission
  on: boolean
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
        aria-disabled={locked || undefined}
        onClick={(e) => {
          if (!isFirstPress(e)) return
          if (locked) onLocked()
          else onChange(!on)
        }}
      >
        <span className="mission-mark" aria-hidden="true" />
        <span className="mission-name">{nameOf(mission)}</span>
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
                min={0}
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
    if (readInUse()) return
    let after: Entry | undefined
    const saved = update((s) => {
      const next = startDrawing(s, no)
      after = next?.entries.find((e) => e.no === no)
      return next ?? s
    })
    if (saved && after) goStaff(started(after))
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
        <Link to={ROUTES.staff.path} replace className="button button--line">
          직원 화면으로
        </Link>
      </div>
    </section>
  )
}
