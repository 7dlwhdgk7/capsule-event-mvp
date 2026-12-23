// 앱에서 쓰는 데이터 형태 (Task 2). 볼러의 이름과 연락처는 어디에도 저장하지 않는다.

/** 상품 등급: 1등이 가장 좋은 상품 */
export type Grade = 1 | 2 | 3 | 4

/** 캡슐통에 들어가는 상품. 사진 없이 글자만 */
export type Prize = {
  id: string
  name: string
  grade: Grade
  /** 한 회차 캡슐통에 들어가는 개수 */
  quantity: number
}

/** 상품 id → 남은 개수 */
export type Remaining = Record<string, number>

/** 지금 운영 중인 캡슐통 */
export type CapsuleBox = {
  round: number
  /** 이번 회차를 채운 구성. 회차가 시작되면 바뀌지 않는다 */
  prizes: Prize[]
  remaining: Remaining
}

export type Mission = {
  id: string
  name: string
  /** 미션의 뜻 */
  meaning: string
  /** 운: 실력보다 운으로 되는 미션 (점수가 높은 사람만 유리하지 않게) */
  level: '초보' | '중급' | '고급' | '운'
  /** 성공하면 받는 뽑기권 수 (1~2장) */
  draws: number
  /**
   * personal: 시트의 '사이드 미션'. 볼러가 각자 먼저 고르고, 같은 미션은 한 번만 인정 [확정 2026-12-16]
   * solo: 시트의 '히든 미션' 중 혼자 하는 것. 고르지 않아도 성공한 사람에게 준다 [확정 2026-12-21]
   * team: 시트의 '히든 미션'(팀). 고르지 않고 팀 전체가 성공했는지 직원이 판단한다 [확정 2026-12-16]
   * 히든 미션(solo, team)은 성공할 때마다 주고, 뽑기권 2장짜리는 한 번만 [확정 2026-12-17]
   */
  kind: 'personal' | 'solo' | 'team'
}

/** 사장님이 정하는 이벤트 내용 */
export type EventSetup = {
  name: string
  /** 기준 점수 안내 글 */
  scoreGuide: string
  /** 1인당 기준 점수. 팀 합계가 이 점수 × 인원 이상이면 통과 [확정 2026-12-16] */
  basePerPerson: number
  /** 기준 점수를 통과하면 1인당 받는 기본 뽑기권 수 */
  baseDraws: number
  /** 한 사람이 고를 수 있는 미션 수. 기본 3, 운영자가 바꿈 [확정 2026-12-16] */
  maxPicks: number
  missions: Mission[]
}

/** 준비 중 → 진행 중 ↔ 멈춤, 1등이 모두 나오면 새 회차 대기 */
export type EventStatus = 'preparing' | 'open' | 'paused' | 'awaiting-round'

/** 접수 대기 → 볼링 중 → 뽑기 대기 → 뽑는 중 → 완료 (접수 대기와 볼링 중에는 취소 가능 [확정 2026-12-21]) */
export type EntryStatus = 'waiting' | 'bowling' | 'ready' | 'drawing' | 'done' | 'cancelled'

/** 팀 안의 한 사람. 이름 대신 순서(볼러 1, 볼러 2)로 구분한다 */
export type Player = {
  /** 먼저 고른 사이드 미션 id */
  picks: string[]
  /**
   * 성공한 미션 id. 사이드 미션은 고른 것 중에서 한 번씩만.
   * 혼자 하는 히든 미션은 고르지 않아도 들어가고, 여러 번 성공하면 같은 id 가 그 횟수만큼 들어 있다 [확정 2026-12-21]
   */
  succeeded: string[]
}

/** 접수 1건 = 함께 온 팀 1개 = 번호 1개 [확정 2026-12-16] */
export type Entry = {
  no: number
  status: EntryStatus
  players: Player[]
  /** 팀 합계가 기준 점수를 통과했는지. 아직 확인 전이면 null */
  passed: boolean | null
  /** 팀이 성공한 팀 미션 id. 여러 번 성공하면 같은 id 가 그 횟수만큼 들어 있다 [확정 2026-12-17] */
  teamSucceeded: string[]
  /** 받은 장수 / 뽑은 장수 / 취소한 장수 */
  awarded: number
  drawn: number
  voided: number
  createdAt: string
  /**
   * 번호를 받은 뒤에 이벤트 내용(미션, 기준 점수)이 바뀌었으면, 받을 때의 내용이 pastSetups 의 몇 번째인지.
   * 없으면 지금 내용(setup) 그대로다. 성공 확인은 늘 받을 때의 내용으로 한다 [확정 2026-12-22]
   */
  pastSetup?: number
}

/** 뽑기 1번의 기록 */
export type DrawRecord = {
  id: string
  entryNo: number
  prizeId: string
  /** 상품 구성이 바뀌어도 기록이 남도록 당시 이름과 등급을 함께 저장 */
  prizeName: string
  grade: Grade
  round: number
  drawnAt: string
  /** 상품을 준 시각. 아직이면 null */
  givenAt: string | null
}

/** 기기에 저장하는 앱 전체 상태 */
export type AppState = {
  /** 저장 형태 버전. 형태가 바뀌면 올린다 */
  version: 1
  status: EventStatus
  setup: EventSetup
  /** 사장님이 입력 중인 구성. 회차를 열 때 box 로 복사한다 */
  prizes: Prize[]
  /** 이벤트를 열기 전에는 null */
  box: CapsuleBox | null
  entries: Entry[]
  draws: DrawRecord[]
  /**
   * 뽑기를 마치고 결과를 보여 주고 있는 번호. '처음으로'를 누르면 null [확정 2026-12-21].
   * Task 10 전에 저장한 기록에는 없다
   */
  resultNo?: number | null
  /** 먼저 받은 번호를 확인할 때 쓰는 바뀌기 전 이벤트 내용. 바뀐 적이 없으면 없다 */
  pastSetups?: EventSetup[]
  /** 바로 앞 회차의 끝난 캡슐통. 새 회차의 열기를 취소하면 이 통으로 돌아간다. 제1회차에는 없다 */
  lastBox?: CapsuleBox
  /** '연습 기록 지우기'를 누르기 바로 전의 상태. 이벤트를 새로 열기 전까지 되돌릴 수 있다 [확정 2026-12-22]. 지운 것이 없으면 없다 */
  cleared?: Omit<AppState, 'cleared'>
}
