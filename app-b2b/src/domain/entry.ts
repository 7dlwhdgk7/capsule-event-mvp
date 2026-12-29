// 접수 번호와 뽑기권 규칙 (Task 4): B-16 미션 고르기와 접수, B-06 성공 확인, B-08 멈춘 뽑기 이어 하기
// 모든 함수는 받은 상태를 바꾸지 않는다. 할 수 없는 일이면 null 을 돌려준다.

import { drawCapsule } from './capsule'
import { kindsToAsk, raisedScore } from './score'
import { DRAWS_PER_MISSION, isSameRules } from './setup'
import type { AppState, DrawRecord, EarlyHidden, Entry, EventSetup, Mission, Player, PlayerKind } from './types'

/** 번호 하나로 접수할 수 있는 팀 인원 [제안] */
export const MAX_PLAYERS = 6

/** 같은 히든 미션을 인정하는 최대 횟수 [제안]. 혼자 하는 것은 한 사람당, 팀 미션은 한 번호당. 직원이 잘못 눌러 장수가 크게 늘지 않게 */
export const MAX_HIDDEN_REPEAT = 10

// ── 뽑기권 계산 ──────────────────────────────────────

/** 직원이 포스기를 보고 누른 결과 */
export type Judgement = {
  /** 팀 합계가 달성 점수를 통과했는지 */
  passed: boolean
  /** 볼러마다 성공한 사이드 미션과 혼자 하는 히든 미션 id. 볼러 1, 볼러 2 순서. 히든은 성공한 횟수만큼 넣는다 */
  succeeded: readonly (readonly string[])[]
  /** 팀이 성공한 팀 미션 id. 여러 번 성공하면 같은 id 를 그 횟수만큼 넣는다 */
  teamSucceeded: readonly string[]
}

/** 받는 장수와 그 내용. 직원 화면에서 "기본 4 + 사이드 1 = 5장"처럼 보여 준다. 히든은 solo 와 team 을 더해 눌렀을 때만 붙인다 */
export type Award = { base: number; personal: number; solo: number; team: number; total: number }

/**
 * 달성 점수를 통과하면 기본 뽑기권(1인당)을 주고, 성공한 미션의 뽑기권을 더한다.
 * 히든 미션은 성공할 때마다 준다 [확정 2026-12-17]. 혼자 하는 것은 그 사람에게, 팀 미션은 인원과 관계없이 팀에 준다 [제안].
 * 통과하지 못하면 모든 미션이 실패이므로 0장 [확정 2026-12-16].
 */
export function countAward(setup: EventSetup, { passed, succeeded, teamSucceeded }: Judgement): Award {
  if (!passed) return { base: 0, personal: 0, solo: 0, team: 0, total: 0 }
  const drawsOf = (ids: readonly string[], kind: Mission['kind']) =>
    ids.filter((id) => missionOf(setup, id, kind) !== undefined).length * DRAWS_PER_MISSION

  const base = setup.baseDraws * succeeded.length
  const personal = drawsOf(succeeded.flat(), 'personal')
  const solo = drawsOf(succeeded.flat(), 'solo')
  const team = drawsOf(teamSucceeded, 'team')
  return { base, personal, solo, team, total: base + personal + solo + team }
}

/** 이 미션이 몇 번 들어 있는지. 히든 미션은 성공한 횟수만큼 같은 id 가 들어 있다 */
export const timesOf = (ids: readonly string[], id: string): number => ids.filter((x) => x === id).length

const missionOf = (setup: EventSetup, id: string, kind: Mission['kind']) =>
  setup.missions.find((m) => m.id === id && m.kind === kind)

/** 이 번호의 미션과 달성 점수. 번호를 받은 뒤에 바뀌었어도 받을 때의 내용이다 [확정 2026-12-22] */
export const setupOf = (state: AppState, { pastSetup }: Entry): EventSetup =>
  (pastSetup === undefined ? undefined : state.pastSetups?.[pastSetup]) ?? state.setup

/** 이 번호를 받은 뒤에 미션이나 달성 점수가 바뀌었는지. 이벤트 이름이나 고를 수 있는 미션 수만 바뀐 것은 세지 않는다 */
export const hasOldSetup = (state: AppState, entry: Entry): boolean => !isSameRules(setupOf(state, entry), state.setup)

/** 번호를 받고 아직 첫 뽑기를 하지 않은 팀. 끝났거나 취소한 번호는 아니다 */
export const isBeforeFirstDraw = (e: Entry): boolean => e.drawn === 0 && e.status !== 'done' && e.status !== 'cancelled'

/** 남은 장수 = 받은 장수 − 뽑은 장수 − 취소한 장수 */
export function ticketsLeft(entry: Entry): number {
  return entry.awarded - entry.drawn - entry.voided
}

// ── 볼러: 미션 고르고 번호 받기 ──────────────────────

/**
 * 팀을 등록하고 다음 번호를 붙인다. 이벤트가 진행 중일 때만 할 수 있다.
 * 번호를 받으면 고른 미션을 바꿀 수 없다 (낙장불입) [확정 2026-12-21]. 그래서 바꾸는 함수를 두지 않는다.
 * 달성 점수도 받을 때의 점수로 정해진다 [확정 2026-12-24].
 * @param picks 볼러마다 고른 사이드 미션 id. 하나도 안 고른 사람은 빈 목록
 * @param kinds 볼러마다 고른 구분. 구분을 묻지 않는 이벤트(kindsToAsk)면 빈 목록
 */
export function addEntry(
  state: AppState,
  picks: readonly (readonly string[])[],
  now: string,
  kinds: readonly PlayerKind[] = [],
): AppState | null {
  if (state.status !== 'open' || !arePicksAllowed(state.setup, picks)) return null
  if (!areKindsAllowed(state.setup, kinds, picks.length)) return null
  const raised = raisedScore(state, Date.parse(now))
  const entry: Entry = {
    // 취소한 번호도 다시 쓰지 않는다
    no: Math.max(0, ...state.entries.map((e) => e.no)) + 1,
    status: 'waiting',
    players: picks.map((ids, i) => ({ picks: [...ids], succeeded: [], ...(kinds.length > 0 && { kind: kinds[i] }) })),
    passed: null,
    teamSucceeded: [],
    awarded: 0,
    drawn: 0,
    voided: 0,
    createdAt: now,
    ...(raised > 0 && { raised }),
  }
  return { ...state, entries: [...state.entries, entry] }
}

/** 팀 인원과 사람마다 고른 미션이 규칙에 맞는지 */
function arePicksAllowed(setup: EventSetup, picks: readonly (readonly string[])[]): boolean {
  return (
    picks.length >= 1 &&
    picks.length <= MAX_PLAYERS &&
    picks.every((ids) => ids.length <= setup.maxPicks && arePersonal(setup, ids))
  )
}

/** 구분을 묻는 이벤트에서는 사람마다 하나씩, 묻지 않는 이벤트에서는 없어야 한다 */
function areKindsAllowed({ scoreRules }: EventSetup, kinds: readonly PlayerKind[], people: number): boolean {
  const asked = kindsToAsk(scoreRules)
  return kinds.length === (asked.length > 0 ? people : 0) && kinds.every((kind) => asked.includes(kind))
}

/** 모두 사이드 미션이고, 같은 미션이 두 번 들어 있지 않은지 */
function arePersonal(setup: EventSetup, ids: readonly string[]): boolean {
  return new Set(ids).size === ids.length && ids.every((id) => missionOf(setup, id, 'personal') !== undefined)
}

/** 한 사람(팀 미션은 한 팀)이 같은 미션을 성공으로 받을 수 있는 횟수. 사이드 미션은 한 번 [확정 2026-12-16] */
export const timesAllowed = ({ kind }: Mission): number => (kind === 'personal' ? 1 : MAX_HIDDEN_REPEAT)

/** 모두 그 칸의 히든 미션이고, 같은 미션은 받을 수 있는 횟수까지만 들어 있는지 */
function areHidden(setup: EventSetup, ids: readonly string[], kind: 'solo' | 'team'): boolean {
  return ids.every((id) => {
    const mission = missionOf(setup, id, kind)
    return mission !== undefined && timesOf(ids, id) <= timesAllowed(mission)
  })
}

/** 한 사람이 성공한 미션이 규칙에 맞는지: 사이드 미션은 고른 것만 한 번씩, 고르지 않은 것은 혼자 하는 히든 미션만 */
function isPlayerSuccess(setup: EventSetup, { picks }: Player, ids: readonly string[]): boolean {
  return (
    arePersonal(setup, ids.filter((id) => picks.includes(id))) &&
    areHidden(setup, ids.filter((id) => !picks.includes(id)), 'solo')
  )
}

// ── 직원: 접수와 성공 확인 ───────────────────────────

/** 접수한다. 볼링을 치러 가는 팀이다 */
export function acceptEntry(state: AppState, no: number): AppState | null {
  return changeEntry(state, no, ['waiting'], () => ({ status: 'bowling' }))
}

/** 번호를 취소한다. 접수하기 전과 볼링 중에 할 수 있다 [확정 2026-12-21]. 취소한 번호는 되살리지 않는다 */
export function cancelEntry(state: AppState, no: number): AppState | null {
  return changeEntry(state, no, ['waiting', 'bowling'], () => ({ status: 'cancelled' }))
}

/** 볼링 중에 확인받은 히든 미션이 모두 몇 번인지 */
export const earlyTimes = ({ early }: Entry): number => (early ? early.solo.flat().length + early.team.length : 0)

/**
 * 볼링 중에 성공한 히든 미션을 바로 적어 둔다 [확정 2026-12-29]: 퍼펙트와 칠 텐은 성공하는 즉시 직원에게 확인받는다.
 * 뽑기권은 볼링을 마치고 달성 점수를 통과해야 받는다. 다시 적으면 앞에 적은 것을 바꾸고, 하나도 없으면 지운다
 */
export function recordHidden(state: AppState, no: number, { solo, team }: EarlyHidden): AppState | null {
  return changeEntry(state, no, ['bowling'], (entry) => {
    const setup = setupOf(state, entry)
    const people = entry.players.length
    if (solo.length !== people || !solo.every((ids) => areHidden(setup, ids, 'solo'))) return null
    if (!areHidden(setup, team, 'team') || (team.length > 0 && people < 2)) return null
    const any = solo.flat().length + team.length > 0
    return { early: any ? { solo: solo.map((ids) => [...ids]), team: [...team] } : undefined }
  })
}

/**
 * 성공 여부를 저장하고 뽑기권을 계산한다. 첫 뽑기 전까지는 다시 눌러 고칠 수 있다. 그 뒤에는 빠진 것만 더한다 (addMissed).
 * 한 장도 뽑지 않고 장수를 잘못 취소했을 때도 다시 누르면 되살아난다.
 * 0장이면 뽑을 것이 없으므로 바로 완료가 된다.
 */
export function judgeEntry(state: AppState, no: number, judgement: Judgement): AppState | null {
  const { passed, succeeded, teamSucceeded } = judgement
  return changeEntry(state, no, ['bowling', 'ready', 'drawing', 'done'], (entry) => {
    const setup = setupOf(state, entry)
    if (entry.drawn > 0) return null
    if (succeeded.length !== entry.players.length) return null
    if (!entry.players.every((p, i) => isPlayerSuccess(setup, p, succeeded[i]))) return null
    if (!areHidden(setup, teamSucceeded, 'team')) return null
    // 혼자 온 볼러에게는 팀 미션이 없다 [제안]
    if (teamSucceeded.length > 0 && entry.players.length < 2) return null

    const awarded = countAward(setup, judgement).total
    return {
      status: awarded > 0 ? 'ready' : 'done',
      passed,
      // 달성 점수를 못 넘기면 성공으로 눌러 둔 미션도 모두 실패로 남긴다
      players: entry.players.map((p, i) => ({ ...p, succeeded: passed ? [...succeeded[i]] : [] })),
      teamSucceeded: passed ? [...teamSucceeded] : [],
      awarded,
      voided: 0,
    }
  })
}

/**
 * 성공 확인을 지우고 볼링 중으로 되돌린다 [제안]. 아직 치고 있는 다른 팀의 번호에 잘못 눌렀을 때 쓴다.
 * 남겨 두면 그 팀이 돌아왔을 때 남의 결과가 눌린 채로 보인다. 한 장이라도 뽑으면 할 수 없다.
 * 볼링 중에 확인받은 히든 미션(early)은 그 팀의 것이므로 남긴다.
 */
export function clearJudgement(state: AppState, no: number): AppState | null {
  return changeEntry(state, no, ['ready', 'drawing', 'done'], (entry) =>
    entry.drawn > 0
      ? null
      : {
          status: 'bowling',
          passed: null,
          players: entry.players.map((p) => ({ ...p, succeeded: [] })),
          teamSucceeded: [],
          awarded: 0,
          voided: 0,
        },
  )
}

/**
 * 성공 여부를 저장하고 바로 뽑기를 시작한다 (성공 확인의 '인증 확인' [확정 2026-12-29]). 이미 저장한 번호를 직원 화면에서 시작하는 것은 startDrawing.
 * 0장이거나 지금 뽑을 수 없는 때(멈춤, 다른 팀이 뽑는 중)에는 저장만 한다. 어느 쪽인지는 번호의 상태로 안다.
 */
export function judgeAndStart(state: AppState, no: number, judgement: Judgement): AppState | null {
  const judged = judgeEntry(state, no, judgement)
  return judged && (startDrawing(judged, no) ?? judged)
}

/**
 * 뽑기 시작한 뒤에 빠진 성공을 더할 수 있는 번호인지 [확정 2026-12-29].
 * 달성 점수를 통과했고, 골랐는데 성공으로 누르지 않은 사이드 미션이나 더 인정할 히든 미션이 있어야 한다
 */
export function canAddMissed(state: AppState, entry: Entry): boolean {
  if (entry.drawn === 0 || entry.passed !== true || entry.status === 'cancelled') return false
  const { missions } = setupOf(state, entry)
  const isLeft = (m: Mission, ids: readonly string[]) => timesOf(ids, m.id) < timesAllowed(m)
  return missions.some((m) => {
    if (m.kind === 'team') return entry.players.length > 1 && isLeft(m, entry.teamSucceeded)
    return entry.players.some((p) => (m.kind === 'solo' || p.picks.includes(m.id)) && isLeft(m, p.succeeded))
  })
}

/**
 * 확인할 때 빠뜨린 성공을 더한다 [확정 2026-12-29]. 뽑는 중이거나 다 뽑은 뒤에도 할 수 있고, 뽑기권이 그만큼 늘어난다.
 * 이미 인정한 성공을 빼거나, 볼러가 미리 고르지 않은 사이드 미션을 더할 수는 없다. 더한 것이 없으면 null.
 * 다 뽑은 번호는 뽑기 대기로 돌아가고, 떠 있던 그 번호의 결과 화면은 닫힌다.
 * 마지막 1등을 뽑은 팀의 결과만 그대로 둔다: 새 회차를 열 때까지 더 뽑을 수 없고, 늘어난 장수도 거기에 보관했다고 나온다
 */
export function addMissed(state: AppState, no: number, { succeeded, teamSucceeded }: Omit<Judgement, 'passed'>): AppState | null {
  const added = changeEntry(state, no, ['ready', 'drawing', 'done'], (entry) => {
    const setup = setupOf(state, entry)
    const { players } = entry
    if (entry.drawn === 0 || entry.passed !== true || succeeded.length !== players.length) return null
    const keeps = (after: readonly string[], before: readonly string[]) =>
      before.every((id) => timesOf(after, id) >= timesOf(before, id))
    if (!players.every((p, i) => keeps(succeeded[i], p.succeeded) && isPlayerSuccess(setup, p, succeeded[i]))) return null
    if (!keeps(teamSucceeded, entry.teamSucceeded) || !areHidden(setup, teamSucceeded, 'team')) return null
    if (teamSucceeded.length > 0 && players.length < 2) return null

    const count = (ids: readonly (readonly string[])[], team: readonly string[]) =>
      countAward(setup, { passed: true, succeeded: ids, teamSucceeded: team }).total
    const more = count(succeeded, teamSucceeded) - count(players.map((p) => p.succeeded), entry.teamSucceeded)
    if (more < 1) return null
    return {
      status: entry.status === 'drawing' ? 'drawing' : 'ready',
      players: players.map((p, i) => ({ ...p, succeeded: [...succeeded[i]] })),
      teamSucceeded: [...teamSucceeded],
      awarded: entry.awarded + more,
    }
  })
  return added && added.resultNo === no && state.status !== 'awaiting-round' ? closeResult(added) : added
}

/** 빠진 성공을 더하고 바로 이어서 뽑는다. 지금 뽑을 수 없으면 더하기만 한다 */
export function addMissedAndStart(state: AppState, no: number, marks: Omit<Judgement, 'passed'>): AppState | null {
  const added = addMissed(state, no, marks)
  return added && (startDrawing(added, no) ?? added)
}

// ── 뽑기 ─────────────────────────────────────────────

/** 지금 뽑고 있는 팀. 한 번에 한 팀뿐이다 */
export const drawingEntry = (state: AppState): Entry | undefined => state.entries.find((e) => e.status === 'drawing')

/** 번호를 불러 뽑기를 시작한다. 이벤트가 진행 중이고, 뽑고 있는 다른 팀이 없을 때만. 앞 팀의 결과가 떠 있으면 닫는다 */
export function startDrawing(state: AppState, no: number): AppState | null {
  if (state.status !== 'open' || drawingEntry(state)) return null
  const started = changeEntry(state, no, ['ready'], () => ({ status: 'drawing' }))
  return started && closeResult(started)
}

/** 시작한 뽑기를 물린다. 번호를 잘못 불렀을 때 장수를 취소하지 않고 돌아가며, 한 장이라도 뽑으면 할 수 없다 */
export function stopDrawing(state: AppState, no: number): AppState | null {
  return changeEntry(state, no, ['drawing'], (entry) => (entry.drawn > 0 ? null : { status: 'ready' }))
}

/** 뽑다가 자리를 비운 팀의 남은 장수를 뽑기 대기로 옮긴다 [확정 2026-12-29]. 이벤트는 멈추지 않고, 팀이 돌아오면 이어서 뽑는다 */
export function postponeDrawing(state: AppState, no: number): AppState | null {
  return changeEntry(state, no, ['drawing'], () => ({ status: 'ready' }))
}

/**
 * 뽑고 있는 팀의 뽑기권 1장으로 캡슐 1개를 뽑는다. 결과는 draws 의 마지막 기록이다.
 * 캡슐통, 이벤트 상태, 남은 장수, 뽑기 기록을 한 번에 바꿔서 서로 어긋나지 않게 한다.
 * 이 번호의 차례가 끝나면(모두 뽑았거나 마지막 1등이 나오면) 결과 화면에 띄울 번호도 함께 남긴다.
 */
export function drawForEntry(state: AppState, now: string, random?: () => number): AppState | null {
  const entry = drawingEntry(state)
  if (!entry || ticketsLeft(entry) < 1) return null
  const result = drawCapsule(state, random)
  if (!result) return null

  const after: Entry = { ...entry, drawn: entry.drawn + 1 }
  if (ticketsLeft(after) === 0) after.status = 'done'
  // 마지막 1등이 나오면 남은 장수를 번호에 보관하고 새 회차를 기다린다
  else if (result.status === 'awaiting-round') after.status = 'ready'

  const { prize } = result
  return {
    ...state,
    status: result.status,
    box: result.box,
    entries: state.entries.map((e) => (e === entry ? after : e)),
    draws: [
      ...state.draws,
      {
        id: `${entry.no}-${after.drawn}`,
        entryNo: entry.no,
        prizeId: prize.id,
        prizeName: prize.name,
        grade: prize.grade,
        round: result.round,
        drawnAt: now,
        givenAt: null,
      },
    ],
    resultNo: after.status === 'drawing' ? null : entry.no,
  }
}

/**
 * 뽑고 있는 팀의 남은 장수를 한꺼번에 뽑는다 [확정 2026-12-21]. 마지막 1등이 나오면 거기서 멈추고 나머지는 번호에 보관한다.
 * 한 번에 뽑은 기록은 시각(drawnAt)이 모두 같다. 한 장도 뽑을 수 없으면 null.
 */
export function drawRest(state: AppState, now: string, random?: () => number): AppState | null {
  let drawn: AppState | null = null
  for (let next = drawForEntry(state, now, random); next; next = drawForEntry(next, now, random)) drawn = next
  return drawn
}

/** 이 번호가 뽑은 기록. 뽑은 순서대로 */
export const drawsOf = (state: AppState, no: number): DrawRecord[] => state.draws.filter((d) => d.entryNo === no)

/** 뽑기를 마치고 결과를 보여 주고 있는 팀. 다른 팀이 뽑기를 시작하면 닫히므로, 뽑는 팀과 함께 있지 않다 */
export const resultEntry = (state: AppState): Entry | undefined => state.entries.find((e) => e.no === state.resultNo)

/** 결과 화면을 닫는다. 뽑은 기록은 그대로 남는다 */
export const closeResult = (state: AppState): AppState => ({ ...state, resultNo: null })

/** 남은 장수를 모두 취소한다. 이미 뽑은 상품은 그대로 두고, 뽑던 중이었으면 결과 화면에서 볼 수 있게 한다 [제안] */
export function voidTickets(state: AppState, no: number): AppState | null {
  const drawing = drawingEntry(state)
  const voided = changeEntry(state, no, ['ready', 'drawing'], (entry) => ({
    status: 'done',
    voided: entry.voided + ticketsLeft(entry),
  }))
  return voided && drawing?.no === no && drawing.drawn > 0 ? { ...voided, resultNo: no } : voided
}

// ── 이벤트 멈추기 ────────────────────────────────────

/** 이벤트를 멈춘다. 뽑던 팀의 남은 장수는 번호에 보관한다 */
export function pauseEvent(state: AppState): AppState | null {
  if (state.status !== 'open') return null
  return {
    ...state,
    status: 'paused',
    entries: state.entries.map((e) => (e.status === 'drawing' ? { ...e, status: 'ready' } : e)),
  }
}

/** 멈춘 이벤트를 다시 시작한다 */
export function resumeEvent(state: AppState): AppState | null {
  return state.status === 'paused' ? { ...state, status: 'open' } : null
}

// ── 영업을 끝낼 때 ───────────────────────────────────

/** 뽑기 대기 번호에 남은 뽑기권을 모두 더한 수. 지금 뽑는 팀은 세지 않는다 */
export const leftoverTickets = (state: AppState, except: number | null = null): number =>
  state.entries.reduce((sum, e) => sum + (e.status === 'ready' && e.no !== except ? ticketsLeft(e) : 0), 0)

/**
 * 뽑기 대기 번호에 남은 뽑기권을 한꺼번에 취소한다. 뽑기권은 그날까지만 쓸 수 있다 [확정 2026-12-21].
 * 이미 뽑은 상품은 그대로 두고, 접수 대기·볼링 중·지금 뽑는 팀은 건드리지 않는다. 취소할 것이 없으면 null.
 * except 는 볼러가 아직 캡슐을 여는 중이라 남겨 둘 번호
 */
export function voidLeftovers(state: AppState, except: number | null = null): AppState | null {
  if (leftoverTickets(state, except) === 0) return null
  return {
    ...state,
    entries: state.entries.map((e) =>
      e.status === 'ready' && e.no !== except ? { ...e, status: 'done', voided: e.voided + ticketsLeft(e) } : e,
    ),
  }
}

// ─────────────────────────────────────────────────────

/** 번호가 있고 지금 상태에서 할 수 있는 일일 때만 그 접수를 바꾼다 */
function changeEntry(
  state: AppState,
  no: number,
  allowed: readonly Entry['status'][],
  change: (entry: Entry) => Partial<Entry> | null,
): AppState | null {
  const entry = state.entries.find((e) => e.no === no)
  if (!entry || !allowed.includes(entry.status)) return null
  const part = change(entry)
  return part && { ...state, entries: state.entries.map((e) => (e === entry ? { ...e, ...part } : e)) }
}
