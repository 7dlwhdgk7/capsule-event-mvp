// 기기(브라우저) 저장과 불러오기 (Task 2)
import { SHEET_NOTICE, SHEET_SCORE_RULES } from '../data/sheetRules'
import { NO_SCORE_RULES } from '../domain/score'
import type { AppState, ScoreRules } from '../domain/types'
import { isAppState, isRec } from './validate'

export const STORAGE_KEY = 'bowling-capsule-b2b:v1'

/**
 * 처음 상태: 이벤트 준비 중, 상품과 접수 없음.
 * 이벤트 내용은 처음 값(2게임 합산 350점, 기본 뽑기 2개)으로 채워 둔다 [확정 2026-12-17].
 * 점수 규칙과 이용 안내도 시트 값으로 채운다 [확정 2026-12-24].
 * 고를 수 있는 미션은 3개다 (BQ-12 [확정 2026-12-16])
 */
export function createInitialState(): AppState {
  return {
    version: 1,
    status: 'preparing',
    setup: {
      name: '캡슐 이벤트',
      scoreGuide: '2게임 합계',
      basePerPerson: 350,
      baseDraws: 2,
      maxPicks: 3,
      missions: [],
      scoreRules: SHEET_SCORE_RULES,
      notice: SHEET_NOTICE,
    },
    prizes: [],
    box: null,
    entries: [],
    draws: [],
    resultNo: null,
  }
}

/** 점수가 오르지 않고 핸디와 프로 점수도 없는 규칙 */
/**
 * 2026-12-24 전에 저장한 기록에는 점수 규칙과 이용 안내가 없다.
 * 아직 준비 중이면 시트 값으로, 이미 열었던 이벤트와 바뀌기 전 내용에는 없던 대로 채운다: 진행 중인 규칙이 저절로 바뀌지 않게
 */
function fillRules(state: unknown): unknown {
  if (!isRec(state)) return state
  const fill = (setup: unknown, rules: { scoreRules: ScoreRules; notice: string }) =>
    isRec(setup) && setup.scoreRules === undefined ? { ...setup, ...rules } : setup
  const none = { scoreRules: NO_SCORE_RULES, notice: '' }
  const opened = state.status !== 'preparing'
  return {
    ...state,
    ...(opened && isRec(state.setup) && state.setup.scoreRules === undefined && { noRules: true }),
    setup: fill(state.setup, opened ? none : { scoreRules: SHEET_SCORE_RULES, notice: SHEET_NOTICE }),
    ...(Array.isArray(state.pastSetups) && { pastSetups: state.pastSetups.map((past) => fill(past, none)) }),
    ...(state.cleared !== undefined && { cleared: fillRules(state.cleared) }),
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
    const parsed = fillRules(JSON.parse(raw))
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
