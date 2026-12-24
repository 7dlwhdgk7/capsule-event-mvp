import { useState } from 'react'
import { DRAWS_PER_MISSION } from '../domain/setup'
import type { Mission } from '../domain/types'
import { MissionInfoButton, MissionInfoSheet } from './MissionInfo'
import { isFirstPress } from './press'

/**
 * 볼러 한 명이 사이드 미션을 고르는 칸 (Task 9-1, B-16). 상자 어디를 눌러도 고르고, 한 번 더 누르면 뺀다.
 * limit 개를 모두 고르면 나머지는 흐려지고, 눌러도 고르지 않고 onBlocked 로 알린다.
 * 뜻은 오른쪽 위 i 를 누르면 창으로 보여 준다 [확정 2026-12-24]. 고를 수 없는 상자의 뜻도 볼 수 있다
 */
export function MissionPicker({
  missions,
  limit,
  picked,
  onChange,
  onBlocked,
}: {
  missions: readonly Mission[]
  limit: number
  picked: readonly string[]
  onChange: (picked: string[]) => void
  onBlocked: () => void
}) {
  const full = picked.length >= limit
  const [info, setInfo] = useState<Mission | null>(null)

  const toggle = (id: string) => {
    const on = picked.includes(id)
    if (!on && full) {
      onBlocked()
      return
    }
    // 고른 순서가 아니라 화면에 보이는 순서로 남긴다
    onChange(missions.map((m) => m.id).filter((x) => (x === id ? !on : picked.includes(x))))
  }

  return (
    <>
      <ul className="mission-grid pick-grid">
        {missions.map((m) => {
          const on = picked.includes(m.id)
          const blocked = !on && full
          return (
            <li key={m.id} className={`mission-cell${on ? ' mission-cell--on' : ''}${blocked ? ' mission-cell--blocked' : ''}`}>
              <button
                type="button"
                className="mission-toggle"
                aria-pressed={on}
                aria-disabled={blocked || undefined}
                aria-describedby={`pick-${m.id}-foot`}
                onClick={(e) => isFirstPress(e) && toggle(m.id)}
              >
                <span className="mission-mark" aria-hidden="true" />
                <span className="mission-name">{m.name.trim()}</span>
              </button>
              <MissionInfoButton mission={m} onOpen={() => setInfo(m)} />
              <p id={`pick-${m.id}-foot`} className="counter-mission-foot">
                <span>{m.level}</span> <strong>뽑기권 {DRAWS_PER_MISSION}장</strong>
              </p>
            </li>
          )
        })}
      </ul>
      {info && <MissionInfoSheet mission={info} onClose={() => setInfo(null)} />}
    </>
  )
}
