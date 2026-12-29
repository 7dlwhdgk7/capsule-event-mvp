import { useState } from 'react'
import { DRAWS_PER_MISSION } from '../domain/setup'
import type { Mission } from '../domain/types'
import { MissionInfoButton, MissionInfoSheet } from './MissionInfo'

/** 히든 미션은 성공하는 즉시 직원에게 확인받는다 [확정 2026-12-29] */
const TELL_NOW = '성공하면 바로 직원에게 알려 주세요.'

/** 고르지 않아도 되는 히든 미션 안내 (미션 고르기): 혼자 하는 것과 팀이 하는 것 */
export function HiddenMissions({ missions }: { missions: readonly Mission[] }) {
  const solo = missions.filter((m) => m.kind === 'solo')
  const team = missions.filter((m) => m.kind === 'team')
  return (
    <>
      {solo.length > 0 && (
        <MissionGroup
          id="mission-solo"
          title="히든 미션 · 개인"
          // 고르지 않아도 인정하는 것은 [확정 2026-12-21] 바로 위 제목이 말한다. 성공할 때마다 [확정 2026-12-17], 1장씩 [확정 2026-12-24]
          rule={`성공할 때마다 뽑기권 ${DRAWS_PER_MISSION}장을 드려요. ${TELL_NOW}`}
          missions={solo}
          ticket="뽑기권"
        />
      )}
      {team.length > 0 && (
        <MissionGroup
          id="mission-team"
          title="히든 미션 · 팀"
          rule={`2명 이상인 팀이 함께 성공할 때마다 팀에 뽑기권 ${DRAWS_PER_MISSION}장을 드려요. ${TELL_NOW}`}
          missions={team}
          // 팀 미션 뽑기권은 인원만큼 곱하지 않고 팀에 준다 [제안] (domain/entry.ts countAward, PRD_B2B 9장)
          ticket="팀에 뽑기권"
        />
      )}
    </>
  )
}

type GroupProps = {
  id: string
  title: string
  rule: string
  missions: Mission[]
  /** 설명 창의 장수 앞말. 상자에는 장수를 적지 않는다 [확정 2026-12-29]. 한 사람이 받으면 '뽑기권', 팀이 받으면 '팀에 뽑기권' */
  ticket: string
}

function MissionGroup({ id, title, rule, missions, ticket }: GroupProps) {
  const [info, setInfo] = useState<Mission | null>(null)
  return (
    <div role="group" className="counter-mission-group" aria-labelledby={`${id}-title`}>
      <div className="counter-mission-band">
        <h3 id={`${id}-title`}>{title}</h3>
        <p>{rule}</p>
      </div>
      <ul className="counter-mission-grid">
        {missions.map((m) => (
          <li key={m.id} className="counter-mission">
            <p className="counter-mission-name">{m.name.trim() || '이름 없는 미션'}</p>
            <MissionInfoButton mission={m} onOpen={() => setInfo(m)} />
            <p className="counter-mission-foot">{m.level}</p>
          </li>
        ))}
      </ul>
      {info && <MissionInfoSheet mission={info} ticket={ticket} onClose={() => setInfo(null)} />}
    </div>
  )
}
