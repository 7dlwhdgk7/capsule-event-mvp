import { useState } from 'react'
import { DRAWS_PER_MISSION } from '../domain/setup'
import type { Mission } from '../domain/types'
import { MissionInfoButton, MissionInfoSheet } from './MissionInfo'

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
          // 고르지 않아도 인정 [확정 2026-12-21], 성공할 때마다 [확정 2026-12-17], 1장씩 [확정 2026-12-24]
          rule={`고르지 않아도 성공할 때마다 ${DRAWS_PER_MISSION}장씩 줘요.`}
          missions={solo}
          ticket="뽑기권"
        />
      )}
      {team.length > 0 && (
        <MissionGroup
          id="mission-team"
          title="히든 미션 · 팀"
          rule={`고르지 않아도 2명 이상인 팀이 함께 성공할 때마다 팀에 ${DRAWS_PER_MISSION}장을 줘요.`}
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
  /** 상자 아래 줄의 장수 앞말. 한 사람이 받으면 '뽑기권', 팀이 받으면 '팀에 뽑기권' */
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
            <p className="counter-mission-foot">
              <span>{m.level}</span>
              <strong>
                {ticket} {DRAWS_PER_MISSION}장
              </strong>
            </p>
          </li>
        ))}
      </ul>
      {info && <MissionInfoSheet mission={info} ticket={ticket} onClose={() => setInfo(null)} />}
    </div>
  )
}
