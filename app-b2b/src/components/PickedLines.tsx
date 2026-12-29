import type { Mission, PlayerKind } from '../domain/types'
import { KIND_NAME } from './kinds'
import { PickedNames } from './PickedNames'
import { isFirstPress } from './press'

/** 볼러마다 한 줄에 구분과 고른 미션 이름 (볼러의 확인 화면, 직원의 접수 화면) [확정 2026-12-29] */
export function PickedLines({
  picks,
  kinds,
  side,
  onFix,
}: {
  picks: readonly (readonly string[])[]
  /** 볼러마다 고른 남자·여자·프로. 묻지 않은 팀은 undefined */
  kinds: readonly (PlayerKind | undefined)[]
  side: readonly Mission[]
  /** 있으면 오른쪽에 '미션 고치기'. 번호를 받은 뒤에는 고칠 수 없다 */
  onFix?: (player: number) => void
}) {
  return (
    <ul className="card picked-lines" aria-label="고른 미션">
      {picks.map((ids, i) => {
        const name = picks.length === 1 ? '고른 미션' : `볼러 ${i + 1}`
        // 혼자면 달성 점수 칸에 적혀 있다
        const kind = picks.length > 1 ? kinds[i] : undefined
        return (
          <li key={i}>
            <h2>
              {name}
              {kind && <span className="picked-kind"> {KIND_NAME[kind]}</span>}
            </h2>
            <p>
              <PickedNames ids={ids} side={side} />
            </p>
            {onFix && (
              <button
                type="button"
                className="button button--line"
                aria-label={picks.length === 1 ? '고른 미션 고치기' : `${name} 미션 고치기`}
                onClick={(e) => isFirstPress(e) && onFix(i)}
              >
                미션 고치기
              </button>
            )}
          </li>
        )
      })}
    </ul>
  )
}
