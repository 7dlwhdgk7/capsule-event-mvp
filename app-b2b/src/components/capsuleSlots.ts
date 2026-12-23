// 캡슐통 그림 안에서 캡슐이 쌓이는 자리 (카운터 첫 화면의 캡슐통과 뽑기 기계가 함께 쓴다)

export const RADIUS = 9
/** 벌집처럼 엇갈려 쌓을 때 줄 사이 높이 */
const ROW_HEIGHT = RADIUS * Math.sqrt(3)
const CENTER_X = 75
const FLOOR_Y = 162
/** 통 안에 들어가는 캡슐 수 (8줄) */
export const MAX_ICONS = 52
/** 가득 찬 통을 그릴 캡슐 수. 처음 합계가 몇 개든 이만큼으로 늘리거나 줄여 그린다 */
export const ICONS_WHEN_FULL = 50

/** i번째 캡슐의 자리: 7개 줄과 6개 줄을 번갈아 쌓는다 */
export function slot(i: number): { x: number; y: number } {
  const pair = Math.floor(i / 13)
  const inPair = i % 13
  const wide = inPair < 7
  const column = wide ? inPair - 3 : inPair - 7 - 2.5
  return {
    x: CENTER_X + column * RADIUS * 2,
    y: Number((FLOOR_Y - RADIUS - (pair * 2 + (wide ? 0 : 1)) * ROW_HEIGHT).toFixed(1)),
  }
}
