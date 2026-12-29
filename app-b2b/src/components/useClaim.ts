import type { Entry } from '../domain/types'
import { useAppState } from '../storage/appStateContext'
import { useInUse } from '../storage/inUse'

/** 볼러용 화면에서 인증을 기다리는 번호 [확정 2026-12-29]. 확인을 마쳤으면 없다 */
export function useClaim(): Entry | undefined {
  const inUse = useInUse()
  const { entries } = useAppState().state
  return inUse?.at === 'claim' ? entries.find((e) => e.no === inUse.no && e.status === 'bowling') : undefined
}
