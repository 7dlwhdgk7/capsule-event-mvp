// 손가락으로 레버를 돌린 각도 계산 (F-11, Task 16). 각도는 모두 도(°), 시계 방향이 +

/** 레버 한 바퀴 */
export const FULL_TURN = 360
/** 이만큼 돌리면 한 바퀴로 본다 — 손가락은 처음 자리까지 딱 맞춰 돌아오기 어렵다 */
export const ENOUGH_TURN = 340
/** 이 각도마다 한 번씩 딸깍 */
export const CLICK_ANGLE = 45

/** 레버 가운데에서 본 손가락의 방향. 가운데에 너무 가까우면 방향을 알 수 없어 null */
export function fingerAngle(dx: number, dy: number, tooClose: number): number | null {
  if (Math.hypot(dx, dy) <= tooClose) return null
  return (Math.atan2(dy, dx) * 180) / Math.PI
}

/** 앞 방향에서 다음 방향까지 돌아간 각도. 가까운 쪽으로 잰다 (-180 이상 180 미만) */
export function turnedBy(from: number, to: number): number {
  return ((((to - from + 180) % 360) + 360) % 360) - 180
}

/** 레버가 가 있는 각도: 거꾸로는 처음 자리까지만 돌아가고, 한 바퀴를 넘지 않는다 */
export function leverTurn(turn: number, by: number): number {
  return Math.min(FULL_TURN, Math.max(0, turn + by))
}
