import { useEffect, useState } from 'react'

/** 번호나 결과를 보여 주는 화면이 나온 뒤 이만큼 손을 멈춰야 '처음으로'가 눌린다. 계속 누르던 손이 내용을 보기 전에 화면을 닫지 않게 */
export const SETTLE_MS = 1500

/**
 * 계속 누르던 손이 새로 나온 버튼까지 누르지 않게, ms 동안 손을 멈춘 뒤부터 눌리게 한다. 그 전에 누를 때마다 처음부터 다시 기다린다.
 * 빠르게 이어진 누름은 Layout 이 onClick 전에 버리므로, 버튼의 onPointerDown 에도 waitAgain 을 단다.
 * already 가 true 면 기다리지 않는다.
 */
export function useSettled(ms: number, already = false) {
  const [settled, setSettled] = useState(already)
  const [early, setEarly] = useState(0)
  useEffect(() => {
    const timer = window.setTimeout(() => setSettled(true), ms)
    return () => window.clearTimeout(timer)
  }, [ms, early])
  return { settled, waitAgain: () => setEarly((n) => n + 1) }
}
