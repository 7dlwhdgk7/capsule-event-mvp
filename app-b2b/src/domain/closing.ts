// 영업을 마칠 때 (B-06) [확정 2026-12-30]: 새 도전 마감, 영업 끝내기와 되돌리기, 어제 남은 팀 저절로 정리하기
// 모든 함수는 받은 상태를 바꾸지 않는다. 할 수 없는 일이면 null 을 돌려준다.

import { dayStart, isBeforeToday } from './day'
import { bowlingOn, closeResult, drawingEntry, resultEntry, ticketsLeft } from './entry'
import type { AppState, ClosedTeam, Closing, Entry } from './types'

// ── 새 도전 마감 ─────────────────────────────────────

/** 새 도전을 그만 받는다. 이미 신청한 팀은 끝까지 인증하고 뽑는다 */
export const closeJoin = (state: AppState, now: string): AppState | null =>
  state.joinClosedAt === undefined ? { ...state, joinClosedAt: now } : null

/** 새 도전을 다시 받는다. 날이 바뀌어도 저절로 열리지 않는다 [확정 2026-12-30] */
export function reopenJoin({ joinClosedAt, ...state }: AppState): AppState | null {
  return joinClosedAt === undefined ? null : state
}

// ── 영업 끝내기 ──────────────────────────────────────

/** 정리할 것: 접수 대기 팀 / 볼링 중 팀 / 뽑기 대기에 남은 뽑기권 */
export type Leftovers = { waiting: number; bowling: number; tickets: number }

export const leftoversOf = ({ entries }: Pick<AppState, 'entries'>): Leftovers => ({
  waiting: entries.filter((e) => e.status === 'waiting').length,
  bowling: entries.filter((e) => e.status === 'bowling').length,
  tickets: entries.reduce((sum, e) => sum + (e.status === 'ready' ? ticketsLeft(e) : 0), 0),
})

/**
 * 영업을 끝낸다: 접수 대기와 볼링 중인 팀을 취소하고, 남은 뽑기권을 모두 취소한다. 뽑기권은 그날까지만 쓸 수 있다 [확정 2026-12-21].
 * 새 도전도 함께 마감한다 [제안]. 아직 주지 않은 상품은 그대로 남는다 [확정 2026-12-30].
 * 뽑는 팀이 있으면 할 수 없다. 할 일이 없어도(남은 팀이 없고 이미 마감했다) null
 */
export function closeDay(state: AppState, now: string): AppState | null {
  if (drawingEntry(state)) return null
  const { entries, teams } = clearTeams(state.entries, () => true)
  const wasOpen = state.joinClosedAt === undefined
  if (teams.length === 0) {
    // 앞서 끝냈을 때의 것을 남겨 두면, 이번에 끝낸 것을 되돌리려다 그때 취소한 팀이 되살아난다
    const { closing: _, ...rest } = state
    return closeJoin(rest, now)
  }
  return {
    ...state,
    entries,
    joinClosedAt: state.joinClosedAt ?? now,
    closing: { at: now, ...(wasOpen && { wasOpen: true }), teams },
  }
}

/** 되돌리면 앞의 모습으로 돌아가는 팀인지. 그 뒤에 직원이 고친 팀이나, 볼링 중이던 레인에 새 팀이 온 팀은 그대로 둔다 */
function isRestorable(state: AppState, { no, from, tickets, fixed }: ClosedTeam): boolean {
  const e = state.entries.find((x) => x.no === no)
  if (!e || fixed) return false
  if (from === 'ready') return e.status === 'done' && e.voided >= tickets
  return e.status === 'cancelled' && (from === 'waiting' || e.lane === undefined || !bowlingOn(state, e.lane))
}

/** 지금 직원 화면에 알리고 있는 정리. 저절로 정리한 것은 그날 하루, 영업을 끝낸 것은 다음 영업 때까지 보인다 */
export function shownClosing(state: AppState, now: number): Closing | undefined {
  const { closing } = state
  if (!closing) return undefined
  const isOver = closing.auto ? isBeforeToday(closing.at, now) : isPastShift(state, closing.at, now)
  return isOver ? undefined : closing
}

/** 그 안내의 '되돌리기'를 누르면 돌아오는 팀인지 */
export const comesBack = (state: AppState, no: number, now: number): boolean =>
  shownClosing(state, now)?.teams.some((t) => t.no === no && isRestorable(state, t)) ?? false

/** 되돌릴 수 있는 팀 수 / 그 뒤에 달라져 되돌릴 수 없는 팀 수 */
export function restorable(state: AppState): { can: number; cannot: number } {
  const teams = state.closing?.teams ?? []
  const can = teams.filter((t) => isRestorable(state, t)).length
  return { can, cannot: teams.length - can }
}

/** 한꺼번에 정리한 것을 되돌린다 [확정 2026-12-30]. 영업을 끝내며 새 도전도 마감했으면 다시 받는다 */
export function undoClosing(state: AppState): AppState | null {
  const { closing, joinClosedAt, ...rest } = state
  if (!closing) return null
  const back = new Map(closing.teams.filter((t) => isRestorable(state, t)).map((t) => [t.no, t]))
  // 그 뒤에 다시 받았다가 새로 마감했으면 그 마감은 그대로 둔다
  const stillClosed = joinClosedAt !== undefined && !(closing.wasOpen && joinClosedAt === closing.at)
  const undone: AppState = {
    ...rest,
    ...(stillClosed && { joinClosedAt }),
    entries: state.entries.map((e) => {
      const team = back.get(e.no)
      return team ? { ...e, status: team.from, voided: e.voided - team.tickets, swept: undefined } : e
    }),
  }
  // 끝낸 뒤에 빠진 성공을 더 뽑고 결과를 보는 팀이면 그 화면을 닫는다. 뽑을 장수가 다시 생겨, 1등이 남았는데도 모두 나왔다고 하게 된다
  return resultEntry(undone)?.status === 'ready' && undone.status !== 'awaiting-round' ? closeResult(undone) : undone
}

/** 저절로 정리했다는 안내를 닫는다. 닫으면 되돌릴 수 없다 */
export function forgetClosing({ closing, ...state }: AppState): AppState | null {
  return closing ? state : null
}

// ── 어제 남은 팀 저절로 정리하기 ─────────────────────

/** 이만큼 신청도 뽑기도 지급도 없었으면 그동안 영업을 쉰 것으로 본다 [제안] */
export const QUIET_MS = 3 * 60 * 60 * 1000
/** 쉬지 않고 영업하는 곳에서도 늦어도 이때는 정리한다: 새벽 6시에서 6시간 뒤인 낮 12시 [제안] */
export const SWEEP_BY_MS = 6 * 60 * 60 * 1000

/** 지금 이어지는 영업이 시작한 때. 지금부터 거슬러 올라가, 3시간 넘게 아무 일도 없던 때의 바로 뒤다 */
function openSince({ entries, draws, joinClosedAt, closing }: AppState, now: number): number {
  const work = [
    ...entries.map((e) => e.createdAt),
    ...draws.flatMap((d) => (d.givenAt === null ? [d.drawnAt] : [d.drawnAt, d.givenAt])),
    ...(joinClosedAt === undefined ? [] : [joinClosedAt]),
    // 저절로 정리한 것은 사람이 한 일이 아니다
    ...(closing && !closing.auto ? [closing.at] : []),
  ].map((at) => Date.parse(at))
  let since = now
  for (const at of work.filter((t) => t <= now).sort((a, b) => b - a)) {
    if (since - at >= QUIET_MS) break
    since = at
  }
  return since
}

/**
 * 지난 영업에서 누른 것인지 (새 도전 마감, 영업 끝내기). 오늘 문을 연 직원이 어젯밤의 끝내기를 되돌리지 않게.
 * 새벽 6시를 넘겨 문을 닫는 곳도 있어, 6시부터 낮 12시 사이에 누른 것은 그 뒤로 3시간 넘게 쉬었는지도 본다 [제안].
 * 낮 12시부터 누른 것은 아무리 조용해도 다음 날 새벽 6시까지 이번 영업의 일이다: 저녁에 마감하고 밤늦게까지 치는 날이 많다
 */
export const isPastShift = (state: AppState, at: string, now: number): boolean =>
  isBeforeToday(at, now) || (Date.parse(at) < dayStart(now) + SWEEP_BY_MS && Date.parse(at) < openSince(state, now))

/**
 * 어제 남은 팀을 정리할 때인지: 새벽 6시가 지났고, 어제부터 쉬지 않고 이어진 영업이 아니다.
 * 밤새 영업하는 곳에서는 3시간 넘게 쉰 뒤에, 늦어도 낮 12시에 정리한다. 6시가 되었다고 치고 있거나 뽑는 팀을 취소하지 않게.
 * 하루에 한 번만 한다: 직원이 되돌린 팀을 다시 정리하지 않게
 */
export const needsSweep = (state: AppState, now: number): boolean =>
  (state.sweptAt === undefined || dayStart(Date.parse(state.sweptAt)) !== dayStart(now)) &&
  state.entries.some((e) => isBeforeToday(e.createdAt, now)) &&
  (openSince(state, now) >= dayStart(now) || now >= dayStart(now) + SWEEP_BY_MS)

/**
 * 새벽이 지나면 어제 신청한 팀을 정리한다 [확정 2026-12-30]: 접수 대기와 볼링 중은 취소하고, 뽑다 만 뽑기권도 취소한다.
 * 어제 떠 있던 결과 화면도 닫는다: 오늘 첫 볼러가 남의 결과부터 보지 않게. 어제 누른 영업 끝내기는 더 되돌릴 수 없다
 */
export function sweepDay(state: AppState, now: number): AppState | null {
  if (!needsSweep(state, now)) return null
  const at = new Date(now).toISOString()
  const isOld = (e: Entry) => isBeforeToday(e.createdAt, now)
  const { entries, teams } = clearTeams(state.entries, isOld)
  const { closing, ...rest } = state
  const result = state.entries.find((e) => e.no === state.resultNo)
  const kept: Closing | undefined = closing && !isPastShift(state, closing.at, now) ? closing : undefined
  const next = teams.length > 0 ? { at, auto: true as const, teams } : kept
  return {
    ...rest,
    entries,
    sweptAt: at,
    ...(result && isOld(result) && { resultNo: null }),
    ...(next && { closing: next }),
  }
}

/** 남은 팀을 정리한다. 이미 뽑은 상품은 그대로 둔다 */
function clearTeams(all: readonly Entry[], isLeft: (e: Entry) => boolean): { entries: Entry[]; teams: ClosedTeam[] } {
  const teams: ClosedTeam[] = []
  const entries = all.map((e): Entry => {
    if (!isLeft(e)) return e
    if (e.status === 'waiting' || e.status === 'bowling') {
      teams.push({ no: e.no, from: e.status, tickets: 0 })
      return { ...e, status: 'cancelled' }
    }
    if (e.status === 'ready' || e.status === 'drawing') {
      const tickets = ticketsLeft(e)
      teams.push({ no: e.no, from: 'ready', tickets })
      return { ...e, status: 'done', voided: e.voided + tickets, swept: true }
    }
    return e
  })
  return { entries, teams }
}
