import { useEffect, useEffectEvent } from 'react'

const ACTIVITY = ['pointerdown', 'keydown', 'wheel', 'touchmove', 'scroll'] as const

/** 아무도 누르거나 움직이지 않은 채 ms 가 지나면 onIdle 을 한 번 부른다. 누를 때마다 처음부터 다시 센다. ms 가 null 이면 세지 않는다 */
export function useIdle(ms: number | null, onIdle: () => void) {
  const fire = useEffectEvent(onIdle)
  useEffect(() => {
    if (ms === null) return
    let timer = window.setTimeout(fire, ms)
    const again = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(fire, ms)
    }
    for (const type of ACTIVITY) window.addEventListener(type, again, { capture: true, passive: true })
    return () => {
      window.clearTimeout(timer)
      for (const type of ACTIVITY) window.removeEventListener(type, again, { capture: true })
    }
  }, [ms])
}
