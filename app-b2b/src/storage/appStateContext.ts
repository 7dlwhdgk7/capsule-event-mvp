import { createContext, useContext } from 'react'
import type { AppState } from '../domain/types'

export type UpdateOptions = {
  /**
   * 저장하지 못해도 이 변경을 기억해 두었다가 다음 저장('다시 저장하기' 등) 때 함께 저장한다.
   * 사장님이 적은 상품처럼 버리면 안 되는 글에만 쓴다.
   * 뽑기 결과나 지급 완료처럼 '안 됐다'고 알린 변경에는 쓰지 않는다 (나중에 몰래 저장되면 안 된다).
   */
  keepIfFailed?: boolean
}

export type AppStateStore = {
  /** 마지막으로 저장된 상태 */
  state: AppState
  /**
   * 상태를 바꾼다. 먼저 저장하고, 저장된 경우에만 화면에 반영한 뒤 true 를 돌려준다.
   * false 면 아무것도 바뀌지 않았으므로 뽑기 결과나 지급 완료를 보여 주면 안 된다.
   */
  update: (change: (state: AppState) => AppState, options?: UpdateOptions) => boolean
  /** 저장하지 못해 기억해 둔 변경까지 반영한 상태. 없으면 null */
  unsaved: () => AppState | null
  /** 마지막 저장이 실패했는지. 이때는 뽑기를 막는다 [확정 2026-12-16] */
  saveFailed: boolean
  /** 저장을 다시 시도한다. 기억해 둔 변경이 있으면 그것까지 저장한다 */
  retrySave: () => void
}

export const AppStateContext = createContext<AppStateStore | null>(null)

export function useAppState(): AppStateStore {
  const store = useContext(AppStateContext)
  if (!store) throw new Error('AppStateProvider 안에서만 쓸 수 있습니다')
  return store
}
