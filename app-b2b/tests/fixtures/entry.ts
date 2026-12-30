// 접수와 뽑기권 테스트 데이터 (PRD_B2B 9장: 기본 뽑기권은 1인당 2장, 미션은 1장)
import { openRound } from '../../src/domain/capsule'
import type { AppState, EventSetup, Mission, Prize } from '../../src/domain/types'
import { NO_SCORE_RULES } from '../../src/domain/score'
import { PRIZES_500 } from './capsule'

const mission = (id: string, name: string, kind: Mission['kind']): Mission => ({
  id,
  name,
  meaning: name,
  level: '보통',
  kind,
})

export const SETUP: EventSetup = {
  name: '연습 이벤트',
  lanes: 60,
  scoreGuide: '2게임 합산 1인당 350점 이상',
  basePerPerson: 350,
  baseDraws: 2,
  maxPicks: 3,
  missions: [
    mission('double', '더블 스타트', 'personal'),
    mission('turkey', '터키', 'personal'),
    mission('zero', '끝자리 0', 'personal'),
    mission('fifth', '5프레임 X', 'personal'),
    mission('one-one', '1 1', 'personal'),
    mission('seven-ten', '칠 텐', 'solo'),
    mission('perfect', '퍼펙트', 'solo'),
    mission('two-480', '2인 480점 이상', 'team'),
    mission('team-perfect', '팀 퍼펙트', 'team'),
  ],
  // 점수가 오르지 않고 구분도 묻지 않는 이벤트. 점수 규칙은 src/domain/score.test.ts 와 화면 테스트에서 따로 켠다
  scoreRules: NO_SCORE_RULES,
  notice: '',
}

/** 팀이 신청한 시각. 한국 시각으로 2026년 12월 16일 오후 6시 */
export const NOW = '2026-12-16T09:00:00.000Z'

/** 이 구성으로 1회차를 연 이벤트. 접수는 없음 */
export function openEvent(prizes: readonly Prize[] = PRIZES_500, setup: EventSetup = SETUP): AppState {
  const opened = openRound(null, prizes)
  if (!opened) throw new Error('열 수 있는 구성이어야 합니다')
  return { version: 1, setup, prizes: [...prizes], entries: [], draws: [], resultNo: null, ...opened }
}
