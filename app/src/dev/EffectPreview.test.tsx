// Task 18 완료 확인: 확인용 화면에서 등급을 골라 이펙트를 볼 수 있고, 뽑기권과 기록은 바뀌지 않는다 [확정 2026-12-22]
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { FULL_BOX } from '../data/prizes'
import { TRAY_POUR_MS } from '../effects/CapsuleTray'
import { CAPSULE_OPEN_MS } from '../effects/GachaMachine'
import { CHEER_MS, JACKPOT_MS } from '../effects/confetti'
import { EFFECT_PREVIEW_PATH } from '../routes'
import { STORAGE_KEY, createInitialState } from '../storage/store'

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const pick = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const jackpot = () => document.querySelector('.jackpot')

beforeEach(async () => {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({ ...createInitialState(FULL_BOX), nickname: '회원1', tickets: 3 }),
  )
  render(
    <MemoryRouter initialEntries={[EFFECT_PREVIEW_PATH]}>
      <AppRoutes />
    </MemoryRouter>,
  )
  await screen.findByRole('heading', { level: 1, name: '당첨 이펙트 보기' })
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  localStorage.clear()
})

it('등급을 고르면 그 등급의 이펙트와 상품이 나오고, 저장된 것은 그대로다', () => {
  const before = localStorage.getItem(STORAGE_KEY)
  for (const [name, grade] of [
    ['C등급', '4'],
    ['B등급', '3'],
    ['A등급', '2'],
    ['S등급', '1'],
  ]) {
    pick(name)
    expect(document.querySelector('.win')).toHaveAttribute('data-win', grade)
    wait(CAPSULE_OPEN_MS)
    expect(jackpot() !== null).toBe(grade === '1')
    if (grade === '1') wait(CHEER_MS)
    expect(within(document.querySelector<HTMLElement>('.gacha-result')!).getByText(name)).toBeInTheDocument()
  }
  wait(JACKPOT_MS)
  expect(jackpot()).not.toBeInTheDocument()
  expect(localStorage.getItem(STORAGE_KEY)).toBe(before)
})

it('여러 장을 열면 S등급에서 멈췄다가 모두 열린다', () => {
  pick('여러 장 모두 열기')
  wait(0)
  wait(TRAY_POUR_MS)
  let paused = false
  for (let t = 0; t < 8000; t += 10) {
    wait(10)
    if (jackpot()) paused = true
  }
  expect(paused).toBe(true)
  expect(jackpot()).not.toBeInTheDocument()
  expect(screen.queryAllByRole('button', { name: /번째 캡슐 열기/ })).toHaveLength(0)
  expect(document.querySelectorAll('.tray-prize')).toHaveLength(6)
})

it('새 회차와 마무리를 해 봐도 저장된 뽑기권과 캡슐통은 그대로다', () => {
  const before = localStorage.getItem(STORAGE_KEY)
  // 앞 단계가 끝나야 다음 단계의 시간을 재기 시작하므로 조금씩 나누어 보낸다
  const play = (ms: number) => {
    for (let t = 0; t < ms; t += 10) wait(10)
  }
  // 첫 캡슐은 언제나 S등급이다. 나머지까지 S등급이 나오면 더 오래 걸리므로 C등급으로 정해 둔다
  vi.spyOn(Math, 'random').mockReturnValue(0.9)
  pick('새 회차와 마무리 해 보기')
  pick('3장 한 번에')
  play(900 + TRAY_POUR_MS + 20)
  pick('모두 열기')
  play(10_000)
  pick('제2회차 시작하기')
  play(3000)
  expect(screen.getByRole('heading', { name: '모두 뽑았어요!' })).toBeInTheDocument()
  expect(localStorage.getItem(STORAGE_KEY)).toBe(before)
})
