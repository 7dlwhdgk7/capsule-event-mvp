import { useEffect, useState } from 'react'

/** 지금 시각. 1분마다 다시 그려, 화면을 켜 둔 채 월요일이 되어도 달성 점수가 바뀌게 한다 */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}
