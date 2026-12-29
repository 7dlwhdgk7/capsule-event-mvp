import { useState } from 'react'
import { useAppState } from '../storage/appStateContext'
import { isNewNumber } from './newNumber'
import { useNow } from './useNow'

// 새 번호 알리기 (B-06). 볼러용 화면에서 번호를 받으면 운영자용 화면이 어디에 있든 알 수 있게 한다.

/** 화면 위 '직원 화면' 버튼에 붙는 접수 대기 팀 수 [확정 2026-12-29]. 방금 받은 번호가 있으면 더 밝게 [제안] */
export function WaitingCount() {
  const { entries } = useAppState().state
  const now = useNow()
  const teams = entries.filter((e) => e.status === 'waiting').length
  if (teams === 0) return null
  const fresh = entries.some((e) => isNewNumber(e, now))
  return (
    <>
      {' '}
      <span className={fresh ? 'work-count work-count--new' : 'work-count'}>접수 대기 {teams}팀</span>
    </>
  )
}

/** 표시를 볼 수 없는 화면 읽기 프로그램에는 새 번호를 글로 한 번 알린다. 접수하거나 취소하면 지운다 */
export function NewNumberAlert() {
  const { entries } = useAppState().state
  const now = useNow()
  const last = entries.at(-1)
  const lastNo = last?.no ?? 0
  const [seen, setSeen] = useState(lastNo)
  const [arrived, setArrived] = useState<number | null>(null)
  if (lastNo !== seen) {
    setSeen(lastNo)
    // 지운 기록을 되돌려 예전 번호가 돌아온 것은 새 번호가 아니다
    setArrived(last && lastNo > seen && isNewNumber(last, now) ? lastNo : null)
  }
  const waiting = entries.some((e) => e.no === arrived && e.status === 'waiting')
  return (
    <p className="sr-only" aria-live="polite" data-alert="new-number">
      {waiting && `${arrived}번이 접수 대기에 들어왔어요.`}
    </p>
  )
}
