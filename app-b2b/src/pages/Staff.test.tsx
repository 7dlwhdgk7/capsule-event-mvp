// Task 9-2 완료 확인: 접수, 성공 확인, 뽑기 시작 (B-06·B-16). 세 팀이 접수된 상태에서 12번 레인을 골라 달성 점수와 미션 1개를 누르면
// 5장이 되고 뽑기 화면에 "남은 뽑기 5장"이 보인다. 뽑는 동안 볼러는 다른 화면으로 갈 수 없다.
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PRIZES_10, PRIZES_500, pickFirst, pickLast } from '../../tests/fixtures/capsule'
import { NOW, SETUP, openEvent } from '../../tests/fixtures/entry'
import { lookAt, openWindow, sync } from '../../tests/windows'
import indexCss from '../index.css?raw'
import { SHEET_NOTICE, SHEET_SCORE_RULES } from '../data/sheetRules'
import { sweepDay, undoClosing } from '../domain/closing'
import {
  acceptEntry,
  addEntry,
  cancelEntry,
  closeResult,
  drawForEntry,
  drawRest,
  judgeAndStart,
  judgeEntry,
  moveLane,
  pauseEvent,
  recordHidden,
  voidTickets,
} from '../domain/entry'
import { cancelOpen, changeSetup, openEvent as openAgain } from '../domain/event'
import { givePrizes } from '../domain/payout'
import type { AppState, Entry, PlayerKind } from '../domain/types'
import { STORAGE_KEY, saveState } from '../storage/store'

beforeEach(() => localStorage.clear())
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const OPEN = openEvent(PRIZES_500, { ...SETUP, scoreGuide: '2게임 합계' })
/** 오후 6:00부터 1분 간격으로 신청한다. 접수하기 전에는 인원과 신청한 시각으로 부르므로, 시각까지 같으면 어느 팀인지 알 수 없다 */
const join = (state: AppState, ...picks: string[][]) =>
  addEntry(state, picks, new Date(Date.parse(NOW) + state.entries.length * 60_000).toISOString())!
/** 레인은 신청 번호 + 10. 신청 번호는 화면에 나오지 않으므로, 새어 나오면 레인과 달라 바로 드러난다 */
const accept = (state: AppState, ...nos: number[]) => nos.reduce((s, no) => acceptEntry(s, no, no + 10)!, state)
/** 신청한 순서로 1명, 2명(더블 스타트 / 없음), 2명(터키 / 끝자리 0) */
const THREE = join(join(join(OPEN, ['double']), ['double'], []), ['turkey'], ['zero'])
/** 11번, 12번, 13번 레인 */
const BOWLING = accept(THREE, 1, 2, 3)
const PASS_ONLY = { passed: true, succeeded: [[], []], teamSucceeded: [] }
const TWO_DRAWING = judgeAndStart(BOWLING, 2, PASS_ONLY)!
/** 1등이 3개뿐인 통에서 11번 레인이 4장 중 3장으로 1등을 모두 뽑고 1장이 남은 상태. 결과 화면은 닫았다 */
const AWAITING = closeResult(
  [1, 2, 3].reduce(
    (s) => drawForEntry(s, NOW, pickFirst)!,
    judgeAndStart(accept(join(openEvent(PRIZES_10, SETUP), [], []), 1), 1, PASS_ONLY)!,
  ),
)

/** 하루는 새벽 6시에 바뀐다. 테스트의 지금은 12월 16일 오후 6시 10분 */
const LAST_NIGHT = '2026-12-15T21:00:00+09:00'
const MORNING = '2026-12-16T10:00:00+09:00'
/** 그 시각에 people 명이 신청하고, lane 이 있으면 그 레인에 접수한다 */
const come = (state: AppState, at: string, people: number, lane?: number): AppState => {
  const added = addEntry(state, Array.from({ length: people }, () => []), at)!
  return lane === undefined ? added : acceptEntry(added, added.entries.at(-1)!.no, lane)!
}
const PASS_ALONE = { ...PASS_ONLY, succeeded: [[]] }
/** 혼자 온 팀이 통과해 받은 2장을 모두 뽑고, 상품은 아직 받지 않았다 */
const drawTwo = (state: AppState, no: number, at = NOW) =>
  closeResult(drawRest(judgeAndStart(state, no, PASS_ALONE)!, at, pickLast)!)

let go: (to: string) => void
function Go() {
  const navigate = useNavigate()
  useEffect(() => {
    go = (to) => void navigate(to)
  }, [navigate])
  return null
}
const show = (state: AppState, path = '/staff') => {
  expect(saveState(state)).toBe(true)
  return openWindow(path, <Go />)
}
const saved = () => JSON.parse(localStorage.getItem(STORAGE_KEY)!) as AppState
const entry = (no: number) => saved().entries.find((e) => e.no === no) as Entry
const title = () => screen.getByRole('heading', { level: 1 }).textContent
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => userEvent.click(button(name))
const pressIn = (region: HTMLElement, name: string | RegExp) => userEvent.click(within(region).getByRole('button', { name }))
/** 묶음이나 끝난 팀에서 적힌 글 그대로 찾아 누른다: "12번 레인 2명", 접수하기 전이면 "2명 오후 6:01" */
const open = (team: string) => userEvent.click(screen.getByRole('link', { name: team }))
const choose = (name: '통과' | '못 채움') => userEvent.click(screen.getByRole('radio', { name }))
/** 아래 막대의 글. 횟수 칸(output)도 status 라서 막대 안에서 찾는다 */
const bar = () => document.querySelector('.action-bar [role="status"]')?.textContent
/** 아래 막대의 장수 계산만. 그 밑의 안내는 bar() 에 함께 있다 */
const sum = () => document.querySelector('.action-bar .action-total')?.textContent
const dialog = () => screen.getByRole('dialog')
const main = () => screen.getByRole('main')
/** 묶음에 있는 팀들: "12번 레인 5장" */
const group = (name: string) =>
  within(screen.getByRole('region', { name: new RegExp(`^${name}`) }))
    .queryAllByRole('link')
    .map((a) => a.textContent)
/** '끝난 팀'처럼 접어 둔 목록의 줄. 누를 수 없는 팀도 있다 */
const rows = (name: string) =>
  within(screen.getByRole('region', { name }))
    .getAllByRole('listitem')
    .map((li) => li.textContent)
/** 볼러 카드 (1부터) */
const bowler = (n: number) => screen.getByRole('list', { name: '볼러별 성공 확인' }).children[n - 1] as HTMLElement
const isOn = (region: HTMLElement, name: string) =>
  within(region).getByRole('button', { name }).getAttribute('aria-pressed') === 'true'
/** 다른 창에서 바꿔 저장했다 */
const elsewhere = (change: (state: AppState) => AppState) => {
  expect(saveState(change(saved()))).toBe(true)
  sync()
}
/** 저장이 안 되는 기기 */
const breakStorage = () =>
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('꽉 참', 'QuotaExceededError')
  })

describe('직원 화면', () => {
  it('팀을 접수 대기, 볼링 중, 뽑기 대기, 상품 지급으로 나눠 한 화면에 보여 준다', () => {
    const state = judgeEntry(accept(THREE, 2, 3), 2, PASS_ONLY)!
    show(state)
    expect(group('접수 대기 1팀')).toEqual(['1명 오후 6:00'])
    expect(group('볼링 중 1팀')).toEqual(['13번 레인 2명'])
    expect(group('뽑기 대기 1팀')).toEqual(['12번 레인 4장'])
    expect(group('상품 지급 0팀')).toEqual([])
    expect(screen.queryByRole('button', { name: /끝난 팀/ })).not.toBeInTheDocument()
    // 카운터에 와 있는 팀이 먼저, 치는 중인 팀이 마지막 [확정 2026-12-29]
    expect([...document.querySelectorAll('.staff-group h2')].map((h) => h.textContent)).toEqual([
      '접수 대기 1팀',
      '뽑기 대기 1팀',
      '상품 지급 0팀',
      '볼링 중 1팀',
    ])
  })

  it('태블릿은 앞의 세 묶음을 왼쪽에, 볼링 중을 오른쪽에 둔다 [확정 2026-12-29]. 더 넓으면 세 칸, 네 칸', () => {
    show(BOWLING)
    expect([...document.querySelectorAll('.staff-groups > section')].map((s) => s.className.split('staff-group--')[1])).toEqual([
      'waiting',
      'ready',
      'prizes',
      'bowling',
    ])
    /** 그 너비부터의 규칙 가운데 묶음 자리를 정하는 것 */
    const at = (width: number) =>
      indexCss
        .replaceAll('\r\n', '\n')
        .split(`@media (min-width: ${width}px) {\n`)
        .map((rest) => rest.split('\n}\n')[0])
        .find((rules) => rules.includes('.staff-groups {'))!
    expect(at(768)).toMatch(/\.staff-groups \{\s+grid-template-columns: repeat\(2,/)
    expect(at(768)).toMatch(/--bowling \{\s+grid-area: 1 \/ 2 \/ span 3;/)
    expect(at(1024)).toMatch(/\.staff-groups \{\s+grid-template-columns: repeat\(3,/)
    expect(at(1024)).toMatch(/--bowling \{\s+grid-area: 1 \/ 3 \/ span 2;/)
    expect(at(1200)).toMatch(/\.staff-groups \{\s+grid-template-columns: repeat\(4,/)
    expect(at(1200)).toMatch(/--bowling \{\s+grid-area: 1 \/ 4;/)
  })

  it('팀이 없으면 묶음마다 없다고 알린다', () => {
    show(OPEN)
    for (const text of ['접수할 팀이 없어요.', '볼링을 치는 팀이 없어요.', '뽑기를 기다리는 팀이 없어요.', '줄 상품이 없어요.']) {
      expect(screen.getByText(text)).toBeInTheDocument()
    }
  })

  it('이벤트를 연 적이 없으면 묶음 대신 준비할 일을 보여 준다', () => {
    show({ ...OPEN, status: 'preparing', box: null })
    expect(title()).toBe('이벤트 준비')
    expect(screen.queryByRole('region', { name: /접수 대기/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation', { name: '사장님 일' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '최종 확인하기' })).toBeInTheDocument()
  })

  it('끝난 팀은 접어 두고, 한 장도 뽑지 않고 끝난 팀은 다시 열어 고친다', async () => {
    const drawn = drawForEntry(judgeAndStart(cancelEntry(BOWLING, 1)!, 2, PASS_ONLY)!, NOW, pickFirst)!
    const given = givePrizes(closeResult(voidTickets(drawn, 2)!), 2, NOW)!
    show(judgeEntry(given, 3, { ...PASS_ONLY, passed: false })!)
    expect(button('끝난 팀 3팀')).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('취소')).not.toBeVisible()
    await press('끝난 팀 3팀')
    // 하루에도 여러 팀이 같은 레인을 쓰므로 신청한 시각을 늘 적는다
    expect(rows('끝난 팀')).toEqual([
      '13번 레인 0장 · 고치기 오후\u00a06:02 신청',
      '12번 레인 1장 뽑음 · 3장 취소 · 모두 지급 오후\u00a06:01 신청',
      '11번 레인 취소 오후\u00a06:00 신청',
    ])
    // 취소한 팀은 열 수 없다
    expect(group('끝난 팀')).toHaveLength(2)
    await open('13번 레인 0장 · 고치기 오후\u00a06:02 신청')
    expect(title()).toBe('13번 레인 성공 확인 2명 · 오후 6:02')
    await choose('통과')
    await press('인증 확인')
    expect(entry(3)).toMatchObject({ status: 'drawing', awarded: 4 })
  })

  it('끝난 팀마다 어떻게 끝났는지 적고, 더 할 수 있는 일이 있는 팀만 눌러서 연다 [제안 2026-12-30]', async () => {
    let state = accept([1, 2, 3, 4, 5, 6].reduce((s) => join(s, []), OPEN), 1, 2, 4, 5)
    state = givePrizes(drawTwo(state, 1), 1, NOW)!
    state = judgeEntry(state, 2, { ...PASS_ALONE, passed: false })!
    // 접수하기 전에 취소한 팀에는 레인이 없다
    state = cancelEntry(cancelEntry(state, 3)!, 4)!
    // 여섯 번째 팀을 15번 레인에 접수하면서 거기서 치던 다섯 번째 팀이 취소됐다. 볼링을 마치고 늦게 올 수 있다
    state = acceptEntry(state, 6, 15)!
    show(state)
    await press('끝난 팀 5팀')
    expect(rows('끝난 팀')).toEqual([
      '15번 레인 취소 · 확인하기 오후\u00a06:04 신청',
      '14번 레인 취소 오후\u00a06:03 신청',
      '1명 접수 전 취소 오후\u00a06:02 신청',
      '12번 레인 0장 · 고치기 오후\u00a06:01 신청',
      '11번 레인 2장 뽑음 · 모두 지급 오후\u00a06:00 신청',
    ])
    const links = [
      ['15번 레인 취소 · 확인하기 오후\u00a06:04 신청', '15번 레인 성공 확인 1명 · 오후 6:04'],
      ['12번 레인 0장 · 고치기 오후\u00a06:01 신청', '12번 레인 성공 확인 1명 · 오후 6:01'],
      ['11번 레인 2장 뽑음 · 모두 지급 오후\u00a06:00 신청', '11번 레인 상품 지급 2개'],
    ]
    expect(group('끝난 팀')).toEqual(links.map(([team]) => team))
    for (const [team, page] of links) {
      show(state)
      await press('끝난 팀 5팀')
      await open(team)
      expect(title()).toBe(page)
    }
  })

  it('어제까지 온 팀은 오늘 끝난 팀과 따로 접어 두고, 준 상품을 볼 수 있는 팀만 눌러서 연다 [제안 2026-12-30]', async () => {
    // 어제: 11번 레인은 상품까지 받았고 12번 레인은 0장. 14번 레인은 다음 팀을 접수하며 앞 팀을 취소했다
    let state = [11, 12, 13, 14, 14].reduce((s, lane) => come(s, LAST_NIGHT, 1, lane), OPEN)
    state = givePrizes(drawTwo(state, 1, LAST_NIGHT), 1, LAST_NIGHT)!
    state = judgeEntry(judgeEntry(state, 2, { ...PASS_ALONE, passed: false })!, 5, PASS_ALONE)!
    // 치던 13번 레인과 뽑기를 기다리던 14번 레인의 다음 팀은 아침에 저절로 정리됐다
    state = sweepDay(state, Date.parse(MORNING))!
    show(cancelEntry(come(state, NOW, 1, 16), 6)!)

    await press('어제까지 끝난 팀 5팀')
    expect(rows('어제까지 끝난 팀')).toEqual([
      '14번 레인 2장 취소 12월 15일 오후\u00a09:00 신청',
      '14번 레인 취소 12월 15일 오후\u00a09:00 신청',
      '13번 레인 취소 12월 15일 오후\u00a09:00 신청',
      '12번 레인 0장 12월 15일 오후\u00a09:00 신청',
      '11번 레인 2장 뽑음 · 모두 지급 12월 15일 오후\u00a09:00 신청',
    ])
    // 뽑기권은 그날까지만 쓸 수 있으므로 고치거나 확인하러 갈 수 없다
    expect(group('어제까지 끝난 팀')).toEqual(['11번 레인 2장 뽑음 · 모두 지급 12월 15일 오후\u00a09:00 신청'])
    await press('끝난 팀 1팀')
    expect(rows('끝난 팀')).toEqual(['16번 레인 취소 오후\u00a06:00 신청'])

    await open('11번 레인 2장 뽑음 · 모두 지급 12월 15일 오후\u00a09:00 신청')
    expect(title()).toBe('11번 레인 상품 지급 2개')
  })

  it("이벤트가 열려 있거나 멈춘 동안에는 '사장님 일'에서 글자와 레인 수를 고치러 간다 [제안 2026-12-30]", async () => {
    for (const state of [BOWLING, pauseEvent(BOWLING)!]) {
      show(state)
      await userEvent.click(
        within(screen.getByRole('navigation', { name: '사장님 일' })).getByRole('link', { name: '글자·레인 수 고치기' }),
      )
      expect(title()).toBe('글자·레인 수 고치기')
      expect(screen.getByRole('textbox', { name: '레인 수' })).toHaveValue('60')
    }
  })
})

describe('팀을 찾는 순서와 신청한 시각 [제안 2026-12-30]', () => {
  /** 어제 남은 팀은 아침에 저절로 정리된다. 직원이 '되돌리기'를 누르면 목록에 다시 나온다 */
  const restored = (state: AppState) => undoClosing(sweepDay(state, Date.parse(MORNING))!)!

  it('접수 대기는 신청한 순서로, 나머지 묶음은 레인 번호 순서로 보여 준다. 어제까지 온 팀은 오늘 팀 뒤에 둔다', () => {
    // 어제: 2번 레인은 뽑기 대기, 3번 레인은 상품 지급, 1번 레인은 볼링 중, 2명은 접수 대기. 레인은 오늘 팀들보다 낮다
    let state = [2, 3, 1].reduce((s, lane) => come(s, LAST_NIGHT, 1, lane), OPEN)
    state = drawTwo(judgeEntry(state, 1, PASS_ALONE)!, 2, LAST_NIGHT)
    state = restored(come(state, LAST_NIGHT, 2))
    // 오늘: 묶음마다 두 팀씩, 높은 레인이 먼저 신청했다. 숫자가 아니라 글자로 견주면 48번이 9번보다 앞에 온다
    state = [48, 9, 37, 4, 36, 5].reduce((s, lane) => come(s, NOW, 1, lane), state)
    state = judgeEntry(judgeEntry(state, 5, PASS_ALONE)!, 6, PASS_ALONE)!
    state = drawTwo(drawTwo(state, 7), 8)
    state = come(state, '2026-12-16T18:01:00+09:00', 3)
    state = come(state, '2026-12-16T18:02:00+09:00', 1)
    show(come(state, '2026-12-16T18:03:00+09:00', 2))

    expect(group('접수 대기 4팀')).toEqual(['3명 오후 6:01', '1명 오후 6:02', '2명 오후 6:03', '2명 12월 15일 오후 9:00'])
    expect(group('뽑기 대기 3팀')).toEqual(['9번 레인 2장', '48번 레인 2장', '2번 레인 2장 12월 15일 오후\u00a09:00 신청'])
    expect(group('상품 지급 3팀')).toEqual([
      '4번 레인 2개 남음',
      '37번 레인 2개 남음',
      '3번 레인 2개 남음 12월 15일 오후\u00a09:00 신청',
    ])
    expect(group('볼링 중 3팀')).toEqual(['5번 레인 1명', '36번 레인 1명', '1번 레인 1명 12월 15일 오후\u00a09:00 신청'])
  })

  it('같은 레인에 할 일이 남은 팀이 둘이면 두 팀 모두 신청한 시각을 적고, 한 팀이 상품까지 받으면 거둔다', async () => {
    // 17번 레인의 앞 팀은 뽑기를 기다리고, 다음 팀은 치고 있다. 18번 레인은 한 팀뿐이다
    const before = judgeEntry(come(OPEN, NOW, 1, 17), 1, PASS_ALONE)!
    show(come(come(before, '2026-12-16T18:05:00+09:00', 2, 17), '2026-12-16T18:05:00+09:00', 1, 18))
    const bowling = ['17번 레인 2명 오후\u00a06:05 신청', '18번 레인 1명']
    expect(group('뽑기 대기 1팀')).toEqual(['17번 레인 2장 오후\u00a06:00 신청'])
    expect(group('볼링 중 2팀')).toEqual(bowling)

    // 버튼과 알림에도 어느 팀인지 함께 말한다
    await press('17번 레인(오후 6:00 신청) 2장 뽑기 시작')
    expect(screen.getByRole('status')).toHaveTextContent('17번 레인(오후 6:00 신청)의 뽑기를 시작했어요. 볼러용 화면에서 2장을 뽑아요.')
    expect(screen.getByRole('region', { name: '17번 레인(오후 6:00 신청) 뽑는 중' })).toBeInTheDocument()
    expect(group('볼링 중 2팀')).toEqual(bowling)

    // 다 뽑았어도 줄 상품이 남아 있으면 아직 두 팀이다
    elsewhere((s) => closeResult(drawRest(s, NOW, pickLast)!))
    expect(group('상품 지급 1팀')).toEqual(['17번 레인 2개 남음 오후\u00a06:00 신청'])
    expect(group('볼링 중 2팀')).toEqual(bowling)
    elsewhere((s) => givePrizes(s, 1, NOW)!)
    expect(group('볼링 중 2팀')).toEqual(['17번 레인 2명', '18번 레인 1명'])
  })

  it('2026-12-30 전에 접수해 레인이 없는 팀은 인원과 신청한 시각으로 부르고, 맨 뒤에 둔다', () => {
    const state = accept(join(OPEN, [], []), 1)
    const { lane: _, ...old } = state.entries[0]
    show(come({ ...state, entries: [old] }, '2026-12-16T18:05:00+09:00', 1, 48))
    // '2명'을 두 번 적지 않는다
    expect(group('볼링 중 2팀')).toEqual(['48번 레인 1명', expect.stringMatching(/^2명\s+오후\s6:00 신청$/)])
  })

  it('어제까지 온 팀에는 그 레인에 한 팀뿐이어도 날짜와 시각을 적는다', () => {
    const state = restored(judgeEntry(come(come(OPEN, LAST_NIGHT, 1, 17), LAST_NIGHT, 2, 18), 1, PASS_ALONE)!)
    show(come(state, NOW, 1, 19))
    expect(group('뽑기 대기 1팀')).toEqual(['17번 레인 2장 12월 15일 오후\u00a09:00 신청'])
    expect(button('17번 레인(12월 15일 오후 9:00 신청) 2장 뽑기 시작')).toBeInTheDocument()
    expect(group('볼링 중 2팀')).toEqual(['19번 레인 1명', '18번 레인 2명 12월 15일 오후\u00a09:00 신청'])
  })
})

describe('멈추기와 이어 하기 (Task 12)', () => {
  const eventState = () => screen.getByRole('region', { name: '이벤트 상태' })
  const PAUSE = '이벤트를 잠시 멈출까요?'
  const holding = (no: number) => pauseEvent(judgeAndStart(BOWLING, no, PASS_ONLY)!)!

  it('완료 확인: 2장이 남은 채 멈추면 뽑기 대기에 "2장"이 보이고, 다시 시작해 다 뽑으면 목록에서 사라진다', async () => {
    let state = TWO_DRAWING
    for (let i = 0; i < 2; i++) state = drawForEntry(state, NOW, pickFirst)!
    show(state, '/draw')
    lookAt('operator')
    expect(eventState()).toHaveTextContent('이벤트 진행 중')
    // 멈추기는 직원 화면 맨 위에 [확정 2026-12-21]
    expect(main().querySelector('section')).toBe(eventState())
    expect(group('뽑기 대기 0팀')).toEqual([])
    await pressIn(eventState(), '잠시 멈추기')
    expect(dialog()).toHaveAccessibleName(PAUSE)
    expect(dialog()).toHaveTextContent(
      '12번 레인의 남은 뽑기 2장은 뽑기 대기로 옮겨요. 멈춘 동안에는 도전과 뽑기를 할 수 없어요. 접수, 성공 확인, 상품 지급은 할 수 있어요.',
    )
    await pressIn(dialog(), '잠시 멈추기')
    expect(screen.getByRole('status')).toHaveTextContent(
      '이벤트를 멈췄어요. 12번 레인의 남은 뽑기 2장은 뽑기 대기로 옮겼어요. 볼러에게 남은 장수를 알려 주세요.',
    )
    expect(screen.getByRole('status')).toHaveFocus()
    expect(saved().status).toBe('paused')
    expect(group('뽑기 대기 1팀')).toEqual(['12번 레인 2장'])
    expect(screen.queryByRole('region', { name: '12번 레인 뽑는 중' })).not.toBeInTheDocument()

    // 뽑기 화면에 있던 볼러용 화면은 저절로, 어느 팀인지 없이 멈춤 안내만 보이는 첫 화면이 된다
    lookAt('bowler')
    expect(screen.getByRole('region', { name: '잠시 멈췄어요' })).toBeInTheDocument()
    expect(main()).not.toHaveTextContent(/\d번/)
    expect(screen.queryByRole('link', { name: '도전하기' })).not.toBeInTheDocument()

    lookAt('operator')
    await pressIn(eventState(), '다시 시작')
    expect(screen.getByRole('status')).toHaveTextContent('이벤트를 다시 시작했어요. 뽑기 대기 팀부터 이어서 뽑아 주세요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(saved().status).toBe('open')
    await open('12번 레인 2장')
    await press('2장 이어서 뽑기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('12번 레인의 뽑기를 시작했어요. 볼러용 화면에서 2장을 뽑아요.')).toHaveAttribute('role', 'status')
    expect(group('뽑기 대기 0팀')).toEqual([])
    lookAt('bowler')
    expect(title()).toBe('12번 레인 캡슐 뽑기')
    await waitFor(() => expect(button(/한꺼번에/)).not.toHaveAttribute('aria-disabled'), { timeout: 3000 })
    await press(/한꺼번에|모두/)
    expect(entry(2)).toMatchObject({ status: 'done', drawn: 4, voided: 0 })
    lookAt('operator')
    expect(group('뽑기 대기 0팀')).toEqual([])
  })

  it('뽑는 팀이 없을 때는 남은 뽑기 이야기 없이 멈추고, 창을 닫으면 그대로다', async () => {
    show(BOWLING)
    await press('잠시 멈추기')
    expect(dialog()).not.toHaveTextContent('뽑기 대기')
    await pressIn(dialog(), '닫기')
    expect(saved().status).toBe('open')
    await press('잠시 멈추기')
    await pressIn(dialog(), '잠시 멈추기')
    expect(screen.getByRole('status')).toHaveTextContent(/^이벤트를 멈췄어요\.$/)
    expect(saved()).toEqual({ ...BOWLING, status: 'paused' })
  })

  it('뽑기를 마친 결과를 보여 주는 중에 멈춰도 결과 화면은 남는다', async () => {
    let state = TWO_DRAWING
    for (let i = 0; i < 4; i++) state = drawForEntry(state, NOW, pickFirst)!
    show(state, '/draw')
    lookAt('operator')
    await press('잠시 멈추기')
    await pressIn(dialog(), '잠시 멈추기')
    lookAt('bowler')
    expect(title()).toBe('뽑기를 마쳤어요 12번 레인')
  })

  it('새 회차를 기다리거나 아직 열지 않은 이벤트에는 멈추기도 다시 시작도 없다', () => {
    // 열기를 취소해 준비 중으로 돌아갔지만 신청한 팀이 있는 때도 마찬가지
    for (const [state, text] of [
      [AWAITING, '1등이 모두 나왔어요.'],
      [{ ...BOWLING, status: 'preparing', box: null }, '이벤트가 열려 있지 않아요.'],
    ] as [AppState, string][]) {
      const view = show(state)
      expect(eventState()).toHaveTextContent(text)
      expect(within(eventState()).queryByRole('button')).not.toBeInTheDocument()
      // 새 회차로 바로 가는 버튼은 1등이 모두 나왔을 때만 [확정 2026-12-22]
      const next = within(eventState()).queryByRole('link', { name: '새 회차 열기' })
      expect(next !== null).toBe(state.status === 'awaiting-round')
      view.unmount()
    }
    localStorage.clear()
    openWindow('/staff')
    expect(screen.queryByRole('region', { name: '이벤트 상태' })).not.toBeInTheDocument()
  })

  it('저장하지 못하면 멈추거나 다시 시작하거나 취소하지 않고 알린다', async () => {
    const open = show(BOWLING)
    const broken = breakStorage()
    await press('잠시 멈추기')
    await pressIn(dialog(), '잠시 멈추기')
    expect(eventState()).toHaveTextContent('이벤트 진행 중')
    expect(eventState()).toHaveTextContent('저장하지 못했어요. 화면 위의')
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    open.unmount()
    broken.mockRestore()

    const paused = holding(2)
    show(paused)
    breakStorage()
    await press('다시 시작')
    expect(eventState()).toHaveTextContent('이벤트가 멈춰 있어요.')
    expect(eventState()).toHaveTextContent('저장하지 못했어요. 화면 위의')
    await press('영업을 끝낼 때')
    await press('영업 끝내기')
    await pressIn(dialog(), '영업 끝내기')
    expect(screen.getAllByText(/^저장하지 못했어요\. 화면 위의/)).toHaveLength(2)
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
    expect(group('뽑기 대기 1팀')).toEqual(['12번 레인 4장'])
    expect(saved()).toEqual(paused)
  })

  it('맨 위에 남은 1등 수를 늘 적는다. 1등이 나오면 줄고, 멈춘 동안에도 보인다 [확정 2026-12-30]', () => {
    show(TWO_DRAWING)
    expect(eventState()).toHaveTextContent('이벤트 진행 중남은 1등 11 / 11개')
    // 글자를 크게 키우면 글이 눌리지 않게 버튼이 아랫줄로 내려간다. 실제 모양은 브라우저에서 확인한다
    expect(document.querySelector('.staff-state:not(.staff-notice) > .staff-state-now')).toHaveTextContent('이벤트 진행 중')
    expect(indexCss).toMatch(/\.staff-state:not\(\.staff-notice\) > \.staff-state-now \{\s*flex-basis: auto;/)
    show(drawForEntry(TWO_DRAWING, NOW, pickLast)!)
    expect(eventState()).toHaveTextContent('남은 1등 11 / 11개')
    show(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)
    expect(eventState()).toHaveTextContent('남은 1등 10 / 11개')
    show(pauseEvent(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)!)
    expect(eventState()).toHaveTextContent('이벤트가 멈춰 있어요.')
    expect(eventState()).toHaveTextContent('남은 1등 10 / 11개')
    // 멈춘 것을 1등이 모두 나온 것으로 읽어 주지 않는다
    expect(document.querySelector('[data-alert="round"]')).toBeEmptyDOMElement()
  })

  it('다시 시작을 못 했다는 알림은 그 뒤에 저장이 되면 사라진다', async () => {
    show(holding(2))
    const broken = breakStorage()
    await press('다시 시작')
    expect(within(eventState()).getByRole('alert')).toBeInTheDocument()
    broken.mockRestore()
    await press('다시 저장하기')
    expect(within(eventState()).queryByRole('alert')).not.toBeInTheDocument()
  })

  it('영업을 끝내면 치던 팀과 남은 뽑기권을 한꺼번에 취소한다. 뽑은 상품은 상품 지급에 남는다 [확정 2026-12-30]', async () => {
    // 11번 레인은 2장 그대로, 12번 레인은 4장 중 1장 뽑고 보관, 13번 레인은 볼링 중
    const one = judgeEntry(BOWLING, 1, { ...PASS_ONLY, succeeded: [[]] })!
    show(pauseEvent(drawForEntry(judgeAndStart(one, 2, PASS_ONLY)!, NOW, pickFirst)!)!)
    const closing = screen.getByRole('region', { name: '영업을 끝낼 때' })
    // 바쁜 시간에 잘못 누르지 않게 접어 둔다 [확정 2026-12-29]
    const why = '모두 돌아간 뒤에 남은 팀과 뽑기권을 한 번에 정리해요. 뽑기권은 그날까지만 쓸 수 있어요.'
    expect(within(closing).getByText(why)).not.toBeVisible()
    expect(within(closing).queryByRole('button', { name: '영업 끝내기' })).not.toBeInTheDocument()
    // 접혀 있어도 화면 읽기 프로그램이 제목으로 찾을 수 있다
    expect(within(closing).getByRole('heading', { level: 2, name: '영업을 끝낼 때' })).toBeInTheDocument()
    await pressIn(closing, '영업을 끝낼 때')
    expect(within(closing).getByText(why)).toBeVisible()
    await pressIn(closing, '영업 끝내기')
    expect(dialog()).toHaveAccessibleName('영업을 끝낼까요?')
    // 무엇이 없어지고 무엇이 남는지 나누어 알린다
    expect(within(dialog()).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '볼링 중 1팀 취소',
      '남은 뽑기권 5장 취소',
      '줄 상품 1개 그대로 남아요',
      '새 도전 그만 받아요',
    ])
    expect(dialog()).toHaveTextContent('잘못 눌렀으면 직원 화면에서 한 번에 되돌릴 수 있어요.')
    await pressIn(dialog(), '닫기')
    expect(group('뽑기 대기 2팀')).toEqual(['11번 레인 2장', '12번 레인 3장'])
    await pressIn(closing, '영업 끝내기')
    await pressIn(dialog(), '영업 끝내기')
    expect(screen.getByRole('region', { name: '영업을 끝냈어요.' })).toHaveTextContent(
      '1팀과 뽑기권 5장을 취소했어요. 줄 상품은 그대로 있어요.',
    )
    expect(screen.getByRole('heading', { name: '영업을 끝냈어요.' })).toHaveFocus()
    // 끝낸 뒤에는 더 누를 것이 없다
    expect(within(closing).getByText('정리할 팀이 없어요.')).toBeVisible()
    expect(within(closing).queryByRole('button', { name: /끝내기|그만 받기/ })).not.toBeInTheDocument()
    expect(group('뽑기 대기 0팀')).toEqual([])
    expect(group('볼링 중 0팀')).toEqual([])
    expect(group('상품 지급 1팀')).toEqual(['12번 레인 1개 남음'])
    expect(entry(2)).toMatchObject({ status: 'done', drawn: 1, voided: 3 })
    expect(entry(3).status).toBe('cancelled')

    // 한 장도 뽑지 않은 11번 레인은 되돌리기를 누르지 않아도 '끝난 팀'에서 그 팀만 되살린다
    await press(/^끝난 팀/)
    await open('11번 레인 2장 취소 · 고치기 오후\u00a06:00 신청')
    await press('2장 저장하기')
    expect(entry(1)).toMatchObject({ status: 'ready', awarded: 2, voided: 0 })
  })

  it.each([
    ['진행 중에', judgeEntry(BOWLING, 2, PASS_ONLY)!, 4],
    ['새 회차를 기다리는 동안', AWAITING, 1],
  ])('영업 끝내기는 %s도 할 수 있다', async (_, state, tickets) => {
    show(state)
    await press('영업을 끝낼 때')
    await press('영업 끝내기')
    expect(within(dialog()).getAllByRole('listitem').map((li) => li.textContent)).toContain(`남은 뽑기권 ${tickets}장 취소`)
    await pressIn(dialog(), '영업 끝내기')
    expect(screen.getByRole('heading', { name: '영업을 끝냈어요.' })).toBeInTheDocument()
    expect(saved().status).toBe(state.status)
    expect(group('뽑기 대기 0팀')).toEqual([])
  })

  it('뽑는 팀이 있으면 그 팀의 뽑기권까지 취소하지 않게, 까닭만 적고 영업 끝내기를 두지 않는다', async () => {
    show(TWO_DRAWING)
    const closing = screen.getByRole('region', { name: '영업을 끝낼 때' })
    await pressIn(closing, '영업을 끝낼 때')
    expect(
      within(closing).getByText('12번 레인이 뽑는 중이라 아직 끝낼 수 없어요. 12번 레인이 끝난 뒤에 눌러 주세요.'),
    ).toBeVisible()
    expect(within(closing).queryByRole('button', { name: '영업 끝내기' })).not.toBeInTheDocument()
  })
})

describe('뽑기 대기에서 바로 시작하기 [확정 2026-12-29]', () => {
  const starts = () => within(screen.getByRole('region', { name: /^뽑기 대기/ })).queryAllByRole('button').map((b) => b.getAttribute('aria-label'))

  it('기다리는 순서와 관계없이 레인 옆에서 한 번에 시작하고, 끝나면 시작했다는 말을 거둔다', async () => {
    show(judgeEntry(judgeEntry(BOWLING, 2, PASS_ONLY)!, 3, PASS_ONLY)!)
    expect(starts()).toEqual(['12번 레인 4장 뽑기 시작', '13번 레인 4장 뽑기 시작'])
    // 장수는 레인 옆에 있어 버튼에는 짧게 적는다
    expect(button('13번 레인 4장 뽑기 시작')).toHaveTextContent(/^뽑기 시작$/)
    await press('13번 레인 4장 뽑기 시작')
    expect(title()).toBe('직원 화면')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(entry(3).status).toBe('drawing')
    expect(screen.getByRole('status')).toHaveTextContent('13번 레인의 뽑기를 시작했어요. 볼러용 화면에서 4장을 뽑아요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.getByRole('region', { name: '13번 레인 뽑는 중' })).toBeInTheDocument()
    // 뽑는 팀이 있으면 다른 팀은 시작할 수 없다. 팀은 그대로 보인다
    expect(starts()).toEqual([])
    expect(group('뽑기 대기 1팀')).toEqual(['12번 레인 4장'])
    lookAt('bowler')
    expect(title()).toBe('13번 레인 성공 확인 뽑기권 4장')

    lookAt('operator')
    await press('남은 4장 취소')
    await pressIn(dialog(), '4장 취소하기')
    expect(screen.getByRole('status')).toHaveTextContent('13번 레인의 남은 뽑기권 4장을 취소했어요.')
    expect(starts()).toEqual(['12번 레인 4장 뽑기 시작'])
  })

  it('시작했다는 말은 그 팀이 다 뽑으면 사라진다', async () => {
    show(judgeEntry(BOWLING, 2, PASS_ONLY)!)
    await press('12번 레인 4장 뽑기 시작')
    expect(screen.getByRole('status')).toHaveTextContent('12번 레인의 뽑기를 시작했어요.')
    // 볼러용 화면에서 다 뽑아 저장했다
    act(() => {
      saveState(closeResult([1, 2, 3, 4].reduce((s) => drawForEntry(s, NOW, pickFirst)!, saved())))
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }))
    })
    expect(screen.getByRole('region', { name: '12번 레인 뽑기 끝' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toBeEmptyDOMElement()
  })

  it('뽑다가 멈춘 팀은 이어서 뽑는다. 멈춰 있는 동안에는 버튼이 없다', async () => {
    show(pauseEvent(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)!)
    expect(group('뽑기 대기 1팀')).toEqual(['12번 레인 3장'])
    expect(starts()).toEqual([])
    await press('다시 시작')
    expect(starts()).toEqual(['12번 레인 3장 이어서 뽑기'])
    // 막 나온 버튼은 잠깐 받지 않는다
    await act(() => new Promise((done) => setTimeout(done, 450)))
    expect(button('12번 레인 3장 이어서 뽑기')).toHaveTextContent(/^이어서 뽑기$/)
    await press('12번 레인 3장 이어서 뽑기')
    expect(entry(2)).toMatchObject({ status: 'drawing', drawn: 1 })
    lookAt('bowler')
    expect(title()).toBe('12번 레인 캡슐 뽑기')
  })

  it('새 회차를 기다리는 동안에는 버튼이 없다', () => {
    show(AWAITING)
    expect(group('뽑기 대기 1팀')).toEqual(['11번 레인 1장'])
    expect(starts()).toEqual([])
  })

  it('저장하지 못하면 시작하지 않고 그 팀 아래에 알린다', async () => {
    const ready = judgeEntry(BOWLING, 2, PASS_ONLY)!
    show(ready)
    const broken = breakStorage()
    await press('12번 레인 4장 뽑기 시작')
    const waiting = screen.getByRole('region', { name: /^뽑기 대기/ })
    expect(within(waiting).getByRole('alert')).toHaveTextContent('저장하지 못했어요. 화면 위의')
    expect(screen.queryByRole('region', { name: '12번 레인 뽑는 중' })).not.toBeInTheDocument()
    expect(saved()).toEqual(ready)
    broken.mockRestore()
    await press('다시 저장하기')
    expect(within(waiting).queryByRole('alert')).not.toBeInTheDocument()
  })
})

describe('빨리 두 번 누르기', () => {
  const LEFT_LAST_NIGHT = sweepDay(come(OPEN, LAST_NIGHT, 2, 17), Date.parse(MORNING))!
  // 확인 창 없이 바로 되는 버튼들. 앞에서 누른 것으로 화면이 바뀌면 두 번째 누름이 이 버튼에 닿을 수 있다. PC 는 두 번째에 detail 2를 준다
  it.each<[string, AppState]>([
    ['다시 받기', { ...BOWLING, joinClosedAt: NOW }],
    ['다시 시작', pauseEvent(BOWLING)!],
    ['12번 레인 4장 뽑기 시작', judgeEntry(BOWLING, 2, PASS_ONLY)!],
    ['뽑기 대기로 되돌리기', TWO_DRAWING],
    ['성공 확인 고치기', TWO_DRAWING],
    ['나중에 이어 뽑기', drawForEntry(TWO_DRAWING, NOW, pickLast)!],
    ['되돌리기', LEFT_LAST_NIGHT],
    ['닫기', LEFT_LAST_NIGHT],
  ])("두 번째로 닿은 누름은 '%s'를 누른 것으로 치지 않는다", (name, state) => {
    show(state)
    fireEvent.click(button(name), { detail: 2 })
    expect(saved()).toEqual(state)
    fireEvent.click(button(name), { detail: 1 })
    expect(saved()).not.toEqual(state)
  })
})

describe('접수', () => {
  it('접수 대기 팀을 누르면 고른 미션의 이름만 보이고 [확정 2026-12-29], 레인을 눌러 접수하면 볼링 중으로 간다 [확정 2026-12-30]', async () => {
    show(THREE)
    await open('2명 오후 6:01')
    expect(title()).toBe('접수 2명 · 오후 6:01')
    expect([...screen.getByRole('list', { name: '고른 미션' }).children].map((li) => li.textContent)).toEqual([
      '볼러 1더블 스타트',
      '볼러 2고른 미션 없음',
    ])
    // 신청하면 미션을 바꿀 수 없다 (낙장불입)
    expect(screen.queryByRole('button', { name: /고치기|바꾸기/ })).not.toBeInTheDocument()
    await press('12번 레인')
    await press('접수하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('12번 레인에 접수했어요.')).toBeInTheDocument()
    expect(group('볼링 중 1팀')).toEqual(['12번 레인 2명'])
    expect(entry(2)).toMatchObject({ status: 'bowling', lane: 12 })
  })

  it('결과 한 줄은 빈 칸을 먼저 둔 뒤 채워, 화면 읽기 프로그램도 읽게 한다', async () => {
    show(THREE)
    await open('1명 오후 6:00')
    // 접수 화면의 막대도 status 라, 레인을 누른 뒤부터 지켜본다. 접수하면 결과 한 줄만 들려야 한다:
    // 직원 화면으로 가는 사이에, 방금 접수한 팀을 두고 '앞 팀이 남아 있어요'라고 하면 안 된다
    await press('11번 레인')
    /** 이미 화면에 있는 status 칸에 새로 들어온 글 */
    const announced: string[] = []
    const watch = new MutationObserver((records) => {
      for (const { target, addedNodes } of records) {
        if ((target as Element).getAttribute('role') === 'status' && addedNodes.length > 0) announced.push(target.textContent!)
      }
    })
    watch.observe(document.body, { childList: true, subtree: true })
    await press('접수하기')
    await screen.findByText('11번 레인에 접수했어요.')
    await Promise.resolve()
    watch.disconnect()
    expect(announced).toEqual(['11번 레인에 접수했어요.'])
  })

  it('신청 취소를 빨리 두 번 눌러도 확인 창을 건너뛰지 않는다', async () => {
    show(THREE)
    await open('1명 오후 6:00')
    // 두 번째 누름에도 detail 1을 주는 태블릿: 창이 뜨자마자 같은 자리의 '신청 취소하기'에 닿는다
    const tap = { detail: 1, clientX: 180, clientY: 700 }
    fireEvent.click(button('신청 취소'), tap)
    fireEvent.click(within(dialog()).getByRole('button', { name: '신청 취소하기' }), tap)
    expect(dialog()).toBeInTheDocument()
    expect(entry(1).status).toBe('waiting')
  })

  it.each([
    ['접수하기 전', THREE, '1명 오후 6:00', '1명 · 오후 6:00 신청'],
    ['볼링 중', BOWLING, '11번 레인 1명', '11번 레인의 신청'],
  ])('%s에 확인 창을 한 번 거쳐 신청을 취소한다', async (_, state, team, what) => {
    show(state)
    await open(team)
    await press('신청 취소')
    expect(within(dialog()).getByRole('heading', { name: `${what}을 취소할까요?` })).toBeInTheDocument()
    await pressIn(dialog(), '닫기')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(button('신청 취소')).toHaveFocus()
    expect(entry(1).status).toBe(state.entries[0].status)

    await press('신청 취소')
    await pressIn(dialog(), '신청 취소하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText(`${what}을 취소했어요.`)).toBeInTheDocument()
    expect(entry(1).status).toBe('cancelled')
    expect(main()).toHaveFocus()
  })

  it('저장하지 못하면 접수하거나 취소하지 않고 알린다', async () => {
    show(THREE)
    await open('1명 오후 6:00')
    await press('11번 레인')
    breakStorage()
    await press('접수하기')
    expect(title()).toBe('접수 1명 · 오후 6:00')
    await press('신청 취소')
    await pressIn(dialog(), '신청 취소하기')
    expect(title()).toBe('접수 1명 · 오후 6:00')
    expect(screen.getAllByText(/^저장하지 못했어요\. 화면 위의/)).toHaveLength(2)
    expect(entry(1).status).toBe('waiting')
  })
})

describe('접수 되돌리기 [제안 2026-12-30]', () => {
  /** 17번 레인에서 1명이 치고 있고, 2명이 접수를 기다린다 */
  const WAITING = come(come(OPEN, NOW, 1, 17), '2026-12-16T18:05:00+09:00', 2)
  const undo = () => screen.queryByRole('button', { name: '접수 되돌리기' })
  /** 기다리던 2명을 앞 팀이 남은 17번 레인에 접수하고 직원 화면으로 돌아온다 */
  const replace = async (state = WAITING) => {
    show(state)
    await open('2명 오후 6:05')
    await press('17번 레인 볼링 중')
    await press('접수하기')
    await pressIn(dialog(), '접수하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('17번 레인에 접수하고, 오후 6:00에 신청한 1명은 취소했어요.')).toHaveAttribute('role', 'status')
  }

  it('앞 팀을 취소하며 접수했으면 결과 옆에서 바로 되돌린다. 앞 팀은 볼링 중으로, 새 팀은 접수 대기로 돌아간다', async () => {
    await replace()
    // 취소한 앞 팀은 할 일이 남은 팀이 아니므로 시각을 적지 않는다
    expect(group('볼링 중 1팀')).toEqual(['17번 레인 2명'])
    expect(group('접수 대기 0팀')).toEqual([])

    // 앞에서 누른 것의 두 번째 누름이 막 나온 버튼에 닿아도 되돌리지 않는다
    fireEvent.click(undo()!, { detail: 2 })
    expect(entry(1).status).toBe('cancelled')

    await press('접수 되돌리기')
    expect(screen.getByRole('status')).toHaveTextContent(/^접수를 되돌렸어요\. 앞 팀도 볼링 중으로 돌아갔어요\.$/)
    expect(screen.getByRole('status')).toHaveFocus()
    expect(undo()).not.toBeInTheDocument()
    expect(group('볼링 중 1팀')).toEqual(['17번 레인 1명'])
    expect(group('접수 대기 1팀')).toEqual(['2명 오후 6:05'])
    expect(saved()).toEqual(WAITING)
  })

  it('앞 팀이 없는 레인에 접수했으면 되돌리기가 없다', async () => {
    show(WAITING)
    await open('2명 오후 6:05')
    await press('18번 레인')
    await press('접수하기')
    expect(await screen.findByText('18번 레인에 접수했어요.')).toBeInTheDocument()
    expect(group('볼링 중 2팀')).toEqual(['17번 레인 1명', '18번 레인 2명'])
    expect(undo()).not.toBeInTheDocument()
  })

  it.each<[string, (state: AppState) => AppState]>([
    ['새 팀의 히든 미션을 저장했으면', (s) => recordHidden(s, 2, { solo: [['perfect'], []], team: [] })!],
    ['새 팀의 성공을 확인했으면', (s) => judgeEntry(s, 2, PASS_ONLY)!],
    // 앞 팀은 이미 뽑기권을 받았으므로 볼링 중으로 돌아갈 것이 없다
    ['볼링을 마치고 온 앞 팀의 성공을 확인했으면', (s) => judgeEntry(s, 1, PASS_ALONE)!],
  ])('%s 잘못 누른 접수가 아니므로 되돌리기를 거둔다', async (_, change) => {
    await replace()
    expect(undo()).toBeInTheDocument()
    elsewhere(change)
    expect(undo()).not.toBeInTheDocument()
    // 접수한 결과를 알리는 글은 그대로다
    expect(screen.getByRole('status')).toHaveTextContent(/^17번 레인에 접수하고,/)
  })

  it('결과가 적힌 자리에 다른 일을 한 결과가 나오면, 무엇을 되돌리는지 알 수 없으므로 되돌리기도 거둔다', async () => {
    await replace()
    await press('잠시 멈추기')
    await pressIn(dialog(), '잠시 멈추기')
    expect(screen.getByRole('status')).toHaveTextContent('이벤트를 멈췄어요.')
    expect(undo()).not.toBeInTheDocument()
  })

  it('그사이 다른 레인이 뽑기를 마쳐도, 잘못 누른 접수를 되돌리는 버튼은 남는다', async () => {
    // 9번 레인이 볼러용 화면에서 뽑고 있다
    await replace(judgeAndStart(come(WAITING, NOW, 1, 9), 3, PASS_ALONE)!)
    elsewhere((s) => closeResult(drawRest(s, NOW, pickLast)!))
    expect(screen.getByRole('region', { name: '9번 레인 뽑기 끝' })).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent(/^17번 레인에 접수하고,/)
    await press('접수 되돌리기')
    expect(entry(1)).toMatchObject({ status: 'bowling', lane: 17 })
  })

  it('그사이 17번 레인에 또 다른 팀을 접수했으면 앞 팀은 취소한 채로 두고, 돌아갔다고 하지 않는다', async () => {
    await replace()
    elsewhere((s) => come(moveLane(s, 2, 18)!, '2026-12-16T18:08:00+09:00', 3, 17))
    await press('접수 되돌리기')
    expect(screen.getByRole('status')).toHaveTextContent(/^접수를 되돌렸어요\.$/)
    expect(group('접수 대기 1팀')).toEqual(['2명 오후 6:05'])
    expect(group('볼링 중 1팀')).toEqual(['17번 레인 3명'])
    expect(entry(1).status).toBe('cancelled')
  })

  it('누르는 순간 이미 새 팀의 성공을 확인했으면 되돌리지 않고, 되돌렸다고도 하지 않는다', async () => {
    await replace()
    // 다른 창이 막 저장했고, 이 창은 아직 모른다
    const judged = judgeEntry(saved(), 2, PASS_ONLY)!
    expect(saveState(judged)).toBe(true)
    await press('접수 되돌리기')
    expect(screen.getByRole('status')).toHaveTextContent(/^그사이 달라진 팀이라 접수를 되돌리지 못했어요\.$/)
    expect(saved()).toEqual(judged)
  })

  it('저장하지 못하면 되돌리지 않고 알리고, 그 뒤에 저장이 되면 알림을 거둔다', async () => {
    await replace()
    const broken = breakStorage()
    await press('접수 되돌리기')
    expect(within(main()).getByRole('alert')).toHaveTextContent('저장하지 못했어요. 화면 위의')
    expect(group('볼링 중 1팀')).toEqual(['17번 레인 2명'])
    expect(entry(2)).toMatchObject({ status: 'bowling', lane: 17 })
    broken.mockRestore()
    await press('다시 저장하기')
    expect(within(main()).queryByRole('alert')).not.toBeInTheDocument()
    await press('접수 되돌리기')
    expect(saved()).toEqual(WAITING)
  })
})

describe('성공 확인과 뽑기 시작 (Task 9-2 완료 확인)', () => {
  it('세 팀 가운데 12번 레인을 골라 달성 점수와 미션 1개를 누르면 5장이 되고, 뽑기 화면에 남은 뽑기 5장이 보인다', async () => {
    show(BOWLING)
    await open('12번 레인 2명')
    expect(title()).toBe('12번 레인 성공 확인 2명 · 오후 6:01')
    expect(document.querySelector('#check-score-rule')).toHaveTextContent('700점 이상 팀 2게임 합계 1인당 350점 × 2명')
    await choose('통과')
    expect(sum()).toBe('기본 4 + 사이드 0 = 4장')
    await pressIn(bowler(1), '더블 스타트')
    expect(isOn(bowler(1), '더블 스타트')).toBe(true)
    expect(sum()).toBe('기본 4 + 사이드 1 = 5장')
    await press('인증 확인')

    // 운영자용 화면은 직원 화면에 남고, 볼러용 화면이 뽑기 화면으로 바뀐다 [확정 2026-12-29]
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('12번 레인의 인증을 확인했어요. 볼러용 화면에서 5장을 뽑아요.')).toBeInTheDocument()
    // 볼러용 화면은 뽑기권부터 알린다 [확정 2026-12-29]
    lookAt('bowler')
    expect(title()).toBe('12번 레인 성공 확인 뽑기권 5장')
    expect(main()).toHaveTextContent('볼러 1 3장 기본 2장 + 더블 스타트볼러 2 2장 기본 2장')
    expect(saved().entries.map((e) => [e.status, e.awarded])).toEqual([
      ['bowling', 0],
      ['drawing', 5],
      ['bowling', 0],
    ])
    expect(entry(2)).toMatchObject({ passed: true, players: [{ succeeded: ['double'] }, { succeeded: [] }] })
  })

  it('달성 점수를 누르기 전에는 미션을 누를 수 없고, 무엇을 먼저 할지 알린다', async () => {
    show(BOWLING, '/staff/check?no=2')
    expect(bar()).toBe('달성 점수부터 눌러 주세요.')
    await pressIn(bowler(1), '더블 스타트')
    expect(isOn(bowler(1), '더블 스타트')).toBe(false)
    // 히든 미션은 지금도 누를 수 있으므로 사이드 미션만 말한다
    expect(bar()).toBe('달성 점수부터 눌러 주세요.사이드 미션은 달성 점수를 통과한 뒤에 누를 수 있어요.')
    await press('인증 확인')
    expect(screen.getByRole('radio', { name: '통과' })).toHaveFocus()
    expect(title()).toBe('12번 레인 성공 확인 2명 · 오후 6:01')
    expect(entry(2)).toEqual(BOWLING.entries[1])
    await choose('통과')
    expect(sum()).toBe('기본 4 + 사이드 0 = 4장')
  })

  it('히든 미션은 통과를 누르기 전에도 펼칠 수 있고, 못 채움으로 바꾸면 접힌다', async () => {
    show(BOWLING, '/staff/check?no=2')
    const folded = () => button('볼러 1 히든 미션').getAttribute('aria-expanded') === 'false'
    expect(folded()).toBe(true)
    // 직원 화면에서는 펼쳐도 화면을 옮기지 않는다 (뽑기 화면만 옮긴다)
    const into = vi.spyOn(Element.prototype, 'scrollIntoView')
    await press('볼러 1 히든 미션')
    expect(into).not.toHaveBeenCalled()
    expect(folded()).toBe(false)
    await choose('못 채움')
    expect(folded()).toBe(true)
    // 못 채움을 잘못 누른 직원도 왜 안 눌리는지 알 수 있어야 한다
    expect(bar()).toBe('0장')
    await press('볼러 1 히든 미션')
    expect(folded()).toBe(true)
    expect(bar()).toContain('달성 점수를 통과해야 미션 성공을 누를 수 있어요.')
    await choose('통과')
    await choose('못 채움')
    expect(bar()).toBe('0장')
    await pressIn(bowler(1), '더블 스타트')
    expect(bar()).toContain('달성 점수를 통과해야 미션 성공을 누를 수 있어요.')
  })

  it('미션이 없는 이벤트에서는 달성 점수만 묻고, 없는 미션을 말하지 않는다', async () => {
    const plain = openEvent(PRIZES_500, { ...SETUP, missions: [] })
    show(accept(join(plain, [], []), 1), '/staff/check?no=1')
    expect(main()).not.toHaveTextContent('미션')
    expect(main()).not.toHaveTextContent('볼러 1')
    await press('인증 확인')
    expect(screen.getByRole('radio', { name: '통과' })).toHaveFocus()
    expect(bar()).toBe('달성 점수부터 눌러 주세요.')
    await choose('못 채움')
    expect(main()).not.toHaveTextContent('미션')
    await choose('통과')
    expect(sum()).toBe('기본 뽑기권 4장')
    await press('인증 확인')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 4 })
  })

  it('히든 미션만 켠 이벤트에서는 고른 미션이 없다고 말하지 않는다', async () => {
    const hiddenOnly = openEvent(PRIZES_500, { ...SETUP, missions: SETUP.missions.filter((m) => m.kind !== 'personal') })
    const state = accept(join(join(hiddenOnly, [], []), []), 1, 2)
    const view = show(state, '/staff/check?no=1')
    expect(main()).not.toHaveTextContent('고른 미션')
    await choose('통과')
    expect(sum()).toBe('기본 뽑기권 4장')
    await press('볼러 2 히든 미션')
    await pressIn(bowler(2), '칠 텐 늘리기')
    expect(sum()).toBe('기본 4 + 히든 1 = 5장')
    view.unmount()

    show(state, '/staff/check?no=2')
    expect(main()).not.toHaveTextContent('고른 미션')
    expect(button('히든 미션')).toBeInTheDocument()
  })

  it('달성 점수를 못 채우면 0장이고 뽑기를 시작하지 않고 끝낸다. 누른 미션은 다시 통과를 누르면 돌아온다', async () => {
    show(BOWLING, '/staff/check?no=2')
    await choose('통과')
    await pressIn(bowler(1), '더블 스타트')
    await choose('못 채움')
    expect(bar()).toBe('0장')
    expect(isOn(bowler(1), '더블 스타트')).toBe(false)
    await choose('통과')
    expect(sum()).toBe('기본 4 + 사이드 1 = 5장')
    await choose('못 채움')
    await press('0장으로 끝내기')
    expect(title()).toBe('직원 화면')
    expect(
      await screen.findByText('12번 레인은 0장으로 끝냈어요. 볼러에게 알려 주세요. 잘못 눌렀다면 ‘끝난 팀’에서 고칠 수 있어요.'),
    ).toBeInTheDocument()
    expect(entry(2)).toMatchObject({ status: 'done', passed: false, awarded: 0, players: [{ succeeded: [] }, { succeeded: [] }] })
  })

  it('어제 온 팀은 끝나면 고칠 수 없으므로, 고칠 수 있다고 하지 않는다 [제안]', async () => {
    vi.setSystemTime(MORNING)
    // 저절로 정리한 것을 되돌린 팀. 끝나면 기록만 보이는 '어제까지 끝난 팀'으로 간다
    const back = undoClosing(sweepDay(come(OPEN, LAST_NIGHT, 1, 11), Date.now())!)!
    show(back, '/staff/check?no=1')
    await choose('못 채움')
    await press('0장으로 끝내기')
    expect(await screen.findByText(/은 0장으로 끝냈어요\. 볼러에게 알려 주세요\.$/)).toHaveAttribute('role', 'status')

    show(judgeAndStart(back, 1, PASS_ALONE)!)
    await press('남은 2장 취소')
    expect(dialog()).toHaveTextContent('은 한 장도 뽑지 않고 끝나요. 취소한 뽑기권은 되살릴 수 없어요.')
    expect(dialog()).not.toHaveTextContent('고칠 수 있어요')
  })

  it('미션은 이름만 적고, 뜻은 i 를 누르면 창으로 보여 준다 [확정 2026-12-29]', async () => {
    const missions = BOWLING.setup.missions.map((m) => ({ ...m, meaning: m.id === 'perfect' ? '' : `${m.name}의 뜻` }))
    show({ ...BOWLING, setup: { ...BOWLING.setup, missions } }, '/staff/check?no=2')
    expect(main()).not.toHaveTextContent('의 뜻')
    // 뽑기권은 모두 1장이라 줄마다 적지 않는다
    expect(within(bowler(1)).getByRole('button', { name: '더블 스타트' }).closest('li')).toHaveTextContent(/^더블 스타트$/)
    // 달성 점수를 누르기 전에도 뜻은 볼 수 있고, 성공으로 눌리지 않는다
    await pressIn(bowler(1), '더블 스타트 설명 보기')
    expect(screen.getByRole('dialog', { name: '더블 스타트' })).toHaveTextContent('더블 스타트의 뜻')
    await pressIn(dialog(), '닫기')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await choose('통과')
    expect(isOn(bowler(1), '더블 스타트')).toBe(false)
    await press('볼러 2 히든 미션')
    expect(bowler(2)).toHaveTextContent('성공할 때마다 뽑기권 1장이에요.')
    await pressIn(bowler(2), '칠 텐 설명 보기')
    expect(screen.getByRole('dialog', { name: '칠 텐' })).toHaveTextContent('칠 텐의 뜻')
    await pressIn(dialog(), '닫기')
    // 뜻을 적지 않은 미션에는 i 가 없다
    expect(within(bowler(2)).queryByRole('button', { name: '퍼펙트 설명 보기' })).not.toBeInTheDocument()
    await press('히든 미션 · 팀')
    await press('2인 480점 이상 설명 보기')
    expect(screen.getByRole('dialog', { name: '2인 480점 이상' })).toHaveTextContent('팀에 뽑기권 1장')
    await pressIn(dialog(), '닫기')
    expect(sum()).toBe('기본 4 + 사이드 0 = 4장')
  })

  it('혼자 하는 히든 미션은 접혀 있고, 고르지 않은 볼러에게도 성공한 횟수만큼 1장씩 준다', async () => {
    show(BOWLING, '/staff/check?no=2')
    await choose('통과')
    expect(within(bowler(2)).getByRole('button', { name: '볼러 2 히든 미션' })).toHaveAttribute('aria-expanded', 'false')
    expect(within(bowler(2)).queryByRole('button', { name: '칠 텐 늘리기' })).not.toBeInTheDocument()
    await press('볼러 2 히든 미션')
    await pressIn(bowler(2), '칠 텐 늘리기')
    await pressIn(bowler(2), '칠 텐 늘리기')
    expect(sum()).toBe('기본 4 + 사이드 0 + 히든 2 = 6장')
    await pressIn(bowler(2), '퍼펙트 늘리기')
    expect(sum()).toBe('기본 4 + 사이드 0 + 히든 3 = 7장')
    // 다시 접어도 무엇을 눌렀는지 보인다
    await press('볼러 2 히든 미션')
    expect(within(bowler(2)).getByText('칠 텐 2번, 퍼펙트 1번')).toBeVisible()
    await press('인증 확인')
    expect(entry(2).players.map((p) => p.succeeded)).toEqual([[], ['seven-ten', 'seven-ten', 'perfect']])
  })

  it('팀 히든 미션은 2명 이상인 팀에만 보이고, 성공한 횟수만큼 팀에 한 번씩 준다', async () => {
    show(BOWLING, '/staff/check?no=2')
    await choose('통과')
    await press('히든 미션 · 팀')
    await press('2인 480점 이상 늘리기')
    await press('2인 480점 이상 늘리기')
    await press('2인 480점 이상 줄이기')
    await press('팀 퍼펙트 늘리기')
    expect(sum()).toBe('기본 4 + 사이드 0 + 히든 2 = 6장')
    await press('인증 확인')
    expect(entry(2).teamSucceeded).toEqual(['two-480', 'team-perfect'])
  })

  it('혼자 온 볼러에게는 팀 히든 미션이 보이지 않고, 팀 합계도 말하지 않는다', async () => {
    show(BOWLING, '/staff/check?no=1')
    expect(title()).toBe('11번 레인 성공 확인 1명 · 오후 6:00')
    expect(screen.getByText('350점 이상')).toBeInTheDocument()
    expect(screen.queryByText(/팀 합계/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '히든 미션 · 팀' })).not.toBeInTheDocument()
    expect(button('히든 미션')).toBeInTheDocument()
  })

  it('다른 팀을 열면 앞 팀에서 누르던 것이 남지 않는다', async () => {
    show(BOWLING, '/staff/check?no=2')
    await choose('통과')
    await pressIn(bowler(1), '더블 스타트')
    act(() => go('/staff/check?no=3'))
    expect(title()).toBe('13번 레인 성공 확인 2명 · 오후 6:02')
    expect(bar()).toBe('달성 점수부터 눌러 주세요.')
  })

  it('저장하지 못하면 뽑기 화면으로 넘기지 않고 알린다', async () => {
    show(BOWLING, '/staff/check?no=2')
    await choose('통과')
    breakStorage()
    await press('인증 확인')
    expect(title()).toBe('12번 레인 성공 확인 2명 · 오후 6:01')
    expect(bar()).toContain('저장하지 못했어요.')
    expect(entry(2).status).toBe('bowling')
  })

  it.each<[string, AppState, string, string | RegExp]>([
    ['접수', THREE, '/staff/check?no=1', '접수하기'],
    ['성공 확인', BOWLING, '/staff/check?no=2', '인증 확인'],
    [
      '이어서 뽑기',
      { ...pauseEvent(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)!, status: 'open' },
      '/staff/check?no=2',
      '3장 이어서 뽑기',
    ],
    ['뽑는 중', TWO_DRAWING, '/staff', '뽑기 대기로 되돌리기'],
    ['뽑는 중에 성공 확인 고치기', TWO_DRAWING, '/staff', '성공 확인 고치기'],
  ])('%s: 저장하지 못했다는 알림은 그 뒤에 저장이 되면 사라진다', async (_, state, path, name) => {
    show(state, path)
    if (screen.queryByRole('radio', { name: '통과' })) await choose('통과')
    if (screen.queryByRole('list', { name: '레인 번호' })) await press('11번 레인')
    const broken = breakStorage()
    await press(name)
    expect(main()).toHaveTextContent('저장하지 못했어요. 화면 위의')
    broken.mockRestore()
    await press('다시 저장하기')
    expect(main()).not.toHaveTextContent('저장하지 못했어요')
    expect(button(name)).toBeInTheDocument()
  })

  it.each([
    ['이벤트가 멈춰 있으면', pauseEvent(BOWLING)!, '이벤트가 멈춰 있어 지금은 저장만 해요. 다시 시작한 뒤에 뽑아요.'],
    ['이벤트가 열려 있지 않으면', { ...BOWLING, status: 'preparing' as const, box: null }, '이벤트가 열려 있지 않아 지금은 저장만 해요. 이벤트를 연 뒤에 뽑아요.'],
  ])('%s 저장만 하고 뽑기 대기로 간다', async (_, state, why) => {
    show(state)
    await open('13번 레인 2명')
    await choose('통과')
    expect(bar()).toContain(why)
    await press('4장 저장하기')
    expect(title()).toBe('직원 화면')
    expect(await screen.findByText('13번 레인의 뽑기권 4장을 저장했어요.')).toBeInTheDocument()
    expect(group('뽑기 대기 1팀')).toEqual(['13번 레인 4장'])
  })

  it('없는 팀이나 취소한 팀을 주소로 열면 성공 확인을 할 수 없다', () => {
    show(cancelEntry(BOWLING, 1)!, '/staff/check?no=9')
    expect(screen.getByText('직원 화면에서 팀을 눌러 주세요.')).toBeInTheDocument()
    act(() => go('/staff/check?no=1'))
    expect(title()).toBe('11번 레인 취소됨 1명 · 오후 6:00')
    expect(screen.queryByRole('link', { name: '뽑은 상품 보기' })).not.toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })
})

describe('뽑는 동안', () => {
  it.each(['/', '/guide', '/join', '/없는-주소'])('볼러가 주소를 %s 로 바꿔도 뽑기 화면으로 돌아온다', (path) => {
    show(TWO_DRAWING, path)
    expect(title()).toBe('12번 레인 성공 확인 뽑기권 4장')
    act(() => go(path))
    expect(title()).toBe('12번 레인 성공 확인 뽑기권 4장')
    expect(saved().entries).toEqual(TWO_DRAWING.entries)
  })

  it('운영자용 화면은 그대로 쓴다. 다른 팀의 성공 확인은 저장만 한다', async () => {
    show(TWO_DRAWING)
    expect(title()).toBe('직원 화면')
    const card = screen.getByRole('region', { name: '12번 레인 뽑는 중' })
    expect(card).toHaveTextContent('남은 뽑기 4장')
    // 볼러가 뽑기권 안내를 읽는 중일 수 있으므로 뽑고 있다고 하지 않는다
    expect(card).toHaveTextContent('아직 뽑지 않았어요.')
    expect(card).not.toHaveTextContent('뽑고 있어요')
    await open('13번 레인 2명')
    await choose('통과')
    expect(bar()).toContain('12번 레인이 뽑는 중이라 지금은 저장만 해요. 12번 레인이 끝난 뒤에 뽑아요.')
    await press('4장 저장하기')
    expect(title()).toBe('직원 화면')
  })

  it('남은 장수는 확인 창을 한 번 거쳐 취소한다. 뽑은 상품은 남는다', async () => {
    show(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)
    expect(screen.getByRole('region', { name: '12번 레인 뽑는 중' })).toHaveTextContent('남은 뽑기 3장 · 1장 뽑음볼러용 화면에서 뽑고 있어요.')
    await press('남은 3장 취소')
    expect(dialog()).toHaveTextContent(
      '12번 레인의 남은 3장을 취소할까요?이미 뽑은 상품 1개는 그대로 남아요. 취소한 뽑기권은 되살릴 수 없어요. 팀이 돌아와 뽑을 거라면 닫고 ‘나중에 이어 뽑기’를 눌러 주세요.',
    )
    await pressIn(dialog(), '닫기')
    expect(entry(2).status).toBe('drawing')
    await press('남은 3장 취소')
    await pressIn(dialog(), '3장 취소하기')
    expect(screen.getByRole('status')).toHaveTextContent('12번 레인의 남은 뽑기권 3장을 취소했어요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.queryByRole('region', { name: '12번 레인 뽑는 중' })).not.toBeInTheDocument()
    expect(entry(2)).toMatchObject({ status: 'done', drawn: 1, voided: 3 })
    expect(saved().draws).toHaveLength(1)
    // 볼러용 화면은 이미 뽑은 상품을 보여 준다
    lookAt('bowler')
    expect(title()).toBe('뽑기를 마쳤어요 12번 레인')
    expect(screen.getByRole('heading', { name: '뽑은 상품 1개' })).toBeInTheDocument()
  })

  it("자리를 비운 팀은 '나중에 이어 뽑기'로 뽑기 대기에 옮기고, 이벤트를 멈추지 않은 채 다른 팀이 뽑는다 [확정 2026-12-29]", async () => {
    show(judgeEntry(drawForEntry(TWO_DRAWING, NOW, pickFirst)!, 3, PASS_ONLY)!)
    await press('나중에 이어 뽑기')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('12번 레인의 남은 뽑기 3장을 뽑기 대기로 옮겼어요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.queryByRole('region', { name: '12번 레인 뽑는 중' })).not.toBeInTheDocument()
    expect(group('뽑기 대기 2팀')).toEqual(['12번 레인 3장', '13번 레인 4장'])
    expect(entry(2)).toMatchObject({ status: 'ready', drawn: 1, voided: 0 })
    expect(saved().status).toBe('open')

    await open('13번 레인 4장')
    await press('인증 확인')
    lookAt('bowler')
    expect(title()).toBe('13번 레인 성공 확인 뽑기권 4장')
  })

  it('한 장도 뽑지 않은 팀은 뽑기 대기로 되돌리면 되므로 나중에 이어 뽑기가 없다', () => {
    show(TWO_DRAWING)
    expect(screen.queryByRole('button', { name: '나중에 이어 뽑기' })).not.toBeInTheDocument()
  })

  it('저장하지 못하면 나중으로 미루지 않고 알린다', async () => {
    show(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)
    breakStorage()
    await press('나중에 이어 뽑기')
    expect(main()).toHaveTextContent('저장하지 못했어요. 화면 위의')
    expect(entry(2).status).toBe('drawing')
  })

  it('다른 팀의 뽑기 시작을 눌렀으면 한 번에 뽑기 대기로 되돌린다. 장수와 성공 확인은 그대로다', async () => {
    const started = judgeAndStart(BOWLING, 2, { ...PASS_ONLY, succeeded: [['double'], []] })!
    show(started)
    await press('뽑기 대기로 되돌리기')
    expect(title()).toBe('직원 화면')
    expect(screen.getByRole('status')).toHaveTextContent('12번 레인을 뽑기 대기로 되돌렸어요.')
    expect(screen.getByRole('status')).toHaveFocus()
    expect(screen.queryByRole('region', { name: '12번 레인 뽑는 중' })).not.toBeInTheDocument()
    expect(entry(2)).toEqual({ ...started.entries[1], status: 'ready' })
    expect(button('12번 레인 5장 뽑기 시작')).toBeInTheDocument()
    lookAt('bowler')
    expect(title()).toBe('연습 이벤트')
  })

  it('누르는 사이 볼러가 한 장을 뽑았으면 되돌리지 않고, 되돌렸다고 하지도 않는다', async () => {
    show(TWO_DRAWING)
    const drawn = drawForEntry(TWO_DRAWING, NOW, pickFirst)!
    localStorage.setItem(STORAGE_KEY, JSON.stringify(drawn))
    await press('뽑기 대기로 되돌리기')
    expect(title()).toBe('직원 화면')
    expect(main()).not.toHaveTextContent('되돌렸어요')
    expect(entry(2)).toMatchObject({ status: 'drawing', drawn: 1 })
  })

  it('장수가 틀렸으면 성공 확인 고치기로 돌아가고, 아직 치는 팀이었으면 볼링 중으로 되돌린다', async () => {
    show(judgeAndStart(BOWLING, 2, { ...PASS_ONLY, succeeded: [['double'], []] })!)
    await press('성공 확인 고치기')
    expect(title()).toBe('12번 레인 성공 확인 2명 · 오후 6:01')
    // 앞에서 누른 것이 그대로 있으므로, 이미 저장된 것이고 어떻게 지우는지 맨 위에서 알린다
    expect(main()).toHaveTextContent('이미 저장한 성공 확인이에요. 아직 볼링을 치는 팀이면 맨 아래 ‘볼링 중으로 되돌리기’를 눌러 주세요.')
    expect(isOn(bowler(1), '더블 스타트')).toBe(true)
    expect(sum()).toBe('기본 4 + 사이드 1 = 5장')
    expect(entry(2)).toMatchObject({ status: 'ready', awarded: 5, voided: 0 })

    // 아직 치고 있는 팀이었으면 누른 것을 지우고 볼링 중으로 되돌린다
    expect(screen.queryByRole('button', { name: '신청 취소' })).not.toBeInTheDocument()
    await press('볼링 중으로 되돌리기')
    await pressIn(dialog(), '볼링 중으로 되돌리기')
    expect(await screen.findByText('12번 레인을 볼링 중으로 되돌렸어요.')).toBeInTheDocument()
    expect(entry(2)).toEqual(BOWLING.entries[1])
    await open('13번 레인 2명')
    expect(main()).not.toHaveTextContent('이미 저장한')
    await choose('통과')
    await press('인증 확인')
    lookAt('bowler')
    expect(title()).toBe('13번 레인 성공 확인 뽑기권 4장')
  })

  it('한 장이라도 뽑았으면 뽑기 대기로 되돌리거나 성공 확인을 고칠 수 없다', () => {
    show(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)
    expect(screen.queryByRole('button', { name: /^(뽑기 대기로 되돌리기|성공 확인 고치기)$/ })).not.toBeInTheDocument()
    act(() => go('/staff/check?no=2'))
    expect(title()).toBe('12번 레인 뽑기 2명 · 오후 6:01')
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('저장하지 못하면 취소하거나 돌아가지 않고 알린다', async () => {
    show(TWO_DRAWING)
    breakStorage()
    await press('성공 확인 고치기')
    expect(title()).toBe('직원 화면')
    await press('남은 4장 취소')
    await pressIn(dialog(), '4장 취소하기')
    expect(screen.getAllByText(/^저장하지 못했어요\. 화면 위의/)).toHaveLength(2)
    expect(entry(2).status).toBe('drawing')
  })

  it('뽑는 팀이 없으면 뽑기 화면을 열어도 첫 화면으로 간다', () => {
    show(BOWLING, '/draw')
    expect(title()).toBe('연습 이벤트')
  })

  it('멈춰서 남은 장수를 보관한 팀은 다시 열리면 이어서 뽑는다', async () => {
    const paused = pauseEvent(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)!
    show(paused)
    expect(group('뽑기 대기 1팀')).toEqual(['12번 레인 3장'])
    await open('12번 레인 3장')
    expect(screen.getByText('이벤트가 멈춰 있어 지금은 뽑을 수 없어요. 다시 시작한 뒤에 이어서 뽑아요.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /이어서 뽑기/ })).not.toBeInTheDocument()
  })

  it('이벤트가 열려 있으면 보관한 장수로 바로 이어서 뽑는다', async () => {
    const paused = pauseEvent(drawForEntry(TWO_DRAWING, NOW, pickFirst)!)!
    show({ ...paused, status: 'open' }, '/staff/check?no=2')
    await press('3장 이어서 뽑기')
    lookAt('bowler')
    expect(title()).toBe('12번 레인 캡슐 뽑기')
    expect(entry(2)).toMatchObject({ status: 'drawing', drawn: 1, awarded: 4 })
  })
})

describe('미션이 바뀌기 전에 신청한 팀 [확정 2026-12-22]', () => {
  const NOTE = '미션이나 달성 점수를 바꾸기 전에 신청한 팀이에요. 신청할 때의 내용으로 확인해 주세요.'
  /** 더블 스타트·터키를 고른 11번 레인(볼링 중)과 터키를 고른 팀(접수 대기) 뒤에 터키를 끄고 400점·4장으로 바꿔 다시 열고, 13번 레인 팀이 새로 신청했다 */
  const CHANGED = (() => {
    const before = cancelOpen(accept(join(join(OPEN, ['double', 'turkey']), ['turkey']), 1))!
    const missions = SETUP.missions.filter((m) => m.id !== 'turkey')
    const reopened = openAgain(changeSetup(before, { ...before.setup, basePerPerson: 400, baseDraws: 4, missions }))!
    return accept(join(reopened, ['double']), 3)
  })()

  it('성공 확인 화면은 신청할 때의 미션·달성 점수·뽑기권 수를 보여 주고 그렇게 센다', async () => {
    show(CHANGED)
    await open('11번 레인 1명')
    expect(screen.getByText(NOTE)).toBeInTheDocument()
    expect(main()).toHaveTextContent('350점')
    expect(main()).not.toHaveTextContent('400점')
    await choose('통과')
    await userEvent.click(within(main()).getByRole('button', { name: /^터키/ }))
    // 기본 2장 + 터키 1장
    await press('인증 확인')
    expect(entry(1)).toMatchObject({ status: 'drawing', awarded: 3 })
  })

  it('접수 화면도 신청할 때 고른 미션을 이름으로 보여 준다', async () => {
    show(CHANGED)
    await open('1명 오후 6:01')
    expect(screen.getByText(NOTE)).toBeInTheDocument()
    expect(main()).toHaveTextContent('터키')
  })

  it('사이드 미션이 없을 때 신청한 팀을 접수할 때, 지금 이벤트에 미션이 없다고 하지 않는다', async () => {
    const before = cancelOpen(join(openEvent(PRIZES_500, { ...SETUP, missions: [] }), []))!
    show(openAgain(changeSetup(before, SETUP))!)
    await open('1명 오후 6:00')
    expect(screen.getByText('레인 번호를 누르고, 달성 점수를 확인해 주세요. 미리 고른 미션은 없어요.')).toBeInTheDocument()
    expect(screen.getByText(NOTE)).toBeInTheDocument()
  })

  it('바뀐 뒤에 신청한 팀에는 안내가 없고 새 내용으로 센다', async () => {
    show(CHANGED)
    await open('13번 레인 1명')
    expect(screen.queryByText(NOTE)).not.toBeInTheDocument()
    expect(main()).toHaveTextContent('400점')
    expect(main()).not.toHaveTextContent('터키')
    await choose('통과')
    await press('인증 확인')
    expect(entry(3).awarded).toBe(4)
  })
})

describe('팀마다 정해진 달성 점수 [확정 2026-12-24]', () => {
  const SHEET = openEvent(PRIZES_10, { ...SETUP, scoreGuide: '2게임 합계', scoreRules: SHEET_SCORE_RULES })
  const score = () => screen.getByRole('region', { name: '달성 점수' })
  /** i 를 눌러 나온 설명. 한 줄에 하나 */
  const notes = async () => {
    await press('달성 점수 설명 보기')
    const lines = within(screen.getByRole('dialog', { name: '달성 점수' })).getAllByRole('listitem').map((li) => li.textContent)
    await pressIn(dialog(), '닫기')
    return lines
  }
  const AS_SEEN = '포스기에 나온 점수 그대로 봐 주세요.'
  const HANDICAP = '여자 볼러는 핸디 30점을 이미 뺀 점수예요.'
  const COUPON = '핸디 쿠폰을 쓴 팀은 쿠폰 점수를 더해 주세요.'
  const FIXED = '신청할 때 정해진 점수예요. 그 뒤에 1등이 나와도 바뀌지 않아요.'

  it('접수와 성공 확인에 팀 점수와 셈 한 줄만 나오고, 나머지 설명은 i 를 눌러야 보인다 [확정 2026-12-29]', async () => {
    const target = '670점 이상 팀 2게임 합계 남자 350점 + 여자 320점'
    show(addEntry(SHEET, [[], []], NOW, ['man', 'woman'])!, '/staff/check?no=1')
    expect(score()).toHaveTextContent(`달성 점수${target}`)
    expect(main()).not.toHaveTextContent('핸디')
    expect(await notes()).toEqual([AS_SEEN, HANDICAP, FIXED])
    await press('11번 레인')
    await press('접수하기')
    await open('11번 레인 2명')
    expect(screen.getByRole('radiogroup', { name: '달성 점수' })).toHaveAccessibleDescription(target)
    expect(main()).not.toHaveTextContent('핸디')
    expect(await notes()).toEqual([AS_SEEN, HANDICAP, FIXED])
  })

  it.each<[string, PlayerKind[], string]>([
    ['같은 구분이 여럿이면 사람 수를 곱한다', ['man', 'woman', 'man', 'pro-man'], '1,430점 이상 팀 2게임 합계 남자 350점 × 2명 + 여자 320점 + 프로 남자 410점'],
    ['혼자면 누구의 점수인지 적는다', ['woman'], '320점 이상 2게임 합계 여자 점수'],
  ])('%s', (_, kinds, target) => {
    show(accept(addEntry(SHEET, kinds.map(() => []), NOW, kinds)!, 1), '/staff/check?no=1')
    expect(screen.getByRole('radiogroup', { name: '달성 점수' })).toHaveAccessibleDescription(target)
  })

  it('구분을 묻지 않는 이벤트면 1인당 점수로 적고, 점수 안내가 비어 있어도 팀 합계라고 알린다', () => {
    const plain = openEvent(PRIZES_10, { ...SETUP, scoreGuide: '' })
    show(accept(join(plain, [], [], []), 1), '/staff/check?no=1')
    expect(screen.getByRole('radiogroup', { name: '달성 점수' })).toHaveAccessibleDescription('1,050점 이상 팀 합계 1인당 350점 × 3명')
  })

  it("점수 안내에 이미 '팀'이 있으면 두 번 적지 않는다", () => {
    const worded = openEvent(PRIZES_10, { ...SETUP, scoreGuide: '2게임 팀 합계' })
    show(accept(join(worded, [], []), 1), '/staff/check?no=1')
    expect(screen.getByRole('radiogroup', { name: '달성 점수' })).toHaveAccessibleDescription('700점 이상 2게임 팀 합계 1인당 350점 × 2명')
  })

  it('이용 안내에 핸디 쿠폰이 있는 이벤트에서만 쿠폰 점수를 더하라고 한다', async () => {
    show(accept(addEntry({ ...SHEET, setup: { ...SHEET.setup, notice: SHEET_NOTICE } }, [[]], NOW, ['man'])!, 1), '/staff/check?no=1')
    expect(await notes()).toEqual([AS_SEEN, COUPON, FIXED])
  })

  it('신청한 뒤에 1등이 나와도 그 팀의 점수는 오르지 않는다', () => {
    const waiting = accept(addEntry(addEntry(SHEET, [[]], NOW, ['man'])!, [[]], NOW, ['man'])!, 1, 2)
    const drawn = drawForEntry(judgeAndStart(waiting, 1, { passed: true, succeeded: [[]], teamSucceeded: [] })!, NOW, pickFirst)!
    expect(drawn.draws[0].grade).toBe(1)
    show(closeResult(voidTickets(drawn, 1)!), '/staff/check?no=2')
    expect(document.querySelector('#check-score-rule')).toHaveTextContent('350점 이상 2게임 합계')
  })
})
