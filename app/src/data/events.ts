// 이벤트 정보 (F-02) — 이 파일만 고치면 홈·상세·규칙 화면이 함께 바뀐다.
// [가짜 값] 표시가 붙은 숫자는 아직 정하지 않은 값이다 (PRD Q-14 게임 수, Q-15 기준 점수).

import type { ComingSoonEvent, EventInfo, OpenEvent } from '../domain/types'

// 참여 전 안내 중 결제하기 전에 한 번 더 보여 주는 두 가지 (Task 12) — 글이 서로 어긋나지 않게 한 곳에 둔다
const NO_TICKET_UNDER_BASE = '팀 합계가 기준 점수에 못 미친 게임은 미션을 달성해도 뽑기권이 없어요.'
const BOX_MAY_REFILL = 'S등급 상품이 모두 나오면 캡슐통이 다시 채워져 상품과 확률이 바뀔 수 있어요.'

export const BASIC_EVENT: OpenEvent = {
  id: 'basic',
  status: 'open',
  name: '기본 캡슐 이벤트',
  summary: '1~6인 참여 · 팀 합계로 기준 점수 달성',
  minPlayers: 1,
  maxPlayers: 6,
  basePerPerson: 150, // [가짜 값] Q-15
  games: 3, // [가짜 값] Q-14
  // 점수판으로 확인할 수 있는 미션 8개를 수준 구분 없이 보여 준다 [확정 2026-12-16, Q-16]. 괄호 속 풀이는 [제안]
  missions: [
    { id: 'spare-3', name: '스페어 3개' },
    { id: 'strike-1', name: '1프레임 스트라이크' },
    { id: 'no-gutter', name: '거터 없는 게임' },
    { id: 'double', name: '더블 (연속 스트라이크 2번)' },
    { id: 'clean-game', name: '클린 게임 (오픈 프레임 없음)' },
    { id: 'strike-9-10', name: '9·10프레임 연속 스트라이크' },
    { id: 'turkey', name: '터키 (연속 스트라이크 3번)' },
    { id: 'score-200', name: '200점 이상' },
  ],
  missionTicketCapPerGame: 3,
  // 결제 화면에 줄을 그어 보이는 정가. 체험판은 0원 [확정 2026-12-17, Q-19]. 정식 가격은 법률 검토 후 [TBD]
  ticketPrice: 5000,
  notices: [
    NO_TICKET_UNDER_BASE,
    BOX_MAY_REFILL,
    '부정행위가 적발되거나 중도에 포기하면 참여가 무효 처리돼요.',
    '점수는 볼링장 기계에 찍힌 대로 인정하며, 점수 수정은 안 돼요.',
    '당첨 상품은 다른 상품으로 바꿀 수 없어요.',
  ],
  payNotices: [NO_TICKET_UNDER_BASE, BOX_MAY_REFILL],
}

export const BOWLINI_EVENT: ComingSoonEvent = {
  id: 'bowlini',
  status: 'coming-soon',
  name: '볼린이 캡슐 이벤트',
  summary: '개인 참여 · 여러 게임 점수를 모아 기준 점수 달성',
}

/** 홈에 보이는 순서 */
export const EVENTS: readonly EventInfo[] = [BASIC_EVENT, BOWLINI_EVENT]
