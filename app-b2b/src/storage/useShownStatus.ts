import { useState } from 'react'
import type { CapsuleBox, EventStatus } from '../domain/types'
import { useAppState } from './appStateContext'
import { useOpening } from './inUse'

/**
 * 운영자용 화면에 보일 이벤트 상태. 마지막 1등은 누른 순간 정해지지만, 볼러가 열어 볼 때까지는
 * 진행 중으로 둔다 [제안 2026-12-29]. 어느 화면에서도 먼저 드러나지 않게 모두 이것을 쓴다
 */
export function useShownStatus(): EventStatus {
  const { status } = useAppState().state
  const opening = useOpening()
  return status === 'awaiting-round' && opening !== null ? 'open' : status
}

/** 위와 같은 까닭으로, 등급과 상품마다 남은 수도 볼러가 캡슐을 다 연 뒤에 줄인다 */
export function useShownBox(): CapsuleBox | null {
  const { box } = useAppState().state
  const opening = useOpening()
  const [before, setBefore] = useState(box)
  if (opening === null && before !== box) setBefore(box)
  return opening !== null && before?.round === box?.round ? before : box
}
