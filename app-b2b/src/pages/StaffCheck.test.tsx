// 볼링 중에 확인받는 히든 미션과, 뽑기 시작한 뒤에 빠진 성공 더하기 [확정 2026-12-29].
// 레인 번호를 눌러 접수하기, 그 레인에 남은 앞 팀 취소하기, 레인 바꾸기 [확정 2026-12-30]. 늦게 온 앞 팀 [제안 2026-12-30].
import { act, fireEvent, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { group } from '../../tests/drive'
import { PRIZES_500, pickLast } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { lookAt, openWindow, sync } from '../../tests/windows'
import {
  acceptEntry,
  addEntry,
  cancelEntry,
  closeResult,
  drawForEntry,
  drawRest,
  judgeAndStart,
  judgeEntry,
  pauseEvent,
  postponeDrawing,
  recordHidden,
  voidTickets,
} from '../domain/entry'
import { cancelOpen } from '../domain/event'
import { givePrizes } from '../domain/payout'
import type { AppState, Entry } from '../domain/types'
import { IN_USE_KEY } from '../storage/inUse'
import { STORAGE_KEY, saveState } from '../storage/store'

beforeEach(() => {
  localStorage.clear()
  vi.spyOn(Math, 'random').mockImplementation(pickLast)
})
afterEach(() => vi.restoreAllMocks())

const OPEN = openEvent(PRIZES_500, { ...SETUP, scoreGuide: '2게임 합계' })
/** 신청하고 접수까지 마친 팀을 더한다. 레인은 화면에 나오지 않는 no 에 10을 더한 것이라, 화면이 no 를 잘못 보여 주면 어긋난다 */
const join = (state: AppState, ...picks: string[][]) => {
  const added = addEntry(state, picks, NOW)!
  return acceptEntry(added, added.entries.at(-1)!.no, added.entries.at(-1)!.no + 10)!
}
/** 11번 레인: 볼러 1은 더블 스타트와 터키, 볼러 2는 끝자리 0. 12번 레인은 혼자 */
const BOWLING = join(join(OPEN, ['double', 'turkey'], ['zero']), [])
/** 두 팀이 치는 동안 3명이 오후 6:08에 신청해 접수를 기다린다. 시계는 오후 6:10에 멈춰 있다 */
const WAITING = addEntry(BOWLING, [['double'], [], ['zero']], '2026-12-16T09:08:00.000Z')!

const show = (state: AppState, path = '/staff/check?no=1') => {
  expect(saveState(state)).toBe(true)
  return openWindow(path)
}
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const entry = (no: number) => saved().entries.find((e) => e.no === no) as Entry
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const lead = () => document.querySelector('.page-lead')
const main = () => screen.getByRole('main')
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => userEvent.click(button(name))
const link = (name: string | RegExp) => userEvent.click(screen.getByRole('link', { name }))
const dialog = () => screen.getByRole('dialog')
/** 창을 연 화면에도 같은 이름의 버튼이 있다 */
const pressInDialog = (name: string) => userEvent.click(within(dialog()).getByRole('button', { name }))
const choose = (name: '통과' | '못 채움') => userEvent.click(screen.getByRole('radio', { name }))
const bar = () => document.querySelector('.action-bar [role="status"]')?.textContent
/** 아래 막대의 장수 계산만. 그 밑의 안내는 bar() 에 함께 있다 */
const sum = () => document.querySelector('.action-bar .action-total')?.textContent
const bowler = (n: number) => screen.getByRole('list', { name: '볼러별 성공 확인' }).children[n - 1] as HTMLElement
const cell = (n: number, name: RegExp) => within(bowler(n)).getByRole('button', { name })
const times = (n: number, name: string) => within(bowler(n)).getByRole('group', { name }).querySelector('output')?.textContent
const breakStorage = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('꽉 참', 'QuotaExceededError')
  })

describe('히든 미션은 성공하는 즉시 확인받는다', () => {
  it('달성 점수를 누르지 않고 히든 미션만 저장하면 볼링 중 그대로고, 볼링을 마친 뒤 눌린 채로 나온다', async () => {
    show(BOWLING)
    expect(lead()).toHaveTextContent('히든 미션은 볼링 중에도 성공하는 대로 저장할 수 있어요.')
    await press('볼러 1 히든 미션')
    await press('퍼펙트 늘리기')
    expect(bar()).toBe('히든 미션 1번 성공달성 점수를 통과하면 뽑기권에 더해요.')
    // 아직 뽑기권이 아니므로 뽑기로 이어지는 버튼이 없다
    expect(screen.queryByRole('button', { name: '인증 확인' })).not.toBeInTheDocument()
    await press('히든 미션 저장하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('11번 레인의 히든 미션 성공을 저장했어요. 달성 점수를 통과하면 뽑기권에 더해요.')).toHaveAttribute('role', 'status')
    expect(entry(1)).toEqual({ ...BOWLING.entries[0], early: { solo: [['perfect'], []], team: [] } })
    // 목록에서도 어느 팀이 히든을 했는지 보인다
    const list = screen.getByRole('region', { name: /^볼링 중/ })
    expect(within(list).getAllByRole('link').map((a) => a.textContent)).toEqual(['11번 레인 2명 히든 1번', '12번 레인 1명'])

    await link(/^11번 레인/)
    // 바꾼 것이 없으면 저장할 것도 없다
    expect(bar()).toBe('달성 점수부터 눌러 주세요.')
    expect(bowler(1)).toHaveTextContent('퍼펙트 1번')
    await choose('통과')
    expect(sum()).toBe('기본 4 + 사이드 0 + 히든 1 = 5장')
    await press('인증 확인')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 5, players: [{ succeeded: ['perfect'] }, { succeeded: [] }] })
  })

  it('잘못 저장했으면 줄여서 다시 저장한다', async () => {
    show(recordHidden(BOWLING, 1, { solo: [[], ['seven-ten']], team: ['two-480'] })!)
    await press('볼러 2 히든 미션')
    await press('칠 텐 줄이기')
    expect(bar()).toContain('히든 미션 1번 성공')
    await press('히든 미션 · 팀')
    await press('2인 480점 이상 줄이기')
    await press('히든 미션 저장하기')
    expect(await screen.findByText('11번 레인에 저장한 히든 미션을 지웠어요.')).toBeInTheDocument()
    expect(entry(1)).toEqual(BOWLING.entries[0])
  })

  it('못 채움이면 히든 미션도 0장이고, 볼링 중으로 되돌리면 저장해 둔 것은 남는다', async () => {
    const kept = recordHidden(BOWLING, 1, { solo: [['perfect'], []], team: [] })!
    show(kept)
    await choose('못 채움')
    expect(bar()).toBe('0장')
    await press('0장으로 끝내기')
    expect(entry(1)).toMatchObject({ status: 'done', awarded: 0 })
    await press('끝난 팀 1팀')
    await link(/^11번 레인/)
    await press('볼링 중으로 되돌리기')
    expect(dialog()).toHaveTextContent('볼링 중에 저장한 히든 미션은 남아요.')
    await pressInDialog('볼링 중으로 되돌리기')
    expect(entry(1)).toEqual(kept.entries[0])
  })

  it('못 채움을 잘못 눌러 끝낸 팀을 다시 열어 통과로 고치면, 볼링 중에 저장해 둔 히든 미션도 함께 센다', async () => {
    const kept = recordHidden(BOWLING, 1, { solo: [['perfect'], []], team: [] })!
    show(judgeEntry(kept, 1, { passed: false, succeeded: [[], []], teamSucceeded: [] })!)
    await choose('통과')
    expect(sum()).toBe('기본 4 + 사이드 0 + 히든 1 = 5장')
  })

  it('저장하지 못하면 화면을 옮기지 않고 알린다', async () => {
    show(BOWLING)
    await press('볼러 1 히든 미션')
    await press('퍼펙트 늘리기')
    breakStorage()
    await press('히든 미션 저장하기')
    expect(title()).toBe('11번 레인 성공 확인 2명 · 오후 6:00')
    expect(bar()).toContain('저장하지 못했어요')
  })

  it('히든 미션이 없는 이벤트와 이미 저장한 팀에서는 볼링 중에 저장하라고 하지 않는다', () => {
    const plain = { ...SETUP, missions: SETUP.missions.filter((m) => m.kind === 'personal') }
    const view = show(join(openEvent(PRIZES_500, plain), ['double']))
    expect(lead()).not.toHaveTextContent('히든')
    view.unmount()
    show(judgeEntry(BOWLING, 1, { passed: true, succeeded: [[], []], teamSucceeded: [] })!)
    expect(lead()).not.toHaveTextContent('히든')
  })
})

describe('다시 연 성공 확인의 안내', () => {
  it('뽑기권을 모두 취소한 팀은 성공을 다시 확인하면 되살아나고, 누르면 바로 뽑는다고 알린다', async () => {
    const judged = judgeEntry(BOWLING, 1, { passed: true, succeeded: [[], []], teamSucceeded: [] })!
    show(voidTickets(judged, 1)!)
    expect(lead()).toHaveTextContent('뽑기권을 모두 취소한 팀이에요. 성공을 다시 확인하면 뽑기권이 되살아나요.')
    expect(bar()).toBe('기본 4 + 사이드 0 = 4장확인하면 볼러용 화면에서 바로 뽑아요.')
    await press('인증 확인')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 4, voided: 0 })
  })

  it('그 레인에서 벌써 다음 팀이 치고 있으면 볼링 중으로 되돌릴 수 없다고 알린다. 다음 팀이 다른 레인이면 되돌릴 수 있다', () => {
    const judged = judgeEntry(WAITING, 1, { passed: true, succeeded: [[], []], teamSucceeded: [] })!
    const view = show(acceptEntry(judged, 3, 11)!)
    expect(screen.getByText('11번 레인에서 다른 팀이 치고 있어 볼링 중으로 되돌릴 수 없어요.')).toBeInTheDocument()
    // 없는 버튼을 누르라고 하지 않는다
    expect(document.body).not.toHaveTextContent('볼링 중으로 되돌리기')
    view.unmount()
    show(acceptEntry(judged, 3, 29)!)
    expect(lead()).toHaveTextContent('아직 볼링을 치는 팀이면 맨 아래 ‘볼링 중으로 되돌리기’를 눌러 주세요.')
    expect(button('볼링 중으로 되돌리기')).toBeInTheDocument()
    expect(screen.queryByText(/되돌릴 수 없어요/)).not.toBeInTheDocument()
  })
})

describe('화면을 켜 둔 사이에 달라진 팀 [제안 2026-12-30]', () => {
  const CHANGED = '그사이 달라진 팀이라 저장하지 못했어요.'

  it.each<[string, string, () => Promise<void>]>([
    ['달성 점수까지 누른', '인증 확인', () => choose('통과')],
    ['못 채웠다고 누른', '0장으로 끝내기', () => choose('못 채움')],
    [
      '히든 미션만 누른',
      '인증 확인',
      async () => {
        await press('볼러 1 히든 미션')
        await press('퍼펙트 늘리기')
        expect(button('히든 미션 저장하기')).toBeInTheDocument()
      },
    ],
  ])('%s 채 밤을 넘겨 저절로 정리된 팀을 저장하려 하면, 저장하지 못했다고 알리고 직원 화면으로 돌아간다', async (_, name, mark) => {
    show(BOWLING)
    await mark()
    vi.setSystemTime('2026-12-17T09:00:00+09:00')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(entry(1).status).toBe('cancelled')
    // 취소된 팀이라 레인을 바꾸거나 되돌릴 것도 없다
    for (const gone of ['레인 바꾸기', '신청 취소', '볼링 중으로 되돌리기'])
      expect(screen.queryByRole('button', { name: gone })).not.toBeInTheDocument()
    const swept = saved()
    await press(name)
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText(CHANGED)).toHaveAttribute('role', 'status')
    expect(saved()).toEqual(swept)
    // 밤새 치던 팀이면 여기서 되돌린다
    expect(button('되돌리기')).toBeInTheDocument()
  })

  const PASS = { passed: true, succeeded: [[], []], teamSucceeded: [] }
  const READY = judgeEntry(BOWLING, 1, PASS)!
  it.each<[string, AppState, string, () => Promise<void>]>([
    ["뽑기 대기 팀의 성공 확인에서 '인증 확인'을", READY, '', () => press('인증 확인')],
    [
      "뽑기 대기 팀의 성공 확인에서 '볼링 중으로 되돌리기'를",
      READY,
      '',
      async () => {
        await press('볼링 중으로 되돌리기')
        await pressInDialog('볼링 중으로 되돌리기')
      },
    ],
    [
      "다음 팀을 접수하며 취소한 앞 팀의 '인증 확인'을",
      acceptEntry(WAITING, 3, 11)!,
      '',
      async () => {
        await choose('통과')
        await press('인증 확인')
      },
    ],
    [
      "이어 뽑기로 한 팀의 '빠진 성공 더하기'를",
      postponeDrawing(drawForEntry(judgeAndStart(BOWLING, 1, PASS)!, NOW)!, 1)!,
      '&add=1',
      async () => {
        await userEvent.click(cell(1, /^터키/))
        await press('1장 더하기')
      },
    ],
  ])('밤을 넘겨 켜 둔 화면에서 %s 눌러도, 저절로 정리한 어제 뽑기권을 되살리지 않는다', async (_, state, add, act_) => {
    show(state, `/staff/check?no=1${add}`)
    vi.setSystemTime('2026-12-17T09:00:00+09:00')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    const swept = saved()
    expect(swept.sweptAt).toBeDefined()
    await act_()
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText(CHANGED)).toHaveAttribute('role', 'status')
    expect(saved()).toEqual(swept)
  })

  it('밤새 영업하는 곳에서 어제 팀을 정리하는 사이에도, 오늘 온 팀은 켜 둔 화면에서 그대로 확인한다', async () => {
    vi.setSystemTime('2026-12-17T11:59:00+09:00')
    // 첫 팀이 온 어젯밤부터 3시간 넘게 쉰 적이 없다. 12번 레인은 오전 9시에 왔다
    const times = ['16T20:30', '16T23:00', '17T01:30', '17T04:00', '17T06:30', '17T09:00'].map((t) => `2026-12-${t}:00+09:00`)
    const night = times.reduce((s, at) => addEntry(s, [[]], at)!, join(OPEN, []))
    show(acceptEntry(night, 7, 12)!, '/staff/check?no=7')
    expect(entry(1).status).toBe('bowling')
    await choose('통과')
    vi.setSystemTime('2026-12-17T12:01:00+09:00')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(entry(1).status).toBe('cancelled')
    await press('인증 확인')
    expect(entry(7)).toMatchObject({ status: 'drawing', awarded: 2 })
  })

  it('저절로 정리한 뒤에 새로 연 화면에서는, 늦게 온 앞 팀도 확인할 수 있다', async () => {
    const late = acceptEntry(WAITING, 3, 11)!
    show(late, '/staff')
    vi.setSystemTime('2026-12-17T09:00:00+09:00')
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    act(() => void openWindow('/staff/check?no=1'))
    await choose('통과')
    await press('인증 확인')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 4 })
  })

  it('히든 미션을 저장하는 순간 이미 취소한 팀이면, 저장했다고 하지 않는다', async () => {
    show(BOWLING)
    await press('볼러 1 히든 미션')
    await press('퍼펙트 늘리기')
    // 다른 창이 막 저장했고, 이 창은 아직 모른다
    const cancelled = cancelEntry(BOWLING, 1)!
    expect(saveState(cancelled)).toBe(true)
    await press('히든 미션 저장하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText(CHANGED)).toHaveAttribute('role', 'status')
    expect(saved()).toEqual(cancelled)
  })

  it('누르는 순간 그 레인에서 다음 팀이 치기 시작했으면, 볼링 중으로 되돌렸다고 하지 않는다', async () => {
    const judged = judgeEntry(WAITING, 1, { passed: true, succeeded: [[], []], teamSucceeded: [] })!
    show(judged)
    await press('볼링 중으로 되돌리기')
    // 볼링 중에 저장해 둔 것이 없으면 남는다는 말도 없다
    expect(dialog()).not.toHaveTextContent('히든')
    // 다른 창이 막 저장했고, 이 창은 아직 모른다
    const taken = acceptEntry(judged, 3, 11)!
    expect(saveState(taken)).toBe(true)
    await pressInDialog('볼링 중으로 되돌리기')
    expect(await screen.findByText(CHANGED)).toHaveAttribute('role', 'status')
    expect(saved()).toEqual(taken)
  })
})

describe('빠진 성공 더하기', () => {
  const START = judgeAndStart(BOWLING, 1, { passed: true, succeeded: [['double', 'perfect'], []], teamSucceeded: [] })!
  /** 6장 중 2장을 뽑았다 */
  const MIDWAY = drawForEntry(drawForEntry(START, NOW)!, NOW)!
  const DONE = closeResult(drawRest(START, NOW)!)

  it('뽑는 중인 팀에게 더하면 볼러용 화면의 남은 뽑기가 바로 늘어난다', async () => {
    show(MIDWAY, '/staff')
    lookAt('bowler')
    expect(document.body).toHaveTextContent('남은 뽑기 4장')
    lookAt('operator')
    await link('빠진 성공 더하기')
    expect(title()).toBe('11번 레인 빠진 성공 더하기 2명 · 오후 6:00')
    expect(lead()).toHaveTextContent('확인할 때 빠뜨린 성공만 눌러 주세요. 더한 뽑기권은 다시 줄일 수 없어요.')
    expect(lead()).toHaveTextContent('미리 고르지 않은 사이드 미션은 더할 수 없어요.')
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()

    // 이미 인정한 것은 켜져 있고 끌 수 없다
    const kept = cell(1, /^더블 스타트/)
    expect(kept).toHaveAccessibleName('더블 스타트 이미 인정')
    expect(kept).toHaveAttribute('aria-disabled', 'true')
    await userEvent.click(kept)
    expect(kept).toHaveAttribute('aria-pressed', 'true')
    // 고르지 않은 미션은 나오지 않는다
    expect(within(bowler(2)).queryByRole('button', { name: /더블 스타트|터키/ })).not.toBeInTheDocument()

    await press('더하기')
    expect(bar()).toContain('더할 성공을 먼저 눌러 주세요.')
    await userEvent.click(cell(1, /^터키/))
    expect(bar()).toBe('남은 4장 + 더하기 1장 = 5장')
    await press('1장 더하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('11번 레인에 뽑기권 1장을 더했어요. 볼러용 화면에서 5장을 뽑아요.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '11번 레인 뽑는 중' })).toHaveTextContent('남은 뽑기 5장 · 2장 뽑음')
    lookAt('bowler')
    expect(document.body).toHaveTextContent('남은 뽑기 5장')
  })

  it('히든 미션은 이미 인정한 횟수 아래로 줄일 수 없다', async () => {
    show(MIDWAY, '/staff/check?no=1&add=1')
    await press('볼러 1 히든 미션')
    expect(times(1, '퍼펙트')).toMatch(/^1/)
    expect(button('퍼펙트 줄이기')).toHaveAttribute('aria-disabled', 'true')
    await press('퍼펙트 늘리기')
    await press('퍼펙트 늘리기')
    expect(bar()).toBe('남은 4장 + 더하기 2장 = 6장')
    await press('퍼펙트 줄이기')
    await press('퍼펙트 줄이기')
    expect(bar()).toBe('빠진 성공을 눌러 주세요.')
    expect(entry(1)).toEqual(MIDWAY.entries[0])
  })

  it('팀의 히든 미션도 이미 인정한 횟수 아래로 줄일 수 없다', async () => {
    const team = judgeAndStart(BOWLING, 1, { passed: true, succeeded: [['double'], []], teamSucceeded: ['two-480'] })!
    show(drawForEntry(team, NOW)!, '/staff/check?no=1&add=1')
    await press('히든 미션 · 팀')
    expect(button('2인 480점 이상 줄이기')).toHaveAttribute('aria-disabled', 'true')
  })

  it("다 뽑고 상품까지 준 팀도 '끝난 팀'에서 더하고, 더하면 바로 이어서 뽑는다", async () => {
    show(givePrizes(DONE, 1, NOW)!, '/staff')
    await press('끝난 팀 1팀')
    await link(/^11번 레인/)
    await link('빠진 성공 더하기')
    await userEvent.click(cell(2, /^끝자리 0/))
    expect(bar()).toBe('남은 0장 + 더하기 1장 = 1장더하면 볼러용 화면에서 바로 뽑아요.')
    await press('1장 더하기')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 7, drawn: 6 })
    expect(saved().draws.every((d) => d.givenAt === NOW)).toBe(true)
    // 뽑기권 안내 없이 남은 장수부터다
    lookAt('bowler')
    expect(title()).toBe('11번 레인 캡슐 뽑기')
    expect(document.body).toHaveTextContent('남은 뽑기 1장')
  })

  it('남은 장수를 취소한 팀은 취소한 것을 빼고 센다. 되살아나는 것처럼 보이지 않게', async () => {
    show(voidTickets(MIDWAY, 1)!, '/staff/check?no=1&add=1')
    await userEvent.click(cell(1, /^터키/))
    expect(sum()).toBe('남은 0장 + 더하기 1장 = 1장')
    await press('1장 더하기')
    expect(await screen.findByText('11번 레인에 뽑기권 1장을 더했어요. 볼러용 화면에서 1장을 뽑아요.')).toBeInTheDocument()
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 7, drawn: 2, voided: 4 })
  })

  it('볼러용 화면을 다른 팀이 쓰거나 이벤트가 멈췄으면 더하기만 하고 뽑기 대기로 간다', async () => {
    const view = show(DONE, '/staff/check?no=1&add=1')
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'choosing' }))
    sync()
    await userEvent.click(cell(1, /^터키/))
    expect(bar()).toContain('볼러용 화면에서 다른 팀이 고르는 중이라 지금은 더하기만 해요. 볼러용 화면이 비면 뽑아요.')
    await press('1장 더하기')
    expect(await screen.findByText('11번 레인에 뽑기권 1장을 더했어요. 뽑기 대기에서 이어서 뽑아 주세요.')).toBeInTheDocument()
    expect(entry(1)).toMatchObject({ status: 'ready', awarded: 7, drawn: 6 })
    view.unmount()

    localStorage.removeItem(IN_USE_KEY)
    show(pauseEvent(DONE)!, '/staff/check?no=1&add=1')
    await userEvent.click(cell(1, /^터키/))
    expect(bar()).toContain('이벤트가 멈춰 있어 지금은 더하기만 해요. 다시 시작한 뒤에 뽑아요.')
    await press('1장 더하기')
    expect(entry(1).status).toBe('ready')
  })

  it('이어서 뽑기를 누르는 순간 다른 팀이 인증을 기다리기 시작했으면 시작하지 않는다', async () => {
    show(postponeDrawing(MIDWAY, 1)!)
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 2 }))
    await press('4장 이어서 뽑기')
    expect(entry(1).status).toBe('ready')
  })

  it('뽑기 대기로 옮긴 팀과 상품 지급에서도 갈 수 있다', async () => {
    show(postponeDrawing(MIDWAY, 1)!, '/staff/check?no=1')
    expect(screen.getByRole('link', { name: '빠진 성공 더하기' })).toBeInTheDocument()
    act(() => void openWindow('/staff/prizes?no=1'))
    await link('빠진 성공 더하기')
    expect(title()).toBe('11번 레인 빠진 성공 더하기 2명 · 오후 6:00')
  })

  it('첫 뽑기 전이거나 더할 것이 없는 팀에는 나오지 않고, 주소로 열어도 원래 화면이다', () => {
    const view = show(START, '/staff')
    expect(screen.queryByRole('link', { name: '빠진 성공 더하기' })).not.toBeInTheDocument()
    view.unmount()
    show(BOWLING, '/staff/check?no=1&add=1')
    expect(title()).toBe('11번 레인 성공 확인 2명 · 오후 6:00')
    expect(screen.getByRole('radio', { name: '통과' })).toBeInTheDocument()
  })

  it('저장하지 못하면 화면을 옮기지 않고 알린다', async () => {
    show(MIDWAY, '/staff/check?no=1&add=1')
    await userEvent.click(cell(1, /^터키/))
    const broken = breakStorage()
    await press('1장 더하기')
    expect(title()).toBe('11번 레인 빠진 성공 더하기 2명 · 오후 6:00')
    expect(bar()).toContain('저장하지 못했어요')
    broken.mockRestore()
    await press('다시 저장하기')
    expect(bar()).not.toContain('저장하지 못했어요')
  })
})

describe('레인 번호를 눌러 접수하기 [확정 2026-12-30]', () => {
  const ACCEPT = '/staff/check?no=3'

  it('레인 버튼은 사장님이 적은 레인 수만큼 나오고, 볼링 중인 팀이 있는 레인에는 그렇다고 적는다. 레인을 둘 이상 쓰는 팀은 가장 낮은 번호를 누르게 한다', () => {
    // 11번 레인의 팀은 볼링을 마쳤으므로 그 레인은 비었다
    const state = judgeEntry(WAITING, 1, { passed: true, succeeded: [[], []], teamSucceeded: [] })!
    show({ ...state, setup: { ...state.setup, lanes: 24 } }, ACCEPT)
    const lanes = within(screen.getByRole('list', { name: '레인 번호' })).getAllByRole('button')
    expect(lanes.map((b) => b.getAttribute('aria-label'))).toEqual(
      Array.from({ length: 24 }, (_, i) => (i + 1 === 12 ? '12번 레인 볼링 중' : `${i + 1}번 레인`)),
    )
    // 적을 것이 없으면 빈 줄도 두지 않는다. 번호가 위로 밀려 보인다
    expect(lanes[10].innerHTML).toBe('<strong>11</strong>')
    expect(lanes[11]).toHaveTextContent(/^12볼링 중$/)
    expect(screen.getByText('레인을 둘 이상 쓰는 팀은 가장 낮은 번호를 눌러 주세요.')).toBeInTheDocument()
  })

  it("레인을 누르지 않고 '접수하기'를 누르면 먼저 누르라고 알리고 첫 레인 버튼으로 데려간다. 접수하지 않는다", async () => {
    show(WAITING, ACCEPT)
    expect(title()).toBe('접수 3명 · 오후 6:08')
    expect(bar()).toBe('레인 번호를 눌러 주세요.')
    await press('접수하기')
    expect(bar()).toBe('레인 번호를 눌러 주세요.레인 번호를 먼저 눌러야 접수할 수 있어요.')
    expect(button('1번 레인')).toHaveFocus()
    expect(title()).toBe('접수 3명 · 오후 6:08')
    expect(saved()).toEqual(WAITING)
    // 누르면 안내를 거두고, 고른 레인에 앞 팀이 있는지 알린다
    await press('12번 레인 볼링 중')
    expect(bar()).toBe('12번 레인앞 팀이 남아 있어요.')
    await press('29번 레인')
    expect(bar()).toBe('29번 레인')
  })

  it('누른 레인이 막대에 보이고, 접수하면 그 레인으로 저장한 뒤 직원 화면이 알린다', async () => {
    show(WAITING, ACCEPT)
    // 볼링 중이라고 적힌 레인도 막지 않는다. 말없이 돌아간 팀일 수 있다
    await press('12번 레인 볼링 중')
    expect(button('12번 레인 볼링 중')).toHaveAttribute('aria-pressed', 'true')
    expect(bar()).toBe('12번 레인앞 팀이 남아 있어요.')
    await press('29번 레인')
    expect(button('12번 레인 볼링 중')).toHaveAttribute('aria-pressed', 'false')
    expect(button('29번 레인')).toHaveAttribute('aria-pressed', 'true')
    expect(bar()).toBe('29번 레인')

    await press('접수하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('29번 레인에 접수했어요.')).toHaveAttribute('role', 'status')
    // 취소한 앞 팀이 없으면 되돌릴 것도 없다. 레인을 잘못 눌렀으면 '레인 바꾸기'로 고친다
    expect(screen.queryByRole('button', { name: '접수 되돌리기' })).not.toBeInTheDocument()
    const [first, second, third] = WAITING.entries
    expect(saved()).toEqual({ ...WAITING, entries: [first, second, { ...third, status: 'bowling', lane: 29 }] })
    expect([...group('볼링 중')]).toEqual([
      ['11번 레인', '2명'],
      ['12번 레인', '1명'],
      ['29번 레인', '3명'],
    ])
  })

  it('저장하지 못하면 접수하지 않고 알린다. 누른 레인은 그대로라, 다시 저장한 뒤 이어서 접수한다', async () => {
    show(WAITING, ACCEPT)
    await press('29번 레인')
    const broken = breakStorage()
    await press('접수하기')
    expect(title()).toBe('접수 3명 · 오후 6:08')
    expect(bar()).toBe('29번 레인저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.')
    expect(saved()).toEqual(WAITING)
    broken.mockRestore()
    await press('다시 저장하기')
    expect(bar()).toBe('29번 레인')
    await press('접수하기')
    expect(await screen.findByText('29번 레인에 접수했어요.')).toBeInTheDocument()
    expect(entry(3)).toEqual({ ...WAITING.entries[2], status: 'bowling', lane: 29 })
  })

  it('누르는 순간 이미 접수한 신청이면 레인을 덮어쓰지 않고 알린다', async () => {
    show(WAITING, ACCEPT)
    await press('29번 레인')
    const accepted = acceptEntry(WAITING, 3, 33)!
    localStorage.setItem(STORAGE_KEY, JSON.stringify(accepted))
    await press('접수하기')
    expect(await screen.findByText('그사이 접수하거나 취소한 신청이에요.')).toBeInTheDocument()
    expect(saved()).toEqual(accepted)
  })

  it('한 테이블(11·12번 레인)을 두 팀이 나눠 써도 저마다 자기 레인 번호로 접수하고 부른다. 묻는 창도, 신청한 시각도 없다 [확정 2026-12-30]', async () => {
    const one = join(OPEN, ['double'], [])
    show(addEntry(one, [['zero']], NOW)!, '/staff/check?no=2')
    await press('12번 레인')
    expect(bar()).toBe('12번 레인')
    await press('접수하기')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(await screen.findByText('12번 레인에 접수했어요.')).toBeInTheDocument()
    expect(entry(1)).toEqual(one.entries[0])
    const list = screen.getByRole('region', { name: /^볼링 중/ })
    expect(within(list).getAllByRole('link').map((a) => a.textContent)).toEqual(['11번 레인 2명', '12번 레인 1명'])
  })

  it('레인 수를 적지 않고 연 이벤트면 레인을 고를 수 없는 까닭과, 레인 수를 적으러 가는 길을 보여 준다', async () => {
    // 2026-12-30 전에 연 이벤트에는 레인 수가 없다
    const old = addEntry({ ...OPEN, setup: { ...OPEN.setup, lanes: 0 } }, [['double'], []], NOW)!
    show(old)
    expect(title()).toBe('접수 2명 · 오후 6:00')
    expect(screen.getByText('레인 수를 적어야 레인을 고를 수 있어요.')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: '레인 번호' })).not.toBeInTheDocument()
    // 없는 레인 버튼을 누르라고 하지 않는다
    expect(lead()).toHaveTextContent('레인 수를 적고 돌아와서 접수해 주세요.')
    expect(bar()).toBe('레인 수를 적어 주세요.')
    expect(document.body).not.toHaveTextContent('번호를 눌러 주세요')
    await press('접수하기')
    expect(bar()).toBe('레인 수를 적어 주세요.레인 수를 먼저 적어야 접수할 수 있어요.')
    expect(screen.getByRole('link', { name: '레인 수 적기' })).toHaveFocus()
    expect(saved()).toEqual(old)

    // 이벤트를 연 채로 적고 돌아오면 바로 접수할 수 있다
    await link('레인 수 적기')
    await userEvent.type(screen.getByRole('textbox', { name: '레인 수' }), '24')
    await press('직원 화면으로')
    await link(/^2명/)
    await press('24번 레인')
    await press('접수하기')
    expect(entry(1)).toMatchObject({ status: 'bowling', lane: 24 })
  })

  it('열기를 취소하고 레인 수를 고치던 중이라 쓸 수 없는 수이면, 레인 버튼을 늘어놓지 않는다', () => {
    const canceled = cancelOpen(addEntry(OPEN, [['double'], []], NOW)!)!
    show({ ...canceled, setup: { ...canceled.setup, lanes: 1000 } })
    expect(screen.getByText('레인 수를 적어야 레인을 고를 수 있어요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /번 레인/ })).not.toBeInTheDocument()
  })
})

describe('그 레인에 앞 팀이 볼링 중으로 남아 있을 때 [확정 2026-12-30]', () => {
  /** 앞 팀(오후 6:00에 신청한 2명)이 치는 11번 레인에 3명을 접수하려고 한다 */
  const ask = async (state: AppState = WAITING) => {
    show(state, '/staff/check?no=3')
    await press('11번 레인 볼링 중')
    await press('접수하기')
    return screen.getByRole('dialog', { name: '11번 레인에 앞 팀이 남아 있어요' })
  }

  const HIDDEN = recordHidden(WAITING, 1, { solo: [['perfect'], ['seven-ten']], team: ['two-480'] })!
  it.each<[string, string, AppState, string]>([
    ['10분 전에 신청한 팀', '18:10:00', WAITING, '접수하면 앞 팀은 취소돼요.'],
    [
      '신청한 지 10분이 안 된 팀',
      '18:09:59',
      WAITING,
      '조금 전에 신청했으니 아직 치고 있을 거예요. 두 팀의 레인 번호를 다시 확인해 주세요. 접수하면 앞 팀은 취소돼요.',
    ],
    // 히든 미션에 성공한 팀은 뽑기권을 더 받을 팀이다. 취소하기 전에 알아보게 한다
    ['볼링 중에 히든 미션을 저장한 팀', '18:10:00', HIDDEN, '볼링 중에 저장한 히든 미션 성공이 3번 있어요. 접수하면 앞 팀은 취소돼요.'],
    [
      '히든 미션을 저장했고 신청한 지 10분이 안 된 팀',
      '18:09:59',
      HIDDEN,
      '조금 전에 신청했으니 아직 치고 있을 거예요. 두 팀의 레인 번호를 다시 확인해 주세요. 볼링 중에 저장한 히든 미션 성공이 3번 있어요. 접수하면 앞 팀은 취소돼요.',
    ],
  ])('%s이면, 언제 신청한 몇 명이고 어떻게 되는지 창으로 먼저 알린다', async (_, now, state, text) => {
    vi.setSystemTime(`2026-12-16T${now}+09:00`)
    const sheet = await ask(state)
    expect(within(sheet).getByText(`오후 6:00에 신청한 2명이에요. ${text}`)).toBeInTheDocument()
    expect(within(sheet).getAllByRole('button').map((b) => b.textContent)).toEqual(['접수하기', '레인 바꾸기'])
    expect(within(sheet).getByRole('link', { name: '앞 팀 먼저 확인하기' })).toBeInTheDocument()
    expect(saved()).toEqual(state)
  })

  it("'레인 바꾸기'를 누르면 접수하지 않고 창만 닫힌다. 다른 레인에 접수하면 앞 팀은 그대로 친다", async () => {
    await ask()
    await pressInDialog('레인 바꾸기')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(title()).toBe('접수 3명 · 오후 6:08')
    expect(saved()).toEqual(WAITING)
    await press('29번 레인')
    await press('접수하기')
    expect(await screen.findByText('29번 레인에 접수했어요.')).toBeInTheDocument()
    expect(entry(1)).toEqual(WAITING.entries[0])
    expect(entry(3)).toMatchObject({ status: 'bowling', lane: 29 })
  })

  it("'앞 팀 먼저 확인하기'를 누르면 앞 팀의 성공 확인으로 간다. 두 팀은 그대로다 [제안]", async () => {
    await ask()
    await link('앞 팀 먼저 확인하기')
    expect(title()).toBe('11번 레인 성공 확인 2명 · 오후 6:00')
    expect(saved()).toEqual(WAITING)
  })

  it("창에서 '접수하기'를 누르면 앞 팀을 취소하고 접수한다. 잘못 눌렀으면 결과 옆에서 되돌린다", async () => {
    await ask()
    await pressInDialog('접수하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('11번 레인에 접수하고, 오후 6:00에 신청한 2명은 취소했어요.')).toHaveAttribute('role', 'status')
    const [before, other, next] = WAITING.entries
    expect(saved().entries).toEqual([
      { ...before, status: 'cancelled', replacedBy: 3 },
      other,
      { ...next, status: 'bowling', lane: 11 },
    ])
    expect([...group('볼링 중')]).toEqual([
      ['11번 레인', '3명'],
      ['12번 레인', '1명'],
    ])
    await press('접수 되돌리기')
    expect(screen.getByRole('status')).toHaveTextContent('접수를 되돌렸어요. 앞 팀도 볼링 중으로 돌아갔어요.')
    expect(saved()).toEqual(WAITING)
  })

  it('앞 팀이 볼러용 화면에서 인증을 기다리고 있으면 접수할 수 없고, 먼저 확인하게 한다 [제안]', async () => {
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 1 }))
    const sheet = await ask()
    expect(
      within(sheet).getByText('오후 6:00에 신청한 2명이에요. 지금 볼러용 화면에서 인증을 기다리고 있어요. 먼저 확인해 주세요.'),
    ).toBeInTheDocument()
    expect(within(sheet).queryByRole('button', { name: '접수하기' })).not.toBeInTheDocument()
    await link('앞 팀 먼저 확인하기')
    expect(title()).toBe('11번 레인 성공 확인 2명 · 오후 6:00')
  })

  it('다른 레인의 팀이 인증을 기다리는 동안에도, 말없이 돌아간 앞 팀을 취소하고 접수할 수 있다', async () => {
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 2 }))
    await ask()
    await pressInDialog('접수하기')
    expect(title()).toBe('직원 화면')
    expect(entry(1).status).toBe('cancelled')
    expect(entry(3)).toMatchObject({ status: 'bowling', lane: 11 })
  })

  it('저장하지 못하면 접수하지도, 앞 팀을 취소하지도 않고 알린다', async () => {
    await ask()
    const broken = breakStorage()
    await pressInDialog('접수하기')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(title()).toBe('접수 3명 · 오후 6:08')
    expect(bar()).toBe('11번 레인저장하지 못했어요. 화면 위의 ‘다시 저장하기’를 누른 뒤 다시 해 주세요.')
    // 창이 닫히며 누른 버튼이 사라졌으므로, 키보드 위치는 창을 연 버튼으로 돌아간다
    expect(button('접수하기')).toHaveFocus()
    expect(saved()).toEqual(WAITING)
    broken.mockRestore()
    await press('다시 저장하기')
    expect(bar()).toBe('11번 레인앞 팀이 남아 있어요.')
  })
})

describe('신청 취소', () => {
  it.each<[string, AppState, string]>([
    ['새 도전을 받고 있으면', BOWLING, '취소한 신청은 되살릴 수 없어요. 다시 도전하려면 볼러가 새로 신청해야 해요.'],
    [
      '새 도전을 마감했으면',
      { ...BOWLING, joinClosedAt: NOW },
      '취소한 신청은 되살릴 수 없어요. 새 도전을 마감해 다시 신청할 수도 없어요.',
    ],
  ])('%s, 취소하면 어떻게 되는지 그에 맞게 알린다', async (_, state, note) => {
    const view = show(state)
    await press('신청 취소')
    expect(within(dialog()).getByText(note)).toBeInTheDocument()
    view.unmount()
    // 이미 취소한 팀을 주소로 열었을 때도 같다
    show(cancelEntry(state, 1)!)
    expect(lead()).toHaveTextContent(note)
  })
})

describe('레인 바꾸기 [확정 2026-12-30]', () => {
  const openLanes = async () => {
    await press('레인 바꾸기')
    return screen.getByRole('dialog', { name: '몇 번 레인으로 바꿀까요?' })
  }
  /** 레인을 누르면 어떻게 되는지 창에 나오는 글 */
  const told = () => within(dialog()).getByRole('status').textContent
  /** 바꾸는 버튼. 바꿀 수 없으면 없다 */
  const moves = () => within(dialog()).queryAllByRole('button', { name: /^(서로 )?바꾸기$/ }).map((b) => b.textContent)

  it('빈 레인으로 옮기면 레인만 바뀌고, 고른 미션과 달성 점수, 저장해 둔 히든 미션은 그대로다', async () => {
    const state = recordHidden(BOWLING, 1, { solo: [['perfect'], []], team: [] })!
    show(state)
    await openLanes()
    // 지금 레인은 누를 수 없다
    await press('11번 레인 지금')
    expect(button('11번 레인 지금')).toHaveAttribute('aria-disabled', 'true')
    expect(button('11번 레인 지금')).toHaveAttribute('aria-pressed', 'false')
    expect(told()).toBe('')
    expect(moves()).toEqual([])

    await press('29번 레인')
    expect(told()).toBe('29번 레인으로 바꿔요. 고른 미션과 달성 점수는 그대로예요.')
    expect(moves()).toEqual(['바꾸기'])
    await pressInDialog('바꾸기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('11번 레인을 29번 레인으로 바꿨어요.')).toHaveAttribute('role', 'status')
    const [moved, other] = state.entries
    expect(saved()).toEqual({ ...state, entries: [{ ...moved, lane: 29 }, other] })

    await link(/^29번 레인/)
    expect(title()).toBe('29번 레인 성공 확인 2명 · 오후 6:00')
    expect(document.querySelector('#check-score-rule')).toHaveTextContent(/^700점 이상 팀 2게임 합계 1인당 350점 × 2명$/)
    await choose('통과')
    await userEvent.click(cell(1, /^터키$/))
    expect(sum()).toBe('기본 4 + 사이드 1 + 히든 1 = 6장')
  })

  it('다른 팀이 치는 레인을 누르면 누가 치고 있는지 알리고, 두 팀의 레인을 서로 바꾼다 [제안]', async () => {
    show(BOWLING)
    const sheet = await openLanes()
    await press('12번 레인 볼링 중')
    expect(told()).toBe(
      '오후 6:00에 신청한 1명이 12번 레인에서 치고 있어요. 두 팀의 레인을 서로 바꿔요. 볼링을 마치고 온 팀이면 먼저 확인해 주세요.',
    )
    expect(within(sheet).getByRole('link', { name: '그 팀 먼저 확인하기' })).toBeInTheDocument()
    expect(moves()).toEqual(['서로 바꾸기'])
    await pressInDialog('서로 바꾸기')
    expect(await screen.findByText('11번 레인과 12번 레인을 서로 바꿨어요.')).toHaveAttribute('role', 'status')
    const [two, alone] = BOWLING.entries
    expect(saved()).toEqual({ ...BOWLING, entries: [{ ...two, lane: 12 }, { ...alone, lane: 11 }] })
    expect([...group('볼링 중')]).toEqual([
      ['11번 레인', '1명'],
      ['12번 레인', '2명'],
    ])
  })

  it('그 레인의 팀이 볼러용 화면에서 인증을 기다리고 있으면 바꾸지 않고, 먼저 확인하게 한다 [제안]', async () => {
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'claim', no: 2 }))
    show(BOWLING)
    await openLanes()
    await press('12번 레인 볼링 중')
    expect(told()).toBe('오후 6:00에 신청한 1명이 볼러용 화면에서 인증을 기다리고 있어요. 먼저 확인해 주세요.')
    expect(moves()).toEqual([])
    await link('그 팀 먼저 확인하기')
    expect(title()).toBe('12번 레인 성공 확인 1명 · 오후 6:00')
    expect(saved()).toEqual(BOWLING)
  })

  it('2026-12-30 전에 접수해 레인이 없는 팀에는 레인을 정해 준다. 다른 팀이 치는 레인은 정할 수 없다 [제안]', async () => {
    const [{ lane: _, ...old }, other] = BOWLING.entries
    show({ ...BOWLING, entries: [old, other] })
    expect(title()).toBe('성공 확인 2명 · 오후 6:00')
    await openLanes()
    await press('12번 레인 볼링 중')
    expect(told()).toBe('오후 6:00에 신청한 1명이 12번 레인에서 치고 있어요. 다른 레인을 눌러 주세요.')
    expect(moves()).toEqual([])
    await press('33번 레인')
    await pressInDialog('바꾸기')
    expect(await screen.findByText('33번 레인으로 정했어요.')).toHaveAttribute('role', 'status')
    expect(saved().entries).toEqual([{ ...old, lane: 33 }, other])
  })

  it("'닫기'를 누르거나 저장하지 못하면 레인은 그대로다", async () => {
    show(BOWLING)
    await openLanes()
    // '레인 바꾸기'를 빨리 두 번 누르면 두 번째가 막 뜬 창의 레인에 닿는다
    fireEvent.click(button('29번 레인'), { detail: 2 })
    expect(told()).toBe('')
    await press('29번 레인')
    await pressInDialog('닫기')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(saved()).toEqual(BOWLING)

    // 다시 열면 앞에서 누른 레인이 남아 있지 않다
    await openLanes()
    expect(told()).toBe('')
    await press('29번 레인')
    const broken = breakStorage()
    await pressInDialog('바꾸기')
    expect(title()).toBe('11번 레인 성공 확인 2명 · 오후 6:00')
    // '다시 저장하기'는 화면 위에 있으므로 창을 닫고 알린다
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(within(main()).getByRole('alert')).toHaveTextContent('저장하지 못했어요. 화면 위의')
    expect(saved()).toEqual(BOWLING)
    // 다시 고르는 동안에는 앞에서 저장하지 못했다는 말을 거둔다
    await openLanes()
    expect(document.querySelector('.field-error')).toBeNull()
    await press('29번 레인')
    await pressInDialog('바꾸기')
    expect(within(main()).getByRole('alert')).toHaveTextContent('저장하지 못했어요. 화면 위의')
    broken.mockRestore()
    await press('다시 저장하기')
    expect(within(main()).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('누르는 순간 그 팀이 볼링 중이 아니면 바꿨다고 하지 않는다', async () => {
    show(BOWLING)
    await openLanes()
    await press('29번 레인')
    // 다른 창이 막 정리했고, 이 창은 아직 모른다
    const cancelled = cancelEntry(BOWLING, 1)!
    expect(saveState(cancelled)).toBe(true)
    await pressInDialog('바꾸기')
    expect(await screen.findByText('그사이 달라진 팀이라 저장하지 못했어요.')).toHaveAttribute('role', 'status')
    expect(saved()).toEqual(cancelled)
  })
})

describe('다음 팀을 접수하며 취소한 앞 팀이 늦게 왔을 때 [제안 2026-12-30]', () => {
  it("새 팀의 성공 확인에서 '앞 팀 확인하기'로 가서 확인하면 앞 팀이 뽑고, 새 팀은 그대로 친다", async () => {
    const state = acceptEntry(WAITING, 3, 11)!
    show(state, '/staff/check?no=3')
    expect(title()).toBe('11번 레인 성공 확인 3명 · 오후 6:08')
    expect(button('레인 바꾸기')).toBeInTheDocument()
    expect(button('신청 취소')).toBeInTheDocument()
    expect(
      within(screen.getByRole('region', { name: '앞 팀' })).getByText(
        '지금 온 팀이 오후 6:00에 신청한 2명이면 ‘앞 팀 확인하기’를 눌러 주세요. 이 팀을 접수하면서 취소한 팀이에요.',
      ),
    ).toBeInTheDocument()

    await link('앞 팀 확인하기')
    expect(title()).toBe('11번 레인 성공 확인 2명 · 오후 6:00')
    expect(lead()).toHaveTextContent(/^다음 팀을 접수하면서 취소한 팀이에요\. 볼링을 마치고 왔으면 포스기를 보고 눌러 주세요\./)
    // 이미 취소한 팀이라 레인을 바꾸거나 되돌릴 것이 없다. 되돌릴 수 없다는 말도 꺼내지 않는다
    expect(screen.queryByRole('button', { name: /^(레인 바꾸기|신청 취소|볼링 중으로 되돌리기)$/ })).not.toBeInTheDocument()
    expect(screen.queryByText(/되돌릴 수 없어요/)).not.toBeInTheDocument()

    await choose('통과')
    await userEvent.click(cell(1, /^더블 스타트$/))
    expect(sum()).toBe('기본 4 + 사이드 1 = 5장')
    await press('인증 확인')
    expect(title()).toBe('직원 화면')
    expect(
      await screen.findByText('11번 레인(오후 6:00 신청)의 인증을 확인했어요. 볼러용 화면에서 5장을 뽑아요.'),
    ).toHaveAttribute('role', 'status')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 5, lane: 11 })
    expect(entry(3)).toEqual(state.entries[2])
    expect([...group('볼링 중')]).toEqual([
      ['11번 레인(오후 6:08 신청)', '3명'],
      ['12번 레인', '1명'],
    ])

    // 확인을 마쳤으므로 새 팀의 화면에 앞 팀 안내가 더 나오지 않는다
    await link(/^11번 레인/)
    expect(title()).toBe('11번 레인 성공 확인 3명 · 오후 6:08')
    expect(screen.queryByRole('region', { name: '앞 팀' })).not.toBeInTheDocument()
  })

  it('앞 팀을 취소하지 않고 접수한 팀에는 앞 팀 안내가 없다', () => {
    show(acceptEntry(WAITING, 3, 29)!, '/staff/check?no=3')
    expect(title()).toBe('29번 레인 성공 확인 3명 · 오후 6:08')
    expect(screen.queryByRole('region', { name: '앞 팀' })).not.toBeInTheDocument()
  })
})
