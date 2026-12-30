// 기기(브라우저) 저장과 불러오기 (Task 2)
import { MISSION_CATALOG } from '../data/missions'
import { SHEET_NOTICE, SHEET_SCORE_RULES } from '../data/sheetRules'
import { countAward, setupOf } from '../domain/entry'
import { NO_SCORE_RULES } from '../domain/score'
import type { AppState, Entry, Mission, ScoreRules } from '../domain/types'
import { isAppState, isRec } from './validate'

export const STORAGE_KEY = 'bowling-capsule-b2b:v1'

/**
 * 처음 상태: 이벤트 준비 중, 상품과 접수 없음.
 * 이벤트 내용은 처음 값(2게임 합산 350점, 기본 뽑기 2개)으로 채워 둔다 [확정 2026-12-17].
 * 레인 수는 볼링장마다 달라 비워 두고, 사장님이 꼭 적게 한다 [확정 2026-12-30].
 * 점수 규칙과 이용 안내도 시트 값으로 채운다 [확정 2026-12-24].
 * 고를 수 있는 미션은 3개다 (BQ-12 [확정 2026-12-16])
 */
export function createInitialState(): AppState {
  return {
    version: 1,
    status: 'preparing',
    setup: {
      name: '캡슐 이벤트',
      lanes: 0,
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

/** 2026-12-24에 바꾼 난이도 이름. '운'은 추천 미션이면 새 추천 목록의 난이도를 따르고, 직접 추가한 미션이면 보통 */
const NEW_LEVEL = new Map<unknown, Mission['level']>([
  ['초보', '쉬움'],
  ['중급', '보통'],
  ['고급', '어려움'],
])

/** 2026-12-24 전에 저장한 미션: 난이도를 새 이름으로 바꾸고, 이제 모두 1장이라 쓰지 않는 장수를 뺀다 */
function renewMission(mission: unknown): unknown {
  if (!isRec(mission)) return mission
  const { draws: _, ...rest } = mission
  const level =
    mission.level === '운'
      ? (MISSION_CATALOG.find((m) => m.id === mission.id)?.level ?? '보통')
      : (NEW_LEVEL.get(mission.level) ?? mission.level)
  return { ...rest, level }
}

/**
 * 2026-12-24 전에 저장한 기록에는 점수 규칙과 이용 안내가 없다.
 * 아직 준비 중이면 시트 값으로, 이미 열었던 이벤트와 바뀌기 전 내용에는 없던 대로 채운다: 진행 중인 규칙이 저절로 바뀌지 않게.
 * 2026-12-30 전의 기록에는 레인 수가 없다. 적지 않은 것으로 두면 접수할 때 먼저 적게 한다
 */
function renew(state: unknown): unknown {
  if (!isRec(state)) return state
  const fill = (setup: unknown, rules: { scoreRules: ScoreRules; notice: string }) =>
    isRec(setup)
      ? {
          // 칸의 순서까지 새 기록과 같게 둔다. 글자를 비교해 바뀐 것이 있는지 보기 때문이다 (changeSetup)
          name: setup.name,
          lanes: 0,
          ...setup,
          ...(Array.isArray(setup.missions) && { missions: setup.missions.map(renewMission) }),
          ...(setup.scoreRules === undefined && rules),
        }
      : setup
  const none = { scoreRules: NO_SCORE_RULES, notice: '' }
  const opened = state.status !== 'preparing'
  return {
    ...state,
    ...(opened && isRec(state.setup) && state.setup.scoreRules === undefined && { noRules: true }),
    setup: fill(state.setup, opened ? none : { scoreRules: SHEET_SCORE_RULES, notice: SHEET_NOTICE }),
    ...(Array.isArray(state.pastSetups) && { pastSetups: state.pastSetups.map((past) => fill(past, none)) }),
    ...(state.cleared !== undefined && { cleared: renew(state.cleared) }),
  }
}

/** 미션마다 장수를 정하던 때의 기록인지 (2026-12-24 전) */
const hadDraws = (raw: string) => /"draws":\d/.test(raw)

/**
 * 그때 성공을 확인하고 아직 한 장도 뽑지 않은 팀은 받을 장수를 새 규칙(미션마다 1장)으로 다시 센다.
 * 그대로 두면 직원 화면 목록에는 4장, 팀을 열면 3장으로 보인다. 한 장이라도 뽑은 팀은 바꾸지 않는다
 */
function recount(state: AppState): AppState {
  const recounted = (e: Entry): Entry =>
    (e.status === 'ready' || e.status === 'drawing') && e.drawn === 0 && e.voided === 0
      ? {
          ...e,
          awarded: countAward(setupOf(state, e), {
            passed: e.passed === true,
            succeeded: e.players.map((p) => p.succeeded),
            teamSucceeded: e.teamSucceeded,
          }).total,
        }
      : e
  return {
    ...state,
    entries: state.entries.map(recounted),
    ...(state.cleared && { cleared: recount(state.cleared) }),
  }
}

export type LoadResult =
  | { kind: 'ok'; state: AppState }
  /** 저장값이 있지만 읽을 수 없음. 지우거나 덮어쓰지 않는다 */
  | { kind: 'broken' }
  /** 브라우저가 저장을 막아 둠 */
  | { kind: 'unavailable' }

/** 지금 저장된 글 그대로. 없거나 읽을 수 없으면 null */
export function savedText(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return null
  }
}

export function loadState(): LoadResult {
  let raw: string | null
  try {
    raw = window.localStorage.getItem(STORAGE_KEY)
  } catch {
    return { kind: 'unavailable' }
  }
  if (raw === null) return { kind: 'ok', state: createInitialState() }
  try {
    const parsed = renew(JSON.parse(raw))
    if (!isAppState(parsed)) return { kind: 'broken' }
    return { kind: 'ok', state: hadDraws(raw) ? recount(parsed) : parsed }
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
