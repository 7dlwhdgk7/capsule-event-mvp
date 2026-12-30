import { isReplaced } from '../domain/entry'
import type { AppState, Entry } from '../domain/types'
import { joinClosedText } from './joinClosed'

/** 볼러에게: 취소된 신청 아래에 적는 다음에 할 일 */
export function cancelledText(state: AppState, entry: Entry, now: number): string {
  // 치던 팀이 다음 팀을 접수하거나 영업을 끝내며 취소됐다. 볼링을 마쳤으면 직원이 확인하거나 되돌려 준다 [제안]
  const wasBowling = isReplaced(entry) || state.closing?.teams.some((t) => t.no === entry.no && t.from === 'bowling')
  if (wasBowling) return '볼링을 마쳤으면 직원에게 말해 주세요.'
  const closed = joinClosedText(state, now)
  return closed ? `${closed}.` : '다시 도전하려면 새로 신청해 주세요.'
}
