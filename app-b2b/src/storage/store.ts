// 기기(브라우저) 저장과 불러오기 (Task 2)
import type { AppState } from '../domain/types'
import { isAppState } from './validate'

export const STORAGE_KEY = 'bowling-capsule-b2b:v1'

/**
 * 처음 상태: 이벤트 준비 중, 상품과 접수 없음.
 * 이벤트 내용은 처음 값(2게임 합산 350점, 기본 뽑기 2개)으로 채워 둔다 [확정 2026-12-17].
 * 고를 수 있는 미션은 3개다 (BQ-12 [확정 2026-12-16])
 */
export function createInitialState(): AppState {
  return {
    version: 1,
    status: 'preparing',
    setup: { name: '캡슐 이벤트', scoreGuide: '2게임 합계', basePerPerson: 350, baseDraws: 2, maxPicks: 3, missions: [] },
    prizes: [],
    box: null,
    entries: [],
    draws: [],
    resultNo: null,
  }
}

export type LoadResult =
  | { kind: 'ok'; state: AppState }
  /** 저장값이 있지만 읽을 수 없음. 지우거나 덮어쓰지 않는다 */
  | { kind: 'broken' }
  /** 브라우저가 저장을 막아 둠 */
  | { kind: 'unavailable' }

export function loadState(): LoadResult {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return { kind: 'unavailable' }
  }
  if (raw === null) return { kind: 'ok', state: createInitialState() }
  try {
    const parsed: unknown = JSON.parse(raw)
    return isAppState(parsed) ? { kind: 'ok', state: parsed } : { kind: 'broken' }
  } catch {
    return { kind: 'broken' }
  }
}

/** 저장하고, 정말 저장됐는지 다시 읽어 확인한다. 실패하면 false */
export function saveState(state: AppState): boolean {
  // 다음에 열 때 '망가진 기록'으로 막힐 값이면 저장하지 않고 앞의 기록을 지킨다 (예: 수량이 1.5)
  if (!isAppState(state)) return false
  const json = JSON.stringify(state)
  try {
    window.localStorage.setItem(STORAGE_KEY, json)
    return window.localStorage.getItem(STORAGE_KEY) === json
  } catch {
    return false
  }
}
