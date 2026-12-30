// 상품 지급 확인 (B-09, Task 11). 준 시각은 뽑기 기록(DrawRecord.givenAt)에 남긴다.
// 사용자가 정한 것 [확정 2026-12-21]: 하나씩 주거나 남은 것을 모두 한 번에 / 같은 상품은 개수로 묶기 / 확인 창을 거쳐 되돌리기.
import { isBeforeToday } from './day'
import { drawingEntry, drawsOf } from './entry'
import type { AppState, DrawRecord, Entry, Grade } from './types'

/** 한 팀이 뽑은 같은 상품 한 줄 */
export type GiveRow = {
  key: string
  grade: Grade
  name: string
  /** 뽑은 개수 / 아직 주지 않은 개수 */
  total: number
  left: number
  /** 이미 준 것. 한 번에 준 것끼리, 먼저 준 순서 */
  given: { at: string; count: number }[]
}

/** 이름과 등급이 같으면 같은 상품으로 본다. 회차가 달라도 묶는다 */
const keyOf = (d: DrawRecord) => `${d.grade}:${d.prizeName}`

/** 이 팀에 아직 주지 않은 상품 수 */
export const notGivenCount = (state: AppState, no: number): number =>
  drawsOf(state, no).filter((d) => d.givenAt === null).length

/**
 * 방금 뽑기를 마쳤고 줄 상품이 남은 팀 [확정 2026-12-29]. 직원 화면 맨 위에서 바로 상품을 줄 수 있게 한다.
 * 뽑는 팀이 있거나, 멈췄거나 나중에 이어 뽑기로 해서 아직 다 뽑지 않았으면 없다.
 * 어제 뽑은 팀과, 영업을 끝내며 남은 뽑기권을 취소한 팀은 방금 마친 것이 아니다. 상품 지급 묶음에는 그대로 있다.
 * 끝낸 뒤에 다시 뽑기를 시작해 다 뽑았으면 방금 마친 팀이다
 */
export function justFinished(state: AppState, now: number): Entry | undefined {
  if (drawingEntry(state)) return undefined
  const last = state.draws.at(-1)
  if (!last || isBeforeToday(last.drawnAt, now)) return undefined
  const entry = state.entries.find((e) => e.no === last.entryNo)
  if (!entry || entry.swept) return undefined
  // 1등이 모두 나와 멈춘 팀은 남은 장수를 보관한 채로 상품을 받는다
  const finished = entry.status === 'done' || state.status === 'awaiting-round'
  return finished && notGivenCount(state, entry.no) > 0 ? entry : undefined
}

/** 이 팀의 상품을 개수로 묶는다. 줄 것이 남은 상품이 위, 그 안에서는 높은 등급이 위 */
export function giveRows(state: AppState, no: number): GiveRow[] {
  const rows = new Map<string, GiveRow>()
  for (const d of drawsOf(state, no)) {
    const key = keyOf(d)
    const row = rows.get(key) ?? { key, grade: d.grade, name: d.prizeName, total: 0, left: 0, given: [] }
    rows.set(key, row)
    row.total += 1
    if (d.givenAt === null) {
      row.left += 1
      continue
    }
    const together = row.given.find((g) => g.at === d.givenAt)
    if (together) together.count += 1
    else row.given.push({ at: d.givenAt, count: 1 })
  }
  for (const row of rows.values()) row.given.sort((a, b) => a.at.localeCompare(b.at))
  return [...rows.values()].sort((a, b) => Number(a.left === 0) - Number(b.left === 0) || a.grade - b.grade)
}

/** 상품을 주었다고 남긴다. 이미 준 것은 건너뛰어 처음 준 시각이 바뀌지 않는다. 줄 것이 없으면 null */
export function givePrizes(
  state: AppState,
  no: number,
  now: string,
  /** 정하지 않으면 남은 상품 모두 */
  only?: { key: string; count: number },
): AppState | null {
  const left = drawsOf(state, no).filter((d) => d.givenAt === null && (!only || keyOf(d) === only.key))
  return mark(state, only ? left.slice(0, only.count) : left, now)
}

/** 잘못 누른 지급을 되돌린다. 그때(at) 한 번에 준 이 상품만 아직 주지 않은 것으로 바꾼다 */
export const takeBack = (state: AppState, no: number, key: string, at: string): AppState | null =>
  mark(state, drawsOf(state, no).filter((d) => d.givenAt === at && keyOf(d) === key), null)

/** 가장 나중에 준 때와 그때 함께 준 상품. '모두 지급'은 여러 상품을 같은 시각으로 남긴다. 준 것이 없으면 null */
export function lastGiven(state: AppState, no: number): { at: string; count: number; kinds: number } | null {
  const given = drawsOf(state, no).filter((d) => d.givenAt !== null)
  const at = given.reduce<string | null>((last, { givenAt }) => (last === null || givenAt! > last ? givenAt : last), null)
  if (at === null) return null
  const together = given.filter((d) => d.givenAt === at)
  return { at, count: together.length, kinds: new Set(together.map(keyOf)).size }
}

/** '모두 지급'을 되돌린다 [확정 2026-12-29]. 그때(at) 함께 준 것만 되돌리고, 그 전에 따로 준 상품은 그대로 둔다 */
export const takeBackAll = (state: AppState, no: number, at: string): AppState | null =>
  mark(state, drawsOf(state, no).filter((d) => d.givenAt === at), null)

function mark(state: AppState, targets: readonly DrawRecord[], givenAt: string | null): AppState | null {
  if (targets.length === 0) return null
  return { ...state, draws: state.draws.map((d) => (targets.includes(d) ? { ...d, givenAt } : d)) }
}
