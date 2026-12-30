import { Link } from 'react-router-dom'
import { isValidLanes } from '../domain/setup'
import { ROUTES } from '../routes'
import { useAppState } from '../storage/appStateContext'
import { isFirstPress } from './press'

/** 레인 버튼의 첫 번째, 버튼이 없으면 '레인 수 적기'. 고르지 않고 접수하려 하면 여기로 데려간다 */
export const FIRST_LANE = 'lane-1'

/**
 * 직원이 누르는 레인 번호 [확정 2026-12-30]: 1번부터 사장님이 적은 레인 수까지.
 * 볼링 중인 팀이 있는 레인에는 그렇다고 적는다. 막지는 않는다: 말없이 돌아간 앞 팀일 수 있다
 */
export function LanePicker({
  picked,
  current,
  onPick,
}: {
  picked: number | null
  /** 레인을 바꾸는 팀의 지금 레인. 누를 수 없다 */
  current?: number
  onPick: (lane: number) => void
}) {
  const { setup, entries } = useAppState().state
  const busy = new Set(entries.filter((e) => e.status === 'bowling').map((e) => e.lane))
  // 2026-12-30 전에 연 이벤트에는 레인 수가 없다. 사장님이 이벤트를 연 채로 적을 수 있다.
  // 열기를 취소하고 고치던 중이면 쓸 수 없는 수일 수도 있다
  if (!isValidLanes(setup.lanes)) {
    return (
      <>
        <p>레인 수를 적어야 레인을 고를 수 있어요.</p>
        <Link id={FIRST_LANE} to={ROUTES.missions.path} replace className="button button--line lane-fix">
          레인 수 적기
        </Link>
      </>
    )
  }
  return (
    <>
      <ul className="lane-grid" aria-label="레인 번호">
        {Array.from({ length: setup.lanes }, (_, i) => i + 1).map((lane) => {
          const note = lane === current ? '지금' : busy.has(lane) ? '볼링 중' : ''
          return (
            <li key={lane}>
              <button
                type="button"
                id={`lane-${lane}`}
                className="lane-button"
                aria-label={`${lane}번 레인${note && ` ${note}`}`}
                aria-pressed={lane === picked}
                aria-disabled={lane === current || undefined}
                onClick={(e) => isFirstPress(e) && lane !== current && onPick(lane)}
              >
                <strong>{lane}</strong>
                {note && <span>{note}</span>}
              </button>
            </li>
          )
        })}
      </ul>
      <Link to={ROUTES.missions.path} replace className="button button--quiet lane-fix">
        레인 수 고치기
      </Link>
    </>
  )
}
