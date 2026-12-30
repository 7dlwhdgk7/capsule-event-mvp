// 이벤트 열기와 그 앞뒤 (Task 7, B-03 열기 · Task 13, B-10 새 회차):
// 열기, 새 회차 열기, 첫 뽑기 전 열기 취소, 연습 기록 지우기, 열린 동안 고칠 수 있는 것
// 모든 함수는 받은 상태를 바꾸지 않는다. 할 수 없는 일이면 null 을 돌려준다.

import { SHEET_NOTICE, SHEET_SCORE_RULES } from '../data/sheetRules'
import { findBoxProblems, openRound } from './capsule'
import { setupOf } from './entry'
import { findSetupProblems, isSameRules, keepStructure } from './setup'
import type { AppState, Entry, EventSetup, Prize } from './types'

/** 열기 전에 고칠 점이 없는지: 상품(B-02)과 이벤트 내용(B-04·B-05) */
const isReady = (state: AppState) =>
  findBoxProblems(state.prizes).length === 0 && findSetupProblems(state.setup).length === 0

export const canOpen = (state: AppState) => state.status === 'preparing' && isReady(state)

/**
 * 사장님이 확인한 구성으로 1회차를 연다. 준비 중이고 상품과 이벤트 내용에 고칠 점이 없을 때만.
 * 상품은 회차에 따로 복사되므로, 연 뒤에 상품 입력이 바뀌어도 이번 회차는 그대로다.
 * 전에 새 도전을 마감해 두었어도, 새로 열면 다시 받는다 [제안]
 */
export function openEvent(state: AppState): AppState | null {
  if (!canOpen(state) || state.box !== null) return null
  const opened = openRound(null, state.prizes)
  // 새로 연 뒤에는 앞의 지운 기록을 되돌릴 수 없다. 두 이벤트의 팀이 섞이지 않게
  const { cleared: _, joinClosedAt: _closed, ...rest } = state
  return opened && { ...rest, status: opened.status, box: opened.box }
}

/**
 * 1등이 모두 나온 뒤 새 회차를 연다 (B-10). 상품 입력에 적힌 구성으로 새로 채우고, 지난 회차에 남은 캡슐은 비운다 [확정 2026-12-16].
 * 신청, 뽑기 기록, 지급 기록은 그대로 남아, 남은 장수를 보관한 팀은 새 회차에서 이어서 뽑는다.
 * 새 도전을 마감해 두었으면 그대로 둔다: 밤에 남은 뽑기권을 뽑게 하려고 새 회차를 열 수도 있다 [제안].
 * 앞 회차의 결과 화면이 떠 있으면 닫는다: 새 회차의 캡슐 수와 함께 보이면 앞뒤가 맞지 않는다 [제안]
 */
export function openNextRound(state: AppState): AppState | null {
  if (state.status !== 'awaiting-round' || state.box === null || !isReady(state)) return null
  const opened = openRound(state.box, state.prizes)
  return opened && { ...state, ...opened, lastBox: state.box, resultNo: null }
}

/** 새 회차에 넣으려고 적은 구성(이름, 등급, 수량)이 지난 회차와 같은지. 순서는 보지 않고, 지웠다가 똑같이 다시 적은 상품도 같다고 본다 */
export function isSameAsLastRound({ prizes, box }: AppState): boolean {
  const list = (all: readonly Prize[]) =>
    JSON.stringify(all.map((p) => [p.name.trim(), p.grade, p.quantity].join('\n')).sort())
  return box !== null && list(prizes) === list(box.prizes)
}

/**
 * 열기를 취소할 수 있는지: 회차가 열려 있고(멈춤 포함) 이번 회차에서 아직 아무도 뽑지 않았을 때 [확정 2026-12-17, 2회차부터는 2026-12-22].
 * 한 명이라도 뽑으면 이번 회차의 상품과 수량은 바꿀 수 없다 (PRD_B2B 5.4).
 */
export const canCancelOpen = ({ status, box, lastBox, draws }: AppState) =>
  (status === 'open' || status === 'paused') &&
  box !== null &&
  (box.round === 1 || lastBox !== undefined) &&
  !draws.some((d) => d.round === box.round)

/**
 * 열기를 취소하고 연 자리로 돌아간다: 1회차는 준비 중, 2회차부터는 새 회차 대기. 상품을 고친 뒤 다시 열 수 있다.
 * 신청한 팀은 그대로 남고, 뽑기를 시작하려던 팀은 뽑기 대기로 돌린다.
 */
export function cancelOpen(state: AppState): AppState | null {
  if (!canCancelOpen(state)) return null
  const { lastBox, ...rest } = state
  const entries = state.entries.map((e): Entry => (e.status === 'drawing' ? { ...e, status: 'ready' } : e))
  return lastBox
    ? { ...rest, status: 'awaiting-round', box: lastBox, entries }
    : readyRules({ ...rest, status: 'preparing', box: null, entries })
}

/**
 * 다시 준비 중으로 돌아온 이벤트의 규칙. 점수 규칙이 생기기 전에 열어 비워 둔 것이면 새 이벤트처럼 시트 규칙으로 채운다.
 * 그 사이 사장님이 하나라도 적었으면 그대로 둔다. 먼저 신청한 팀은 신청할 때의 규칙으로 남는다 (changeSetup)
 */
function readyRules({ noRules, ...state }: AppState): AppState {
  const { scoreRules, notice } = state.setup
  const { rise, womanHandicap, proMan, proWoman } = scoreRules
  if (!noRules || notice.trim() !== '' || [rise, womanHandicap, proMan, proWoman].some((n) => n !== 0)) return state
  return changeSetup(state, { ...state.setup, scoreRules: SHEET_SCORE_RULES, notice: SHEET_NOTICE })
}

/** 지울 기록이 있는지: 연 적이 있거나 신청·뽑기 기록이 남아 있으면 */
export const hasRecords = (state: AppState) =>
  state.status !== 'preparing' || state.box !== null || state.entries.length > 0 || state.draws.length > 0

/**
 * 연습 기록 지우기 [확정 2026-12-17]: 신청, 뽑기 기록, 회차를 지우고 준비 중으로 돌아간다.
 * 사장님이 적은 상품과 이벤트 내용(미션 포함)은 남긴다.
 * 영업 중에 잘못 지웠을 때를 위해, 이벤트를 새로 열기 전까지는 되돌릴 수 있게 지우기 전 상태를 남겨 둔다 [확정 2026-12-22]
 */
export function clearRecords(state: AppState): AppState {
  // 두 번 눌러도 남겨 둔 기록을 빈 기록으로 덮지 않는다
  if (!hasRecords(state)) return state
  const { cleared: _, ...before } = state
  const { lastBox: _box, pastSetups: _setups, joinClosedAt: _at, closing: _closing, sweptAt: _swept, ...rest } = before
  return readyRules({ ...rest, status: 'preparing', box: null, entries: [], draws: [], resultNo: null, cleared: before })
}

/**
 * 지운 기록 되돌리기 [확정 2026-12-22]: 상품과 이벤트 내용까지 모두 지우기 전으로 돌아간다.
 * 뽑고 있던 팀은 뽑기 대기로 돌리고 떠 있던 결과 화면은 닫는다. 되돌리자마자 볼러 화면으로 넘어가지 않게 [제안]
 */
export function restoreRecords({ cleared }: AppState): AppState | null {
  if (!cleared) return null
  return {
    ...cleared,
    resultNo: null,
    entries: cleared.entries.map((e) => (e.status === 'drawing' ? { ...e, status: 'ready' } : e)),
  }
}

// ── 열린 동안 고칠 수 있는 것 ────────────────────────

/** 상품 입력 화면에서는 준비 중일 때만 고친다. 연 뒤에는 볼 수만 있고, 다음 회차의 상품은 새 회차 열기에서 고친다 */
export const isPrizeListLocked = (state: AppState) => state.status !== 'preparing'

/** 이벤트 내용의 글자와 레인 수만 고칠 수 있는지: 열려 있는 동안(멈춤 포함)만. 달성 점수·뽑기권 수·미션 켜기와 끄기·칸은 회차 사이에 바꾼다 [확정 2026-12-17] */
export const isSetupLocked = ({ status }: Pick<AppState, 'status'>) => status === 'open' || status === 'paused'

/**
 * 이벤트 내용을 고친다. 바뀐 것이 없으면 받은 상태를 그대로 돌려준다.
 * - 열려 있는 동안: 글자와 레인 수만 고친다. 지금 내용을 따르는 팀에는 고친 글자가 보이고, 바뀌기 전 내용을 남겨 둔 팀은 신청할 때의 글자 그대로다
 * - 그 밖에는 언제든 모두 고친다. 먼저 신청한 팀은 신청할 때의 미션과 달성 점수로 확인하도록 바뀌기 전 내용을 남겨 둔다 [확정 2026-12-22].
 *   바꿨다가 되돌렸거나 이벤트 이름만 바꿨으면 지금 내용을 그대로 따른다
 */
export function changeSetup(state: AppState, edited: EventSetup): AppState {
  const setup = isSetupLocked(state) ? keepStructure(state.setup, edited) : edited
  if (JSON.stringify(setup) === JSON.stringify(state.setup)) return state
  if (isSetupLocked(state) || state.entries.length === 0) return { ...state, setup }

  const pastSetups = [...(state.pastSetups ?? [])]
  /** 남겨 둔 내용의 몇 번째인지. 같은 내용이 이미 있으면 그것을 쓴다 (적는 대로 저장하므로 글자마다 불린다) */
  const keep = (given: EventSetup): number => {
    const found = pastSetups.findIndex((past) => isSameRules(past, given))
    return found >= 0 ? found : pastSetups.push(given) - 1
  }
  const bind = (entry: Entry): Entry => {
    const given = setupOf(state, entry)
    const { pastSetup: _before, ...rest } = entry
    return isSameRules(given, setup) ? rest : { ...rest, pastSetup: keep(given) }
  }
  const entries = state.entries.map(bind)
  return { ...state, setup, entries, ...(pastSetups.length > 0 && { pastSetups }) }
}
