import { Fragment } from 'react'
import type { Mission } from '../domain/types'

/** 고른 미션을 이름만 이어서 적는다 (미션 고르기의 확인과 신청한 뒤) [확정 2026-12-29] */
export function PickedNames({ ids, side }: { ids: readonly string[]; side: readonly Mission[] }) {
  const chosen = side.filter((m) => ids.includes(m.id))
  if (chosen.length === 0) return <span className="picked-none">고른 미션 없음</span>
  return <NameLine names={chosen.map((m) => m.name.trim())} />
}

/** 이름들을 가운뎃점으로 이어 적는다. 이름 가운데서는 줄을 바꾸지 않는다 */
export function NameLine({ names }: { names: readonly string[] }) {
  return (
    <>
      {names.map((name, i) => (
        <Fragment key={i}>
          {i > 0 && ' '}
          <span className="picked-name">
            {name}
            {i < names.length - 1 && (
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
