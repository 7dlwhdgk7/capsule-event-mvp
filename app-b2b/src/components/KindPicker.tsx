import { useRef } from 'react'
import type { PlayerKind } from '../domain/types'
import { kindId } from './kinds'
import type { BowlerInfo } from './kinds'
import { SECOND_PRESS_MS } from './press'

const GENDERS = [
  { gender: 'man', name: '남자' },
  { gender: 'woman', name: '여자' },
] as const

/** 볼러마다 한 줄: 남자·여자는 둘 중 하나를 고르는 버튼, 프로는 따로 켜고 끄는 체크 [확정 2026-12-26] */
export function KindPicker({
  options,
  bowlers,
  onChange,
}: {
  /** 이 이벤트에서 점수가 달라지는 구분 (domain/score.ts kindsToAsk) */
  options: readonly PlayerKind[]
  bowlers: readonly BowlerInfo[]
  onChange: (player: number, info: BowlerInfo) => void
}) {
  const asksPro = options.some((kind) => kind.startsWith('pro-'))
  /** 마지막으로 체크를 누른 볼러와 시각 */
  const lastPro = useRef({ player: -1, time: 0 })
  const togglePro = (player: number, pro: boolean, time: number) => {
    // 두 번 빨리 누르면 켜졌다가 바로 꺼진다. 미션 상자처럼 손을 멈출 때까지 이어진 누름은 세지 않는다
    const again = lastPro.current.player === player && time - lastPro.current.time < SECOND_PRESS_MS
    lastPro.current = { player, time }
    if (again) return
    onChange(player, { ...bowlers[player], pro })
  }
  return (
    <ul className="card kind-list">
      {bowlers.map((info, player) => {
        const who = bowlers.length > 1 ? `볼러 ${player + 1}` : ''
        return (
          <li key={player} className="kind-row">
            {who && <h2 className="section-title kind-who">{who}</h2>}
            <div className="kind-genders" role="radiogroup" aria-label={`${who || '볼러'} 성별`}>
              {GENDERS.map(({ gender, name }, i) => (
                <label key={gender} className="choice kind-choice">
                  <input
                    id={i === 0 ? kindId(player) : undefined}
                    type="radio"
                    name={kindId(player)}
                    checked={info.gender === gender}
                    onChange={() => onChange(player, { ...info, gender })}
                  />
                  {name}
                </label>
              ))}
            </div>
            {/* 프로 점수가 한쪽 성별에만 있으면 다른 쪽을 골랐을 때 체크만 감춘다. 자리는 남겨 버튼이 움직이지 않게 */}
            {asksPro && (
              <div className="kind-pro">
                {(info.gender === null || options.includes(`pro-${info.gender}`)) && (
                  <label className="choice kind-choice">
                    <input
                      type="checkbox"
                      aria-label={`${who} 프로`.trim()}
                      checked={info.pro}
                      onChange={(e) => togglePro(player, e.target.checked, e.timeStamp)}
                    />
                    프로
                  </label>
                )}
              </div>
            )}
          </li>
        )
      })}
    </ul>
  )
}
