import type { MouseEvent } from 'react'

/** 이 시간(밀리초) 안에 다시 누르면 두 번 누르기로 본다 */
const SECOND_PRESS_MS = 400

/**
 * 빠르게 두 번 누른 것 중 두 번째인지. since 는 첫 번째를 누른 시각이다.
 * PC 는 두 번째에 detail 2를 주지만 휴대폰은 1을 주기도 해서 시간으로도 알아본다.
 * 위치가 없는 누름(키보드, 프로그램이 대신 누른 것)은 세지 않는다.
 */
export function isSecondPress(e: MouseEvent, since: number): boolean {
  if (e.detail > 1) return true
  const placed = e.detail === 1 && (e.clientX !== 0 || e.clientY !== 0)
  return placed && e.timeStamp - since < SECOND_PRESS_MS
}
