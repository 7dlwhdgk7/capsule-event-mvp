import type { KeyboardEvent, MouseEvent } from 'react'

/**
 * 두 번 빨리 누른 것의 두 번째(detail 2 이상)는 세지 않는다.
 * 줄이 지워지면 아래 줄이 같은 자리로 올라와, 두 번째 누름이 다른 것을 지우거나 켜게 된다.
 * 키보드로 누르면 detail 이 0 이다.
 */
export const isFirstPress = (e: MouseEvent) => e.detail < 2

/** 엔터를 누르고 있어도 한 번만 눌리게 한다. 되풀이된 엔터도 detail 이 0 이라 isFirstPress 로는 가리지 못한다 */
export const ignoreHeldEnter = (e: KeyboardEvent) => {
  if (e.repeat && e.key === 'Enter') e.preventDefault()
}

/** 이 시간(밀리초) 안에 같은 자리(px)를 다시 누르면 두 번 누르기로 본다 */
export const SECOND_PRESS_MS = 400
const SAME_SPOT = 30

export type Press = { control: Element; x: number; y: number; time: number }

export const pressOf = (e: MouseEvent): Press => {
  const target = e.target as Element
  return { control: target.closest('button, a, label') ?? target, x: e.clientX, y: e.clientY, time: e.timeStamp }
}

/**
 * 화면이 바뀌며 먼저 누른 버튼이 사라졌거나 그 버튼이 연 창이 위를 덮었고, 두 번째 누름이 같은 자리에 새로 나온 다른 버튼에 닿았는지.
 * 또는 켜고 끄는 같은 칸을 두 번 눌렀는지, 접어 둔 칸을 누른 자리를 다시 눌렀는지, 누른 자리에 '되돌리기'가 나왔는지.
 * PC 는 두 번째에 detail 2를 주지만 태블릿은 1을 주기도 해서 시간과 자리로도 알아본다.
 * 자리가 없는 누름(키보드, 프로그램이 대신 누른 것)은 세지 않는다.
 */
export function isStrayPress(e: MouseEvent, last: Press | null): boolean {
  if (last === null) return false
  // 확인 창은 여는 버튼을 그대로 둔 채 위에 뜬다. 두 번째 누름이 '취소하기'에 닿으면 읽기도 전에 실행된다
  const dialog = (e.target as Element).closest('dialog')
  const covered = dialog !== null && !dialog.contains(last.control)
  // 켜고 끄는 칸을 두 번 누르면 켜졌다가 바로 꺼진다
  // '모두 켜기'도 누른 자리에서 '모두 끄기'로 바뀐다. 이름이 바뀌는 버튼이라 aria-pressed 대신 data-toggle 로 알아본다
  const toggledAgain = last.control.matches('[aria-pressed], [data-toggle]') && last.control.contains(e.target as Element)
  // 펼치거나 접으면 화면 길이가 달라져 줄이 밀린다. 두 번째 누름이 손가락 밑으로 들어온 다른 칸(미션 상자)에 닿는다
  const moved = last.control.hasAttribute('aria-expanded')
  // 휴대폰에서는 '되돌리기' 줄이 생기며 아래 막대가 위로 커져, 막대 바로 위를 누른 손가락 밑에 들어온다
  const undoAppeared = (e.target as Element).closest('.action-undo') !== null
  if (last.control.isConnected && !covered && !toggledAgain && !moved && !undoAppeared) return false
  if (e.detail >= 2) return true
  const placed = e.detail === 1 && (e.clientX !== 0 || e.clientY !== 0)
  const near = Math.hypot(e.clientX - last.x, e.clientY - last.y) < SAME_SPOT
  return placed && near && e.timeStamp - last.time < SECOND_PRESS_MS
}
