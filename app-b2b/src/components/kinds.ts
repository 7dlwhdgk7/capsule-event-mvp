import type { PlayerKind } from '../domain/types'

/** 볼러 구분을 화면에 적는 말. 이 순서로 보여 준다 */
export const KIND_NAME: Record<PlayerKind, string> = {
  man: '남자',
  woman: '여자',
  'pro-man': '프로 남자',
  'pro-woman': '프로 여자',
}
export const KINDS = Object.keys(KIND_NAME) as PlayerKind[]

/** 볼러 정보 화면에서 고르는 것. 남자·여자를 고르기 전에 프로부터 눌러도 남아 있게 따로 둔다 */
export type BowlerInfo = { gender: 'man' | 'woman' | null; pro: boolean }
export const NO_INFO: BowlerInfo = { gender: null, pro: false }

/** 고른 것을 구분 하나로. 남자·여자를 아직 고르지 않았으면 null. 이 이벤트에 없는 프로 점수는 쓰지 않는다 */
export const kindOf = ({ gender, pro }: BowlerInfo, options: readonly PlayerKind[]): PlayerKind | null =>
  gender !== null && pro && options.includes(`pro-${gender}`) ? `pro-${gender}` : gender

/** 볼러 한 명의 자리. 키보드 위치를 옮길 때도 쓴다 */
export const kindId = (player: number) => `join-kind-${player}`
