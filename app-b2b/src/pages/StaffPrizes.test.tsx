// Task 11 완료 확인: 상품 4개 중 1개를 지급하면 3개가 남는다. 이미 지급한 상품은 시각이 바뀌지 않고 이미 지급했다고 나온다.
import { act, createEvent, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Link } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_10, PRIZES_500 } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { lookAt, openWindow } from '../../tests/windows'
import { openNextRound } from '../domain/event'
import { acceptEntry, addEntry, closeResult, drawForEntry, drawRest, judgeAndStart, postponeDrawing, startDrawing } from '../domain/entry'
import { givePrizes } from '../domain/payout'
import type { AppState, DrawRecord } from '../domain/types'
import { STORAGE_KEY, saveState } from '../storage/store'

beforeEach(() => localStorage.clear())
afterEach(() => vi.restoreAllMocks())

/** 혼자 온 볼러가 tickets 장을 받아 뽑는 중 */
function drawing(tickets: number, state: AppState = openEvent(PRIZES_10)): AppState {
  const added = addEntry({ ...state, setup: { ...SETUP, baseDraws: tickets } }, [[]], NOW)!
  const no = added.entries.at(-1)!.no
  return judgeAndStart(acceptEntry(added, no, no + 10)!, no, { passed: true, succeeded: [[]], teamSucceeded: [] })!
}
/** 새로 접수한 팀이 정해진 상품을 뽑고 결과 화면을 닫은 상태. 첫 팀은 11번 레인이다. 상품은 뽑은 순서대로 */
function won(prizes: [string, DrawRecord['grade']][], state?: AppState): AppState {
  const done = closeResult(drawRest(drawing(prizes.length, state ?? openEvent(PRIZES_500)), NOW)!)
  const first = done.draws.length - prizes.length
  return {
    ...done,
    draws: done.draws.map((d, i) => (i < first ? d : { ...d, prizeName: prizes[i - first][0], grade: prizes[i - first][1] })),
  }
}
/** 스낵 3개와 볼 1개. 오후 6:00에 신청한 팀이고, 시계는 오후 6:10에 멈춰 있다 */
const FOUR = won([['스낵', 4], ['볼', 1], ['스낵', 4], ['스낵', 4]])

const show = (state: AppState, path = '/staff/prizes?no=1') => {
  expect(saveState(state)).toBe(true)
  return openWindow(path)
}
/** 팀이 신청한 날의 시각 */
const at = (time: string) => new Date(`2026-12-16T${time}+09:00`).toISOString()
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const givenTimes = () => saved().draws.map((d) => d.givenAt)
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => userEvent.click(button(name))
const link = (name: string | RegExp) => userEvent.click(screen.getByRole('link', { name }))
const rows = () => within(screen.getByRole('list', { name: /뽑은 상품$/ })).getAllByRole('listitem')
const names = () => rows().map((li) => li.querySelector('.give-name')?.textContent)
const bar = () => document.querySelector('.action-bar [role="status"]') as HTMLElement
const group = (name: string) =>
  within(screen.getByRole('region', { name: new RegExp(`^${name}`) }))
    .queryAllByRole('link')
    .map((a) => a.textContent)
/** 정해진 때에 누른다. 두 번째 누름에 detail 1을 주는 태블릿도 있어 앱이 시간으로도 가리는지 본다 */
const tapper = () => {
  let clock = 10_000
  return (name: string, after: number, detail = 1) => {
    clock += after
    const click = createEvent.click(button(name), { detail })
    Object.defineProperty(click, 'timeStamp', { value: clock })
    fireEvent(button(name), click)
  }
}
const breakStorage = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('꽉 참', 'QuotaExceededError')
  })

describe('상품 지급 (Task 11 완료 확인)', () => {
  it('직원 화면의 묶음에서 팀을 눌러, 4개 중 1개를 지급하면 3개가 남는다', async () => {
    show(FOUR, '/staff')
    expect(group('상품 지급 1팀')).toEqual(['11번 레인 4개 남음'])
    expect(screen.queryByRole('button', { name: /^끝난 팀/ })).not.toBeInTheDocument()
    await link('11번 레인 4개 남음')
    expect(title()).toBe('11번 레인 상품 지급 4개')
    expect(screen.getByRole('list', { name: '11번 레인이 뽑은 상품' })).toBeInTheDocument()
    expect(names()).toEqual(['1등 볼 1개', '4등 스낵 3개'])
    expect(bar()).toHaveTextContent(/^남은 상품 4개$/)

    await press('볼 지급')
    expect(bar()).toHaveTextContent('4개 중 1개 지급 · 남은 상품 3개')
    expect(rows()[0]).toHaveTextContent('이미 지급했어요 · 오후 6:10')
    // 다시 지급할 버튼이 없다. 누른 버튼이 사라져 키보드 위치는 상품 이름으로 간다
    expect(within(rows()[0]).getAllByRole('button').map((b) => b.textContent)).toEqual(['지급 취소'])
    expect(rows()[0].querySelector('.give-name')).toHaveFocus()

    expect(givenTimes()).toEqual([null, at('18:10'), null, null])
    vi.setSystemTime(at('18:20'))
    await press('남은 3개 모두 지급')
    // 이미 지급한 상품의 시각은 바뀌지 않는다
    expect(givenTimes()).toEqual([at('18:20'), at('18:10'), at('18:20'), at('18:20')])
    expect(rows()[0]).toHaveTextContent('이미 지급했어요 · 오후 6:10')
    expect(rows()[1]).toHaveTextContent('이미 지급했어요 · 오후 6:20')
  })

  it('모두 지급하면 알리고, 직원 화면에서는 끝난 팀으로 내려간다', async () => {
    show(FOUR)
    expect(screen.getByText('오후 6:00에 신청한 1명이에요. 상품을 준 뒤 눌러 주세요.')).toBeInTheDocument()
    await press('남은 4개 모두 지급')
    expect(screen.queryByText(/상품을 준 뒤 눌러 주세요/)).not.toBeInTheDocument()
    expect(screen.getByText('오후 6:00에 신청한 1명이에요. 잘못 눌렀다면 ‘지급 취소’를 눌러 주세요.')).toBeInTheDocument()
    expect(givenTimes()).toEqual(Array.from({ length: 4 }, () => at('18:10')))
    expect(bar()).toHaveTextContent('모두 지급했어요')
    expect(bar()).toHaveFocus()
    expect(screen.queryByRole('button', { name: / 지급$/ })).not.toBeInTheDocument()
    expect(names()).toEqual(['1등 볼 1개', '4등 스낵 3개'])
    expect(rows()[1]).toHaveTextContent(/이미 지급했어요 · /)

    await userEvent.click(within(document.querySelector('.action-bar') as HTMLElement).getByRole('link', { name: '직원 화면으로' }))
    expect(group('상품 지급 0팀')).toEqual([])
    expect(screen.getByText('줄 상품이 없어요.')).toBeInTheDocument()
    await press('끝난 팀 1팀')
    expect(group('끝난 팀')).toEqual(['11번 레인 4장 뽑음 · 모두 지급 오후\u00a06:00 신청'])
    await link(/^11번 레인/)
    expect(title()).toBe('11번 레인 상품 지급 4개')
    expect(bar()).toHaveTextContent('모두 지급했어요')
  })

  it('같은 상품은 1개만 주거나 남은 만큼 줄 수 있고, 빠르게 두 번 눌러도 1개만 준다', () => {
    show(FOUR)
    const tap = tapper()
    tap('스낵 1개만 지급', 1000)
    tap('스낵 1개만 지급', 200)
    // 두 번 누르기 간격을 길게 정해 둔 PC
    tap('스낵 1개만 지급', 600, 2)
    // 일부만 주었으면 앞의 수가 뽑은 수가 아니라 남은 수라고 적는다
    expect(names()).toEqual(['1등 볼 1개', '4등 스낵 남은 2개'])
    expect(rows()[1]).toHaveTextContent('1개는 이미 지급했어요')
    tap('스낵 1개만 지급', 1000)
    expect(within(rows()[1]).queryByRole('button', { name: /만 지급/ })).not.toBeInTheDocument()
    tap('스낵 지급', 1000)
    expect(names()).toEqual(['1등 볼 1개', '4등 스낵 3개'])
    expect(button('남은 1개 지급')).toBeInTheDocument()
    expect(saved().draws.filter((d) => d.givenAt === null).map((d) => d.prizeName)).toEqual(['볼'])
  })

  it('일부만 주어 아래 줄이 내려간 직후에는 다른 줄을 누른 것을 세지 않는다', () => {
    show(won([['가방', 1], ['스낵', 4], ['스낵', 4], ['스낵', 4], ['볼', 2]]))
    const tap = tapper()
    // 줄이 움직이지 않는 지급 뒤에는 다음 줄을 바로 누를 수 있다
    tap('가방 지급', 1000)
    tap('볼 지급', 200)
    expect(saved().draws.filter((d) => d.givenAt !== null)).toHaveLength(2)
    act(() => button('볼 지급 취소').click())
    act(() => button('지급 취소하기').click())

    tap('스낵 1개만 지급', 1000)
    tap('볼 지급', 300)
    expect(names()).toEqual(['1등 가방 1개', '2등 볼 1개', '4등 스낵 남은 2개'])
    expect(button('볼 지급')).toBeInTheDocument()
    // 나누어 준 상품의 나머지를 줄 때도 한 줄이 는다
    tap('스낵 2개 지급', 1000)
    tap('볼 지급', 300)
    expect(button('볼 지급')).toBeInTheDocument()
    // 움직이지 않는 맨 아래 버튼은 바로 눌린다
    tap('남은 1개 지급', 100)
    expect(givenTimes()).not.toContain(null)
  })

  it('엔터를 누르고 있어도 한 번만 지급한다', () => {
    show(FOUR)
    for (const name of ['스낵 1개만 지급', '남은 4개 모두 지급']) {
      const held = createEvent.keyDown(button(name), { key: 'Enter', repeat: true })
      fireEvent(button(name), held)
      expect(held.defaultPrevented).toBe(true)
    }
  })

  it('세지 않은 두 번째 누름 뒤에 모두 지급해도 키보드 위치는 결과로 간다', async () => {
    show(FOUR)
    const tap = tapper()
    tap('스낵 1개만 지급', 1000)
    tap('스낵 1개만 지급', 200)
    await press('남은 3개 모두 지급')
    expect(bar()).toHaveFocus()
  })

  // 레인 번호만으로는 어느 팀인지 모르는 때 [제안 2026-12-30]
  it.each<[string, string, AppState, string, string]>([
    [
      '같은 레인에서 벌써 다음 팀이 치고 있는 팀',
      '2026-12-16T18:10:00+09:00',
      acceptEntry(addEntry(FOUR, [[]], at('18:08'))!, 2, 11)!,
      '오후 6:00',
      '끝난 팀',
    ],
    ['어제 온 팀', '2026-12-17T10:00:00+09:00', FOUR, '12월 16일 오후 6:00', '어제까지 끝난 팀'],
  ])('%s에게 줄 때는 언제 신청한 팀인지 함께 적는다', async (_, now, state, time, where) => {
    vi.setSystemTime(now)
    show(state)
    // 제목은 짧게, 신청한 때는 바로 밑에
    expect(title()).toBe('11번 레인 상품 지급 4개')
    expect(screen.getByText(`${time}에 신청한 1명이에요. 상품을 준 뒤 눌러 주세요.`)).toBeInTheDocument()
    expect(screen.getByRole('list', { name: `11번 레인(${time} 신청)이 뽑은 상품` })).toBeInTheDocument()
    await press('남은 4개 모두 지급')
    await link('직원 화면으로')
    expect(
      await screen.findByText(
        `11번 레인(${time} 신청)의 상품 4개를 모두 지급했어요. 잘못 눌렀다면 ‘${where}’에서 취소할 수 있어요.`,
      ),
    ).toHaveAttribute('role', 'status')
    // 알린 곳에 정말 있다
    await press(`${where} 1팀`)
    await link(/4장 뽑음 · 모두 지급/)
    expect(button('모두 지급 취소')).toBeInTheDocument()
  })

  it('다른 팀으로 바로 옮겨 가면 그 팀의 상품을 보여 준다', async () => {
    const two = won([['가방', 1]], FOUR)
    expect(saveState(two)).toBe(true)
    openWindow('/staff/prizes?no=1', <Link to="/staff/prizes?no=2">12번 레인으로</Link>)
    await link('12번 레인으로')
    expect(title()).toBe('12번 레인 상품 지급 1개')
    expect(names()).toEqual(['1등 가방 1개'])
  })

  it('지급한 줄은 자리를 지키고, 다시 열면 줄 상품이 위로 온다', async () => {
    show(FOUR)
    await press('볼 지급')
    expect(names()).toEqual(['1등 볼 1개', '4등 스낵 3개'])
    await link('직원 화면')
    await link('11번 레인 3개 남음')
    expect(names()).toEqual(['4등 스낵 3개', '1등 볼 1개'])
  })
})

describe('지급 취소', () => {
  it('확인 창을 거쳐, 그때 지급한 상품만 아직 주지 않은 것으로 되돌린다', async () => {
    show(FOUR)
    await press('스낵 3개 지급')
    await press('볼 지급')
    await press('스낵 3개 지급 취소')
    const dialog = screen.getByRole('dialog', { name: '스낵 3개의 지급을 취소할까요?' })
    expect(dialog).toHaveTextContent('볼러가 이미 받아 갔다면 취소하지 마세요.')
    await userEvent.click(within(dialog).getByRole('button', { name: '닫기' }))
    expect(givenTimes()).not.toContain(null)

    await press('스낵 3개 지급 취소')
    await press('지급 취소하기')
    expect(saved().draws.filter((d) => d.givenAt === null).map((d) => d.prizeName)).toEqual(['스낵', '스낵', '스낵'])
    expect(names()).toEqual(['1등 볼 1개', '4등 스낵 3개'])
    expect(bar()).toHaveTextContent('남은 상품 3개')
    expect(rows()[1].querySelector('.give-name')).toHaveFocus()
    expect(button('볼 지급 취소')).toBeInTheDocument()
  })

  it("다 준 팀의 지급을 취소하면 '직원 화면으로'가 제자리에 남아, 나가려고 눌러도 도로 지급하지 않는다", async () => {
    show(givePrizes(FOUR, 1, NOW)!)
    const main = () => document.querySelector('.action-bar .action-next')
    expect(main()).toHaveTextContent('직원 화면으로')
    await press('볼 지급 취소')
    await press('지급 취소하기')
    expect(main()).toHaveTextContent('직원 화면으로')
    await press('스낵 3개 지급 취소')
    await press('지급 취소하기')
    expect(main()).toHaveTextContent('직원 화면으로')
    // 모두 지급은 따로 테두리 버튼으로
    expect(button('남은 4개 모두 지급')).toHaveClass('button--line')
    await userEvent.click(main()!)
    expect(givenTimes()).toEqual([null, null, null, null])
    expect(group('상품 지급 1팀')).toEqual(['11번 레인 4개 남음'])
  })

  it('모두 지급을 잘못 눌렀으면 한 번에 되돌린다. 그 전에 따로 준 상품은 그대로다 [확정 2026-12-29]', async () => {
    const once = givePrizes(FOUR, 1, at('18:02'), { key: '4:스낵', count: 1 })!
    show(once)
    expect(screen.queryByRole('button', { name: '모두 지급 취소' })).not.toBeInTheDocument()
    await press('남은 3개 모두 지급')
    await press('모두 지급 취소')
    const dialog = screen.getByRole('dialog', { name: '오후 6:10에 준 상품 3개의 지급을 모두 취소할까요?' })
    expect(dialog).toHaveTextContent('볼러가 이미 받아 갔다면 취소하지 마세요. 그 전에 따로 준 상품은 그대로예요.')
    await press('모두 지급 취소하기')
    expect(givenTimes()).toEqual(once.draws.map((d) => d.givenAt))
    // 누른 자리에는 '직원 화면으로'가 남아 있어, 나가려고 눌러도 도로 지급하지 않는다
    expect(document.querySelector('.action-bar .action-next')).toHaveTextContent('직원 화면으로')
    expect(screen.queryByRole('button', { name: '모두 지급 취소' })).not.toBeInTheDocument()
    expect(bar()).toHaveTextContent('남은 상품 3개')
    // 누른 버튼이 창과 함께 사라졌으므로 키보드 위치는 결과로 간다
    expect(bar()).toHaveFocus()
    await link('직원 화면으로')
    await act(() => new Promise((r) => setTimeout(r, 200)))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('한 줄이라도 되돌려 줄 상품이 남으면 한 번에 취소하는 버튼은 없다', async () => {
    show(won([['스낵', 4], ['볼', 1], ['가방', 2]]))
    await press('남은 3개 모두 지급')
    expect(button('모두 지급 취소')).toBeInTheDocument()
    await press('볼 지급 취소')
    await press('지급 취소하기')
    expect(screen.queryByRole('button', { name: '모두 지급 취소' })).not.toBeInTheDocument()
  })

  it('전에 모두 준 팀을 보기만 하고 나가면 방금 준 것처럼 알리지 않는다', async () => {
    show(givePrizes(FOUR, 1, NOW)!)
    await link('직원 화면으로')
    await act(() => new Promise((r) => setTimeout(r, 200)))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('한 가지만 준 팀에는 그 줄의 지급 취소만 있다', () => {
    show(givePrizes(won([['스낵', 4], ['스낵', 4]]), 1, NOW)!)
    expect(button('스낵 2개 지급 취소')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '모두 지급 취소' })).not.toBeInTheDocument()
  })

  it('저장하지 못하면 모두 지급을 취소하지 않고 알린다', async () => {
    show(givePrizes(FOUR, 1, NOW)!)
    breakStorage()
    await press('모두 지급 취소')
    await press('모두 지급 취소하기')
    expect(givenTimes()).not.toContain(null)
    expect(within(document.querySelector('.action-bar') as HTMLElement).getByRole('alert')).toHaveTextContent('저장하지 못했어요')
  })

  it('모두 준 뒤 직원 화면이 어느 팀에 몇 개를 주었고 어디에서 되돌리는지 알린다', async () => {
    show(FOUR)
    await press('남은 4개 모두 지급')
    await link('직원 화면으로')
    expect(
      await screen.findByText('11번 레인의 상품 4개를 모두 지급했어요. 잘못 눌렀다면 ‘끝난 팀’에서 취소할 수 있어요.'),
    ).toHaveAttribute('role', 'status')
    await press('끝난 팀 1팀')
    await link(/^11번 레인/)
    expect(button('모두 지급 취소')).toBeInTheDocument()
    // 지난 기록을 보기만 하고 나가면 방금 준 것처럼 알리지 않는다
    await link('직원 화면으로')
    await act(() => new Promise((r) => setTimeout(r, 200)))
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('2026-12-30 전에 접수해 레인이 없는 팀은 제목에 적을 번호가 없다. 언제 신청한 몇 명인지는 그 아래에 있다', () => {
    const { lane: _, ...old } = FOUR.entries[0]
    show({ ...FOUR, entries: [old] })
    expect(title()).toBe('상품 지급 4개')
    expect(document.querySelector('.page-lead')).toHaveTextContent(/^오후 6:00에 신청한 1명이에요\./)
  })

  it('남은 장수가 있는 팀은 뽑기 대기에서 되돌린다고 알린다', async () => {
    const kept = postponeDrawing(drawForEntry(drawing(3, openEvent(PRIZES_500)), NOW)!, 1)!
    show(kept)
    await press('남은 1개 지급')
    await link('직원 화면으로')
    expect(
      await screen.findByText('11번 레인의 상품 1개를 지급했어요. 잘못 눌렀다면 ‘뽑기 대기’에서 취소할 수 있어요.'),
    ).toBeInTheDocument()
    expect(group('뽑기 대기 1팀')).toEqual(['11번 레인 2장'])
    await link('11번 레인 2장')
    await link('뽑은 상품 보기')
    expect(button(/지급 취소$/)).toBeInTheDocument()
  })

  it('줄 상품이 남아 있던 팀은 지급을 취소해도 모두 지급이 제자리에 있다', async () => {
    show(givePrizes(FOUR, 1, NOW, { key: '1:볼', count: 1 })!)
    await press('볼 지급 취소')
    await press('지급 취소하기')
    expect(button('남은 4개 모두 지급')).toHaveClass('action-next')
  })

  it('나누어 준 상품은 준 때마다 따로 되돌린다', async () => {
    const once = givePrizes(FOUR, 1, at('18:02'), { key: '4:스낵', count: 1 })!
    show(givePrizes(once, 1, at('18:05'), { key: '4:스낵', count: 2 })!)
    const snack = rows()[1]
    expect(snack).toHaveTextContent('1개는 이미 지급했어요 · 오후 6:02')
    expect(snack).toHaveTextContent('2개는 이미 지급했어요 · 오후 6:05')
    await press('오후 6:05에 준 스낵 2개 지급 취소')
    expect(screen.getByRole('dialog', { name: '오후 6:05에 준 스낵 2개의 지급을 취소할까요?' })).toBeInTheDocument()
    await press('지급 취소하기')
    expect(givenTimes()).toEqual([at('18:02'), null, null, null])
    // 한 번 준 것만 남으면 시각을 붙이지 않는다
    expect(button('스낵 1개 지급 취소')).toBeInTheDocument()
  })

  it('오늘이 아닌 날에 준 것은 날짜도 보여 준다. 자정을 넘겨 영업하는 동안에는 아직 같은 날이다', () => {
    const given = givePrizes(FOUR, 1, at('23:50'))!
    const noteAt = (now: string) => {
      vi.setSystemTime(`2026-12-17T${now}+09:00`)
      show(given)
      return rows()[1].querySelector('.give-note')?.textContent
    }
    expect(noteAt('00:30')).toBe('이미 지급했어요 · 오후 11:50')
    expect(noteAt('05:59')).toBe('이미 지급했어요 · 오후 11:50')
    expect(noteAt('06:00')).toBe('이미 지급했어요 · 12월 16일 오후 11:50')
  })
})

describe('어제 다 뽑은 팀', () => {
  it("상품은 줄 수 있지만 '빠진 성공 더하기'는 없다. 더하면 어제 팀에게 오늘 쓸 뽑기권이 새로 생긴다", () => {
    const view = show(FOUR)
    expect(screen.getByRole('link', { name: '빠진 성공 더하기' })).toBeInTheDocument()
    view.unmount()
    vi.setSystemTime('2026-12-17T10:00:00+09:00')
    show(FOUR)
    expect(button('남은 4개 모두 지급')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '빠진 성공 더하기' })).not.toBeInTheDocument()
  })
})

describe('저장하지 못할 때', () => {
  it('못 했다는 알림은 그 뒤에 저장이 되면 사라지고, 못 한 일은 하지 않은 채로 남는다', async () => {
    show(givePrizes(FOUR, 1, NOW, { key: '1:볼', count: 1 })!)
    const failures = () => screen.queryAllByText(/^저장하지 못했어요/)
    for (const recover of [() => press('다시 저장하기'), () => press('스낵 1개만 지급')]) {
      const broken = breakStorage()
      await press(/개 모두 지급$/)
      await press('볼 지급 취소')
      await press('지급 취소하기')
      expect(failures()).toHaveLength(2)
      broken.mockRestore()
      await recover()
      expect(failures()).toHaveLength(0)
    }
    expect(bar()).toHaveTextContent('4개 중 2개 지급 · 남은 상품 2개')
  })

  it('지급하거나 취소하지 않고 알린다', async () => {
    show(givePrizes(FOUR, 1, NOW, { key: '1:볼', count: 1 })!)
    const before = localStorage.getItem(STORAGE_KEY)
    const broken = breakStorage()
    await press('남은 3개 모두 지급')
    expect(within(document.querySelector('.action-bar') as HTMLElement).getByRole('alert')).toHaveTextContent('저장하지 못했어요')
    expect(bar()).toHaveTextContent('남은 상품 3개')
    await press('볼 지급 취소')
    await press('지급 취소하기')
    expect(within(rows()[1]).getByRole('alert')).toHaveTextContent('저장하지 못했어요')
    expect(localStorage.getItem(STORAGE_KEY)).toBe(before)

    broken.mockRestore()
    await press('남은 3개 모두 지급')
    expect(within(document.querySelector('.action-bar') as HTMLElement).queryByRole('alert')).not.toBeInTheDocument()
    expect(bar()).toHaveTextContent('모두 지급했어요')
  })
})

describe('뽑기와 이어질 때', () => {
  it('볼러의 결과 화면은 직원 화면과 순서가 같고, 하나씩 주는 동안 자리를 지키며 지급 완료로 바뀐다 [확정 2026-12-29]', async () => {
    show({ ...FOUR, resultNo: 1 }, '/draw')
    const won = () => screen.getAllByRole('listitem').map((li) => li.textContent)
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(won()).toEqual(['1등 볼', '4등 스낵 3개'])
    lookAt('operator')
    await link('11번 레인 4개 남음')
    expect(names()).toEqual(['1등 볼 1개', '4등 스낵 3개'])
    await press('볼 지급')
    await press('스낵 1개만 지급')
    lookAt('bowler')
    expect(title()).toBe('뽑기를 마쳤어요 11번 레인')
    expect(won()).toEqual(['1등  지급 완료볼', '4등 스낵 3개 1개 지급 완료'])
    expect(document.querySelector('.draw-list-big--given')).toHaveTextContent('볼')
  })

  it('뽑는 중인 팀은 다 뽑은 뒤에 상품 지급에 나온다', () => {
    show(drawForEntry(drawing(2), NOW, () => 0.99)!, '/staff')
    expect(group('상품 지급 0팀')).toEqual([])
  })

  it('남은 장수를 보관한 팀은 뽑기 대기와 상품 지급에 함께 나오고, 새 회차 결과에서 받은 상품을 알 수 있다', async () => {
    // 작은 구성의 1등 3개를 모두 뽑아 멈춘다. 5장 중 2장이 남는다
    const stopped = closeResult(drawRest(drawing(5), NOW, () => 0)!)
    expect(stopped.status).toBe('awaiting-round')
    const view = show(stopped, '/staff')
    expect(group('뽑기 대기 1팀')).toEqual(['11번 레인 2장'])
    expect(group('상품 지급 1팀')).toEqual(['11번 레인 3개 남음'])
    await link('11번 레인 3개 남음')
    expect(names()).toEqual(['1등 볼 1개', '1등 가방 2개'])
    await press('남은 3개 모두 지급')
    await link('직원 화면 새 회차 대기')
    // 뽑기 대기의 팀에서도 준 상품을 다시 볼 수 있다
    await link('11번 레인 2장')
    await link('뽑은 상품 보기')
    expect(title()).toBe('11번 레인 상품 지급 3개')

    view.unmount()
    const drawing2 = show(startDrawing(openNextRound(saved())!, 1)!, '/draw')
    const items = () => screen.getAllByRole('listitem').map((li) => li.textContent)
    await press('뽑은 상품 3개')
    expect(items().every((text) => text?.endsWith(' 지급 완료'))).toBe(true)
    vi.spyOn(Math, 'random').mockReturnValue(0.99)
    act(() => button('남은 2장 한꺼번에 뽑기').click())
    // 캡슐을 여는 모습은 Draw.test 에서 본다. 화면을 다시 열면 바로 결과가 나온다
    drawing2.unmount()
    show(saved(), '/draw')
    expect(screen.getByRole('region', { name: '뽑은 상품 5개' })).toBeInTheDocument()
    // 받을 것이 맨 위. 지난 회차에 이미 받은 1등은 아래에 표시와 함께 있고 크게 보이지 않는다
    expect(items()).toEqual(['4등 스낵 2개', '1등 볼 1개 지급 완료', '1등 가방 2개 지급 완료'])
    expect(document.querySelector('.draw-list-big')).not.toBeInTheDocument()
  })

  it('없는 팀이나 아직 뽑지 않은 팀을 주소로 열면 팀을 누르라고 알린다', async () => {
    const waiting = addEntry(FOUR, [[]], NOW)!
    for (const query of ['', '?no=9', '?no=2']) {
      const view = show(waiting, `/staff/prizes${query}`)
      expect(screen.getByText('직원 화면에서 팀을 눌러 주세요.')).toBeInTheDocument()
      if (query !== '?no=2') view.unmount()
    }
    await link('직원 화면으로')
    expect(title()).toBe('직원 화면')
  })
})
