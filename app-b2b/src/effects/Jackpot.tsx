import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { JACKPOT_MS, JACKPOT_PIECES } from './confetti'
import { Pieces, Rays } from './WinEffect'
import './win.css'

/**
 * 1등의 큰 이펙트 (B-07, Task 16): 화면이 어두워지고 금빛 빛줄기 속에 “대박!” → 다시 밝아지며 상품 카드와 함께 큰 폭죽 [확정 2026-12-22, 1초만 어둡게는 2026-12-24].
 * 화면 전체를 덮지만 누르는 것은 막지 않고, 다 끝나면 스스로 사라진다.
 * 화면 읽기 프로그램에는 상품과 함께 화면에서 따로 알린다.
 */
export function Jackpot() {
  const [over, setOver] = useState(false)
  useEffect(() => {
    const timer = window.setTimeout(() => setOver(true), JACKPOT_MS)
    return () => window.clearTimeout(timer)
  }, [])
  if (over) return null
  return createPortal(
    <div className="jackpot" aria-hidden="true">
      <div className="jackpot-dim" />
      <div className="jackpot-stage">
        <Rays />
        <Pieces pieces={JACKPOT_PIECES} />
        <p className="jackpot-word">대박!</p>
      </div>
    </div>,
    document.body,
  )
}
