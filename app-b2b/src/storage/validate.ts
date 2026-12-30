// 저장값이 망가지지 않았는지 검사한다. 하나라도 어긋나면 고치지 않고 '망가짐'으로 본다.
import { isRoundOver } from '../domain/capsule'
import { BAD_PRO, MISSION_LEVELS } from '../domain/setup'
import type {
  AppState,
  CapsuleBox,
  ClosedTeam,
  Closing,
  DrawRecord,
  EarlyHidden,
  Entry,
  EventSetup,
  Mission,
  Player,
  Prize,
  ScoreRules,
} from '../domain/types'

type Rec = Record<string, unknown>

export const isRec = (v: unknown): v is Rec => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string'
const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0
const isOneOf = (v: unknown, values: readonly unknown[]) => values.includes(v)
const isListOf = <T>(v: unknown, check: (x: unknown) => x is T): v is T[] => Array.isArray(v) && v.every(check)
const isUnique = (values: readonly unknown[]) => new Set(values).size === values.length

// 입력하다 만 구성도 저장하므로 이름이 비었거나 수량이 0인 것은 허용한다. 시작할 수 있는지는 따로 검사한다
const isPrize = (v: unknown): v is Prize =>
  isRec(v) && isText(v.id) && isText(v.name) && isOneOf(v.grade, [1, 2, 3, 4]) && isCount(v.quantity)

const isPrizeList = (v: unknown): v is Prize[] => isListOf(v, isPrize) && isUnique(v.map((p) => p.id))

const isMission = (v: unknown): v is Mission =>
  isRec(v) &&
  isText(v.id) &&
  isText(v.name) &&
  isText(v.meaning) &&
  isOneOf(v.level, MISSION_LEVELS) &&
  isOneOf(v.kind, ['personal', 'solo', 'team'])

const isScoreRules = (v: unknown): v is ScoreRules =>
  isRec(v) &&
  isCount(v.rise) &&
  isCount(v.womanHandicap) &&
  isCount(v.games) &&
  [v.proMan, v.proWoman].every((n) => isCount(n) || n === BAD_PRO)

const isSetup = (v: unknown): v is EventSetup =>
  isRec(v) &&
  isText(v.name) &&
  isCount(v.lanes) &&
  isText(v.scoreGuide) &&
  isCount(v.basePerPerson) &&
  isCount(v.baseDraws) &&
  isCount(v.maxPicks) &&
  isListOf(v.missions, isMission) &&
  isUnique(v.missions.map((m) => m.id)) &&
  isScoreRules(v.scoreRules) &&
  isText(v.notice)

function isBox(v: unknown): v is CapsuleBox {
  if (!isRec(v) || !isCount(v.round) || v.round < 1 || !isPrizeList(v.prizes) || !isRec(v.remaining)) return false
  const { prizes, remaining } = v
  return (
    Object.keys(remaining).length === prizes.length &&
    prizes.every((p) => {
      const left = remaining[p.id]
      return isCount(left) && left <= p.quantity
    })
  )
}

/** 캡슐통은 준비 중에만 없고, 1등이 모두 나온 통은 '새 회차 대기'일 때만 있다 */
const isBoxForStatus = (box: unknown, status: unknown): box is CapsuleBox | null =>
  box === null
    ? status === 'preparing'
    : isBox(box) && status !== 'preparing' && isRoundOver(box) === (status === 'awaiting-round')

const isPlayer = (v: unknown): v is Player =>
  isRec(v) &&
  isListOf(v.picks, isText) &&
  isListOf(v.succeeded, isText) &&
  isUnique(v.picks) &&
  // 고른 사이드 미션은 한 번만 성공한다. 혼자 하는 히든 미션은 고르지 않아도 성공할 때마다 들어 있다 [확정 2026-12-21]
  isUnique(v.succeeded.filter((id) => (v.picks as string[]).includes(id))) &&
  isOneOf(v.kind, [undefined, 'man', 'woman', 'pro-man', 'pro-woman'])

/** 볼링 중에 확인받은 히든 미션. 볼러 수만큼 있어야 한다 */
const isEarly = (v: unknown, people: number): v is EarlyHidden =>
  isRec(v) &&
  isListOf(v.solo, (ids): ids is string[] => isListOf(ids, isText)) &&
  v.solo.length === people &&
  isListOf(v.team, isText)

const isEntry = (v: unknown): v is Entry =>
  isRec(v) &&
  isCount(v.no) &&
  v.no >= 1 &&
  // 접수하기 전의 팀과 2026-12-30 전에 접수한 팀에는 없다
  (v.lane === undefined || (isCount(v.lane) && v.lane >= 1)) &&
  (v.replacedBy === undefined || isCount(v.replacedBy)) &&
  isOneOf(v.status, ['waiting', 'bowling', 'ready', 'drawing', 'done', 'cancelled']) &&
  isListOf(v.players, isPlayer) &&
  v.players.length >= 1 &&
  isOneOf(v.passed, [true, false, null]) &&
  // 팀 미션은 성공할 때마다 주므로 같은 id 가 여러 번 들어 있을 수 있다 [확정 2026-12-17]
  isListOf(v.teamSucceeded, isText) &&
  // 2026-12-30 전에 저장한 기록에는 없다
  (v.early === undefined || isEarly(v.early, v.players.length)) &&
  isCount(v.awarded) &&
  isCount(v.drawn) &&
  isCount(v.voided) &&
  v.drawn + v.voided <= v.awarded &&
  isOneOf(v.swept, [undefined, true]) &&
  isText(v.createdAt) &&
  (v.raised === undefined || isCount(v.raised)) &&
  (v.pastSetup === undefined || isCount(v.pastSetup))

const isDraw = (v: unknown): v is DrawRecord =>
  isRec(v) &&
  isText(v.id) &&
  isCount(v.entryNo) &&
  isText(v.prizeId) &&
  isText(v.prizeName) &&
  isOneOf(v.grade, [1, 2, 3, 4]) &&
  isCount(v.round) &&
  isText(v.drawnAt) &&
  (v.givenAt === null || isText(v.givenAt))

const isTime = (v: unknown): v is string => isText(v) && !Number.isNaN(Date.parse(v))

const isClosedTeam = (v: unknown): v is ClosedTeam =>
  isRec(v) &&
  isCount(v.no) &&
  isOneOf(v.from, ['waiting', 'bowling', 'ready']) &&
  isCount(v.tickets) &&
  isOneOf(v.fixed, [undefined, true])

const isClosing = (v: unknown): v is Closing =>
  isRec(v) &&
  isTime(v.at) &&
  isOneOf(v.auto, [undefined, true]) &&
  isOneOf(v.wasOpen, [undefined, true]) &&
  isListOf(v.teams, isClosedTeam)

/** 팀마다 신청할 때의 이벤트 내용이 남아 있는지 */
const hasPastSetups = (entries: readonly Entry[], count: number) =>
  entries.every((e) => e.pastSetup === undefined || e.pastSetup < count)

/** 바로 앞 회차의 통은 1등이 모두 나온 통이고, 회차가 이어진다 */
const isLastBox = (last: unknown, box: CapsuleBox | null): last is CapsuleBox | undefined =>
  last === undefined || (isBox(last) && isRoundOver(last) && box?.round === last.round + 1)

export function isAppState(v: unknown): v is AppState {
  return (
    isRec(v) &&
    v.version === 1 &&
    isOneOf(v.status, ['preparing', 'open', 'paused', 'awaiting-round']) &&
    isSetup(v.setup) &&
    isPrizeList(v.prizes) &&
    isBoxForStatus(v.box, v.status) &&
    isListOf(v.entries, isEntry) &&
    isUnique(v.entries.map((e) => e.no)) &&
    isListOf(v.draws, isDraw) &&
    isUnique(v.draws.map((d) => d.id)) &&
    // Task 10 전에 저장한 기록에는 없다
    (v.resultNo === undefined || v.resultNo === null || v.entries.some((e) => e.no === v.resultNo)) &&
    // Task 13 전에 저장한 기록에는 없다
    isLastBox(v.lastBox, v.box) &&
    (v.pastSetups === undefined || isListOf(v.pastSetups, isSetup)) &&
    // Task 17 전에 저장한 기록에는 없다. 지운 기록 안에 또 지운 기록이 들어 있지는 않다
    (v.cleared === undefined || (isRec(v.cleared) && v.cleared.cleared === undefined && isAppState(v.cleared))) &&
    (v.noRules === undefined || v.noRules === true) &&
    // 2026-12-30 전에 저장한 기록에는 없다
    (v.joinClosedAt === undefined || isTime(v.joinClosedAt)) &&
    (v.closing === undefined || isClosing(v.closing)) &&
    (v.sweptAt === undefined || isTime(v.sweptAt)) &&
    hasPastSetups(v.entries, v.pastSetups?.length ?? 0)
  )
}
