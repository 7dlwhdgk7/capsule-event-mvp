import { useEffect, useSyncExternalStore } from 'react'
import type { Entry } from '../domain/types'

export const IN_USE_KEY = 'bowling-capsule-b2b:bowler-screen'

/**
 * 볼러 화면을 지금 쓰고 있는 까닭. 비어 있으면 null.
 * 이때 뽑기를 시작하면 고르던 미션이 사라지거나, 앞 팀이 아직 열지 않은 캡슐이 묻힌다 [확정 2026-12-29].
 * 앱 기록(storage/store.ts)과 따로 둔다: 잠깐 지나가는 모습이라 남기거나 되돌릴 것이 아니다
 */
export type InUse =
  /** 미션을 고르는 중 */
  | { at: 'choosing' }
  /** 방금 신청한 팀이 떠 있고, 아직 접수하지 않았다 */
  | { at: 'number'; no: number }
  /** 볼링을 마친 팀이 자기 레인을 골라 인증을 기다린다 [확정 2026-12-29] */
  | { at: 'claim'; no: number }
  /**
   * 뽑은 캡슐이 나오거나 열리는 중. from 은 그 팀이 이번에 누르기 전까지 뽑은 수: 그 뒤의 것이 아직 열지 않은 캡슐이다.
   * one 은 한 장만 뽑은 것: 뽑기권이 남았으면 다 연 뒤에 이어서 뽑는다 (useShownDrawing)
   */
  | { at: 'opening'; no: number; from: number; one?: true }

const text = (): string | null => {
  try {
    return window.localStorage.getItem(IN_USE_KEY)
  } catch {
    return null
  }
}
/** 뽑은 기록보다 먼저 알려야 할 때 직접 부른다 (pages/Draw.tsx). 보통은 useTellInUse 가 한다 */
export function tellInUse(inUse: InUse | null) {
  try {
    if (inUse) window.localStorage.setItem(IN_USE_KEY, JSON.stringify(inUse))
    else window.localStorage.removeItem(IN_USE_KEY)
  } catch {
    // 저장이 막혔으면 뽑기도 막혀 있다 (SaveAlert)
  }
}
function parse(raw: string | null): InUse | null {
  if (raw === null) return null
  try {
    return JSON.parse(raw) as InUse | null
  } catch {
    return null
  }
}
const subscribe = (onChange: () => void) => {
  window.addEventListener('storage', onChange)
  return () => window.removeEventListener('storage', onChange)
}

/** 누르는 순간의 값 */
export const readInUse = (): InUse | null => parse(text())

/** 이 팀이 볼러용 화면에서 인증을 기다리는지, 누르는 순간의 값. 화면이 다시 그려지기 전에 요청했을 수도 있다 */
export const isClaimingNow = (no: number): boolean => {
  const inUse = readInUse()
  return inUse?.at === 'claim' && inUse.no === no
}

/**
 * 이 팀의 뽑기를 시작하지 못하게 막는지. 바로 이 팀이 인증을 기다리거나 캡슐을 여는 중이면
 * 그 화면이 이 팀의 뽑기로 이어지므로 막지 않는다.
 * 다음 팀을 접수하며 취소한 앞 팀이 늦게 오면, 볼러용 화면에서 같은 레인의 다음 팀을 눌러 기다린다.
 * 직원이 앞 팀을 찾아 확인했으면 기다리던 그 화면에서 바로 뽑게 한다 [제안]
 */
export const isInTheWay = (inUse: InUse | null, { no, replacedBy }: Pick<Entry, 'no' | 'replacedBy'>): inUse is InUse => {
  if (inUse === null) return false
  if (inUse.at === 'claim') return inUse.no !== no && inUse.no !== replacedBy
  return !(inUse.at === 'opening' && inUse.no === no)
}

/** 이 팀이 남은 장수를 한꺼번에 뽑고 아직 다 열지 않았는지. 이때 장수가 남아 있으면 마지막 1등이 나온 것이다 */
export const isOpeningAll = (inUse: InUse | null, no: number): boolean => inUse?.at === 'opening' && inUse.no === no && !inUse.one

/** 운영자 화면에서: 볼러 화면이 비었는지 바로바로 본다 */
export const useInUse = (): InUse | null => parse(useSyncExternalStore(subscribe, text))

/**
 * 볼러용 화면에서 아직 다 열지 않은 팀. 뽑은 것은 누른 순간 저장되므로,
 * 볼러가 열어 보기 전에 운영자 화면에서 무엇이 나왔는지 먼저 드러나지 않게 이것으로 가린다 [제안]
 */
export function useOpening(): number | null {
  const inUse = useInUse()
  return inUse?.at === 'opening' ? inUse.no : null
}

/**
 * 볼러 화면에서: 지금 쓰고 있는지 알린다. 볼러용 화면은 모두 부른다: 갑자기 꺼졌다가 다시 켜지면 첫 화면이 앞의 것을 지운다.
 * 창을 닫거나 새로고침할 때도 지운다. 남으면 운영자가 뽑기를 시작할 수 없다
 */
export function useTellInUse(inUse: InUse | null) {
  const raw = inUse && JSON.stringify(inUse)
  // 까닭이 바뀔 때 사이에 빈 때를 두지 않는다. 그 틈에 뽑기가 시작될 수 있다
  useEffect(() => tellInUse(parse(raw)), [raw])
  useEffect(() => {
    const free = () => tellInUse(null)
    window.addEventListener('pagehide', free)
    return () => {
      window.removeEventListener('pagehide', free)
      free()
    }
  }, [])
}
