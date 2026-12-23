import { act, fireEvent, screen } from '@testing-library/react'
import { vi } from 'vitest'
import { HOLD_MS } from '../src/components/HoldButton'

/** 볼러 화면에서 '직원' 버튼을 길게 눌러 직원 화면을 연다. 팀이 뽑는 중에는 이렇게만 들어갈 수 있다 */
export function holdStaff() {
  vi.useFakeTimers()
  fireEvent.pointerDown(screen.getByRole('button', { name: /^직원/ }), { button: 0 })
  act(() => vi.advanceTimersByTime(HOLD_MS))
  vi.useRealTimers()
}
