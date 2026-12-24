import type { PlayerKind } from '../domain/types'

/** 볼러 구분을 화면에 적는 말. 이 순서로 보여 준다 */
export const KIND_NAME: Record<PlayerKind, string> = {
  man: '남자',
  woman: '여자',
  'pro-man': '프로 남자',
  'pro-woman': '프로 여자',
}
export const KINDS = Object.keys(KIND_NAME) as PlayerKind[]

/** 볼러 한 명의 자리. 키보드 위치를 옮길 때도 쓴다 */
export const kindId = (player: number) => `join-kind-${player}`
