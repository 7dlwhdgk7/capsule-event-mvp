// 상품 지급 확인 (B-09, Task 11). 준 시각은 뽑기 기록(DrawRecord.givenAt)에 남긴다.
// 사용자가 정한 것 [확정 2026-12-21]: 하나씩 주거나 남은 것을 모두 한 번에 / 같은 상품은 개수로 묶기 / 확인 창을 거쳐 되돌리기.
import { drawingEntry, drawsOf } from './entry'
import type { AppState, DrawRecord, Entry, Grade } from './types'

/** 한 번호가 뽑은 같은 상품 한 줄 */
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

/** 이 번호에 아직 주지 않은 상품 수 */
export const notGivenCount = (state: AppState, no: number): number =>
  drawsOf(state, no).filter((d) => d.givenAt === null).length

/**
 * 마지막에 뽑기를 마쳤고 줄 상품이 남은 번호 [확정 2026-12-29]. 직원 화면 맨 위에서 바로 상품을 줄 수 있게 한다.
 * 뽑는 팀이 있거나, 멈췄거나 나중에 이어 뽑기로 해서 아직 다 뽑지 않았으면 없다
 */
export function justFinished(state: AppState): Entry | undefined {
  if (drawingEntry(state)) return undefined
  const last = state.draws.at(-1)
  const entry = state.entries.find((e) => e.no === last?.entryNo)
  // 1등이 모두 나와 멈춘 팀은 남은 장수를 보관한 채로 상품을 받는다
  const finished = entry?.status === 'done' || state.status === 'awaiting-round'
  return entry && finished && notGivenCount(state, entry.no) > 0 ? entry : undefined
}

/** 이 번호의 상품을 개수로 묶는다. 줄 것이 남은 상품이 위, 그 안에서는 높은 등급이 위 */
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

function mark(state: AppState, targets: readonly DrawRecord[], givenAt: string | null): AppState | null {
  if (targets.length === 0) return null
  return { ...state, draws: state.draws.map((d) => (targets.includes(d) ? { ...d, givenAt } : d)) }
}
