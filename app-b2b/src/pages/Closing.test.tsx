// 영업을 끝낼 때와 다음 날 아침 (B-06) [확정 2026-12-30]: 새 도전 그만 받기와 다시 받기, 영업 끝내기와 되돌리기,
// 새벽이 지나면 어제 남은 팀 저절로 정리하기. 계산 규칙은 src/domain/closing.test.ts, 여기는 직원이 보고 누르는 것.
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_10, PRIZES_500, pickFirst, pickLast } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { lookAt, openWindow, sync } from '../../tests/windows'
import { closeDay, sweepDay } from '../domain/closing'
import { acceptEntry, addEntry, closeResult, drawForEntry, judgeAndStart, judgeEntry, pauseEvent, startDrawing } from '../domain/entry'
import { cancelOpen } from '../domain/event'
import type { AppState, Entry } from '../domain/types'
import { IN_USE_KEY } from '../storage/inUse'
import type { InUse } from '../storage/inUse'
import { STORAGE_KEY, saveState } from '../storage/store'

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const OPEN = openEvent(PRIZES_500, SETUP)
const join = (state: AppState, people: number, at = NOW) => addEntry(state, Array.from({ length: people }, () => []), at)!
/** 신청하고 바로 그 레인에 접수한 팀 */
const bowl = (state: AppState, people: number, lane: number, at = NOW) => {
  const next = join(state, people, at)
  return acceptEntry(next, next.entries.at(-1)!.no, lane)!
}
const passOnly = (people: number) => ({ passed: true, succeeded: Array.from({ length: people }, () => []), teamSucceeded: [] })
/** 4장을 받은 2명 팀이 drawn 장을 뽑고, 나머지는 뽑기 대기로 */
const halfDrawn = (state: AppState, lane: number, drawn: number) => {
  const next = bowl(state, 2, lane)
  let after = judgeAndStart(next, next.entries.at(-1)!.no, passOnly(2))!
  for (let i = 0; i < drawn; i++) after = drawForEntry(after, NOW, pickLast)!
  return closeResult({ ...after, entries: after.entries.map((e) => (e.status === 'drawing' ? { ...e, status: 'ready' as const } : e)) })
}
/** 다섯 팀: 접수 대기 3명 · 볼링 중 12번 레인 2명, 9번 레인 1명 · 뽑기 대기 17번 레인 4장, 5번 레인 1장(3장 뽑아 줄 상품 3개) */
const FIVE = (() => {
  let state = bowl(bowl(join(OPEN, 3), 2, 12), 1, 9)
  state = halfDrawn(state, 5, 3)
  state = bowl(state, 2, 17)
  return judgeEntry(state, state.entries.at(-1)!.no, passOnly(2))!
})()

const show = (state: AppState, path = '/staff') => {
  expect(saveState(state)).toBe(true)
  return openWindow(path)
}
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const statusOf = ({ entries }: AppState) => entries.map((e) => e.status)
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => userEvent.click(button(name))
const dialog = () => screen.getByRole('dialog')
const pressInDialog = (name: string) => userEvent.click(within(dialog()).getByRole('button', { name }))
const text = (el: Element | null | undefined) => (el?.textContent ?? '').replaceAll('\u00a0', ' ')
/** 묶음에 있는 팀들 */
const group = (name: string) => within(screen.getByRole('region', { name: new RegExp(`^${name}`) })).queryAllByRole('link').map(text)
/** 네 묶음의 제목: "접수 대기 1팀" */
const counts = () => [...document.querySelectorAll('.staff-group h2')].map(text)
const eventState = () => screen.getByRole('region', { name: '이벤트 상태' })
/** 화면 아래의 접어 둔 칸 */
const closingCard = () => screen.getByRole('region', { name: '영업을 끝낼 때' })
const unfold = () => press('영업을 끝낼 때')
/** 한꺼번에 정리한 뒤의 안내. 없으면 null */
const notice = () => document.getElementById('closing-title')?.closest('section') ?? null
/** 맨 위의 결과 한 줄 */
const message = () => document.querySelector('.open-feedback')
/** 볼러용 창에서 하는 일 */
const bowlerDoes = (inUse: InUse | null) => {
  if (inUse) localStorage.setItem(IN_USE_KEY, JSON.stringify(inUse))
  else localStorage.removeItem(IN_USE_KEY)
  sync()
}
/** 저장이 안 되는 기기 */
const breakStorage = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('꽉 참', 'QuotaExceededError')
  })
/** 기기가 잠들었다가 이 시각에 깨어난다 */
const wakeAt = (when: string) => {
  vi.setSystemTime(when)
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}
const NEXT_MORNING = '2026-12-17T10:00:00+09:00'

describe('새 도전 그만 받기', () => {
  it('접어 둔 칸을 펼쳐 누르고, 확인 창에서 한 번 더 눌러야 마감한다. 신청한 팀은 그대로다', async () => {
    show(FIVE)
    expect(button('영업을 끝낼 때')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByRole('button', { name: '새 도전 그만 받기' })).not.toBeInTheDocument()
    await unfold()
    await press('새 도전 그만 받기')
    expect(dialog()).toHaveAccessibleName('새 도전을 그만 받을까요?')
    expect(dialog()).toHaveTextContent('볼러용 첫 화면에서 ‘도전하기’가 없어져요. 지금 미션을 고르던 팀도 신청할 수 없어요.')
    await pressInDialog('닫기')
    expect(saved()).toEqual(FIVE)

    await press('새 도전 그만 받기')
    await pressInDialog('그만 받기')
    expect(screen.getByText('새 도전을 그만 받아요. 다시 받으려면 ‘다시 받기’를 눌러 주세요.')).toHaveAttribute('role', 'status')
    expect(saved()).toEqual({ ...FIVE, joinClosedAt: new Date().toISOString() })
    expect(eventState()).toHaveTextContent('이벤트 진행 중 · 새 도전 마감')
    // 같은 말을 아래에 또 적지 않는다
    expect(eventState()).not.toHaveTextContent('새 도전은 마감했어요.')
    expect(within(eventState()).getAllByRole('button').map(text)).toEqual(['다시 받기', '잠시 멈추기'])
    // 영업 끝내기는 남고, 이미 한 일은 다시 묻지 않는다
    expect(within(closingCard()).getAllByRole('button').map(text)).toEqual(['영업을 끝낼 때접기', '영업 끝내기'])
  })

  it('다시 받기를 누르면 바로 열린다', async () => {
    show({ ...FIVE, joinClosedAt: NOW })
    await press('다시 받기')
    expect(screen.getByText('새 도전을 다시 받아요.')).toHaveAttribute('role', 'status')
    expect(saved()).toEqual(FIVE)
    expect(eventState()).toHaveTextContent('이벤트 진행 중')
    expect(eventState()).not.toHaveTextContent('마감')
    expect(screen.queryByRole('button', { name: '다시 받기' })).not.toBeInTheDocument()
    await unfold()
    expect(button('새 도전 그만 받기')).toBeInTheDocument()
  })

  it('이벤트를 멈췄거나 새 회차를 기다릴 때 다시 받으면, 언제부터 받는지 알린다', async () => {
    show({ ...pauseEvent(FIVE)!, joinClosedAt: NOW })
    expect(eventState()).toHaveTextContent('이벤트가 멈춰 있어요.')
    expect(eventState()).toHaveClass('staff-notice')
    expect(eventState()).toHaveTextContent('새 도전은 마감했어요.')
    await press('다시 받기')
    expect(screen.getByText('이벤트를 다시 시작하면 새 도전도 받아요.')).toBeInTheDocument()
    expect(saved().joinClosedAt).toBeUndefined()

    const three = bowl(openEvent(PRIZES_10, SETUP), 2, 17)
    const awaiting = [1, 2, 3].reduce((s) => drawForEntry(s, NOW, pickFirst)!, judgeAndStart(three, 1, passOnly(2))!)
    expect(awaiting.status).toBe('awaiting-round')
    show({ ...closeResult(awaiting), joinClosedAt: NOW })
    await press('다시 받기')
    expect(screen.getByText('새 회차를 열면 새 도전도 받아요.')).toBeInTheDocument()
    expect(saved().joinClosedAt).toBeUndefined()
  })

  it('이벤트를 열기 전에는 받고 있는 새 도전이 없어, 그만 받기가 나오지 않는다', async () => {
    // 접수를 기다리는 팀이 있는 채로 열기를 취소했다
    show(cancelOpen(join(OPEN, 2))!)
    await unfold()
    expect(within(closingCard()).getAllByRole('button').map(text)).toEqual(['영업을 끝낼 때접기', '영업 끝내기'])
    await press('영업 끝내기')
    expect(within(dialog()).getAllByRole('listitem').map(text)).toEqual(['접수 대기 1팀 취소'])
  })

  it('마감한 뒤 열기를 취소했으면, 다시 열 때까지 마감했다고 하지 않는다. 다음 날도 같다', () => {
    show(cancelOpen({ ...bowl(OPEN, 2, 17), joinClosedAt: NOW })!)
    for (const when of ['2026-12-16T20:00:00+09:00', NEXT_MORNING]) {
      wakeAt(when)
      expect(eventState()).toHaveTextContent('이벤트가 열려 있지 않아요.')
      expect(eventState()).not.toHaveTextContent('마감')
      expect(screen.queryByRole('button', { name: '다시 받기' })).not.toBeInTheDocument()
    }
    // 열려 있지 않은 채 밤을 넘겨도, 무엇을 정리했는지는 알린다
    expect(notice()).toHaveTextContent('어제 남은 1팀을 정리했어요.')
  })

  it('저장하지 못하면 마감하지 않고 알린다. 다시 받기도 같다', async () => {
    show(FIVE)
    await unfold()
    const broken = breakStorage()
    await press('새 도전 그만 받기')
    await pressInDialog('그만 받기')
    expect(within(closingCard()).getByRole('alert')).toHaveTextContent('저장하지 못했어요.')
    expect(eventState()).not.toHaveTextContent('마감')
    broken.mockRestore()

    show({ ...FIVE, joinClosedAt: NOW })
    breakStorage()
    await press('다시 받기')
    expect(within(eventState()).getByRole('alert')).toHaveTextContent('저장하지 못했어요.')
    expect(eventState()).toHaveTextContent('새 도전 마감')
  })

  it('다음 날에도 마감한 그대로면 크게 알린다. 자정을 넘긴 새벽은 아직 그날이다', () => {
    const closed = { ...FIVE, joinClosedAt: '2026-12-16T23:30:00+09:00' }
    vi.setSystemTime('2026-12-17T01:30:00+09:00')
    show(closed)
    expect(eventState()).not.toHaveTextContent('마감한 그대로예요')
    expect(eventState()).not.toHaveClass('staff-notice')

    // 그 밤이 아무리 조용해도, 새벽 6시까지는 아직 그날이다
    wakeAt('2026-12-17T05:59:00+09:00')
    expect(eventState()).not.toHaveTextContent('마감한 그대로예요')

    wakeAt(NEXT_MORNING)
    expect(eventState()).toHaveTextContent('이벤트 진행 중 · 새 도전 마감')
    expect(eventState()).toHaveTextContent('새 도전을 마감한 그대로예요. 오늘 도전을 받으려면 ‘다시 받기’를 눌러 주세요.')
    expect(eventState()).toHaveClass('staff-notice')
    expect(button('다시 받기')).toHaveClass('button--accent')
  })

  it("멈춘 채로 다음 날이 되면, 눈에 띄는 버튼은 먼저 할 일인 '다시 시작' 하나다", () => {
    vi.setSystemTime(NEXT_MORNING)
    show({ ...pauseEvent(FIVE)!, joinClosedAt: NOW })
    expect(eventState()).toHaveTextContent('마감한 그대로예요')
    expect(button('다시 시작')).toHaveClass('button--accent')
    expect(button('다시 받기')).toHaveClass('button--line')
  })

  it('새벽 6시를 넘겨 문을 닫은 곳도, 3시간 넘게 쉬고 다시 열면 크게 알린다', () => {
    const night = bowl(OPEN, 2, 17, '2026-12-17T05:30:00+09:00')
    vi.setSystemTime('2026-12-17T07:00:00+09:00')
    show({ ...night, joinClosedAt: '2026-12-17T06:10:00+09:00' })
    expect(eventState()).not.toHaveTextContent('마감한 그대로예요')
    wakeAt('2026-12-17T14:00:00+09:00')
    expect(eventState()).toHaveTextContent('마감한 그대로예요')
  })
})

describe('영업 끝내기', () => {
  it('확인 창에 무엇이 몇 개 취소되고 무엇이 남는지 한 줄씩 적는다. 닫으면 아무 일도 없다', async () => {
    show(FIVE)
    await unfold()
    await press('영업 끝내기')
    expect(dialog()).toHaveAccessibleName('영업을 끝낼까요?')
    expect(within(dialog()).getAllByRole('listitem').map(text)).toEqual([
      '접수 대기 1팀 취소',
      '볼링 중 2팀 취소',
      '남은 뽑기권 5장 취소',
      '줄 상품 3개 그대로 남아요',
      '새 도전 그만 받아요',
    ])
    expect(dialog()).toHaveTextContent('잘못 눌렀으면 직원 화면에서 한 번에 되돌릴 수 있어요.')
    expect(within(dialog()).getAllByRole('button').map(text)).toEqual(['영업 끝내기', '닫기'])
    await pressInDialog('닫기')
    expect(saved()).toEqual(FIVE)
    expect(notice()).toBeNull()
  })

  it('없는 것은 적지 않는다', async () => {
    show({ ...bowl(OPEN, 2, 17), joinClosedAt: NOW })
    await unfold()
    await press('영업 끝내기')
    expect(within(dialog()).getAllByRole('listitem').map(text)).toEqual(['볼링 중 1팀 취소'])
  })

  it('끝내면 남은 팀이 모두 사라지고 줄 상품만 남는다. 맨 위의 안내로 옮겨 가 바로 되돌릴 수 있다', async () => {
    show(FIVE)
    await unfold()
    await press('영업 끝내기')
    await pressInDialog('영업 끝내기')
    expect(notice()).toHaveTextContent('영업을 끝냈어요.3팀과 뽑기권 5장을 취소했어요. 줄 상품은 그대로 있어요.')
    expect(within(notice()!).getByRole('heading', { name: '영업을 끝냈어요.' })).toHaveFocus()
    // 같은 말을 맨 위의 한 줄에 또 적지 않는다
    expect(message()).toBeEmptyDOMElement()
    expect(within(notice()!).getAllByRole('button').map(text)).toEqual(['되돌리기'])
    expect(counts()).toEqual(['접수 대기 0팀', '뽑기 대기 0팀', '상품 지급 1팀', '볼링 중 0팀'])
    expect(group('상품 지급')).toEqual(['5번 레인 3개 남음'])
    expect(eventState()).toHaveTextContent('새 도전 마감')
    expect(statusOf(saved())).toEqual(['cancelled', 'cancelled', 'cancelled', 'done', 'done'])
    expect(closingCard()).toHaveTextContent('정리할 팀이 없어요.')
    expect(screen.queryByRole('button', { name: '영업 끝내기' })).not.toBeInTheDocument()
    // 한 번 옮긴 뒤에는, 화면이 1분마다 다시 그려져도 누르려던 자리를 빼앗지 않는다
    button('되돌리기').focus()
    wakeAt('2026-12-16T18:30:00+09:00')
    expect(button('되돌리기')).toHaveFocus()
  })

  it('되돌리기를 누르면 팀, 뽑기권, 새 도전이 모두 끝내기 전으로 돌아간다', async () => {
    show(FIVE)
    await unfold()
    await press('영업 끝내기')
    await pressInDialog('영업 끝내기')
    await press('되돌리기')
    expect(screen.getByText('영업 끝내기를 되돌렸어요.')).toHaveAttribute('role', 'status')
    expect(saved()).toEqual(FIVE)
    expect(notice()).toBeNull()
    expect(counts()).toEqual(['접수 대기 1팀', '뽑기 대기 2팀', '상품 지급 1팀', '볼링 중 2팀'])
    expect(group('뽑기 대기')).toEqual(['5번 레인 1장', '17번 레인 4장'])
  })

  it('끝낸 뒤 그 레인에 새 팀이 왔으면 그 팀은 두고 나머지만 되돌리고, 몇 팀인지 알린다', async () => {
    show(FIVE)
    await unfold()
    await press('영업 끝내기')
    await pressInDialog('영업 끝내기')
    const { joinClosedAt: _, ...reopened } = saved()
    show(bowl(reopened, 4, 12))
    await press('되돌리기')
    expect(screen.getByText('영업 끝내기를 되돌렸어요. 그사이 달라진 1팀은 그대로 뒀어요.')).toBeInTheDocument()
    expect(group('볼링 중')).toEqual(['9번 레인 1명', '12번 레인 4명'])
  })

  it('취소한 팀의 레인마다 새 팀이 와서 되돌릴 것이 없으면 버튼도 없다', async () => {
    show(bowl(OPEN, 2, 12))
    await unfold()
    await press('영업 끝내기')
    await pressInDialog('영업 끝내기')
    const { joinClosedAt: _, ...reopened } = saved()
    show(bowl(reopened, 4, 12))
    expect(notice()).toHaveTextContent(/^1팀을 취소했어요\.$/)
    expect(within(notice()!).queryAllByRole('button')).toEqual([])
  })

  it('끝낸 뒤에 새 도전을 다시 받으면 영업을 끝냈다고 하지 않는다. 잘못 취소한 팀은 그대로 되돌릴 수 있다', async () => {
    show(FIVE)
    await unfold()
    await press('영업 끝내기')
    await pressInDialog('영업 끝내기')
    await press('다시 받기')
    expect(notice()).toHaveTextContent(/^3팀과 뽑기권 5장을 취소했어요\.줄 상품은 그대로 있어요\.되돌리기$/)
    // 다시 받다가 새 도전만 따로 마감해도, 영업을 또 끝낸 것은 아니다
    vi.setSystemTime('2026-12-16T18:20:00+09:00')
    await press('새 도전 그만 받기')
    await pressInDialog('그만 받기')
    expect(notice()).not.toHaveTextContent('영업을 끝냈어요')
    await press('되돌리기')
    expect(statusOf(saved())).toEqual(statusOf(FIVE))
  })

  it('줄 상품이 없으면 그대로 있다고 하지 않는다. 다음 날 아침의 안내도 같다', async () => {
    const state = bowl(OPEN, 2, 17)
    show(state)
    await unfold()
    await press('영업 끝내기')
    await pressInDialog('영업 끝내기')
    expect(notice()).toHaveTextContent(/^영업을 끝냈어요\.1팀을 취소했어요\.되돌리기$/)
    vi.setSystemTime(NEXT_MORNING)
    show(state)
    expect(notice()).toHaveTextContent(/^어제 남은 1팀을 정리했어요\.밤새 치던 팀이 있으면 되돌려 주세요\.되돌리기닫기$/)
  })

  it('남은 팀이 없으면 새 도전만 그만 받고, 되돌릴 것이 없다고 한다', async () => {
    show(OPEN)
    await unfold()
    await press('영업 끝내기')
    expect(within(dialog()).getAllByRole('listitem').map(text)).toEqual(['새 도전 그만 받아요'])
    await pressInDialog('영업 끝내기')
    expect(screen.getByText('영업을 끝냈어요. 새 도전을 받지 않아요.')).toHaveFocus()
    expect(notice()).toBeNull()
    expect(saved().joinClosedAt).toBe(new Date().toISOString())
    expect(closingCard()).toHaveTextContent('정리할 팀이 없어요.')
    expect(within(closingCard()).getAllByRole('button').map(text)).toEqual(['영업을 끝낼 때접기'])
  })

  it('뽑는 팀이 있으면 누를 수 없고, 언제 누를 수 있는지 적는다', async () => {
    show(judgeAndStart(bowl(join(OPEN, 3), 2, 17), 2, passOnly(2))!)
    await unfold()
    expect(closingCard()).toHaveTextContent('17번 레인이 뽑는 중이라 아직 끝낼 수 없어요. 17번 레인이 끝난 뒤에 눌러 주세요.')
    expect(screen.queryByRole('button', { name: '영업 끝내기' })).not.toBeInTheDocument()
    // 새 도전은 그래도 그만 받을 수 있다
    expect(button('새 도전 그만 받기')).toBeInTheDocument()
  })

  it('새 도전도 마감했고 뽑는 팀만 남았으면, 정리할 팀이 없다고 하지 않고 언제 누를 수 있는지 적는다', async () => {
    show({ ...judgeAndStart(bowl(OPEN, 2, 17), 1, passOnly(2))!, joinClosedAt: NOW })
    await unfold()
    expect(closingCard()).toHaveTextContent('17번 레인이 뽑는 중이라 아직 끝낼 수 없어요. 17번 레인이 끝난 뒤에 눌러 주세요.')
    expect(closingCard()).not.toHaveTextContent('정리할 팀이 없어요')
    expect(within(closingCard()).getAllByRole('button').map(text)).toEqual(['영업을 끝낼 때접기'])
  })

  it('볼러용 화면에서 인증을 기다리거나 캡슐을 여는 팀이 있어도 누를 수 없다. 여는 동안 장수를 적으면 무엇이 나왔는지 드러난다', async () => {
    show(FIVE)
    await unfold()
    bowlerDoes({ at: 'claim', no: 2 })
    expect(closingCard()).toHaveTextContent(
      '볼러용 화면에서 12번 레인이 인증을 기다리고 있어 아직 끝낼 수 없어요. 12번 레인이 끝난 뒤에 눌러 주세요.',
    )
    expect(screen.queryByRole('button', { name: '영업 끝내기' })).not.toBeInTheDocument()
    bowlerDoes({ at: 'opening', no: 4, from: 0 })
    expect(closingCard()).toHaveTextContent('5번 레인이 캡슐을 여는 중이라 아직 끝낼 수 없어요. 다 연 뒤에 눌러 주세요.')
    expect(screen.queryByRole('button', { name: '영업 끝내기' })).not.toBeInTheDocument()
    bowlerDoes(null)
    expect(button('영업 끝내기')).toBeInTheDocument()
  })

  it.each<[string, InUse]>([
    ['미션을 고르는', { at: 'choosing' }],
    ['막 신청한', { at: 'number', no: 1 }],
  ])('볼러용 화면에 %s 팀이 있는 것은 영업 끝내기를 막지 않는다. 뽑거나 인증을 기다리는 팀이 아니다', async (_, inUse) => {
    show(FIVE)
    bowlerDoes(inUse)
    await unfold()
    await press('영업 끝내기')
    await pressInDialog('영업 끝내기')
    expect(statusOf(saved())).toEqual(['cancelled', 'cancelled', 'cancelled', 'done', 'done'])
  })

  it('확인 창을 읽는 사이에 뽑기가 시작되면 창을 남겨 까닭을 알리고, 눌러도 아무 팀도 취소하지 않는다', async () => {
    show(FIVE)
    await unfold()
    await press('영업 끝내기')
    const drawing = startDrawing(FIVE, 5)!
    act(() => void saveState(drawing))
    sync()
    expect(dialog()).toHaveTextContent('17번 레인이 뽑는 중이라 아직 끝낼 수 없어요. 17번 레인이 끝난 뒤에 다시 눌러 주세요.')
    expect(within(dialog()).queryAllByRole('listitem')).toEqual([])
    // 창에 적은 까닭을 뒤의 화면에 또 적지 않는다
    expect(closingCard().querySelector('.group-note')).toBeNull()
    await pressInDialog('영업 끝내기')
    expect(message()).toHaveTextContent('볼러용 화면에서 뽑거나 인증을 기다리는 팀이 있어 영업을 끝내지 못했어요.')
    expect(saved()).toEqual(drawing)
  })

  it('누르는 바로 그 순간에 볼러가 인증을 요청했어도 끝내지 않는다', async () => {
    show(FIVE)
    await unfold()
    await press('영업 끝내기')
    // 아직 이 화면에 전해지지 않았다
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 2 }))
    await pressInDialog('영업 끝내기')
    expect(message()).toHaveTextContent('볼러용 화면에서 뽑거나 인증을 기다리는 팀이 있어 영업을 끝내지 못했어요.')
    expect(saved()).toEqual(FIVE)
  })

  it('저장하지 못하면 아무 팀도 취소하지 않고 알린다', async () => {
    show(FIVE)
    await unfold()
    await press('영업 끝내기')
    breakStorage()
    await pressInDialog('영업 끝내기')
    expect(within(closingCard()).getByRole('alert')).toHaveTextContent('저장하지 못했어요.')
    expect(notice()).toBeNull()
    expect(counts()).toEqual(['접수 대기 1팀', '뽑기 대기 2팀', '상품 지급 1팀', '볼링 중 2팀'])
  })

  it('저녁에 끝냈으면 그날 밤 내내 되돌릴 수 있다', async () => {
    show(FIVE)
    await unfold()
    await press('영업 끝내기')
    await pressInDialog('영업 끝내기')
    wakeAt('2026-12-17T05:59:00+09:00')
    expect(within(notice()!).getByRole('button', { name: '되돌리기' })).toBeInTheDocument()
  })

  it('새벽 6시를 넘겨 끝낸 곳도, 3시간 쉬고 다시 열면 앞서 끝낸 안내가 없다', async () => {
    vi.setSystemTime('2026-12-17T06:10:00+09:00')
    show(bowl(OPEN, 2, 17, '2026-12-17T05:30:00+09:00'))
    await unfold()
    await press('영업 끝내기')
    await pressInDialog('영업 끝내기')
    wakeAt('2026-12-17T09:09:00+09:00')
    expect(notice()).not.toBeNull()
    wakeAt('2026-12-17T09:10:00+09:00')
    expect(notice()).toBeNull()
  })

  it('다음 날 문을 열면 어젯밤의 끝내기 안내가 없다', async () => {
    show(FIVE)
    await unfold()
    await press('영업 끝내기')
    await pressInDialog('영업 끝내기')
    wakeAt(NEXT_MORNING)
    expect(notice()).toBeNull()
    expect(screen.queryByRole('button', { name: '되돌리기' })).not.toBeInTheDocument()
    expect(eventState()).toHaveTextContent('마감한 그대로예요')
  })
})

describe('밤새 켜 둔 직원 화면의 알림', () => {
  it('어젯밤에 한 일은 새벽 6시에 거둔다. 그 밤에는 남아 있고, 아침에 한 일은 그대로 알린다 [제안]', async () => {
    const told = '새 도전을 그만 받아요. 다시 받으려면 ‘다시 받기’를 눌러 주세요.'
    show(OPEN)
    await unfold()
    await press('새 도전 그만 받기')
    await pressInDialog('그만 받기')
    wakeAt('2026-12-17T05:59:00+09:00')
    expect(message()).toHaveTextContent(told)
    // 같은 말이 아래의 '마감한 그대로예요'와 함께 두 번 나오지 않는다
    wakeAt('2026-12-17T06:00:00+09:00')
    expect(message()).toBeEmptyDOMElement()
    expect(eventState()).toHaveTextContent('새 도전을 마감한 그대로예요. 오늘 도전을 받으려면 ‘다시 받기’를 눌러 주세요.')
    await press('다시 받기')
    wakeAt('2026-12-17T06:01:00+09:00')
    expect(message()).toHaveTextContent('새 도전을 다시 받아요.')
  })

  it("성공 확인에서 저장하고 돌아온 알림도 거둔다. 아침에는 '끝난 팀'에서 고칠 수 없다", async () => {
    show(bowl(OPEN, 2, 17), '/staff/check?no=1')
    await userEvent.click(screen.getByRole('radio', { name: '못 채움' }))
    await press('0장으로 끝내기')
    expect(await screen.findByText(/^17번 레인은 0장으로 끝냈어요/)).toHaveTextContent('잘못 눌렀다면 ‘끝난 팀’에서 고칠 수 있어요.')
    wakeAt(NEXT_MORNING)
    expect(message()).toBeEmptyDOMElement()
    expect(button('어제까지 끝난 팀 1팀')).toBeInTheDocument()
  })
})

describe('한꺼번에 정리한 팀의 화면', () => {
  const BACK = '남은 팀을 한꺼번에 정리할 때 취소했어요. 직원 화면의 ‘되돌리기’를 누르면 그때 정리한 팀이 함께 돌아와요.'
  const main = () => screen.getByRole('main')

  it("되돌릴 수 있는 동안에는 되살릴 수 없다고 하지 않고 '되돌리기'를 알린다 [제안]", () => {
    show(closeDay(FIVE, NOW)!, '/staff/check?no=2')
    expect(main()).toHaveTextContent('12번 레인 취소됨')
    expect(main()).toHaveTextContent(BACK)
    expect(main()).not.toHaveTextContent('되살릴 수 없어요')
    // 다음 날에는 되돌리는 버튼이 없다
    wakeAt(NEXT_MORNING)
    expect(main()).not.toHaveTextContent('되돌리기')
    expect(main()).toHaveTextContent('취소한 신청은 되살릴 수 없어요. 새 도전을 마감해 다시 신청할 수도 없어요.')
  })

  it('아침에 저절로 정리한 팀도 같다. 안내를 닫으면 되살릴 수 없다', async () => {
    vi.setSystemTime(NEXT_MORNING)
    show(FIVE, '/staff/check?no=1')
    // 켜 두었던 접수 화면이 아니라, 정리한 뒤에 연 화면이다
    openWindow('/staff/check?no=1')
    expect(main()).toHaveTextContent(BACK)
    await userEvent.click(within(main()).getByRole('link', { name: '직원 화면으로' }))
    await userEvent.click(within(notice()!).getByRole('button', { name: '닫기' }))
    openWindow('/staff/check?no=1')
    expect(main()).toHaveTextContent('취소한 신청은 되살릴 수 없어요. 다시 도전하려면 볼러가 새로 신청해야 해요.')
  })
})

describe('어제 남은 팀 저절로 정리하기', () => {
  it('다음 날 아침에 켜면 이미 정리되어 있고, 무엇을 정리했는지 맨 위에 알린다', () => {
    vi.setSystemTime(NEXT_MORNING)
    show(FIVE)
    expect(notice()).toHaveTextContent(
      '어제 남은 3팀과 뽑기권 5장을 정리했어요.줄 상품은 그대로 있어요. 밤새 치던 팀이 있으면 되돌려 주세요.',
    )
    expect(within(notice()!).getAllByRole('button').map(text)).toEqual(['되돌리기', '닫기'])
    expect(counts()).toEqual(['접수 대기 0팀', '뽑기 대기 0팀', '상품 지급 1팀', '볼링 중 0팀'])
    // 어제 상품을 두고 간 팀은 날짜로 알아본다
    expect(group('상품 지급')).toEqual(['5번 레인 3개 남음 12월 16일 오후 6:00 신청'])
    expect(button('어제까지 끝난 팀 4팀')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /^끝난 팀/ })).not.toBeInTheDocument()
    // 새 도전은 마감하지 않았으므로 그대로 받는다
    expect(eventState()).not.toHaveTextContent('마감')
    expect(statusOf(saved())).toEqual(['cancelled', 'cancelled', 'cancelled', 'done', 'done'])
  })

  it('어젯밤에 새 도전만 마감하고 갔어도 안내는 똑같다. 정리했다는 말을 두 번 하지 않는다', () => {
    vi.setSystemTime(NEXT_MORNING)
    show({ ...FIVE, joinClosedAt: '2026-12-16T13:00:00.000Z' })
    expect(notice()).toHaveTextContent(
      '어제 남은 3팀과 뽑기권 5장을 정리했어요.줄 상품은 그대로 있어요. 밤새 치던 팀이 있으면 되돌려 주세요.',
    )
  })

  it('밤새 켜 둔 화면은 새벽 6시가 지나면 1분 안에 저절로 정리한다', () => {
    vi.useFakeTimers({ now: new Date('2026-12-17T05:58:30+09:00') })
    show(FIVE)
    act(() => void vi.advanceTimersByTime(60_000))
    expect(counts()).toEqual(['접수 대기 1팀', '뽑기 대기 2팀', '상품 지급 1팀', '볼링 중 2팀'])
    act(() => void vi.advanceTimersByTime(60_000))
    expect(new Date().toISOString()).toBe('2026-12-16T21:00:30.000Z')
    expect(counts()).toEqual(['접수 대기 0팀', '뽑기 대기 0팀', '상품 지급 1팀', '볼링 중 0팀'])
    expect(notice()).toHaveTextContent('어제 남은 3팀과 뽑기권 5장을 정리했어요.')
  })

  it('밤새 영업하면 치고 있는 팀을 취소하지 않고, 3시간 쉰 뒤에 정리한다', () => {
    vi.setSystemTime('2026-12-17T06:30:00+09:00')
    show(bowl(FIVE, 2, 30, '2026-12-17T05:00:00+09:00'))
    expect(notice()).toBeNull()
    expect(counts()).toEqual(['접수 대기 1팀', '뽑기 대기 2팀', '상품 지급 1팀', '볼링 중 3팀'])
    wakeAt('2026-12-17T08:01:00+09:00')
    expect(notice()).toHaveTextContent('어제 남은 4팀과 뽑기권 5장을 정리했어요.')
  })

  it('쉬지 않고 영업하는 곳에서도 낮 12시에는 어제 신청한 팀을 정리하고, 오늘 온 팀은 그대로 둔다', () => {
    const today = ['06:30', '08:30', '10:30'].reduce(
      (s, time, i) => bowl(s, 2, 30 + i, `2026-12-17T${time}:00+09:00`),
      bowl(FIVE, 2, 20, '2026-12-17T04:30:00+09:00'),
    )
    vi.setSystemTime('2026-12-17T11:59:00+09:00')
    show(today)
    expect(notice()).toBeNull()
    wakeAt('2026-12-17T12:00:00+09:00')
    expect(notice()).toHaveTextContent('어제 남은 4팀과 뽑기권 5장을 정리했어요.')
    expect(group('볼링 중')).toEqual(['30번 레인 2명', '31번 레인 2명', '32번 레인 2명'])
  })

  it('밤새 치던 팀이 있어 되돌리면 그대로 돌아오고, 그날은 다시 정리하지 않는다. 다음 날에는 다시 정리한다', async () => {
    vi.setSystemTime(NEXT_MORNING)
    show(FIVE)
    await press('되돌리기')
    expect(screen.getByText('정리한 것을 되돌렸어요.')).toHaveAttribute('role', 'status')
    expect(statusOf(saved())).toEqual(statusOf(FIVE))
    // 어제 신청한 팀이라 날짜를 함께 적는다
    expect(group('볼링 중')).toEqual(['9번 레인 1명 12월 16일 오후 6:00 신청', '12번 레인 2명 12월 16일 오후 6:00 신청'])
    wakeAt('2026-12-17T23:00:00+09:00')
    expect(notice()).toBeNull()
    expect(statusOf(saved())).toEqual(statusOf(FIVE))

    wakeAt('2026-12-18T10:00:00+09:00')
    expect(notice()).toHaveTextContent('어제까지 남은 3팀과 뽑기권 5장을 정리했어요.')
    expect(counts()).toEqual(['접수 대기 0팀', '뽑기 대기 0팀', '상품 지급 1팀', '볼링 중 0팀'])
  })

  it('어제보다 오래된 팀이 하나라도 섞였으면 어제 남은 팀이라고 하지 않는다', () => {
    vi.setSystemTime('2026-12-18T10:00:00+09:00')
    show(bowl(FIVE, 2, 30, '2026-12-17T20:00:00+09:00'))
    expect(notice()).toHaveTextContent('어제까지 남은 4팀과 뽑기권 5장을 정리했어요.')
  })

  it('밤새 영업해 아직 정리하지 않은 새벽에, 어제 아침의 정리 안내가 다시 나오지 않는다', () => {
    const swept = sweepDay(FIVE, Date.parse(NEXT_MORNING))!
    vi.setSystemTime('2026-12-18T06:30:00+09:00')
    show(bowl(swept, 2, 30, '2026-12-18T05:00:00+09:00'))
    expect(group('볼링 중')).toHaveLength(1)
    expect(notice()).toBeNull()
  })

  it('정리한 팀의 레인에 오늘 새 팀이 와서 되돌릴 것이 없으면, 되돌리라고 하지 않고 닫기만 둔다', () => {
    const swept = sweepDay(bowl(OPEN, 2, 17), Date.parse(NEXT_MORNING))!
    vi.setSystemTime('2026-12-17T10:30:00+09:00')
    show(bowl(swept, 3, 17, '2026-12-17T10:20:00+09:00'))
    expect(notice()).toHaveTextContent(/^어제 남은 1팀을 정리했어요\.닫기$/)
  })

  it('안내는 읽고 닫을 수 있다. 정리한 것은 그대로다', async () => {
    vi.setSystemTime(NEXT_MORNING)
    show(FIVE)
    // 정리한 뒤에 화면을 다시 켜도, 저절로 나온 안내가 키보드 위치를 빼앗지 않는다
    openWindow('/staff')
    expect(within(notice()!).getByRole('heading')).not.toHaveFocus()
    await userEvent.click(within(notice()!).getByRole('button', { name: '닫기' }))
    expect(notice()).toBeNull()
    // 누른 버튼이 사라져도 키보드 위치를 잃지 않는다
    expect(message()).toHaveFocus()
    expect(saved().closing).toBeUndefined()
    expect(statusOf(saved())).toEqual(['cancelled', 'cancelled', 'cancelled', 'done', 'done'])
  })

  it('팀만 남았거나 뽑기권만 남았으면 그것만 적는다', () => {
    vi.setSystemTime(NEXT_MORNING)
    show(bowl(join(OPEN, 3), 2, 12))
    expect(notice()).toHaveTextContent('어제 남은 2팀을 정리했어요.')
    show(halfDrawn(OPEN, 5, 3))
    expect(notice()).toHaveTextContent('어제 남은 뽑기권 1장을 정리했어요.')
  })

  it('남은 팀이 없던 다음 날에는 아무 말도 하지 않는다', () => {
    const done = { ...halfDrawn(OPEN, 5, 3) }
    const nothingLeft = { ...done, entries: done.entries.map((e): Entry => ({ ...e, status: 'done', voided: 1 })) }
    vi.setSystemTime(NEXT_MORNING)
    show(nothingLeft)
    expect(notice()).toBeNull()
    expect(group('상품 지급')).toEqual(['5번 레인 3개 남음 12월 16일 오후 6:00 신청'])
  })

  it('볼러용 화면만 켜 두어도 정리한다. 운영자용 화면을 켜면 안내가 나온다', () => {
    vi.setSystemTime(NEXT_MORNING)
    show(FIVE, '/')
    expect(statusOf(saved())).toEqual(['cancelled', 'cancelled', 'cancelled', 'done', 'done'])
    expect(screen.queryByRole('link', { name: '성공 인증하기' })).not.toBeInTheDocument()
    lookAt('operator')
    expect(notice()).toHaveTextContent('어제 남은 3팀과 뽑기권 5장을 정리했어요.')
  })

  it('정리한 것을 저장하지 못했으면 그대로 두었다가 1분 뒤에 다시 한다', () => {
    vi.useFakeTimers({ now: new Date(NEXT_MORNING) })
    expect(saveState(FIVE)).toBe(true)
    const broken = breakStorage()
    openWindow('/staff')
    expect(statusOf(saved())).toEqual(statusOf(FIVE))
    broken.mockRestore()
    act(() => void vi.advanceTimersByTime(60_000))
    expect(statusOf(saved())).toEqual(['cancelled', 'cancelled', 'cancelled', 'done', 'done'])
    expect(notice()).toHaveTextContent('어제 남은 3팀과 뽑기권 5장을 정리했어요.')
  })

  it.each(['되돌리기', '닫기'])("'%s'를 저장하지 못하면 알리고 정리한 채로 둔다. 그 뒤에 저장이 되면 알림을 거둔다", (name) => {
    vi.setSystemTime(NEXT_MORNING)
    show(FIVE)
    const broken = breakStorage()
    fireEvent.click(button(name))
    expect(within(notice()!).getByRole('alert')).toHaveTextContent('저장하지 못했어요.')
    expect(counts()).toEqual(['접수 대기 0팀', '뽑기 대기 0팀', '상품 지급 1팀', '볼링 중 0팀'])
    broken.mockRestore()
    fireEvent.click(button('다시 저장하기'))
    expect(within(notice()!).queryByRole('alert')).not.toBeInTheDocument()
  })
})
