import { useState } from 'react'
import type { Entry } from '../domain/types'
import { useAppState } from '../storage/appStateContext'
import { needsTime, signedUp, sizeAndTime } from './teamName'
import { useNow } from './useNow'

/**
 * 볼러용 화면에 크게 적는 팀의 이름. 카운터 너머 직원에게도 보여야 한다. 제목(h1) 안에 둔다.
 * 접수하기 전에는 부를 레인 번호가 없으므로, 직원 화면의 접수 대기와 같은 말로 적는다 [제안]
 */
export function BigName({ entry }: { entry: Entry }) {
  const { state } = useAppState()
  const now = useNow()
  if (entry.lane === undefined) return <strong className="join-team">{sizeAndTime(entry, now)}</strong>
  return (
    <>
      <strong>
        <span className="join-no">{entry.lane}</span>번 레인
      </strong>
      {/* 같은 레인을 쓴 다른 팀이 아직 있으면, 직원이 두 팀을 가를 수 있게 */}
      {needsTime(state, entry, now) && <span className="join-when"> {signedUp(entry, now)}</span>}
    </>
  )
}

/**
 * 뽑기 전 안내와 뽑는 화면의 제목에 붙인다: 같은 레인을 쓴 다른 팀이 아직 있으면 언제 신청한 몇 명인지 [제안].
 * 뽑은 캡슐은 되돌릴 수 없어, 직원이 다른 팀을 눌러 시작했으면 뽑기 전에 알아채게 한다.
 * 화면이 나올 때 정한 대로 둔다: 뽑는 사이에 다음 팀이 그 레인에 와도 기계와 버튼이 손가락 밑에서 밀리지 않게
 */
export function WhichTeam({ entry }: { entry: Entry }) {
  const { state } = useAppState()
  const now = useNow()
  const [when] = useState(() => (needsTime(state, entry, now) ? signedUp(entry, now) : null))
  return when && <span className="join-when"> {when}</span>
}
