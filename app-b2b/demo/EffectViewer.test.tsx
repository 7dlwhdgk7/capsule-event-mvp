// 시연 도우미의 '이펙트 보기' (Task 16): 등급을 골라 보고, 앱의 기록은 건드리지 않는다.
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { CHEER_MS } from '../src/effects/confetti'
import { CAPSULE_OPEN_MS } from '../src/effects/GachaMachine'
import { EffectViewer } from './EffectViewer'

beforeEach(() => {
  vi.useFakeTimers()
  location.hash = ''
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const button = (grade: number) => screen.getByRole('button', { name: `${grade}등` })
const card = () => screen.getByRole('status').textContent
const jackpot = () => document.querySelector('.jackpot')
const effect = () => document.querySelector('[data-win]')

it('고른 등급의 이펙트와 상품이 나오고, 기록은 저장하지 않는다', () => {
  const save = vi.spyOn(Storage.prototype, 'setItem')
  render(<EffectViewer />)
  for (const grade of [4, 3, 2]) {
    fireEvent.click(button(grade))
    expect(effect()).toHaveAttribute('data-win', String(grade))
    expect(card()).toBe('')
    wait(CAPSULE_OPEN_MS)
    expect(card()).toContain(`${grade}등`)
    expect(jackpot()).toBeNull()
  }
  fireEvent.click(button(1))
  wait(CAPSULE_OPEN_MS)
  expect(jackpot()).toHaveTextContent('대박!')
  expect(card()).toBe('')
  wait(CHEER_MS)
  expect(card()).toContain('1등')
  expect(save).not.toHaveBeenCalled()
})

it('같은 등급을 다시 누르면 처음부터 다시 나온다. 버튼은 그대로라 키보드 위치가 사라지지 않는다', () => {
  render(<EffectViewer />)
  const first = button(1)
  first.focus()
  fireEvent.click(first)
  wait(CAPSULE_OPEN_MS + 500)
  const [party, before] = [jackpot(), effect()]
  expect(party).toBeInTheDocument()
  // “대박!”이 떠 있는 동안 다시 눌러도 앞의 것이 남지 않는다
  fireEvent.click(first)
  expect(first).toHaveFocus()
  expect(jackpot()).toBeNull()
  expect(effect()).not.toBe(before)
  wait(CAPSULE_OPEN_MS)
  expect(jackpot()).toBeInTheDocument()
  expect(jackpot()).not.toBe(party)
  wait(CHEER_MS)
  expect(card()).toContain('1등')
})

it('캡슐이 열리는 중에 다른 등급을 누르면 그 등급만 끝까지 나온다', () => {
  render(<EffectViewer />)
  fireEvent.click(button(1))
  wait(500)
  fireEvent.click(button(4))
  wait(CAPSULE_OPEN_MS - 500)
  expect(jackpot()).toBeNull()
  expect(effect()).toHaveAttribute('data-win', '4')
  wait(500)
  expect(card()).toContain('4등')
})

it('동작 줄이기에서도 1등을 다시 누르면 “대박!”부터 다시 나온다', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }))
  render(<EffectViewer />)
  for (let i = 0; i < 2; i++) {
    fireEvent.click(button(1))
    expect(jackpot()).toHaveTextContent('대박!')
    wait(CHEER_MS)
    expect(card()).toContain('1등')
    wait(5000)
    expect(jackpot()).toBeNull()
  }
})

it('주소에 적힌 등급부터 보여 준다', () => {
  location.hash = '#2'
  render(<EffectViewer />)
  wait(CAPSULE_OPEN_MS)
  expect(card()).toContain('2등')
})
