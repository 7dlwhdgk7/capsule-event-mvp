import type { Mission } from '../domain/types'
import { meaningOf } from './missionText'
import { isFirstPress } from './press'

/** 볼러마다 고른 미션 (미션 고르기의 확인·번호 화면, 직원의 접수 화면). onFix 가 있으면 '고치기'를 둔다 */
export function PickedCards({
  picks,
  side,
  onFix,
}: {
  picks: readonly (readonly string[])[]
  side: readonly Mission[]
  onFix?: (player: number) => void
}) {
  return (
    <ul className="picked-list" aria-label="고른 미션">
      {picks.map((ids, i) => {
        const name = picks.length === 1 ? '고른 미션' : `볼러 ${i + 1}`
        const chosen = side.filter((m) => ids.includes(m.id))
        return (
          <li key={i} className="card picked-card">
            <div className="picked-head">
              <h2 className="section-title">{name}</h2>
              {onFix && (
                <button
                  type="button"
                  className="button button--line"
                  aria-label={picks.length === 1 ? '고른 미션 고치기' : `${name} 미션 고치기`}
                  onClick={(e) => isFirstPress(e) && onFix(i)}
                >
                  고치기
                </button>
              )}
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
                    <strong>뽑기권 {m.draws}장</strong>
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
