import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { ROUTES, checkPath } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { useShownStatus } from '../storage/useShownStatus'
import { isNewTeam } from './newTeam'
import { signedUp } from './teamName'
import { useClaim } from './useClaim'
import { useNow } from './useNow'
import { useTeamName } from './useTeamName'

// 카운터에서 바로 알아야 할 일 (B-06). 운영자용 화면이 어디에 있든 화면 위 '직원 화면' 버튼에 붙여 알린다.

/** 멈춤 [확정 2026-12-29], 1등이 모두 나와 새 회차를 기다리는 것 [제안], 볼러용 화면에서 인증을 기다리는 레인 [제안], 접수 대기 팀 수 [확정 2026-12-29]. 방금 신청한 팀이 있으면 팀 수를 더 밝게 [제안] */
export function WaitingCount() {
  const { entries } = useAppState().state
  const status = useShownStatus()
  const claim = useClaim()
  const { pathname, search } = useLocation()
  const now = useNow()
  const teams = entries.filter((e) => e.status === 'waiting').length
  const fresh = entries.some((e) => isNewTeam(e, now))
  // 이미 그 팀을 확인하는 중이면 적지 않는다
  const claimed = claim && pathname + search !== checkPath(claim.no) ? claim : null
  return (
    <>
      {status === 'paused' && (
        <>
          {' '}
          <span className="work-count work-count--new">멈춤</span>
        </>
      )}
      {/* 새 회차를 여는 화면에서는 이미 알고 있다 */}
      {status === 'awaiting-round' && pathname !== ROUTES.round.path && (
        <>
          {' '}
          <span className="work-count work-count--new work-count--round">새 회차 대기</span>
        </>
      )}
      {claimed !== null && (
        <>
          {' '}
          <span className="work-count work-count--new work-count--claim">
            인증 대기{claimed.lane !== undefined && ` ${claimed.lane}번 레인`}
          </span>
        </>
      )}
      {teams > 0 && (
        <>
          {' '}
          <span className={`work-count work-count--teams${fresh ? ' work-count--new' : ''}`}>접수 대기 {teams}팀</span>
        </>
      )}
    </>
  )
}

/** 표시를 볼 수 없는 화면 읽기 프로그램에는 인증을 기다리는 팀을 글로 한 번 알린다 */
export function ClaimAlert() {
  const claim = useClaim()
  const nameOf = useTeamName()
  return (
    <p className="sr-only" aria-live="polite" data-alert="claim">
      {claim && `${nameOf(claim)}이 볼러용 화면에서 인증을 기다려요.`}
    </p>
  )
}

/** 마지막 1등은 볼러용 화면에서 나온다. 표시를 볼 수 없는 화면 읽기 프로그램에는 운영자용 화면이 어디에 있든 글로 알린다 */
export function RoundAlert() {
  const status = useShownStatus()
  return (
    <p className="sr-only" aria-live="polite" data-alert="round">
      {status === 'awaiting-round' && '1등이 모두 나왔어요. 새 회차를 기다려요.'}
    </p>
  )
}

/** 표시를 볼 수 없는 화면 읽기 프로그램에는 새 신청을 글로 한 번 알린다. 접수하거나 취소하면 지운다 */
export function NewTeamAlert() {
  const { entries } = useAppState().state
  const now = useNow()
  const last = entries.at(-1)
  const lastNo = last?.no ?? 0
  const [seen, setSeen] = useState(lastNo)
  const [arrived, setArrived] = useState<number | null>(null)
  if (lastNo !== seen) {
    setSeen(lastNo)
    // 지운 기록을 되돌려 예전 팀이 돌아온 것은 새 신청이 아니다
    setArrived(last && lastNo > seen && isNewTeam(last, now) ? lastNo : null)
  }
  const waiting = entries.find((e) => e.no === arrived && e.status === 'waiting')
  return (
    <p className="sr-only" aria-live="polite" data-alert="new-team">
      {waiting && `${signedUp(waiting, now)}이 접수를 기다려요.`}
    </p>
  )
}
