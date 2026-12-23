import { useState } from 'react'
import type { ReactNode } from 'react'
import { FULL_BOX, PRIZES } from '../data/prizes'
import type { AppState, Remaining } from '../domain/types'
import Draw from '../pages/Draw'
import { AppStateContext, useAppState } from '../storage/appStateContext'
import { applyDraws } from '../storage/drawActions'
import { createInitialState, newRecordId } from '../storage/store'

/** S등급이 1개만 남은 캡슐통과 뽑기권 3장. 첫 캡슐이 언제나 그 S등급이라 새 회차까지 바로 볼 수 있다 */
function practice(): AppState {
  const start = createInitialState(FULL_BOX)
  const remaining: Remaining = { ...FULL_BOX, 'snack-voucher': FULL_BOX['snack-voucher'] - 60 }
  for (const prize of PRIZES) if (prize.grade === 1) remaining[prize.id] = 0
  remaining['designated-ball'] = 1
  return { ...start, nickname: '회원1', tickets: 3, box: { round: 1, remaining } }
}

/** 실제 뽑기 화면을 저장하지 않는 연습 기록으로 띄운다 (Task 19) */
export function RoundPreview({ onBack }: { onBack: () => void }) {
  const [turn, setTurn] = useState(0)
  return (
    <div className="page-stack">
      <p className="draw-hint">확인용 화면이에요. S등급이 1개 남은 통이고, 저장되지 않아요.</p>
      <Practice key={turn}>
        <Draw />
      </Practice>
      <div className="preview-buttons">
        <button type="button" className="button button--line" onClick={() => setTurn((n) => n + 1)}>
          다시 해 보기
        </button>
        <button type="button" className="button button--line" onClick={onBack}>
          이펙트 보기로
        </button>
      </div>
    </div>
  )
}

function Practice({ children }: { children: ReactNode }) {
  const real = useAppState()
  const [state, setState] = useState(practice)
  const draw = (count = 1) => {
    const drawnAt = new Date().toISOString()
    const id = newRecordId('d')
    const presses = Array.from({ length: count }, (_, i) => ({
      id: `${id}-${i + 1}`,
      drawnAt,
      random: state.draws.length + i === 0 ? 0 : Math.random(),
    }))
    setState((prev) => applyDraws(prev, PRIZES, presses))
    return presses.map((press) => press.id)
  }
  return <AppStateContext value={{ ...real, state, draw }}>{children}</AppStateContext>
}
