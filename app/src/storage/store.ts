// 휴대폰(브라우저) 저장·불러오기·처음부터 다시 체험 (Task 2, F-20)
import { activeParticipation } from '../domain/progress'
import type {
  AppState,
  CapsuleBox,
  DrawRecord,
  Participation,
  PersonRecords,
  Remaining,
  ShippingStatus,
} from '../domain/types'

/** 저장 이름 — 끝의 버전 번호는 AppState.version 과 같이 올린다 */
export const STORAGE_KEY = 'bowling-capsule-mvp:v1'

/** localStorage 와 같은 모양 (테스트에서 바꿔 끼울 수 있게) */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** 저장소를 열 수 없을 때 대신 쓴다: 저장하려고 하면 언제나 실패한다 */
const NO_STORAGE: KeyValueStorage = {
  getItem: () => null,
  setItem: () => {
    throw new Error('저장소를 열 수 없습니다')
  },
  removeItem: () => {},
}

/** 브라우저 저장소. 쿠키를 막아 둔 브라우저처럼 아예 열 수 없으면, 저장하지 못하는 저장소로 대신한다. */
export function browserStorage(): KeyValueStorage {
  try {
    return window.localStorage
  } catch {
    return NO_STORAGE
  }
}

/** 이 브라우저에 저장할 수 있는지 한 번 써 본다. 저장된 기록은 건드리지 않는다 (Task 22) */
export function canSave(storage: KeyValueStorage): boolean {
  const key = `${STORAGE_KEY}:check`
  try {
    storage.setItem(key, '1')
    storage.removeItem(key)
    return true
  } catch {
    return false
  }
}

/** 처음 상태: 로그인 안 함, 뽑기권 0, 캡슐통 1회차 가득 */
export function createInitialState(fullBox: Remaining): AppState {
  return {
    version: 1,
    nickname: null,
    leftBy: null,
    others: [],
    participations: [],
    tickets: 0,
    box: { round: 1, remaining: { ...fullBox } },
    filledWith: { ...fullBox },
    draws: [],
  }
}

/** 저장된 글을 그대로 읽는다. 없거나 저장소를 못 읽으면 null */
export function readSaved(storage: KeyValueStorage): string | null {
  try {
    return storage.getItem(STORAGE_KEY)
  } catch {
    // 사생활 보호 모드 등으로 저장소를 못 읽음
    return null
  }
}

/** 저장된 글을 상태로 바꾼다. 망가졌거나 버전이 다르면 null */
function parseSaved(raw: string, fullBox: Remaining): AppState | null {
  try {
    const saved: unknown = JSON.parse(raw)
    // 닉네임마다 따로 보관하기 전에(2026-12-22) 저장한 기록은 그대로 두고 빠진 칸만 채운다
    const parsed: unknown = isRecord(saved) ? { leftBy: null, others: [], ...saved } : saved
    if (!isAppState(parsed)) return null
    // 상품 목록(src/data)의 종류나 수량이 바뀌었으면, 다른 기록은 두고 캡슐통만 1회차부터 새로 채운다
    if (!sameCounts(parsed.filledWith, fullBox) || !fitsIn(parsed.box.remaining, fullBox)) {
      const { box, filledWith } = createInitialState(fullBox)
      return { ...parsed, box, filledWith }
    }
    return parsed
  } catch {
    // JSON 이 망가진 경우
    return null
  }
}

/** 저장된 값을 불러온다. 없거나, 망가졌거나, 버전이 다르면 처음 상태. */
export function loadState(storage: KeyValueStorage, fullBox: Remaining): AppState {
  const raw = readSaved(storage)
  return (raw === null ? null : parseSaved(raw, fullBox)) ?? createInitialState(fullBox)
}

/**
 * 지금 상태를 저장하고, 저장한 글을 돌려준다. 저장이 안 되는 환경이면 조용히 넘어가고 null
 * (화면은 계속 동작).
 */
export function saveState(storage: KeyValueStorage, state: AppState): string | null {
  const raw = JSON.stringify(state)
  try {
    storage.setItem(STORAGE_KEY, raw)
    return raw
  } catch {
    // 저장 공간 부족·사생활 보호 모드 — 이번 화면에서만 유지
    return null
  }
}

/**
 * 같은 휴대폰의 다른 탭(창)이 저장한 새 상태. 이 탭이 마지막으로 읽거나 쓴 글(known)과 같으면 null.
 * 지워졌거나 못 읽거나 망가졌으면 null — 그때는 이 탭의 상태를 그대로 쓴다.
 * 늦게 누른 탭이 먼저 한 탭의 결제·신청·결과를 덮어쓰지 않게, 바꾸기 전에 이것부터 본다.
 */
export function savedByOtherTab(
  storage: KeyValueStorage,
  fullBox: Remaining,
  known: string | null,
): { state: AppState; raw: string } | null {
  const raw = readSaved(storage)
  if (raw === null || raw === known) return null
  const state = parseSaved(raw, fullBox)
  return state === null ? null : { state, raw }
}

/** 같은 닉네임인지. 영문 대문자와 소문자는 같은 글자로 본다 (다시 로그인할 때 다르게 쳐도 기록을 찾게) */
function sameNickname(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase()
}

/**
 * 로그인 (F-03, Task 11). 기록은 닉네임마다 따로다 [확정 2026-12-22]:
 * 앞사람과 다른 닉네임이면 앞사람의 기록을 따로 보관하고, 이 닉네임의 기록을 꺼낸다 (처음이면 빈 기록).
 * 캡슐통은 한 휴대폰에서 함께 쓰므로 그대로 둔다.
 */
export function logIn(state: AppState, nickname: string): AppState {
  const before = state.nickname ?? state.leftBy
  // 누구 것인지 모르는 기록(닉네임마다 나누기 전에 로그아웃해 둔 것)은 처음 로그인한 사람이 이어받는다
  if (before === null || sameNickname(before, nickname)) return { ...state, nickname }

  const { participations, tickets, draws } = state
  const kept = state.others.filter((o) => !sameNickname(o.nickname, nickname))
  const mine: PersonRecords = state.others.find((o) => sameNickname(o.nickname, nickname)) ?? {
    participations: [],
    tickets: 0,
    draws: [],
  }
  return {
    ...state,
    nickname,
    participations: mine.participations,
    tickets: mine.tickets,
    draws: mine.draws,
    others: hasRecords(state) ? [...kept, { nickname: before, participations, tickets, draws }] : kept,
  }
}

/** 로그아웃: 닉네임만 지운다. 뽑기권·참여 기록은 이 기기에 남아, 같은 닉네임으로 로그인하면 이어서 한다 [확정 2026-12-17] */
export function logOut(state: AppState): AppState {
  return { ...state, nickname: null, leftBy: state.nickname ?? state.leftBy }
}

/** 남길 기록이 있는지 (로그인만 했으면 없다) */
export function hasRecords({ participations, tickets, draws }: PersonRecords): boolean {
  return participations.length > 0 || tickets > 0 || draws.length > 0
}

/**
 * 참여권 결제 (F-04 결제 부분, 화면만 — Task 12): 결제를 마친 참여 1건을 더한다. 실제 결제는 없다.
 * 아직 끝나지 않은 참여가 있으면 그대로 둔다 — 두 번 눌러도 한 번만 처리된다.
 * 볼링장 이름·인원은 참여 신청(Task 13)에서 적는다. 그 전까지는 빈 이름과 0명.
 */
export function payTicket(state: AppState, eventId: string, paidAt: string, id: string): AppState {
  if (activeParticipation(state.participations) !== null) return state
  const participation: Participation = {
    id,
    eventId,
    paidAt,
    appliedAt: null,
    alleyName: '',
    headcount: 0,
    resultAt: null,
    scenarioId: null,
    ticketsAwarded: 0,
  }
  return { ...state, participations: [...state.participations, participation] }
}

/**
 * 참여 신청 (F-04, Task 13): 결제를 마친 참여에 볼링장 이름·인원·신청 시각을 적는다.
 * 결제 전이거나, 이미 신청했거나, 판정 결과까지 받은 참여는 그대로 둔다 —
 * 두 번 눌러도 한 번만 처리되고, 신청한 내용은 고치지 않는다 [확정 2026-12-17].
 * 이름과 인원은 화면에서 검사를 마친 값을 넘긴다 (여기서는 빈 이름과 1명 미만만 한 번 더 막는다).
 */
export function applyParticipation(
  state: AppState,
  participationId: string,
  alleyName: string,
  headcount: number,
  appliedAt: string,
): AppState {
  const target = state.participations.find((p) => p.id === participationId)
  if (!target || target.paidAt === null || target.resultAt !== null || target.appliedAt !== null) return state
  if (alleyName.trim() === '' || !Number.isInteger(headcount) || headcount < 1) return state
  return {
    ...state,
    participations: state.participations.map((p) =>
      p.id === participationId ? { ...p, alleyName, headcount, appliedAt } : p,
    ),
  }
}

/**
 * 경기 인증 결과 받기 (F-05 화면만 + F-10, Task 14): 신청까지 마친 참여에 고른 달성 상황·받은 뽑기권·시각을 적고,
 * 받은 뽑기권을 보유 뽑기권에 더한다. 장수는 판정 규칙으로 계산한 값을 넘긴다 (domain/tickets.ts).
 * 결제·신청 전이거나 이미 결과를 받은 참여는 그대로 둔다 — 두 번 눌러도, 뒤로 가서 다시 골라도 한 번만 받는다.
 */
export function finishParticipation(
  state: AppState,
  participationId: string,
  scenarioId: string,
  ticketsAwarded: number,
  resultAt: string,
): AppState {
  const target = state.participations.find((p) => p.id === participationId)
  if (!target || target.paidAt === null || target.appliedAt === null || target.resultAt !== null) return state
  if (scenarioId === '' || !Number.isInteger(ticketsAwarded) || ticketsAwarded < 0) return state
  return {
    ...state,
    tickets: state.tickets + ticketsAwarded,
    participations: state.participations.map((p) =>
      p.id === participationId ? { ...p, scenarioId, ticketsAwarded, resultAt } : p,
    ),
  }
}

/**
 * 상품 받기 (F-16 화면만, Task 21): 고른 상품을 "배송 신청 완료"나 "현장 지급 완료"로 바꾼다. 실제로 보내거나 주지 않는다.
 * 이미 신청했거나 받은 상품은 그대로 둔다 — 두 번 눌러도 한 번만 처리된다.
 */
export function receivePrizes(
  state: AppState,
  drawIds: readonly string[],
  shipping: Exclude<ShippingStatus, 'none'>,
): AppState {
  const turns = (d: DrawRecord) => d.shipping === 'none' && drawIds.includes(d.id)
  if (!state.draws.some(turns)) return state
  return { ...state, draws: state.draws.map((d) => (turns(d) ? { ...d, shipping } : d)) }
}

/** 기록마다 붙이는 이름표. 같은 기기 안에서만 겹치지 않으면 된다 (서버 없음) */
export function newRecordId(prefix: string, now = Date.now(), random = Math.random()): string {
  return `${prefix}-${now.toString(36)}-${Math.floor(random * 36 ** 4)
    .toString(36)
    .padStart(4, '0')}`
}

/** 처음부터 다시 체험: 모든 기록을 지우고 처음 상태를 돌려준다. */
export function resetState(storage: KeyValueStorage, fullBox: Remaining): AppState {
  try {
    storage.removeItem(STORAGE_KEY)
  } catch {
    // 지우지 못해도 처음 상태로 덮어쓴다
  }
  const initial = createInitialState(fullBox)
  saveState(storage, initial)
  return initial
}

// ── 저장값 모양 검사 ─────────────────────────────────────────

/** 상품 종류와 개수가 모두 같은지 */
function sameCounts(a: Remaining, b: Remaining): boolean {
  return Object.keys(a).length === Object.keys(b).length && Object.keys(b).every((id) => a[id] === b[id])
}

/** 남은 개수가 이 목록으로 채운 통에서 나올 수 있는 값인지 (종류가 같고, 처음 개수보다 많지 않음) */
function fitsIn(remaining: Remaining, full: Remaining): boolean {
  return (
    Object.keys(remaining).length === Object.keys(full).length &&
    Object.keys(full).every((id) => remaining[id] <= full[id])
  )
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function isCount(v: unknown): v is number {
  return typeof v === 'number' && Number.isInteger(v) && v >= 0
}

function isNullableString(v: unknown): v is string | null {
  return v === null || typeof v === 'string'
}

function isRemaining(v: unknown): v is Remaining {
  return isRecord(v) && Object.values(v).every(isCount)
}

function isBox(v: unknown): v is CapsuleBox {
  return isRecord(v) && isCount(v.round) && v.round >= 1 && isRemaining(v.remaining)
}

function isParticipation(v: unknown): boolean {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    typeof v.eventId === 'string' &&
    isNullableString(v.paidAt) &&
    isNullableString(v.appliedAt) &&
    typeof v.alleyName === 'string' &&
    isCount(v.headcount) &&
    isNullableString(v.resultAt) &&
    isNullableString(v.scenarioId) &&
    isCount(v.ticketsAwarded)
  )
}

function isDraw(v: unknown): boolean {
  return (
    isRecord(v) &&
    typeof v.id === 'string' &&
    typeof v.prizeId === 'string' &&
    typeof v.prizeName === 'string' &&
    (v.grade === 1 || v.grade === 2 || v.grade === 3 || v.grade === 4) &&
    isCount(v.round) &&
    typeof v.drawnAt === 'string' &&
    (v.shipping === 'none' || v.shipping === 'requested' || v.shipping === 'handed')
  )
}

/** 한 사람의 기록 */
function isPersonRecords(v: Record<string, unknown>): boolean {
  return (
    Array.isArray(v.participations) &&
    v.participations.every(isParticipation) &&
    isCount(v.tickets) &&
    Array.isArray(v.draws) &&
    v.draws.every(isDraw)
  )
}

export function isAppState(v: unknown): v is AppState {
  return (
    isRecord(v) &&
    v.version === 1 &&
    isNullableString(v.nickname) &&
    isNullableString(v.leftBy) &&
    isPersonRecords(v) &&
    Array.isArray(v.others) &&
    v.others.every((o) => isRecord(o) && typeof o.nickname === 'string' && isPersonRecords(o)) &&
    isBox(v.box) &&
    isRemaining(v.filledWith)
  )
}
