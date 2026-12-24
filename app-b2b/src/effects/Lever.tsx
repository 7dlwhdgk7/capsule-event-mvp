import { useId, useRef } from 'react'
import type { PointerEvent } from 'react'

/** 이만큼(px)보다 적게 움직였으면 가만히 누른 것으로 본다 */
const STILL_PX = 8
/** 이만큼(밀리초)보다 오래 누르고 있었으면 태블릿이 '누름'으로 알려 주지 않는다 */
const LONG_PRESS_MS = 400
/** 위아래로 이만큼(px)보다 길게 움직여야 화면을 밀려는 것으로 본다. 누르다가 조금 미끄러진 것은 누른 것이다 */
const SWIPE_PX = 30
/** 지나간 자리가 길이의 이 배수보다 덜 휘었으면 곧게 쓸어내린 것으로 본다. 60도만 돌려도 0.13 배 휜다 */
const BEND = 0.11
/** 손을 뗀 곳이 레버 가운데에서 레버 너비의 이 배수보다 멀면 그만두려는 것으로 본다 */
const LET_GO = 0.9

type Point = [number, number]

/** 레버를 잡고 있는 손가락과 지나간 자리 */
type Hold = { id: number; time: number; path: Point[] }

/** 레버를 돌린 것이 아니라 화면을 밀려고 곧게 쓸어내리거나 올렸는지 */
function isSwipe(path: Point[]): boolean {
  const [x, y] = path[0]
  const [endX, endY] = path[path.length - 1]
  const [dx, dy] = [endX - x, endY - y]
  const length = Math.hypot(dx, dy)
  if (Math.abs(dy) <= Math.max(SWIPE_PX, Math.abs(dx))) return false
  const bend = Math.max(...path.map(([px, py]) => Math.abs((px - x) * dy - (py - y) * dx))) / length
  return bend < length * BEND
}

/**
 * 누르면 저절로 한 바퀴 도는 레버 (B-07) [확정 2026-12-22].
 * 실물 기계처럼 잡고 돌리려는 사람도 있으므로, 손가락으로 돌리는 시늉을 하거나 오래 눌렀다 떼어도 누른 것과 같다 [제안].
 * 키보드와 화면 읽기 프로그램에는 화면의 '한 장 뽑기' 버튼이 같은 일을 하므로 여기는 읽어 주지 않는다.
 */
export function Lever({ disabled, onPress }: { disabled: boolean; onPress: () => void }) {
  const hold = useRef<Hold | null>(null)

  const move = (e: PointerEvent) => {
    if (hold.current?.id === e.pointerId) hold.current.path.push([e.clientX, e.clientY])
  }
  const forget = (e: PointerEvent) => {
    if (hold.current?.id === e.pointerId) hold.current = null
  }

  // 태블릿은 손가락이 움직이거나 오래 누르면 '누름'으로 알려 주지 않으므로, 뗄 때 직접 정한다. 짧게 누른 것은 onClick 이 맡는다.
  // 마우스는 이 뒤에 '누름'이 한 번 더 오지만, 그때는 이미 뽑는 중이라 세지 않는다
  const release = (e: PointerEvent<HTMLDivElement>) => {
    move(e)
    const h = hold.current
    if (h?.id !== e.pointerId) return
    hold.current = null
    const [x, y] = h.path[0]
    const still = h.path.every(([px, py]) => Math.hypot(px - x, py - y) < STILL_PX)
    if (still ? e.timeStamp - h.time < LONG_PRESS_MS : isSwipe(h.path)) return
    const box = e.currentTarget.getBoundingClientRect()
    const away = Math.hypot(e.clientX - box.left - box.width / 2, e.clientY - box.top - box.height / 2)
    if (away <= box.width * LET_GO) onPress()
  }

  return (
    <div
      className="gacha-lever"
      data-disabled={disabled}
      onClick={onPress}
      onPointerDown={(e) => {
        // 엄지와 검지로 잡으면 두 번째 손가락도 온다. 첫 손가락만 따라간다
        if (!e.isPrimary) return
        hold.current =
          disabled || e.button !== 0 ? null : { id: e.pointerId, time: e.timeStamp, path: [[e.clientX, e.clientY]] }
      }}
      onPointerMove={move}
      onPointerUp={release}
      onPointerCancel={forget}
      // 마우스로 누른 채 밖으로 나가면 떼는 것을 알 수 없으므로 잊는다
      onPointerLeave={forget}
      // 윈도우 터치 PC에서 오래 눌렀다 뗄 때 브라우저 메뉴가 기계를 가리지 않게
      onContextMenu={(e) => e.preventDefault()}
    >
      <LeverPicture />
    </div>
  )
}

/** 레버 그림. 기계 앞면과 같은 기울기로 그린다. 대기 화면의 기계(WelcomeMachine)도 함께 쓴다 */
export function LeverPicture() {
  const paint = useId()
  return (
    <svg viewBox="-50 -50 100 100">
      <linearGradient id={paint} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#4c78ff" />
        <stop offset="1" stopColor="#2246d6" />
      </linearGradient>
      <g transform="matrix(0.98 0.17 0 1 0 0)">
        {/* 도는 방향 */}
        <g className="lever-arrow">
          <path d="M-35.5 -30A47 47 0 0 1 40 -31.9" />
          <path d="M40.4 -42.9L40 -31.9L30.2 -34" />
        </g>
        <circle cx="5" cy="-3" r="37" fill="#1b3aae" />
        <circle cx="-2" cy="1" r="36" fill={`url(#${paint})`} />
        <circle cx="-2" cy="1" r="27" fill="#2c55e8" />
        <g transform="translate(-2 1)">
          <g className="lever-spin">
            <g transform="rotate(-8)">
              <rect x="-31" y="-6" width="62" height="21" rx="10" fill="#1a39b0" />
              <rect x="-32" y="-10" width="62" height="20" rx="10" fill="#5c86ff" />
              <rect x="-24" y="-7" width="46" height="5" rx="2.5" fill="#fff" opacity="0.45" />
            </g>
          </g>
        </g>
      </g>
    </svg>
  )
}
