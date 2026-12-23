import type { Mission } from '../domain/types'
import { meaningOf } from './missionText'

/**
 * 카운터 첫 화면의 미션 (B-05): 사장님이 켠 미션만, 시트처럼 사이드 / 히든 칸으로 나눠
 * 이름·뜻·뽑기권·난이도까지 보여 준다 [확정 2026-12-17]. 볼러가 줄 서서 기다리는 동안 미리 읽고 고르게.
 */
export function MissionList({ missions, maxPicks }: { missions: readonly Mission[]; maxPicks: number }) {
  const side = missions.filter((m) => m.kind === 'personal')
  if (missions.length === 0) return <p>이번 이벤트에는 미션이 없어요.</p>
  return (
    <>
      {side.length > 0 && (
        <MissionGroup
          id="mission-side"
          title="사이드 미션"
          // 켠 미션이 최대 개수보다 적으면 그만큼만 고를 수 있다
          rule={`미리 고른 미션만 인정해요. 1인당 ${Math.min(maxPicks, side.length)}개까지 고르고, 같은 미션은 한 번만 줘요.`}
          missions={side}
          ticket="뽑기권"
        />
      )}
      <HiddenMissions missions={missions} />
      <p className="card-note">모든 미션은 한 게임 안에서 판정해요.</p>
    </>
  )
}

/** 고르지 않아도 되는 히든 미션 안내 (카운터 첫 화면, 미션 고르기): 혼자 하는 것과 팀이 하는 것 */
export function HiddenMissions({ missions }: { missions: readonly Mission[] }) {
  const solo = missions.filter((m) => m.kind === 'solo')
  const team = missions.filter((m) => m.kind === 'team')
  return (
    <>
      {solo.length > 0 && (
        <MissionGroup
          id="mission-solo"
          title="히든 미션 · 개인"
          // 고르지 않아도 인정 [확정 2026-12-21], 성공할 때마다·2장짜리는 한 번 [확정 2026-12-17]
          rule="고르지 않아도 성공하면 줘요. 성공할 때마다 주고, 2장짜리는 한 사람에게 한 번만 줘요."
          missions={solo}
          ticket="뽑기권"
        />
      )}
      {team.length > 0 && (
        <MissionGroup
          id="mission-team"
          title="히든 미션 · 팀"
          rule="고르지 않아도 2명 이상인 팀이 함께 성공하면 줘요. 성공할 때마다 주고, 2장짜리는 한 번만 줘요."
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
            {meaningOf(m) && <p className="counter-mission-meaning">{meaningOf(m)}</p>}
            <p className="counter-mission-foot">
              <span>{m.level}</span>
              <strong>
                {ticket} {m.draws}장
              </strong>
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}
