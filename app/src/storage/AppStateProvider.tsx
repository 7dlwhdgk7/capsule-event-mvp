import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BASIC_EVENT } from '../data/events'
import { FULL_BOX, PRIZES } from '../data/prizes'
import { SCENARIOS } from '../data/scenarios'
import { totalTickets } from '../domain/tickets'
import type { AppState, ShippingStatus } from '../domain/types'
import { AppStateContext } from './appStateContext'
import { applyDraws } from './drawActions'
import {
  STORAGE_KEY,
  applyParticipation,
  browserStorage,
  canSave,
  finishParticipation,
  loadState,
  logIn,
  logOut,
  newRecordId,
  payTicket,
  readSaved,
  receivePrizes,
  resetState,
  saveState,
  savedByOtherTab,
} from './store'

// 앱을 열 때 저장된 상태를 한 번 불러와 모든 화면이 함께 쓴다.
// 같은 휴대폰에서 앱을 두 탭(창)에 열어 두어도, 한쪽에서 바꾼 것을 다른 쪽이 덮어쓰지 않는다.
export function AppStateProvider({ children }: { children: ReactNode }) {
  const [start] = useState(() => {
    const storage = browserStorage()
    return { raw: readSaved(storage), state: loadState(storage, FULL_BOX), saves: canSave(storage) }
  })
  // 이 탭이 마지막으로 읽거나 쓴 저장 글 — 다른 탭이 그 뒤에 바꿨는지 알아보는 데 쓴다
  const known = useRef(start.raw)
  const [state, setState] = useState(start.state)
  // 저장이 되고 있는지: 앱을 열 때 한 번 써 보고, 그 뒤로는 마지막으로 저장한 결과를 따른다 (Task 22)
  const lastSaved = useRef(start.saves)
  const [saves, setSaves] = useState(start.saves)
  useEffect(() => setSaves(lastSaved.current), [state])

  // 다른 탭이 저장하면 이 탭 화면도 바로 따라간다. 잠들었던 탭은 다시 보일 때 확인한다
  useEffect(() => {
    const follow = () => {
      const other = savedByOtherTab(browserStorage(), FULL_BOX, known.current)
      if (other === null) return
      known.current = other.raw
      setState(other.state)
    }
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) follow()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') follow()
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', follow)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', follow)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [])

  const reset = () => {
    const storage = browserStorage()
    const initial = resetState(storage, FULL_BOX)
    known.current = readSaved(storage)
    lastSaved.current = known.current !== null
    setState(initial)
  }

  // 바뀐 상태를 바로 저장한다. 새로고침해도 그대로 (개발 중에는 두 번 불릴 수 있지만 같은 값을 쓴다)
  // 다른 탭이 그사이 저장했으면 그 상태 위에 바꾼다 — 예: 다른 탭에서 이미 결과를 받았으면 다시 받지 않음
  const change = (next: (prev: AppState) => AppState) => {
    const storage = browserStorage()
    const other = savedByOtherTab(storage, FULL_BOX, known.current)
    setState((prev) => {
      const changed = next(other?.state ?? prev)
      const raw = saveState(storage, changed)
      lastSaved.current = raw !== null
      known.current = raw ?? other?.raw ?? known.current
      return changed
    })
  }
  const login = (nickname: string) => change((prev) => logIn(prev, nickname))
  const logout = () => change(logOut)
  // 결제 시각과 이름표는 누른 순간에 한 번 정한다 (개발 중 두 번 불려도 같은 참여 1건)
  const pay = (eventId: string) => {
    const paidAt = new Date().toISOString()
    const id = newRecordId('p')
    change((prev) => payTicket(prev, eventId, paidAt, id))
    return id
  }
  // 신청 시각도 누른 순간에 한 번 정한다
  const apply = (participationId: string, alleyName: string, headcount: number) => {
    const appliedAt = new Date().toISOString()
    change((prev) => applyParticipation(prev, participationId, alleyName, headcount, appliedAt))
  }

  // 결과 시각도 누른 순간에 한 번 정한다. 장수는 고른 달성 상황을 판정 규칙으로 계산 (체험판은 기본 이벤트만)
  const finish = (participationId: string, scenarioId: string) => {
    const scenario = SCENARIOS.find((s) => s.id === scenarioId)
    if (!scenario) return
    const tickets = totalTickets(scenario.games, BASIC_EVENT.missionTicketCapPerGame)
    const resultAt = new Date().toISOString()
    change((prev) => finishParticipation(prev, participationId, scenario.id, tickets, resultAt))
  }
  // 무엇이 나올지 정하는 무작위 값도 누른 순간에 한 번 정한다 (두 번 불려도 같은 상품)
  // 여러 장도 한 번에 저장한다: 여는 도중에 새로고침해도 뽑은 것이 모두 남는다
  const draw = (count = 1) => {
    const drawnAt = new Date().toISOString()
    const id = newRecordId('d')
    const presses = Array.from({ length: count }, (_, i) => ({
      id: count === 1 ? id : `${id}-${i + 1}`,
      drawnAt,
      random: Math.random(),
    }))
    change((prev) => applyDraws(prev, PRIZES, presses))
    return presses.map((press) => press.id)
  }

  const receive = (drawIds: readonly string[], shipping: Exclude<ShippingStatus, 'none'>) =>
    change((prev) => receivePrizes(prev, drawIds, shipping))

  return (
    <AppStateContext value={{ state, saves, reset, login, logout, pay, apply, finish, draw, receive }}>
      {children}
    </AppStateContext>
  )
}
