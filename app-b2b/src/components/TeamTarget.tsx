import { Fragment } from 'react'
import { handicapOf, scoreOf, teamTarget } from '../domain/score'
import type { EventSetup, PlayerKind } from '../domain/types'
import { KIND_NAME, KINDS } from './kinds'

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

/** 그 점수가 어떻게 나왔는지. 혼자면 누구의 점수인지 */
export function TeamSum({ setup, kinds, raised }: Team) {
  const parts = KINDS.map((kind) => ({ kind, people: kinds.filter((k) => (k ?? 'man') === kind).length }))
    .filter(({ people }) => people > 0)
    .map(({ kind, people }) => {
      const who = kinds.includes(undefined) ? '1인당' : KIND_NAME[kind]
      return `${who} ${count(scoreOf(setup, kind, raised))}점 × ${people}명`
    })
  const alone = kinds.length === 1 ? kinds[0] : undefined
  const handicap = kinds.includes('woman') ? handicapOf(setup.scoreRules) : 0
  return (
    <>
      {kinds.length > 1 && (
        <span className="rule-sub">
          팀 합계예요.{' '}
          {parts.map((part, i) => (
            <Fragment key={part}>
              {i > 0 && ' '}
              <span className="target-part">{i > 0 ? `+ ${part}` : part}</span>
            </Fragment>
          ))}
        </span>
      )}
      {alone && <span className="rule-sub">{KIND_NAME[alone]} 점수예요.</span>}
      {handicap > 0 && <span className="rule-sub">여자 볼러는 핸디 {count(handicap)}점을 이미 뺀 점수예요.</span>}
    </>
  )
}

/** 점수와 셈을 함께 (미션 고르기의 확인 화면, 직원의 접수·성공 확인). 번호 화면은 점수만 적는다 */
export function TeamTarget({
  fixed = false,
  ...team
}: Team & {
  /** 이미 번호를 받아 점수가 굳었는지. 대기 화면의 지금 점수와 달라 보일 수 있어 까닭을 적는다 */
  fixed?: boolean
}) {
  return (
    <>
      <TeamScore {...team} />
      <TeamSum {...team} />
      {fixed && team.setup.scoreRules.rise > 0 && (
        <span className="rule-sub">번호를 받을 때 정해진 점수예요. 그 뒤에 1등이 나와도 바뀌지 않아요.</span>
      )}
    </>
  )
}
