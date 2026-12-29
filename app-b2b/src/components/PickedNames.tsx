import { Fragment } from 'react'
import type { Mission } from '../domain/types'

/** 고른 미션을 이름만 이어서 적는다 (미션 고르기의 확인·번호 화면) [확정 2026-12-29]. 이름 가운데서는 줄을 바꾸지 않는다 */
export function PickedNames({ ids, side }: { ids: readonly string[]; side: readonly Mission[] }) {
  const chosen = side.filter((m) => ids.includes(m.id))
  if (chosen.length === 0) return <span className="picked-none">고른 미션 없음</span>
  return (
    <>
      {chosen.map((m, i) => (
        <Fragment key={m.id}>
          {i > 0 && ' '}
          <span className="picked-name">
            {m.name.trim()}
            {i < chosen.length - 1 && (
              <>
                {' '}
                <span className="picked-dot">·</span>
              </>
            )}
          </span>
        </Fragment>
      ))}
    </>
  )
}
