import { drawingEntry, drawsOf } from '../domain/entry'
import type { CapsuleBox, Entry, EventStatus } from '../domain/types'
import { useAppState } from './appStateContext'
import { isOpeningAll, useInUse, useOpening } from './inUse'

/**
 * 운영자용 화면에 보일 이벤트 상태. 마지막 1등은 누른 순간 정해지지만, 볼러가 열어 볼 때까지는
 * 진행 중으로 둔다 [제안 2026-12-29]. 어느 화면에서도 먼저 드러나지 않게 모두 이것을 쓴다
 */
export function useShownStatus(): EventStatus {
  const { status } = useAppState().state
  const opening = useOpening()
  return status === 'awaiting-round' && opening !== null ? 'open' : status
}

/**
 * 운영자용 화면에 '뽑는 중'으로 보일 팀. 한 장씩 뽑다가 마지막 1등이 나오면 남은 장수는 바로 뽑기 대기로 가지만,
 * 볼러가 그 캡슐을 열 때까지는 다른 상품이 나왔을 때처럼 뽑는 중으로 둔다.
 * 한꺼번에 뽑을 때는 다른 상품이면 남는 장수가 없으므로, 어느 쪽이든 캡슐을 여는 중으로만 보인다. 그사이 빠진 성공을 더해 뽑을 장수가 다시 생겼어도 같다
 */
export function useShownDrawing(): Entry | undefined {
  const { state } = useAppState()
  const inUse = useInUse()
  const drawing = drawingEntry(state)
  if (drawing) return isOpeningAll(inUse, drawing.no) ? undefined : drawing
  const held = state.status === 'awaiting-round' && inUse?.at === 'opening' && inUse.one ? inUse.no : null
  return state.entries.find((e) => e.no === held && e.status === 'ready')
}

/**
 * 위와 같은 까닭으로, 등급과 상품마다 남은 수도 볼러가 캡슐을 다 연 뒤에 줄인다.
 * 기억해 둔 것이 아니라 저장된 기록에서 아직 열지 않은 것을 도로 더하므로, 여는 동안 이 화면에 새로 들어와도 드러나지 않는다
 */
export function useShownBox(): CapsuleBox | null {
  const { state } = useAppState()
  const inUse = useInUse()
  const { box } = state
  if (box === null || inUse?.at !== 'opening') return box
  const remaining = { ...box.remaining }
  for (const { round, prizeId } of drawsOf(state, inUse.no).slice(inUse.from)) {
    if (round === box.round) remaining[prizeId] = (remaining[prizeId] ?? 0) + 1
  }
  return { ...box, remaining }
}
