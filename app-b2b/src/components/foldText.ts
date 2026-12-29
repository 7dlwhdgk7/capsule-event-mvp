// 접어 둔 칸에 적는 한 줄: 펼치지 않고도 지금 값을 알 수 있게 (미션·달성 점수 화면 [확정 2026-12-29])
import { handicapOf } from '../domain/score'
import { noticeLines } from '../domain/setup'
import type { ScoreRules } from '../domain/types'

const count = (n: number) => n.toLocaleString('ko-KR')

/** 접어 둔 점수 규칙의 한 줄. 쓰는 규칙만 적는다 */
export function scoreRulesText(rules: ScoreRules): string {
  const { rise, womanHandicap, proMan, proWoman } = rules
  const pro = [proMan > 0 && `남자 ${count(proMan)}점`, proWoman > 0 && `여자 ${count(proWoman)}점`].filter(Boolean)
  const used = [
    rise > 0 && `1등마다 ${count(rise)}점씩 올라요`,
    womanHandicap > 0 && `여자 핸디 ${count(handicapOf(rules))}점`,
    pro.length > 0 && `프로 ${pro.join(', ')}`,
  ].filter(Boolean)
  return used.length > 0 ? used.join(' · ') : '쓰는 규칙이 없어요'
}

/** 접어 둔 이용 안내의 한 줄. 볼링장마다 다른 참가비를 펼치지 않고도 볼 수 있게 첫 줄을 함께 적는다 [제안] */
export function noticeText(notice: string): string {
  const lines = noticeLines(notice)
  return lines.length > 0 ? `${count(lines.length)}줄 · ${lines[0]}` : '적은 것이 없어요'
}
