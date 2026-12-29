// 볼링 중에 확인받는 히든 미션과, 뽑기 시작한 뒤에 빠진 성공 더하기 [확정 2026-12-29].
import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_500, pickLast } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { lookAt, openWindow, sync } from '../../tests/windows'
import {
  acceptEntry,
  addEntry,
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
const join = (state: AppState, ...picks: string[][]) => {
  const added = addEntry(state, picks, NOW)!
  return acceptEntry(added, added.entries.at(-1)!.no)!
}
/** 1번: 볼러 1은 더블 스타트와 터키, 볼러 2는 끝자리 0. 2번은 혼자 */
const BOWLING = join(join(OPEN, ['double', 'turkey'], ['zero']), [])

const show = (state: AppState, path = '/staff/check?no=1') => {
  expect(saveState(state)).toBe(true)
  return openWindow(path)
}
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const entry = (no: number) => saved().entries.find((e) => e.no === no) as Entry
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const lead = () => document.querySelector('.page-lead')
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => userEvent.click(button(name))
const link = (name: string | RegExp) => userEvent.click(screen.getByRole('link', { name }))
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
    expect(await screen.findByText('1번의 히든 미션 성공을 저장했어요. 달성 점수를 통과하면 뽑기권에 더해요.')).toHaveAttribute('role', 'status')
    expect(entry(1)).toEqual({ ...BOWLING.entries[0], early: { solo: [['perfect'], []], team: [] } })
    // 목록에서도 어느 팀이 히든을 했는지 보인다
    const list = screen.getByRole('region', { name: /^볼링 중/ })
    expect(within(list).getAllByRole('link').map((a) => a.textContent)).toEqual(['1번 2명 히든 1번', '2번 1명'])

    await link(/^1번/)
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
    expect(await screen.findByText('1번에 저장한 히든 미션을 지웠어요.')).toBeInTheDocument()
    expect(entry(1)).toEqual(BOWLING.entries[0])
  })

  it('못 채움이면 히든 미션도 0장이고, 볼링 중으로 되돌리면 저장해 둔 것은 남는다', async () => {
    const kept = recordHidden(BOWLING, 1, { solo: [['perfect'], []], team: [] })!
    show(kept)
    await choose('못 채움')
    expect(bar()).toBe('0장')
    await press('0장으로 끝내기')
    expect(entry(1)).toMatchObject({ status: 'done', awarded: 0 })
    await press('끝난 번호 1개')
    await link(/^1번/)
    await press('볼링 중으로 되돌리기')
    expect(screen.getByRole('dialog')).toHaveTextContent('볼링 중에 저장한 히든 미션은 남아요.')
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '볼링 중으로 되돌리기' }))
    expect(entry(1)).toEqual(kept.entries[0])
  })

  it('못 채움을 잘못 눌러 끝낸 번호를 다시 열어 통과로 고치면, 볼링 중에 저장해 둔 히든 미션도 함께 센다', async () => {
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
    expect(title()).toBe('1번 성공 확인 2명')
    expect(bar()).toContain('저장하지 못했어요')
  })

  it('히든 미션이 없는 이벤트와 이미 저장한 번호에서는 볼링 중에 저장하라고 하지 않는다', () => {
    const plain = { ...SETUP, missions: SETUP.missions.filter((m) => m.kind === 'personal') }
    const view = show(join(openEvent(PRIZES_500, plain), ['double']))
    expect(lead()).not.toHaveTextContent('히든')
    view.unmount()
    show(judgeEntry(BOWLING, 1, { passed: true, succeeded: [[], []], teamSucceeded: [] })!)
    expect(lead()).not.toHaveTextContent('히든')
  })
})

describe('다시 연 성공 확인의 안내', () => {
  it('뽑기권을 모두 취소한 번호는 성공을 다시 확인하면 되살아나고, 누르면 바로 뽑는다고 알린다', async () => {
    const judged = judgeEntry(BOWLING, 1, { passed: true, succeeded: [[], []], teamSucceeded: [] })!
    show(voidTickets(judged, 1)!)
    expect(lead()).toHaveTextContent('뽑기권을 모두 취소한 번호예요. 성공을 다시 확인하면 뽑기권이 되살아나요.')
    expect(bar()).toBe('기본 4 + 사이드 0 = 4장확인하면 볼러용 화면에서 바로 뽑아요.')
    await press('인증 확인')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 4, voided: 0 })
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
    expect(title()).toBe('1번 빠진 성공 더하기 2명')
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
    expect(await screen.findByText('1번에 뽑기권 1장을 더했어요. 볼러용 화면에서 5장을 뽑아요.')).toBeInTheDocument()
    expect(screen.getByRole('region', { name: '1번 뽑는 중' })).toHaveTextContent('남은 뽑기 5장 · 2장 뽑음')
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

  it('다 뽑고 상품까지 준 번호도 끝난 번호에서 더하고, 더하면 바로 이어서 뽑는다', async () => {
    show(givePrizes(DONE, 1, NOW)!, '/staff')
    await press('끝난 번호 1개')
    await link(/^1번/)
    await link('빠진 성공 더하기')
    await userEvent.click(cell(2, /^끝자리 0/))
    expect(bar()).toBe('남은 0장 + 더하기 1장 = 1장더하면 볼러용 화면에서 바로 뽑아요.')
    await press('1장 더하기')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 7, drawn: 6 })
    expect(saved().draws.every((d) => d.givenAt === NOW)).toBe(true)
    // 뽑기권 안내 없이 남은 장수부터다
    lookAt('bowler')
    expect(title()).toBe('1번 캡슐 뽑기')
    expect(document.body).toHaveTextContent('남은 뽑기 1장')
  })

  it('남은 장수를 취소한 번호는 취소한 것을 빼고 센다. 되살아나는 것처럼 보이지 않게', async () => {
    show(voidTickets(MIDWAY, 1)!, '/staff/check?no=1&add=1')
    await userEvent.click(cell(1, /^터키/))
    expect(sum()).toBe('남은 0장 + 더하기 1장 = 1장')
    await press('1장 더하기')
    expect(await screen.findByText('1번에 뽑기권 1장을 더했어요. 볼러용 화면에서 1장을 뽑아요.')).toBeInTheDocument()
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 7, drawn: 2, voided: 4 })
  })

  it('볼러용 화면을 다른 팀이 쓰거나 이벤트가 멈췄으면 더하기만 하고 뽑기 대기로 간다', async () => {
    const view = show(DONE, '/staff/check?no=1&add=1')
    localStorage.setItem(IN_USE_KEY, JSON.stringify({ at: 'choosing' }))
    sync()
    await userEvent.click(cell(1, /^터키/))
    expect(bar()).toContain('볼러용 화면에서 다른 팀이 고르는 중이라 지금은 더하기만 해요. 볼러용 화면이 비면 뽑아요.')
    await press('1장 더하기')
    expect(await screen.findByText('1번에 뽑기권 1장을 더했어요. 뽑기 대기에서 이어서 뽑아 주세요.')).toBeInTheDocument()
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

  it('뽑기 대기로 옮긴 번호와 상품 지급에서도 갈 수 있다', async () => {
    show(postponeDrawing(MIDWAY, 1)!, '/staff/check?no=1')
    expect(screen.getByRole('link', { name: '빠진 성공 더하기' })).toBeInTheDocument()
    act(() => void openWindow('/staff/prizes?no=1'))
    await link('빠진 성공 더하기')
    expect(title()).toBe('1번 빠진 성공 더하기 2명')
  })

  it('첫 뽑기 전이거나 더할 것이 없는 번호에는 나오지 않고, 주소로 열어도 원래 화면이다', () => {
    const view = show(START, '/staff')
    expect(screen.queryByRole('link', { name: '빠진 성공 더하기' })).not.toBeInTheDocument()
    view.unmount()
    show(BOWLING, '/staff/check?no=1&add=1')
    expect(title()).toBe('1번 성공 확인 2명')
    expect(screen.getByRole('radio', { name: '통과' })).toBeInTheDocument()
  })

  it('저장하지 못하면 화면을 옮기지 않고 알린다', async () => {
    show(MIDWAY, '/staff/check?no=1&add=1')
    await userEvent.click(cell(1, /^터키/))
    const broken = breakStorage()
    await press('1장 더하기')
    expect(title()).toBe('1번 빠진 성공 더하기 2명')
    expect(bar()).toContain('저장하지 못했어요')
    broken.mockRestore()
    await press('다시 저장하기')
    expect(bar()).not.toContain('저장하지 못했어요')
  })
})
