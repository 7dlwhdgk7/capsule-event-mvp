import { isBeforeToday } from '../domain/day'
import { notGivenCount } from '../domain/payout'
import type { AppState, Entry } from '../domain/types'

// 팀을 부르는 말 (B-06). 번호를 따로 주지 않고 레인 번호로 부른다 [확정 2026-12-30].
// 하루에도 여러 팀이 같은 레인을 쓰므로, 헷갈릴 수 있는 팀에는 신청한 시각을 붙인다 [제안].

const TIME = { hour: 'numeric', minute: '2-digit' } as const

/** 시각: "오후 3:12". 오늘 영업을 시작하기 전의 일이면 날짜도: "12월 29일 오후 3:12" */
export const timeText = (at: string, now: number): string =>
  isBeforeToday(at, now)
    ? new Date(at).toLocaleString('ko-KR', { month: 'long', day: 'numeric', ...TIME })
    : new Date(at).toLocaleTimeString('ko-KR', TIME)

/** 접수하기 전에는 부를 번호가 없다. 볼러용 화면과 직원 화면이 같은 말로 부른다: "2명 · 오후 3:10" */
export const sizeAndTime = (e: Entry, now: number): string => `${e.players.length}명 · ${timeText(e.createdAt, now)}`

/** 글 속에서 언제 온 몇 명인지로 부를 때: "오후 3:10에 신청한 2명" */
export const signedUp = (e: Entry, now: number): string => `${timeText(e.createdAt, now)}에 신청한 ${e.players.length}명`

/** 아직 할 일이 남은 팀: 치는 중, 뽑기를 기다리거나 뽑는 중, 줄 상품이 남음 */
const isAround = (state: AppState, e: Entry) =>
  e.status === 'bowling' || e.status === 'ready' || e.status === 'drawing' || notGivenCount(state, e.no) > 0

/** 레인 번호만으로는 어느 팀인지 모르는지: 어제까지 온 팀이거나, 같은 레인에 할 일이 남은 팀이 또 있다 */
export const needsTime = (state: AppState, e: Entry, now: number): boolean =>
  isBeforeToday(e.createdAt, now) ||
  state.entries.some((other) => other.no !== e.no && other.lane === e.lane && isAround(state, other))

/** 짧은 이름: "7번 레인". 어느 팀인지는 화면에 따로 적혀 있을 때 */
export const laneName = (e: Entry): string => (e.lane === undefined ? `${e.players.length}명` : `${e.lane}번 레인`)

/** 팀 이름: "7번 레인". 헷갈릴 수 있으면 "7번 레인(오후 7:40 신청)", 레인이 없으면 "오후 3:10에 신청한 2명" */
export function teamName(state: AppState, e: Entry, now: number): string {
  if (e.lane === undefined) return signedUp(e, now)
  return laneName(e) + (needsTime(state, e, now) ? `(${timeText(e.createdAt, now)} 신청)` : '')
}

/** 직원 화면의 묶음에서 찾는 순서: 오늘 팀을 먼저, 그 안에서는 레인 번호가 낮은 순서로 */
export const byLane =
  (now: number) =>
  (a: Entry, b: Entry): number =>
    Number(isBeforeToday(a.createdAt, now)) - Number(isBeforeToday(b.createdAt, now)) ||
    (a.lane ?? Infinity) - (b.lane ?? Infinity) ||
    a.no - b.no
