import { useEffect, useState } from 'react'
import { LeverPicture } from './Lever'
import { MachineBody } from './MachineBody'
import { prefersReducedMotion } from './reducedMotion'
import './gacha.css'

/** 가만히 있는 시간과 흔들리는 시간 [제안]. 흔들리는 모습은 gacha.css 의 gacha--running (레버 0.7초, 캡슐 0.68초) */
const REST_MS = 5000
const SHAKE_MS = 900

/** 대기 화면의 캡슐 기계 그림. 누르는 곳이 아니라 화면 전체의 버튼 뒤에 있다. 멀리서도 눈에 띄게 가끔 한 번씩 흔들린다 */
export function WelcomeMachine({ left, total }: { left: number; total: number }) {
  const [shaking, setShaking] = useState(false)
  useEffect(() => {
    if (prefersReducedMotion()) return
    const timer = window.setTimeout(() => setShaking(!shaking), shaking ? SHAKE_MS : REST_MS)
    return () => window.clearTimeout(timer)
  }, [shaking])

  return (
    <div className={`gacha welcome-machine${shaking ? ' gacha--running' : ''}`} aria-hidden="true">
      <div className="gacha-machine">
        <MachineBody left={left} total={total} />
        <div className="gacha-lever" data-disabled="true">
          <LeverPicture />
        </div>
      </div>
    </div>
  )
}
