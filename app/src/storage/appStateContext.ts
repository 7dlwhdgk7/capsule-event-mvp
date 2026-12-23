import { createContext, useContext } from 'react'
import type { AppState, ShippingStatus } from '../domain/types'

export type AppStateStore = {
  state: AppState
  /** 이 브라우저에 기록이 저장되고 있는지. false면 창을 닫거나 새로고침할 때 사라진다 */
  saves: boolean
  /** 처음부터 다시 체험: 저장된 기록을 모두 지우고 처음 상태로 (F-20) */
  reset: () => void
  /** 닉네임으로 로그인하고 그 닉네임의 기록을 꺼낸다 (검사를 마친 닉네임만 넘긴다) */
  login: (nickname: string) => void
  /** 로그아웃: 닉네임만 지우고 다른 기록은 남긴다 */
  logout: () => void
  /**
   * 참여권 결제 (화면만): 결제를 마친 참여 1건을 더하고 그 이름표를 돌려준다.
   * 아직 끝나지 않은 참여가 있으면 아무것도 더하지 않는다 (돌려준 이름표의 참여는 생기지 않음)
   */
  pay: (eventId: string) => string
  /** 참여 신청: 결제를 마친 참여에 볼링장 이름·인원을 적는다 (검사를 마친 값만 넘긴다). 이미 신청했으면 아무것도 하지 않는다 */
  apply: (participationId: string, alleyName: string, headcount: number) => void
  /**
   * 경기 인증 결과 받기: 고른 달성 상황으로 뽑기권을 계산해 보유 뽑기권에 더한다.
   * 신청 전이거나 이미 결과를 받았거나, 없는 달성 상황이면 아무것도 하지 않는다
   */
  finish: (participationId: string, scenarioId: string) => void
  /**
   * 뽑기권 count장(적지 않으면 1장)으로 캡슐을 뽑아 한 번에 저장하고, 그 기록들의 이름표를 돌려준다.
   * 뽑기권이 모자라면 있는 만큼만 뽑는다 (나머지 이름표의 기록은 생기지 않음)
   */
  draw: (count?: number) => string[]
  /** 상품 받기 (화면만): 고른 뽑기 기록을 배송 신청 완료(requested)나 현장 지급 완료(handed)로 바꾼다. 이미 끝난 것은 그대로 */
  receive: (drawIds: readonly string[], shipping: Exclude<ShippingStatus, 'none'>) => void
}

export const AppStateContext = createContext<AppStateStore | null>(null)

/** 저장된 앱 상태를 화면에서 쓰는 방법 */
export function useAppState(): AppStateStore {
  const store = useContext(AppStateContext)
  if (!store) throw new Error('AppStateProvider 안에서만 쓸 수 있습니다')
  return store
}
