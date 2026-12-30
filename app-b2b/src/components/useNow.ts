import { useEffect, useState } from 'react'

/** 지금 시각. 1분마다, 그리고 창이 다시 보일 때 다시 그려, 화면을 켜 둔 채 날이 바뀌어도 달성 점수와 날짜가 맞게 한다 */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const timer = window.setInterval(tick, 60_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return now
}
