// Task 9-1 완료 확인: 미션 먼저 고르기 (B-16). 2명이 미션을 1개씩 고르면 번호와 고른 미션 2개가 보이고,
// 이벤트가 멈춘 동안에는 시작할 수 없다. 한 사람씩 차례로·숫자 버튼·0개도 넘어가기 [확정 2026-12-21]
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppRoutes } from '../App'
import { PRIZES_500 } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { addEntry } from '../domain/entry'
import type { AppState, EventSetup } from '../domain/types'
import { SETTLE_MS } from '../components/useSettled'
import { STORAGE_KEY, saveState } from '../storage/store'
import indexCss from '../index.css?raw'
import { ASK_MS, LEAVE_MS } from './Join'

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const OPEN = openEvent(PRIZES_500, { ...SETUP, scoreGuide: '2게임 합계' })
const withSetup = (part: Partial<EventSetup>): AppState => ({ ...OPEN, setup: { ...OPEN.setup, ...part } })

/** 화면을 연다. '/join' 이면 규칙을 확인하고 인원 고르기부터 시작한다 */
const show = (state: AppState = OPEN, path = '/join') => {
  expect(saveState(state)).toBe(true)
  const view = render(
    <StrictMode>
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </StrictMode>,
  )
  const ok = screen.queryByRole('button', { name: '확인했어요' })
  if (ok) fireEvent.click(ok)
  return view
}
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => userEvent.click(button(name))
/** 진행 중의 카운터 첫 화면(대기 화면)을 누르는 버튼. 상품과 확률에는 없다 */
const START = '화면을 누르면 시작해요'
/** 고르기 화면의 미션 칸 (이름이 미션 이름뿐인 버튼) */
const pick = (name: string) => press(name)
const isOn = (name: string) => button(name).getAttribute('aria-pressed') === 'true'
const status = () => screen.getByRole('status').textContent
/** 번호를 볼 만큼 손을 멈춘 뒤: '처음으로'가 눌리게 된다 */
const settled = () => waitFor(() => expect(button('처음으로')).not.toHaveAttribute('aria-disabled'), { timeout: SETTLE_MS + 1000 })
/** 미션 고르기에 한 줄로 접혀 있는 히든 미션 */
const hiddenFold = () => button(/^고르지 않아도 되는 히든 미션 \d+개$/)
/** 확인 화면에서 볼러마다 한 줄의 글자 */
const cards = () =>
  [...screen.getByRole('list', { name: '고른 미션' }).children].map((li) => li.textContent?.replace('미션 고치기', ''))

/** 번호 화면의 점수와 볼러마다 고른 미션. 이름과 값 한 쌍이 한 줄 */
const onNumber = () =>
  [...screen.getByRole('region', { name: /^달성 점수/ }).querySelectorAll('dt')].map(
    (dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`,
  )

describe('인원 → 볼러별 미션 → 확인 → 번호 (Task 9-1 완료 확인)', () => {
  it('첫 화면에서 도전하기를 누르고, 2명이 1개씩 고르면 번호와 고른 미션 2개가 보인다', async () => {
    show(OPEN, '/')
    await press(START)
    await userEvent.click(screen.getByRole('link', { name: '도전하기' }))
    expect(title()).toBe('도전하기 전에 확인해 주세요')
    await press('확인했어요')
    expect(title()).toBe('몇 명이 함께 도전하나요?')
    expect(screen.getAllByRole('button', { name: /^\d명$/ }).map((b) => b.textContent)).toEqual(['1명', '2명', '3명', '4명', '5명', '6명'])

    await press('2명')
    expect(title()).toBe('볼러 1 / 2명')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    await pick('더블 스타트')
    expect(status()).toBe('고른 미션 1개 2개 더 고를 수 있어요')
    await press('볼러 2 고르기')

    expect(title()).toBe('볼러 2 / 2명')
    // 앞사람이 고른 미션은 켜져 있지 않고, 같은 미션도 고를 수 있다
    expect(isOn('더블 스타트')).toBe(false)
    await pick('터키')
    await press('고른 내용 확인')

    expect(title()).toBe('이대로 번호를 받을까요?')
    // 번호를 받으면 바꿀 수 없으므로(낙장불입) 받기 전에 알린다 [확정 2026-12-21]
    expect(screen.getByText(/번호를 받으면 바꿀 수 없어요/)).toBeInTheDocument()
    expect(cards()).toEqual(['볼러 1더블 스타트', '볼러 2터키'])
    expect(saved().entries).toEqual([])
    await press('번호 받기')

    expect(title()).toBe('우리 팀 번호 1번')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByText('직원에게 이 번호를 보여 주세요.')).toBeInTheDocument()
    expect(onNumber()).toEqual(['달성 점수: 2게임 합계 700점 이상', '볼러 1: 더블 스타트', '볼러 2: 터키'])
    expect(saved().entries).toMatchObject([
      { no: 1, status: 'waiting', players: [{ picks: ['double'], succeeded: [] }, { picks: ['turkey'], succeeded: [] }] },
    ])
    await settled()
    await press('처음으로')
    expect(title()).toBe('연습 이벤트')
  })

  it('앞에 받은 번호가 있으면 다음 번호를 준다', async () => {
    show(addEntry(addEntry(OPEN, [[]], NOW)!, [[]], NOW)!)
    await press('1명')
    await press('고르지 않고 넘어가기')
    await press('번호 받기')
    expect(title()).toBe('내 번호 3번')
  })

  it('이름과 연락처를 묻는 칸이 없다', async () => {
    show()
    await press('2명')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await press('고르지 않고 넘어가기')
    await press('고르지 않고 넘어가기')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })

  it('두 번 빨리 눌러도 번호는 하나만 나간다', async () => {
    show()
    await press('1명')
    await press('고르지 않고 넘어가기')
    await userEvent.dblClick(button('번호 받기'))
    expect(saved().entries).toHaveLength(1)
    // 두 번째 누름이 새로 나온 '처음으로'에 닿아 번호가 사라지지 않는다
    fireEvent.click(button('처음으로'), { detail: 2 })
    expect(title()).toBe('내 번호 1번')
  })

  it('인원 버튼을 두 번 빨리 눌러도 새로 나온 미션이 골라지지 않는다', async () => {
    show()
    await press('2명')
    fireEvent.click(button('더블 스타트'), { detail: 2 })
    expect(isOn('더블 스타트')).toBe(false)
  })
})

// 태블릿은 두 번 빨리 눌러도 두 번째에 detail 1을 주기도 한다. 그때는 자리와 시간으로 알아본다
const tap = (el: HTMLElement, at: MouseEventInit = {}) => fireEvent.click(el, { detail: 1, clientX: 200, clientY: 760, ...at })

describe('두 번째 누름이 새로 나온 버튼에 닿을 때', () => {
  it("'번호 받기'를 두 번 누르면 번호가 그대로 보인다", async () => {
    show()
    await press('1명')
    await press('고르지 않고 넘어가기')
    tap(button('번호 받기'))
    tap(button('처음으로'))
    expect(title()).toBe('내 번호 1번')
    await settled()
    tap(button('처음으로'))
    expect(title()).toBe('연습 이벤트')
  })

  it('다음 볼러의 차례를 건너뛰지 않는다', async () => {
    show()
    await press('3명')
    await pick('터키')
    tap(button('볼러 2 고르기'))
    tap(button('고르지 않고 넘어가기'))
    expect(title()).toBe('볼러 2 / 3명')
  })

  it("번호 화면의 '처음으로'를 두 번 눌러도 새로 시작하지 않는다", async () => {
    show()
    await press('1명')
    await press('고르지 않고 넘어가기')
    await press('번호 받기')
    await settled()
    tap(button('처음으로'))
    // 대기 화면은 어디를 눌러도 시작하므로, 이어진 누름이 다음 화면까지 넘기지 않아야 한다
    tap(button(START), { detail: 2 })
    expect(button(START)).toBeInTheDocument()
  })

  it('키보드로 이어서 누른 것은 버리지 않는다', async () => {
    show()
    await press('3명')
    fireEvent.click(button('고르지 않고 넘어가기'), { detail: 0 })
    fireEvent.click(button('고르지 않고 넘어가기'), { detail: 0 })
    expect(title()).toBe('볼러 3 / 3명')
  })
})

describe('미션 고르기', () => {
  it('켠 사이드 미션만 난이도와 함께 고를 수 있고, 히든 미션은 접어 둔 안내만 있다', async () => {
    show()
    await press('2명')
    expect(screen.getAllByRole('button').filter((b) => b.hasAttribute('aria-pressed')).map((b) => b.textContent)).toEqual([
      '더블 스타트',
      '터키',
      '끝자리 0',
      '5프레임 X',
      '1 1',
    ])
    expect(button('더블 스타트')).toHaveAccessibleDescription('보통')
    expect(button('1 1')).toHaveAccessibleDescription('보통')
    const info = screen.getByRole('region', { name: '고르지 않아도 되는 히든 미션' })
    expect(hiddenFold()).toHaveAttribute('aria-expanded', 'false')
    expect(within(info).queryAllByRole('group')).toEqual([])
    await userEvent.click(hiddenFold())
    // 히든 미션은 고르는 곳이 아니다 (설명을 보는 i 만 있다)
    expect(info.querySelector('[aria-pressed]')).toBeNull()
    expect(within(info).getByRole('group', { name: '히든 미션 · 개인' })).toHaveTextContent('칠 텐')
    expect(within(info).getByRole('group', { name: '히든 미션 · 팀' })).toHaveTextContent('2인 480점 이상')
  })

  it('뽑기권 1장은 화면 위에 한 번만 적고 상자마다 적지 않는다 [확정 2026-12-29]', async () => {
    show()
    await press('2명')
    await userEvent.click(hiddenFold())
    expect(screen.getByText(/고른 것만 인정해요/)).toHaveTextContent('성공한 미션마다 뽑기권 1장을 드려요.')
    const boxes = screen.getAllByRole('listitem')
    expect(boxes.length).toBeGreaterThan(SETUP.missions.filter((m) => m.kind === 'personal').length)
    for (const box of boxes) expect(box).not.toHaveTextContent('뽑기권')
  })

  it('히든 미션은 볼러마다 접힌 채로 시작하고, 이어서 두드려도 펼친 채로 남는다 [확정 2026-12-29]', async () => {
    const into = vi.spyOn(Element.prototype, 'scrollIntoView')
    show()
    await press('2명')
    expect(into).not.toHaveBeenCalled()
    // 칸에 배치(display)를 따로 정해 두어서, 접힌 칸을 감추는 규칙이 없으면 접어도 보인다
    expect(indexCss).toMatch(/\[hidden\] \{\s*display: none !important;/)
    // 접혀 있어도 제목으로 찾을 수 있다
    expect(within(screen.getByRole('heading', { level: 2, name: /^고르지 않아도 되는 히든 미션 \d+개$/ })).getByRole('button')).toBe(hiddenFold())
    tap(hiddenFold())
    tap(hiddenFold())
    expect(hiddenFold()).toHaveAttribute('aria-expanded', 'true')
    expect(into).toHaveBeenCalledWith({ block: 'nearest' })
    await press('고르지 않고 넘어가기')
    expect(title()).toBe('볼러 2 / 2명')
    expect(hiddenFold()).toHaveAttribute('aria-expanded', 'false')
  })

  it('펼친 히든 미션을 두 번 두드려 접어도, 손가락 밑으로 밀려 온 미션은 골라지지 않는다', async () => {
    show()
    await press('1명')
    await userEvent.click(hiddenFold())
    // 접으면 화면이 짧아져 같은 자리에 미션 상자가 온다
    tap(hiddenFold())
    tap(button('더블 스타트'))
    expect(hiddenFold()).toHaveAttribute('aria-expanded', 'false')
    expect(isOn('더블 스타트')).toBe(false)
    // 다른 자리에서 바로 고른 것은 센다
    tap(hiddenFold())
    tap(button('더블 스타트'), { clientY: 300 })
    expect(isOn('더블 스타트')).toBe(true)
  })

  it('미션의 뜻은 상자에 적지 않고, 오른쪽 위 i 를 누르면 창으로 보여 준다 [확정 2026-12-24]', async () => {
    const WHAT = '1·2프레임 모두 스트라이크'
    const HARD = '7번과 10번 핀만 남은 스플릿을 스페어로 처리'
    const missions = SETUP.missions.map((m) =>
      m.id === 'double' ? { ...m, meaning: WHAT } : m.id === 'seven-ten' ? { ...m, meaning: HARD, level: '어려움' as const } : m,
    )
    show(withSetup({ missions, maxPicks: 1 }))
    await press('2명')
    expect(screen.queryByText(WHAT)).not.toBeInTheDocument()
    await userEvent.click(hiddenFold())
    expect(screen.queryByText(HARD)).not.toBeInTheDocument()
    // 뜻을 적지 않은 미션에는 i 가 없다
    expect(screen.getAllByRole('button', { name: /설명 보기$/ }).map((b) => b.getAttribute('aria-label'))).toEqual([
      '더블 스타트 설명 보기',
      '칠 텐 설명 보기',
    ])

    // 설명을 봐도 고른 것이 되지 않는다
    await press('더블 스타트 설명 보기')
    expect(within(screen.getByRole('dialog', { name: '더블 스타트' })).getByText(WHAT)).toBeInTheDocument()
    expect(screen.getByRole('dialog')).toHaveTextContent('보통 뽑기권 1장')
    await press('닫기')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(isOn('더블 스타트')).toBe(false)

    // 다 골라 더 고를 수 없는 미션과 히든 미션도 설명은 볼 수 있다
    await pick('터키')
    await press('더블 스타트 설명 보기')
    expect(screen.getByRole('dialog', { name: '더블 스타트' })).toBeInTheDocument()
    expect(status()).not.toContain('바꾸려면')
    await press('닫기')
    await press('칠 텐 설명 보기')
    expect(screen.getByRole('dialog', { name: '칠 텐' })).toHaveTextContent(`${HARD}어려움 뽑기권 1장`)
    await press('닫기')

    // 확인 화면과 번호 화면에는 고른 미션의 이름만 적는다 [확정 2026-12-29]
    await pick('터키')
    await pick('더블 스타트')
    await press('볼러 2 고르기')
    await press('고르지 않고 넘어가기')
    expect(cards()[0]).toBe('볼러 1더블 스타트')
    expect(screen.queryByText(WHAT)).not.toBeInTheDocument()
    await press('번호 받기')
    expect(onNumber()[1]).toBe('볼러 1: 더블 스타트')
    expect(screen.queryByText(WHAT)).not.toBeInTheDocument()
  })

  it('히든 미션은 주는 규칙과 난이도를 함께 안내하고, 이름을 비운 미션은 뺀다', async () => {
    const blank = { ...SETUP.missions.find((m) => m.kind === 'solo')!, id: 'blank', name: '  ' }
    show(withSetup({ missions: [...SETUP.missions, blank] }))
    await press('2명')
    // 이름을 비운 미션은 개수에도 넣지 않는다
    const named = SETUP.missions.filter((m) => m.kind !== 'personal').length
    expect(hiddenFold()).toHaveAccessibleName(`고르지 않아도 되는 히든 미션 ${named}개`)
    await userEvent.click(hiddenFold())
    const group = (name: string) => screen.getByRole('group', { name })
    expect(group('히든 미션 · 개인')).toHaveTextContent('성공할 때마다 뽑기권 1장을 드려요.')
    expect(group('히든 미션 · 개인')).toHaveTextContent(/퍼펙트보통/)
    // 히든(팀) 미션 뽑기권은 인원만큼 곱하지 않고 팀에 준다
    expect(group('히든 미션 · 팀')).toHaveTextContent('2명 이상인 팀이 함께 성공할 때마다 팀에 뽑기권 1장을 드려요.')
    expect(group('히든 미션 · 팀')).toHaveTextContent(/팀 퍼펙트보통$/)
    expect(screen.queryByText('이름 없는 미션')).not.toBeInTheDocument()
    expect(screen.getByText('모든 미션은 한 게임 안에서 판정해요.')).toBeInTheDocument()
  })

  it('최대 개수를 넘으면 더 고르지 않고 어떻게 바꾸는지 알린다. 하나를 빼면 다시 고를 수 있다', async () => {
    show()
    await press('1명')
    await pick('더블 스타트')
    await pick('끝자리 0')
    await pick('터키')
    expect(status()).toBe('고른 미션 3개 모두 골랐어요')
    expect(button('1 1')).toHaveAttribute('aria-disabled', 'true')
    expect(button('터키')).not.toHaveAttribute('aria-disabled')

    await pick('1 1')
    expect(isOn('1 1')).toBe(false)
    expect(status()).toBe('고른 미션 3개 모두 골랐어요바꾸려면 고른 미션을 한 번 더 눌러 먼저 빼 주세요.')
    await pick('터키')
    expect(status()).toBe('고른 미션 2개 1개 더 고를 수 있어요')
    await pick('1 1')
    await press('고른 내용 확인')
    // 고른 순서가 아니라 화면에 보이던 순서
    expect(cards()).toEqual(['고른 미션더블 스타트 · 끝자리 0 · 1 1'])
    await press('번호 받기')
    expect(onNumber().at(-1)).toBe('고른 미션: 더블 스타트 · 끝자리 0 · 1 1')
  })

  it('앞사람에게 보인 안내는 다음 볼러 화면에 남지 않는다', async () => {
    show(withSetup({ maxPicks: 1 }))
    await press('2명')
    await pick('터키')
    await pick('1 1')
    expect(status()).toContain('바꾸려면')
    await press('볼러 2 고르기')
    expect(status()).toBe('고른 미션 0개 1개 더 고를 수 있어요')
  })

  it('운영자가 정한 최대 개수를 따르고, 켠 미션이 더 적으면 그 수까지다', async () => {
    const { unmount } = show(withSetup({ maxPicks: 1 }))
    await press('1명')
    expect(screen.getByText(/고른 것만 인정해요\.\s*1개까지 골라 주세요/)).toBeInTheDocument()
    await pick('터키')
    expect(status()).toContain('모두 골랐어요')
    unmount()

    localStorage.clear()
    show(withSetup({ maxPicks: 3, missions: SETUP.missions.slice(0, 2) }))
    await press('1명')
    expect(screen.getByText(/고른 것만 인정해요\.\s*2개까지 골라 주세요/)).toBeInTheDocument()
  })

  it('하나도 안 고르면 버튼이 바뀌고, 확인 화면에 고른 미션 없음이라고 보인다', async () => {
    show()
    await press('2명')
    await pick('터키')
    await pick('터키')
    await press('고르지 않고 넘어가기')
    await pick('1 1')
    await press('고른 내용 확인')
    expect(cards()).toEqual(['볼러 1고른 미션 없음', '볼러 21 1'])
    await press('번호 받기')
    expect(onNumber().slice(1)).toEqual(['볼러 1: 고른 미션 없음', '볼러 2: 1 1'])
  })

  it('혼자면 볼러 번호 대신 미션 고르기라고 보이고, 팀 미션 안내는 없다', async () => {
    show()
    await press('1명')
    expect(title()).toBe('미션 고르기')
    await userEvent.click(hiddenFold())
    expect(screen.getByRole('group', { name: '히든 미션 · 개인' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: '히든 미션 · 팀' })).not.toBeInTheDocument()
  })

  it('팀 미션만 켰으면 혼자 온 볼러에게는 빈 안내 상자를 보이지 않는다', async () => {
    show(withSetup({ missions: SETUP.missions.filter((m) => m.kind !== 'solo') }))
    await press('1명')
    expect(screen.queryByRole('region', { name: '고르지 않아도 되는 히든 미션' })).not.toBeInTheDocument()
  })

  it.each([
    ['미션을 하나도 켜지 않았으면', []],
    ['히든 미션만 켰으면', SETUP.missions.filter((m) => m.kind !== 'personal')],
  ])('%s 고르기를 건너뛰고 바로 확인한다', async (_, missions) => {
    show(withSetup({ missions }))
    await press('3명')
    expect(title()).toBe('이대로 번호를 받을까요?')
    expect(screen.getByText(/^인원이 맞는지 봐 주세요/)).toHaveTextContent('번호를 받으면 바꿀 수 없어요.')
    expect(screen.queryByRole('list', { name: '고른 미션' })).not.toBeInTheDocument()
    await press('이전')
    expect(title()).toBe('몇 명이 함께 도전하나요?')
    await press('3명')
    await press('번호 받기')
    expect(title()).toBe('우리 팀 번호 1번')
    expect(onNumber()).toEqual(['달성 점수: 2게임 합계 1,050점 이상'])
    expect(saved().entries[0].players).toHaveLength(3)
  })
})

describe('번호 화면', () => {
  it('번호 아래에는 직원에게 보여 달라는 말만 있다. 뺀 안내는 도전 전 규칙에 있다 [확정 2026-12-29]', async () => {
    expect(saveState(OPEN)).toBe(true)
    render(
      <MemoryRouter initialEntries={['/join']}>
        <AppRoutes />
      </MemoryRouter>,
    )
    expect(screen.getByText('뽑기권은 받은 날 영업이 끝날 때까지만 쓸 수 있어요')).toBeInTheDocument()
    await press('확인했어요')
    await press('1명')
    await press('고르지 않고 넘어가기')
    await press('번호 받기')
    const card = screen.getByRole('heading', { level: 1 }).parentElement!
    expect([...card.children].map((el) => el.textContent)).toEqual(['내 번호 1번', '직원에게 이 번호를 보여 주세요.'])
  })
})

describe('확인 화면', () => {
  it('고를 미션이 없어 미션 고르기를 건너뛰면 히든 미션을 여기서 안내한다. 혼자면 팀 미션은 뺀다', async () => {
    const hidden = () => screen.queryByRole('region', { name: '고르지 않아도 되는 히든 미션' })
    const view = show(withSetup({ missions: SETUP.missions.filter((m) => m.kind !== 'personal') }))
    await press('2명')
    expect(title()).toBe('이대로 번호를 받을까요?')
    expect(within(hidden()!).getAllByRole('group').map((g) => within(g).getByRole('heading').textContent)).toEqual([
      '히든 미션 · 개인',
      '히든 미션 · 팀',
    ])
    await press('이전')
    await press('1명')
    expect(within(hidden()!).getAllByRole('group')).toHaveLength(1)
    view.unmount()

    // 미션 고르기에서 이미 본 이벤트와 미션이 없는 이벤트에는 두 번 보이거나 빈 칸이 생기지 않는다
    localStorage.clear()
    const picked = show()
    await press('1명')
    await press('고르지 않고 넘어가기')
    expect(title()).toBe('이대로 번호를 받을까요?')
    expect(hidden()).toBeNull()
    picked.unmount()
    localStorage.clear()
    show(withSetup({ missions: [] }))
    await press('2명')
    expect(hidden()).toBeNull()
    expect(screen.queryByText('모든 미션은 한 게임 안에서 판정해요.')).not.toBeInTheDocument()
  })

  const rules = () => screen.getByRole('region', { name: '우리 팀 규칙' })

  it('팀이 채울 점수와 기본 뽑기권을 인원에 맞춰 보여 준다', async () => {
    show()
    await press('3명')
    for (let i = 0; i < 3; i++) await press('고르지 않고 넘어가기')
    expect(rules()).toHaveTextContent('2게임 합계 1,050점 이상팀 합계예요. 1인당 350점 × 3명')
    expect(rules()).toHaveTextContent('달성 점수 이상이면 6장')
  })

  it('혼자면 팀 합계 없이 1인당 점수만, 기본 뽑기권이 0장이면 그 줄은 없다', async () => {
    show(withSetup({ baseDraws: 0 }))
    await press('1명')
    await press('고르지 않고 넘어가기')
    expect(rules()).toHaveTextContent('2게임 합계 350점 이상')
    expect(rules()).not.toHaveTextContent('팀 합계')
    expect(rules()).not.toHaveTextContent('기본 뽑기권')
  })

  it('팀 미션만 켰으면 혼자 온 볼러에게는 미션 뽑기권 이야기를 하지 않는다', async () => {
    show(withSetup({ missions: SETUP.missions.filter((m) => m.kind === 'team') }))
    await press('1명')
    expect(rules()).not.toHaveTextContent('성공한 미션')
    await press('이전')
    await press('2명')
    expect(rules()).toHaveTextContent('달성 점수 이상이어야 성공한 미션의 뽑기권도 받아요.')
  })

  it('고치기를 누르면 그 볼러만 고치고 바로 확인으로 돌아온다', async () => {
    show()
    await press('3명')
    for (const name of ['더블 스타트', '터키', '끝자리 0']) {
      await pick(name)
      await press(/고르기$|고른 내용 확인/)
    }
    await press('볼러 2 미션 고치기')
    expect(title()).toBe('볼러 2 / 3명')
    expect(isOn('터키')).toBe(true)
    expect(screen.queryByRole('button', { name: '이전' })).not.toBeInTheDocument()
    await pick('1 1')
    await press('고른 내용 확인')
    expect(cards()).toEqual([
      '볼러 1더블 스타트',
      '볼러 2터키 · 1 1',
      '볼러 3끝자리 0',
    ])
  })

  it('저장하지 못하면 번호를 보여 주지 않고 알리며, 고른 것은 남아 다시 누를 수 있다', async () => {
    show()
    await press('1명')
    await pick('터키')
    await press('고른 내용 확인')
    const fail = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('저장 공간 없음')
    })
    await press('번호 받기')
    expect(title()).toBe('이대로 번호를 받을까요?')
    expect(screen.getByText(/^번호를 받지 못했어요/)).toHaveAttribute('role', 'alert')
    expect(saved().entries).toEqual([])

    fail.mockRestore()
    await press('번호 받기')
    expect(title()).toBe('내 번호 1번')
    expect(saved().entries).toHaveLength(1)
  })
})

describe('이전과 그만두기', () => {
  it('이전으로 돌아가도 고른 것이 남고, 인원을 바꾸면 남은 사람 것만 남는다', async () => {
    show()
    await press('2명')
    await pick('더블 스타트')
    await press('볼러 2 고르기')
    await pick('터키')
    await press('이전')
    expect(title()).toBe('볼러 1 / 2명')
    expect(isOn('더블 스타트')).toBe(true)
    await press('이전')
    expect(isOn('2명')).toBe(true)

    await press('1명')
    expect(isOn('더블 스타트')).toBe(true)
    await press('고른 내용 확인')
    expect(cards()).toEqual(['고른 미션더블 스타트'])
    await press('이전')
    expect(title()).toBe('미션 고르기')
    await press('이전')
    // 한 번 빠졌던 볼러 2는 처음부터 고른다
    await press('2명')
    await press('볼러 2 고르기')
    expect(isOn('터키')).toBe(false)
  })

  it('중간에 처음으로를 누르면 번호를 받지 않고 첫 화면으로 간다. 다시 오면 처음부터다', async () => {
    show()
    await press('2명')
    await pick('터키')
    await press('처음으로')
    expect(title()).toBe('연습 이벤트')
    expect(saved().entries).toEqual([])
    await press(START)
    await userEvent.click(screen.getByRole('link', { name: '도전하기' }))
    expect(title()).toBe('도전하기 전에 확인해 주세요')
    await press('확인했어요')
    expect(isOn('2명')).toBe(false)
  })
})

describe('규칙 다시 보기', () => {
  it('인원 화면에서 규칙으로 돌아갈 수 있고, 다시 확인해야 넘어간다', async () => {
    show()
    expect(title()).toBe('몇 명이 함께 도전하나요?')
    await press('규칙 다시 보기')
    expect(title()).toBe('도전하기 전에 확인해 주세요')
    expect(screen.queryByRole('button', { name: '2명' })).not.toBeInTheDocument()
    await press('확인했어요')
    expect(title()).toBe('몇 명이 함께 도전하나요?')
  })
})

describe('이벤트가 열려 있지 않을 때', () => {
  it.each<[string, AppState]>([
    ['잠시 멈춤', { ...OPEN, status: 'paused' }],
    ['준비 중', { ...OPEN, status: 'preparing', box: null }],
    [
      '새 회차 대기',
      { ...OPEN, status: 'awaiting-round', box: { ...OPEN.box!, remaining: { ...OPEN.box!.remaining, ...Object.fromEntries(PRIZES_500.filter((p) => p.grade === 1).map((p) => [p.id, 0])) } } },
    ],
  ])('%s에는 시작할 수 없다고 알리고 첫 화면으로 보낸다', async (_, state) => {
    show(state)
    expect(title()).toBe('미션 고르기')
    expect(screen.getByText(/^지금은 도전할 수 없어요/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /명$/ })).not.toBeInTheDocument()
    await press('처음으로')
    expect(title()).not.toBe('미션 고르기')
  })
})

describe('오래 그대로 두면 첫 화면으로', () => {
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  const click = (name: string | RegExp) => fireEvent.click(button(name))
  const asking = () => screen.queryByRole('dialog', { name: '계속할까요?' })
  const start = () => {
    vi.useFakeTimers()
    show()
    click('2명')
    click('터키')
  }

  it('고르던 것이 있으면 먼저 묻고, 그래도 누르지 않으면 첫 화면으로 간다', () => {
    start()
    wait(ASK_MS - 1)
    expect(asking()).not.toBeInTheDocument()
    wait(1)
    expect(asking()).toHaveTextContent('20초 뒤에 처음 화면으로 돌아가요. 고른 미션은 지워져요.')
    wait(LEAVE_MS - 1)
    expect(title()).toBe('볼러 1 / 2명')
    wait(1)
    expect(title()).toBe('연습 이벤트')
    expect(saved().entries).toEqual([])
  })

  it('누르거나 화면을 움직이면 시간을 처음부터 다시 센다', () => {
    start()
    for (const event of ['pointerDown', 'scroll', 'keyDown'] as const) {
      wait(ASK_MS - 1)
      expect(asking()).not.toBeInTheDocument()
      fireEvent[event](document.body)
    }
    wait(ASK_MS - 1)
    expect(asking()).not.toBeInTheDocument()
    expect(title()).toBe('볼러 1 / 2명')
  })

  it('고른 미션이 없으면 지워진다고 하지 않는다', () => {
    vi.useFakeTimers()
    show(withSetup({ missions: [] }))
    click('3명')
    expect(title()).toBe('이대로 번호를 받을까요?')
    wait(ASK_MS)
    expect(asking()).toHaveTextContent('20초 뒤에 처음 화면으로 돌아가요.')
    expect(asking()).not.toHaveTextContent('고른 미션')
  })

  it('계속하기를 누르면 고른 것과 키보드 위치가 그대로 있고, 다시 오래 두면 또 묻는다', () => {
    start()
    button('터키').focus()
    wait(ASK_MS)
    expect(button('터키')).not.toHaveFocus()
    click('계속하기')
    expect(asking()).not.toBeInTheDocument()
    expect(button('터키')).toHaveFocus()
    wait(LEAVE_MS)
    expect(isOn('터키')).toBe(true)
    wait(ASK_MS)
    expect(asking()).toBeInTheDocument()
  })

  it('창이 닫혔다는 알림이 늦게 와도, 계속하기를 누른 뒤 첫 화면으로 보내지 않는다', () => {
    start()
    wait(ASK_MS)
    vi.spyOn(HTMLDialogElement.prototype, 'close').mockImplementation(function (this: HTMLDialogElement) {
      this.open = false
    })
    click('계속하기')
    wait(LEAVE_MS)
    expect(isOn('터키')).toBe(true)
  })

  it('화면 아래의 큰 버튼을 누르려던 손이 고른 것을 지우지 않게, 맨 아래 버튼은 계속하기다', () => {
    start()
    wait(ASK_MS)
    expect(within(asking()!).getAllByRole('button').map((b) => b.textContent)).toEqual(['처음으로', '계속하기'])
  })

  it('인원을 고르기 전이나 번호를 받은 뒤에는 묻지 않고 돌아간다', () => {
    vi.useFakeTimers()
    show()
    wait(ASK_MS)
    expect(title()).toBe('연습 이벤트')

    click(START)
    fireEvent.click(screen.getByRole('link', { name: '도전하기' }))
    wait(ASK_MS)
    // 규칙만 읽다 간 뒤에도 묻지 않고 돌아간다
    expect(title()).toBe('연습 이벤트')

    click(START)
    fireEvent.click(screen.getByRole('link', { name: '도전하기' }))
    click('확인했어요')
    click('1명')
    click('고르지 않고 넘어가기')
    click('번호 받기')
    expect(title()).toBe('내 번호 1번')
    wait(ASK_MS)
    expect(asking()).not.toBeInTheDocument()
    expect(title()).toBe('연습 이벤트')
    expect(saved().entries).toHaveLength(1)
  })
})
