import { DRAWS_PER_MISSION } from '../domain/setup'
import type { Mission, PlayerKind } from '../domain/types'
import { KIND_NAME } from './kinds'
import { meaningOf } from './missionText'

/** 볼러마다 고른 구분과 미션을 뜻까지 (직원의 접수 화면). 볼러 화면은 이름만 적는다 (PickedNames) */
export function PickedCards({
  picks,
  kinds,
  side,
}: {
  picks: readonly (readonly string[])[]
  /** 볼러마다 고른 남자·여자·프로. 묻지 않은 팀은 undefined */
  kinds: readonly (PlayerKind | undefined)[]
  side: readonly Mission[]
}) {
  return (
    <ul className="picked-list" aria-label="고른 미션">
      {picks.map((ids, i) => {
        const name = picks.length === 1 ? '고른 미션' : `볼러 ${i + 1}`
        const chosen = side.filter((m) => ids.includes(m.id))
        // 혼자면 달성 점수 칸에 적혀 있다
        const kind = picks.length > 1 ? kinds[i] : undefined
        return (
          <li key={i} className="card picked-card">
            <div className="picked-head">
              <h2 className="section-title">
                {name}
                {kind && <span className="picked-kind"> {KIND_NAME[kind]}</span>}
              </h2>
            </div>
            {chosen.length === 0 ? (
              <p className="picked-none">고른 미션 없음</p>
            ) : (
              <ul className="picked-missions">
                {chosen.map((m) => (
                  <li key={m.id}>
                    <span>
                      {m.name.trim()}
                      {meaningOf(m) && <span className="picked-meaning">{meaningOf(m)}</span>}
                    </span>{' '}
                    <strong>뽑기권 {DRAWS_PER_MISSION}장</strong>
                  </li>
                ))}
              </ul>
            )}
          </li>
        )
      })}
    </ul>
  )
}
