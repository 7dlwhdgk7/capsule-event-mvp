import { handicapOf } from '../domain/score'
import type { EventSetup, PlayerKind } from '../domain/types'

/** 이 팀의 점수에서 이미 뺀 여자 볼러의 핸디를 알리는 한 줄. 뺀 것이 없으면 null */
export function handicapNote(setup: EventSetup, kinds: readonly (PlayerKind | undefined)[]): string | null {
  const handicap = kinds.includes('woman') ? handicapOf(setup.scoreRules) : 0
  return handicap > 0 ? `여자 볼러는 핸디 ${handicap.toLocaleString('ko-KR')}점을 이미 뺀 점수예요.` : null
}

/** 직원에게만 필요한 달성 점수 설명. i 버튼의 창에 한 줄씩 적는다 [확정 2026-12-29] */
export function targetNotes(setup: EventSetup, kinds: readonly (PlayerKind | undefined)[]): string[] {
  return [
    '포스기에 나온 점수 그대로 봐 주세요.',
    handicapNote(setup, kinds),
    // 쿠폰이 없는 볼링장이면 이용 안내에서 그 줄을 지운다
    setup.notice.includes('쿠폰') ? '핸디 쿠폰을 쓴 팀은 쿠폰 점수를 더해 주세요.' : null,
    // 대기 화면의 지금 점수와 달라 보일 수 있다
    setup.scoreRules.rise > 0 ? '번호를 받을 때 정해진 점수예요. 그 뒤에 1등이 나와도 바뀌지 않아요.' : null,
  ].filter((note) => note !== null)
}
