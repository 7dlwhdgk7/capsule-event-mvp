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
  /** 난이도 [확정 2026-12-24]. 성공하면 받는 뽑기권은 난이도와 상관없이 1장이다 (domain/setup.ts DRAWS_PER_MISSION) */
  level: '쉬움' | '보통' | '어려움'
  /**
   * personal: 시트의 '사이드 미션'. 볼러가 각자 먼저 고르고, 같은 미션은 한 번만 인정 [확정 2026-12-16]
   * solo: 시트의 '히든 미션' 중 혼자 하는 것. 고르지 않아도 성공한 사람에게 준다 [확정 2026-12-21]
   * team: 시트의 '히든 미션'(팀). 고르지 않고 팀 전체가 성공했는지 직원이 판단한다 [확정 2026-12-16]
   * 히든 미션(solo, team)은 성공할 때마다 준다 [확정 2026-12-17]
   */
  kind: 'personal' | 'solo' | 'team'
}

/** 볼러 구분. 달성 점수를 정할 때만 쓴다 [확정 2026-12-24] */
export type PlayerKind = 'man' | 'woman' | 'pro-man' | 'pro-woman'

/** 시트의 점수 규칙 [확정 2026-12-24]. 쓰지 않는 규칙은 0 */
export type ScoreRules = {
  /** 1등 상품이 하나 나올 때마다 오르는 1인당 점수. 월요일마다 점수만 시작 점수로 돌아간다 */
  rise: number
  /** 여자 볼러의 게임당 핸디 */
  womanHandicap: number
  /** 핸디를 몇 게임에 주는지 */
  games: number
  /** 프로 남자, 프로 여자의 1인당 달성 점수. 고정이라 오르지 않는다. 숫자가 아닌 글자를 적었으면 BAD_PRO */
  proMan: number
  proWoman: number
}

/** 사장님이 정하는 이벤트 내용 */
export type EventSetup = {
  name: string
  /** 달성 점수 안내 글 */
  scoreGuide: string
  /** 1인당 시작 점수. 여기에 1등이 나올 때마다 오른 점수를 더한 것이 달성 점수이고, 팀은 합계로 본다 [확정 2026-12-16, 2026-12-24] */
  basePerPerson: number
  /** 달성 점수를 통과하면 1인당 받는 기본 뽑기권 수 */
  baseDraws: number
  /** 한 사람이 고를 수 있는 미션 수. 기본 3, 운영자가 바꿈 [확정 2026-12-16] */
  maxPicks: number
  missions: Mission[]
  scoreRules: ScoreRules
  /** 참가비, 이용 제한처럼 앱이 계산하지 않는 규칙. 한 줄에 하나씩 볼러에게 보인다 [확정 2026-12-24] */
  notice: string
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
  /** 번호를 받을 때 고른 구분. 점수가 모두 같은 이벤트에서는 묻지 않아 없다 */
  kind?: PlayerKind
}

/** 볼링 중에 확인받은 히든 미션 id. 여러 번 성공하면 같은 id 가 그 횟수만큼 들어 있다 */
export type EarlyHidden = {
  /** 볼러마다 혼자 하는 히든 미션 */
  solo: string[][]
  team: string[]
}

/** 접수 1건 = 함께 온 팀 1개 = 번호 1개 [확정 2026-12-16] */
export type Entry = {
  no: number
  status: EntryStatus
  players: Player[]
  /** 팀 합계가 달성 점수를 통과했는지. 아직 확인 전이면 null */
  passed: boolean | null
  /** 팀이 성공한 팀 미션 id. 여러 번 성공하면 같은 id 가 그 횟수만큼 들어 있다 [확정 2026-12-17] */
  teamSucceeded: string[]
  /**
   * 볼링 중에 바로 확인받은 히든 미션 [확정 2026-12-29]. 달성 점수를 통과해야 뽑기권이 되므로 성공 기록과 따로 둔다.
   * 성공 확인을 처음 열거나, 잘못 눌러 볼링 중으로 되돌렸을 때 이것부터 보인다. 확인받은 것이 없으면 없다
   */
  early?: EarlyHidden
  /** 받은 장수 / 뽑은 장수 / 취소한 장수 */
  awarded: number
  drawn: number
  voided: number
  createdAt: string
  /** 번호를 받을 때까지 오른 1인당 점수. 받은 뒤에 1등이 나와도 이 번호의 점수는 오르지 않는다 [확정 2026-12-24]. 없으면 0 */
  raised?: number
  /**
   * 번호를 받은 뒤에 이벤트 내용(미션, 달성 점수)이 바뀌었으면, 받을 때의 내용이 pastSetups 의 몇 번째인지.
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
  /** 점수 규칙이 생기기 전(2026-12-24)에 연 이벤트라 규칙을 비워 둔 것. 다시 준비 중으로 돌아가면 시트 규칙으로 채우고 지운다 */
  noRules?: true
}
