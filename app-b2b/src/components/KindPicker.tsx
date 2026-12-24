import { scoreOf } from '../domain/score'
import type { EventSetup, PlayerKind } from '../domain/types'
import { KIND_NAME, kindId } from './kinds'

const count = (n: number) => n.toLocaleString('ko-KR')

/** 볼러마다 남자·여자·프로를 고르는 칸. 고르면 넘어야 할 점수가 어떻게 되는지 버튼에 함께 적는다 [확정 2026-12-24] */
export function KindPicker({
  setup,
  raised,
  options,
  kinds,
  onChange,
}: {
  setup: EventSetup
  raised: number
  options: readonly PlayerKind[]
  kinds: readonly (PlayerKind | null)[]
  onChange: (player: number, kind: PlayerKind) => void
}) {
  return (
    <ul className="kind-list">
      {kinds.map((chosen, player) => (
        <li key={player} className="card kind-card">
          {kinds.length > 1 && <h2 className="section-title">볼러 {player + 1}</h2>}
          <div className="kind-choices" role="radiogroup" aria-label={kinds.length > 1 ? `볼러 ${player + 1} 구분` : '볼러 구분'}>
            {options.map((kind) => (
              <label key={kind} className="choice kind-choice">
                <input
                  id={kind === options[0] ? kindId(player) : undefined}
                  type="radio"
                  name={kindId(player)}
                  checked={chosen === kind}
                  onChange={() => onChange(player, kind)}
                />
                <span>
                  {KIND_NAME[kind]} <small>{count(scoreOf(setup, kind, raised))}점</small>
                </span>
              </label>
            ))}
          </div>
        </li>
      ))}
    </ul>
  )
}
