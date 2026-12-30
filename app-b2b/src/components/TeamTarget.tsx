import { Fragment } from 'react'
import { scoreOf, teamTarget } from '../domain/score'
import type { EventSetup, PlayerKind } from '../domain/types'
import { KIND_NAME, KINDS } from './kinds'
import { handicapNote } from './targetNotes'

const count = (n: number) => n.toLocaleString('ko-KR')

type Team = {
  setup: EventSetup
  /** 볼러마다 고른 구분. 구분을 묻지 않은 팀은 undefined 가 인원만큼 */
  kinds: readonly (PlayerKind | undefined)[]
  raised: number
}

/** 이 팀이 넘어야 하는 점수 한 줄: "2게임 합계 670점 이상" */
export function TeamScore({ setup, kinds, raised }: Team) {
  const guide = setup.scoreGuide.trim()
  return (
    <>
      {guide && `${guide} `}
      <strong>{count(teamTarget(setup, kinds, raised))}점 이상</strong>
    </>
  )
}

/** 구분마다 "남자 350점"과 사람 수 */
const partsOf = ({ setup, kinds, raised }: Team) =>
  KINDS.map((kind) => ({ kind, people: kinds.filter((k) => (k ?? 'man') === kind).length }))
    .filter(({ people }) => people > 0)
    .map(({ kind, people }) => ({
      score: `${kinds.includes(undefined) ? '1인당' : KIND_NAME[kind]} ${count(scoreOf(setup, kind, raised))}점`,
      people,
    }))

/** "남자 350점 × 1명 + 여자 320점 × 1명". 한 사람 몫은 줄 중간에서 끊지 않는다 */
const Parts = ({ parts }: { parts: readonly string[] }) =>
  parts.map((part, i) => (
    <Fragment key={part}>
      {i > 0 && ' '}
      <span className="target-part">{i > 0 ? `+ ${part}` : part}</span>
    </Fragment>
  ))

/** 그 점수가 어떻게 나왔는지. 혼자면 누구의 점수인지 */
export function TeamSum(team: Team) {
  const { setup, kinds } = team
  const alone = kinds.length === 1 ? kinds[0] : undefined
  const handicap = handicapNote(setup, kinds)
  return (
    <>
      {kinds.length > 1 && (
        <span className="rule-sub">
          팀 합계예요. <Parts parts={partsOf(team).map(({ score, people }) => `${score} × ${people}명`)} />
        </span>
      )}
      {alone && <span className="rule-sub">{KIND_NAME[alone]} 점수예요.</span>}
      {handicap && <span className="rule-sub">{handicap}</span>}
    </>
  )
}

/** 점수와 셈을 함께 (미션 고르기의 확인 화면). 신청한 뒤에는 점수만 적는다 */
export const TeamTarget = (team: Team) => (
  <>
    <TeamScore {...team} />
    <TeamSum {...team} />
  </>
)

/**
 * 직원이 포스기와 견줄 점수: 점수는 크게, 셈은 한 줄 (접수, 성공 확인) [확정 2026-12-29].
 * 핸디와 쿠폰 같은 설명은 i 버튼 창에 있다 (targetNotes)
 */
export function StaffTarget(team: Team) {
  const { setup, kinds, raised } = team
  const guide = setup.scoreGuide.trim()
  const alone = kinds.length === 1 ? kinds[0] : undefined
  return (
    <>
      <strong className="target-score">{count(teamTarget(setup, kinds, raised))}점 이상</strong>{' '}
      {/* 한 사람의 점수와 견주지 않게 팀이라고 적는다. 사장님이 적은 글에 이미 있으면 두 번 적지 않는다 */}
      <span className="rule-sub">{kinds.length > 1 && !guide.includes('팀') ? `팀 ${guide || '합계'}` : guide}</span>{' '}
      {kinds.length > 1 && (
        <span className="rule-sub">
          <Parts parts={partsOf(team).map(({ score, people }) => (people > 1 ? `${score} × ${people}명` : score))} />
        </span>
      )}
      {alone && <span className="rule-sub">{KIND_NAME[alone]} 점수</span>}
    </>
  )
}
