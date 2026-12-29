import { Fragment } from 'react'
import { setupOf } from '../domain/entry'
import type { Entry } from '../domain/types'
import { useAppState } from '../storage/appStateContext'
import { PickedNames } from './PickedNames'
import { TeamScore } from './TeamTarget'

/** 이 번호의 달성 점수와 볼러마다 고른 미션 이름 (받은 번호, 성공 인증에서 자기 번호 확인) [확정 2026-12-29] */
export function EntrySummary({ entry }: { entry: Entry }) {
  const { state } = useAppState()
  const setup = setupOf(state, entry)
  const { players, raised = 0 } = entry
  const side = setup.missions.filter((m) => m.kind === 'personal' && m.name.trim())
  return (
    <section className="card join-summary" aria-label={side.length > 0 ? '달성 점수와 고른 미션' : '달성 점수'}>
      <dl className="rule-list">
        <dt>달성 점수</dt>
        <dd>
          <TeamScore setup={setup} kinds={players.map((p) => p.kind)} raised={raised} />
        </dd>
      </dl>
      {side.length > 0 && (
        <dl className="rule-list">
          {players.map(({ picks }, i) => (
            <Fragment key={i}>
              <dt>{players.length === 1 ? '고른 미션' : `볼러 ${i + 1}`}</dt>
              <dd>
                <PickedNames ids={picks} side={side} />
              </dd>
            </Fragment>
          ))}
        </dl>
      )}
    </section>
  )
}
