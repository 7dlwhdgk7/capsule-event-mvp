// Task 9-1 완료 확인: 미션 먼저 고르기 (B-16). 2명이 미션을 1개씩 골라 신청하면 인원과 시각, 고른 미션 2개가 보이고,
// 이벤트가 멈췄거나 새 도전을 마감했으면 시작할 수 없다. 한 사람씩 차례로·숫자 버튼·0개도 넘어가기 [확정 2026-12-21].
// 번호는 따로 주지 않고, 직원이 접수할 때 누른 레인 번호로 부른다 [확정 2026-12-30]
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sleepUntil } from '../../tests/drive'
import { PRIZES_500 } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { openWindow, sync } from '../../tests/windows'
import { closeDay, closeJoin, reopenJoin } from '../domain/closing'
import { acceptEntry, addEntry, cancelEntry, judgeEntry, pauseEvent, resumeEvent, undoAccept } from '../domain/entry'
import type { AppState, EventSetup } from '../domain/types'
import { END_MS } from '../components/EndPage'
import { SETTLE_MS } from '../components/useSettled'
import { readInUse } from '../storage/inUse'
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
  const view = openWindow(path)
  const ok = screen.queryByRole('button', { name: '확인했어요' })
  if (ok) fireEvent.click(ok)
  return view
}
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const now = () => new Date().toISOString()
/** 운영자용 창에서 한 일이 저장되고, 이 창에 전해진다 */
const byStaff = (change: (state: AppState) => AppState | null) => {
  expect(saveState(change(saved())!)).toBe(true)
  sync()
}
const heading = () => screen.getByRole('heading', { level: 1 })
const title = () => heading().textContent
/** 제목 아래의 안내. 줄을 바꾼 자리는 / 로 적는다 */
const lead = () =>
  [...document.querySelector('.page-lead')!.childNodes].map((n) => (n.nodeName === 'BR' ? ' / ' : n.textContent)).join('')
const buttons = () => screen.getAllByRole('button').map((b) => b.textContent)
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => userEvent.click(button(name))
/** 진행 중의 카운터 첫 화면(대기 화면)을 누르는 버튼. 상품과 확률에는 없다 */
const START = '도전하기'
/** 고르기 화면의 미션 칸 (이름이 미션 이름뿐인 버튼) */
const pick = (name: string) => press(name)
const isOn = (name: string) => button(name).getAttribute('aria-pressed') === 'true'
const status = () => screen.getByRole('status').textContent
/** 신청했다는 안내를 볼 만큼 손을 멈춘 뒤: '처음으로'가 눌리게 된다. 멈춰 있는 시계도 그만큼 돌린다 */
const settled = async () => {
  await waitFor(() => expect(button('처음으로')).not.toHaveAttribute('aria-disabled'), { timeout: SETTLE_MS + 1000 })
  vi.setSystemTime(Date.now() + SETTLE_MS)
}
/** 미션 고르기에 한 줄로 접혀 있는 히든 미션 */
const hiddenFold = () => button(/^고르지 않아도 되는 히든 미션 \d+개$/)
/** 확인 화면에서 볼러마다 한 줄의 글자 */
const cards = () =>
  [...screen.getByRole('list', { name: '고른 미션' }).children].map((li) => li.textContent?.replace('미션 고치기', ''))

/** 신청한 화면의 점수와 볼러마다 고른 미션. 이름과 값 한 쌍이 한 줄 */
const onApplied = () =>
  [...screen.getByRole('region', { name: /^달성 점수/ }).querySelectorAll('dt')].map(
    (dt) => `${dt.textContent}: ${dt.nextElementSibling?.textContent}`,
  )

describe('인원 → 볼러별 미션 → 확인 → 신청 (Task 9-1 완료 확인)', () => {
  it('첫 화면에서 도전하기를 누르고, 2명이 1개씩 골라 신청하면 인원과 신청한 시각, 고른 미션 2개가 보인다', async () => {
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

    expect(title()).toBe('이대로 신청할까요?')
    // 신청하면 바꿀 수 없으므로(낙장불입) 신청하기 전에 알린다 [확정 2026-12-21]
    expect(screen.getByText(/신청하면 바꿀 수 없어요/)).toBeInTheDocument()
    expect(cards()).toEqual(['볼러 1더블 스타트', '볼러 2터키'])
    expect(saved().entries).toEqual([])
    await press('신청하기')

    expect(title()).toBe('신청했어요 2명 · 오후 6:10')
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus()
    expect(screen.getByText('직원에게 말해 주세요.')).toBeInTheDocument()
    expect(onApplied()).toEqual(['달성 점수: 2게임 합계 700점 이상', '볼러 1: 더블 스타트', '볼러 2: 터키'])
    expect(saved().entries).toMatchObject([
      { no: 1, status: 'waiting', players: [{ picks: ['double'], succeeded: [] }, { picks: ['turkey'], succeeded: [] }] },
    ])
    await settled()
    await press('처음으로')
    expect(title()).toBe('연습 이벤트')
  })

  it('앞에 신청한 팀이 있으면 기록에는 다음 번호로 저장하고, 화면에는 그 번호를 알리지 않는다', async () => {
    show(addEntry(addEntry(OPEN, [[]], NOW)!, [[]], NOW)!)
    await press('1명')
    await press('고르지 않고 넘어가기')
    await press('신청하기')
    expect(saved().entries.map((e) => e.no)).toEqual([1, 2, 3])
    expect(title()).toBe('신청했어요 1명 · 오후 6:10')
  })

  it('이름과 연락처를 묻는 칸이 없고, 레인도 묻지 않는다', async () => {
    show()
    await press('2명')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    await press('고르지 않고 넘어가기')
    await press('고르지 않고 넘어가기')
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    // 레인 번호는 직원이 접수할 때 누른다 [확정 2026-12-30]
    expect(title()).toBe('이대로 신청할까요?')
    expect(document.body).not.toHaveTextContent('레인')
  })

  it('인원을 고르는 화면에서 팀마다 한 번만, 7명 이상이면 레인마다 나눠 신청하라고 알린다', () => {
    show()
    expect(title()).toBe('몇 명이 함께 도전하나요?')
    expect(lead()).toBe('팀마다 한 번만 신청해 주세요. / 7명 이상이면 레인마다 나눠 신청해 주세요.')
  })

  it('두 번 빨리 눌러도 신청은 한 번만 된다', async () => {
    show()
    await press('1명')
    await press('고르지 않고 넘어가기')
    await userEvent.dblClick(button('신청하기'))
    expect(saved().entries).toHaveLength(1)
    // 두 번째 누름이 새로 나온 '처음으로'에 닿아 신청했다는 안내가 사라지지 않는다
    fireEvent.click(button('처음으로'), { detail: 2 })
    expect(title()).toBe('신청했어요 1명 · 오후 6:10')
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
  it("'신청하기'를 두 번 누르면 신청했다는 안내가 그대로 보인다", async () => {
    show()
    await press('1명')
    await press('고르지 않고 넘어가기')
    tap(button('신청하기'))
    tap(button('처음으로'))
    expect(title()).toBe('신청했어요 1명 · 오후 6:10')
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

  it("신청한 화면의 '처음으로'를 두 번 눌러도 새로 시작하지 않는다", async () => {
    show()
    await press('1명')
    await press('고르지 않고 넘어가기')
    await press('신청하기')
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

    // 확인 화면과 신청한 화면에는 고른 미션의 이름만 적는다 [확정 2026-12-29]
    await pick('터키')
    await pick('더블 스타트')
    await press('볼러 2 고르기')
    await press('고르지 않고 넘어가기')
    expect(cards()[0]).toBe('볼러 1더블 스타트')
    expect(screen.queryByText(WHAT)).not.toBeInTheDocument()
    await press('신청하기')
    expect(onApplied()[1]).toBe('볼러 1: 더블 스타트')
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
    expect(group('히든 미션 · 개인')).toHaveTextContent('성공할 때마다 뽑기권 1장을 드려요. 성공하면 바로 직원에게 알려 주세요.')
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
    await press('신청하기')
    expect(onApplied().at(-1)).toBe('고른 미션: 더블 스타트 · 끝자리 0 · 1 1')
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
    await press('신청하기')
    expect(onApplied().slice(1)).toEqual(['볼러 1: 고른 미션 없음', '볼러 2: 1 1'])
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
    expect(title()).toBe('이대로 신청할까요?')
    expect(screen.getByText(/^인원이 맞는지 봐 주세요/)).toHaveTextContent('신청하면 바꿀 수 없어요.')
    expect(screen.queryByRole('list', { name: '고른 미션' })).not.toBeInTheDocument()
    await press('이전')
    expect(title()).toBe('몇 명이 함께 도전하나요?')
    await press('3명')
    await press('신청하기')
    expect(title()).toBe('신청했어요 3명 · 오후 6:10')
    expect(onApplied()).toEqual(['달성 점수: 2게임 합계 1,050점 이상'])
    expect(saved().entries[0].players).toHaveLength(3)
  })
})

describe('신청한 화면', () => {
  it('인원과 시각 아래에는 직원에게 말해 달라는 말만 있다. 뺀 안내는 도전 전 규칙에 있다 [확정 2026-12-29]', async () => {
    expect(saveState(OPEN)).toBe(true)
    openWindow('/join')
    expect(screen.getByText('성공 인증과 뽑기는 신청한 날 영업이 끝날 때까지만 할 수 있어요')).toBeInTheDocument()
    await press('확인했어요')
    await press('1명')
    await press('고르지 않고 넘어가기')
    await press('신청하기')
    const card = screen.getByRole('heading', { level: 1 }).parentElement!
    expect([...card.children].map((el) => el.textContent)).toEqual(['신청했어요 1명 · 오후 6:10', '직원에게 말해 주세요.'])
  })

  it('저장할 때만 쓰는 번호는 신청하기 전에도 신청한 뒤에도 화면에 나오지 않는다 [확정 2026-12-30]', async () => {
    // 앞 팀을 42로 저장해 두면 이 팀은 43이다. 43이 보이면 그 번호가 새어 나온 것이다
    const before = addEntry(OPEN, [[]], NOW)!
    show({ ...before, entries: before.entries.map((e) => ({ ...e, no: 42 })) })
    await press('2명')
    await pick('터키')
    await press('볼러 2 고르기')
    await press('고르지 않고 넘어가기')
    expect(title()).toBe('이대로 신청할까요?')
    expect(document.body).not.toHaveTextContent(/번호|4[23]/)
    await press('신청하기')
    expect(saved().entries.map((e) => e.no)).toEqual([42, 43])
    expect(title()).toBe('신청했어요 2명 · 오후 6:10')
    expect(document.body).not.toHaveTextContent(/번호|\d번|4[23]/)
  })

  /** 앞에 여섯 팀이 신청한 뒤에 2명이 신청한다. 저장할 때 쓰는 번호는 7이고, 직원은 17번 레인에 접수한다 */
  const NO = 7
  const LANE = 17
  const applySeventh = async () => {
    let before = OPEN
    for (let i = 1; i < NO; i++) before = addEntry(before, [[]], NOW)!
    show(before)
    await press('2명')
    await press('고르지 않고 넘어가기')
    await press('고르지 않고 넘어가기')
    await press('신청하기')
    expect(saved().entries.at(-1)!.no).toBe(NO)
    expect(title()).toBe('신청했어요 2명 · 오후 6:10')
    // 화면 읽기 프로그램은 제목에 이어 할 일까지 읽는다
    expect(heading()).toHaveAccessibleDescription('직원에게 말해 주세요.')
  }

  it('시간이 지나도 신청한 시각이 그대로 보인다', async () => {
    await applySeventh()
    vi.useFakeTimers()
    sleepUntil('2026-12-16T18:25:00+09:00')
    expect(title()).toBe('신청했어요 2명 · 오후 6:10')
  })

  it('직원이 접수하면 그때 누른 레인 번호가 나오고, 볼링을 마친 뒤에 할 일을 알린다', async () => {
    await applySeventh()
    byStaff((s) => acceptEntry(s, NO, LANE))
    expect(title()).toBe('17번 레인 접수됐어요')
    expect(heading()).toHaveFocus()
    expect(heading()).toHaveAccessibleDescription('볼링을 마치면 여기서 ‘성공 인증하기’를 눌러 주세요.')
    expect(screen.queryByText('직원에게 말해 주세요.')).not.toBeInTheDocument()
    // 고른 미션은 다시 적지 않는다
    expect(onApplied()).toEqual(['달성 점수: 2게임 합계 700점 이상'])
    expect(document.body).toHaveTextContent('히든 미션에 성공하면 바로 직원에게 알려 주세요.')
    // 안내한 버튼이 이 기기의 첫 화면에 있다
    await press('처음으로')
    expect(title()).toBe('연습 이벤트')
    expect(screen.getByRole('link', { name: '성공 인증하기' })).toBeInTheDocument()
  })

  it('접수됐을 때 할 수 있는 히든 미션이 없으면 히든 미션 이야기를 하지 않는다', async () => {
    // 히든 미션은 팀 것만 켰고, 혼자 왔다
    show(withSetup({ missions: SETUP.missions.filter((m) => m.kind !== 'solo') }))
    await press('1명')
    await press('고르지 않고 넘어가기')
    await press('신청하기')
    byStaff((s) => acceptEntry(s, 1, 11))
    expect(title()).toBe('11번 레인 접수됐어요')
    expect(document.body).not.toHaveTextContent('히든 미션')
  })

  it('같은 레인을 쓴 앞 팀이 아직 뽑기를 기다리면, 두 팀을 가를 수 있게 언제 신청한 몇 명인지도 적는다', async () => {
    const front = acceptEntry(addEntry(OPEN, [[]], NOW)!, 1, LANE)!
    show(judgeEntry(front, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!)
    await press('2명')
    await press('고르지 않고 넘어가기')
    await press('고르지 않고 넘어가기')
    await press('신청하기')
    vi.useFakeTimers()
    sleepUntil('2026-12-16T18:25:00+09:00')
    byStaff((s) => acceptEntry(s, 2, LANE))
    expect(title()).toBe('17번 레인 오후 6:10에 신청한 2명 접수됐어요')
  })

  it('잘못 누른 접수를 직원이 되돌리면 다시 직원에게 말하라고 하고, 저절로 닫히지 않는다', async () => {
    await applySeventh()
    vi.useFakeTimers()
    // 17번 레인에서 치던 앞 팀을 취소하며 접수했다
    byStaff((s) => acceptEntry(acceptEntry(s, 1, LANE)!, NO, LANE))
    expect(title()).toBe('17번 레인 접수됐어요')
    byStaff((s) => undoAccept(s, NO))
    expect(title()).toBe('신청했어요 2명 · 오후 6:10')
    expect(heading()).toHaveFocus()
    expect(screen.getByText('직원에게 말해 주세요.')).toBeInTheDocument()
    expect(readInUse()).toEqual({ at: 'number', no: NO })
    // 접수됐다고 알리고 세던 5초가 남아 있지 않다
    act(() => void vi.advanceTimersByTime(END_MS))
    expect(title()).toBe('신청했어요 2명 · 오후 6:10')
  })

  // 맨 뒤의 수는 첫 화면에 있는 '도전하기'의 수. 새로 신청하라고 했으면 있어야 하고, 끝났다고 했으면 없어야 한다
  it.each<[string, (state: AppState) => AppState | null, string, number]>([
    ['직원이 신청을 취소하면', (s) => cancelEntry(s, NO), '다시 도전하려면 새로 신청해 주세요.', 1],
    ['새 도전을 마감한 뒤에 취소하면', (s) => cancelEntry(closeJoin(s, now())!, NO), '오늘 도전은 끝났어요.', 0],
    // 치던 팀에게 하는 말('볼링을 마쳤으면…')이 접수를 기다리던 팀에게 나오면 안 된다
    ['영업을 끝내며 치던 팀과 함께 취소하면', (s) => closeDay(acceptEntry(s, 1, LANE)!, now()), '오늘 도전은 끝났어요.', 0],
  ])('%s 취소됐다고 알리고, 다음에 할 수 있는 일만 적는다', async (_, change, text, again) => {
    await applySeventh()
    byStaff(change)
    expect(title()).toBe('2명 · 오후 6:10 취소됐어요')
    expect(heading()).toHaveFocus()
    expect(heading()).toHaveAccessibleDescription(text)
    expect(screen.queryByText('직원에게 말해 주세요.')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /^달성 점수/ })).not.toBeInTheDocument()
    await press('처음으로')
    expect(title()).toBe('연습 이벤트')
    expect(screen.queryAllByRole('button', { name: START })).toHaveLength(again)
  })

  it('신청한 화면이 떠 있을 때 새 도전을 마감해도 그대로 있고, 직원이 접수할 수 있다', async () => {
    await applySeventh()
    byStaff((s) => closeJoin(s, now()))
    expect(title()).toBe('신청했어요 2명 · 오후 6:10')
    expect(screen.getByText('직원에게 말해 주세요.')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('도전은 끝났어요')
    // 접수할 때까지 다른 팀의 뽑기가 이 화면을 밀어내지 않는다
    expect(readInUse()).toEqual({ at: 'number', no: NO })
    byStaff((s) => acceptEntry(s, NO, LANE))
    expect(title()).toBe('17번 레인 접수됐어요')
    expect(readInUse()).toBeNull()
  })
})

describe('확인 화면', () => {
  it('고를 미션이 없어 미션 고르기를 건너뛰면 히든 미션을 여기서 안내한다. 혼자면 팀 미션은 뺀다', async () => {
    const hidden = () => screen.queryByRole('region', { name: '고르지 않아도 되는 히든 미션' })
    const view = show(withSetup({ missions: SETUP.missions.filter((m) => m.kind !== 'personal') }))
    await press('2명')
    expect(title()).toBe('이대로 신청할까요?')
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
    expect(title()).toBe('이대로 신청할까요?')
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

  it('저장하지 못하면 신청했다고 하지 않고 알리며, 고른 것은 남아 다시 누를 수 있다', async () => {
    show()
    await press('1명')
    await pick('터키')
    await press('고른 내용 확인')
    const fail = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('저장 공간 없음')
    })
    await press('신청하기')
    expect(title()).toBe('이대로 신청할까요?')
    expect(screen.getByText(/^신청하지 못했어요/)).toHaveAttribute('role', 'alert')
    expect(saved().entries).toEqual([])

    fail.mockRestore()
    await press('신청하기')
    expect(title()).toBe('신청했어요 1명 · 오후 6:10')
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

  it('중간에 처음으로를 누르면 신청하지 않고 첫 화면으로 간다. 다시 오면 처음부터다', async () => {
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
    expect(lead()).toBe('지금은 도전할 수 없어요. 이벤트가 열리면 미션을 고르고 신청할 수 있어요.')
    expect(screen.queryByRole('button', { name: /명$/ })).not.toBeInTheDocument()
    await press('처음으로')
    expect(title()).not.toBe('미션 고르기')
  })
})

describe('새 도전을 마감했을 때', () => {
  const CLOSED = '오늘 도전은 끝났어요.'
  /** 고르던 것이 있던 팀에게 */
  const LOST = `${CLOSED} 고르던 내용은 신청되지 않았어요.`

  it('미션 고르기 주소로 바로 들어와도 규칙이 나오지 않고, 끝났다고 알리고 첫 화면으로 보낸다 [확정 2026-12-30]', async () => {
    show(closeJoin(OPEN, NOW)!)
    expect(title()).toBe('미션 고르기')
    expect(lead()).toBe(CLOSED)
    expect(buttons()).toEqual(['처음으로'])
    await press('처음으로')
    expect(title()).toBe('연습 이벤트')
    expect(screen.getByText('오늘 도전은 끝났어요')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: START })).not.toBeInTheDocument()
  })

  it.each<[string, string[], string, string]>([
    ['규칙을 읽던', ['규칙 다시 보기'], '도전하기 전에 확인해 주세요', CLOSED],
    ['인원을 고르던', [], '몇 명이 함께 도전하나요?', CLOSED],
    ['미션을 고르던', ['2명', '터키'], '볼러 1 / 2명', LOST],
    ['고르다가 규칙을 다시 보던', ['2명', '터키', '이전', '규칙 다시 보기'], '도전하기 전에 확인해 주세요', LOST],
    ['마지막으로 확인하던', ['2명', '터키', '볼러 2 고르기', '1 1', '고른 내용 확인'], '이대로 신청할까요?', LOST],
  ])('%s 팀은 신청할 수 없다. 고르던 것은 지우고, 다시 받으면 규칙부터 새로 고른다', async (_, steps, at, text) => {
    show()
    for (const name of steps) await press(name)
    expect(title()).toBe(at)
    byStaff((s) => closeJoin(s, now()))
    expect(title()).toBe('미션 고르기')
    expect(heading()).toHaveFocus()
    expect(lead()).toBe(text)
    expect(heading()).toHaveAccessibleDescription(text)
    expect(buttons()).toEqual(['처음으로'])
    expect(saved().entries).toEqual([])
    // 이 화면을 쓰는 팀이 없으므로 직원은 기다리던 팀의 뽑기를 시작할 수 있다
    expect(readInUse()).toBeNull()

    byStaff(reopenJoin)
    expect(title()).toBe('도전하기 전에 확인해 주세요')
    // 새로 온 팀은 아직 고른 것이 없다
    byStaff((s) => closeJoin(s, now()))
    expect(lead()).toBe(CLOSED)
    byStaff(reopenJoin)
    await press('확인했어요')
    expect(isOn('2명')).toBe(false)
    await press('2명')
    expect(isOn('터키')).toBe(false)
  })

  it("마감했다는 것이 이 화면에 닿기 전에 '신청하기'를 눌러도 신청되지 않고, 신청되지 않았다고 알린다", async () => {
    show()
    await press('1명')
    await pick('터키')
    await press('고른 내용 확인')
    // 운영자용 창이 막 저장했고, 이 창은 아직 모른다
    const closed = closeJoin(saved(), now())!
    expect(saveState(closed)).toBe(true)
    expect(title()).toBe('이대로 신청할까요?')
    await press('신청하기')
    expect(saved()).toEqual(closed)
    expect(title()).toBe('미션 고르기')
    expect(lead()).toBe(LOST)
    // 한 번 더 눌러 보라고 하지 않는다
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await press('처음으로')
    expect(title()).toBe('연습 이벤트')
    expect(screen.queryByRole('button', { name: START })).not.toBeInTheDocument()
  })

  it("멈춘 채로 마감하면 '다시 시작하면 이어서 고를 수 있어요'라는 말이 없어지고, 다시 시작해도 고를 수 없다", async () => {
    show()
    await press('2명')
    await pick('터키')
    byStaff(pauseEvent)
    expect(lead()).toBe('이벤트를 잠시 멈췄어요. 고르던 것은 그대로 있어요. 다시 시작하면 이어서 고를 수 있어요.')
    byStaff((s) => closeJoin(s, now()))
    expect(lead()).toBe(LOST)
    byStaff(resumeEvent)
    expect(lead()).toBe(LOST)
    expect(buttons()).toEqual(['처음으로'])
  })

  it('다음 날에도 마감한 그대로면 오늘 끝났다고 하지 않는다', () => {
    vi.useFakeTimers()
    show(closeJoin(OPEN, NOW)!)
    expect(lead()).toBe(CLOSED)
    sleepUntil('2026-12-17T14:00:00+09:00')
    expect(lead()).toBe('지금은 도전을 받지 않아요.')
    fireEvent.click(button('처음으로'))
    expect(screen.getByText('지금은 도전을 받지 않아요')).toBeInTheDocument()
    expect(document.body).not.toHaveTextContent('오늘 도전은 끝났어요')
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
    expect(title()).toBe('이대로 신청할까요?')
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

  it('묻는 중에 새 도전을 마감하면 창을 거두고 알린다. 그 안내도 그대로 두면 첫 화면으로 간다', () => {
    start()
    wait(ASK_MS)
    expect(asking()).toBeInTheDocument()
    byStaff((s) => closeJoin(s, now()))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(title()).toBe('미션 고르기')
    expect(heading()).toHaveFocus()
    expect(lead()).toMatch(/^오늘 도전은 끝났어요\./)
    // 묻고 나서 세던 20초가 아니라 처음부터 다시 센다
    wait(ASK_MS - 1)
    expect(title()).toBe('미션 고르기')
    wait(1)
    expect(title()).toBe('연습 이벤트')
  })

  it('화면 아래의 큰 버튼을 누르려던 손이 고른 것을 지우지 않게, 맨 아래 버튼은 계속하기다', () => {
    start()
    wait(ASK_MS)
    expect(within(asking()!).getAllByRole('button').map((b) => b.textContent)).toEqual(['처음으로', '계속하기'])
  })

  it('인원을 고르기 전이나 신청한 뒤에는 묻지 않고 돌아간다', () => {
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
    click('신청하기')
    // 앞에서 90초씩 두 번을 보냈다
    expect(title()).toBe('신청했어요 1명 · 오후 6:13')
    wait(ASK_MS)
    expect(asking()).not.toBeInTheDocument()
    expect(title()).toBe('연습 이벤트')
    expect(saved().entries).toHaveLength(1)
  })
})
