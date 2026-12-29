// 사장님이 쓰는 화면의 이름 [확정 2026-12-29]: 그때 그 화면에서 할 수 있는 일을 이름으로 쓴다.
// 직원 화면의 '사장님 일' 칸과 그 화면의 제목이 같은 이름을 쓰게 여기에만 둔다

import { canCancelOpen, isSetupLocked } from './domain/event'
import type { AppState, EventStatus } from './domain/types'
import { ROUTES } from './routes'
import type { RouteInfo } from './routes'

export type OwnerWork = 'box' | 'missions' | 'open' | 'round'

/** status 는 운영자용 화면에 보일 상태(useShownStatus). 마지막 1등이 나온 것을 이름으로 먼저 드러내지 않는다 */
export function ownerTitle(work: OwnerWork, state: AppState, status: EventStatus): string {
  const opened = status !== 'preparing'
  // 열기는 연 자리에서 취소한다: 제1회차는 최종 확인, 그 뒤로는 새 회차 열기
  const canCancel = canCancelOpen(state)
  const first = state.box?.round === 1
  switch (work) {
    case 'box':
      return opened ? '남은 상품 보기' : ROUTES.box.title
    case 'missions':
      return isSetupLocked({ status }) ? '이벤트·미션 글자 고치기' : ROUTES.missions.title
    case 'open':
      if (!opened) return ROUTES.open.title
      // 한 장이라도 뽑은 뒤에는 연습 기록을 지워야만 처음부터 다시 열 수 있다. 그 일이 있는 곳을 이름으로 알린다 [제안]
      return canCancel && first ? '연 내용 보기·열기 취소' : '연 내용 보기·연습 기록 지우기'
    case 'round':
      return canCancel && !first ? '새 회차 열기 취소' : ROUTES.round.title
  }
}

/** 이벤트를 연 뒤 '사장님 일'에 두는 칸. 새 회차는 1등이 모두 나왔거나, 막 연 회차를 취소할 수 있을 때만 */
export function ownerLinks(state: AppState, status: EventStatus): (Pick<RouteInfo, 'path'> & { title: string })[] {
  const canCancelRound = canCancelOpen(state) && state.box !== null && state.box.round > 1
  const works: OwnerWork[] = ['box', 'missions', 'open']
  if (status === 'awaiting-round') works.unshift('round')
  else if (canCancelRound) works.push('round')
  return works.map((work) => ({ path: ROUTES[work].path, title: ownerTitle(work, state, status) }))
}

/** 최종 확인의 '고치기'로 들어왔다는 표시. 고친 뒤 최종 확인으로 바로 돌아간다 [확정 2026-12-29] */
export const FROM_CHECK = { from: 'check' }
export const isFromCheck = (moved: unknown) => (moved as { from?: unknown } | null)?.from === FROM_CHECK.from

/** 준비 중이고 받은 번호가 없다(열기를 취소했거나 연습 기록을 지운 뒤도 같다): 직원이 할 일이 없어 '이벤트 준비'만 보여 준다 */
export const isOnlyPreparing = ({ status, entries }: AppState) => status === 'preparing' && entries.length === 0

/** 운영자용 화면의 첫 화면 이름 */
export const staffTitle = (state: AppState) => (isOnlyPreparing(state) ? '이벤트 준비' : ROUTES.staff.title)
/** 거기로 돌아가는 버튼의 글자 */
export const toStaffLabel = (state: AppState) => (isOnlyPreparing(state) ? '이벤트 준비로' : '직원 화면으로')
