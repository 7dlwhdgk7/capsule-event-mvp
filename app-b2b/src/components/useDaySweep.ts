import { useEffect, useEffectEvent } from 'react'
import { needsSweep, sweepDay } from '../domain/closing'
import { useAppState } from '../storage/appStateContext'
import { useNow } from './useNow'

/**
 * 새벽이 지나면 어제 남은 팀을 저절로 정리한다 [확정 2026-12-30]. 어느 창이든 켜져 있으면 한다:
 * 창을 열 때, 켜 둔 채면 1분마다, 잠들었던 기기가 깨어날 때. 저장하기 전에 다른 창의 것을 먼저 읽으므로 두 창이 켜져 있어도 한 번만 한다
 */
export function useDaySweep() {
  const { state, update } = useAppState()
  const now = useNow()
  const due = needsSweep(state, now)
  // 창마다 1분에 한 번 보는 때가 달라, 정리할 때는 그 순간의 시각으로 다시 본다.
  // 아직 6시 전인 줄 아는 창이, 방금 다른 창이 정리한 기록을 어제의 것으로 여겨 되돌려 쓰지 않게
  const sweep = useEffectEvent(() => update((s) => sweepDay(s, Date.now()) ?? s))
  // 저장하지 못했으면 1분 뒤에 다시 한다
  useEffect(() => {
    if (due) sweep()
  }, [due, now])
}
