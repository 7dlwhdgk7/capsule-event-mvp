// 앱에서 쓰는 데이터 형태 (Task 2)
// 체험판은 서버 없이 휴대폰(브라우저)에 저장한다 [확정 2026-12-15].

/**
 * 상품 등급: 1이 가장 좋은 상품. 화면에는 S·A·B·C등급으로 보인다 (이름은 src/data/prizes.ts의 GRADE_NAMES) [확정 2026-12-17].
 * 기기에 저장되는 값은 숫자 그대로라, 이름이 바뀌어도 예전 기록을 그대로 읽는다.
 */
export type Grade = 1 | 2 | 3 | 4

/** 캡슐통에 들어가는 상품 (목록은 src/data/prizes.ts — Task 4). 사진 없이 글자만 [확정 2026-12-15] */
export type Prize = {
  id: string
  name: string
  grade: Grade
  /** 한 회차 캡슐통에 들어가는 개수 */
  quantity: number
  /** 택배로 보내지 않고 현장에서 직원 확인을 받고 주는 상품 [확정 2026-12-22] */
  onsite?: true
}

/** 미션 1개 (보상: 달성한 사람에게 추가 뽑기권 1장) */
export type Mission = {
  id: string
  name: string
}

/** 지금 참여할 수 있는 이벤트 (MVP: 기본 이벤트) */
export type OpenEvent = {
  id: string
  status: 'open'
  name: string
  /** 홈 카드의 한 줄 소개: 누가 참여하는지 · 어떻게 달성하는지 */
  summary: string
  minPlayers: number
  maxPlayers: number
  /** 1인당 기준 점수 — 팀 기준 = 1인당 기준 × 인원 [확정 2026-12-14] */
  basePerPerson: number
  /** 이벤트 게임 수 */
  games: number
  missions: Mission[]
  /** 미션 추가 뽑기권: 게임당 1인 최대 장수 [확정 2026-12-14] */
  missionTicketCapPerGame: number
  /** 참여권 정가(원) — 결제 화면에 줄을 그어 보이고, 체험판은 0원 [확정 2026-12-17]. 실제 결제 없음 */
  ticketPrice: number
  /** 참여 전 안내 */
  notices: string[]
  /** 결제 전 확인: 참여 전 안내 중 결제하기 전에 다시 보여 줄 것 (Task 12) */
  payNotices: string[]
}

/** 오픈 예정 이벤트 (홈에 '오픈 예정' 카드로만 보임) */
export type ComingSoonEvent = {
  id: string
  status: 'coming-soon'
  name: string
  summary: string
}

export type EventInfo = OpenEvent | ComingSoonEvent

/** 한 사람이 게임 1개에서 낸 결과 */
export type GameOutcome = {
  /** 팀 합계가 팀 기준 점수 이상인지 */
  achieved: boolean
  /** 이 사람이 달성한 미션 id */
  missionIds: readonly string[]
}

/** 체험용 달성 상황 보기 1개 (Task 6 목록, Task 14에서 고름). 뽑기권 장수는 적지 않고 규칙으로 계산한다 */
export type Scenario = {
  id: string
  name: string
  /** 어떤 상황인지 */
  description: string
  /** 왜 이 장수인지 한 줄 설명 */
  reason: string
  games: readonly GameOutcome[]
}

/** 상품 id → 남은 개수 */
export type Remaining = Record<string, number>

/** 지금 운영 중인 캡슐통 */
export type CapsuleBox = {
  /** 회차: S등급이 모두 나오면 같은 구성으로 다시 채우고 +1 (F-13) */
  round: number
  remaining: Remaining
}

/** 이벤트 참여 1회 (결제 → 신청 → 인증 → 뽑기권 획득) */
export type Participation = {
  id: string
  eventId: string
  /** 결제(화면만) 완료 시각 — 아직이면 null */
  paidAt: string | null
  /** 참여 신청 시각 — 아직이면 null */
  appliedAt: string | null
  /** 볼링장 이름 (원하는 볼링장 아무 곳) — 신청 전에는 빈 글자 */
  alleyName: string
  /** 참가 인원 1~6 — 신청 전에는 0 */
  headcount: number
  /** 인증(화면만)을 마치고 결과를 받은 시각 — 아직이면 null */
  resultAt: string | null
  /** 고른 달성 상황 (Task 6) — 아직이면 null */
  scenarioId: string | null
  /** 이 참여로 받은 뽑기권 수 */
  ticketsAwarded: number
}

/** 상품을 받는 상태 (체험판: 실제 발송·지급 없음). requested: 배송 신청 완료 / handed: 현장 지급 완료(직원 확인) */
export type ShippingStatus = 'none' | 'requested' | 'handed'

/** 뽑기 1번의 기록 */
export type DrawRecord = {
  id: string
  prizeId: string
  /** 상품 목록이 바뀌어도 기록이 남도록 당시 이름·등급을 함께 저장 */
  prizeName: string
  grade: Grade
  /** 뽑은 캡슐통의 회차 */
  round: number
  drawnAt: string
  shipping: ShippingStatus
}

/** 한 사람의 기록: 닉네임마다 따로 보관한다 [확정 2026-12-22] */
export type PersonRecords = {
  participations: Participation[]
  /** 보유 뽑기권 수 */
  tickets: number
  draws: DrawRecord[]
}

/** 휴대폰에 저장하는 앱 전체 상태. 참여·뽑기권·뽑기 기록은 지금 닉네임의 것이고, 캡슐통은 한 휴대폰에서 함께 쓴다 */
export type AppState = PersonRecords & {
  /** 저장 형태 버전 — 형태가 바뀌면 올리고, 다른 버전은 처음 상태로 */
  version: 1
  /** 로그인(화면만) 닉네임 — 로그인 안 했으면 null */
  nickname: string | null
  /** 마지막으로 로그아웃한 닉네임: 로그아웃한 동안 위 기록이 누구 것인지. 로그아웃한 적이 없으면 null */
  leftBy: string | null
  /** 이 휴대폰을 쓴 다른 닉네임의 기록. 그 닉네임으로 로그인하면 꺼내 쓴다 */
  others: (PersonRecords & { nickname: string })[]
  box: CapsuleBox
  /** 캡슐통을 채울 때 쓴 상품별 개수 — 상품 목록이 바뀌었는지 비교한다 */
  filledWith: Remaining
}
